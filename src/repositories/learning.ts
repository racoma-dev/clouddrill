import { awardXp, earnedBadges } from '../domain/achievements';
import { scheduleReview } from '../domain/repetition';
import type { ReviewRating } from '../domain/repetition';
import { calculateStreak, getDateKey } from '../domain/scheduling';
import { createAnswerSnapshot } from '../domain/scoring';
import { rowSchemas } from '../schemas/database';
import type { Flashcard, Question } from '../types/content';
import type { LearningContext, LearningMode } from '../types/context';
import type { DatabaseRows } from '../types/learning';
import { learningTransaction, recordKey } from './database';
import type { CloudDrillDatabase } from './database';

type Db = CloudDrillDatabase<LearningMode>;
type DailyStat = DatabaseRows['dailyStats'];
type DailyDelta = Partial<Omit<DailyStat, 'id' | 'examId' | 'dateKey'>>;

export const answerTables = [
  'answerHistories',
  'questionProgress',
  'reviewSchedules',
  'dailyStats',
  'xpTransactions',
] as const;

export function emptyDailyStat(examId: string, dateKey: string): DailyStat {
  return {
    id: recordKey(examId, dateKey),
    examId,
    dateKey,
    durationMs: 0,
    answeredCount: 0,
    correctCount: 0,
    reviewCount: 0,
    flashcardCount: 0,
    lessonCount: 0,
    mockCount: 0,
  };
}

export async function addDailyStat(db: Db, examId: string, dateKey: string, deltas: DailyDelta) {
  const table = db.rows('dailyStats');
  const current =
    (await table.where('[examId+dateKey]').equals([examId, dateKey]).first()) ??
    emptyDailyStat(examId, dateKey);
  for (const key of Object.keys(deltas) as (keyof DailyDelta)[]) current[key] += deltas[key] ?? 0;
  await table.put(rowSchemas.dailyStats.parse(current));
}

export async function addXp(db: Db, event: Parameters<typeof awardXp>[0]) {
  const rows = db.rows('xpTransactions');
  const prior = await rows
    .where('[examId+subjectId]')
    .equals([event.examId, event.subjectId])
    .toArray();
  const transaction = awardXp(event, prior);
  if (!transaction || (await rows.get(transaction.id))) return;
  await rows.add(transaction);
  return transaction;
}

export class ContentUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentUnavailableError';
  }
}

export function isContentUnavailableError(error: unknown): error is ContentUnavailableError {
  return (
    error instanceof ContentUnavailableError ||
    (error instanceof Error &&
      (error.message === 'Content is unavailable for this qualification' ||
        error.message === 'Content was updated. Open the current version to continue'))
  );
}

export async function assertActiveMaterial(
  db: Db,
  examId: string,
  kind: 'questions' | 'flashcards',
  material: Question | Flashcard,
) {
  if (material.examId !== examId || material.reviewStatus !== 'verified') {
    throw new ContentUnavailableError('Content is unavailable for this qualification');
  }
  const current = await db
    .rows('contentVersions')
    .where('[examId+kind+contentId]')
    .equals([examId, kind, material.id])
    .first();
  if (current && (current.reviewStatus !== 'verified' || current.version !== material.version)) {
    throw new ContentUnavailableError('Content was updated. Open the current version to continue');
  }
}

export async function recordAnswer(
  db: Db,
  row: DatabaseRows['answerHistories'],
  options: {
    timeZone: string;
    rating?: ReviewRating;
    reviewCompleted?: boolean;
    updateReview?: boolean;
  },
) {
  await db.rows('answerHistories').add(rowSchemas.answerHistories.parse(row));
  const {
    examId,
    questionId,
    answeredAt,
    dateKey,
    snapshot: { correct },
  } = row;
  const progressTable = db.rows('questionProgress');
  const previous = await progressTable
    .where('[examId+questionId]')
    .equals([examId, questionId])
    .first();
  const progress: DatabaseRows['questionProgress'] = {
    id: previous?.id ?? recordKey(examId, questionId),
    examId,
    questionId,
    attempts: (previous?.attempts ?? 0) + 1,
    correctCount: (previous?.correctCount ?? 0) + Number(correct),
    firstCorrect: previous?.firstCorrect ?? correct,
    lastCorrect: correct,
    lastAnsweredAt: answeredAt,
    lastIncorrectAt: correct ? (previous?.lastIncorrectAt ?? null) : answeredAt,
    correctStreak: correct ? (previous?.correctStreak ?? 0) + 1 : 0,
    mastered: false,
  };
  if (previous && answeredAt <= previous.lastAnsweredAt) {
    // A stale clock or a mock finalized after its deadline can insert an older attempt.
    const history = await db
      .rows('answerHistories')
      .where('[examId+questionId]')
      .equals([examId, questionId])
      .sortBy('answeredAt');
    const latest = history.at(-1)!;
    const lastIncorrectIndex = history.findLastIndex((attempt) => !attempt.snapshot.correct);
    progress.firstCorrect = history[0]!.snapshot.correct;
    progress.lastCorrect = latest.snapshot.correct;
    progress.lastAnsweredAt = latest.answeredAt;
    progress.lastIncorrectAt = history[lastIncorrectIndex]?.answeredAt ?? null;
    progress.correctStreak = history.length - 1 - lastIncorrectIndex;
  }
  progress.mastered =
    progress.lastCorrect &&
    (progress.correctStreak >= 2 ||
      (!!previous?.mastered && progress.lastIncorrectAt === previous.lastIncorrectAt));
  await progressTable.put(rowSchemas.questionProgress.parse(progress));
  const { lastIncorrectAt } = progress;
  const schedules = db.rows('reviewSchedules');
  if (options.updateReview !== false && (!correct || options.rating || options.reviewCompleted)) {
    const scheduled = await schedules
      .where('[examId+questionId]')
      .equals([examId, questionId])
      .first();
    if (!scheduled || scheduled.lastReviewedAt <= answeredAt) {
      await schedules.put({
        id: scheduled?.id ?? recordKey(examId, questionId),
        examId,
        questionId,
        lastIncorrectAt,
        ...scheduleReview(
          scheduled,
          options.rating ?? (correct ? 'good' : 'again'),
          answeredAt,
          options.timeZone,
        ),
      });
    }
  }
  await addDailyStat(db, examId, dateKey, {
    answeredCount: 1,
    correctCount: Number(correct),
    reviewCount: Number(!!options.reviewCompleted),
  });
  const xpEvent = { eventId: row.id, subjectId: questionId, examId, at: answeredAt, dateKey };
  await addXp(db, { ...xpEvent, kind: correct ? 'correct' : 'incorrect' });
  if (options.reviewCompleted) await addXp(db, { ...xpEvent, kind: 'review' });
}

export async function refreshBadges(db: Db, examId: string, at: number, dateKey: string) {
  const daily = await db.rows('dailyStats').where('examId').equals(examId).toArray();
  const days = daily.filter(
    (day) =>
      day.durationMs > 0 ||
      day.answeredCount > 0 ||
      day.reviewCount > 0 ||
      day.flashcardCount > 0 ||
      day.lessonCount > 0 ||
      day.mockCount > 0,
  );
  const ledger = await db.rows('xpTransactions').where('examId').equals(examId).toArray();
  const badges = earnedBadges({
    answers: daily.reduce((sum, row) => sum + row.answeredCount, 0),
    correct: daily.reduce((sum, row) => sum + row.correctCount, 0),
    streak: calculateStreak(
      days.map((row) => row.dateKey),
      dateKey,
    ).longest,
    reviews: daily.reduce((sum, row) => sum + row.reviewCount, 0),
    mocks: daily.reduce((sum, row) => sum + row.mockCount, 0),
    stages: ledger.filter((row) => row.kind === 'stage').length,
    missions: ledger.filter((row) => row.kind === 'mission').length,
  });
  const table = db.rows('achievements');
  const existing = new Set(
    (await table.where('examId').equals(examId).toArray()).map((row) => row.badgeId),
  );
  await table.bulkAdd(
    badges
      .filter((badgeId) => !existing.has(badgeId))
      .map((badgeId) => ({ id: recordKey(examId, badgeId), examId, badgeId, earnedAt: at })),
  );
}

export function finalizeAnswer(
  context: LearningContext,
  input: {
    eventId: string;
    sessionId: string;
    question: Question;
    selectedAnswers: readonly string[];
    optionOrder?: readonly string[];
    answeredAt: number;
    durationMs: number;
    timeZone: string;
    rating?: ReviewRating;
    reviewCompleted?: boolean;
  },
) {
  return learningTransaction(
    context,
    'rw',
    [...answerTables, 'contentVersions', 'achievements'],
    async (db) => {
      const examId = context.examId;
      const id = recordKey(examId, 'answer', input.eventId);
      const existing = await db.rows('answerHistories').get(id);
      if (existing) {
        if (existing.questionId !== input.question.id || existing.sessionId !== input.sessionId) {
          throw new Error('Answer event ID already belongs to another question or session');
        }
        return existing;
      }
      await assertActiveMaterial(db, examId, 'questions', input.question);
      if (input.selectedAnswers.length !== input.question.requiredAnswers) {
        throw new Error('Select the required number of answers before submitting');
      }
      const dateKey = getDateKey(input.answeredAt, input.timeZone);
      const row = {
        id,
        examId,
        sessionId: input.sessionId,
        questionId: input.question.id,
        answeredAt: input.answeredAt,
        durationMs: input.durationMs,
        dateKey,
        snapshot: createAnswerSnapshot(input.question, input.selectedAnswers, input.optionOrder),
      };
      // Study durations use the visibility-aware session logger. Answer timing remains available in history.
      await recordAnswer(db, row, input);
      await refreshBadges(db, examId, input.answeredAt, dateKey);
      return row;
    },
  );
}

export function rateFlashcard(
  context: LearningContext,
  input: {
    eventId: string;
    card: Flashcard;
    rating: ReviewRating;
    ratedAt: number;
    timeZone: string;
  },
) {
  return learningTransaction(
    context,
    'rw',
    ['flashcardProgress', 'contentVersions', 'dailyStats', 'xpTransactions', 'achievements'],
    async (db) => {
      const examId = context.examId;
      const cardId = input.card.id;
      const cards = db.rows('flashcardProgress');
      const previous = await cards.where('[examId+cardId]').equals([examId, cardId]).first();
      if (previous?.ratings.some((rating) => rating.id === input.eventId)) return previous;
      await assertActiveMaterial(db, examId, 'flashcards', input.card);
      if (previous && previous.lastReviewedAt > input.ratedAt)
        throw new Error('Stale flashcard rating');
      const row = rowSchemas.flashcardProgress.parse({
        id: previous?.id ?? recordKey(examId, cardId),
        examId,
        cardId,
        ...scheduleReview(previous, input.rating, input.ratedAt, input.timeZone),
        ratings: [
          ...(previous?.ratings ?? []),
          { id: input.eventId, rating: input.rating, ratedAt: input.ratedAt },
        ],
      });
      await cards.put(row);
      const dateKey = row.lastReviewDate;
      // 問題の復習枠（1日30問）は問題の復習実績だけで数える。単語カードは flashcardCount に記録する。
      await addDailyStat(db, examId, dateKey, { flashcardCount: 1 });
      if (previous)
        await addXp(db, {
          kind: 'review',
          eventId: recordKey('card', cardId, input.eventId),
          subjectId: cardId,
          examId,
          at: input.ratedAt,
          dateKey,
        });
      await refreshBadges(db, examId, input.ratedAt, dateKey);
      return row;
    },
  );
}
