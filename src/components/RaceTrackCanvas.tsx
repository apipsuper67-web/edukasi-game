import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { soundEngine } from '../game/audio';
import {
  buildCircuitWorld3D,
  buildSportsCar3D,
  buildTrackPickup3D,
  updateNameplateSprite,
  type PickupRig,
  type SportsCarRig,
} from '../game/race3dBuilders';
import {
  CAR_SPEED_TURBO,
  createTrackItemBoxes,
  HEAT_CIRCUIT_THEMES,
  KART_COLORS,
  KART_STRIPE_COLORS,
  SPEED_TO_KMH,
  stepLocalCarPhysics,
  trackToWorld3D,
  type RaceItemType,
  type TrackItemBox,
} from '../game/raceEngine';
import type { RaceAttackEvent, RaceHeatPublic } from '../server/raceTournamentStore';

export interface LocalRaceHud {
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  speedKmh: number;
  nitroRatio: number; // 0..1 NOS charge / active burn
  bombCount: number; // dedicated Bom Lempar ammo (0..3)
  elapsedSec: number;
  heldItem: RaceItemType | null;
  turboRemaining: number;
  stunRemaining: number;
  shieldActive: boolean;
  finished: boolean;
  isSpectating: boolean;
  activeControl: {
    gas: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
  };
  minimapRacers: Array<{ id: string; s: number; isMe: boolean; color: string }>;
}

export interface RaceTrackCanvasHandle {
  triggerThrowBomb: () => void;
  triggerNosBoost: () => void;
  triggerUseItem: () => void;
  grantQuizTurbo: () => void;
  setTouchControl: (control: 'gas' | 'brake' | 'left' | 'right', active: boolean) => void;
}

interface RaceTrackCanvasProps {
  heat: RaceHeatPublic;
  totalLaps: number;
  myParticipantId: string | null;
  latestEvent: RaceAttackEvent | null;
  quizPaused: boolean;
  onSyncProgress: (params: {
    lap: number;
    s: number;
    laneOffset: number;
    totalProgress: number;
    speed: number;
    turboActive: boolean;
    shieldActive: boolean;
    finished: boolean;
  }) => void;
  onUseItem: (item: RaceItemType) => void;
  onHudUpdate: (hud: LocalRaceHud) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

export const RaceTrackCanvas = React.forwardRef<RaceTrackCanvasHandle, RaceTrackCanvasProps>(
  function RaceTrackCanvas(
    {
      heat,
      totalLaps,
      myParticipantId,
      latestEvent,
      quizPaused,
      onSyncProgress,
      onUseItem,
      onHudUpdate,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [turboSpeedLines, setTurboSpeedLines] = useState(false);
    const [contextLost, setContextLost] = useState(false);

    const heatRef = useRef(heat);
    const totalLapsRef = useRef(totalLaps);
    const quizPausedRef = useRef(quizPaused);
    const onSyncRef = useRef(onSyncProgress);
    const onUseItemRef = useRef(onUseItem);
    const onHudRef = useRef(onHudUpdate);

    heatRef.current = heat;
    totalLapsRef.current = totalLaps;
    quizPausedRef.current = quizPaused;
    onSyncRef.current = onSyncProgress;
    onUseItemRef.current = onUseItem;
    onHudRef.current = onHudUpdate;

    // Local 3D simulation state (zero-React-churn 60Hz state)
    const simRef = useRef({
      heatId: heat.id,
      totalProgress: 0.005,
      s: 0.005,
      laneOffset: 0,
      laneVel: 0,
      steerVisual: 0,
      speedS: 0.006, // starts gently rolling so player immediately feels in full control!
      nosCharge: 0.65, // ready for first NOS burst; refills via Blue Lightning pickups + driving
      bombCount: 1, // starts with 1 starter Bom Lempar so throw-bomb button works immediately!
      heldItem: 'bomb' as RaceItemType | null,
      turboTimer: 0,
      stunTimer: 0,
      shieldActive: false,
      finished: false,
      hitstop: 0,
      trauma: 0,
      elapsedSec: 0,
      lastSyncAt: 0,
      lastHudSig: '',
      lastTurboUi: false,
      itemBoxes: createTrackItemBoxes() as TrackItemBox[],
      // Unified control flags populated from BOTH e.code & e.key (Windows + MacBook)
      keyControl: { gas: false, brake: false, left: false, right: false },
      touch: { gas: false, brake: false, left: false, right: false },
      lastProcessedEventId: '',
      bombFx: {
        active: false,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        t: 0,
        blocked: false,
      },
      blastFx: {
        active: false,
        pos: new THREE.Vector3(),
        t: 0,
        blocked: false,
      },
      remoteSmooth: new Map<
        string,
        { s: number; laneOffset: number; totalProgress: number; prevLane: number }
      >(),
    });

    // Reset local car when switching to a brand new Heat (e.g., Heat A -> Grand Final 4 Besar)
    useEffect(() => {
      const sim = simRef.current;
      if (sim.heatId !== heat.id) {
        const meInHeat = heat.racers.find((r) => r.id === myParticipantId);
        sim.heatId = heat.id;
        sim.totalProgress = meInHeat ? meInHeat.totalProgress : 0.005;
        sim.s = sim.totalProgress % 1;
        sim.laneOffset = meInHeat ? meInHeat.laneOffset : 0;
        sim.laneVel = 0;
        sim.steerVisual = 0;
        sim.speedS = 0.006;
        sim.nosCharge = 0.65;
        sim.bombCount = 1;
        sim.heldItem = 'bomb';
        sim.turboTimer = 0;
        sim.stunTimer = 0;
        sim.shieldActive = false;
        sim.finished = Boolean(meInHeat?.finished);
        sim.elapsedSec = 0;
        sim.itemBoxes = createTrackItemBoxes();
        sim.remoteSmooth.clear();
      }
      // Blur any focused lobby/tab button so Spacebar & Arrow keys drive the car immediately!
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
    }, [heat.id, myParticipantId]);

    // React to authoritative incoming Bomb / Turbo / Shield events from server
    useEffect(() => {
      if (!latestEvent) return;
      const sim = simRef.current;
      if (sim.lastProcessedEventId === latestEvent.id) return;
      if (latestEvent.heatId !== heat.id) return;
      sim.lastProcessedEventId = latestEvent.id;

      if (latestEvent.item === 'bomb') {
        const attacker = heat.racers.find((r) => r.id === latestEvent.attackerId);
        const target = heat.racers.find((r) => r.id === latestEvent.targetId);
        if (attacker && target) {
          const fromW = trackToWorld3D(attacker.s, attacker.laneOffset, 1.5);
          const toW = trackToWorld3D(target.s, target.laneOffset, 1.3);
          sim.bombFx.active = true;
          sim.bombFx.from.set(fromW.x, fromW.y, fromW.z);
          sim.bombFx.to.set(toW.x, toW.y, toW.z);
          sim.bombFx.t = 0;
          sim.bombFx.blocked = latestEvent.blockedByShield;
        }

        if (latestEvent.targetId === myParticipantId) {
          if (latestEvent.blockedByShield) {
            sim.shieldActive = false;
            soundEngine.playSynergyUnlock();
          } else {
            sim.stunTimer = 2.0;
            sim.turboTimer = 0;
            sim.speedS = Math.min(sim.speedS, 0.008);
            sim.hitstop = 0.05;
            sim.trauma = 0.85;
            soundEngine.playHurt();
          }
        } else if (latestEvent.attackerId === myParticipantId) {
          sim.trauma = 0.3;
          soundEngine.playSynergyUnlock();
        }
      }
    }, [latestEvent, heat, myParticipantId]);

    const triggerThrowBomb = () => {
      const sim = simRef.current;
      const meInHeat = heatRef.current.racers.find((r) => r.id === myParticipantId);
      if (!meInHeat || sim.finished || sim.bombCount <= 0) return;
      sim.bombCount = Math.max(0, sim.bombCount - 1);
      sim.heldItem = sim.bombCount > 0 ? 'bomb' : sim.nosCharge >= 0.35 ? 'turbo' : null;
      soundEngine.playInteract();
      onUseItemRef.current('bomb');
    };

    const triggerNosBoost = () => {
      const sim = simRef.current;
      const meInHeat = heatRef.current.racers.find((r) => r.id === myParticipantId);
      if (!meInHeat || sim.finished || sim.nosCharge < 0.3 || sim.turboTimer > 0.2) return;
      const burnDur = 1.6 + sim.nosCharge * 1.4;
      sim.nosCharge = Math.max(0, sim.nosCharge - 0.55);
      sim.turboTimer = burnDur;
      sim.speedS = Math.max(sim.speedS, CAR_SPEED_TURBO * 0.92);
      soundEngine.playPickup();
      onUseItemRef.current('turbo');
    };

    const triggerUseItem = () => {
      const sim = simRef.current;
      if (sim.bombCount > 0) {
        triggerThrowBomb();
      } else if (sim.nosCharge >= 0.3) {
        triggerNosBoost();
      }
    };

    useImperativeHandle(ref, () => ({
      triggerThrowBomb,
      triggerNosBoost,
      triggerUseItem,
      grantQuizTurbo: () => {
        const sim = simRef.current;
        sim.nosCharge = 1.0;
        sim.turboTimer = 3.0;
        sim.shieldActive = true;
        sim.bombCount = Math.min(3, sim.bombCount + 1);
        sim.speedS = Math.max(sim.speedS, CAR_SPEED_TURBO);
        soundEngine.playCorrect();
        onUseItemRef.current('turbo');
      },
      setTouchControl: (control, active) => {
        simRef.current.touch[control] = active;
      },
    }));

    // Cross-platform Windows & MacBook keyboard listener (Arrow keys + WASD + Space/E/B for Bomb + Shift/F for NOS!)
    useEffect(() => {
      const mapDirection = (e: KeyboardEvent): 'gas' | 'brake' | 'left' | 'right' | null => {
        const k = e.key.toLowerCase();
        if (e.code === 'KeyW' || e.code === 'ArrowUp' || k === 'w' || k === 'arrowup') return 'gas';
        if (e.code === 'KeyS' || e.code === 'ArrowDown' || k === 's' || k === 'arrowdown') return 'brake';
        if (e.code === 'KeyA' || e.code === 'ArrowLeft' || k === 'a' || k === 'arrowleft') return 'left';
        if (e.code === 'KeyD' || e.code === 'ArrowRight' || k === 'd' || k === 'arrowright') return 'right';
        return null;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        const dir = mapDirection(e);
        if (dir) {
          e.preventDefault();
          simRef.current.keyControl[dir] = true;
          return;
        }
        const k = e.key.toLowerCase();
        if (
          (e.code === 'Space' || e.code === 'KeyE' || e.code === 'KeyB' || k === ' ' || k === 'e' || k === 'b') &&
          !e.repeat &&
          !quizPausedRef.current
        ) {
          e.preventDefault();
          triggerThrowBomb();
          return;
        }
        if (
          (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF' || k === 'shift' || k === 'f') &&
          !e.repeat &&
          !quizPausedRef.current
        ) {
          e.preventDefault();
          triggerNosBoost();
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        const dir = mapDirection(e);
        if (dir) {
          simRef.current.keyControl[dir] = false;
        }
      };

      const clearAll = () => {
        simRef.current.keyControl = { gas: false, brake: false, left: false, right: false };
        simRef.current.touch = { gas: false, brake: false, left: false, right: false };
      };

      window.addEventListener('keydown', onKeyDown, { passive: false });
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', clearAll);
      document.addEventListener('visibilitychange', clearAll);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', clearAll);
        document.removeEventListener('visibilitychange', clearAll);
      };
    }, [myParticipantId]);

    // Main Three.js WebGL Scene & Simulation Lifecycle
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const theme = HEAT_CIRCUIT_THEMES[heat.id] ?? HEAT_CIRCUIT_THEMES['heat-1'];

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (!isSoftwareGl) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      const initW = Math.max(320, container.clientWidth);
      const initH = Math.max(220, container.clientHeight);
      renderer.setSize(initW, initH, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.dataset.testid = 'race-track-canvas';
      container.replaceChildren(renderer.domElement);

      const handleContextLost = (ev: Event) => {
        ev.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => setContextLost(false);
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // Scene + Sky-Matched Horizon Fog + RoomEnvironment IBL
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(theme.fogColor);
      scene.fog = new THREE.Fog(theme.fogColor, 260, 720);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();

      const hemi = new THREE.HemisphereLight(0xdbf0ff, 0x8b6a44, 0.95);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xfff6e5, 2.25);
      sun.position.set(160, 195, 110);
      if (!isSoftwareGl) {
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.near = 20;
        sun.shadow.camera.far = 520;
        sun.shadow.camera.left = -220;
        sun.shadow.camera.right = 220;
        sun.shadow.camera.top = 220;
        sun.shadow.camera.bottom = -220;
        sun.shadow.bias = -0.0005;
      }
      scene.add(sun);

      const camera = new THREE.PerspectiveCamera(62, initW / initH, 0.4, 1050);

      // Build Expanded 2,550m Themed 3D Circuit World
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const worldRig = buildCircuitWorld3D(heat.id, maxAniso, !isSoftwareGl);
      scene.add(worldRig.group);

      // Build 26 Glowing 3D On-Track Pickups
      const pickupRigs: PickupRig[] = simRef.current.itemBoxes.map((box) => {
        const rig = buildTrackPickup3D(box.id, box.kind, box.s, box.laneOffset);
        const pos = trackToWorld3D(box.s, box.laneOffset, 0);
        rig.group.position.set(pos.x, pos.y, pos.z);
        scene.add(rig.group);
        return rig;
      });

      // 3D Arcing Bomb Projectile + Impact Blast Shockwave Ring
      const bombProjMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 14, 12),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0xef4444,
          emissiveIntensity: 1.7,
          roughness: 0.25,
        })
      );
      bombProjMesh.visible = false;
      scene.add(bombProjMesh);

      const blastRingMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const blastRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.7, 24), blastRingMat);
      blastRingMesh.rotation.x = -Math.PI / 2;
      blastRingMesh.visible = false;
      scene.add(blastRingMesh);

      const carRigs = new Map<string, SportsCarRig>();
      const ensureCarRig = (racerId: string, laneIndex: number, isMe: boolean): SportsCarRig => {
        const existing = carRigs.get(racerId);
        if (existing) return existing;
        const colorIdx = isMe ? 0 : (laneIndex % (KART_COLORS.length - 1)) + 1;
        const bodyColor = KART_COLORS[colorIdx % KART_COLORS.length];
        const stripeColor = KART_STRIPE_COLORS[colorIdx % KART_STRIPE_COLORS.length];
        const plateCode = `EDU-0${(laneIndex % 9) + 1}`;
        const rig = buildSportsCar3D(bodyColor, stripeColor, plateCode, isMe, !isSoftwareGl);
        scene.add(rig.group);
        carRigs.set(racerId, rig);
        return rig;
      };

      // Pre-allocated math objects (Zero-GC render loop!)
      const tmpRight = new THREE.Vector3();
      const tmpUp = new THREE.Vector3();
      const tmpBack = new THREE.Vector3();
      const tmpBasis = new THREE.Matrix4();
      const desiredCamPos = new THREE.Vector3();
      const desiredLookAt = new THREE.Vector3();
      const smoothCamPos = new THREE.Vector3();
      const smoothLookAt = new THREE.Vector3();
      let camInitialized = false;

      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = Math.max(320, container.clientWidth);
        const h = Math.max(220, container.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      });
      resizeObserver.observe(container);

      let disposed = false;
      let rafId = 0;
      let timerId = 0;
      let lastTime = performance.now();

      const afterDraw = (nextTick: () => void) => {
        if (disposed) return;
        const gl = renderer.getContext();
        if (gl instanceof WebGL2RenderingContext) {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const startedAt = performance.now();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const timedOut = performance.now() - startedAt > 260;
            if (!sync || timedOut || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) {
              if (sync) gl.deleteSync(sync);
              timerId = window.setTimeout(nextTick, 80);
            } else {
              timerId = window.setTimeout(poll, 12);
            }
          };
          poll();
        } else {
          timerId = window.setTimeout(nextTick, 100);
        }
      };

      const renderFrame = () => {
        if (disposed) return;

        const now = performance.now();
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(isSoftwareGl ? 0.1 : 0.05, Math.max(0.004, rawDt));

        const sim = simRef.current;
        const curHeat = heatRef.current;
        const maxLaps = totalLapsRef.current;
        const meInHeat = curHeat.racers.find((r) => r.id === myParticipantId && !r.isBot);
        const isSpectating = !meInHeat;

        sim.trauma = Math.max(0, sim.trauma - dt * 2.2);
        const simDt = sim.hitstop > 0 ? 0 : quizPausedRef.current ? dt * 0.2 : dt;
        sim.hitstop = Math.max(0, sim.hitstop - dt);
        if (curHeat.status === 'racing' && !sim.finished) {
          sim.elapsedSec += Math.min(0.5, Math.max(0, rawDt));
        }

        const gas = sim.keyControl.gas || sim.touch.gas;
        const brake = sim.keyControl.brake || sim.touch.brake;
        const left = sim.keyControl.left || sim.touch.left;
        const right = sim.keyControl.right || sim.touch.right;

        // 1. Update Local Player Supercar Physics (smooth, controllable Gas / Brake / Left / Right!)
        if (meInHeat && curHeat.status === 'racing' && !sim.finished) {
          sim.turboTimer = Math.max(0, sim.turboTimer - simDt);
          sim.stunTimer = Math.max(0, sim.stunTimer - simDt);

          const isStunned = sim.stunTimer > 0;
          const isTurbo = sim.turboTimer > 0;

          // Gentle passive NOS recharge while holding Gas cleanly
          if (gas && !isTurbo && !isStunned) {
            sim.nosCharge = Math.min(1, sim.nosCharge + simDt * 0.045);
          }

          const nextPhys = stepLocalCarPhysics(
            {
              speedS: sim.speedS,
              laneOffset: sim.laneOffset,
              laneVel: sim.laneVel,
              steerVisual: sim.steerVisual,
              totalProgress: sim.totalProgress,
              s: sim.s,
            },
            { gas, brake, left, right, isTurbo, isStunned },
            simDt
          );

          sim.speedS = nextPhys.speedS;
          sim.laneOffset = nextPhys.laneOffset;
          sim.laneVel = nextPhys.laneVel;
          sim.steerVisual = nextPhys.steerVisual;
          sim.totalProgress = nextPhys.totalProgress;
          sim.s = nextPhys.s;

          // Check Glowing 3D On-Track Pickup Collisions (generous hitbox on expanded track!)
          for (const box of sim.itemBoxes) {
            if (box.cooldown > 0) {
              box.cooldown = Math.max(0, box.cooldown - simDt);
              continue;
            }
            const ds = Math.min(Math.abs(sim.s - box.s), 1 - Math.abs(sim.s - box.s));
            const dl = Math.abs(sim.laneOffset - box.laneOffset);
            if (ds < 0.0085 && dl < 0.28) {
              box.cooldown = 8.0;
              soundEngine.playPickup();
              if (box.kind === 'turbo') {
                sim.nosCharge = Math.min(1, sim.nosCharge + 0.65);
                // Instant small nitro kick so hitting blue lightning feels awesome immediately!
                sim.turboTimer = Math.max(sim.turboTimer, 1.35);
                sim.speedS = Math.max(sim.speedS, CAR_SPEED_TURBO * 0.9);
              } else if (box.kind === 'bomb') {
                sim.bombCount = Math.min(3, sim.bombCount + 1);
                sim.heldItem = 'bomb';
              } else {
                // Golden Coin/Shield: activates Tameng Ilmu + refills +35% NOS!
                sim.shieldActive = true;
                sim.nosCharge = Math.min(1, sim.nosCharge + 0.35);
                onUseItemRef.current('shield');
              }
            }
          }

          // Check Finish Line!
          if (sim.totalProgress >= maxLaps) {
            sim.totalProgress = maxLaps;
            sim.finished = true;
            sim.s = 0;
            sim.speedS = 0;
            soundEngine.playLevelClear();
            onSyncRef.current({
              lap: maxLaps,
              s: 0,
              laneOffset: sim.laneOffset,
              totalProgress: maxLaps,
              speed: 0,
              turboActive: false,
              shieldActive: sim.shieldActive,
              finished: true,
            });
          } else if (now - sim.lastSyncAt >= 250) {
            sim.lastSyncAt = now;
            onSyncRef.current({
              lap: Math.min(maxLaps, Math.floor(sim.totalProgress) + 1),
              s: sim.s,
              laneOffset: sim.laneOffset,
              totalProgress: sim.totalProgress,
              speed: Math.round(sim.speedS * SPEED_TO_KMH),
              turboActive: isTurbo,
              shieldActive: sim.shieldActive,
              finished: false,
            });
          }
        }

        // 2. Smoothly Interpolate Rival Racers in THIS Isolated Heat
        const activeIds = new Set<string>();
        const sortedForRank = [...curHeat.racers].sort((a, b) => {
          const pa = a.id === myParticipantId && !isSpectating ? sim.totalProgress : a.totalProgress;
          const pb = b.id === myParticipantId && !isSpectating ? sim.totalProgress : b.totalProgress;
          return pb - pa;
        });
        const rankMap = new Map<string, number>();
        sortedForRank.forEach((r, idx) => rankMap.set(r.id, idx + 1));

        let camTargetS = sim.s;
        let camTargetLane = sim.laneOffset;
        let camTargetSpeedS = sim.speedS;
        let camTargetTurbo = sim.turboTimer > 0;

        const minimapRacers: Array<{ id: string; s: number; isMe: boolean; color: string }> = [];

        for (const r of curHeat.racers) {
          activeIds.add(r.id);
          const isMe = r.id === myParticipantId && !isSpectating;
          const rig = ensureCarRig(r.id, r.laneIndex, isMe);
          const colorIdx = isMe ? 0 : (r.laneIndex % (KART_COLORS.length - 1)) + 1;
          const carColor = KART_COLORS[colorIdx % KART_COLORS.length];

          let sVal = sim.s;
          let laneVal = sim.laneOffset;
          let leanVal = sim.steerVisual;
          let stunned = sim.stunTimer > 0;
          let turbo = sim.turboTimer > 0;
          let shielded = sim.shieldActive;

          if (!isMe) {
            let prev = sim.remoteSmooth.get(r.id);
            if (!prev) {
              prev = {
                s: r.s,
                laneOffset: r.laneOffset,
                totalProgress: r.totalProgress,
                prevLane: r.laneOffset,
              };
              sim.remoteSmooth.set(r.id, prev);
            } else {
              const blend = 1 - Math.exp(-7 * dt);
              prev.totalProgress += (r.totalProgress - prev.totalProgress) * blend;
              prev.s = ((prev.totalProgress % 1) + 1) % 1;
              const nextLane = prev.laneOffset + (r.laneOffset - prev.laneOffset) * blend;
              leanVal = Math.max(-1, Math.min(1, (nextLane - prev.laneOffset) * 14));
              prev.prevLane = prev.laneOffset;
              prev.laneOffset = nextLane;
            }
            sVal = prev.s;
            laneVal = prev.laneOffset;
            stunned = r.stunned;
            turbo = r.turboActive;
            shielded = r.shieldActive;
          }

          minimapRacers.push({ id: r.id, s: sVal, isMe, color: carColor });

          if (isSpectating && rankMap.get(r.id) === 1) {
            camTargetS = sVal;
            camTargetLane = laneVal;
            camTargetSpeedS = Math.max(0.02, r.speed / SPEED_TO_KMH);
            camTargetTurbo = turbo;
          }

          const worldPos = trackToWorld3D(sVal, laneVal, 0);
          rig.group.position.set(worldPos.x, worldPos.y, worldPos.z);

          tmpRight.set(worldPos.frame.rx, worldPos.frame.ry, worldPos.frame.rz);
          tmpUp.set(worldPos.frame.ux, worldPos.frame.uy, worldPos.frame.uz);
          tmpBack.set(-worldPos.frame.tx, -worldPos.frame.ty, -worldPos.frame.tz);
          tmpBasis.makeBasis(tmpRight, tmpUp, tmpBack);
          rig.group.quaternion.setFromRotationMatrix(tmpBasis);

          if (stunned) {
            rig.bodyGroup.rotation.y = (now * 0.014) % (Math.PI * 2);
            rig.bodyGroup.rotation.z = Math.sin(now * 0.024) * 0.14;
          } else {
            rig.bodyGroup.rotation.y = -leanVal * 0.16;
            rig.bodyGroup.rotation.z = -leanVal * 0.065;
          }

          const wheelSpeed = isMe ? sim.speedS : 0.028;
          for (const w of rig.wheels) {
            w.rotation.x -= wheelSpeed * 420 * dt;
          }

          // Twin Electric-Blue Nitro Exhaust Flames (flare when accelerating or using NOS!)
          const showFlame =
            turbo || (isMe && !sim.finished && !stunned && gas && sim.speedS > 0.012);
          const flameScaleZ = turbo
            ? 1.55 + Math.sin(now * 0.045) * 0.35
            : 0.82 + Math.sin(now * 0.035) * 0.18;
          for (const flame of rig.nitroFlames) {
            flame.visible = showFlame;
            if (showFlame) {
              flame.scale.set(turbo ? 1.28 : 0.9, flameScaleZ, turbo ? 1.28 : 0.9);
            }
          }

          rig.shieldMesh.visible = shielded;
          if (shielded) {
            rig.shieldMesh.rotation.y = now * 0.0025;
          }

          const distToCam = rig.group.position.distanceTo(camera.position);
          const showTag = !isMe && distToCam > 10.5 && distToCam < 185;
          rig.nameSprite.visible = showTag;
          if (showTag) {
            updateNameplateSprite(rig, r.name, rankMap.get(r.id) ?? 1, false);
          }
        }

        for (const [id, rig] of carRigs.entries()) {
          if (!activeIds.has(id)) {
            scene.remove(rig.group);
            carRigs.delete(id);
          }
        }

        // 3. Animate On-Track Glowing 3D Pickups
        for (let i = 0; i < pickupRigs.length; i++) {
          const rig = pickupRigs[i];
          const state = sim.itemBoxes[i];
          const active = !state || state.cooldown <= 0;
          rig.group.visible = active;
          if (active) {
            rig.iconGroup.rotation.y = now * 0.003 + i * 0.7;
            rig.iconGroup.position.y = 1.45 + Math.sin(now * 0.005 + i) * 0.22;
            const ringScale = 0.94 + Math.sin(now * 0.007 + i) * 0.1;
            rig.ringMesh.scale.set(ringScale, ringScale, 1);
          }
        }

        // 4. Animate 3D Arcing Thrown Bomb & Impact Shockwave Ring
        if (sim.bombFx.active) {
          sim.bombFx.t += dt * 2.2;
          if (sim.bombFx.t >= 1) {
            sim.bombFx.active = false;
            bombProjMesh.visible = false;
            sim.blastFx.active = true;
            sim.blastFx.pos.copy(sim.bombFx.to);
            sim.blastFx.t = 0;
            sim.blastFx.blocked = sim.bombFx.blocked;
          } else {
            const t = sim.bombFx.t;
            bombProjMesh.visible = true;
            bombProjMesh.position.lerpVectors(sim.bombFx.from, sim.bombFx.to, t);
            bombProjMesh.position.y += Math.sin(t * Math.PI) * 7.5;
            bombProjMesh.rotation.x += dt * 10;
            bombProjMesh.rotation.z += dt * 8;
          }
        }

        if (sim.blastFx.active) {
          sim.blastFx.t += dt * 2.2;
          if (sim.blastFx.t >= 1) {
            sim.blastFx.active = false;
            blastRingMesh.visible = false;
          } else {
            blastRingMesh.visible = true;
            blastRingMesh.position.set(
              sim.blastFx.pos.x,
              sim.blastFx.pos.y - 0.85,
              sim.blastFx.pos.z
            );
            const sc = 1 + sim.blastFx.t * 4.8;
            blastRingMesh.scale.set(sc, sc, 1);
            blastRingMat.color.setHex(sim.blastFx.blocked ? 0x38bdf8 : 0xf97316);
            blastRingMat.opacity = Math.max(0, 1 - sim.blastFx.t);
          }
        }

        // 5. Third-Person Chase Camera (steady, controllable framing + subtle Nitro FOV kick)
        const carWorld = trackToWorld3D(camTargetS, camTargetLane, 0);
        const f = carWorld.frame;
        const camBackDist = camTargetTurbo ? 10.0 : 9.1;
        const camHeight = camTargetTurbo ? 3.7 : 4.05;

        desiredCamPos.set(
          carWorld.x - f.tx * camBackDist + f.ux * camHeight,
          carWorld.y - f.ty * camBackDist + f.uy * camHeight,
          carWorld.z - f.tz * camBackDist + f.uz * camHeight
        );
        desiredLookAt.set(
          carWorld.x + f.tx * 22 + f.ux * 1.5,
          carWorld.y + f.ty * 22 + f.uy * 1.5,
          carWorld.z + f.tz * 22 + f.uz * 1.5
        );

        if (!camInitialized) {
          smoothCamPos.copy(desiredCamPos);
          smoothLookAt.copy(desiredLookAt);
          camInitialized = true;
        } else {
          const camBlend = 1 - Math.exp(-8.5 * dt);
          smoothCamPos.lerp(desiredCamPos, camBlend);
          smoothLookAt.lerp(desiredLookAt, 1 - Math.exp(-11 * dt));
        }

        camera.position.copy(smoothCamPos);
        if (sim.trauma > 0.01) {
          const shake = sim.trauma * sim.trauma * 0.55;
          camera.position.x += (Math.random() - 0.5) * shake * 2;
          camera.position.y += (Math.random() - 0.5) * shake * 2;
        }
        camera.lookAt(smoothLookAt);
        worldRig.skyMesh.position.copy(camera.position);

        const targetFov = camTargetTurbo ? 72 : 62 + Math.min(5, camTargetSpeedS * 140);
        if (Math.abs(camera.fov - targetFov) > 0.08) {
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6.5 * dt));
          camera.updateProjectionMatrix();
        }

        if (camTargetTurbo !== sim.lastTurboUi) {
          sim.lastTurboUi = camTargetTurbo;
          setTurboSpeedLines(camTargetTurbo);
        }

        // 6. Push Deduplicated HUD Snapshot (includes minimap dots & pressed pedal highlights!)
        const rankPos = meInHeat ? rankMap.get(myParticipantId ?? '') ?? 1 : 1;
        const lapDisplay = Math.min(maxLaps, Math.floor(sim.totalProgress) + 1);
        const speedKmh = sim.finished ? 0 : Math.round(camTargetSpeedS * SPEED_TO_KMH);
        const nitroRatio = camTargetTurbo
          ? Math.min(1, Math.max(0.08, sim.turboTimer / 3.0))
          : sim.nosCharge;

        const hudSig = `${lapDisplay}|${rankPos}|${Math.round(speedKmh / 3)}|${Math.round(
          nitroRatio * 20
        )}|${sim.bombCount}|${Math.floor(sim.elapsedSec)}|${Math.round(sim.s * 60)}|${
          sim.turboTimer > 0 ? 1 : 0
        }|${sim.stunTimer > 0 ? 1 : 0}|${sim.shieldActive ? 1 : 0}|${sim.finished ? 1 : 0}|${
          gas ? 1 : 0
        }${brake ? 1 : 0}${left ? 1 : 0}${right ? 1 : 0}|${isSpectating ? 1 : 0}`;

        if (hudSig !== sim.lastHudSig) {
          sim.lastHudSig = hudSig;
          onHudRef.current({
            lap: lapDisplay,
            totalLaps: maxLaps,
            position: rankPos,
            totalRacers: curHeat.racers.length,
            speedKmh,
            nitroRatio,
            bombCount: sim.bombCount,
            elapsedSec: sim.elapsedSec,
            heldItem: sim.bombCount > 0 ? 'bomb' : sim.nosCharge >= 0.3 ? 'turbo' : null,
            turboRemaining: sim.turboTimer,
            stunRemaining: sim.stunTimer,
            shieldActive: sim.shieldActive,
            finished: sim.finished,
            isSpectating,
            activeControl: { gas, brake, left, right },
            minimapRacers,
          });
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(renderFrame);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      };

      rafId = requestAnimationFrame(renderFrame);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        worldRig.dispose();
        envRT.dispose();
        pmrem.dispose();
        bombProjMesh.geometry.dispose();
        (bombProjMesh.material as THREE.Material).dispose();
        blastRingMesh.geometry.dispose();
        blastRingMat.dispose();

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m?.dispose();
          } else if (obj instanceof THREE.Sprite) {
            obj.material.map?.dispose();
            obj.material.dispose();
          }
        });

        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [heat.id, myParticipantId]);

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#132033]">
        <div ref={mountRef} className="w-full h-full" />

        {turboSpeedLines && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 52%, transparent 50%, rgba(56, 189, 248, 0.22) 84%, rgba(251, 146, 60, 0.32) 100%)',
            }}
          />
        )}

        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 text-white text-sm font-bold">
            Memulihkan tampilan 3D lintasan...
          </div>
        )}
      </div>
    );
  }
);
