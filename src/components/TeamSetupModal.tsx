import React, { useState } from 'react';
import { Bot, Check, Lock, Play, User, X } from 'lucide-react';
import { HERO_LIST, SLOT_CONTROLS } from '../game/assets';
import { LEVELS } from '../game/levels';
import type { GradeLevel, PlayerSlotConfig } from '../game/types';

interface TeamSetupModalProps {
  teamName: string;
  grade: GradeLevel;
  playerSlots: PlayerSlotConfig[];
  selectedLevelIndex: number;
  highestUnlockedLevel: number;
  onChangeTeamName: (name: string) => void;
  onChangeGrade: (grade: GradeLevel) => void;
  onChangeSlots: (slots: PlayerSlotConfig[]) => void;
  onSelectLevel: (index: number) => void;
  onClose: () => void;
  onStartGame: () => void;
}

const GRADES: Array<{ value: GradeLevel; label: string; desc: string }> = [
  { value: 'SD', label: 'SD', desc: 'Dasar & logika ceria' },
  { value: 'SMP', label: 'SMP', desc: 'Aljabar, IPA & Nusantara' },
  { value: 'SMA-SMK', label: 'SMA / SMK', desc: 'Analisis & ekologi lanjut' },
];

export function TeamSetupModal({
  teamName,
  grade,
  playerSlots,
  selectedLevelIndex,
  highestUnlockedLevel,
  onChangeTeamName,
  onChangeGrade,
  onChangeSlots,
  onSelectLevel,
  onClose,
  onStartGame,
}: TeamSetupModalProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const enabledCount = playerSlots.filter((s) => s.enabled).length;

  const toggleSlotEnabled = (slotIndex: number) => {
    if (slotIndex < 2) return; // Minimum 2 co-op characters in team
    onChangeSlots(
      playerSlots.map((slot) =>
        slot.slotIndex === slotIndex ? { ...slot, enabled: !slot.enabled } : slot
      )
    );
  };

  const toggleControlMode = (slotIndex: number) => {
    if (slotIndex === 0) return; // Player 1 always human
    onChangeSlots(
      playerSlots.map((slot) =>
        slot.slotIndex === slotIndex
          ? { ...slot, controlMode: slot.controlMode === 'human' ? 'bot' : 'human' }
          : slot
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-[#f2eadb]">
          <div>
            <h2 id="setup-modal-title" className="font-display text-2xl font-extrabold text-[#18273e]">
              Persiapan Tim &amp; Pilihan Karakter
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Atur 2–4 pemain lokal di 1 perangkat (bisa dibantu rekan Bot Co-op) dan pilih jenjang soal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan tim"
            className="p-2 rounded-lg text-slate-700 hover:bg-slate-200/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Row 1: Team Name + School Grade */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="team-name-input" className="block text-sm font-bold text-slate-800 mb-1.5">
                Nama Kelompok / Kelas
              </label>
              <input
                id="team-name-input"
                type="text"
                maxLength={28}
                value={teamName}
                onChange={(e) => onChangeTeamName(e.target.value)}
                placeholder="Contoh: Tim Nusantara 8B"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <span className="block text-sm font-bold text-slate-800 mb-1.5">
                Target Jenjang Materi
              </span>
              <div className="grid grid-cols-3 gap-2">
                {GRADES.map((item) => {
                  const active = grade === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => onChangeGrade(item.value)}
                      className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#18273e] text-amber-50 border-[#18273e]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                      }`}
                    >
                      <div className="font-display font-bold text-sm">{item.label}</div>
                      <div className={`text-[11px] leading-tight mt-0.5 ${active ? 'text-amber-200' : 'text-slate-500'}`}>
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: 4 Character Slots */}
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Anggota Regu ({enabledCount} dari 4 Aktif)
              </h3>
              <span className="text-xs text-slate-600">
                Minimal 2 karakter aktif untuk mekanik kerja sama tim
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {playerSlots.map((slot, idx) => {
                const hero = HERO_LIST[idx];
                const controls = SLOT_CONTROLS[idx];
                const active = slot.enabled;

                return (
                  <div
                    key={hero.id}
                    className={`rounded-xl border-2 p-3 transition-colors flex flex-col justify-between ${
                      active
                        ? 'bg-white border-slate-800 shadow-sm'
                        : 'bg-slate-100/80 border-slate-300 opacity-75'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-square rounded-lg overflow-hidden bg-amber-50 border border-slate-200 mb-2.5">
                        {!failedImages[hero.id] ? (
                          <img
                            src={hero.portraitUrl}
                            alt={`Potret karakter ${hero.name} - ${hero.roleTitle}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [hero.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center font-display text-3xl font-extrabold text-white"
                            style={{ backgroundColor: hero.accentColor }}
                          >
                            {hero.name[0]}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="font-display font-extrabold text-base text-slate-900">
                          P{idx + 1} · {hero.name}
                        </span>
                        {idx >= 2 && (
                          <button
                            type="button"
                            onClick={() => toggleSlotEnabled(idx)}
                            className={`text-xs font-bold px-2 py-1 rounded-md cursor-pointer ${
                              active
                                ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                            }`}
                          >
                            {active ? 'Aktif' : 'Tambah'}
                          </button>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-slate-700 mt-0.5">{hero.roleTitle}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{hero.specialtyLabel}</p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num text-slate-600">
                        {slot.controlMode === 'bot'
                          ? 'Otomatis Co-op'
                          : `${controls.move} + ${controls.interact}`}
                      </span>

                      {idx === 0 ? (
                        <span className="text-[11px] font-bold text-blue-800 inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5" aria-hidden="true" />
                          Pemain 1
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!active}
                          onClick={() => toggleControlMode(idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-300 bg-slate-50 hover:bg-amber-100 text-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          {slot.controlMode === 'bot' ? (
                            <>
                              <Bot className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                              Bot
                            </>
                          ) : (
                            <>
                              <User className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                              Manusia
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Row 3: World Selector (Locks unreached stages per game rules) */}
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 mb-2">
              Pilih Dunia Awal
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {LEVELS.map((lvl) => {
                const locked = lvl.index > highestUnlockedLevel;
                const selected = selectedLevelIndex === lvl.index;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectLevel(lvl.index)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#18273e] text-white border-[#18273e]'
                        : locked
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          : 'bg-white text-slate-900 border-slate-300 hover:bg-amber-50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm">{lvl.title}</span>
                      {locked ? (
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : selected ? (
                        <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      ) : null}
                    </div>
                    <p className={`text-xs mt-1 ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                      {locked ? 'Selesaikan level sebelumnya' : lvl.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-[#f2eadb] border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl font-semibold text-sm text-slate-700 hover:bg-slate-200/80 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onStartGame}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base border-2 border-slate-900 shadow-[0_4px_0_#b45309] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            <span>Mulai Misi Sekarang</span>
          </button>
        </div>
      </div>
    </div>
  );
}
