import test from 'node:test';
import assert from 'node:assert/strict';
import { RaceTournamentStore } from './raceTournamentStore';

test('RaceTournamentStore splits 20 racers into 4 isolated heats of 5, isolates bomb attacks, and promotes 4 heat winners to Final', () => {
  const store = new RaceTournamentStore();
  const created = store.createRoom({
    hostName: 'Arka 9A',
    heroId: 'arka',
    grade: 'SMP',
    totalLaps: 3,
    fillWithBots: true,
  });
  assert.equal(created.room.totalLaps, 3);
  assert.equal(created.room.code.length, 6);

  // Second real student joins same room
  const joined = store.joinRoom({
    code: created.room.code,
    name: 'Nadia 9A',
    heroId: 'nadia',
  });
  assert.equal(joined.ok, true);
  if (!joined.ok) return;

  const t0 = 1_700_000_000_000;
  const started = store.startTournament({
    code: created.room.code,
    hostToken: created.hostToken,
    now: t0,
  });
  assert.equal(started.ok, true);
  if (!started.ok) return;

  // Must create 4 separate heats of 5 racers each (total 20 racers)
  assert.equal(started.room.phase, 'heats');
  assert.equal(started.room.heats.length, 4);
  for (const h of started.room.heats) {
    assert.equal(h.racers.length, 5);
  }

  // Host (index 0) is in heat-1, Nadia (index 1) is in heat-2 -> isolated worlds!
  const heat1 = started.room.heats[0];
  const heat2 = started.room.heats[1];
  assert.ok(heat1.racers.some((r) => r.id === created.participantId));
  assert.ok(heat2.racers.some((r) => r.id === joined.participantId));

  // Cross-heat bomb attack MUST be rejected!
  const crossHeatAttack = store.useRaceItem({
    code: created.room.code,
    participantId: created.participantId,
    item: 'bomb',
    requestedTargetId: joined.participantId,
    now: t0 + 1000,
  });
  assert.equal(crossHeatAttack.ok, false);

  // Same-heat bomb attack MUST succeed and stun target
  const rivalInHeat1 = heat1.racers.find((r) => r.id !== created.participantId)!;
  const sameHeatAttack = store.useRaceItem({
    code: created.room.code,
    participantId: created.participantId,
    item: 'bomb',
    requestedTargetId: rivalInHeat1.id,
    now: t0 + 1500,
  });
  assert.equal(sameHeatAttack.ok, true);
  if (sameHeatAttack.ok) {
    const updatedTarget = sameHeatAttack.room.heats[0].racers.find((r) => r.id === rivalInHeat1.id)!;
    assert.equal(updatedTarget.stunned, true);
  }

  // Host starts Grand Final (finalizing heats) -> promotes exactly 4 Heat winners!
  const finalRes = store.startFinal({
    code: created.room.code,
    hostToken: created.hostToken,
    now: t0 + 25000,
  });
  assert.equal(finalRes.ok, true);
  if (!finalRes.ok) return;

  assert.equal(finalRes.room.phase, 'final');
  assert.ok(finalRes.room.finalHeat);
  assert.equal(finalRes.room.finalHeat.racers.length, 4);
});
