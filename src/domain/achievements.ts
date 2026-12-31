import { shuffle } from './random';
import type { XpTransaction } from '../types/learning';

export const xpKinds = [
  'first-correct',
  'correct',
  'incorrect',
  'review',
  'mission',
  'stage',
  'mock',
] as const;
export type XpKind = (typeof xpKinds)[number];
export const xpAmounts = {
  'first-correct': 20,
  correct: 10,
  incorrect: 2,
  review: 5,
  mission: 30,
  stage: 50,
  mock: 100,
} satisfies Record<XpKind, number>;

type XpEvent = {
  kind: Exclude<XpKind, 'first-correct'>;
  eventId: string;
  subjectId: string;
  examId: string;
  at: number;
  dateKey: string;
};

export function awardXp(
  event: XpEvent,
  ledger: readonly XpTransaction[],
): XpTransaction | undefined {
  const subject = ledger.filter(
    (row) => row.examId === event.examId && row.subjectId === event.subjectId,
  );
  const first = event.kind === 'correct' && !subject.some((row) => row.kind === 'first-correct');
  const kind = first ? 'first-correct' : event.kind;
  const id = JSON.stringify([event.examId, event.kind, event.eventId]);
  if (ledger.some((row) => row.id === id)) return;
  if (kind === 'correct') {
    const correct = subject.filter((row) => row.kind === 'correct' || row.kind === 'first-correct');
    if (
      correct.some((row) => event.at - row.at < 1_800_000) ||
      correct.filter((row) => row.kind === 'correct' && row.dateKey === event.dateKey).length >= 3
    )
      return;
  }
  if (
    (kind === 'mock' || kind === 'stage' || kind === 'mission') &&
    subject.some((row) => row.kind === kind)
  )
    return;
  return {
    id,
    kind,
    eventId: event.eventId,
    subjectId: event.subjectId,
    examId: event.examId,
    at: event.at,
    dateKey: event.dateKey,
    amount: xpAmounts[kind],
  };
}

export function getLevel(ledger: readonly Pick<XpTransaction, 'amount'>[]) {
  const xp = ledger.reduce((sum, row) => sum + row.amount, 0);
  const level = Math.min(50, 1 + Math.floor(xp / 200));
  const titles = [
    'Cloud Beginner',
    'Cloud Explorer',
    'Cloud Builder',
    'Cloud Navigator',
    'Cloud Strategist',
  ];
  return {
    xp,
    level,
    title: level === 50 ? 'Cloud Master' : titles[Math.floor((level - 1) / 10)]!,
    xpToNext: level === 50 ? 0 : level * 200 - xp,
  };
}

const badgeDefinitions = [
  ['first-answer', 'answers', 1],
  ['answers-25', 'answers', 25],
  ['answers-100', 'answers', 100],
  ['first-correct', 'correct', 1],
  ['correct-50', 'correct', 50],
  ['correct-200', 'correct', 200],
  ['streak-3', 'streak', 3],
  ['streak-7', 'streak', 7],
  ['streak-30', 'streak', 30],
  ['first-review', 'reviews', 1],
  ['reviews-30', 'reviews', 30],
  ['first-mock', 'mocks', 1],
  ['mocks-5', 'mocks', 5],
  ['first-stage', 'stages', 1],
  ['stages-5', 'stages', 5],
  ['missions-7', 'missions', 7],
] as const;

type BadgeMetrics = Record<(typeof badgeDefinitions)[number][1], number>;
export function earnedBadges(metrics: BadgeMetrics) {
  return badgeDefinitions
    .filter(([, metric, threshold]) => metrics[metric] >= threshold)
    .map(([id]) => id);
}

const missionTemplates = [
  { kind: 'answer', target: 5 },
  { kind: 'correct', target: 3 },
  { kind: 'review', target: 3 },
  { kind: 'study-minutes', target: 10 },
  { kind: 'lesson', target: 1 },
  { kind: 'flashcard', target: 5 },
] as const;

export function generateDailyMissions(dateKey: string, examId: string) {
  const seed = Array.from(`${dateKey}:${examId}`).reduce(
    (value, character) => Math.imul(value, 31) + character.charCodeAt(0),
    0,
  );
  return shuffle(missionTemplates, seed)
    .slice(0, 3)
    .map((mission) => ({
      ...mission,
      dateKey,
      id: `${examId}:${dateKey}:${mission.kind}`,
    }));
}
