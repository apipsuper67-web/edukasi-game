import { sortLeaderboard } from './rules';
import type { LeaderboardEntry } from './types';

const LEADERBOARD_KEY = 'eduverse_leaderboard_v1';
const HIGHEST_LEVEL_KEY = 'eduverse_highest_level_v1';

const SEED_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    teamName: 'Tim Nusantara 8A',
    grade: 'SMP',
    score: 2140,
    clearSeconds: 265,
    playerCount: 4,
    stars: 3,
    dateLabel: 'Rekor Kelas',
  },
  {
    id: 'seed-2',
    teamName: 'Regu Sains Ceria',
    grade: 'SD',
    score: 1860,
    clearSeconds: 310,
    playerCount: 3,
    stars: 3,
    dateLabel: 'Rekor Kelas',
  },
  {
    id: 'seed-3',
    teamName: 'Klub Logika X-IPA',
    grade: 'SMA-SMK',
    score: 1690,
    clearSeconds: 292,
    playerCount: 2,
    stars: 2,
    dateLabel: 'Rekor Kelas',
  },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return sortLeaderboard(SEED_LEADERBOARD);
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return sortLeaderboard(SEED_LEADERBOARD);
    }
    return sortLeaderboard(parsed).slice(0, 8);
  } catch {
    return sortLeaderboard(SEED_LEADERBOARD);
  }
}

export function saveLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const existing = loadLeaderboard();
  const merged = sortLeaderboard([...existing, entry]).slice(0, 8);
  try {
    window.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors in private mode
  }
  return merged;
}

export function loadHighestUnlockedLevel(): number {
  try {
    const raw = window.localStorage.getItem(HIGHEST_LEVEL_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 3 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighestUnlockedLevel(levelIndex: number): number {
  const current = loadHighestUnlockedLevel();
  const next = Math.min(3, Math.max(current, levelIndex));
  try {
    window.localStorage.setItem(HIGHEST_LEVEL_KEY, String(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
