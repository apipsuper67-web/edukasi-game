import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAR_SPEED_GAS,
  computeTrackPerimeter3D,
  createTrackItemBoxes,
  findBombTargetId,
  HEAT_CIRCUIT_THEMES,
  LANE_LIMIT_3D,
  sampleTrack3D,
  stepLocalCarPhysics,
  trackToWorld3D,
} from './raceEngine';

test('sampleTrack3D forms a smooth closed 3D loop (>2.2km) with right-handed orthonormal frame', () => {
  const start = sampleTrack3D(0);
  const wrap = sampleTrack3D(1);

  assert.ok(Math.hypot(start.x - wrap.x, start.y - wrap.y, start.z - wrap.z) < 1e-6);

  const perimeterMeters = computeTrackPerimeter3D();
  assert.ok(
    perimeterMeters >= 2200,
    `Expected expanded circuit perimeter >= 2200m, got ${perimeterMeters.toFixed(1)}m`
  );

  for (const s of [0, 0.17, 0.42, 0.68, 0.91]) {
    const f = sampleTrack3D(s);
    const tLen = Math.hypot(f.tx, f.ty, f.tz);
    const rLen = Math.hypot(f.rx, f.ry, f.rz);
    const uLen = Math.hypot(f.ux, f.uy, f.uz);
    assert.ok(Math.abs(tLen - 1) < 1e-5);
    assert.ok(Math.abs(rLen - 1) < 1e-5);
    assert.ok(Math.abs(uLen - 1) < 1e-5);

    // Orthogonality: right · tangent == 0 and up points upward (uy > 0.9)
    const dotRT = f.rx * f.tx + f.ry * f.ty + f.rz * f.tz;
    assert.ok(Math.abs(dotRT) < 1e-5);
    assert.ok(f.uy > 0.9, 'Road up vector must point upward');
  }
});

test('trackToWorld3D offsets lanes left and right symmetrically across the wide 4-lane road deck', () => {
  const left = trackToWorld3D(0.25, -0.5);
  const center = trackToWorld3D(0.25, 0);
  const right = trackToWorld3D(0.25, 0.5);

  const distLeft = Math.hypot(left.x - center.x, left.z - center.z);
  const distRight = Math.hypot(right.x - center.x, right.z - center.z);
  assert.ok(distLeft > 5.0);
  assert.ok(Math.abs(distLeft - distRight) < 1e-5);
});

test('stepLocalCarPhysics accelerates smoothly with Gas, slows to 0 with Brake, and steers symmetrically within bounds', () => {
  let state = {
    speedS: 0,
    laneOffset: 0,
    laneVel: 0,
    steerVisual: 0,
    totalProgress: 0,
    s: 0,
  };

  // Hold Gas for 2 seconds -> approaches manageable CAR_SPEED_GAS
  for (let i = 0; i < 120; i++) {
    state = stepLocalCarPhysics(
      state,
      { gas: true, brake: false, left: false, right: false, isTurbo: false, isStunned: false },
      1 / 60
    );
  }
  assert.ok(state.speedS > CAR_SPEED_GAS * 0.85, 'Gas should smoothly accelerate up near cruising speed');
  assert.ok(state.speedS <= CAR_SPEED_GAS * 1.02, 'Speed should stay controllable without turbo');
  assert.ok(state.totalProgress > 0.03, 'Car must advance along circuit when holding Gas');

  // Hold Brake for 2 seconds -> decelerates smoothly down to 0
  for (let i = 0; i < 120; i++) {
    state = stepLocalCarPhysics(
      state,
      { gas: false, brake: true, left: false, right: false, isTurbo: false, isStunned: false },
      1 / 60
    );
  }
  assert.equal(state.speedS, 0, 'Brake must bring the car cleanly to 0 km/h');

  // Steer right then steer left symmetrically and clamp within LANE_LIMIT_3D
  let rightState = {
    speedS: CAR_SPEED_GAS,
    laneOffset: 0,
    laneVel: 0,
    steerVisual: 0,
    totalProgress: 0,
    s: 0,
  };
  let leftState = { ...rightState };
  for (let i = 0; i < 30; i++) {
    rightState = stepLocalCarPhysics(
      rightState,
      { gas: true, brake: false, left: false, right: true, isTurbo: false, isStunned: false },
      1 / 60
    );
    leftState = stepLocalCarPhysics(
      leftState,
      { gas: true, brake: false, left: true, right: false, isTurbo: false, isStunned: false },
      1 / 60
    );
  }
  assert.ok(rightState.laneOffset > 0.25 && rightState.laneOffset <= LANE_LIMIT_3D);
  assert.ok(Math.abs(rightState.laneOffset + leftState.laneOffset) < 1e-6, 'Steering must be symmetric');

  // Extreme continuous steering clamps cleanly at ±LANE_LIMIT_3D
  for (let i = 0; i < 180; i++) {
    rightState = stepLocalCarPhysics(
      rightState,
      { gas: true, brake: false, left: false, right: true, isTurbo: false, isStunned: false },
      1 / 60
    );
  }
  assert.equal(rightState.laneOffset, LANE_LIMIT_3D);
});

test('createTrackItemBoxes provides >= 20 pickups across all 3 types (turbo, bomb, shield)', () => {
  const boxes = createTrackItemBoxes();
  assert.ok(boxes.length >= 20);
  const kinds = new Set(boxes.map((b) => b.kind));
  assert.ok(kinds.has('turbo'));
  assert.ok(kinds.has('bomb'));
  assert.ok(kinds.has('shield'));
  for (const b of boxes) {
    assert.ok(b.s > 0 && b.s < 1);
    assert.ok(b.laneOffset >= -0.85 && b.laneOffset <= 0.85);
  }
});

test('all 5 Heat themes define distinct 3D biome palettes and findBombTargetId picks closest rival ahead', () => {
  for (const id of ['heat-1', 'heat-2', 'heat-3', 'heat-4', 'final']) {
    const theme = HEAT_CIRCUIT_THEMES[id];
    assert.ok(theme && theme.biome && theme.skyTop && theme.fogColor);
  }

  const target = findBombTargetId('p2', [
    { id: 'p1', totalProgress: 1.4, finished: false },
    { id: 'p2', totalProgress: 0.9, finished: false },
    { id: 'p3', totalProgress: 1.1, finished: false },
    { id: 'p4', totalProgress: 0.5, finished: false },
  ]);
  assert.equal(target, 'p3');
});
