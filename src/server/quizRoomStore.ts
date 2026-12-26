import crypto from 'node:crypto';
import type { GradeLevel, HeroId } from '../game/types';
import { getTriviaPoolByGrade, type TriviaCategory, type TriviaQuestion } from '../game/quizArenaQuestions';
import {
  generateRoomCode,
  sanitizeDisplayName,
  sanitizeGrade,
  sanitizeHero,
  sanitizeRoomCode,
} from './roomStore';

export type QuizRoomStatus = 'lobby' | 'question' | 'reveal' | 'finished';

export interface QuizParticipantPublic {
  id: string;
  name: string;
  heroId: HeroId;
  isHost: boolean;
  connected: boolean;
  score: number;
  streak: number;
  correctCount: number;
  answeredCurrent: boolean;
  lastPoints: number;
  lastCorrect: boolean | null;
}

export interface QuizQuestionPublic {
  index: number;
  total: number;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  durationSec: number;
  startedAt: number;
  // Strictly omitted (null) while status === 'question' so clients cannot inspect answers early!
  correctIndex: number | null;
  explanation: string | null;
}

export interface QuizRoomPublicState {
  code: string;
  gameType: 'quiz';
  hostName: string;
  grade: GradeLevel;
  questionCount: number;
  status: QuizRoomStatus;
  currentIndex: number;
  currentQuestion: QuizQuestionPublic | null;
  answeredCount: number;
  participants: QuizParticipantPublic[];
}

interface ShuffledServerQuestion {
  id: string;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface InternalQuizParticipant extends QuizParticipantPublic {
  joinedAt: number;
  currentChoice: number | null;
}

interface InternalQuizRoom {
  code: string;
  hostName: string;
  hostToken: string;
  grade: GradeLevel;
  questionCount: number;
  status: QuizRoomStatus;
  questions: ShuffledServerQuestion[];
  currentIndex: number;
  questionStartedAt: number;
  questionDurationSec: number;
  participants: InternalQuizParticipant[];
  createdAt: number;
  lastActivityAt: number;
}

const MAX_QUIZ_PARTICIPANTS = 40;
const QUIZ_ROOM_TTL_MS = 1000 * 60 * 90;
const DEFAULT_QUESTION_SEC = 18;

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return crypto.randomInt(0, maxExclusive);
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function prepareServerQuestion(q: TriviaQuestion): ShuffledServerQuestion {
  const tagged = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  const shuffled = shuffleArray(tagged);
  const newCorrectIndex = shuffled.findIndex((t) => t.isCorrect);
  return {
    id: q.id,
    category: q.category,
    prompt: q.prompt,
    options: [shuffled[0].text, shuffled[1].text, shuffled[2].text, shuffled[3].text],
    correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
    explanation: q.explanation,
  };
}

function selectBalancedQuestions(grade: GradeLevel, count: number): ShuffledServerQuestion[] {
  const pool = getTriviaPoolByGrade(grade);
  // Group by category and draw round-robin after shuffling so consecutive questions feel fresh & varied!
  const byCategory = new Map<TriviaCategory, TriviaQuestion[]>();
  for (const q of shuffleArray(pool)) {
    const list = byCategory.get(q.category) ?? [];
    list.push(q);
    byCategory.set(q.category, list);
  }
  const categories = shuffleArray(Array.from(byCategory.keys()));
  const picked: TriviaQuestion[] = [];
  let round = 0;
  while (picked.length < count && picked.length < pool.length) {
    let addedAny = false;
    for (const cat of categories) {
      const bucket = byCategory.get(cat);
      if (bucket && round < bucket.length) {
        picked.push(bucket[round]);
        addedAny = true;
        if (picked.length >= count) break;
      }
    }
    if (!addedAny) break;
    round += 1;
  }
  return picked.map(prepareServerQuestion);
}

export function sortQuizStandings(participants: InternalQuizParticipant[]): QuizParticipantPublic[] {
  return [...participants]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.joinedAt - b.joinedAt;
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      heroId: p.heroId,
      isHost: p.isHost,
      connected: p.connected,
      score: p.score,
      streak: p.streak,
      correctCount: p.correctCount,
      answeredCurrent: p.answeredCurrent,
      lastPoints: p.lastPoints,
      lastCorrect: p.lastCorrect,
    }));
}

export function sanitizeQuestionCount(raw: unknown): number {
  const n = typeof raw === 'number' ? Math.round(raw) : 10;
  if (n <= 5) return 5;
  if (n <= 10) return 10;
  return 15;
}

export class QuizRoomStore {
  private rooms = new Map<string, InternalQuizRoom>();

  public pruneExpired(now = Date.now()): void {
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivityAt > QUIZ_ROOM_TTL_MS) {
        this.rooms.delete(code);
      }
    }
  }

  public getCodes(): Set<string> {
    return new Set(this.rooms.keys());
  }

  public getPublicRoom(rawCode: string): QuizRoomPublicState | null {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;

    const activeQ =
      (room.status === 'question' || room.status === 'reveal') &&
      room.questions[room.currentIndex]
        ? room.questions[room.currentIndex]
        : null;

    const revealAnswer = room.status === 'reveal';

    return {
      code: room.code,
      gameType: 'quiz',
      hostName: room.hostName,
      grade: room.grade,
      questionCount: room.questionCount,
      status: room.status,
      currentIndex: room.currentIndex,
      currentQuestion: activeQ
        ? {
            index: room.currentIndex,
            total: room.questions.length,
            category: activeQ.category,
            prompt: activeQ.prompt,
            options: activeQ.options,
            durationSec: room.questionDurationSec,
            startedAt: room.questionStartedAt,
            correctIndex: revealAnswer ? activeQ.correctIndex : null,
            explanation: revealAnswer ? activeQ.explanation : null,
          }
        : null,
      answeredCount: room.participants.filter((p) => p.answeredCurrent).length,
      participants: sortQuizStandings(room.participants),
    };
  }

  public createRoom(
    params: {
      hostName: unknown;
      heroId: unknown;
      grade: unknown;
      questionCount: unknown;
    },
    reservedCodes?: Set<string>
  ): { room: QuizRoomPublicState; participantId: string; hostToken: string } {
    this.pruneExpired();
    const existing = new Set<string>([...this.rooms.keys(), ...(reservedCodes ?? [])]);
    const code = generateRoomCode(existing);
    const now = Date.now();
    const hostName = sanitizeDisplayName(params.hostName, 'Guru / Host');
    const heroId = sanitizeHero(params.heroId);
    const grade = sanitizeGrade(params.grade);
    const questionCount = sanitizeQuestionCount(params.questionCount);
    const participantId = crypto.randomUUID();
    const hostToken = crypto.randomBytes(24).toString('hex');

    const host: InternalQuizParticipant = {
      id: participantId,
      name: hostName,
      heroId,
      isHost: true,
      connected: true,
      score: 0,
      streak: 0,
      correctCount: 0,
      answeredCurrent: false,
      lastPoints: 0,
      lastCorrect: null,
      joinedAt: now,
      currentChoice: null,
    };

    const internal: InternalQuizRoom = {
      code,
      hostName,
      hostToken,
      grade,
      questionCount,
      status: 'lobby',
      questions: selectBalancedQuestions(grade, questionCount),
      currentIndex: 0,
      questionStartedAt: 0,
      questionDurationSec: DEFAULT_QUESTION_SEC,
      participants: [host],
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
  }): { ok: true; room: QuizRoomPublicState; participantId: string } | { ok: false; error: string } {
    this.pruneExpired();
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Kode room kuis tidak ditemukan. Pastikan kode 6 karakter benar.' };
    }
    if (room.participants.length >= MAX_QUIZ_PARTICIPANTS) {
      return { ok: false, error: 'Room kuis sudah penuh (maksimal 40 siswa).' };
    }

    const now = Date.now();
    const participantId = crypto.randomUUID();
    room.participants.push({
      id: participantId,
      name: sanitizeDisplayName(params.name, `Siswa ${room.participants.length + 1}`),
      heroId: sanitizeHero(params.heroId),
      isHost: false,
      connected: true,
      score: 0,
      streak: 0,
      correctCount: 0,
      answeredCurrent: false,
      lastPoints: 0,
      lastCorrect: null,
      joinedAt: now,
      currentChoice: null,
    });
    room.lastActivityAt = now;

    return {
      ok: true,
      room: this.getPublicRoom(code)!,
      participantId,
    };
  }

  public startQuiz(params: {
    code: unknown;
    hostToken: unknown;
    now?: number;
  }): { ok: true; room: QuizRoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room kuis tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya pembuat room (Host) yang bisa memulai kuis kelas.' };
    }

    const now = params.now ?? Date.now();
    room.questions = selectBalancedQuestions(room.grade, room.questionCount);
    room.currentIndex = 0;
    room.status = 'question';
    room.questionStartedAt = now;
    room.lastActivityAt = now;

    for (const p of room.participants) {
      p.score = 0;
      p.streak = 0;
      p.correctCount = 0;
      p.answeredCurrent = false;
      p.lastPoints = 0;
      p.lastCorrect = null;
      p.currentChoice = null;
    }

    return { ok: true, room: this.getPublicRoom(code)! };
  }

  public submitAnswer(params: {
    code: unknown;
    participantId: string;
    answerIndex: unknown;
    now?: number;
  }): { ok: true; room: QuizRoomPublicState; autoRevealed: boolean } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'question') {
      return { ok: false, error: 'Soal sedang tidak menerima jawaban.' };
    }
    const participant = room.participants.find((p) => p.id === params.participantId);
    if (!participant) return { ok: false, error: 'Peserta tidak ditemukan.' };
    if (participant.answeredCurrent) {
      return { ok: true, room: this.getPublicRoom(code)!, autoRevealed: false };
    }

    const choice = typeof params.answerIndex === 'number' ? Math.floor(params.answerIndex) : -1;
    if (choice < 0 || choice > 3) {
      return { ok: false, error: 'Pilihan jawaban tidak valid.' };
    }

    const now = params.now ?? Date.now();
    const activeQ = room.questions[room.currentIndex];
    const elapsedSec = Math.max(0, (now - room.questionStartedAt) / 1000);
    const remainingRatio = Math.max(0, 1 - elapsedSec / room.questionDurationSec);
    const isCorrect = choice === activeQ.correctIndex;

    participant.answeredCurrent = true;
    participant.currentChoice = choice;
    participant.lastCorrect = isCorrect;

    if (isCorrect) {
      participant.streak += 1;
      participant.correctCount += 1;
      const basePoints = 100;
      const speedBonus = Math.round(remainingRatio * 100);
      const streakBonus = Math.min(80, (participant.streak - 1) * 20);
      const earned = basePoints + speedBonus + streakBonus;
      participant.lastPoints = earned;
      participant.score += earned;
    } else {
      participant.streak = 0;
      participant.lastPoints = 0;
    }

    room.lastActivityAt = now;

    // Auto-reveal once every connected participant has answered
    const connected = room.participants.filter((p) => p.connected);
    let autoRevealed = false;
    if (connected.length > 0 && connected.every((p) => p.answeredCurrent)) {
      room.status = 'reveal';
      autoRevealed = true;
    }

    return { ok: true, room: this.getPublicRoom(code)!, autoRevealed };
  }

  public revealQuestion(params: {
    code: unknown;
    hostToken: unknown;
  }): { ok: true; room: QuizRoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room kuis tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya Host yang dapat membuka pembahasan.' };
    }
    if (room.status === 'question') {
      for (const p of room.participants) {
        if (!p.answeredCurrent) {
          p.streak = 0;
          p.lastPoints = 0;
          p.lastCorrect = false;
        }
      }
      room.status = 'reveal';
      room.lastActivityAt = Date.now();
    }
    return { ok: true, room: this.getPublicRoom(code)! };
  }

  public nextQuestion(params: {
    code: unknown;
    hostToken: unknown;
    now?: number;
  }): { ok: true; room: QuizRoomPublicState } | { ok: false; error: string } {
    const code = sanitizeRoomCode(params.code);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room kuis tidak ditemukan.' };
    if (typeof params.hostToken !== 'string' || params.hostToken !== room.hostToken) {
      return { ok: false, error: 'Hanya Host yang dapat melanjutkan ke soal berikutnya.' };
    }

    const now = params.now ?? Date.now();
    room.lastActivityAt = now;

    if (room.currentIndex + 1 >= room.questions.length) {
      room.status = 'finished';
      return { ok: true, room: this.getPublicRoom(code)! };
    }

    room.currentIndex += 1;
    room.status = 'question';
    room.questionStartedAt = now;
    for (const p of room.participants) {
      p.answeredCurrent = false;
      p.currentChoice = null;
      p.lastPoints = 0;
      p.lastCorrect = null;
    }

    return { ok: true, room: this.getPublicRoom(code)! };
  }

  public setConnected(code: string, participantId: string, connected: boolean): QuizRoomPublicState | null {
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
