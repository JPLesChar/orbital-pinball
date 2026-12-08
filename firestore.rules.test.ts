import { RankTitle } from './src/game/types';

export interface RuleTestPayload {
  name: string;
  authUid: string | null;
  operation: 'create' | 'update' | 'delete' | 'list';
  scoreId: string;
  data: Record<string, unknown>;
  expectedAllowed: boolean;
}

const VALID_RANKS: RankTitle[] = [
  'Cadet',
  'Ensign',
  'Lieutenant',
  'Captain',
  'Commander',
  'Admiral',
  'Fleet Marshal',
];

const INITIALS_REGEX = /^[A-Z0-9]{1,3}$/;
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const SERVER_TIME_SENTINEL = 'REQUEST_TIME';

export function simulateHighScoreRule(test: RuleTestPayload): boolean {
  if (!test.authUid) return false;
  if (test.operation === 'update' || test.operation === 'delete') return false;
  if (test.operation === 'list') {
    return typeof test.data.score === 'number' && test.data.score >= 1;
  }

  if (!ID_REGEX.test(test.scoreId) || test.scoreId.length > 128) return false;

  const requiredKeys = ['initials', 'score', 'rank', 'missionsCompleted', 'authorId', 'date', 'createdAt'];
  const keys = Object.keys(test.data);
  if (!requiredKeys.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => requiredKeys.includes(k))) return false;

  const { initials, score, rank, missionsCompleted, authorId, date, createdAt } = test.data;
  if (typeof authorId !== 'string' || authorId.length === 0 || authorId.length > 128 || authorId !== test.authUid) {
    return false;
  }
  if (typeof initials !== 'string' || !INITIALS_REGEX.test(initials)) return false;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 50000000) return false;
  if (typeof rank !== 'string' || rank.length > 20 || !VALID_RANKS.includes(rank as RankTitle)) return false;
  if (typeof missionsCompleted !== 'number' || !Number.isInteger(missionsCompleted) || missionsCompleted < 0 || missionsCompleted > 200) {
    return false;
  }
  if (typeof date !== 'string' || date.length === 0 || date.length > 32) return false;
  if (createdAt !== SERVER_TIME_SENTINEL) return false;

  return true;
}

const baseValidPayload = {
  initials: 'ACE',
  score: 185000,
  rank: 'Captain',
  missionsCompleted: 2,
  authorId: 'anon-uid-1',
  date: 'Dec 8, 2026',
  createdAt: SERVER_TIME_SENTINEL,
};

export const DIRTY_DOZEN_TESTS: RuleTestPayload[] = [
  { name: '1. Unauthenticated create', authUid: null, operation: 'create', scoreId: 'score-1', data: baseValidPayload, expectedAllowed: false },
  { name: '2. Identity spoofing', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-2', data: { ...baseValidPayload, authorId: 'victim-uid' }, expectedAllowed: false },
  { name: '3. Ghost field injection', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-3', data: { ...baseValidPayload, isVerified: true }, expectedAllowed: false },
  { name: '4. Score overflow (> 50M)', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-4', data: { ...baseValidPayload, score: 999999999 }, expectedAllowed: false },
  { name: '5. Zero/negative score', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-5', data: { ...baseValidPayload, score: -100 }, expectedAllowed: false },
  { name: '6. Float score poisoning', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-6', data: { ...baseValidPayload, score: 1234.56 }, expectedAllowed: false },
  { name: '7. Invalid initials', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-7', data: { ...baseValidPayload, initials: 'ABCD' }, expectedAllowed: false },
  { name: '8. Invalid rank enum', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-8', data: { ...baseValidPayload, rank: 'Overlord' }, expectedAllowed: false },
  { name: '9. Client-forged timestamp', authUid: 'anon-uid-1', operation: 'create', scoreId: 'score-9', data: { ...baseValidPayload, createdAt: '2020-01-01T00:00:00Z' }, expectedAllowed: false },
  { name: '10. Path ID poisoning', authUid: 'anon-uid-1', operation: 'create', scoreId: 'x'.repeat(200), data: baseValidPayload, expectedAllowed: false },
  { name: '11. Update tampering', authUid: 'anon-uid-1', operation: 'update', scoreId: 'score-1', data: baseValidPayload, expectedAllowed: false },
  { name: '12. Delete tampering', authUid: 'anon-uid-1', operation: 'delete', scoreId: 'score-1', data: baseValidPayload, expectedAllowed: false },
];

export function runDirtyDozenChecks(): boolean {
  return DIRTY_DOZEN_TESTS.every((t) => simulateHighScoreRule(t) === t.expectedAllowed);
}
