import type { QuizQuestion } from './types';

export interface ShuffledQuizQuestion extends QuizQuestion {
  /** Tracks the original question id before shuffling */
  sourceId: string;
}

/**
 * Returns a copy of the question with its 4 options shuffled using Fisher-Yates
 * and `correctIndex` remapped to the new position of the correct answer.
 */
export function prepareShuffledQuestion(
  question: QuizQuestion,
  rng: () => number = Math.random
): ShuffledQuizQuestion {
  const tagged = question.options.map((text, idx) => ({
    text,
    isCorrect: idx === question.correctIndex,
  }));

  // Fisher-Yates shuffle
  for (let i = tagged.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = tagged[i];
    tagged[i] = tagged[j];
    tagged[j] = tmp;
  }

  // Ensure the correct answer doesn't trivially stay at index 0 every time if possible
  const newCorrectIndex = tagged.findIndex((item) => item.isCorrect);

  return {
    ...question,
    sourceId: question.id,
    options: [tagged[0].text, tagged[1].text, tagged[2].text, tagged[3].text],
    correctIndex: newCorrectIndex,
  };
}

/**
 * Picks a fresh question for a station, avoiding the just-missed question (`excludeId`)
 * and preferring questions not yet used on other stations (`avoidIds`).
 * Always returns the question with freshly shuffled answer option positions.
 */
export function pickFreshQuestion(params: {
  pool: QuizQuestion[];
  excludeId?: string | null;
  avoidIds?: Set<string>;
  rng?: () => number;
}): ShuffledQuizQuestion {
  const { pool, excludeId = null, avoidIds = new Set<string>(), rng = Math.random } = params;
  if (pool.length === 0) {
    throw new Error('Question pool cannot be empty');
  }

  // Tier 1: Not excludeId AND not in avoidIds
  let candidates = pool.filter((q) => q.id !== excludeId && !avoidIds.has(q.id));

  // Tier 2: At minimum, strictly different from excludeId (so wrong answer ALWAYS swaps question!)
  if (candidates.length === 0 && pool.length > 1) {
    candidates = pool.filter((q) => q.id !== excludeId);
  }

  // Fallback if pool has only 1 item
  if (candidates.length === 0) {
    candidates = pool;
  }

  const chosen = candidates[Math.floor(rng() * candidates.length)];
  const shuffled = prepareShuffledQuestion(chosen, rng);

  // If the same question somehow had to be reused (pool size 1), ensure correct index moves
  if (pool.length === 1 && excludeId === chosen.id && shuffled.correctIndex === chosen.correctIndex) {
    const opts = [...shuffled.options] as [string, string, string, string];
    const swapIdx = (shuffled.correctIndex + 1) % 4;
    const tmp = opts[shuffled.correctIndex];
    opts[shuffled.correctIndex] = opts[swapIdx];
    opts[swapIdx] = tmp;
    return {
      ...shuffled,
      options: opts,
      correctIndex: swapIdx,
    };
  }

  return shuffled;
}
