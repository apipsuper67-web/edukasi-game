export type RaceItemType = 'turbo' | 'bomb' | 'shield';

export interface TrackPoint {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

export interface TrackPoint3D {
  x: number;
  y: number;
  z: number;
  // Forward unit tangent
  tx: number;
  ty: number;
  tz: number;
  // Screen-right horizontal normal (laneOffset = -1 left, +1 right)
  rx: number;
  ry: number;
  rz: number;
  // Up unit normal
  ux: number;
  uy: number;
  uz: number;
}

export interface CircuitTheme {
  id: string;
  name: string;
  biome: 'desert' | 'city' | 'valley' | 'tropical' | 'golden';
  grassLight: string;
  grassDark: string;
  asphalt: string;
  asphaltInner: string;
  curbPrimary: string;
  curbSecondary: string;
  accent: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  groundColor: string;
  ridgeColor: string;
}

export const HEAT_CIRCUIT_THEMES: Record<string, CircuitTheme> = {
  'heat-1': {
    id: 'heat-1',
    name: 'Heat A · Gurun Canyon',
    biome: 'desert',
    grassLight: '#e7c17a',
    grassDark: '#d4a65a',
    asphalt: '#334155',
    asphaltInner: '#475569',
    curbPrimary: '#ef4444',
    curbSecondary: '#f8fafc',
    accent: '#f59e0b',
    skyTop: '#0d6efd',
    skyHorizon: '#8fd3fe',
    fogColor: '#cde8fb',
    groundColor: '#e7be72',
    ridgeColor: '#b97b49',
  },
  'heat-2': {
    id: 'heat-2',
    name: 'Heat B · Kota Sains',
    biome: 'city',
    grassLight: '#4fa36b',
    grassDark: '#3f8a59',
    asphalt: '#333f52',
    asphaltInner: '#46556e',
    curbPrimary: '#06b6d4',
    curbSecondary: '#f8fafc',
    accent: '#0891b2',
    skyTop: '#1677e8',
    skyHorizon: '#99dcff',
    fogColor: '#c9e8fa',
    groundColor: '#56aa68',
    ridgeColor: '#64748b',
  },
  'heat-3': {
    id: 'heat-3',
    name: 'Heat C · Lembah Nusantara',
    biome: 'valley',
    grassLight: '#4da053',
    grassDark: '#3b8440',
    asphalt: '#383b44',
    asphaltInner: '#4e525f',
    curbPrimary: '#ef4444',
    curbSecondary: '#ffffff',
    accent: '#16a34a',
    skyTop: '#127be0',
    skyHorizon: '#92d8ff',
    fogColor: '#c8eafc',
    groundColor: '#4da449',
    ridgeColor: '#2e6e36',
  },
  'heat-4': {
    id: 'heat-4',
    name: 'Heat D · Sirkuit Tropis',
    biome: 'tropical',
    grassLight: '#3d9960',
    grassDark: '#2e7d4c',
    asphalt: '#2f3e46',
    asphaltInner: '#445863',
    curbPrimary: '#10b981',
    curbSecondary: '#ecfdf5',
    accent: '#059669',
    skyTop: '#0e78db',
    skyHorizon: '#8ce0ff',
    fogColor: '#c2ecfb',
    groundColor: '#44a56c',
    ridgeColor: '#1f704c',
  },
  final: {
    id: 'final',
    name: 'Grand Final 4 Besar · Sirkuit Emas',
    biome: 'golden',
    grassLight: '#365848',
    grassDark: '#294538',
    asphalt: '#283040',
    asphaltInner: '#3c475e',
    curbPrimary: '#f59e0b',
    curbSecondary: '#ffffff',
    accent: '#eab308',
    skyTop: '#1b3f8f',
    skyHorizon: '#f9b766',
    fogColor: '#f5c787',
    groundColor: '#4e774c',
    ridgeColor: '#9c6236',
  },
};

export const TRACK_CANVAS_W = 1200;
export const TRACK_CANVAS_H = 720;
export const TRACK_HALF_WIDTH = 68;

// Expanded Grand Prix 3D Circuit constants (meters)
// Wide 4-lane highway (~26m total width) so 5 supercars overtake comfortably!
export const ROAD_HALF_WIDTH_3D = 13.0;
export const LANE_LIMIT_3D = 0.86;

// Balanced, controllable speed constants on the expanded ~2,500m circuit:
// 1 lap at full Gas (~0.0315 laps/sec) takes ~31-33 seconds -> 3 laps = ~95 seconds of fun racing!
export const CAR_SPEED_GAS = 0.0315;
export const CAR_SPEED_TURBO = 0.046;
export const CAR_SPEED_COAST = 0.004;
export const CAR_SPEED_STUN = 0.009;
export const SPEED_TO_KMH = 6800; // 0.0315 -> ~214 km/h, 0.046 -> ~313 km/h

/**
 * Evaluates a smooth closed 2D Grand Prix circuit (kept for minimap / compatibility).
 */
export function sampleCircuitPoint(sRaw: number): TrackPoint {
  const s = ((sRaw % 1) + 1) % 1;
  const t = s * Math.PI * 2;
  const cx = TRACK_CANVAS_W * 0.5;
  const cy = TRACK_CANVAS_H * 0.51;

  const rx = 435;
  const ry = 228;
  const evalXY = (angle: number) => {
    const x = cx + Math.cos(angle) * rx + Math.sin(angle * 2) * 44;
    const y = cy + Math.sin(angle) * ry - Math.cos(angle * 3) * 28;
    return { x, y };
  };

  const eps = 0.0015;
  const p = evalXY(t);
  const pNext = evalXY(t + eps);
  const pPrev = evalXY(t - eps);
  const dx = pNext.x - pPrev.x;
  const dy = pNext.y - pPrev.y;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;

  return { x: p.x, y: p.y, tx, ty, nx, ny };
}

/**
 * Evaluates an EXPANDED Grand Prix 3D closed circuit (~2,550 meters per lap!)
 * featuring long speed straights, sweeping S-curves, a stadium turn, and gentle rolling hills.
 * `right = normalize(tangent × worldUp)` so laneOffset < 0 is screen-left and > 0 is screen-right.
 */
export function sampleTrack3D(sRaw: number): TrackPoint3D {
  const s = ((sRaw % 1) + 1) % 1;
  const t = s * Math.PI * 2;

  const evalPos = (angle: number) => {
    // Wide ~2,550m Grand Prix circuit with multi-section variety & sweeping bends
    const x =
      Math.sin(angle) * 430 +
      Math.sin(angle * 2) * 68 +
      Math.cos(angle * 3) * 32;
    const z =
      -Math.cos(angle) * 320 +
      Math.cos(angle * 2) * 48 -
      Math.sin(angle * 3) * 26;
    // Smooth scenic rolling elevation
    const y = Math.sin(angle * 2) * 4.2 + Math.cos(angle * 3) * 1.9;
    return { x, y, z };
  };

  const eps = 0.0009;
  const p = evalPos(t);
  const pNext = evalPos(t + eps);
  const pPrev = evalPos(t - eps);

  const dtx = pNext.x - pPrev.x;
  const dty = pNext.y - pPrev.y;
  const dtz = pNext.z - pPrev.z;
  const tLen = Math.hypot(dtx, dty, dtz) || 1;
  const tx = dtx / tLen;
  const ty = dty / tLen;
  const tz = dtz / tLen;

  // right = normalize(tangent × (0, 1, 0)) = normalize(-tz, 0, tx)
  const rRawX = -tz;
  const rRawZ = tx;
  const rLen = Math.hypot(rRawX, rRawZ) || 1;
  const rx = rRawX / rLen;
  const ry = 0;
  const rz = rRawZ / rLen;

  // up = right × tangent
  const uxRaw = ry * tz - rz * ty;
  const uyRaw = rz * tx - rx * tz;
  const uzRaw = rx * ty - ry * tx;
  const uLen = Math.hypot(uxRaw, uyRaw, uzRaw) || 1;

  return {
    x: p.x,
    y: p.y,
    z: p.z,
    tx,
    ty,
    tz,
    rx,
    ry,
    rz,
    ux: uxRaw / uLen,
    uy: uyRaw / uLen,
    uz: uzRaw / uLen,
  };
}

/**
 * Computes approximate total circuit length in meters by sampling the closed 3D spline.
 */
export function computeTrackPerimeter3D(samples = 360): number {
  let total = 0;
  let prev = sampleTrack3D(0);
  for (let i = 1; i <= samples; i++) {
    const cur = sampleTrack3D(i / samples);
    total += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    prev = cur;
  }
  return total;
}

/**
 * Converts normalized track position `s` and lateral `laneOffset` [-1, 1]
 * into 3D world coordinates right on top of the road deck.
 */
export function trackToWorld3D(
  s: number,
  laneOffset: number,
  heightOffset = 0
): {
  x: number;
  y: number;
  z: number;
  frame: TrackPoint3D;
} {
  const frame = sampleTrack3D(s);
  const clamped = Math.max(-LANE_LIMIT_3D, Math.min(LANE_LIMIT_3D, laneOffset));
  const lateral = clamped * (ROAD_HALF_WIDTH_3D - 1.75);
  return {
    x: frame.x + frame.rx * lateral + frame.ux * heightOffset,
    y: frame.y + frame.ry * lateral + frame.uy * heightOffset,
    z: frame.z + frame.rz * lateral + frame.uz * heightOffset,
    frame,
  };
}

/**
 * Converts 2D track coordinates (kept for compatibility).
 */
export function trackToWorld(s: number, laneOffset: number): { x: number; y: number; angle: number } {
  const pt = sampleCircuitPoint(s);
  const clampedLane = Math.max(-0.92, Math.min(0.92, laneOffset));
  const offsetPx = clampedLane * (TRACK_HALF_WIDTH - 16);
  return {
    x: pt.x + pt.nx * offsetPx,
    y: pt.y + pt.ny * offsetPx,
    angle: Math.atan2(pt.ty, pt.tx),
  };
}

export interface LocalCarPhysicsState {
  speedS: number;
  laneOffset: number;
  laneVel: number;
  steerVisual: number;
  totalProgress: number;
  s: number;
}

export interface LocalCarControlInput {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  isTurbo: boolean;
  isStunned: boolean;
}

/**
 * Smooth, predictable, controllable arcade driving physics:
 * - Holding Gas accelerates smoothly to ~214 km/h; releasing Gas coasts gently downward.
 * - Holding Brake slows decisively right down to 0 km/h for full driver control.
 * - Steering Left/Right applies smooth damped lateral velocity (works identically with Arrows, WASD, or touch buttons).
 */
export function stepLocalCarPhysics(
  state: LocalCarPhysicsState,
  input: LocalCarControlInput,
  dt: number
): LocalCarPhysicsState {
  const safeDt = Math.min(0.1, Math.max(0.001, dt));

  // Longitudinal speed control
  let targetSpeed = CAR_SPEED_COAST;
  let accelResponse = 1.65; // gentle coasting deceleration when no pedal pressed

  if (input.isStunned) {
    targetSpeed = CAR_SPEED_STUN;
    accelResponse = 5.5;
  } else if (input.brake) {
    targetSpeed = 0;
    accelResponse = 6.2; // crisp responsive braking!
  } else if (input.isTurbo) {
    targetSpeed = CAR_SPEED_TURBO;
    accelResponse = 3.8;
  } else if (input.gas) {
    targetSpeed = CAR_SPEED_GAS;
    accelResponse = 2.4; // smooth progressive acceleration!
  }

  let nextSpeed = state.speedS + (targetSpeed - state.speedS) * (1 - Math.exp(-accelResponse * safeDt));
  if (input.brake && nextSpeed < 0.0008) nextSpeed = 0;

  // Smooth, controllable lateral steering with inertia + crisp snap-back damping
  const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const speedSteerFactor = nextSpeed < 0.002 ? 0.35 : 1.0;
  const maxLaneVel = (input.isStunned ? 0.45 : 1.12) * speedSteerFactor;
  const targetLaneVel = steerDir * maxLaneVel;
  const steerResponse = steerDir !== 0 ? 8.5 : 11.5;
  let nextLaneVel =
    state.laneVel + (targetLaneVel - state.laneVel) * (1 - Math.exp(-steerResponse * safeDt));

  let nextLane = state.laneOffset + nextLaneVel * safeDt;
  if (nextLane < -LANE_LIMIT_3D) {
    nextLane = -LANE_LIMIT_3D;
    nextLaneVel = Math.max(0, nextLaneVel);
  } else if (nextLane > LANE_LIMIT_3D) {
    nextLane = LANE_LIMIT_3D;
    nextLaneVel = Math.min(0, nextLaneVel);
  }

  const nextSteerVisual =
    state.steerVisual + (steerDir - state.steerVisual) * (1 - Math.exp(-10 * safeDt));

  const curbPenalty = Math.abs(nextLane) > 0.81 ? 0.92 : 1.0;
  const nextProgress = state.totalProgress + nextSpeed * curbPenalty * safeDt;
  const nextS = ((nextProgress % 1) + 1) % 1;

  return {
    speedS: nextSpeed,
    laneOffset: nextLane,
    laneVel: nextLaneVel,
    steerVisual: nextSteerVisual,
    totalProgress: nextProgress,
    s: nextS,
  };
}

export interface TrackItemBox {
  id: string;
  s: number;
  laneOffset: number;
  kind: RaceItemType;
  cooldown: number;
}

/**
 * Creates 26 well-spaced glowing 3D pickups across the expanded 2,550m circuit:
 * - 'turbo': Glowing Blue Lightning Bolt (charges NOS Turbo)
 * - 'bomb': Glowing Red Bomb Canister (loads Bom Lempar)
 * - 'shield': Spinning Golden Coin / Shield Emblem (activates Tameng Ilmu + NOS bonus)
 */
export function createTrackItemBoxes(): TrackItemBox[] {
  const layout: Array<{ s: number; laneOffset: number; kind: RaceItemType }> = [
    { s: 0.024, laneOffset: 0.0, kind: 'turbo' },
    { s: 0.028, laneOffset: -0.58, kind: 'shield' },
    { s: 0.032, laneOffset: 0.58, kind: 'bomb' },
    { s: 0.085, laneOffset: -0.45, kind: 'bomb' },
    { s: 0.092, laneOffset: 0.45, kind: 'turbo' },
    { s: 0.145, laneOffset: 0.0, kind: 'shield' },
    { s: 0.195, laneOffset: -0.55, kind: 'turbo' },
    { s: 0.205, laneOffset: 0.5, kind: 'bomb' },
    { s: 0.275, laneOffset: 0.0, kind: 'turbo' },
    { s: 0.325, laneOffset: -0.52, kind: 'shield' },
    { s: 0.365, laneOffset: 0.48, kind: 'bomb' },
    { s: 0.415, laneOffset: -0.35, kind: 'turbo' },
    { s: 0.465, laneOffset: 0.42, kind: 'shield' },
    { s: 0.51, laneOffset: -0.46, kind: 'bomb' },
    { s: 0.525, laneOffset: 0.48, kind: 'turbo' },
    { s: 0.585, laneOffset: 0.0, kind: 'shield' },
    { s: 0.635, laneOffset: -0.52, kind: 'bomb' },
    { s: 0.65, laneOffset: 0.45, kind: 'turbo' },
    { s: 0.715, laneOffset: 0.0, kind: 'turbo' },
    { s: 0.755, laneOffset: -0.48, kind: 'shield' },
    { s: 0.795, laneOffset: 0.52, kind: 'bomb' },
    { s: 0.845, laneOffset: -0.36, kind: 'turbo' },
    { s: 0.885, laneOffset: 0.44, kind: 'bomb' },
    { s: 0.92, laneOffset: -0.5, kind: 'shield' },
    { s: 0.955, laneOffset: 0.0, kind: 'turbo' },
    { s: 0.965, laneOffset: 0.55, kind: 'bomb' },
  ];
  return layout.map((item, idx) => ({
    id: `pickup-${idx}`,
    s: item.s,
    laneOffset: item.laneOffset,
    kind: item.kind,
    cooldown: 0,
  }));
}

export function rollRaceItem(rankIndex: number, rng = Math.random): RaceItemType {
  const r = rng();
  if (rankIndex === 0) {
    if (r < 0.42) return 'shield';
    if (r < 0.78) return 'turbo';
    return 'bomb';
  }
  if (r < 0.52) return 'turbo';
  if (r < 0.88) return 'bomb';
  return 'shield';
}

export function computeForwardDelta(fromProgress: number, toProgress: number): number {
  return toProgress - fromProgress;
}

/**
 * Selects the best target rival directly ahead in the same Heat when throwing a Bomb.
 * Falls back to closest pursuer if attacker is in 1st place.
 */
export function findBombTargetId<
  T extends { id: string; totalProgress: number; finished: boolean; stunTimer?: number },
>(attackerId: string, racers: T[]): string | null {
  const attacker = racers.find((r) => r.id === attackerId);
  if (!attacker) return null;

  const candidates = racers.filter((r) => r.id !== attackerId && !r.finished);
  if (candidates.length === 0) return null;

  const ahead = candidates
    .filter((r) => r.totalProgress >= attacker.totalProgress)
    .sort((a, b) => a.totalProgress - b.totalProgress);

  if (ahead.length > 0) {
    return ahead[0].id;
  }

  const behind = [...candidates].sort((a, b) => b.totalProgress - a.totalProgress);
  return behind[0].id;
}

// High-gloss supercar liveries matching the arcade references
export const KART_COLORS = ['#d91632', '#facc15', '#1d56e8', '#16c95b', '#f8fafc'];
export const KART_STRIPE_COLORS = ['#ffffff', '#0f172a', '#ffffff', '#0f172a', '#e11d48'];
