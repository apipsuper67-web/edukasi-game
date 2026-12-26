import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bomb,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Flag,
  Flame,
  GitBranch,
  Link2,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { HERO_LIST, HERO_PROFILES } from '../game/assets';
import { getTriviaPoolByGrade, type TriviaQuestion } from '../game/quizArenaQuestions';
import { sampleTrack3D, type RaceItemType } from '../game/raceEngine';
import type { GradeLevel, HeroId } from '../game/types';
import type { RaceAttackEvent, RaceTournamentPublicState } from '../server/raceTournamentStore';
import {
  RaceTrackCanvas,
  type LocalRaceHud,
  type RaceTrackCanvasHandle,
} from './RaceTrackCanvas';

interface RaceTournamentViewProps {
  initialRoomCode?: string;
  defaultName: string;
  defaultGrade: GradeLevel;
  room: RaceTournamentPublicState | null;
  myParticipantId: string | null;
  hostToken: string | null;
  latestEvent: RaceAttackEvent | null;
  errorMessage: string | null;
  onCreateRoom: (params: {
    name: string;
    heroId: HeroId;
    grade: GradeLevel;
    totalLaps: number;
    fillWithBots: boolean;
  }) => void;
  onJoinRoom: (params: { code: string; name: string; heroId: HeroId }) => void;
  onStartTournament: () => void;
  onStartFinal: () => void;
  onSyncProgress: (params: {
    lap: number;
    s: number;
    laneOffset: number;
    totalProgress: number;
    speed: number;
    turboActive?: boolean;
    shieldActive?: boolean;
    finished?: boolean;
  }) => void;
  onUseItem: (item: RaceItemType) => void;
  onLeaveRoom: () => void;
  onClearError: () => void;
  onReturnHome: () => void;
}

// Precompute normalized SVG path (viewBox 0..100) for the circular Radar Minimap
const MINIMAP_TRACK_POINTS = Array.from({ length: 72 }, (_, i) => {
  const p = sampleTrack3D(i / 72);
  return {
    x: 50 + (p.x / 560) * 40,
    y: 50 + (p.z / 440) * 38,
  };
});
const MINIMAP_SVG_PATH =
  MINIMAP_TRACK_POINTS.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(
    ' '
  ) + ' Z';

function projectTrackToMinimap(s: number): { x: number; y: number } {
  const p = sampleTrack3D(s);
  return {
    x: 50 + (p.x / 560) * 40,
    y: 50 + (p.z / 440) * 38,
  };
}

export function RaceTournamentView({
  initialRoomCode = '',
  defaultName,
  defaultGrade,
  room,
  myParticipantId,
  hostToken,
  latestEvent,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onStartTournament,
  onStartFinal,
  onSyncProgress,
  onUseItem,
  onLeaveRoom,
  onClearError,
  onReturnHome,
}: RaceTournamentViewProps) {
  const [modeTab, setModeTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState(defaultName || 'Pembalap Kelas');
  const [heroId, setHeroId] = useState<HeroId>('arka');
  const [grade, setGrade] = useState<GradeLevel>(defaultGrade);
  const [totalLaps, setTotalLaps] = useState<number>(3);
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Separate world tabs: 'bracket' | 'heat-1' .. 'heat-4' | 'final'
  const [selectedTab, setSelectedTab] = useState<string>('auto');
  const [raceHud, setRaceHud] = useState<LocalRaceHud>({
    lap: 1,
    totalLaps: 3,
    position: 1,
    totalRacers: 5,
    speedKmh: 0,
    nitroRatio: 0.65,
    bombCount: 1,
    elapsedSec: 0,
    heldItem: 'bomb',
    turboRemaining: 0,
    stunRemaining: 0,
    shieldActive: false,
    finished: false,
    isSpectating: false,
    activeControl: { gas: false, brake: false, left: false, right: false },
    minimapRacers: [],
  });

  // Mid-race Optional Educational Turbo Boost Quiz
  const [turboQuiz, setTurboQuiz] = useState<{
    question: TriviaQuestion;
    shuffledOptions: string[];
    correctIdx: number;
    feedback: string | null;
  } | null>(null);

  const canvasRef = useRef<RaceTrackCanvasHandle | null>(null);
  const isHost = Boolean(hostToken);

  const myParticipant = useMemo(
    () => room?.participants.find((p) => p.id === myParticipantId) ?? null,
    [room, myParticipantId]
  );

  // Determine which tab is currently displayed (defaults to player's own assigned Heat or Final)
  const resolvedTab = useMemo(() => {
    if (!room) return 'bracket';
    if (room.phase === 'intermission' || room.phase === 'finished') {
      return selectedTab === 'auto' ? 'bracket' : selectedTab;
    }
    if (room.phase === 'final') {
      return selectedTab === 'auto' ? 'final' : selectedTab;
    }
    if (selectedTab !== 'auto') return selectedTab;
    return myParticipant?.assignedHeatId ?? room.heats[0]?.id ?? 'bracket';
  }, [room, selectedTab, myParticipant?.assignedHeatId]);

  const activeHeat = useMemo(() => {
    if (!room) return null;
    if (resolvedTab === 'final') return room.finalHeat;
    return room.heats.find((h) => h.id === resolvedTab) ?? null;
  }, [room, resolvedTab]);

  const inviteUrl = room
    ? `${window.location.origin}${window.location.pathname}?mode=race&room=${room.code}`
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

  const openTurboQuiz = () => {
    const pool = getTriviaPoolByGrade(room?.grade ?? grade);
    const q = pool[Math.floor(Math.random() * pool.length)];
    if (!q) return;
    const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    for (let i = tagged.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
    }
    setTurboQuiz({
      question: q,
      shuffledOptions: tagged.map((t) => t.text),
      correctIdx: tagged.findIndex((t) => t.isCorrect),
      feedback: null,
    });
  };

  const answerTurboQuiz = (idx: number) => {
    if (!turboQuiz) return;
    if (idx === turboQuiz.correctIdx) {
      canvasRef.current?.grantQuizTurbo();
      setTurboQuiz(null);
    } else {
      setTurboQuiz({
        ...turboQuiz,
        feedback: 'Belum tepat! Tetap fokus di lintasan dan ambil Kotak Item (?).',
      });
      window.setTimeout(() => setTurboQuiz(null), 1100);
    }
  };

  const humanCount = room ? room.participants.filter((p) => !p.isBot).length : 0;

  return (
    <div className="w-full h-full bg-[#132033] text-slate-900 flex flex-col overflow-hidden">
      {/* Compact Top Bar + Separate World Heat Tabs */}
      <div className="bg-[#0e1827] border-b border-amber-300/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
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
            <h1 className="font-display font-extrabold text-sm sm:text-base text-white truncate">
              Game 3 · Balapan 3D Turnamen (20 Pemain)
            </h1>
            <p className="text-[11px] text-amber-200/90 truncate">
              {room
                ? `Room ${room.code} · Jenjang ${room.grade} · ${room.totalLaps} Putaran · 4 Heat 3D Terpisah (5 Orang/Heat) → Final 4 Besar`
                : 'Balapan 3D · 4 Heat terpisah (5 orang/Heat), Petir Turbo, Bom Lempar & Tameng Emas menuju Final 4 Besar'}
            </p>
          </div>
        </div>

        {/* Separate Heat World Tabs (when tournament started) */}
        {room && room.phase !== 'lobby' && (
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pilih Dunia Heat Balapan">
            <button
              type="button"
              role="tab"
              aria-selected={resolvedTab === 'bracket'}
              onClick={() => setSelectedTab('bracket')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                resolvedTab === 'bracket'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bagan</span>
            </button>

            {room.heats.map((h, idx) => {
              const isMine = myParticipant?.assignedHeatId === h.id && room.phase === 'heats';
              const active = resolvedTab === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTab(h.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : isMine
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  Heat {String.fromCharCode(65 + idx)}
                  {isMine ? ' ★' : h.status === 'finished' ? ' ✓' : ''}
                </button>
              );
            })}

            {room.finalHeat && (
              <button
                type="button"
                role="tab"
                aria-selected={resolvedTab === 'final'}
                onClick={() => setSelectedTab('final')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                  resolvedTab === 'final'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Final 4 Besar</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Workspace (Full-bleed when racing in 3D!) */}
      <div
        className={`flex-1 relative flex items-center justify-center ${
          room && room.phase !== 'lobby' && resolvedTab !== 'bracket' && activeHeat
            ? 'overflow-hidden p-0'
            : 'overflow-y-auto p-3 sm:p-5'
        }`}
      >
        {errorMessage && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-rose-50 border-2 border-rose-400 px-4 py-2.5 text-sm text-rose-900 shadow-xl flex items-center gap-3">
            <span>{errorMessage}</span>
            <button type="button" onClick={onClearError} className="text-xs font-bold underline cursor-pointer">
              Tutup
            </button>
          </div>
        )}

        {/* VIEW 1: CREATE OR JOIN TOURNAMENT ROOM */}
        {!room && (
          <div className="w-full max-w-3xl rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl overflow-hidden">
            <div className="px-6 py-5 bg-[#18273e] text-white">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl">
                Turnamen Balapan Edukasi · 1 Kelas (20 Pembalap)
              </h2>
              <p className="text-xs sm:text-sm text-amber-100/90 mt-1">
                1 Kode Invite untuk 1 kelas! Pemain otomatis dipisah ke 4 Dunia Heat (5 orang per Heat), lalu Juara #1 tiap Heat bertemu di Final 4 Besar.
              </p>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/80" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'create'}
                  onClick={() => {
                    onClearError();
                    setModeTab('create');
                  }}
                  className={`py-2.5 px-4 rounded-lg font-display font-bold text-sm cursor-pointer ${
                    modeTab === 'create'
                      ? 'bg-[#18273e] text-amber-100 shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Buat Room Turnamen (Host)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'join'}
                  onClick={() => {
                    onClearError();
                    setModeTab('join');
                  }}
                  className={`py-2.5 px-4 rounded-lg font-display font-bold text-sm cursor-pointer ${
                    modeTab === 'join'
                      ? 'bg-[#18273e] text-amber-100 shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Gabung Pakai Kode Invite
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="race-tourney-name" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Nama Pembalap
                  </label>
                  <input
                    id="race-tourney-name"
                    type="text"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Contoh: Bima 9C"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <span className="block text-sm font-bold text-slate-800 mb-1.5">Karakter Pembalap</span>
                  <div className="grid grid-cols-4 gap-2">
                    {HERO_LIST.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setHeroId(h.id)}
                        className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 cursor-pointer ${
                          heroId === h.id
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
                    ))}
                  </div>
                </div>
              </div>

              {modeTab === 'create' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-1.5">
                        Jenjang Kuis Turbo
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(['SD', 'SMP', 'SMA-SMK'] as GradeLevel[]).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGrade(g)}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              grade === g
                                ? 'bg-[#18273e] text-white border-[#18273e]'
                                : 'bg-white text-slate-800 border-slate-300'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-1.5">
                        Jumlah Putaran per Match
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {[2, 3, 4].map((laps) => (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => setTotalLaps(laps)}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              totalLaps === laps
                                ? 'bg-amber-400 text-slate-950 border-slate-900'
                                : 'bg-white text-slate-800 border-slate-300'
                            }`}
                          >
                            {laps} Putaran
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fillWithBots}
                      onChange={(e) => setFillWithBots(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#18273e]"
                    />
                    <span className="text-xs sm:text-sm text-slate-800 leading-snug">
                      <strong className="block font-bold">
                        Lengkapi kursi kosong dengan Bot Kelas hingga 20 Pembalap (4 Heat × 5 Orang)
                      </strong>
                      Aktifkan ini agar 4 Heat terpisah dan Babak Final 4 Besar tetap bisa dimainkan penuh meskipun baru 1–10 teman yang online.
                    </span>
                  </label>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onCreateRoom({
                          name: playerName.trim() || 'Ketua Balap',
                          heroId,
                          grade,
                          totalLaps,
                          fillWithBots,
                        })
                      }
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                    >
                      <Flag className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Room Turnamen &amp; Kode Invite</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="race-join-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Masukkan Kode Invite Balapan (6 Karakter)
                    </label>
                    <input
                      id="race-join-code"
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="CONTOH: R5T9KP"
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
                          name: playerName.trim() || 'Pembalap',
                          heroId,
                        })
                      }
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                      <span>Gabung Room Turnamen</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2: LOBBY WAITING ROOM */}
        {room && room.phase === 'lobby' && (
          <div className="w-full max-w-4xl rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl p-6 space-y-5">
            <div className="rounded-2xl bg-[#18273e] text-white p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold tracking-wider text-amber-300">
                  KODE INVITE TURNAMEN 20 PEMAIN · {room.totalLaps} PUTARAN · JENJANG {room.grade}
                </div>
                <div
                  data-testid="race-room-code"
                  className="font-mono-num text-4xl sm:text-5xl font-extrabold tracking-[0.22em] text-amber-300 mt-1"
                >
                  {room.code}
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Semua teman masuk 1 room ini, lalu saat dimulai otomatis dipisah ke 4 Dunia Heat (5 pembalap per Heat).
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
                        totalLaps: room.totalLaps,
                        fillWithBots: room.fillWithBots,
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
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>Pembalap Terdaftar ({humanCount}/20 Siswa{room.fillWithBots ? ' + Bot Pengisi hingga 20' : ''})</span>
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto">
                {room.participants.map((p) => {
                  const hero = HERO_PROFILES[p.heroId];
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl px-3 py-2 border flex items-center gap-2 ${
                        p.id === myParticipantId ? 'bg-amber-50 border-amber-400' : 'bg-white border-slate-200'
                      }`}
                    >
                      <img
                        src={hero.portraitUrl}
                        alt={hero.name}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1">
                          {p.isHost && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                          <span className="truncate">{p.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">Siap di Garis Start</div>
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
                  onClick={() => {
                    setSelectedTab('auto');
                    onStartTournament();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                >
                  <Flag className="w-4 h-4" aria-hidden="true" />
                  <span>Bagi ke 4 Heat &amp; Mulai Balapan!</span>
                </button>
              ) : (
                <span className="text-sm font-semibold text-slate-600">
                  Menunggu Host memulai pembagian 4 Heat...
                </span>
              )}
            </div>
          </div>
        )}

        {/* VIEW 3: TOURNAMENT BRACKET VIEW (4 HEATS -> 4-RACER FINAL -> CHAMPION) */}
        {room && room.phase !== 'lobby' && resolvedTab === 'bracket' && (
          <div className="w-full max-w-5xl rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-950">
                  {room.phase === 'finished'
                    ? `Juara 1 Kelas: ${room.championName ?? '-'}`
                    : room.phase === 'intermission'
                      ? 'Babak Penyisihan Selesai · 4 Juara Heat Lolos ke Final!'
                      : 'Bagan Turnamen 4 Heat Terpisah → Final 4 Besar'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Klik kartu Heat mana saja untuk masuk/menonton balapan di dunia lintasan tersebut.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {isHost && (room.phase === 'heats' || room.phase === 'intermission') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTab('final');
                      onStartFinal();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm border-2 border-slate-900 shadow-[0_3px_0_#b45309] cursor-pointer"
                  >
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                    <span>Mulai Grand Final 4 Besar!</span>
                  </button>
                )}
                {isHost && room.phase === 'finished' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTab('auto');
                      onStartTournament();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm border-2 border-slate-900 shadow-[0_3px_0_#b45309] cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Turnamen Baru</span>
                  </button>
                )}
              </div>
            </div>

            {/* 4 Heats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {room.heats.map((h) => {
                const isMyHeat = h.racers.some((r) => r.id === myParticipantId);
                return (
                  <div
                    key={h.id}
                    className={`rounded-xl border-2 p-4 bg-white ${
                      isMyHeat ? 'border-amber-500 ring-2 ring-amber-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div>
                        <div className="font-display font-extrabold text-sm text-[#18273e]">
                          {h.label} {isMyHeat ? '· Dunia Kamu' : ''}
                        </div>
                        <div className="text-xs text-slate-500">
                          {h.status === 'finished'
                            ? `Juara Heat: ${h.winnerName}`
                            : 'Balapan berlangsung (5 Pembalap)'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTab(h.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#18273e] hover:bg-[#233a5c] text-amber-100 text-xs font-bold cursor-pointer"
                      >
                        {isMyHeat && h.status === 'racing' ? 'Balap!' : 'Buka Lintasan'}
                      </button>
                    </div>
                    <div className="space-y-1">
                      {h.racers.map((r, idx) => (
                        <div
                          key={r.id}
                          className={`flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg ${
                            idx === 0 && h.status === 'finished'
                              ? 'bg-emerald-50 text-emerald-950 font-bold'
                              : r.id === myParticipantId
                                ? 'bg-amber-50 text-slate-950 font-bold'
                                : 'bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="truncate pr-2">
                            #{idx + 1} {r.name}
                            {idx === 0 && h.status === 'finished' ? ' · Lolos Final' : ''}
                          </span>
                          <span className="font-mono-num shrink-0">
                            {r.finished && r.finishMs
                              ? `${(r.finishMs / 1000).toFixed(1)}s`
                              : `Putaran ${r.lap}/${room.totalLaps}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Grand Final 4 Besar Panel */}
            {room.finalHeat && (
              <div className="rounded-xl bg-[#18273e] text-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 font-display font-extrabold text-base text-amber-300">
                    <Trophy className="w-5 h-5" aria-hidden="true" />
                    <span>Grand Final 4 Besar (Juara Tiap Heat)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTab('final')}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Masuk Sirkuit Final
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  {room.finalHeat.racers.map((r, idx) => (
                    <div
                      key={r.id}
                      className={`rounded-xl px-3 py-2.5 border ${
                        idx === 0 && room.phase === 'finished'
                          ? 'bg-amber-400 text-slate-950 border-white font-extrabold'
                          : 'bg-white/10 border-white/15 text-white'
                      }`}
                    >
                      <div className="text-xs font-mono-num opacity-80">Posisi #{idx + 1}</div>
                      <div className="font-bold text-sm truncate mt-0.5">{r.name}</div>
                      <div className="text-[11px] font-mono-num opacity-85 mt-0.5">
                        {r.finished && r.finishMs
                          ? `Finis ${(r.finishMs / 1000).toFixed(1)}s`
                          : room.finalHeat?.status === 'pending'
                            ? 'Siap di Final'
                            : `Putaran ${r.lap}/${room.totalLaps}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW 4: ACTIVE 3D CHASE-CAM CIRCUIT RACE FOR SELECTED HEAT (ISOLATED 5-RACER WORLD) */}
        {room && room.phase !== 'lobby' && resolvedTab !== 'bracket' && activeHeat && (
          <div className="relative w-full h-full overflow-hidden">
            <RaceTrackCanvas
              ref={canvasRef}
              heat={activeHeat}
              totalLaps={room.totalLaps}
              myParticipantId={myParticipantId}
              latestEvent={latestEvent}
              quizPaused={Boolean(turboQuiz)}
              onSyncProgress={onSyncProgress}
              onUseItem={onUseItem}
              onHudUpdate={setRaceHud}
            />

            {/* TOP-LEFT ARCADE HUD: Circular Circuit Radar Minimap + Position/Lap + Compact 5-Racer Standings */}
            <div className="absolute top-3 left-3 sm:left-4 z-20 pointer-events-none flex items-start gap-2.5">
              {/* Circular Radar Minimap (matching balapan_5 top-left radar!) */}
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-white/35 shadow-xl relative shrink-0 overflow-hidden"
                style={{ backgroundColor: 'rgba(10, 18, 32, 0.84)' }}
                aria-hidden="true"
              >
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <path
                    d={MINIMAP_SVG_PATH}
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.55)"
                    strokeWidth="6.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d={MINIMAP_SVG_PATH}
                    fill="none"
                    stroke="#f8fafc"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                  {raceHud.minimapRacers.map((mr) => {
                    const pt = projectTrackToMinimap(mr.s);
                    return (
                      <circle
                        key={mr.id}
                        cx={pt.x}
                        cy={pt.y}
                        r={mr.isMe ? 5.2 : 3.4}
                        fill={mr.isMe ? '#facc15' : mr.color}
                        stroke="#0f172a"
                        strokeWidth={mr.isMe ? 1.8 : 1.1}
                      />
                    );
                  })}
                </svg>
                <div className="absolute bottom-1 inset-x-0 text-center text-[8px] font-extrabold tracking-widest text-amber-300">
                  MAP 2.5 KM
                </div>
              </div>

              <div className="space-y-2">
                <div
                  className="rounded-xl px-3.5 py-2 border-2 border-amber-400/70 shadow-lg text-white"
                  style={{ backgroundColor: 'rgba(12, 22, 38, 0.88)' }}
                >
                  <div className="flex items-center gap-3.5">
                    <div>
                      <div className="text-[10px] font-bold tracking-wider text-amber-300">POSISI</div>
                      <div
                        data-testid="race-hud-position"
                        className="font-mono-num italic font-black text-2xl text-white leading-none"
                      >
                        #{raceHud.position}
                        <span className="text-sm text-slate-300">/{raceHud.totalRacers}</span>
                      </div>
                    </div>
                    <div className="h-7 w-px bg-white/20" />
                    <div>
                      <div className="text-[10px] font-bold tracking-wider text-sky-300">PUTARAN</div>
                      <div
                        data-testid="race-hud-lap"
                        className="font-mono-num italic font-black text-2xl text-white leading-none"
                      >
                        {raceHud.lap}
                        <span className="text-sm text-slate-300">/{room.totalLaps}</span>
                      </div>
                    </div>
                  </div>
                  {raceHud.isSpectating && (
                    <div className="mt-1 text-[11px] font-bold text-sky-300">
                      Mode Penonton · {activeHeat.label}
                    </div>
                  )}
                </div>

                {/* Compact 5-racer standings in THIS isolated Heat */}
                <div
                  className="rounded-xl px-3 py-2 border border-white/20 shadow-md w-48 hidden lg:block"
                  style={{ backgroundColor: 'rgba(12, 22, 38, 0.82)' }}
                >
                  <div className="text-[10px] font-extrabold tracking-wider text-amber-300 mb-1 truncate">
                    {activeHeat.label.toUpperCase()}
                  </div>
                  <div className="space-y-0.5">
                    {activeHeat.racers.map((r, idx) => (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between text-[11px] px-1.5 py-0.5 rounded ${
                          r.id === myParticipantId
                            ? 'bg-amber-400/25 text-amber-200 font-bold'
                            : 'text-slate-100'
                        }`}
                      >
                        <span className="truncate pr-1">
                          #{idx + 1} {r.name}
                        </span>
                        <span className="font-mono-num text-[10px] text-amber-200 shrink-0">
                          {r.finished ? 'FINIS' : `L${r.lap}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* TOP-CENTER ARCADE NITRO / TURBO BAR */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1">
              <div
                className="w-48 sm:w-64 h-5 rounded-md border-2 border-slate-900 overflow-hidden shadow-lg"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.88)',
                  transform: 'skewX(-16deg)',
                }}
              >
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.round(Math.max(4, Math.min(100, raceHud.nitroRatio * 100)))}%`,
                    background:
                      raceHud.turboRemaining > 0
                        ? 'linear-gradient(90deg, #0284c7 0%, #38bdf8 55%, #e0f2fe 100%)'
                        : 'linear-gradient(90deg, #ea580c 0%, #f59e0b 65%, #fde047 100%)',
                  }}
                />
              </div>
              <div
                className="px-2.5 py-0.5 rounded text-[10px] font-extrabold tracking-widest uppercase text-white"
                style={{ backgroundColor: 'rgba(12, 22, 38, 0.80)' }}
              >
                {raceHud.turboRemaining > 0
                  ? 'NOS TURBO AKTIF!'
                  : raceHud.stunRemaining > 0
                    ? 'TERKENA BOM!'
                    : raceHud.shieldActive
                      ? 'TAMENG ILMU AKTIF'
                      : raceHud.nitroRatio >= 0.3
                        ? 'NOS SIAP · TEKAN SHIFT'
                        : 'ISI NOS DARI PETIR BIRU'}
              </div>
            </div>

            {/* TOP-RIGHT ARCADE HUD: Slanted KM/H + TIME + Kuis Turbo Button */}
            <div className="absolute top-3 right-3 sm:right-4 z-20 flex flex-col items-end gap-2">
              <div
                className="rounded-xl px-4 py-2 border-2 border-sky-400/60 shadow-lg text-right pointer-events-none"
                style={{ backgroundColor: 'rgba(12, 22, 38, 0.88)' }}
              >
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="text-[11px] font-extrabold italic text-sky-300 tracking-wider">
                    KM/H
                  </span>
                  <span
                    data-testid="race-hud-speed"
                    className="font-mono-num italic font-black text-3xl text-white leading-none"
                  >
                    {raceHud.speedKmh}
                  </span>
                </div>
                <div className="font-mono-num italic text-xs font-bold text-amber-300 mt-0.5">
                  TIME {String(Math.floor(raceHud.elapsedSec / 60)).padStart(2, '0')}:
                  {String(Math.floor(raceHud.elapsedSec % 60)).padStart(2, '0')}
                </div>
              </div>

              {!raceHud.isSpectating && !raceHud.finished && activeHeat.status === 'racing' && (
                <button
                  type="button"
                  onClick={openTurboQuiz}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xs sm:text-sm border-2 border-slate-900 shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Kuis Turbo (+NOS &amp; Bom)</span>
                </button>
              )}

              {latestEvent && latestEvent.heatId === activeHeat.id && (
                <div
                  className="rounded-xl px-3 py-1.5 text-xs font-bold text-white border border-amber-300/40 shadow-md max-w-xs"
                  style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
                >
                  {latestEvent.item === 'bomb'
                    ? latestEvent.blockedByShield
                      ? `${latestEvent.targetName} menangkis bom dari ${latestEvent.attackerName}!`
                      : `${latestEvent.attackerName} melempar BOM ke ${latestEvent.targetName}!`
                    : latestEvent.item === 'turbo'
                      ? `${latestEvent.attackerName} menyalakan NOS Turbo!`
                      : `${latestEvent.attackerName} menyalakan Tameng Ilmu!`}
                </div>
              )}

              {isHost &&
                (room.phase === 'intermission' || activeHeat.status === 'finished') &&
                room.phase !== 'finished' && (
                  <button
                    type="button"
                    onClick={() => setSelectedTab('bracket')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-xs border-2 border-slate-900 shadow-lg cursor-pointer"
                  >
                    <GitBranch className="w-4 h-4" aria-hidden="true" />
                    <span>Lihat Bagan &amp; Lanjut Final</span>
                  </button>
                )}
            </div>

            {/* BOTTOM-LEFT: Big Arcade Left / Right Steering Buttons (matching balapan_5!) */}
            {!raceHud.isSpectating && activeHeat.status === 'racing' && !raceHud.finished && (
              <div className="absolute bottom-4 left-4 sm:left-6 z-20 flex items-end gap-3 select-none">
                <button
                  type="button"
                  data-testid="race-steer-left"
                  aria-label="Belok Kiri"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    canvasRef.current?.setTouchControl('left', true);
                  }}
                  onPointerUp={() => canvasRef.current?.setTouchControl('left', false)}
                  onPointerCancel={() => canvasRef.current?.setTouchControl('left', false)}
                  onPointerLeave={() => canvasRef.current?.setTouchControl('left', false)}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex flex-col items-center justify-center shadow-xl cursor-pointer transition-transform ${
                    raceHud.activeControl.left
                      ? 'bg-amber-400 text-slate-950 border-white scale-95'
                      : 'text-white border-white/55 hover:border-amber-300'
                  }`}
                  style={
                    raceHud.activeControl.left
                      ? undefined
                      : { backgroundColor: 'rgba(15, 23, 42, 0.62)' }
                  }
                >
                  <ChevronLeft className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.8]" aria-hidden="true" />
                  <span className="text-[10px] font-extrabold tracking-wide -mt-1">A / ←</span>
                </button>

                <button
                  type="button"
                  data-testid="race-steer-right"
                  aria-label="Belok Kanan"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    canvasRef.current?.setTouchControl('right', true);
                  }}
                  onPointerUp={() => canvasRef.current?.setTouchControl('right', false)}
                  onPointerCancel={() => canvasRef.current?.setTouchControl('right', false)}
                  onPointerLeave={() => canvasRef.current?.setTouchControl('right', false)}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex flex-col items-center justify-center shadow-xl cursor-pointer transition-transform ${
                    raceHud.activeControl.right
                      ? 'bg-amber-400 text-slate-950 border-white scale-95'
                      : 'text-white border-white/55 hover:border-amber-300'
                  }`}
                  style={
                    raceHud.activeControl.right
                      ? undefined
                      : { backgroundColor: 'rgba(15, 23, 42, 0.62)' }
                  }
                >
                  <ChevronRight className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.8]" aria-hidden="true" />
                  <span className="text-[10px] font-extrabold tracking-wide -mt-1">D / →</span>
                </button>
              </div>
            )}

            {/* BOTTOM-CENTER: Clean Windows & MacBook Keyboard Controls Hint */}
            {!raceHud.isSpectating && activeHeat.status === 'racing' && !raceHud.finished && (
              <div
                className="hidden md:flex absolute bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none items-center gap-3 px-3.5 py-1.5 rounded-xl border border-white/20 text-[11px] font-bold text-slate-100 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(12, 22, 38, 0.78)' }}
              >
                <span>← → / A D : Belok</span>
                <span className="text-white/30">·</span>
                <span>↑ ↓ / W S : Gas &amp; Rem</span>
                <span className="text-white/30">·</span>
                <span className="text-rose-300">Spasi : Lempar Bom</span>
                <span className="text-white/30">·</span>
                <span className="text-sky-300">Shift : NOS</span>
              </div>
            )}

            {/* BOTTOM-RIGHT: Dedicated Circular BOM & NOS Buttons + Sculpted Brake & Gas Pedals (matching balapan_5!) */}
            {!raceHud.isSpectating && activeHeat.status === 'racing' && !raceHud.finished && (
              <div className="absolute bottom-4 right-4 sm:right-6 z-20 flex flex-col items-end gap-3 select-none">
                {/* Circular Action Buttons directly above pedals: Lempar Bom & NOS */}
                <div className="flex items-center gap-3">
                  {/* Dedicated Throw Bomb Button */}
                  <button
                    type="button"
                    data-testid="race-bomb-button"
                    disabled={raceHud.bombCount <= 0}
                    onClick={() => canvasRef.current?.triggerThrowBomb()}
                    className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full border-2 flex flex-col items-center justify-center shadow-xl transition-transform cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                      raceHud.bombCount > 0
                        ? 'bg-rose-600 hover:bg-rose-500 active:scale-95 text-white border-rose-200 ring-4 ring-rose-500/35'
                        : 'text-slate-300 border-white/35'
                    }`}
                    style={
                      raceHud.bombCount > 0
                        ? undefined
                        : { backgroundColor: 'rgba(15, 23, 42, 0.65)' }
                    }
                    title="Lempar Bom ke lawan terdekat di Heat ini (Spasi / E / B)"
                  >
                    <Bomb className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true" />
                    <span className="text-[9px] font-extrabold tracking-wider leading-none mt-0.5">
                      BOM
                    </span>
                    <span className="text-[8px] font-bold opacity-85 leading-none mt-0.5">
                      Spasi
                    </span>
                    {raceHud.bombCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-amber-400 text-slate-950 border-2 border-slate-900 font-mono-num text-xs font-black flex items-center justify-center">
                        {raceHud.bombCount}
                      </span>
                    )}
                  </button>

                  {/* Dedicated Glowing Cyan NOS Turbo Button */}
                  <button
                    type="button"
                    data-testid="race-nos-button"
                    disabled={raceHud.nitroRatio < 0.3 || raceHud.turboRemaining > 0.2}
                    onClick={() => canvasRef.current?.triggerNosBoost()}
                    className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full border-2 flex flex-col items-center justify-center shadow-xl transition-transform cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                      raceHud.nitroRatio >= 0.3 && raceHud.turboRemaining <= 0.2
                        ? 'bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 border-white ring-4 ring-sky-400/40'
                        : 'text-sky-200 border-sky-300/45'
                    }`}
                    style={
                      raceHud.nitroRatio >= 0.3 && raceHud.turboRemaining <= 0.2
                        ? undefined
                        : { backgroundColor: 'rgba(12, 26, 48, 0.72)' }
                    }
                    title="Aktifkan NOS Turbo (Shift / F)"
                  >
                    <Zap className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true" />
                    <span className="text-[10px] font-black italic tracking-wider leading-none mt-0.5">
                      NOS
                    </span>
                    <span className="text-[8px] font-bold opacity-85 leading-none mt-0.5">
                      Shift
                    </span>
                  </button>
                </div>

                {/* Sculpted Metallic Brake (REM) & Tall Gas (GAS) Pedals (matching balapan_5!) */}
                <div className="flex items-end gap-3">
                  {/* Brake Pedal (REM) */}
                  <button
                    type="button"
                    data-testid="race-pedal-brake"
                    aria-label="Rem"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      canvasRef.current?.setTouchControl('brake', true);
                    }}
                    onPointerUp={() => canvasRef.current?.setTouchControl('brake', false)}
                    onPointerCancel={() => canvasRef.current?.setTouchControl('brake', false)}
                    onPointerLeave={() => canvasRef.current?.setTouchControl('brake', false)}
                    className={`w-16 h-20 sm:w-[68px] sm:h-[84px] rounded-xl border-2 flex flex-col items-center justify-between py-2 px-2 shadow-xl cursor-pointer transition-transform ${
                      raceHud.activeControl.brake
                        ? 'bg-rose-600 text-white border-white scale-95 translate-y-1'
                        : 'text-slate-100 border-white/55 hover:border-rose-300'
                    }`}
                    style={
                      raceHud.activeControl.brake
                        ? undefined
                        : { backgroundColor: 'rgba(20, 28, 44, 0.74)' }
                    }
                  >
                    <span className="text-[10px] font-black tracking-wider text-rose-300">REM</span>
                    <div className="w-full space-y-1.5 px-1" aria-hidden="true">
                      <div className="h-1.5 rounded-full bg-white/45" />
                      <div className="h-1.5 rounded-full bg-white/45" />
                      <div className="h-1.5 rounded-full bg-white/45" />
                    </div>
                    <span className="text-[9px] font-bold opacity-85">S / ↓</span>
                  </button>

                  {/* Tall Gas Pedal (GAS) */}
                  <button
                    type="button"
                    data-testid="race-pedal-gas"
                    aria-label="Gas"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      canvasRef.current?.setTouchControl('gas', true);
                    }}
                    onPointerUp={() => canvasRef.current?.setTouchControl('gas', false)}
                    onPointerCancel={() => canvasRef.current?.setTouchControl('gas', false)}
                    onPointerLeave={() => canvasRef.current?.setTouchControl('gas', false)}
                    className={`w-16 h-28 sm:w-[74px] sm:h-[118px] rounded-xl border-2 flex flex-col items-center justify-between py-2.5 px-2 shadow-xl cursor-pointer transition-transform ${
                      raceHud.activeControl.gas
                        ? 'bg-amber-400 text-slate-950 border-white scale-95 translate-y-1'
                        : 'text-slate-100 border-amber-300/75 hover:border-amber-300'
                    }`}
                    style={
                      raceHud.activeControl.gas
                        ? undefined
                        : { backgroundColor: 'rgba(20, 28, 44, 0.78)' }
                    }
                  >
                    <span
                      className={`text-[11px] font-black tracking-wider ${
                        raceHud.activeControl.gas ? 'text-slate-950' : 'text-amber-300'
                      }`}
                    >
                      GAS
                    </span>
                    <div className="w-full space-y-2 px-1" aria-hidden="true">
                      <div className="h-1.5 rounded-full bg-current opacity-45" />
                      <div className="h-1.5 rounded-full bg-current opacity-45" />
                      <div className="h-1.5 rounded-full bg-current opacity-45" />
                      <div className="h-1.5 rounded-full bg-current opacity-45" />
                    </div>
                    <span className="text-[10px] font-bold opacity-90">W / ↑</span>
                  </button>
                </div>
              </div>
            )}

            {/* Status Banner on Heat Finish */}
            {(raceHud.finished || activeHeat.status === 'finished') && (
              <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl px-6 py-4 flex flex-wrap items-center gap-4">
                <div>
                  <div className="font-display font-extrabold text-base text-slate-950">
                    {activeHeat.id === 'final'
                      ? `Juara Grand Final: ${activeHeat.winnerName ?? '-'}`
                      : `Finis! Juara ${activeHeat.label}: ${activeHeat.winnerName ?? 'Menunggu garis finis...'}`}
                  </div>
                  <div className="text-xs text-slate-600">
                    Buka Bagan Turnamen untuk melihat 4 pemenang Heat yang melaju ke Final 4 Besar.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTab('bracket')}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm border-2 border-slate-900 cursor-pointer"
                >
                  Buka Bagan Turnamen
                </button>
              </div>
            )}

            {/* Mid-Race Educational Turbo Quiz Popup */}
            {turboQuiz && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-40 bg-slate-950/65 flex items-center justify-center p-4"
              >
                <div className="w-full max-w-lg rounded-2xl bg-[#fbf8f1] border-2 border-[#18273e] shadow-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <Flame className="w-4 h-4" aria-hidden="true" />
                      <span>Kuis Turbo Kilat · {turboQuiz.question.category}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setTurboQuiz(null)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                  <h3 className="font-display font-extrabold text-lg text-slate-950 leading-snug">
                    {turboQuiz.question.prompt}
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {turboQuiz.shuffledOptions.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => answerTurboQuiz(idx)}
                        className="px-4 py-2.5 rounded-xl bg-white hover:bg-amber-50 border-2 border-slate-300 hover:border-amber-500 text-left text-sm font-semibold text-slate-900 cursor-pointer"
                      >
                        {String.fromCharCode(65 + idx)}. {opt}
                      </button>
                    ))}
                  </div>
                  {turboQuiz.feedback && (
                    <div className="text-xs font-bold text-rose-700">{turboQuiz.feedback}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
