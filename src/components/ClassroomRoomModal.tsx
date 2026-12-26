import React, { useEffect, useState } from 'react';
import { Check, Copy, Crown, Link2, Play, RefreshCw, Trophy, Users, X } from 'lucide-react';
import { HERO_LIST } from '../game/assets';
import type { GradeLevel, HeroId } from '../game/types';
import type { RoomPublicState } from '../server/roomStore';

interface ClassroomRoomModalProps {
  initialRoomCode?: string;
  defaultName: string;
  defaultGrade: GradeLevel;
  room: RoomPublicState | null;
  myParticipantId: string | null;
  hostToken: string | null;
  errorMessage: string | null;
  onCreateRoom: (params: {
    name: string;
    heroId: HeroId;
    grade: GradeLevel;
    targetLevels: number;
  }) => void;
  onJoinRoom: (params: { code: string; name: string; heroId: HeroId }) => void;
  onStartRace: () => void;
  onLeaveRoom: () => void;
  onClearError: () => void;
  onClose: () => void;
}

const GRADES: GradeLevel[] = ['SD', 'SMP', 'SMA-SMK'];
const TARGET_OPTIONS = [
  { value: 1, label: 'Sprint 1 Dunia', desc: 'Cepat-cepatan Math World (~2 menit)' },
  { value: 2, label: 'Estafet 2 Dunia', desc: 'Math World + Science Lab' },
  { value: 4, label: 'Turnamen 4 Dunia', desc: 'Semua 4 Dunia Eduverse' },
];

export function ClassroomRoomModal({
  initialRoomCode = '',
  defaultName,
  defaultGrade,
  room,
  myParticipantId,
  hostToken,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onStartRace,
  onLeaveRoom,
  onClearError,
  onClose,
}: ClassroomRoomModalProps) {
  const [modeTab, setModeTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState(defaultName || 'Tim Eduverse');
  const [heroId, setHeroId] = useState<HeroId>('arka');
  const [grade, setGrade] = useState<GradeLevel>(defaultGrade);
  const [targetLevels, setTargetLevels] = useState<number>(1);
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode.toUpperCase());
      setModeTab('join');
    }
  }, [initialRoomCode]);

  const isHost = Boolean(hostToken && room?.participants.some((p) => p.id === myParticipantId && p.isHost));

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const inviteUrl = room
    ? `${window.location.origin}${window.location.pathname}?room=${room.code}`
    : '';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-[#18273e] text-white">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="classroom-modal-title" className="font-display text-xl sm:text-2xl font-extrabold">
                Kompetisi 1 Kelas · Balapan Cepat
              </h2>
              <p className="text-xs sm:text-sm text-amber-100/90">
                Undang teman sekelas pakai kode room unik — siapa tercepat menaklukkan dunia, dia Juara 1!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kompetisi kelas"
            className="p-2 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-400 text-rose-900 text-sm font-medium flex items-center justify-between gap-3"
            >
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

          {/* VIEW A: Not yet in a room -> Create OR Join */}
          {!room ? (
            <>
              {/* Clean Segmented Tabs */}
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
                  Buat Room Baru (Host / Guru)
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

              {/* Common: Player Name + Hero Selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="race-player-name" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Nama Kamu / Nama Regu
                  </label>
                  <input
                    id="race-player-name"
                    type="text"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Contoh: Raka 8A / Regu Rajawali"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <span className="block text-sm font-bold text-slate-800 mb-1.5">Pilih Karakter Utama</span>
                  <div className="grid grid-cols-4 gap-2">
                    {HERO_LIST.map((h) => {
                      const active = heroId === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setHeroId(h.id)}
                          className={`p-2 rounded-xl border-2 text-center transition-colors cursor-pointer ${
                            active
                              ? 'border-[#18273e] bg-amber-100'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <img
                            src={h.portraitUrl}
                            alt={h.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover mx-auto border border-slate-300"
                          />
                          <div className="text-xs font-bold text-slate-900 mt-1">{h.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {modeTab === 'create' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-1.5">Jenjang Soal Kelas</span>
                      <div className="grid grid-cols-3 gap-2">
                        {GRADES.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGrade(g)}
                            className={`py-2.5 px-3 rounded-xl border font-display font-bold text-sm cursor-pointer ${
                              grade === g
                                ? 'bg-[#18273e] text-amber-100 border-[#18273e]'
                                : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-sm font-bold text-slate-800 mb-1.5">Format Balapan</span>
                      <div className="space-y-2">
                        {TARGET_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setTargetLevels(opt.value)}
                            className={`w-full px-3.5 py-2 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                              targetLevels === opt.value
                                ? 'bg-[#18273e] text-white border-[#18273e]'
                                : 'bg-white text-slate-900 border-slate-300 hover:bg-amber-50'
                            }`}
                          >
                            <div>
                              <div className="font-display font-bold text-sm">{opt.label}</div>
                              <div
                                className={`text-xs ${
                                  targetLevels === opt.value ? 'text-amber-200' : 'text-slate-500'
                                }`}
                              >
                                {opt.desc}
                              </div>
                            </div>
                            {targetLevels === opt.value && <Check className="w-4 h-4 text-amber-300" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onCreateRoom({
                          name: playerName.trim() || 'Ketua Kelas',
                          heroId,
                          grade,
                          targetLevels,
                        })
                      }
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Room &amp; Kode Invite Baru</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="join-room-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Masukkan Kode Invite (6 Karakter)
                    </label>
                    <input
                      id="join-room-code"
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="CONTOH: K7M4XP"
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
                          name: playerName.trim() || 'Peserta',
                          heroId,
                        })
                      }
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                      <span>Gabung ke Room Kelas</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* VIEW B: Live Connected Classroom Lobby */
            <div className="space-y-5">
              {/* Giant Invite Code Banner */}
              <div className="rounded-2xl bg-[#18273e] text-white p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold tracking-wider text-amber-300">
                    KODE INVITE ROOM KELAS · JENJANG {room.grade} · TARGET {room.targetLevels} DUNIA
                  </div>
                  <div
                    data-testid="classroom-room-code"
                    className="font-mono-num text-4xl sm:text-5xl font-extrabold tracking-[0.22em] text-amber-300 mt-1"
                  >
                    {room.code}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Bagikan kode atau tautan ini ke teman sekelas. Setiap room baru selalu menghasilkan kode baru.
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
                          targetLevels: room.targetLevels,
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

              {/* Live Connected Participants */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Peserta di Room ({room.participants.length} Terhubung)
                  </h3>
                  <span className="text-xs text-slate-600">
                    {room.status === 'racing' ? 'Balapan sedang berlangsung' : 'Menunggu Host memulai balapan'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {room.participants.map((p) => (
                    <div
                      key={p.id}
                      className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        p.id === myParticipantId
                          ? 'bg-amber-50 border-amber-500'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                          <span>{p.name}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.id === myParticipantId ? 'Kamu' : p.isHost ? 'Host Kelas' : 'Peserta'}
                          {!p.connected ? ' · Offline' : ''}
                        </div>
                      </div>
                      <span className="text-xs font-mono-num font-bold text-slate-700 shrink-0">
                        {p.finished ? 'FINIS' : p.score > 0 ? `${p.score} pt` : 'Siap'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lobby Controls */}
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  Keluar Room
                </button>

                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartRace}
                    className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                    <span>Mulai Balapan Kelas!</span>
                  </button>
                ) : (
                  <div className="text-sm font-semibold text-slate-700">
                    Menunggu <strong>{room.hostName}</strong> menekan tombol Mulai Balapan...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
