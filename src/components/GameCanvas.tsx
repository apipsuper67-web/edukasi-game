import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { HERO_PROFILES, SLOT_CONTROLS } from '../game/assets';
import { soundEngine } from '../game/audio';
import { LEVELS, TILE_SIZE } from '../game/levels';
import { getQuestionsForWorldAndGrade } from '../game/questions';
import { pickFreshQuestion, type ShuffledQuizQuestion } from '../game/quizShuffle';
import { renderGameWorld, WorldEffectsPool } from '../game/renderer';
import {
  calculateClearBonus,
  computeBotSteering,
  computeStarRating,
  evaluateQuizAnswer,
  evaluateWasteDelivery,
  findNearestInteractable,
  PLAYER_SPEED,
  resolveTileMovement,
  tileCenter,
  updatePressurePlates,
} from '../game/rules';
import type {
  ActiveQuizPrompt,
  CollectibleItem,
  GamePhase,
  GradeLevel,
  HazardEntity,
  HudSnapshot,
  InteractiveStation,
  PlayerEntity,
  PlayerSlotConfig,
  PressurePlate,
  RunSnapshot,
} from '../game/types';

export interface GameCanvasHandle {
  submitQuizAnswer: (selectedIndex: number) => {
    correct: boolean;
    pointsAwarded: number;
    specialtyBonus: boolean;
    isGameOver: boolean;
  };
  openReplacementQuestion: () => void;
  triggerNearbyInteract: () => void;
}

interface GameCanvasProps {
  levelIndex: number;
  targetLevels?: number;
  runNonce: number;
  grade: GradeLevel;
  teamName: string;
  playerSlots: PlayerSlotConfig[];
  phase: GamePhase;
  quizOpen: boolean;
  carriedTeamScore: number;
  bestScore: number;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenQuiz: (prompt: ActiveQuizPrompt) => void;
  onLevelComplete: (snapshot: RunSnapshot) => void;
  onGameOver: (snapshot: RunSnapshot) => void;
}

interface SimState {
  levelIndex: number;
  players: PlayerEntity[];
  plates: PressurePlate[];
  stations: InteractiveStation[];
  collectibles: CollectibleItem[];
  hazards: HazardEntity[];
  effects: WorldEffectsPool;
  teamScore: number;
  keysCollected: number;
  hearts: number;
  maxHearts: number;
  lastHeartDamageAt: number;
  elapsedSeconds: number;
  wasteSorted: number;
  wasteTotal: number;
  synergyActive: boolean;
  trauma: number;
  hitstop: number;
  time: number;
  finished: boolean;
  activeQuizStationId: string | null;
  activeQuizPlayerSlot: number | null;
  activeQuizCorrectIndex: number;
  stationQuestions: Map<string, ShuffledQuizQuestion>;
  pausedFrameDrawn: boolean;
  renderTransform: { offsetX: number; offsetY: number; scale: number };
}

const MAX_HEARTS = 5;

export const GameCanvas = React.forwardRef<GameCanvasHandle, GameCanvasProps>(
  function GameCanvas(props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    const keysHeldRef = useRef<Set<string>>(new Set());
    const simRef = useRef<SimState | null>(null);
    const lastHudPushRef = useRef<number>(0);
    const lastHudSigRef = useRef<string>('');

    const buildHudSnapshot = (sim: SimState): HudSnapshot => {
      const level = LEVELS[sim.levelIndex];
      const gateOpen = sim.keysCollected >= level.keysRequired;

      // Determine nearest prompt for any human player
      let nearbyPrompt: HudSnapshot['nearbyPrompt'] = null;
      for (const p of sim.players) {
        if (p.controlMode !== 'human') continue;
        const st = findNearestInteractable(p, sim.stations, gateOpen);
        if (!st) continue;
        const actionKey = SLOT_CONTROLS[p.slotIndex]?.interact ?? 'E';
        const canInteract = st.kind === 'quiz' ? st.unlocked : true;
        nearbyPrompt = {
          playerSlot: p.slotIndex,
          label:
            st.kind === 'bin'
              ? `Buang ke ${st.label}`
              : st.kind === 'gate'
                ? 'Masuk Gerbang'
                : `Buka ${st.label}`,
          actionKey,
          stationId: st.id,
          canInteract,
          hint: !canInteract ? 'Injak kedua Pelat Sinergi dulu!' : undefined,
        };
        break;
      }

      return {
        levelIndex: sim.levelIndex,
        worldId: level.id,
        levelTitle: level.title,
        levelSubtitle: level.subtitle,
        objectiveText: level.objectiveSummary,
        teamScore: sim.teamScore,
        keysCollected: sim.keysCollected,
        keysRequired: level.keysRequired,
        gateOpen,
        hearts: sim.hearts,
        maxHearts: sim.maxHearts,
        lastHeartDamageAt: sim.lastHeartDamageAt,
        elapsedSeconds: sim.elapsedSeconds,
        synergyActive: sim.synergyActive,
        wasteSorted: sim.wasteSorted,
        wasteTotal: sim.wasteTotal,
        players: sim.players.map((p) => ({
          slotIndex: p.slotIndex,
          heroId: p.heroId,
          name: p.name,
          controlMode: p.controlMode,
          contribution: p.contribution,
          correctAnswers: p.correctAnswers,
          carryingLabel: p.carryingLabel,
          carryingCategory: p.carryingCategory,
        })),
        nearbyPrompt,
      };
    };

    const initLevelSim = (
      levelIdx: number,
      slots: PlayerSlotConfig[],
      initialTeamScore: number
    ): SimState => {
      const level = LEVELS[levelIdx];
      const activeSlots = slots.filter((s) => s.enabled);

      const players: PlayerEntity[] = activeSlots.map((slot, idx) => {
        const spawn = level.spawns[idx % level.spawns.length];
        const pos = tileCenter(spawn.tx, spawn.ty);
        const hero = HERO_PROFILES[slot.heroId];
        return {
          slotIndex: slot.slotIndex,
          heroId: slot.heroId,
          name: hero.name,
          controlMode: slot.controlMode,
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          facingX: 0,
          facingY: -1,
          walkDistance: 0,
          scaleX: 1,
          scaleY: 1,
          contribution: 0,
          correctAnswers: 0,
          hitFlashTimer: 0,
          invulnTimer: 0,
          carryingWasteId: null,
          carryingCategory: null,
          carryingLabel: null,
          targetPos: null,
        };
      });

      const plates: PressurePlate[] = level.plates.map((pl) => ({
        ...pl,
        pressed: false,
        pressedBySlot: null,
      }));

      const stations: InteractiveStation[] = level.stations.map((st) => ({
        ...st,
        solved: false,
        unlocked: !st.lockedByGroup,
        binDeliveredCount: 0,
      }));

      const collectibles: CollectibleItem[] = level.collectibles.map((c) => ({
        ...c,
        collected: false,
        carriedBySlot: null,
      }));

      const hazards: HazardEntity[] = level.hazards.map((h, i) => {
        const start = tileCenter(h.startTx, h.startTy);
        const end = tileCenter(h.endTx, h.endTy);
        return {
          id: h.id,
          kind: h.kind,
          x: start.x,
          y: start.y,
          startX: start.x,
          startY: start.y,
          endX: end.x,
          endY: end.y,
          speed: h.speed,
          radius: h.kind === 'vent' ? 22 : 16,
          phase: i * 1.4,
          active: h.kind === 'patrol',
          telegraph: 0,
          label: h.label,
        };
      });

      const wasteTotal = collectibles.filter((c) => c.kind === 'waste').length;
      const pool = getQuestionsForWorldAndGrade(level.id, propsRef.current.grade);
      const stationQuestions = new Map<string, ShuffledQuizQuestion>();
      const usedQuestionIds = new Set<string>();
      for (const st of stations) {
        if (st.kind === 'quiz') {
          const picked = pickFreshQuestion({ pool, avoidIds: usedQuestionIds });
          usedQuestionIds.add(picked.sourceId);
          stationQuestions.set(st.id, picked);
        }
      }

      return {
        levelIndex: levelIdx,
        players,
        plates,
        stations,
        collectibles,
        hazards,
        effects: new WorldEffectsPool(),
        teamScore: initialTeamScore,
        keysCollected: 0,
        hearts: MAX_HEARTS,
        maxHearts: MAX_HEARTS,
        lastHeartDamageAt: 0,
        elapsedSeconds: 0,
        wasteSorted: 0,
        wasteTotal,
        synergyActive: false,
        trauma: 0,
        hitstop: 0,
        time: 0,
        finished: false,
        activeQuizStationId: null,
        activeQuizPlayerSlot: null,
        activeQuizCorrectIndex: 0,
        stationQuestions,
        pausedFrameDrawn: false,
        renderTransform: { offsetX: 0, offsetY: 0, scale: 1 },
      };
    };

    const triggerPlayerInteract = (sim: SimState, player: PlayerEntity) => {
      if (sim.finished || propsRef.current.quizOpen) return;
      const level = LEVELS[sim.levelIndex];
      const gateOpen = sim.keysCollected >= level.keysRequired;
      const station = findNearestInteractable(player, sim.stations, gateOpen);
      if (!station) return;

      const sc = tileCenter(station.tx, station.ty);

      if (station.kind === 'gate' && gateOpen) {
        sim.finished = true;
        const clearBonus = calculateClearBonus(sim.elapsedSeconds, sim.hearts);
        sim.teamScore += clearBonus;
        soundEngine.playLevelClear();
        sim.effects.burst(sc.x, sc.y, '#fde047', 24, 160);

        const maxStageCount = propsRef.current.targetLevels ?? LEVELS.length;
        const isFinalWorld = sim.levelIndex >= Math.min(LEVELS.length, maxStageCount) - 1;
        const snap: RunSnapshot = {
          teamName: propsRef.current.teamName || 'Tim Eduverse',
          grade: propsRef.current.grade,
          levelIndex: sim.levelIndex,
          worldTitle: level.title,
          teamScore: sim.teamScore,
          bestScore: Math.max(propsRef.current.bestScore, sim.teamScore),
          elapsedSeconds: sim.elapsedSeconds,
          heartsRemaining: sim.hearts,
          maxHearts: sim.maxHearts,
          keysCollected: sim.keysCollected,
          keysRequired: level.keysRequired,
          stars: computeStarRating(sim.hearts, sim.maxHearts, sim.elapsedSeconds),
          players: sim.players.map((p) => ({
            slotIndex: p.slotIndex,
            heroId: p.heroId,
            name: p.name,
            controlMode: p.controlMode,
            contribution: p.contribution,
            correctAnswers: p.correctAnswers,
            carryingLabel: p.carryingLabel,
            carryingCategory: p.carryingCategory,
          })),
          outcome: isFinalWorld ? 'victory' : 'level_clear',
        };
        propsRef.current.onHudUpdate(buildHudSnapshot(sim));
        propsRef.current.onLevelComplete(snap);
        return;
      }

      if (station.kind === 'bin' && player.carryingWasteId && player.carryingCategory && station.binCategory) {
        const res = evaluateWasteDelivery({
          carriedCategory: player.carryingCategory,
          binCategory: station.binCategory,
          heroId: player.heroId,
          sortedSoFar: sim.wasteSorted,
          totalWaste: sim.wasteTotal,
        });

        if (res.matched) {
          const item = sim.collectibles.find((c) => c.id === player.carryingWasteId);
          if (item) {
            item.collected = true;
            item.carriedBySlot = null;
          }
          player.carryingWasteId = null;
          player.carryingCategory = null;
          player.carryingLabel = null;
          player.scaleX = 1.2;
          player.scaleY = 0.82;
          sim.wasteSorted += 1;
          sim.teamScore += res.pointsAwarded;
          player.contribution += res.pointsAwarded;
          player.correctAnswers += 1;
          soundEngine.playCorrect();
          sim.effects.burst(sc.x, sc.y, '#4ade80', 16, 130);
          sim.effects.spawnText(sc.x, sc.y - 24, `+${res.pointsAwarded} TERPILAH!`, '#bbf7d0');

          if (res.keyAwarded) {
            sim.keysCollected += 1;
            sim.effects.burst(sc.x, sc.y, '#fbbf24', 22, 160);
            sim.effects.spawnText(sc.x, sc.y - 46, 'KUNCI ECO +1!', '#fef08a');
            if (sim.keysCollected >= level.keysRequired) {
              soundEngine.playGateOpen();
            }
          }
        } else {
          sim.hearts = Math.max(0, sim.hearts - 1);
          sim.lastHeartDamageAt = Date.now();
          sim.trauma = Math.min(1, sim.trauma + 0.55);
          sim.hitstop = 0.05;
          player.hitFlashTimer = 0.14;
          soundEngine.playWrong();
          sim.effects.burst(sc.x, sc.y, '#ef4444', 12, 110);
          sim.effects.spawnText(sc.x, sc.y - 24, 'SALAH TONG (-1 ♥)', '#fecaca');

          if (sim.hearts <= 0) {
            triggerDefeat(sim);
          }
        }
        propsRef.current.onHudUpdate(buildHudSnapshot(sim));
        return;
      }

      if (station.kind === 'quiz' && !station.solved) {
        if (!station.unlocked) {
          soundEngine.playWrong();
          sim.effects.spawnText(sc.x, sc.y - 26, 'BUTUH 2 PELAT SINERGI!', '#fed7aa');
          return;
        }

        const pool = getQuestionsForWorldAndGrade(level.id, propsRef.current.grade);
        let q = sim.stationQuestions.get(station.id);
        if (!q) {
          q = pickFreshQuestion({ pool });
          sim.stationQuestions.set(station.id, q);
        }
        sim.activeQuizStationId = station.id;
        sim.activeQuizPlayerSlot = player.slotIndex;
        sim.activeQuizCorrectIndex = q.correctIndex;
        keysHeldRef.current.clear();
        soundEngine.playInteract();

        propsRef.current.onOpenQuiz({
          stationId: station.id,
          playerSlot: player.slotIndex,
          heroId: player.heroId,
          question: q,
          hasSpecialtyBonus: HERO_PROFILES[player.heroId].specialtyWorld === level.id,
        });
      }
    };

    const triggerDefeat = (sim: SimState) => {
      if (sim.finished) return;
      sim.finished = true;
      soundEngine.playDefeat();
      const level = LEVELS[sim.levelIndex];
      const snap: RunSnapshot = {
        teamName: propsRef.current.teamName || 'Tim Eduverse',
        grade: propsRef.current.grade,
        levelIndex: sim.levelIndex,
        worldTitle: level.title,
        teamScore: sim.teamScore,
        bestScore: Math.max(propsRef.current.bestScore, sim.teamScore),
        elapsedSeconds: sim.elapsedSeconds,
        heartsRemaining: 0,
        maxHearts: sim.maxHearts,
        keysCollected: sim.keysCollected,
        keysRequired: level.keysRequired,
        stars: 0,
        players: sim.players.map((p) => ({
          slotIndex: p.slotIndex,
          heroId: p.heroId,
          name: p.name,
          controlMode: p.controlMode,
          contribution: p.contribution,
          correctAnswers: p.correctAnswers,
          carryingLabel: p.carryingLabel,
          carryingCategory: p.carryingCategory,
        })),
        outcome: 'game_over',
      };
      window.setTimeout(() => {
        propsRef.current.onGameOver(snap);
      }, 420);
    };

    useImperativeHandle(ref, () => ({
      submitQuizAnswer(selectedIndex: number) {
        const sim = simRef.current;
        if (!sim || !sim.activeQuizStationId || sim.activeQuizPlayerSlot == null) {
          return { correct: false, pointsAwarded: 0, specialtyBonus: false, isGameOver: false };
        }
        const level = LEVELS[sim.levelIndex];
        const player = sim.players.find((p) => p.slotIndex === sim.activeQuizPlayerSlot) ?? sim.players[0];
        const station = sim.stations.find((s) => s.id === sim.activeQuizStationId);

        const res = evaluateQuizAnswer({
          selectedIndex,
          correctIndex: sim.activeQuizCorrectIndex,
          heroId: player.heroId,
          worldId: level.id,
          currentHearts: sim.hearts,
        });

        if (res.correct) {
          if (station) {
            station.solved = true;
            const sc = tileCenter(station.tx, station.ty);
            sim.effects.burst(sc.x, sc.y, '#fbbf24', 24, 150);
            sim.effects.spawnText(sc.x, sc.y - 26, `+${res.pointsAwarded} · KUNCI +1`, '#fef08a');
          }
          sim.teamScore += res.pointsAwarded;
          player.contribution += res.pointsAwarded;
          player.correctAnswers += 1;
          sim.keysCollected += 1;
          player.scaleX = 1.2;
          player.scaleY = 0.82;
          soundEngine.playCorrect();
          if (sim.keysCollected >= level.keysRequired) {
            soundEngine.playGateOpen();
          }
        } else {
          sim.hearts = Math.max(0, sim.hearts - 1);
          sim.lastHeartDamageAt = Date.now();
          sim.trauma = Math.min(1, sim.trauma + 0.55);
          soundEngine.playWrong();

          // Immediately rotate this station to a BRAND-NEW question with shuffled options!
          if (station) {
            const prev = sim.stationQuestions.get(station.id);
            const pool = getQuestionsForWorldAndGrade(level.id, propsRef.current.grade);
            const otherStationIds = new Set<string>();
            for (const [sid, sq] of sim.stationQuestions.entries()) {
              if (sid !== station.id) otherStationIds.add(sq.sourceId);
            }
            const fresh = pickFreshQuestion({
              pool,
              excludeId: prev?.sourceId ?? null,
              avoidIds: otherStationIds,
            });
            sim.stationQuestions.set(station.id, fresh);
          }

          if (res.isGameOver) {
            triggerDefeat(sim);
          }
        }

        propsRef.current.onHudUpdate(buildHudSnapshot(sim));
        return {
          correct: res.correct,
          pointsAwarded: res.pointsAwarded,
          specialtyBonus: res.specialtyBonus,
          isGameOver: res.isGameOver,
        };
      },

      openReplacementQuestion() {
        const sim = simRef.current;
        if (!sim || !sim.activeQuizStationId || sim.activeQuizPlayerSlot == null || sim.finished) {
          return;
        }
        const level = LEVELS[sim.levelIndex];
        const player = sim.players.find((p) => p.slotIndex === sim.activeQuizPlayerSlot) ?? sim.players[0];
        const fresh = sim.stationQuestions.get(sim.activeQuizStationId);
        if (!fresh) return;

        sim.activeQuizCorrectIndex = fresh.correctIndex;
        propsRef.current.onOpenQuiz({
          stationId: sim.activeQuizStationId,
          playerSlot: player.slotIndex,
          heroId: player.heroId,
          question: fresh,
          hasSpecialtyBonus: HERO_PROFILES[player.heroId].specialtyWorld === level.id,
        });
      },

      triggerNearbyInteract() {
        const sim = simRef.current;
        if (!sim) return;
        const human = sim.players.find((p) => p.controlMode === 'human');
        if (human) {
          triggerPlayerInteract(sim, human);
        }
      },
    }));

    // Re-initialize level when levelIndex or runNonce changes
    useEffect(() => {
      const sim = initLevelSim(
        props.levelIndex,
        props.playerSlots,
        props.carriedTeamScore
      );
      simRef.current = sim;
      keysHeldRef.current.clear();
      propsRef.current.onHudUpdate(buildHudSnapshot(sim));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.levelIndex, props.runNonce]);

    // Mount single 60 FPS simulation & render loop + ResizeObserver + unified window input
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resizeCanvas = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        const w = Math.max(320, Math.round(rect.width * dpr));
        const h = Math.max(240, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      };

      resizeCanvas();
      const observer = new ResizeObserver(resizeCanvas);
      observer.observe(canvas);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (propsRef.current.phase !== 'playing' || propsRef.current.quizOpen) return;

        // Prevent arrow keys / space from scrolling
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }

        const wasHeld = keysHeldRef.current.has(e.code);
        keysHeldRef.current.add(e.code);

        // Edge-triggered one-shot interactions for each human player slot
        if (!wasHeld && simRef.current) {
          const sim = simRef.current;
          for (const p of sim.players) {
            if (p.controlMode !== 'human') continue;
            const binding = SLOT_CONTROLS[p.slotIndex];
            if (binding && e.code === binding.action) {
              e.preventDefault();
              triggerPlayerInteract(sim, p);
              break;
            }
          }
        }
      };

      const handleKeyUp = (e: KeyboardEvent) => {
        keysHeldRef.current.delete(e.code);
      };

      const clearHeldInputs = () => {
        keysHeldRef.current.clear();
      };

      const handleVisibilityChange = () => {
        if (document.hidden) clearHeldInputs();
      };

      // Click on canvas: move Player 1 or click nearby station to interact directly
      const handleCanvasPointerDown = (e: PointerEvent) => {
        if (propsRef.current.phase !== 'playing' || propsRef.current.quizOpen) return;
        const sim = simRef.current;
        if (!sim) return;

        const rect = canvas.getBoundingClientRect();
        const dpr = canvas.width / Math.max(1, rect.width);
        const canvasX = (e.clientX - rect.left) * dpr;
        const canvasY = (e.clientY - rect.top) * dpr;
        const { offsetX, offsetY, scale } = sim.renderTransform;
        const worldX = (canvasX - offsetX) / Math.max(0.01, scale);
        const worldY = (canvasY - offsetY) / Math.max(0.01, scale);

        const p1 = sim.players[0];
        if (!p1) return;

        // Check if user clicked directly on a nearby station -> interact immediately
        const level = LEVELS[sim.levelIndex];
        const gateOpen = sim.keysCollected >= level.keysRequired;
        for (const st of sim.stations) {
          const sc = tileCenter(st.tx, st.ty);
          if (Math.hypot(worldX - sc.x, worldY - sc.y) <= TILE_SIZE * 0.75) {
            if (Math.hypot(p1.x - sc.x, p1.y - sc.y) <= 95) {
              triggerPlayerInteract(sim, p1);
              return;
            }
          }
        }

        // Otherwise set click-to-move destination for P1
        p1.targetPos = { x: worldX, y: worldY };
        if (gateOpen) {
          // If clicking near open gate while already close, trigger gate
          const gate = sim.stations.find((s) => s.kind === 'gate');
          if (gate) {
            const gc = tileCenter(gate.tx, gate.ty);
            if (Math.hypot(worldX - gc.x, worldY - gc.y) < 60 && Math.hypot(p1.x - gc.x, p1.y - gc.y) < 95) {
              triggerPlayerInteract(sim, p1);
            }
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', clearHeldInputs);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      canvas.addEventListener('pointerdown', handleCanvasPointerDown);

      let rafId = 0;
      let lastTime = performance.now();

      const stepAndDraw = (now: number) => {
        rafId = window.requestAnimationFrame(stepAndDraw);

        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

        const sim = simRef.current;
        if (!sim) return;

        const isPlaying =
          propsRef.current.phase === 'playing' && !propsRef.current.quizOpen && !sim.finished;

        if (!isPlaying && sim.effects.particles.every((p) => !p.active)) {
          if (sim.pausedFrameDrawn) {
            return;
          }
          sim.pausedFrameDrawn = true;
        } else {
          sim.pausedFrameDrawn = false;
        }

        sim.time += dt;
        sim.effects.update(dt);
        sim.trauma = Math.max(0, sim.trauma - dt * 1.9);

        if (sim.hitstop > 0) {
          sim.hitstop = Math.max(0, sim.hitstop - dt);
        } else if (isPlaying) {
          sim.elapsedSeconds += dt;
          const level = LEVELS[sim.levelIndex];
          const gateOpen = sim.keysCollected >= level.keysRequired;
          const held = keysHeldRef.current;

          // 1. Update Hazards
          for (const h of sim.hazards) {
            if (h.kind === 'patrol') {
              const span = Math.hypot(h.endX - h.startX, h.endY - h.startY);
              const duration = Math.max(1.2, span / h.speed);
              h.phase += dt / duration;
              const t = 0.5 - 0.5 * Math.cos(h.phase * Math.PI);
              h.x = h.startX + (h.endX - h.startX) * t;
              h.y = h.startY + (h.endY - h.startY) * t;
              h.active = true;
            } else if (h.kind === 'vent') {
              // 4.2s cycle: 0..2.1 safe, 2.1..2.9 telegraph, 2.9..4.2 active puff
              h.phase = (h.phase + dt) % 4.2;
              if (h.phase < 2.1) {
                h.active = false;
                h.telegraph = 0;
              } else if (h.phase < 2.9) {
                h.active = false;
                h.telegraph = (h.phase - 2.1) / 0.8;
              } else {
                h.active = true;
                h.telegraph = 1;
              }
            }
          }

          // 2. Move Players (Human Keyboard / Click-to-move / Cooperative Bot)
          for (const p of sim.players) {
            if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
            if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
            // Smoothly damp squash & stretch back to (1, 1)
            p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 12);
            p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 12);

            let dirX = 0;
            let dirY = 0;

            if (p.controlMode === 'human') {
              const b = SLOT_CONTROLS[p.slotIndex];
              if (b) {
                if (held.has(b.up)) dirY -= 1;
                if (held.has(b.down)) dirY += 1;
                if (held.has(b.left)) dirX -= 1;
                if (held.has(b.right)) dirX += 1;
              }
              if (dirX !== 0 || dirY !== 0) {
                p.targetPos = null; // Keyboard immediately overrides click-to-move
              } else if (p.targetPos) {
                const tdx = p.targetPos.x - p.x;
                const tdy = p.targetPos.y - p.y;
                const td = Math.hypot(tdx, tdy);
                if (td > 10) {
                  dirX = tdx / td;
                  dirY = tdy / td;
                } else {
                  p.targetPos = null;
                }
              }
            } else {
              const steer = computeBotSteering({
                bot: p,
                allPlayers: sim.players,
                plates: sim.plates,
                stations: sim.stations,
                collectibles: sim.collectibles,
                hazards: sim.hazards,
                gateOpen,
              });
              dirX = steer.vx;
              dirY = steer.vy;
            }

            const mag = Math.hypot(dirX, dirY);
            if (mag > 0.01) {
              dirX /= mag;
              dirY /= mag;
              p.facingX = dirX;
              p.facingY = dirY;
              const speed = p.controlMode === 'bot' ? PLAYER_SPEED * 0.88 : PLAYER_SPEED;
              const moved = resolveTileMovement(level, p.x, p.y, dirX * speed * dt, dirY * speed * dt);
              const stepDist = Math.hypot(moved.x - p.x, moved.y - p.y);
              p.x = moved.x;
              p.y = moved.y;
              p.walkDistance += stepDist;
            }

            // Bot auto-delivers carried waste when reaching its matching bin
            if (p.controlMode === 'bot' && p.carryingWasteId && p.carryingCategory) {
              const bin = sim.stations.find(
                (s) => s.kind === 'bin' && s.binCategory === p.carryingCategory
              );
              if (bin) {
                const bc = tileCenter(bin.tx, bin.ty);
                if (Math.hypot(p.x - bc.x, p.y - bc.y) < 42) {
                  triggerPlayerInteract(sim, p);
                }
              }
            }
          }

          // 3. Pressure Plates & Co-op Synergy Check
          const prevPressed = sim.plates.map((pl) => pl.pressed);
          const { newlyUnlockedStationIds, synergyActive } = updatePressurePlates(
            sim.players,
            sim.plates,
            sim.stations
          );
          sim.synergyActive = synergyActive;

          sim.plates.forEach((pl, idx) => {
            if (pl.pressed && !prevPressed[idx]) {
              const pc = tileCenter(pl.tx, pl.ty);
              soundEngine.playPlateClick();
              sim.effects.burst(pc.x, pc.y, '#38bdf8', 8, 90);
            }
          });

          if (newlyUnlockedStationIds.length > 0) {
            soundEngine.playSynergyUnlock();
            for (const stId of newlyUnlockedStationIds) {
              const st = sim.stations.find((s) => s.id === stId);
              if (st) {
                const sc = tileCenter(st.tx, st.ty);
                sim.effects.burst(sc.x, sc.y, '#4ade80', 22, 150);
                sim.effects.spawnText(sc.x, sc.y - 30, 'SINERGI TIM AKTIF!', '#86efac');
              }
            }
          }

          // 4. Collectibles Pickup (Bonus Gems & Eco Waste)
          for (const item of sim.collectibles) {
            if (item.collected || item.carriedBySlot != null) continue;
            const ic = tileCenter(item.tx, item.ty);
            for (const p of sim.players) {
              if (Math.hypot(p.x - ic.x, p.y - ic.y) <= 34) {
                if (item.kind === 'gem') {
                  item.collected = true;
                  sim.teamScore += item.points;
                  p.contribution += item.points;
                  p.scaleX = 1.18;
                  p.scaleY = 0.84;
                  soundEngine.playPickup();
                  sim.effects.burst(ic.x, ic.y, '#fbbf24', 10, 100);
                  sim.effects.spawnText(ic.x, ic.y - 18, `+${item.points}`, '#fef08a');
                  break;
                } else if (item.kind === 'waste' && !p.carryingWasteId) {
                  item.carriedBySlot = p.slotIndex;
                  p.carryingWasteId = item.id;
                  p.carryingCategory = item.wasteCategory ?? 'organik';
                  p.carryingLabel = item.label;
                  p.scaleX = 1.15;
                  p.scaleY = 0.86;
                  soundEngine.playPickup();
                  sim.effects.burst(ic.x, ic.y, '#4ade80', 8, 90);
                  sim.effects.spawnText(ic.x, ic.y - 18, 'BAWA KE TONG!', '#bbf7d0');
                  break;
                }
              }
            }
          }

          // 5. Hazard Collision Check (with invulnerability frames + hitstop + shake)
          for (const h of sim.hazards) {
            if (!h.active) continue;
            for (const p of sim.players) {
              if (p.controlMode === 'bot' || p.invulnTimer > 0) continue;
              const dist = Math.hypot(p.x - h.x, p.y - h.y);
              if (dist < h.radius + 15) {
                p.invulnTimer = 1.7;
                p.hitFlashTimer = 0.14;
                p.scaleX = 1.24;
                p.scaleY = 0.78;
                sim.hearts = Math.max(0, sim.hearts - 1);
                sim.lastHeartDamageAt = Date.now();
                sim.trauma = Math.min(1, sim.trauma + 0.65);
                sim.hitstop = 0.055;
                soundEngine.playHurt();
                sim.effects.burst(p.x, p.y, '#ef4444', 16, 130);
                sim.effects.spawnText(p.x, p.y - 26, '-1 ♥ AWAS!', '#fecaca');

                if (sim.hearts <= 0) {
                  triggerDefeat(sim);
                }
                propsRef.current.onHudUpdate(buildHudSnapshot(sim));
                break;
              }
            }
          }

          // 6. Auto-enter Open Gate if Human Player Walks Directly Into It
          if (gateOpen && !sim.finished) {
            const gate = sim.stations.find((s) => s.kind === 'gate');
            if (gate) {
              const gc = tileCenter(gate.tx, gate.ty);
              const human = sim.players.find(
                (p) => p.controlMode === 'human' && Math.hypot(p.x - gc.x, p.y - gc.y) < 38
              );
              if (human) {
                triggerPlayerInteract(sim, human);
              }
            }
          }
        }

        // 7. Render World Frame
        const level = LEVELS[sim.levelIndex];
        const gateOpen = sim.keysCollected >= level.keysRequired;
        const nearbyMap = new Map<number, string>();
        for (const p of sim.players) {
          if (p.controlMode !== 'human') continue;
          const st = findNearestInteractable(p, sim.stations, gateOpen);
          if (st) nearbyMap.set(p.slotIndex, st.id);
        }

        const shakeMag = sim.trauma * sim.trauma * 10;
        const shakeX = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
        const shakeY = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

        sim.renderTransform = renderGameWorld(ctx, canvas.width, canvas.height, {
          level,
          players: sim.players,
          plates: sim.plates,
          stations: sim.stations,
          collectibles: sim.collectibles,
          hazards: sim.hazards,
          effects: sim.effects,
          gateOpen,
          time: sim.time,
          shakeX,
          shakeY,
          nearbyStationBySlot: nearbyMap,
        });

        // 8. Discrete-change HUD push (prevents unnecessary React re-renders during 60Hz loop)
        if (now - lastHudPushRef.current >= 220) {
          lastHudPushRef.current = now;
          const nextHud = buildHudSnapshot(sim);
          const hudSig = `${Math.round(nextHud.teamScore)}|${nextHud.keysCollected}|${nextHud.hearts}|${Math.floor(nextHud.elapsedSeconds)}|${nextHud.wasteSorted}|${nextHud.synergyActive}|${nextHud.nearbyPrompt?.stationId ?? ''}|${nextHud.nearbyPrompt?.canInteract ?? ''}|${nextHud.players.map((p) => `${Math.round(p.contribution)}:${p.carryingCategory ?? ''}`).join(',')}`;
          if (hudSig !== lastHudSigRef.current) {
            lastHudSigRef.current = hudSig;
            propsRef.current.onHudUpdate(nextHud);
          }
        }
      };

      rafId = window.requestAnimationFrame(stepAndDraw);

      return () => {
        window.cancelAnimationFrame(rafId);
        observer.disconnect();
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('blur', clearHeldInputs);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        data-testid="eduverse-canvas"
        className="block w-full h-full touch-none cursor-pointer"
        aria-label="Arena permainan EDUVERSE: The School Adventure"
      />
    );
  }
);
