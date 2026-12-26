import type { GradeLevel, HeroId } from './types';
import type { RaceItemType } from './raceEngine';
import type { RaceAttackEvent, RaceTournamentPublicState } from '../server/raceTournamentStore';

export type RaceClientEvent =
  | { type: 'race:created'; room: RaceTournamentPublicState; participantId: string; hostToken: string }
  | { type: 'race:joined'; room: RaceTournamentPublicState; participantId: string }
  | { type: 'race:state'; room: RaceTournamentPublicState }
  | { type: 'race:event'; event: RaceAttackEvent; room: RaceTournamentPublicState }
  | { type: 'race:left' }
  | { type: 'race:error'; error: string }
  | { type: 'ws:status'; connected: boolean };

type Listener = (ev: RaceClientEvent) => void;

class RaceTournamentClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private pendingQueue: string[] = [];

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/arena`;
  }

  private emit(ev: RaceClientEvent) {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private ensureSocket(): WebSocket {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return this.ws;
    }

    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.emit({ type: 'ws:status', connected: true });
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift();
        if (msg) ws.send(msg);
      }
    });

    ws.addEventListener('message', (event) => {
      try {
        const data = JSON.parse(String(event.data)) as RaceClientEvent;
        if (data && typeof data.type === 'string' && data.type.startsWith('race:')) {
          this.emit(data);
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.addEventListener('close', () => {
      this.emit({ type: 'ws:status', connected: false });
      if (this.ws === ws) {
        this.ws = null;
      }
    });

    ws.addEventListener('error', () => {
      this.emit({ type: 'race:error', error: 'Koneksi room balapan terputus. Coba ulangi.' });
    });

    return ws;
  }

  private send(payload: Record<string, unknown>) {
    const raw = JSON.stringify(payload);
    const ws = this.ensureSocket();
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    } else {
      this.pendingQueue.push(raw);
    }
  }

  public createRoom(params: {
    name: string;
    heroId: HeroId;
    grade: GradeLevel;
    totalLaps: number;
    fillWithBots: boolean;
  }) {
    this.send({ type: 'race:create', ...params });
  }

  public joinRoom(params: { code: string; name: string; heroId: HeroId }) {
    this.send({ type: 'race:join', ...params });
  }

  public startTournament(hostToken: string) {
    this.send({ type: 'race:start', hostToken });
  }

  public startFinal(hostToken: string) {
    this.send({ type: 'race:start_final', hostToken });
  }

  public sendProgress(params: {
    lap: number;
    s: number;
    laneOffset: number;
    totalProgress: number;
    speed: number;
    turboActive?: boolean;
    shieldActive?: boolean;
    finished?: boolean;
  }) {
    this.send({ type: 'race:progress', ...params });
  }

  public useItem(item: RaceItemType, requestedTargetId?: string) {
    this.send({ type: 'race:use_item', item, requestedTargetId });
  }

  public leaveRoom() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'race:leave' }));
    }
  }
}

export const raceTournamentClient = new RaceTournamentClient();
