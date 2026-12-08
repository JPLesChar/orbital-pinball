import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { HighScoreEntry, RankTitle } from './types';

const STORAGE_KEY = 'orbital_vanguard_highscores_v1';
const LAST_INITIALS_KEY = 'orbital_vanguard_last_initials';
const MAX_SCORES = 10;

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const INITIALS_MAX_LENGTH = 3;
export const INITIALS_PATTERN = /^[A-Z0-9]{1,3}$/;
export const MAX_VALID_SCORE = 50000000;
export const MAX_VALID_MISSIONS = 200;
export const VALID_RANKS: RankTitle[] = [
  'Cadet',
  'Ensign',
  'Lieutenant',
  'Captain',
  'Commander',
  'Admiral',
  'Fleet Marshal',
];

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

export function sanitizeInitials(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INITIALS_MAX_LENGTH);
  return INITIALS_PATTERN.test(cleaned) ? cleaned : 'ACE';
}

export function getRankForScore(score: number, missionsCompleted: number): RankTitle {
  if (score >= 750000 || missionsCompleted >= 6) return 'Fleet Marshal';
  if (score >= 450000 || missionsCompleted >= 4) return 'Admiral';
  if (score >= 250000 || missionsCompleted >= 3) return 'Commander';
  if (score >= 120000 || missionsCompleted >= 2) return 'Captain';
  if (score >= 55000 || missionsCompleted >= 1) return 'Lieutenant';
  if (score >= 20000) return 'Ensign';
  return 'Cadet';
}

export function mergeWithBenchmarks(entries: HighScoreEntry[]): HighScoreEntry[] {
  return [...entries, ...HOUSE_BENCHMARKS]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SCORES);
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
    initials: sanitizeInitials(entry.initials),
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

export function subscribeGlobalHighScores(
  uid: string,
  onUpdate: (scores: HighScoreEntry[]) => void,
  onPermissionOrSyncError?: (error: unknown) => void
): () => void {
  if (!uid) return () => {};
  const path = 'highscores';
  const q = query(
    collection(db, path),
    where('score', '>=', 1),
    orderBy('score', 'desc'),
    limit(MAX_SCORES)
  );

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const remoteEntries: HighScoreEntry[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          initials: sanitizeInitials(String(d.initials ?? 'ACE')),
          score: Number(d.score ?? 0),
          rank: VALID_RANKS.includes(d.rank as RankTitle) ? (d.rank as RankTitle) : 'Cadet',
          missionsCompleted: Number(d.missionsCompleted ?? 0),
          date: String(d.date ?? ''),
          isHouseDefault: false,
        };
      });
      onUpdate(mergeWithBenchmarks(remoteEntries));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onPermissionOrSyncError) {
          onPermissionOrSyncError(wrapped);
        }
      }
    }
  );

  return unsubscribe;
}

export async function fetchGlobalHighScores(uid: string): Promise<HighScoreEntry[]> {
  if (!uid) return loadHighScores();
  const path = 'highscores';
  const q = query(
    collection(db, path),
    where('score', '>=', 1),
    orderBy('score', 'desc'),
    limit(MAX_SCORES)
  );
  try {
    const snapshot = await getDocs(q);
    const remoteEntries: HighScoreEntry[] = snapshot.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        initials: sanitizeInitials(String(d.initials ?? 'ACE')),
        score: Number(d.score ?? 0),
        rank: VALID_RANKS.includes(d.rank as RankTitle) ? (d.rank as RankTitle) : 'Cadet',
        missionsCompleted: Number(d.missionsCompleted ?? 0),
        date: String(d.date ?? ''),
        isHouseDefault: false,
      };
    });
    return mergeWithBenchmarks(remoteEntries);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitGlobalHighScore(
  uid: string,
  entry: Omit<HighScoreEntry, 'id' | 'date'>
): Promise<string> {
  const scoreId = `score_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `highscores/${scoreId}`;

  const safeInitials = sanitizeInitials(entry.initials);
  const safeScore = Math.min(MAX_VALID_SCORE, Math.max(1, Math.round(entry.score)));
  const safeMissions = Math.min(MAX_VALID_MISSIONS, Math.max(0, Math.round(entry.missionsCompleted)));
  const safeRank: RankTitle = VALID_RANKS.includes(entry.rank)
    ? entry.rank
    : getRankForScore(safeScore, safeMissions);
  const safeDate = new Date()
    .toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    .slice(0, 32);

  try {
    await setDoc(doc(db, 'highscores', scoreId), {
      initials: safeInitials,
      score: safeScore,
      rank: safeRank,
      missionsCompleted: safeMissions,
      authorId: uid,
      date: safeDate,
      createdAt: serverTimestamp(),
    });
    return scoreId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
