import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  Link2,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { HERO_LIST, HERO_PROFILES } from '../game/assets';
import { soundEngine } from '../game/audio';
import type { GradeLevel, HeroId } from '../game/types';
import type { QuizRoomPublicState } from '../server/quizRoomStore';

interface QuizArenaViewProps {
  initialRoomCode?: string;
  defaultName: string;
  defaultGrade: GradeLevel;
  room: QuizRoomPublicState | null;
  myParticipantId: string | null;
  hostToken: string | null;
  errorMessage: string | null;
  onCreateRoom: (params: {
    name: string;
    heroId: HeroId;
    grade: GradeLevel;
    questionCount: number;
  }) => void;
  onJoinRoom: (params: { code: string; name: string; heroId: HeroId }) => void;
  onStartQuiz: () => void;
  onSubmitAnswer: (answerIndex: number) => void;
  onRevealQuestion: () => void;
  onNextQuestion: () => void;
  onLeaveRoom: () => void;
  onClearError: () => void;
  onReturnHome: () => void;
}

const GRADE_OPTIONS: Array<{ value: GradeLevel; label: string; desc: string }> = [
  { value: 'SD', label: 'Jenjang SD', desc: 'Sains dasar, berhitung, budaya, dan kebiasaan sehat' },
  { value: 'SMP', label: 'Jenjang SMP', desc: 'IPA, Pythagoras, sejarah nasional, digital, dan K3 dasar' },
  { value: 'SMA-SMK', label: 'Jenjang SMA / SMK', desc: 'Kimia-Fisika, kalkulus, logika, IT, dan K3 industri' },
];

const QUESTION_COUNT_OPTIONS = [
  { value: 5, label: '5 Soal', desc: 'Pemanasan cepat (~2 menit)' },
  { value: 10, label: '10 Soal', desc: 'Standar 1 sesi kelas (~4 menit)' },
  { value: 15, label: '15 Soal', desc: 'Maraton lintas mata pelajaran' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const OPTION_ACCENTS = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-500 text-slate-950',
  'bg-rose-600 text-white',
];

export function QuizArenaView({
  initialRoomCode = '',
  defaultName,
  defaultGrade,
  room,
  myParticipantId,
  hostToken,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onStartQuiz,
  onSubmitAnswer,
  onRevealQuestion,
  onNextQuestion,
  onLeaveRoom,
  onClearError,
  onReturnHome,
}: QuizArenaViewProps) {
  const [modeTab, setModeTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState(defaultName || 'Siswa Eduverse');
  const [heroId, setHeroId] = useState<HeroId>('arka');
  const [grade, setGrade] = useState<GradeLevel>(defaultGrade);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(18);

  const isHost = Boolean(hostToken);
  const me = useMemo(
    () => room?.participants.find((p) => p.id === myParticipantId) ?? null,
    [room, myParticipantId]
  );

  // Reset selected choice when moving to a new question
  const currentQIndex = room?.currentIndex ?? -1;
  const roomStatus = room?.status ?? 'lobby';
  useEffect(() => {
    setSelectedChoice(null);
  }, [currentQIndex, roomStatus === 'lobby']);

  // Live countdown timer synced to server questionStartedAt
  useEffect(() => {
    if (!room || room.status !== 'question' || !room.currentQuestion) return;
    const { startedAt, durationSec } = room.currentQuestion;

    const updateTick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const rem = Math.max(0, durationSec - elapsed);
      setSecondsLeft(Math.ceil(rem));
      if (rem <= 0 && isHost) {
        onRevealQuestion();
      }
    };

    updateTick();
    const timer = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timer);
  }, [room?.status, room?.currentQuestion?.startedAt, room?.currentQuestion?.durationSec, isHost, onRevealQuestion]);

  // Play crisp audio cue on reveal
  useEffect(() => {
    if (room?.status === 'reveal' && me) {
      if (me.lastCorrect) {
        soundEngine.playCorrect();
      } else {
        soundEngine.playWrong();
      }
    } else if (room?.status === 'finished') {
      soundEngine.playLevelClear();
    }
  }, [room?.status, room?.currentIndex, me?.lastCorrect]);

  // Keyboard shortcuts 1-4 to pick answer quickly
  useEffect(() => {
    if (!room || room.status !== 'question' || me?.answeredCurrent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0) {
        e.preventDefault();
        setSelectedChoice(idx);
        onSubmitAnswer(idx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [room?.status, me?.answeredCurrent, onSubmitAnswer]);

  const inviteUrl = room
    ? `${window.location.origin}${window.location.pathname}?mode=quiz&room=${room.code}`
    : '';

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    }
  };

  const handleChooseOption = (idx: number) => {
    if (!room || room.status !== 'question' || me?.answeredCurrent) return;
    setSelectedChoice(idx);
    onSubmitAnswer(idx);
  };

  const progressPct =
    room?.currentQuestion && room.currentQuestion.durationSec > 0
      ? Math.max(0, Math.min(100, (secondsLeft / room.currentQuestion.durationSec) * 100))
      : 0;

  return (
    <div className="w-full h-full bg-[#152438] text-slate-900 flex flex-col overflow-y-auto">
      {/* Compact Game Shell Top Bar */}
      <div className="bg-[#101c2d] border-b border-amber-300/20 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (room) onLeaveRoom();
              onReturnHome();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-100 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Beranda</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-base sm:text-lg text-white truncate">
              Game 2 · Kuis Pintar Sekelas
            </h1>
            <p className="text-xs text-amber-200/90 truncate">
              {room
                ? `Room ${room.code} · Jenjang ${room.grade} · ${room.participants.length} Peserta`
                : 'Kuis edukasi lintas pelajaran real-time bersama 1 kelas'}
            </p>
          </div>
        </div>

        {room && me && (
          <div className="flex items-center gap-4 text-right shrink-0">
            <div className="hidden sm:block">
              <div className="text-[10px] font-bold tracking-wider text-amber-300">SKOR KAMU</div>
              <div className="font-mono-num text-lg font-extrabold text-white leading-none">
                {me.score}
              </div>
            </div>
            {me.streak >= 2 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-200 text-xs font-bold">
                <Flame className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>{me.streak}x Beruntun</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Stage */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-4xl">
          {errorMessage && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-bold underline cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {/* STAGE 1: CREATE OR JOIN QUIZ ROOM */}
          {!room && (
            <div className="rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl overflow-hidden">
              <div className="px-6 py-5 bg-[#18273e] text-white">
                <h2 className="font-display font-extrabold text-xl sm:text-2xl">
                  Arena Kuis Edukasi 1 Kelas
                </h2>
                <p className="text-xs sm:text-sm text-amber-100/90 mt-1">
                  Soal beragam lintas ilmu (Sains, Matematika, Sejarah, Geografi, Teknologi, Budaya &amp; K3) — selalu diacak agar tidak monoton!
                </p>
              </div>

              <div className="p-6 space-y-5">
                {/* Segmented Tabs */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/80" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={modeTab === 'create'}
                    onClick={() => {
                      onClearError();
                      setModeTab('create');
                    }}
                    className={`py-2.5 px-4 rounded-lg font-display font-bold text-sm transition-colors cursor-pointer ${
                      modeTab === 'create'
                        ? 'bg-[#18273e] text-amber-100 shadow-sm'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Buat Room Kuis (Host / Guru)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={modeTab === 'join'}
                    onClick={() => {
                      onClearError();
                      setModeTab('join');
                    }}
                    className={`py-2.5 px-4 rounded-lg font-display font-bold text-sm transition-colors cursor-pointer ${
                      modeTab === 'join'
                        ? 'bg-[#18273e] text-amber-100 shadow-sm'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    Gabung Pakai Kode Invite
                  </button>
                </div>

                {/* Common Name & Avatar */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="quiz-player-name" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Nama Kamu / Nama Guru
                    </label>
                    <input
                      id="quiz-player-name"
                      type="text"
                      maxLength={24}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Contoh: Nadia 8B / Bu Dewi"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <span className="block text-sm font-bold text-slate-800 mb-1.5">Pilih Avatar</span>
                    <div className="grid grid-cols-4 gap-2">
                      {HERO_LIST.map((h) => {
                        const active = heroId === h.id;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setHeroId(h.id)}
                            className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                              active
                                ? 'bg-amber-50 border-amber-500'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <img
                              src={h.portraitUrl}
                              alt={h.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            <span className="text-[11px] font-bold text-slate-800">{h.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {modeTab === 'create' ? (
                  <div className="space-y-5">
                    {/* Jenjang Selection BEFORE Creating Room */}
                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-2">
                        1. Pilih Jenjang Pendidikan Peserta (Menyesuaikan Tingkat Soal)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {GRADE_OPTIONS.map((g) => {
                          const active = grade === g.value;
                          return (
                            <button
                              key={g.value}
                              type="button"
                              onClick={() => setGrade(g.value)}
                              className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#18273e] text-white border-[#18273e]'
                                  : 'bg-white text-slate-900 border-slate-200 hover:border-amber-400'
                              }`}
                            >
                              <div className="font-display font-bold text-sm">{g.label}</div>
                              <div className={`text-xs mt-1 leading-snug ${active ? 'text-amber-200' : 'text-slate-600'}`}>
                                {g.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Question Count Selection */}
                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-2">
                        2. Jumlah Soal Kuis (Diacak Otomatis Lintas Topik)
                      </span>
                      <div className="grid grid-cols-3 gap-2.5">
                        {QUESTION_COUNT_OPTIONS.map((opt) => {
                          const active = questionCount === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setQuestionCount(opt.value)}
                              className={`p-3 rounded-xl border text-left cursor-pointer ${
                                active
                                  ? 'bg-amber-400 text-slate-950 border-slate-900 font-bold'
                                  : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                              }`}
                            >
                              <div className="font-display font-extrabold text-sm">{opt.label}</div>
                              <div className="text-[11px] opacity-80 mt-0.5">{opt.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onCreateRoom({
                            name: playerName.trim() || 'Guru / Host',
                            heroId,
                            grade,
                            questionCount,
                          })
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        <span>Buat Room Kuis &amp; Dapatkan Kode</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="quiz-join-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                        Masukkan Kode Invite Kuis (6 Karakter)
                      </label>
                      <input
                        id="quiz-join-code"
                        type="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        placeholder="CONTOH: Q8K4MP"
                        className="w-full px-4 py-3.5 rounded-xl bg-white border-2 border-slate-300 text-center font-mono-num text-2xl font-bold tracking-[0.25em] text-[#18273e] uppercase focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={joinCode.length < 4}
                        onClick={() =>
                          onJoinRoom({
                            code: joinCode,
                            name: playerName.trim() || 'Siswa',
                            heroId,
                          })
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                        <span>Gabung ke Room Kuis</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STAGE 2: LIVE LOBBY WITH UNIQUE INVITE CODE */}
          {room && room.status === 'lobby' && (
            <div className="rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl p-6 space-y-5">
              <div className="rounded-2xl bg-[#18273e] text-white p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold tracking-wider text-amber-300">
                    KODE INVITE KUIS SEKELAS · JENJANG {room.grade} · {room.questionCount} SOAL BERAGAM
                  </div>
                  <div
                    data-testid="quiz-room-code"
                    className="font-mono-num text-4xl sm:text-5xl font-extrabold tracking-[0.22em] text-amber-300 mt-1"
                  >
                    {room.code}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Bagikan kode atau tautan invite ini ke seluruh siswa di kelas agar langsung bergabung.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(room.code, 'code')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedType === 'code' ? 'Kode Disalin!' : 'Salin Kode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(inviteUrl, 'link')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                    <span>{copiedType === 'link' ? 'Link Disalin!' : 'Salin Link Invite'}</span>
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() =>
                        onCreateRoom({
                          name: playerName.trim() || room.hostName,
                          heroId,
                          grade: room.grade,
                          questionCount: room.questionCount,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 font-bold text-xs cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Buat Kode Baru</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Siswa di Room ({room.participants.length} Terhubung)</span>
                  </h3>
                  <span className="text-xs text-slate-500">
                    {isHost ? 'Kamu Host · Siap mulai kapan saja' : 'Menunggu Host memulai kuis'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
                  {room.participants.map((p) => {
                    const hero = HERO_PROFILES[p.heroId];
                    const isMe = p.id === myParticipantId;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl px-3 py-2.5 border flex items-center gap-2.5 ${
                          isMe ? 'bg-amber-50 border-amber-400' : 'bg-white border-slate-200'
                        }`}
                      >
                        <img
                          src={hero.portraitUrl}
                          alt={hero.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-slate-300 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate flex items-center gap-1">
                            {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                            <span className="truncate">{p.name}</span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {isMe ? 'Kamu' : p.connected ? 'Siap menjawab' : 'Terputus'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="text-sm font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
                >
                  Keluar Room
                </button>
                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartQuiz}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                    <span>Mulai Kuis Sekelas!</span>
                  </button>
                ) : (
                  <span className="text-sm font-semibold text-slate-600">
                    Menunggu Host menekan Mulai Kuis...
                  </span>
                )}
              </div>
            </div>
          )}

          {/* STAGE 3: LIVE QUESTION & ANSWER REVEAL */}
          {room && (room.status === 'question' || room.status === 'reveal') && room.currentQuestion && (
            <div className="space-y-4">
              {/* Live Timer & Progress Strip */}
              <div className="rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-slate-600 mb-3">
                  <span>
                    Soal {room.currentQuestion.index + 1} dari {room.currentQuestion.total} ·{' '}
                    <span className="text-[#18273e]">{room.currentQuestion.category}</span> · Jenjang {room.grade}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-num text-base font-extrabold text-[#18273e]">
                    <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>{room.status === 'reveal' ? 'Selesai' : `${secondsLeft} detik`}</span>
                  </span>
                </div>

                {/* Smooth countdown bar */}
                <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden mb-5">
                  <div
                    className={`h-full transition-all duration-300 ${
                      secondsLeft <= 5 ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${room.status === 'reveal' ? 0 : progressPct}%` }}
                  />
                </div>

                {/* Question Prompt */}
                <h2
                  data-testid="live-quiz-prompt"
                  className="font-display font-extrabold text-xl sm:text-2xl text-slate-950 leading-snug mb-6"
                  style={{ textWrap: 'balance' }}
                >
                  {room.currentQuestion.prompt}
                </h2>

                {/* 4 Tactile A-D Answer Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {room.currentQuestion.options.map((opt, idx) => {
                    const isPicked = selectedChoice === idx;
                    const isRevealed = room.status === 'reveal';
                    const isCorrect = isRevealed && room.currentQuestion?.correctIndex === idx;
                    const isWrongPicked = isRevealed && isPicked && !isCorrect;

                    let cardCls =
                      'bg-white border-slate-300 hover:border-[#18273e] hover:bg-amber-50/70 text-slate-900';
                    if (!isRevealed && isPicked) {
                      cardCls = 'bg-amber-100 border-amber-500 text-slate-950 ring-2 ring-amber-400';
                    } else if (isCorrect) {
                      cardCls = 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-2 ring-emerald-400';
                    } else if (isWrongPicked) {
                      cardCls = 'bg-rose-50 border-rose-500 text-rose-950';
                    } else if (isRevealed) {
                      cardCls = 'bg-slate-50 border-slate-200 text-slate-500';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={room.status !== 'question' || Boolean(me?.answeredCurrent)}
                        onClick={() => handleChooseOption(idx)}
                        className={`p-4 rounded-xl border-2 text-left flex items-center gap-3.5 transition-all cursor-pointer disabled:cursor-default ${cardCls}`}
                      >
                        <span
                          className={`w-9 h-9 rounded-lg font-display font-extrabold text-base flex items-center justify-center shrink-0 ${OPTION_ACCENTS[idx]}`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="font-semibold text-sm sm:text-base leading-snug flex-1">
                          {opt}
                        </span>
                        {isCorrect && <Check className="w-5 h-5 text-emerald-600 shrink-0" />}
                        {isWrongPicked && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Status Bar during Question OR Explanation during Reveal */}
                {room.status === 'question' ? (
                  <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs sm:text-sm font-semibold text-slate-600">
                      {me?.answeredCurrent
                        ? `Jawabanmu sudah terkunci! Menunggu teman sekelas (${room.answeredCount}/${room.participants.length} menjawab)...`
                        : `Sudah menjawab: ${room.answeredCount}/${room.participants.length} peserta · Tekan tombol 1–4 atau klik jawaban`}
                    </span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={onRevealQuestion}
                        className="px-4 py-2 rounded-lg bg-[#18273e] hover:bg-[#243958] text-amber-100 text-xs font-bold cursor-pointer"
                      >
                        Buka Jawaban Sekarang
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    <div
                      className={`rounded-xl p-4 border ${
                        me?.lastCorrect
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-amber-50 border-amber-300 text-slate-900'
                      }`}
                    >
                      <div className="font-display font-extrabold text-sm sm:text-base">
                        {me?.lastCorrect
                          ? `Benar! +${me.lastPoints} Poin (Bonus Kecepatan & Beruntun)`
                          : 'Pembahasan Soal'}
                      </div>
                      <p className="text-xs sm:text-sm mt-1 leading-relaxed">
                        {room.currentQuestion.explanation}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-xs text-slate-600 font-medium">
                        {isHost
                          ? 'Siap lanjut ke soal berikutnya?'
                          : 'Menunggu Host membuka soal berikutnya...'}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={onNextQuestion}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm border-2 border-slate-900 shadow-[0_3px_0_#b45309] cursor-pointer"
                        >
                          <span>
                            {room.currentQuestion.index + 1 >= room.currentQuestion.total
                              ? 'Lihat Podium Juara Kelas'
                              : 'Soal Berikutnya'}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Live Class Standings Strip */}
              <div className="rounded-2xl bg-[#101c2d] border border-amber-300/25 p-4 text-white">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                    <span>KLASEMEN KUIS SEKELAS (TOP 5)</span>
                  </span>
                  <span className="text-slate-300 font-normal">
                    {room.participants.length} Siswa Aktif
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {room.participants.slice(0, 5).map((p, idx) => {
                    const isMe = p.id === myParticipantId;
                    return (
                      <div
                        key={p.id}
                        className={`flex-1 min-w-[140px] rounded-xl px-3 py-2 flex sm:flex-col justify-between items-center sm:items-start gap-1 ${
                          isMe ? 'bg-amber-400/20 border border-amber-300/60' : 'bg-white/5 border border-white/10'
                        }`}
                      >
                        <div className="text-xs font-bold truncate max-w-full">
                          #{idx + 1} {p.name}
                        </div>
                        <div className="font-mono-num text-sm font-extrabold text-amber-300">
                          {p.score} pts
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 4: GRAND CLASSROOM PODIUM */}
          {room && room.status === 'finished' && (
            <div className="rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl p-6 sm:p-8 space-y-6">
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 border-2 border-slate-900 mb-3">
                  <Award className="w-8 h-8" aria-hidden="true" />
                </div>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-950">
                  Podium Juara Kuis Kelas!
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Jenjang {room.grade} · {room.questionCount} Soal Lintas Pelajaran · Kode Room {room.code}
                </p>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {room.participants.map((p, idx) => {
                  const isMe = p.id === myParticipantId;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl px-4 py-3 border-2 flex items-center justify-between gap-3 ${
                        idx === 0
                          ? 'bg-amber-100 border-amber-500'
                          : isMe
                            ? 'bg-sky-50 border-sky-400'
                            : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-num font-extrabold text-lg text-[#18273e] w-8">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {p.name} {isMe ? '(Kamu)' : ''}
                          </div>
                          <div className="text-xs text-slate-600">
                            Benar {p.correctCount} dari {room.questionCount} soal
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num font-extrabold text-xl text-[#18273e]">
                        {p.score}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    onLeaveRoom();
                    onReturnHome();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-sm cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
                {isHost && (
                  <button
                    type="button"
                    onClick={onStartQuiz}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm sm:text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Main Ronde Baru (Soal Baru!)</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
