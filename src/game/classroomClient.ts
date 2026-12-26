import type { GradeLevel, HeroId } from './types';
import type { RoomPublicState } from '../server/roomStore';

export type ClassroomEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'room:created'; room: RoomPublicState; participantId: string; hostToken: string }
  | { type: 'room:joined'; room: RoomPublicState; participantId: string }
  | { type: 'room:started'; room: RoomPublicState }
  | { type: 'room:state'; room: RoomPublicState }
  | { type: 'room:left' }
  | { type: 'room:error'; error: string };

type Listener = (ev: ClassroomEvent) => void;

export class ClassroomSocketClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private pendingQueue: string[] = [];

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/arena`;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(ev: ClassroomEvent): void {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }

  public connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.emit({ type: 'connected' });
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.pendingQueue.shift();
        if (next) ws.send(next);
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as ClassroomEvent;
        this.emit(data);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      this.emit({ type: 'disconnected' });
    };

    ws.onerror = () => {
      this.emit({ type: 'room:error', error: 'Koneksi real-time ke server kelas terputus.' });
    };
  }

  private send(payload: Record<string, unknown>): void {
    const serialized = JSON.stringify(payload);
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.pendingQueue.push(serialized);
      this.connect();
      return;
    }
    if (this.ws.readyState === WebSocket.CONNECTING) {
      this.pendingQueue.push(serialized);
      return;
    }
    this.ws.send(serialized);
  }

  public createRoom(params: {
    name: string;
    heroId: HeroId;
    grade: GradeLevel;
    targetLevels: number;
  }): void {
    this.send({ type: 'room:create', ...params });
  }

  public joinRoom(params: { code: string; name: string; heroId: HeroId }): void {
    this.send({ type: 'room:join', ...params });
  }

  public startRace(hostToken: string): void {
    this.send({ type: 'room:start', hostToken });
  }

  public sendProgress(params: {
    levelIndex: number;
    keysCollected: number;
    score: number;
    hearts: number;
    finished?: boolean;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'room:progress', ...params }));
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
  }

  public disconnect(): void {
    this.pendingQueue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const classroomClient = new ClassroomSocketClient();
