import React from 'react';
import { ArrowRight, Award, Play, RotateCcw, Star, Trophy } from 'lucide-react';
import { HERO_PROFILES } from '../game/assets';
import type { LeaderboardEntry, RunSnapshot } from '../game/types';
import type { RoomPublicState } from '../server/roomStore';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function PauseModal({
  levelTitle,
  onResume,
  onRestart,
  onReturnTitle,
}: {
  levelTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/72"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl p-6 text-center">
        <p className="text-xs font-bold tracking-wide text-slate-500">{levelTitle}</p>
        <h2 id="pause-title" className="font-display text-3xl font-extrabold text-[#18273e] mt-1">
          Permainan Dijeda
        </h2>
        <p className="text-sm text-slate-600 mt-2">
          Ambil napas sejenak atau diskusikan strategi kerja sama dengan kelompokmu.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            <span>Lanjutkan Permainan</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm border border-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Ulangi Level Ini</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full px-5 py-2.5 rounded-xl text-slate-700 hover:bg-slate-200/70 font-semibold text-sm cursor-pointer"
          >
            Kembali ke Menu Utama
          </button>
        </div>
      </div>
    </div>
  );
}

export function OutcomeModal({
  snapshot,
  leaderboard,
  classroomRoom,
  myParticipantId,
  onOpenClassroomLobby,
  onPrimaryAction,
  onReturnTitle,
}: {
  snapshot: RunSnapshot;
  leaderboard: LeaderboardEntry[];
  classroomRoom?: RoomPublicState | null;
  myParticipantId?: string | null;
  onOpenClassroomLobby?: () => void;
  onPrimaryAction: () => void;
  onReturnTitle: () => void;
}) {
  const isVictory = snapshot.outcome === 'victory';
  const isLevelClear = snapshot.outcome === 'level_clear';
  const isDefeat = snapshot.outcome === 'game_over';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl">
        {/* Header */}
        <div
          className={`px-6 py-5 text-white ${
            isDefeat ? 'bg-[#7f1d1d]' : 'bg-[#18273e]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wide text-amber-300">
                {snapshot.teamName} · Jenjang {snapshot.grade} · {snapshot.worldTitle}
              </p>
              <h2 id="outcome-modal-title" className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
                {isVictory
                  ? 'Petualangan Eduverse Tuntas!'
                  : isLevelClear
                    ? 'Dunia Berhasil Ditaklukkan!'
                    : 'Nyawa Tim Habis'}
              </h2>
            </div>

            {!isDefeat && (
              <div className="flex items-center gap-1" aria-label={`Peringkat ${snapshot.stars} dari 3 bintang`}>
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-7 h-7 ${
                      s <= snapshot.stars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-500'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* 3 Mastery / Progress Stat Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-bold text-slate-500">SKOR TIM</div>
              <div className="font-mono-num text-2xl font-bold text-[#18273e] mt-1">
                {Math.round(snapshot.teamScore)}
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                Rekor: {Math.round(snapshot.bestScore)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-bold text-slate-500">WAKTU</div>
              <div className="font-mono-num text-2xl font-bold text-[#18273e] mt-1">
                {formatTime(snapshot.elapsedSeconds)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Durasi misi</div>
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-slate-200">
              <div className="text-xs font-bold text-slate-500">
                {isDefeat ? 'PROGRES KUNCI' : 'SISA NYAWA'}
              </div>
              <div className="font-mono-num text-2xl font-bold text-[#18273e] mt-1">
                {isDefeat
                  ? `${snapshot.keysCollected}/${snapshot.keysRequired}`
                  : `${snapshot.heartsRemaining}/${snapshot.maxHearts}`}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {isDefeat ? 'Kunci terkumpul' : 'Kerja sama solid'}
              </div>
            </div>
          </div>

          {/* Individual Player Contribution Breakdown */}
          <div>
            <h3 className="font-display text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>Kontribusi Tiap Anggota Tim</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {snapshot.players.map((p) => {
                const hero = HERO_PROFILES[p.heroId];
                return (
                  <div
                    key={p.slotIndex}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center font-display font-bold text-xs text-white"
                        style={{ backgroundColor: hero.accentColor }}
                      >
                        P{p.slotIndex + 1}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {p.name}
                          {p.controlMode === 'bot' ? ' (Bot)' : ''}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.correctAnswers} jawaban tepat
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-base font-bold text-slate-900">
                      +{Math.round(p.contribution)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Classroom Competition Podium when in a room */}
          {classroomRoom && (
            <div>
              <h3 className="font-display text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Podium Kompetisi Kelas · Room {classroomRoom.code} (Live)</span>
              </h3>
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-bold">Juara</th>
                      <th className="py-2 px-3 font-bold">Peserta / Regu</th>
                      <th className="py-2 px-3 font-bold">Status</th>
                      <th className="py-2 px-3 font-bold text-right">Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {classroomRoom.participants.map((p, idx) => (
                      <tr
                        key={p.id}
                        className={
                          p.id === myParticipantId
                            ? 'bg-amber-50 font-bold'
                            : idx === 0
                              ? 'bg-emerald-50/50 font-semibold'
                              : ''
                        }
                      >
                        <td className="py-2 px-3 font-mono-num">#{idx + 1}</td>
                        <td className="py-2 px-3 text-slate-900">
                          {p.name}
                          {p.id === myParticipantId ? ' (Kamu)' : ''}
                        </td>
                        <td className="py-2 px-3 font-mono-num text-slate-600">
                          {p.finished
                            ? `Finis ${((p.finishMs ?? 0) / 1000).toFixed(1)} detik`
                            : `Dunia ${p.levelIndex + 1} · ${p.keysCollected}/3 Kunci`}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-num font-bold text-[#18273e]">
                          {p.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Local Leaderboard Table (shown on Final Victory when not in a classroom room) */}
          {!classroomRoom && isVictory && leaderboard.length > 0 && (
            <div>
              <h3 className="font-display text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Papan Skor Kelas (Leaderboard)</span>
              </h3>
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-bold">#</th>
                      <th className="py-2 px-3 font-bold">Nama Tim</th>
                      <th className="py-2 px-3 font-bold">Jenjang</th>
                      <th className="py-2 px-3 font-bold text-right">Waktu</th>
                      <th className="py-2 px-3 font-bold text-right">Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {leaderboard.slice(0, 5).map((entry, idx) => (
                      <tr key={entry.id} className={idx === 0 ? 'bg-amber-50/60 font-semibold' : ''}>
                        <td className="py-2 px-3 font-mono-num">{idx + 1}</td>
                        <td className="py-2 px-3 text-slate-900">{entry.teamName}</td>
                        <td className="py-2 px-3 text-slate-600">{entry.grade}</td>
                        <td className="py-2 px-3 text-right font-mono-num text-slate-600">
                          {formatTime(entry.clearSeconds)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-num font-bold text-[#18273e]">
                          {Math.round(entry.score)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-5 py-2.5 rounded-xl font-semibold text-sm text-slate-700 hover:bg-slate-200/80 cursor-pointer"
            >
              Menu Utama
            </button>

            {classroomRoom && onOpenClassroomLobby && (
              <button
                type="button"
                onClick={onOpenClassroomLobby}
                className="px-5 py-2.5 rounded-xl bg-[#18273e] hover:bg-[#243a5c] text-amber-100 font-bold text-sm cursor-pointer"
              >
                Lobi Room / Ganti Kode
              </button>
            )}

            <button
              type="button"
              data-start="true"
              onClick={onPrimaryAction}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer whitespace-nowrap"
            >
              {isLevelClear ? (
                <>
                  <span>Lanjut ke Dunia Berikutnya</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              ) : isVictory ? (
                <>
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Main Lagi dari Level 1</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Coba Lagi</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
