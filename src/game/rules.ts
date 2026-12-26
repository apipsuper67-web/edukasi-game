import { HERO_PROFILES } from './assets';
import { TILE_SIZE } from './levels';
import type {
  CollectibleItem,
  HazardEntity,
  HeroId,
  InteractiveStation,
  LeaderboardEntry,
  LevelDefinition,
  PlayerEntity,
  PressurePlate,
  WasteCategory,
  WorldId,
} from './types';

export const PLAYER_RADIUS = 18;
export const PLAYER_SPEED = 225;
export const INTERACT_RADIUS = 72;

export function tileCenter(tx: number, ty: number): { x: number; y: number } {
  return {
    x: tx * TILE_SIZE + TILE_SIZE * 0.5,
    y: ty * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

export function isWalkableTile(level: LevelDefinition, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= level.gridWidth || ty >= level.gridHeight) {
    return false;
  }
  const tile = level.tiles[ty][tx];
  return tile === 0 || tile === 3;
}

export function canOccupyCircle(
  level: LevelDefinition,
  cx: number,
  cy: number,
  radius: number = PLAYER_RADIUS
): boolean {
  const minTx = Math.floor((cx - radius) / TILE_SIZE);
  const maxTx = Math.floor((cx + radius) / TILE_SIZE);
  const minTy = Math.floor((cy - radius) / TILE_SIZE);
  const maxTy = Math.floor((cy + radius) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isWalkableTile(level, tx, ty)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Axis-separated AABB/circle tile collision resolution so characters slide smoothly along walls.
 */
export function resolveTileMovement(
  level: LevelDefinition,
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number = PLAYER_RADIUS
): { x: number; y: number } {
  let nextX = x;
  let nextY = y;

  if (dx !== 0 && canOccupyCircle(level, x + dx, y, radius)) {
    nextX = x + dx;
  }
  if (dy !== 0 && canOccupyCircle(level, nextX, y + dy, radius)) {
    nextY = y + dy;
  }
  return { x: nextX, y: nextY };
}

/**
 * Updates pressure plate states and unlocks any co-op station whose group plates are all pressed.
 * Once unlocked, a station stays permanently unlocked so players can walk over to solve it!
 */
export function updatePressurePlates(
  players: PlayerEntity[],
  plates: PressurePlate[],
  stations: InteractiveStation[]
): { newlyUnlockedStationIds: string[]; synergyActive: boolean } {
  for (const plate of plates) {
    const center = tileCenter(plate.tx, plate.ty);
    let occupant: number | null = null;
    for (const p of players) {
      const dist = Math.hypot(p.x - center.x, p.y - center.y);
      if (dist <= TILE_SIZE * 0.55) {
        occupant = p.slotIndex;
        break;
      }
    }
    plate.pressed = occupant !== null;
    plate.pressedBySlot = occupant;
  }

  const groupStates = new Map<string, boolean>();
  for (const plate of plates) {
    const prev = groupStates.has(plate.pairGroup) ? groupStates.get(plate.pairGroup)! : true;
    groupStates.set(plate.pairGroup, prev && plate.pressed);
  }

  const newlyUnlockedStationIds: string[] = [];
  let synergyActive = false;

  for (const [, allPressed] of groupStates) {
    if (allPressed) synergyActive = true;
  }

  for (const st of stations) {
    if (st.lockedByGroup && !st.unlocked) {
      if (groupStates.get(st.lockedByGroup)) {
        st.unlocked = true;
        newlyUnlockedStationIds.push(st.id);
      }
    }
  }

  return { newlyUnlockedStationIds, synergyActive };
}

export interface QuizEvalResult {
  correct: boolean;
  pointsAwarded: number;
  specialtyBonus: boolean;
  keyAwarded: boolean;
  heartsDelta: number;
  isGameOver: boolean;
}

export function evaluateQuizAnswer(params: {
  selectedIndex: number;
  correctIndex: number;
  heroId: HeroId;
  worldId: WorldId;
  currentHearts: number;
}): QuizEvalResult {
  const { selectedIndex, correctIndex, heroId, worldId, currentHearts } = params;
  const correct = selectedIndex === correctIndex;
  if (correct) {
    const specialtyBonus = HERO_PROFILES[heroId].specialtyWorld === worldId;
    const basePoints = 100;
    const bonusPoints = specialtyBonus ? 25 : 0;
    return {
      correct: true,
      pointsAwarded: basePoints + bonusPoints,
      specialtyBonus,
      keyAwarded: true,
      heartsDelta: 0,
      isGameOver: false,
    };
  }

  const nextHearts = Math.max(0, currentHearts - 1);
  return {
    correct: false,
    pointsAwarded: 0,
    specialtyBonus: false,
    keyAwarded: false,
    heartsDelta: -1,
    isGameOver: nextHearts <= 0,
  };
}

export interface WasteDeliveryResult {
  matched: boolean;
  pointsAwarded: number;
  heartsDelta: number;
  allWasteSorted: boolean;
  keyAwarded: boolean;
}

export function evaluateWasteDelivery(params: {
  carriedCategory: WasteCategory;
  binCategory: WasteCategory;
  heroId: HeroId;
  sortedSoFar: number;
  totalWaste: number;
}): WasteDeliveryResult {
  const { carriedCategory, binCategory, heroId, sortedSoFar, totalWaste } = params;
  if (carriedCategory === binCategory) {
    const nextSorted = sortedSoFar + 1;
    const bonus = HERO_PROFILES[heroId].specialtyWorld === 'eco' ? 20 : 0;
    const allWasteSorted = nextSorted >= totalWaste;
    return {
      matched: true,
      pointsAwarded: 75 + bonus + (allWasteSorted ? 50 : 0),
      heartsDelta: 0,
      allWasteSorted,
      keyAwarded: allWasteSorted,
    };
  }
  return {
    matched: false,
    pointsAwarded: 0,
    heartsDelta: -1,
    allWasteSorted: false,
    keyAwarded: false,
  };
}

export function findNearestInteractable(
  player: PlayerEntity,
  stations: InteractiveStation[],
  gateOpen: boolean
): InteractiveStation | null {
  let best: InteractiveStation | null = null;
  let bestDist = INTERACT_RADIUS;

  for (const st of stations) {
    if (st.kind === 'quiz' && st.solved) continue;
    if (st.kind === 'gate' && !gateOpen) continue;
    if (st.kind === 'bin' && !player.carryingWasteId) continue;

    const c = tileCenter(st.tx, st.ty);
    const d = Math.hypot(player.x - c.x, player.y - c.y);
    if (d <= bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return best;
}

export function calculateClearBonus(elapsedSeconds: number, heartsRemaining: number): number {
  const speedBonus = Math.max(0, Math.round((150 - elapsedSeconds) * 2));
  const heartBonus = Math.max(0, heartsRemaining) * 40;
  return speedBonus + heartBonus;
}

export function computeStarRating(heartsRemaining: number, maxHearts: number, elapsedSeconds: number): number {
  if (heartsRemaining >= maxHearts - 1 && elapsedSeconds <= 110) return 3;
  if (heartsRemaining >= 2 && elapsedSeconds <= 180) return 2;
  return 1;
}

export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.clearSeconds - b.clearSeconds;
  });
}

/**
 * Cooperative bot AI steering vector:
 * 1. If a pressure plate group has an unlocked target station still locked, steer to an unoccupied plate (especially when a teammate is on/near the other plate).
 * 2. If in Eco World and carrying waste, steer directly to the matching recycling bin.
 * 3. If gate is open, steer to the gate.
 * 4. Otherwise follow the lead human player at a comfortable spacing while nudging away from active hazards.
 */
export function computeBotSteering(params: {
  bot: PlayerEntity;
  allPlayers: PlayerEntity[];
  plates: PressurePlate[];
  stations: InteractiveStation[];
  collectibles: CollectibleItem[];
  hazards: HazardEntity[];
  gateOpen: boolean;
}): { vx: number; vy: number } {
  const { bot, allPlayers, plates, stations, collectibles, hazards, gateOpen } = params;
  const leader = allPlayers.find((p) => p.controlMode === 'human') ?? allPlayers[0];

  let targetX = leader.x + (bot.slotIndex % 2 === 0 ? -54 : 54);
  let targetY = leader.y + 42;
  let stopRadius = 26;

  // Priority 1: Gate is open -> head to gate
  if (gateOpen) {
    const gate = stations.find((s) => s.kind === 'gate');
    if (gate) {
      const c = tileCenter(gate.tx, gate.ty);
      targetX = c.x;
      targetY = c.y + 24;
      stopRadius = 20;
    }
  } else if (bot.carryingCategory) {
    // Priority 2: Deliver carried waste to matching bin
    const matchingBin = stations.find(
      (s) => s.kind === 'bin' && s.binCategory === bot.carryingCategory
    );
    if (matchingBin) {
      const c = tileCenter(matchingBin.tx, matchingBin.ty);
      targetX = c.x;
      targetY = c.y;
      stopRadius = 18;
    }
  } else {
    // Priority 3: Help with locked co-op pressure plate
    const lockedStation = stations.find((s) => s.lockedByGroup && !s.unlocked);
    if (lockedStation) {
      const groupPlates = plates.filter((pl) => pl.pairGroup === lockedStation.lockedByGroup);
      // Prefer a plate not pressed by another player (or already pressed by this bot)
      const myPlate =
        groupPlates.find((pl) => pl.pressedBySlot === bot.slotIndex) ??
        groupPlates.find((pl) => !pl.pressed) ??
        groupPlates[0];
      if (myPlate) {
        const c = tileCenter(myPlate.tx, myPlate.ty);
        targetX = c.x;
        targetY = c.y;
        stopRadius = 8;
      }
    } else {
      // Priority 4: Pick up nearby unsorted waste if available
      const looseWaste = collectibles.find(
        (c) => c.kind === 'waste' && !c.collected && c.carriedBySlot == null
      );
      if (looseWaste && bot.slotIndex === 1) {
        const c = tileCenter(looseWaste.tx, looseWaste.ty);
        targetX = c.x;
        targetY = c.y;
        stopRadius = 10;
      }
    }
  }

  let dx = targetX - bot.x;
  let dy = targetY - bot.y;
  const dist = Math.hypot(dx, dy);

  if (dist <= stopRadius) {
    return { vx: 0, vy: 0 };
  }

  dx /= dist;
  dy /= dist;

  // Mild hazard avoidance steering
  for (const h of hazards) {
    if (!h.active) continue;
    const hdx = bot.x - h.x;
    const hdy = bot.y - h.y;
    const hDist = Math.hypot(hdx, hdy);
    if (hDist > 1 && hDist < h.radius + 54) {
      const repel = (h.radius + 54 - hDist) / 54;
      dx += (hdx / hDist) * repel * 1.4;
      dy += (hdy / hDist) * repel * 1.4;
    }
  }

  const finalMag = Math.hypot(dx, dy);
  if (finalMag < 0.01) return { vx: 0, vy: 0 };
  return { vx: dx / finalMag, vy: dy / finalMag };
}
