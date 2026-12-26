import React from 'react';
import { Pause, RotateCcw, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { HERO_PROFILES } from '../game/assets';
import type { HudSnapshot } from '../game/types';
import type { RoomPublicState } from '../server/roomStore';
import { GoldenKeyIcon, VitalityHeartIcon } from './EduverseIcons';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  classroomRoom?: RoomPublicState | null;
  myParticipantId?: string | null;
  onToggleMute: () => void;
  onPause: () => void;
  onRestartLevel: () => void;
  onTriggerNearbyInteract: () => void;
}

function formatTimer(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  muted,
  classroomRoom,
  myParticipantId,
  onToggleMute,
  onPause,
  onRestartLevel,
  onTriggerNearbyInteract,
}: GameHudProps) {
  const recentlyDamaged = Date.now() - hud.lastHeartDamageAt < 1800;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-3 sm:p-4">
      {/* Low-HP Subtle Red Peripheral Vignette */}
      {hud.hearts <= 1 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* TOP ROW: Compact Left World/Vitals Cluster + Right Score/Timer/Utility Cluster */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Cluster */}
        <div
          className="rounded-xl px-3.5 py-2.5 border-2 border-[#18273e] shadow-lg max-w-md"
          style={{ backgroundColor: 'rgba(251, 248, 241, 0.94)' }}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-extrabold text-sm sm:text-base text-[#18273e] whitespace-nowrap">
              {hud.levelTitle}
            </span>

            {/* Vitality Hearts (3-state custom SVG) */}
            <div
              className="flex items-center gap-0.5"
              aria-label={`Nyawa tim ${hud.hearts} dari ${hud.maxHearts}`}
            >
              {Array.from({ length: hud.maxHearts }, (_, idx) => {
                let state: 'full' | 'cracked' | 'empty' = 'empty';
                if (idx < hud.hearts) state = 'full';
                else if (idx === hud.hearts && recentlyDamaged) state = 'cracked';
                return <VitalityHeartIcon key={idx} state={state} className="w-5 h-5" />;
              })}
            </div>

            {/* Golden Key Sockets */}
            <div
              className="flex items-center gap-0.5 pl-1 border-l border-slate-300"
              aria-label={`Kunci terkumpul ${hud.keysCollected} dari ${hud.keysRequired}`}
            >
              {Array.from({ length: hud.keysRequired }, (_, idx) => (
                <GoldenKeyIcon
                  key={idx}
                  collected={idx < hud.keysCollected}
                  className="w-5 h-5"
                />
              ))}
              <span className="ml-1 font-mono-num text-xs font-bold text-slate-800">
                {hud.keysCollected}/{hud.keysRequired}
              </span>
            </div>
          </div>

          <p className="mt-1 text-xs font-medium text-slate-700 leading-snug">
            {hud.gateOpen
              ? 'Semua kunci terkumpul! Masuk ke Gerbang Portal di utara.'
              : hud.objectiveText}
          </p>
        </div>

        {/* Top-Right Cluster: Score, Timer, Square Utility Buttons */}
        <div className="flex items-start gap-2.5">
          <div
            className="rounded-xl px-3.5 py-2 border-2 border-[#18273e] shadow-lg flex items-center gap-4"
            style={{ backgroundColor: 'rgba(24, 39, 62, 0.94)' }}
          >
            <div>
              <div className="text-[10px] font-bold tracking-wider text-amber-300">SKOR TIM</div>
              <div
                data-testid="hud-score"
                className="font-mono-num text-xl sm:text-2xl font-bold text-white leading-none mt-0.5"
              >
                {Math.round(hud.teamScore)}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-600" aria-hidden="true" />
            <div>
              <div className="text-[10px] font-bold tracking-wider text-sky-300">WAKTU</div>
              <div
                data-testid="hud-timer"
                className="font-mono-num text-xl sm:text-2xl font-bold text-white leading-none mt-0.5"
              >
                {formatTimer(hud.elapsedSeconds)}
              </div>
            </div>
          </div>

          {/* Square Utility Controls (Mute [M], Pause [P], Restart [R]) */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Aktifkan suara (M)' : 'Bisukan suara (M)'}
              title="Suara [M]"
              className="w-10 h-10 rounded-xl bg-[#18273e]/95 hover:bg-[#243a5c] text-amber-100 border-2 border-amber-300/40 flex items-center justify-center shadow-md cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Jeda permainan (P)"
              title="Jeda [P]"
              className="w-10 h-10 rounded-xl bg-[#18273e]/95 hover:bg-[#243a5c] text-amber-100 border-2 border-amber-300/40 flex items-center justify-center shadow-md cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestartLevel();
              }}
              aria-label="Ulangi level (R)"
              title="Ulangi Level [R]"
              className="w-10 h-10 rounded-xl bg-[#18273e]/95 hover:bg-[#243a5c] text-amber-100 border-2 border-amber-300/40 flex items-center justify-center shadow-md cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Compact Player Roster Strip + Contextual Interact Action */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left Player Contributions */}
        <div className="flex flex-wrap items-center gap-2">
          {hud.players.map((p) => {
            const hero = HERO_PROFILES[p.heroId];
            return (
              <div
                key={p.slotIndex}
                className="rounded-xl px-2.5 py-1.5 border-2 border-[#18273e] shadow-md flex items-center gap-2"
                style={{ backgroundColor: 'rgba(251, 248, 241, 0.92)' }}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center font-display font-extrabold text-xs text-white shrink-0"
                  style={{ backgroundColor: hero.accentColor }}
                >
                  P{p.slotIndex + 1}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-bold text-slate-900 whitespace-nowrap">
                    {p.name}
                    {p.controlMode === 'bot' ? ' · Bot' : ''}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-600 whitespace-nowrap">
                    {Math.round(p.contribution)} poin
                    {p.carryingLabel ? ` · Bawa: ${p.carryingLabel.split(' ')[0]}` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom-Right Cluster: Live Race Standings (when active) + Contextual Action */}
        <div className="flex flex-col items-end gap-2">
          {classroomRoom && (
            <div
              data-testid="live-race-standings"
              className="rounded-xl px-3 py-2 border-2 border-[#18273e] shadow-lg w-60"
              style={{ backgroundColor: 'rgba(24, 39, 62, 0.92)' }}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>KLASEMEN KELAS</span>
                </span>
                <span className="font-mono-num text-sky-200">{classroomRoom.code}</span>
              </div>
              <div className="space-y-1">
                {classroomRoom.participants.slice(0, 4).map((p, idx) => {
                  const isMe = p.id === myParticipantId;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between text-xs px-1.5 py-0.5 rounded ${
                        isMe ? 'bg-amber-400/20 text-amber-100 font-bold' : 'text-slate-100'
                      }`}
                    >
                      <span className="truncate pr-2">
                        #{idx + 1} {p.name}
                      </span>
                      <span className="font-mono-num shrink-0 text-[11px] text-amber-200">
                        {p.finished
                          ? `FINIS ${(p.finishMs ? p.finishMs / 1000 : 0).toFixed(1)}s`
                          : `L${p.levelIndex + 1}·${p.keysCollected}/3·${p.score}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2">
            {hud.nearbyPrompt ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerNearbyInteract();
                }}
                disabled={!hud.nearbyPrompt.canInteract}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-display font-extrabold text-sm border-2 border-slate-900 shadow-lg transition-transform whitespace-nowrap ${
                  hud.nearbyPrompt.canInteract
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-200 text-slate-700 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {hud.nearbyPrompt.canInteract
                    ? `[${hud.nearbyPrompt.actionKey}] ${hud.nearbyPrompt.label}`
                    : hud.nearbyPrompt.hint ?? `${hud.nearbyPrompt.label} Terkunci`}
                </span>
              </button>
            ) : (
              <div
                className="hidden md:block rounded-lg px-3 py-1.5 text-xs font-medium text-amber-100 border border-amber-200/25"
                style={{ backgroundColor: 'rgba(24, 39, 62, 0.84)' }}
              >
                {hud.worldId === 'eco'
                  ? `Sampah terpilah: ${hud.wasteSorted}/${hud.wasteTotal} · Klik peta atau WASD untuk bergerak`
                  : 'WASD / Klik Peta untuk bergerak · Dekati Pedestal & tekan E'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
