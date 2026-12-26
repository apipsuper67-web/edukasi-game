import test from 'node:test';
import assert from 'node:assert/strict';
import { ClassroomRoomStore } from './roomStore';

test('createRoom generates unique 6-char codes on every new room', () => {
  const store = new ClassroomRoomStore();
  const codes = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const created = store.createRoom({
      hostName: `Guru ${i}`,
      heroId: 'arka',
      grade: 'SMP',
      targetLevels: 2,
    });
    assert.equal(created.room.code.length, 6);
    assert.match(created.room.code, /^[A-Z2-9]{6}$/);
    assert.equal(codes.has(created.room.code), false);
    codes.add(created.room.code);
  }
});

test('joinRoom, host-only startRace, and fastest-finish standings work accurately', () => {
  const store = new ClassroomRoomStore();
  const created = store.createRoom({
    hostName: 'Arka Host',
    heroId: 'arka',
    grade: 'SMP',
    targetLevels: 1,
  });

  const joined = store.joinRoom({
    code: created.room.code.toLowerCase(),
    name: 'Nadia Cepat',
    heroId: 'nadia',
  });
  assert.equal(joined.ok, true);
  if (!joined.ok) return;
  assert.equal(joined.room.participants.length, 2);

  // Non-host token must be rejected
  const denied = store.startRace({ code: created.room.code, hostToken: 'invalid-token' });
  assert.equal(denied.ok, false);

  // Host token starts race
  const started = store.startRace({ code: created.room.code, hostToken: created.hostToken });
  assert.equal(started.ok, true);
  if (!started.ok) return;
  assert.equal(started.room.status, 'racing');

  // Nadia finishes first, Arka still on level 0 with higher score -> Nadia must rank #1!
  store.updateProgress({
    code: created.room.code,
    participantId: created.participantId,
    levelIndex: 0,
    keysCollected: 2,
    score: 500,
    hearts: 5,
    finished: false,
  });
  const afterFinish = store.updateProgress({
    code: created.room.code,
    participantId: joined.participantId,
    levelIndex: 0,
    keysCollected: 3,
    score: 420,
    hearts: 5,
    finished: true,
  });

  assert.ok(afterFinish);
  assert.equal(afterFinish!.participants[0].name, 'Nadia Cepat');
  assert.equal(afterFinish!.participants[0].finished, true);
  assert.equal(afterFinish!.participants[1].name, 'Arka Host');
});
