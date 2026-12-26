import type { GradeLevel, HeroId } from './types';
import type { QuizRoomPublicState } from '../server/quizRoomStore';

export type QuizClientEvent =
  | { type: 'quiz:created'; room: QuizRoomPublicState; participantId: string; hostToken: string }
  | { type: 'quiz:joined'; room: QuizRoomPublicState; participantId: string }
  | { type: 'quiz:state'; room: QuizRoomPublicState }
  | { type: 'quiz:left' }
  | { type: 'quiz:error'; error: string }
  | { type: 'ws:status'; connected: boolean };

type Listener = (ev: QuizClientEvent) => void;

class QuizArenaClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private pendingQueue: string[] = [];

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/arena`;
  }

  private emit(ev: QuizClientEvent) {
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
        const data = JSON.parse(String(event.data)) as QuizClientEvent;
        if (data && typeof data.type === 'string' && data.type.startsWith('quiz:')) {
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
      this.emit({ type: 'quiz:error', error: 'Koneksi room kuis terputus. Coba ulangi.' });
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

  public createRoom(params: { name: string; heroId: HeroId; grade: GradeLevel; questionCount: number }) {
    this.send({ type: 'quiz:create', ...params });
  }

  public joinRoom(params: { code: string; name: string; heroId: HeroId }) {
    this.send({ type: 'quiz:join', ...params });
  }

  public startQuiz(hostToken: string) {
    this.send({ type: 'quiz:start', hostToken });
  }

  public submitAnswer(answerIndex: number) {
    this.send({ type: 'quiz:answer', answerIndex });
  }

  public revealQuestion(hostToken: string) {
    this.send({ type: 'quiz:reveal', hostToken });
  }

  public nextQuestion(hostToken: string) {
    this.send({ type: 'quiz:next', hostToken });
  }

  public leaveRoom() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'quiz:leave' }));
    }
  }
}

export const quizArenaClient = new QuizArenaClient();
