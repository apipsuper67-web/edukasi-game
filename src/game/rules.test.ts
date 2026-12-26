import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, TILE_SIZE } from './levels';
import { getQuestionsForWorldAndGrade } from './questions';
import {
  calculateClearBonus,
  computeBotSteering,
  computeStarRating,
  evaluateQuizAnswer,
  evaluateWasteDelivery,
  resolveTileMovement,
  sortLeaderboard,
  tileCenter,
  updatePressurePlates,
} from './rules';
import type { InteractiveStation, PlayerEntity, PressurePlate } from './types';

function makePlayer(overrides: Partial<PlayerEntity> = {}): PlayerEntity {
  const c = tileCenter(8, 9);
  return {
    slotIndex: 0,
    heroId: 'arka',
    name: 'Arka',
    controlMode: 'human',
    x: c.x,
    y: c.y,
    vx: 0,
    vy: 0,
    facingX: 0,
    facingY: 1,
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
    ...overrides,
  };
}

test('all 4 worlds have questions for every grade level (SD, SMP, SMA-SMK)', () => {
  const worlds = ['math', 'science', 'history', 'eco'] as const;
  const grades = ['SD', 'SMP', 'SMA-SMK'] as const;

  for (const w of worlds) {
    for (const g of grades) {
      const qs = getQuestionsForWorldAndGrade(w, g);
      assert.ok(qs.length >= 3, `Expected >= 3 questions for ${w}/${g}, got ${qs.length}`);
      for (const q of qs) {
        assert.equal(q.options.length, 4);
        assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
      }
    }
  }
});

test('resolveTileMovement blocks walls but allows sliding along free axis', () => {
  const mathLevel = LEVELS[0];
  // Tile (1, 1) is open floor; tile (0, 1) is wall on the left, tile (1, 2) is open below
  const pos = tileCenter(1, 1);
  const moved = resolveTileMovement(mathLevel, pos.x, pos.y, -40, 20);
  // X should stay blocked from entering wall tile 0, Y should advance cleanly
  assert.equal(moved.x, pos.x);
  assert.equal(moved.y, pos.y + 20);
});

test('co-op pressure plates unlock locked station only when both plates are pressed simultaneously', () => {
  const plates: PressurePlate[] = [
    { id: 'p1', tx: 6, ty: 6, pairGroup: 'vault', label: 'A', pressed: false, pressedBySlot: null },
    { id: 'p2', tx: 13, ty: 6, pairGroup: 'vault', label: 'B', pressed: false, pressedBySlot: null },
  ];
  const stations: InteractiveStation[] = [
    { id: 'q3', tx: 9, ty: 4, kind: 'quiz', label: 'Logika', solved: false, lockedByGroup: 'vault', unlocked: false },
  ];

  const p1Pos = tileCenter(6, 6);
  const p2Off = tileCenter(8, 9);
  const players = [
    makePlayer({ slotIndex: 0, x: p1Pos.x, y: p1Pos.y }),
    makePlayer({ slotIndex: 1, x: p2Off.x, y: p2Off.y }),
  ];

  const r1 = updatePressurePlates(players, plates, stations);
  assert.equal(r1.synergyActive, false);
  assert.equal(stations[0].unlocked, false);

  // Move player 2 onto second plate
  const p2On = tileCenter(13, 6);
  players[1].x = p2On.x;
  players[1].y = p2On.y;

  const r2 = updatePressurePlates(players, plates, stations);
  assert.equal(r2.synergyActive, true);
  assert.equal(stations[0].unlocked, true);
  assert.deepEqual(r2.newlyUnlockedStationIds, ['q3']);
});

test('evaluateQuizAnswer awards specialty bonus and triggers game over at 0 hearts', () => {
  const goodSpecialty = evaluateQuizAnswer({
    selectedIndex: 2,
    correctIndex: 2,
    heroId: 'arka',
    worldId: 'math',
    currentHearts: 4,
  });
  assert.equal(goodSpecialty.correct, true);
  assert.equal(goodSpecialty.pointsAwarded, 125);
  assert.equal(goodSpecialty.specialtyBonus, true);
  assert.equal(goodSpecialty.keyAwarded, true);

  const wrongFinal = evaluateQuizAnswer({
    selectedIndex: 0,
    correctIndex: 2,
    heroId: 'nadia',
    worldId: 'math',
    currentHearts: 1,
  });
  assert.equal(wrongFinal.correct, false);
  assert.equal(wrongFinal.heartsDelta, -1);
  assert.equal(wrongFinal.isGameOver, true);
});

test('evaluateWasteDelivery awards Eco key on final correct delivery and penalizes mismatch', () => {
  const mismatch = evaluateWasteDelivery({
    carriedCategory: 'b3',
    binCategory: 'organik',
    heroId: 'sari',
    sortedSoFar: 0,
    totalWaste: 3,
  });
  assert.equal(mismatch.matched, false);
  assert.equal(mismatch.heartsDelta, -1);
  assert.equal(mismatch.keyAwarded, false);

  const finalMatch = evaluateWasteDelivery({
    carriedCategory: 'b3',
    binCategory: 'b3',
    heroId: 'sari',
    sortedSoFar: 2,
    totalWaste: 3,
  });
  assert.equal(finalMatch.matched, true);
  assert.equal(finalMatch.allWasteSorted, true);
  assert.equal(finalMatch.keyAwarded, true);
  assert.equal(finalMatch.pointsAwarded, 145); // 75 + 20 Sari Eco bonus + 50 completion bonus
});

test('cooperative bot steers toward unoccupied pressure plate when station is locked', () => {
  const p1Pos = tileCenter(6, 6);
  const botStart = tileCenter(10, 9);
  const bot = makePlayer({ slotIndex: 1, controlMode: 'bot', x: botStart.x, y: botStart.y });
  const human = makePlayer({ slotIndex: 0, controlMode: 'human', x: p1Pos.x, y: p1Pos.y });
  const plates: PressurePlate[] = [
    { id: 'p1', tx: 6, ty: 6, pairGroup: 'vault', label: 'A', pressed: true, pressedBySlot: 0 },
    { id: 'p2', tx: 13, ty: 6, pairGroup: 'vault', label: 'B', pressed: false, pressedBySlot: null },
  ];
  const stations: InteractiveStation[] = [
    { id: 'q3', tx: 9, ty: 4, kind: 'quiz', label: 'Logika', solved: false, lockedByGroup: 'vault', unlocked: false },
  ];

  const steer = computeBotSteering({
    bot,
    allPlayers: [human, bot],
    plates,
    stations,
    collectibles: [],
    hazards: [],
    gateOpen: false,
  });
  // Plate B is at tx=13, ty=6, which is to the right (+x) and above (-y) botStart (10, 9)
  assert.ok(steer.vx > 0.3, `Expected positive vx toward right plate, got ${steer.vx}`);
  assert.ok(steer.vy < -0.3, `Expected negative vy toward upper plate, got ${steer.vy}`);
});

test('star rating, clear bonus, and leaderboard sorting behave deterministically', () => {
  assert.equal(computeStarRating(5, 5, 75), 3);
  assert.equal(computeStarRating(2, 5, 140), 2);
  assert.equal(computeStarRating(1, 5, 220), 1);
  assert.ok(calculateClearBonus(60, 5) > calculateClearBonus(140, 2));

  const sorted = sortLeaderboard([
    { id: '1', teamName: 'B', grade: 'SMP', score: 900, clearSeconds: 180, playerCount: 2, stars: 2, dateLabel: 'Hari ini' },
    { id: '2', teamName: 'A', grade: 'SMP', score: 1200, clearSeconds: 200, playerCount: 3, stars: 3, dateLabel: 'Hari ini' },
    { id: '3', teamName: 'C', grade: 'SMP', score: 1200, clearSeconds: 150, playerCount: 2, stars: 3, dateLabel: 'Hari ini' },
  ]);
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['3', '2', '1']
  );
  assert.equal(TILE_SIZE, 64);
});
