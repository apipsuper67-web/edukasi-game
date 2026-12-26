import crypto from 'node:crypto';
import type { GradeLevel, HeroId } from '../game/types';
import { findBombTargetId, type RaceItemType } from '../game/raceEngine';
import {
  generateRoomCode,
  sanitizeDisplayName,
  sanitizeGrade,
  sanitizeHero,
  sanitizeRoomCode,
} from './roomStore';

export type TournamentPhase = 'lobby' | 'heats' | 'intermission' | 'final' | 'finished';

export interface RaceRacerPublic {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  heatId: string; // 'heat-1' .. 'heat-4' or 'final'
  laneIndex: number; // 0..4
  lap: number; // 1..totalLaps
  s: number; // 0..1 track position
  laneOffset: number; // -0.9..0.9
  totalProgress: number; // lapProgress = completedLaps + s
  speed: number;
  turboActive: boolean;
  shieldActive: boolean;
  stunned: boolean;
  finished: boolean;
  finishMs: number | null;
  placement: number | null; // 1..5 inside heat
}

export interface RaceHeatPublic {
  id: string; // 'heat-1', 'heat-2', 'heat-3', 'heat-4', 'final'
  label: string;
  status: 'pending' | 'racing' | 'finished';
  winnerId: string | null;
  winnerName: string | null;
  racers: RaceRacerPublic[];
}

export interface RaceAttackEvent {
  id: string;
  heatId: string;
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetName: string;
  item: RaceItemType;
  blockedByShield: boolean;
  createdAt: number;
}

export interface RaceTournamentPublicState {
  code: string;
  gameType: 'race';
  hostName: string;
  grade: GradeLevel;
  totalLaps: number;
  fillWithBots: boolean;
  phase: TournamentPhase;
  startedAt: number | null;
  heats: RaceHeatPublic[];
  finalHeat: RaceHeatPublic | null;
  championId: string | null;
  championName: string | null;
  participants: Array<{
    id: string;
    name: string;
    heroId: HeroId;
    isHost: boolean;
    isBot: boolean;
    connected: boolean;
    assignedHeatId: string | null;
    qualifiedForFinal: boolean;
  }>;
  recentEvents: RaceAttackEvent[];
}

interface InternalParticipant {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  joinedAt: number;
  assignedHeatId: string | null;
  qualifiedForFinal: boolean;
}

interface InternalRacer extends RaceRacerPublic {
  botBasePace: number;
  botTargetLane: number;
  botItemCooldown: number;
  stunUntil: number;
  turboUntil: number;
}

interface InternalHeat {
  id: string;
  label: string;
  status: 'pending' | 'racing' | 'finished';
  startedAt: number | null;
  winnerId: string | null;
  winnerName: string | null;
  racers: InternalRacer[];
}

interface InternalTournamentRoom {
  code: string;
  hostName: string;
  hostToken: string;
  grade: GradeLevel;
  totalLaps: number;
  fillWithBots: boolean;
  phase: TournamentPhase;
  startedAt: number | null;
  participants: InternalParticipant[];
  heats: InternalHeat[];
  finalHeat: InternalHeat | null;
  championId: string | null;
  championName: string | null;
  recentEvents: RaceAttackEvent[];
  createdAt: number;
  lastActivityAt: number;
}

export const MAX_RACE_PARTICIPANTS = 20;
export const HEAT_SIZE = 5;
const RACE_TTL_MS = 1000 * 60 * 90;

const BOT_CLASSMATES: Array<{ name: string; heroId: HeroId }> = [
  { name: 'Dina (Bot)', heroId: 'nadia' },
  { name: 'Fajar (Bot)', heroId: 'bima' },
  { name: 'Citra (Bot)', heroId: 'sari' },
  { name: 'Rizky (Bot)', heroId: 'arka' },
  { name: 'Lestari (Bot)', heroId: 'nadia' },
  { name: 'Bagas (Bot)', heroId: 'bima' },
  { name: 'Aulia (Bot)', heroId: 'sari' },
  { name: 'Dimas (Bot)', heroId: 'arka' },
  { name: 'Putri (Bot)', heroId: 'nadia' },
  { name: 'Galih (Bot)', heroId: 'bima' },
  { name: 'Nayla (Bot)', heroId: 'sari' },
  { name: 'Rendra (Bot)', heroId: 'arka' },
  { name: 'Zahra (Bot)', heroId: 'nadia' },
  { name: 'Ilham (Bot)', heroId: 'bima' },
  { name: 'Tiara (Bot)', heroId: 'sari' },
  { name: 'Hendra (Bot)', heroId: 'arka' },
  { name: 'Salsa (Bot)', heroId: 'nadia' },
  { name: 'Kevin (Bot)', heroId: 'bima' },
  { name: 'Mila (Bot)', heroId: 'sari' },
  { name: 'Yusuf (Bot)', heroId: 'arka' },
];

export function sanitizeLaps(raw: unknown): number {
  const n = typeof raw === 'number' ? Math.round(raw) : 3;
  return Math.max(2, Math.min(4, Number.isFinite(n) ? n : 3));
}

export function sortHeatRacers(racers: InternalRacer[]): InternalRacer[] {
  return [...racers].sort((a, b) => {
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) {
      return (a.finishMs ?? Number.MAX_SAFE_INTEGER) - (b.finishMs ?? Number.MAX_SAFE_INTEGER);
    }
    return b.totalProgress - a.totalProgress;
  });
}

function serializeHeat(heat: InternalHeat, now: number): RaceHeatPublic {
  const sorted = sortHeatRacers(heat.racers);
  return {
    id: heat.id,
    label: heat.label,
    status: heat.status,
    winnerId: heat.winnerId,
    winnerName: heat.winnerName,
    racers: sorted.map((r, idx) => ({
      id: r.id,
      name: r.name,
      heroId: r.heroId,
      isHost: r.isHost,
      isBot: r.isBot,
      connected: r.connected,
      heatId: r.heatId,
      laneIndex: r.laneIndex,
      lap: r.lap,
      s: r.s,
      laneOffset: r.laneOffset,
      totalProgress: r.totalProgress,
      speed: r.speed,
      turboActive: r.turboUntil > now,
      shieldActive: r.shieldActive,
      stunned: r.stunUntil > now,
      finished: r.finished,
      finishMs: r.finishMs,
      placement: r.placement ?? idx + 1,
    })),
  };
}

function makeInternalRacer(
  p: InternalParticipant,
  heatId: string,
  laneIndex: number
): InternalRacer {
  const laneOffsets = [-0.62, -0.31, 0, 0.31, 0.62];
  // Balanced, competitive bot pace on the expanded ~2,550m circuit (~34-40s per lap)
  const seedHash = p.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const botBasePace = 0.0252 + (seedHash % 9) * 0.00062;
  return {
    id: p.id,
    name: p.name,
    heroId: p.heroId,
    isHost: p.isHost,
    isBot: p.isBot,
    connected: p.connected,
    heatId,
    laneIndex,
    lap: 1,
    s: 0.004 + laneIndex * 0.002,
    laneOffset: laneOffsets[laneIndex % laneOffsets.length],
    totalProgress: 0.004 + laneIndex * 0.002,
    speed: 0,
    turboActive: false,
    shieldActive: false,
    stunned: false,
    finished: false,
    finishMs: null,
    placement: null,
    botBasePace,
    botTargetLane: laneOffsets[laneIndex % laneOffsets.length],
    botItemCooldown: 7.5 + (seedHash % 5),
    stunUntil: 0,
    turboUntil: 0,
  };
}

export class RaceTournamentStore {
  private rooms = new Map<string, InternalTournamentRoom>();

  public pruneExpired(now = Date.now()): void {
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivityAt > RACE_TTL_MS) {
        this.rooms.delete(code);
      }
    }
  }

  public getCodes(): Set<string> {
    return new Set(this.rooms.keys());
  }

  public getActiveRoomCodes(): string[] {
    const active: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      if (room.phase === 'heats' || room.phase === 'final') {
        active.push(code);
      }
    }
    return active;
  }

  public getPublicRoom(rawCode: string, now = Date.now()): RaceTournamentPublicState | null {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;

    return {
      code: room.code,
      gameType: 'race',
      hostName: room.hostName,
      grade: room.grade,
      totalLaps: room.totalLaps,
      fillWithBots: room.fillWithBots,
      phase: room.phase,
      startedAt: room.startedAt,
      heats: room.heats.map((h) => serializeHeat(h, now)),
      finalHeat: room.finalHeat ? serializeHeat(room.finalHeat, now) : null,
      championId: room.championId,
      championName: room.championName,
      participants: room.participants.map((p) => ({
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        isHost: p.isHost,
        isBot: p.isBot,
        connected: p.connected,
        assignedHeatId: p.assignedHeatId,
        qualifiedForFinal: p.qualifiedForFinal,
      })),
      recentEvents: room.recentEvents.slice(-6),
    };
  }

  public createRoom(
    params: {
      hostName: unknown;
      heroId: unknown;
      grade: unknown;
      totalLaps: unknown;
      fillWithBots?: unknown;
    },
    reservedCodes?: Set<string>
  ): { room: RaceTournamentPublicState; participantId: string; hostToken: string } {
    this.pruneExpired();
    const existing = new Set<string>([...this.rooms.keys(), ...(reservedCodes ?? [])]);
    const code = generateRoomCode(existing);
    const now = Date.now();
    const hostName = sanitizeDisplayName(params.hostName, 'Ketua Balap');
    const heroId = sanitizeHero(params.heroId);
    const grade = sanitizeGrade(params.grade);
    const totalLaps = sanitizeLaps(params.totalLaps);
    const fillWithBots = params.fillWithBots !== false;
    const participantId = crypto.randomUUID();
    const hostToken = crypto.randomBytes(24).toString('hex');

    const host: InternalParticipant = {
      id: participantId,
      name: hostName,
      heroId,
      isHost: true,
      isBot: false,
      connected: true,
      joinedAt: now,
      assignedHeatId: null,
      qualifiedForFinal: false,
    };

    const internal: InternalTournamentRoom = {
      code,
      hostName,
      hostToken,
      grade,
      totalLaps,
      fillWithBots,
      phase: 'lobby',
      startedAt: null,
      participants: [host],
      heats: [],
      finalHeat: null,
      championId: null,
      championName: null,
      recentEvents: [],
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(code, internal);
    return {
      room: this.getPublicRoom(code, now)!,
      participantId,
      hostToken,
    };
  }

  public joinRoom(params: {
    code: unknown;
    name: unknown;
    heroId: unknown;
  }): { ok: true; room: RaceTournamentPublicState; participantId: string } | { ok: false; error: string } {
    this.pruneExpired();
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Kode room balapan tidak ditemukan. Cek kembali kode 6 karakter.' };
    }
    const humanCount = room.participants.filter((p) => !p.isBot).length;
    if (humanCount >= MAX_RACE_PARTICIPANTS) {
      return { ok: false, error: 'Room balapan sudah penuh (maksimal 20 pembalap).' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Turnamen sudah dimulai. Tunggu ronde baru dari Host.' };
    }

    const now = Date.now();
    const participantId = crypto.randomUUID();
    room.participants.push({
      id: participantId,
      name: sanitizeDisplayName(params.name, `Pembalap ${humanCount + 1}`),
      heroId: sanitizeHero(params.heroId),
      isHost: false,
      isBot: false,
      connected: true,
      joinedAt: now,
      assignedHeatId: null,
      qualifiedForFinal: false,
    });
    room.lastActivityAt = now;

    return {
      ok: true,
      room: this.getPublicRoom(code, now)!,
      participantId,
    };
  }

  /**
   * Splits all racers (up to 20) into separate isolated Heats of 5 racers each
   * (Heat A, Heat B, Heat C, Heat D) and launches the Qualifying Heats!
   */
  public startTournament(params: {
    code: unknown;
    hostToken: unknown;
    now?: number;
  }): { ok: true; room: RaceTournamentPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room balapan tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya Host yang dapat memulai turnamen balapan.' };
    }

    const now = params.now ?? Date.now();
    // Keep only real human participants first, then optionally top up to 20 racers (4 heats of 5)
    const humans = room.participants.filter((p) => !p.isBot);
    const roster: InternalParticipant[] = humans.map((h) => ({
      ...h,
      assignedHeatId: null,
      qualifiedForFinal: false,
    }));

    if (room.fillWithBots) {
      const targetTotal = MAX_RACE_PARTICIPANTS; // 20 racers -> 4 Heats x 5 racers -> 4 winners to Final!
      let botIdx = 0;
      while (roster.length < targetTotal && botIdx < BOT_CLASSMATES.length) {
        const tmpl = BOT_CLASSMATES[botIdx++];
        roster.push({
          id: `bot-${botIdx}-${code}`,
          name: tmpl.name,
          heroId: tmpl.heroId,
          isHost: false,
          isBot: true,
          connected: true,
          joinedAt: now + botIdx,
          assignedHeatId: null,
          qualifiedForFinal: false,
        });
      }
    } else if (roster.length < 2) {
      // Ensure at least 1 opponent if someone plays alone without fillWithBots
      const tmpl = BOT_CLASSMATES[0];
      roster.push({
        id: `bot-solo-${code}`,
        name: tmpl.name,
        heroId: tmpl.heroId,
        isHost: false,
        isBot: true,
        connected: true,
        joinedAt: now + 1,
        assignedHeatId: null,
        qualifiedForFinal: false,
      });
    }

    // Round-robin distribute humans evenly across heats first so real students get spread fairly,
    // while ensuring every heat has up to 5 racers.
    const heatCount = Math.max(1, Math.min(4, Math.ceil(roster.length / HEAT_SIZE)));
    const heatLabels = [
      'Heat A · Gurun Canyon',
      'Heat B · Kota Sains',
      'Heat C · Lembah Nusantara',
      'Heat D · Sirkuit Tropis',
    ];
    const buckets: InternalParticipant[][] = Array.from({ length: heatCount }, () => []);

    for (let i = 0; i < roster.length; i++) {
      const targetHeatIdx = i % heatCount;
      buckets[targetHeatIdx].push(roster[i]);
    }

    const heats: InternalHeat[] = buckets.map((members, idx) => {
      const heatId = `heat-${idx + 1}`;
      for (const m of members) {
        m.assignedHeatId = heatId;
      }
      return {
        id: heatId,
        label: heatLabels[idx] ?? `Heat ${idx + 1}`,
        status: 'racing',
        startedAt: now,
        winnerId: null,
        winnerName: null,
        racers: members.map((m, laneIdx) => makeInternalRacer(m, heatId, laneIdx)),
      };
    });

    room.participants = roster;
    room.heats = heats;
    room.finalHeat = null;
    room.championId = null;
    room.championName = null;
    room.recentEvents = [];
    room.phase = 'heats';
    room.startedAt = now;
    room.lastActivityAt = now;

    return { ok: true, room: this.getPublicRoom(code, now)! };
  }

  /**
   * Advances bot racers in all active heats & checks if all 4 Heats finished -> moves to 'intermission'
   * (with the 4 Heat Winners qualified for Grand Final!).
   */
  public stepBots(rawCode: string, dtSec: number, now = Date.now()): RaceTournamentPublicState | null {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;
    if (room.phase !== 'heats' && room.phase !== 'final') return null;

    const dt = Math.max(0.01, Math.min(0.3, dtSec));
    const activeHeats = room.phase === 'heats' ? room.heats : room.finalHeat ? [room.finalHeat] : [];
    let changed = false;

    for (const heat of activeHeats) {
      if (heat.status !== 'racing') continue;
      for (const r of heat.racers) {
        if (!r.isBot || r.finished) continue;
        changed = true;
        const isStunned = r.stunUntil > now;
        const isTurbo = r.turboUntil > now;
        const speedMult = isStunned ? 0.32 : isTurbo ? 1.38 : 1.0;

        // Smooth competitive bot pacing along the expanded circuit
        const lapDelta = r.botBasePace * speedMult * dt;
        r.totalProgress += lapDelta;
        r.s = r.totalProgress % 1;
        r.lap = Math.min(room.totalLaps, Math.floor(r.totalProgress) + 1);
        r.speed = Math.round(r.botBasePace * speedMult * 6800);
        r.laneOffset += (r.botTargetLane - r.laneOffset) * Math.min(1, dt * 1.8);

        // Occasional bot lane switch & turbo burst
        r.botItemCooldown -= dt;
        if (r.botItemCooldown <= 0) {
          r.botItemCooldown = 8.5 + Math.abs(Math.sin(now + r.laneIndex)) * 5;
          r.botTargetLane = Math.max(-0.68, Math.min(0.68, Math.sin(now * 0.001 + r.laneIndex * 1.7) * 0.62));
          if (!isStunned && r.totalProgress > 0.12 && r.totalProgress < room.totalLaps - 0.1) {
            r.turboUntil = now + 2200;
          }
        }

        if (r.totalProgress >= room.totalLaps) {
          this.markRacerFinished(room, heat, r, now);
        }
      }
      this.evaluateHeatCompletion(room, heat, now);
    }

    if (room.phase === 'heats' && room.heats.every((h) => h.status === 'finished')) {
      this.promoteWinnersToIntermission(room, now);
      changed = true;
    } else if (room.phase === 'final' && room.finalHeat && room.finalHeat.status === 'finished') {
      room.phase = 'finished';
      room.championId = room.finalHeat.winnerId;
      room.championName = room.finalHeat.winnerName;
      changed = true;
    }

    if (changed) {
      room.lastActivityAt = now;
      return this.getPublicRoom(code, now);
    }
    return null;
  }

  public updateHumanRacer(params: {
    code: unknown;
    participantId: string;
    lap: unknown;
    s: unknown;
    laneOffset: unknown;
    totalProgress: unknown;
    speed: unknown;
    turboActive?: boolean;
    shieldActive?: boolean;
    finished?: boolean;
    now?: number;
  }): RaceTournamentPublicState | null {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room || (room.phase !== 'heats' && room.phase !== 'final')) return null;

    const heat = this.findActiveHeatForParticipant(room, params.participantId);
    if (!heat || heat.status !== 'racing') return null;

    const racer = heat.racers.find((r) => r.id === params.participantId);
    if (!racer || racer.finished) return null;

    const now = params.now ?? Date.now();
    const rawProgress =
      typeof params.totalProgress === 'number' && Number.isFinite(params.totalProgress)
        ? Math.max(0, Math.min(room.totalLaps + 0.05, params.totalProgress))
        : racer.totalProgress;

    // Anti-teleport guard: cap forward jump per sync update
    racer.totalProgress = Math.min(racer.totalProgress + 0.45, Math.max(racer.totalProgress, rawProgress));
    racer.s =
      typeof params.s === 'number' && Number.isFinite(params.s)
        ? ((params.s % 1) + 1) % 1
        : racer.totalProgress % 1;
    racer.lap = Math.max(1, Math.min(room.totalLaps, Math.floor(racer.totalProgress) + 1));
    racer.laneOffset =
      typeof params.laneOffset === 'number' && Number.isFinite(params.laneOffset)
        ? Math.max(-0.92, Math.min(0.92, params.laneOffset))
        : racer.laneOffset;
    racer.speed =
      typeof params.speed === 'number' && Number.isFinite(params.speed)
        ? Math.max(0, Math.min(340, Math.round(params.speed)))
        : racer.speed;
    if (params.shieldActive !== undefined) {
      racer.shieldActive = Boolean(params.shieldActive);
    }
    if (params.turboActive) {
      racer.turboUntil = Math.max(racer.turboUntil, now + 400);
    }

    if (params.finished || racer.totalProgress >= room.totalLaps) {
      this.markRacerFinished(room, heat, racer, now);
      // If all human racers in this heat have finished, gracefully complete remaining bots in that heat
      // after calculating finish placements so players don't wait forever.
      this.evaluateHeatCompletion(room, heat, now);
    }

    if (room.phase === 'heats' && room.heats.every((h) => h.status === 'finished')) {
      this.promoteWinnersToIntermission(room, now);
    } else if (room.phase === 'final' && room.finalHeat && room.finalHeat.status === 'finished') {
      room.phase = 'finished';
      room.championId = room.finalHeat.winnerId;
      room.championName = room.finalHeat.winnerName;
    }

    room.lastActivityAt = now;
    return this.getPublicRoom(code, now);
  }

  /**
   * Server-authoritative item usage inside a Heat (Turbo, Shield, or Bomb thrown strictly inside the attacker's Heat!).
   */
  public useRaceItem(params: {
    code: unknown;
    participantId: string;
    item: unknown;
    requestedTargetId?: unknown;
    now?: number;
  }): { ok: true; room: RaceTournamentPublicState; event: RaceAttackEvent } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room || (room.phase !== 'heats' && room.phase !== 'final')) {
      return { ok: false, error: 'Balapan belum dimulai.' };
    }
    const heat = this.findActiveHeatForParticipant(room, params.participantId);
    if (!heat || heat.status !== 'racing') {
      return { ok: false, error: 'Heat balapan tidak aktif.' };
    }

    const attacker = heat.racers.find((r) => r.id === params.participantId);
    if (!attacker || attacker.finished) {
      return { ok: false, error: 'Pembalap sudah finis atau tidak ditemukan.' };
    }

    const item: RaceItemType =
      params.item === 'bomb' || params.item === 'shield' ? params.item : 'turbo';
    const now = params.now ?? Date.now();

    if (item === 'turbo') {
      attacker.turboUntil = now + 2600;
      const ev: RaceAttackEvent = {
        id: crypto.randomUUID(),
        heatId: heat.id,
        attackerId: attacker.id,
        attackerName: attacker.name,
        targetId: attacker.id,
        targetName: attacker.name,
        item: 'turbo',
        blockedByShield: false,
        createdAt: now,
      };
      room.recentEvents.push(ev);
      if (room.recentEvents.length > 16) room.recentEvents.shift();
      room.lastActivityAt = now;
      return { ok: true, room: this.getPublicRoom(code, now)!, event: ev };
    }

    if (item === 'shield') {
      attacker.shieldActive = true;
      const ev: RaceAttackEvent = {
        id: crypto.randomUUID(),
        heatId: heat.id,
        attackerId: attacker.id,
        attackerName: attacker.name,
        targetId: attacker.id,
        targetName: attacker.name,
        item: 'shield',
        blockedByShield: false,
        createdAt: now,
      };
      room.recentEvents.push(ev);
      if (room.recentEvents.length > 16) room.recentEvents.shift();
      room.lastActivityAt = now;
      return { ok: true, room: this.getPublicRoom(code, now)!, event: ev };
    }

    // item === 'bomb': strictly enforce target belongs to the SAME heat!
    let target: InternalRacer | undefined;
    if (typeof params.requestedTargetId === 'string') {
      target = heat.racers.find(
        (r) => r.id === params.requestedTargetId && r.id !== attacker.id && !r.finished
      );
      if (!target) {
        return { ok: false, error: 'Target bom harus berada di Heat yang sama!' };
      }
    } else {
      const autoId = findBombTargetId(attacker.id, heat.racers);
      target = autoId ? heat.racers.find((r) => r.id === autoId) : undefined;
    }

    if (!target) {
      return { ok: false, error: 'Tidak ada lawan aktif di lintasan Heat ini.' };
    }

    let blockedByShield = false;
    if (target.shieldActive) {
      target.shieldActive = false;
      blockedByShield = true;
    } else {
      target.stunUntil = now + 2200;
      target.turboUntil = 0;
    }

    const ev: RaceAttackEvent = {
      id: crypto.randomUUID(),
      heatId: heat.id,
      attackerId: attacker.id,
      attackerName: attacker.name,
      targetId: target.id,
      targetName: target.name,
      item: 'bomb',
      blockedByShield,
      createdAt: now,
    };
    room.recentEvents.push(ev);
    if (room.recentEvents.length > 16) room.recentEvents.shift();
    room.lastActivityAt = now;

    return { ok: true, room: this.getPublicRoom(code, now)!, event: ev };
  }

  /**
   * Host launches the 4-racer Grand Final (Juara #1 dari masing-masing Heat A..D)!
   */
  public startFinal(params: {
    code: unknown;
    hostToken: unknown;
    now?: number;
  }): { ok: true; room: RaceTournamentPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room balapan tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya Host yang dapat memulai Babak Final 4 Besar.' };
    }

    const now = params.now ?? Date.now();
    // If any heat is still racing, finalize its current standings cleanly when Host clicks Start Final
    if (room.phase === 'heats') {
      for (const heat of room.heats) {
        if (heat.status !== 'finished') {
          const ordered = sortHeatRacers(heat.racers);
          ordered.forEach((r, idx) => {
            if (!r.finished) {
              r.finished = true;
              r.finishMs = Math.max(1000, now - (heat.startedAt ?? now)) + idx * 250;
              r.placement = idx + 1;
            }
          });
          heat.status = 'finished';
          heat.winnerId = ordered[0]?.id ?? null;
          heat.winnerName = ordered[0]?.name ?? null;
        }
      }
      this.promoteWinnersToIntermission(room, now);
    }

    if (!room.finalHeat || room.finalHeat.racers.length === 0) {
      return { ok: false, error: 'Belum ada finalis untuk Babak Final.' };
    }

    room.finalHeat.status = 'racing';
    room.finalHeat.startedAt = now;
    room.finalHeat.winnerId = null;
    room.finalHeat.winnerName = null;
    room.finalHeat.racers = room.finalHeat.racers.map((r, idx) => {
      const p = room.participants.find((part) => part.id === r.id);
      if (p) return makeInternalRacer(p, 'final', idx);
      return r;
    });

    room.phase = 'final';
    room.startedAt = now;
    room.lastActivityAt = now;
    return { ok: true, room: this.getPublicRoom(code, now)! };
  }

  public setConnected(code: string, participantId: string, connected: boolean): RaceTournamentPublicState | null {
    const room = this.rooms.get(sanitizeRoomCode(code));
    if (!room) return null;
    const p = room.participants.find((part) => part.id === participantId);
    if (!p) return null;

    if (!connected && room.phase === 'lobby' && !p.isHost) {
      room.participants = room.participants.filter((part) => part.id !== participantId);
    } else {
      p.connected = connected;
    }
    room.lastActivityAt = Date.now();
    return this.getPublicRoom(room.code);
  }

  private findActiveHeatForParticipant(room: InternalTournamentRoom, participantId: string): InternalHeat | null {
    if (room.phase === 'final') {
      if (room.finalHeat && room.finalHeat.racers.some((r) => r.id === participantId)) {
        return room.finalHeat;
      }
      return null;
    }
    return room.heats.find((h) => h.racers.some((r) => r.id === participantId)) ?? null;
  }

  private markRacerFinished(
    room: InternalTournamentRoom,
    heat: InternalHeat,
    racer: InternalRacer,
    now: number
  ): void {
    if (racer.finished) return;
    const alreadyFinishedCount = heat.racers.filter((r) => r.finished).length;
    racer.finished = true;
    racer.totalProgress = room.totalLaps;
    racer.lap = room.totalLaps;
    racer.s = 0;
    racer.speed = 0;
    racer.finishMs = Math.max(1000, now - (heat.startedAt ?? now));
    racer.placement = alreadyFinishedCount + 1;

    if (!heat.winnerId) {
      heat.winnerId = racer.id;
      heat.winnerName = racer.name;
    }
  }

  private evaluateHeatCompletion(room: InternalTournamentRoom, heat: InternalHeat, now: number): void {
    if (heat.status === 'finished') return;
    const activeHumans = heat.racers.filter((r) => !r.isBot && r.connected);
    const allHumansDone = activeHumans.every((r) => r.finished);
    const everyoneDone = heat.racers.every((r) => r.finished);

    // Finish a heat immediately when everyone finished, OR when all real humans in that heat finished
    // and at least 1 winner exists (estimates remaining bot times cleanly by progress).
    if (everyoneDone || (activeHumans.length > 0 && allHumansDone && heat.winnerId)) {
      const remaining = sortHeatRacers(heat.racers.filter((r) => !r.finished));
      let nextPlace = heat.racers.filter((r) => r.finished).length + 1;
      for (const r of remaining) {
        r.finished = true;
        r.placement = nextPlace++;
        const gapLaps = Math.max(0.05, room.totalLaps - r.totalProgress);
        r.finishMs = Math.max(1000, now - (heat.startedAt ?? now)) + Math.round(gapLaps * 9500);
      }
      const finalSorted = sortHeatRacers(heat.racers);
      heat.winnerId = finalSorted[0]?.id ?? null;
      heat.winnerName = finalSorted[0]?.name ?? null;
      heat.status = 'finished';
    }
  }

  private promoteWinnersToIntermission(room: InternalTournamentRoom, now: number): void {
    // Pick #1 winner from each Heat (up to 4 winners for the 4-racer Final!)
    // If there are fewer than 4 heats (e.g. 2 heats), take top 2 from each to fill 4 finalists.
    const finalists: InternalParticipant[] = [];
    const perHeatSlots = room.heats.length <= 2 ? 2 : 1;

    for (const heat of room.heats) {
      const sorted = sortHeatRacers(heat.racers);
      for (let i = 0; i < Math.min(perHeatSlots, sorted.length); i++) {
        const winnerRacer = sorted[i];
        const part = room.participants.find((p) => p.id === winnerRacer.id);
        if (part && !finalists.some((f) => f.id === part.id) && finalists.length < 4) {
          part.qualifiedForFinal = true;
          finalists.push(part);
        }
      }
    }

    room.finalHeat = {
      id: 'final',
      label: 'Grand Final 4 Besar',
      status: 'pending',
      startedAt: null,
      winnerId: null,
      winnerName: null,
      racers: finalists.map((f, idx) => makeInternalRacer(f, 'final', idx)),
    };
    room.phase = 'intermission';
    room.lastActivityAt = now;
  }
}
