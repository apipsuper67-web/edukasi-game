import test from 'node:test';
import assert from 'node:assert/strict';
import { QuizRoomStore } from './quizRoomStore';

test('QuizRoomStore generates unique codes, respects grade level, and hides correctIndex during active question', () => {
  const store = new QuizRoomStore();
  const c1 = store.createRoom({ hostName: 'Bu Sari', heroId: 'nadia', grade: 'SMA-SMK', questionCount: 10 });
  const c2 = store.createRoom({ hostName: 'Pak Budi', heroId: 'arka', grade: 'SD', questionCount: 5 });

  assert.notEqual(c1.room.code, c2.room.code);
  assert.equal(c1.room.grade, 'SMA-SMK');
  assert.equal(c2.room.grade, 'SD');
  assert.equal(c1.room.questionCount, 10);

  const joined = store.joinRoom({ code: c1.room.code, name: 'Raka 11A', heroId: 'bima' });
  assert.equal(joined.ok, true);
  if (!joined.ok) return;

  // Non-host cannot start quiz
  const badStart = store.startQuiz({ code: c1.room.code, hostToken: 'invalid' });
  assert.equal(badStart.ok, false);

  // Host starts quiz
  const t0 = 1_700_000_000_000;
  const started = store.startQuiz({ code: c1.room.code, hostToken: c1.hostToken, now: t0 });
  assert.equal(started.ok, true);
  if (!started.ok) return;

  assert.equal(started.room.status, 'question');
  assert.ok(started.room.currentQuestion);
  // Anti-cheat check: answer must be hidden while question is live
  assert.equal(started.room.currentQuestion.correctIndex, null);
  assert.equal(started.room.currentQuestion.explanation, null);

  // Both participants submit answers -> auto-reveals answer + explanation
  const a1 = store.submitAnswer({
    code: c1.room.code,
    participantId: c1.participantId,
    answerIndex: 0,
    now: t0 + 2000,
  });
  assert.equal(a1.ok, true);
  if (a1.ok) assert.equal(a1.autoRevealed, false);

  const a2 = store.submitAnswer({
    code: c1.room.code,
    participantId: joined.participantId,
    answerIndex: 1,
    now: t0 + 3000,
  });
  assert.equal(a2.ok, true);
  if (!a2.ok) return;

  assert.equal(a2.autoRevealed, true);
  assert.equal(a2.room.status, 'reveal');
  assert.notEqual(a2.room.currentQuestion?.correctIndex, null);
  assert.ok((a2.room.currentQuestion?.explanation ?? '').length > 5);

  // Host advances to next question
  const next = store.nextQuestion({ code: c1.room.code, hostToken: c1.hostToken, now: t0 + 8000 });
  assert.equal(next.ok, true);
  if (next.ok) {
    assert.equal(next.room.status, 'question');
    assert.equal(next.room.currentIndex, 1);
    assert.equal(next.room.currentQuestion?.correctIndex, null);
  }
});
