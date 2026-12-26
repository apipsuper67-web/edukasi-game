import crypto from 'node:crypto';
import type { GradeLevel, HeroId } from '../game/types';

export type RoomStatus = 'lobby' | 'racing' | 'finished';

export interface RoomParticipant {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  connected: boolean;
  levelIndex: number; // 0..targetLevels-1
  keysCollected: number;
  score: number;
  hearts: number;
  finished: boolean;
  finishMs: number | null;
  joinedAt: number;
}

export interface RoomPublicState {
  code: string;
  hostName: string;
  grade: GradeLevel;
  targetLevels: number; // 1..4
  status: RoomStatus;
  startedAt: number | null;
  participants: RoomParticipant[];
}

interface InternalRoom extends RoomPublicState {
  hostToken: string;
  createdAt: number;
  lastActivityAt: number;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const MAX_ROOM_PARTICIPANTS = 40;
const ROOM_TTL_MS = 1000 * 60 * 90; // 90 minutes idle expiry
const VALID_GRADES = new Set<GradeLevel>(['SD', 'SMP', 'SMA-SMK']);
const VALID_HEROES = new Set<HeroId>(['arka', 'nadia', 'bima', 'sari']);

export function sanitizeDisplayName(raw: unknown, fallback = 'Siswa'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t<>]/g, '').trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeGrade(raw: unknown): GradeLevel {
  return VALID_GRADES.has(raw as GradeLevel) ? (raw as GradeLevel) : 'SMP';
}

export function sanitizeHero(raw: unknown): HeroId {
  return VALID_HEROES.has(raw as HeroId) ? (raw as HeroId) : 'arka';
}

export function sanitizeTargetLevels(raw: unknown): number {
  const n = typeof raw === 'number' ? Math.round(raw) : 4;
  return Math.max(1, Math.min(4, Number.isFinite(n) ? n : 4));
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function generateRoomCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 32; attempt++) {
    const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, ROOM_CODE_LENGTH);
}

export function sortRaceStandings(participants: RoomParticipant[]): RoomParticipant[] {
  return [...participants].sort((a, b) => {
    // 1. Finished players always rank ahead of unfinished players, fastest finish time wins!
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) {
      const timeDiff = (a.finishMs ?? Number.MAX_SAFE_INTEGER) - (b.finishMs ?? Number.MAX_SAFE_INTEGER);
      if (timeDiff !== 0) return timeDiff;
      return b.score - a.score;
    }
    // 2. Unfinished players ranked by highest world reached, then keys, then score
    if (b.levelIndex !== a.levelIndex) return b.levelIndex - a.levelIndex;
    if (b.keysCollected !== a.keysCollected) return b.keysCollected - a.keysCollected;
    if (b.score !== a.score) return b.score - a.score;
    return a.joinedAt - b.joinedAt;
  });
}

export class ClassroomRoomStore {
  private rooms = new Map<string, InternalRoom>();

  public pruneExpired(now = Date.now()): void {
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivityAt > ROOM_TTL_MS) {
        this.rooms.delete(code);
      }
    }
  }

  public hasRoom(rawCode: string): boolean {
    this.pruneExpired();
    const code = sanitizeRoomCode(rawCode);
    return this.rooms.has(code);
  }

  public getPublicRoom(rawCode: string): RoomPublicState | null {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;
    return {
      code: room.code,
      hostName: room.hostName,
      grade: room.grade,
      targetLevels: room.targetLevels,
      status: room.status,
      startedAt: room.startedAt,
      participants: sortRaceStandings(room.participants),
    };
  }

  public createRoom(params: {
    hostName: unknown;
    heroId: unknown;
    grade: unknown;
    targetLevels: unknown;
  }): { room: RoomPublicState; participantId: string; hostToken: string } {
    this.pruneExpired();
    const existing = new Set(this.rooms.keys());
    const code = generateRoomCode(existing);
    const now = Date.now();
    const hostName = sanitizeDisplayName(params.hostName, 'Ketua Kelas');
    const heroId = sanitizeHero(params.heroId);
    const grade = sanitizeGrade(params.grade);
    const targetLevels = sanitizeTargetLevels(params.targetLevels);
    const participantId = crypto.randomUUID();
    const hostToken = crypto.randomBytes(24).toString('hex');

    const hostParticipant: RoomParticipant = {
      id: participantId,
      name: hostName,
      heroId,
      isHost: true,
      connected: true,
      levelIndex: 0,
      keysCollected: 0,
      score: 0,
      hearts: 5,
      finished: false,
      finishMs: null,
      joinedAt: now,
    };

    const internal: InternalRoom = {
      code,
      hostName,
      grade,
      targetLevels,
      status: 'lobby',
      startedAt: null,
      participants: [hostParticipant],
      hostToken,
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(code, internal);
    return {
      room: this.getPublicRoom(code)!,
      participantId,
      hostToken,
    };
  }

  public joinRoom(params: {
    code: unknown;
    name: unknown;
    heroId: unknown;
  }): { ok: true; room: RoomPublicState; participantId: string } | { ok: false; error: string } {
    this.pruneExpired();
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Kode room tidak ditemukan. Periksa kembali kode dari teman atau gurumu.' };
    }
    if (room.participants.length >= MAX_ROOM_PARTICIPANTS) {
      return { ok: false, error: 'Room sudah penuh (maksimal 40 peserta).' };
    }

    const now = Date.now();
    const participantId = crypto.randomUUID();
    const participant: RoomParticipant = {
      id: participantId,
      name: sanitizeDisplayName(params.name, `Pemain ${room.participants.length + 1}`),
      heroId: sanitizeHero(params.heroId),
      isHost: false,
      connected: true,
      levelIndex: 0,
      keysCollected: 0,
      score: 0,
      hearts: 5,
      finished: false,
      finishMs: null,
      joinedAt: now,
    };

    room.participants.push(participant);
    room.lastActivityAt = now;
    return {
      ok: true,
      room: this.getPublicRoom(code)!,
      participantId,
    };
  }

  public startRace(params: {
    code: unknown;
    hostToken: unknown;
  }): { ok: true; room: RoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya pembuat room yang bisa memulai balapan kelas.' };
    }

    const now = Date.now();
    room.status = 'racing';
    room.startedAt = now;
    room.lastActivityAt = now;
    for (const p of room.participants) {
      p.levelIndex = 0;
      p.keysCollected = 0;
      p.score = 0;
      p.hearts = 5;
      p.finished = false;
      p.finishMs = null;
    }

    return { ok: true, room: this.getPublicRoom(code)! };
  }

  public updateProgress(params: {
    code: unknown;
    participantId: string;
    levelIndex: unknown;
    keysCollected: unknown;
    score: unknown;
    hearts: unknown;
    finished?: boolean;
  }): RoomPublicState | null {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'racing') return null;

    const participant = room.participants.find((p) => p.id === params.participantId);
    if (!participant) return null;

    const now = Date.now();
    const lvl = typeof params.levelIndex === 'number' ? Math.max(0, Math.min(3, Math.floor(params.levelIndex))) : participant.levelIndex;
    const keys = typeof params.keysCollected === 'number' ? Math.max(0, Math.min(3, Math.floor(params.keysCollected))) : participant.keysCollected;
    const score = typeof params.score === 'number' ? Math.max(0, Math.min(50000, Math.round(params.score))) : participant.score;
    const hearts = typeof params.hearts === 'number' ? Math.max(0, Math.min(5, Math.floor(params.hearts))) : participant.hearts;

    participant.levelIndex = Math.max(participant.levelIndex, lvl);
    participant.keysCollected = keys;
    participant.score = Math.max(participant.score, score);
    participant.hearts = hearts;

    if (params.finished && !participant.finished) {
      participant.finished = true;
      participant.finishMs = Math.max(1000, now - (room.startedAt ?? now));
    }

    room.lastActivityAt = now;

    // If all connected participants finished, mark room finished
    const activePlayers = room.participants.filter((p) => p.connected);
    if (activePlayers.length > 0 && activePlayers.every((p) => p.finished)) {
      room.status = 'finished';
    }

    return this.getPublicRoom(code);
  }

  public setConnected(code: string, participantId: string, connected: boolean): RoomPublicState | null {
    const room = this.rooms.get(sanitizeRoomCode(code));
    if (!room) return null;
    const participant = room.participants.find((p) => p.id === participantId);
    if (!participant) return null;

    if (!connected && room.status === 'lobby' && !participant.isHost) {
      room.participants = room.participants.filter((p) => p.id !== participantId);
    } else {
      participant.connected = connected;
    }
    room.lastActivityAt = Date.now();
    return this.getPublicRoom(room.code);
  }
}
