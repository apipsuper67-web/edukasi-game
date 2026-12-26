import React, { useState } from 'react';
import { BookOpen, Compass, Flag, HelpCircle, Play, Trophy, Users } from 'lucide-react';
import { TITLE_KEY_ART_URL } from '../game/assets';
import type { GradeLevel, PlayerSlotConfig } from '../game/types';
import { EduverseEmblem } from './EduverseIcons';

export type SelectedGameMode = 'adventure' | 'quiz' | 'race';

interface TitleScreenProps {
  selectedGame: SelectedGameMode;
  grade: GradeLevel;
  playerSlots: PlayerSlotConfig[];
  onSelectGame: (mode: SelectedGameMode) => void;
  onLaunchSelectedGame: () => void;
  onOpenClassroomAdventure: () => void;
  onOpenSetup: () => void;
  onOpenGuide: () => void;
}

const GAME_CATALOG: Array<{
  id: SelectedGameMode;
  number: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  icon: typeof Compass;
}> = [
  {
    id: 'adventure',
    number: 'Game 1',
    title: 'Petualangan 4 Dunia',
    subtitle: 'Eksplorasi co-op & kuis 4 dunia pelajaran',
    ctaLabel: 'Mulai Petualangan',
    icon: Compass,
  },
  {
    id: 'quiz',
    number: 'Game 2',
    title: 'Kuis Pintar Sekelas',
    subtitle: 'Kuis lintas ilmu real-time · SD / SMP / SMA · Kode invite',
    ctaLabel: 'Buka Room Kuis Sekelas',
    icon: HelpCircle,
  },
  {
    id: 'race',
    number: 'Game 3',
    title: 'Balapan 3D Turnamen 20P',
    subtitle: '4 Heat 3D × 5 mobil terpisah · Petir Turbo & Bom · Final 4 Besar',
    ctaLabel: 'Buka Room Balapan 3D',
    icon: Flag,
  },
];

export function TitleScreen({
  selectedGame,
  grade,
  playerSlots,
  onSelectGame,
  onLaunchSelectedGame,
  onOpenClassroomAdventure,
  onOpenSetup,
  onOpenGuide,
}: TitleScreenProps) {
  const [imgError, setImgError] = useState(false);
  const activeCount = playerSlots.filter((s) => s.enabled).length;
  const activeMeta = GAME_CATALOG.find((g) => g.id === selectedGame) ?? GAME_CATALOG[0];

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#1e3148] select-none">
      {/* Full-bleed illustrated key-art backdrop */}
      {!imgError ? (
        <img
          src={TITLE_KEY_ART_URL}
          alt="Pulau Sekolah Eduverse dengan Math World, Science Lab, History Land, dan Eco World"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 70% 45%, #fef3c7 0%, #93c5fd 45%, #1e3a5f 100%)',
          }}
        />
      )}

      {/* Measured scrim strictly on the left negative-space region for crisp contrast */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(16, 28, 46, 0.80) 0%, rgba(16, 28, 46, 0.54) 44%, rgba(16, 28, 46, 0.12) 72%, rgba(16, 28, 46, 0.20) 100%)',
        }}
      />

      {/* Bottom safe-margin gradient for control hint legibility */}
      <div
        className="absolute inset-x-0 bottom-0 h-20 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(15, 23, 42, 0.82), transparent)',
        }}
      />

      {/* Left-side Eduverse Emblem + 3-Game Selector + Primary Action */}
      <div className="relative z-10 h-full flex flex-col justify-between px-6 py-6 md:px-12 md:py-9 max-w-2xl">
        <div className="mt-1 md:mt-3">
          <EduverseEmblem className="w-full max-w-[380px] h-auto" />

          <p className="mt-3 text-sm md:text-base font-medium text-[#f8fafc] max-w-lg leading-snug drop-shadow-sm">
            Koleksi 3 game edukasi multiplayer untuk 1 kelas — lengkap dengan kode invite unik dan jenjang SD, SMP, SMA/SMK.
          </p>

          {/* 3-Game Selector List (Tactile & Scannable) */}
          <div className="mt-4 space-y-2 max-w-lg" role="radiogroup" aria-label="Pilih Game Eduverse">
            {GAME_CATALOG.map((item) => {
              const Icon = item.icon;
              const isSelected = selectedGame === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onSelectGame(item.id)}
                  className={`w-full text-left px-4 py-2.5 rounded-xl border-2 transition-all flex items-center gap-3.5 cursor-pointer ${
                    isSelected
                      ? 'bg-[#fbf8f1] border-amber-400 text-slate-950 shadow-lg'
                      : 'bg-[#152438]/88 border-slate-400/35 text-slate-100 hover:bg-[#1e334f]/95 hover:border-amber-300/60'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-amber-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-extrabold tracking-wide ${
                          isSelected ? 'text-amber-700' : 'text-amber-300'
                        }`}
                      >
                        {item.number}
                      </span>
                      <span className="font-display font-extrabold text-sm sm:text-base truncate">
                        {item.title}
                      </span>
                    </div>
                    <div
                      className={`text-xs truncate ${
                        isSelected ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary Action + Secondary Utility Actions */}
          <div className="mt-5 flex flex-col items-start gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onLaunchSelectedGame}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-display font-extrabold text-base sm:text-lg shadow-[0_5px_0_#b45309] border-2 border-slate-900 transition-transform cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
              >
                <Play className="w-5 h-5 fill-slate-950" aria-hidden="true" />
                <span>{activeMeta.ctaLabel}</span>
              </button>

              {selectedGame === 'adventure' && (
                <button
                  type="button"
                  onClick={onOpenClassroomAdventure}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:translate-y-0.5 text-slate-950 font-display font-extrabold text-sm sm:text-base shadow-[0_5px_0_#166534] border-2 border-slate-900 transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" aria-hidden="true" />
                  <span>Kompetisi 1 Kelas</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenSetup}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#18273e]/92 hover:bg-[#233859] text-amber-50 font-semibold text-xs sm:text-sm border border-amber-300/50 shadow-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>Tim &amp; Jenjang ({activeCount}P · {grade})</span>
              </button>

              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#18273e]/85 hover:bg-[#233859] text-slate-100 font-semibold text-xs sm:text-sm border border-slate-300/35 shadow-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4 text-sky-300" aria-hidden="true" />
                <span>Panduan &amp; GDD</span>
              </button>
            </div>
          </div>
        </div>

        {/* Single flat borderless control hint along bottom safe margin */}
        <footer className="text-xs sm:text-sm font-medium text-slate-100/95 tracking-wide sm:whitespace-nowrap">
          Enter / Spasi Mulai · P1: WASD + E · P2: Panah + Enter · Esc: Jeda
        </footer>
      </div>
    </main>
  );
}
