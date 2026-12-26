import test from 'node:test';
import assert from 'node:assert/strict';
import { pickFreshQuestion, prepareShuffledQuestion } from './quizShuffle';
import type { QuizQuestion } from './types';

const SAMPLE_POOL: QuizQuestion[] = [
  {
    id: 'q1',
    world: 'math',
    grade: 'SMP',
    topic: 'Aljabar',
    prompt: 'Soal 1',
    options: ['Salah A', 'Salah B', 'Benar 1', 'Salah D'],
    correctIndex: 2,
    hint: 'H1',
    explanation: 'E1',
  },
  {
    id: 'q2',
    world: 'math',
    grade: 'SMP',
    topic: 'Geometri',
    prompt: 'Soal 2',
    options: ['Benar 2', 'Salah B', 'Salah C', 'Salah D'],
    correctIndex: 0,
    hint: 'H2',
    explanation: 'E2',
  },
  {
    id: 'q3',
    world: 'math',
    grade: 'SMP',
    topic: 'Logika',
    prompt: 'Soal 3',
    options: ['Salah A', 'Benar 3', 'Salah C', 'Salah D'],
    correctIndex: 1,
    hint: 'H3',
    explanation: 'E3',
  },
];

test('prepareShuffledQuestion preserves exact correct answer text at new correctIndex', () => {
  const original = SAMPLE_POOL[0];
  const expectedAnswer = original.options[original.correctIndex];

  // Run deterministic seeds
  let sawDifferentIndex = false;
  for (let seed = 0; seed < 12; seed++) {
    let s = seed + 1;
    const rng = () => {
      s = (s * 48271) % 2147483647;
      return (s - 1) / 2147483646;
    };
    const shuffled = prepareShuffledQuestion(original, rng);
    assert.equal(shuffled.options.length, 4);
    assert.equal(shuffled.options[shuffled.correctIndex], expectedAnswer);
    if (shuffled.correctIndex !== original.correctIndex) {
      sawDifferentIndex = true;
    }
  }
  assert.equal(sawDifferentIndex, true, 'Expected shuffled options to move correctIndex');
});

test('pickFreshQuestion strictly rotates to a different question after a wrong answer', () => {
  const avoid = new Set<string>(['q2']);
  const next = pickFreshQuestion({
    pool: SAMPLE_POOL,
    excludeId: 'q1',
    avoidIds: avoid,
    rng: () => 0.1,
  });

  assert.equal(next.sourceId, 'q3');
  assert.notEqual(next.sourceId, 'q1');
  assert.equal(next.options[next.correctIndex], 'Benar 3');
});

test('pickFreshQuestion falls back to any non-excluded question when avoidIds covers pool', () => {
  const avoid = new Set<string>(['q1', 'q2', 'q3']);
  const next = pickFreshQuestion({
    pool: SAMPLE_POOL,
    excludeId: 'q2',
    avoidIds: avoid,
    rng: () => 0.4,
  });

  assert.notEqual(next.sourceId, 'q2');
});
