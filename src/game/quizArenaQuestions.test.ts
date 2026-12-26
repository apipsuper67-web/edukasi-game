import test from 'node:test';
import assert from 'node:assert/strict';
import { getTriviaPoolByGrade, TRIVIA_BANK } from './quizArenaQuestions';

test('TRIVIA_BANK provides >= 24 diverse educational questions per grade with unique IDs and prompts', () => {
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();

  for (const grade of ['SD', 'SMP', 'SMA-SMK'] as const) {
    const pool = getTriviaPoolByGrade(grade);
    assert.ok(pool.length >= 24, `Expected >=24 questions for ${grade}, got ${pool.length}`);

    const categories = new Set(pool.map((q) => q.category));
    assert.ok(
      categories.size >= 6,
      `Expected >=6 distinct subjects for ${grade}, got ${categories.size}`
    );

    for (const q of pool) {
      assert.equal(seenIds.has(q.id), false, `Duplicate question id: ${q.id}`);
      assert.equal(seenPrompts.has(q.prompt), false, `Duplicate prompt: ${q.prompt}`);
      seenIds.add(q.id);
      seenPrompts.add(q.prompt);
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
      assert.ok(q.explanation.trim().length > 10);
    }
  }
  assert.ok(TRIVIA_BANK.length >= 72);
});
