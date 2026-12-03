import { HighScoreEntry, RankTitle } from './types';

const STORAGE_KEY = 'orbital_vanguard_highscores_v1';
const LAST_INITIALS_KEY = 'orbital_vanguard_last_initials';
const MAX_SCORES = 10;

const HOUSE_BENCHMARKS: HighScoreEntry[] = [
  {
    id: 'house-1',
    initials: 'OVC',
    score: 250000,
    rank: 'Commander',
    missionsCompleted: 3,
    date: 'Arcade Benchmark',
    isHouseDefault: true,
  },
  {
    id: 'house-2',
    initials: 'NAV',
    score: 140000,
    rank: 'Captain',
    missionsCompleted: 2,
    date: 'Arcade Benchmark',
    isHouseDefault: true,
  },
  {
    id: 'house-3',
    initials: 'PLT',
    score: 75000,
    rank: 'Lieutenant',
    missionsCompleted: 1,
    date: 'Arcade Benchmark',
    isHouseDefault: true,
  },
];

export function getRankForScore(score: number, missionsCompleted: number): RankTitle {
  if (score >= 750000 || missionsCompleted >= 6) return 'Fleet Marshal';
  if (score >= 450000 || missionsCompleted >= 4) return 'Admiral';
  if (score >= 250000 || missionsCompleted >= 3) return 'Commander';
  if (score >= 120000 || missionsCompleted >= 2) return 'Captain';
  if (score >= 55000 || missionsCompleted >= 1) return 'Lieutenant';
  if (score >= 20000) return 'Ensign';
  return 'Cadet';
}

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [...HOUSE_BENCHMARKS];
    }
    const parsed = JSON.parse(raw) as HighScoreEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...HOUSE_BENCHMARKS];
    }
    return parsed.sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
  } catch {
    return [...HOUSE_BENCHMARKS];
  }
}

export function qualifiesForLeaderboard(score: number, current: HighScoreEntry[]): boolean {
  if (score <= 0) return false;
  if (current.length < MAX_SCORES) return true;
  const lowest = current[current.length - 1];
  return score > lowest.score;
}

export function saveHighScore(entry: Omit<HighScoreEntry, 'id' | 'date'>): {
  scores: HighScoreEntry[];
  savedEntry: HighScoreEntry;
} {
  const existing = loadHighScores();
  const formattedDate = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const savedEntry: HighScoreEntry = {
    ...entry,
    initials: entry.initials.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ACE',
    id: `score-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: formattedDate,
    isHouseDefault: false,
  };

  const updated = [...existing, savedEntry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SCORES);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(LAST_INITIALS_KEY, savedEntry.initials);
  } catch {
    // Ignore storage errors in private/restricted mode
  }

  return { scores: updated, savedEntry };
}

export function clearHighScores(): HighScoreEntry[] {
  const reset = [...HOUSE_BENCHMARKS];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reset));
  } catch {
    // Ignore storage errors
  }
  return reset;
}

export function getLastInitials(): string {
  try {
    return localStorage.getItem(LAST_INITIALS_KEY) || 'ACE';
  } catch {
    return 'ACE';
  }
}
