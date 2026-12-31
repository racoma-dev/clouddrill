import '../app/zod-config';
import { z } from 'zod';
import {
  difficultySchema,
  questionOptionSchema,
  questionSchema,
  reviewStatusSchema,
} from './content';
import {
  count,
  dateKey,
  fraction,
  id,
  positive,
  sameKeys,
  text,
  timestamp,
  unique,
  uniqueIds,
  version,
} from './primitives';
import { ratings } from '../domain/repetition';
import { xpAmounts, xpKinds } from '../domain/achievements';
import { isExactAnswer, evaluationLabel } from '../domain/scoring';
import { auxiliarySnapshotSchema } from './auxiliary';

export const DB_VERSION = 1;
export const learningModeSchema = z.enum(['personal', 'demo']);
const key = z.string().min(1);
const scoped = { id: key, examId: id };
const mockKind = z.enum(['official', 'domain', 'weak']);
const studyKind = z.enum(['diagnosis', 'practice', 'review', 'mock', 'flashcard', 'lesson']);
const repetition = {
  dueAt: timestamp,
  intervalDays: count.max(180),
  goodStreak: count,
  againCount: count.max(2),
  lastReviewDate: dateKey,
  lastReviewedAt: timestamp,
};

export const answerSnapshotSchema = z
  .strictObject({
    questionId: id,
    questionVersion: version,
    domain: id,
    difficulty: difficultySchema,
    type: z.enum(['single', 'multiple']),
    requiredAnswers: positive,
    question: text,
    scenario: z.string().nullable(),
    options: z.array(questionOptionSchema.strict()).min(2),
    correctAnswers: unique(id).min(1),
    selectedAnswers: unique(id),
    explanation: text,
    optionExplanations: z.record(id, text),
    relatedServices: unique(id),
    tags: unique(text),
    correct: z.boolean(),
  })
  .refine((snapshot) => {
    const ids = snapshot.options.map(({ id }) => id);
    return (
      uniqueIds(snapshot.options) &&
      sameKeys(Object.keys(snapshot.optionExplanations), ids) &&
      [...snapshot.correctAnswers, ...snapshot.selectedAnswers].every((id) => ids.includes(id)) &&
      snapshot.requiredAnswers === snapshot.correctAnswers.length &&
      (snapshot.type === 'single'
        ? snapshot.requiredAnswers === 1
        : snapshot.requiredAnswers >= 2) &&
      snapshot.selectedAnswers.length <= snapshot.requiredAnswers &&
      snapshot.correct === isExactAnswer(snapshot.correctAnswers, snapshot.selectedAnswers)
    );
  }, 'Invalid answer snapshot');

const totals = { total: count, correct: count, unanswered: count, accuracy: fraction.nullable() };
const validTotals = (row: {
  total: number;
  correct: number;
  unanswered: number;
  accuracy: number | null;
}) =>
  row.correct + row.unanswered <= row.total &&
  row.accuracy === (row.total ? row.correct / row.total : null);
const scoreSchema = z
  .strictObject({
    ...totals,
    kind: z.literal('mock'),
    label: z.literal(evaluationLabel),
    unscored: count,
    domains: z.record(id, z.strictObject(totals).refine(validTotals)),
  })
  .refine(validTotals, 'Invalid result totals');

const mockSessionSchema = z
  .strictObject({
    ...scoped,
    kind: mockKind,
    startedAt: timestamp,
    endsAt: timestamp,
    lastObservedAt: timestamp,
    submittedAt: timestamp.nullable(),
    shortened: z.boolean(),
    items: z
      .array(
        z.strictObject({ question: questionSchema, scored: z.boolean(), optionOrder: unique(id) }),
      )
      .min(1),
    answers: z.record(id, unique(id)),
    flaggedIds: unique(id),
    studyEvents: z
      .array(z.strictObject({ at: timestamp, kind: z.enum(['activity', 'visible', 'hidden']) }))
      .default([]),
  })
  .refine((row) => {
    const questions = new Map(row.items.map((item) => [item.question.id, item.question]));
    return (
      row.startedAt < row.endsAt &&
      row.startedAt <= row.lastObservedAt &&
      (row.submittedAt === null ||
        (row.startedAt <= row.submittedAt &&
          row.submittedAt <= row.endsAt &&
          row.submittedAt <= row.lastObservedAt)) &&
      row.studyEvents.every(
        (event) =>
          event.at >= row.startedAt && event.at <= Math.min(row.endsAt, row.lastObservedAt),
      ) &&
      questions.size === row.items.length &&
      row.items.some((item) => item.scored) &&
      row.items.every(
        ({ question, optionOrder, scored }) =>
          question.examId === row.examId &&
          question.reviewStatus === 'verified' &&
          (row.kind === 'official' || scored) &&
          sameKeys(
            optionOrder,
            question.options.map(({ id }) => id),
          ),
      ) &&
      row.flaggedIds.every((id) => questions.has(id)) &&
      Object.entries(row.answers).every(([id, answers]) => {
        const question = questions.get(id);
        return (
          question &&
          answers.length <= question.requiredAnswers &&
          answers.every((answer) => question.options.some((option) => option.id === answer))
        );
      })
    );
  }, 'Invalid mock session');

const mockResultSchema = z
  .strictObject({
    ...scoped,
    kind: mockKind,
    startedAt: timestamp,
    submittedAt: timestamp,
    durationMs: count,
    shortened: z.boolean(),
    timedOut: z.boolean(),
    items: z.array(z.strictObject({ scored: z.boolean(), answer: answerSnapshotSchema })).min(1),
    summary: scoreSchema,
  })
  .refine((row) => {
    const scored = row.items.filter((item) => item.scored);
    const domainCounts = new Map<string, { total: number; correct: number; unanswered: number }>();
    for (const { answer } of scored) {
      const domain = domainCounts.get(answer.domain) ?? { total: 0, correct: 0, unanswered: 0 };
      domain.total++;
      domain.correct += Number(answer.correct);
      domain.unanswered += Number(answer.selectedAnswers.length === 0);
      domainCounts.set(answer.domain, domain);
    }
    return (
      row.durationMs === row.submittedAt - row.startedAt &&
      new Set(row.items.map(({ answer }) => answer.questionId)).size === row.items.length &&
      scored.length > 0 &&
      (row.kind === 'official' || scored.length === row.items.length) &&
      row.summary.total === scored.length &&
      row.summary.correct === scored.filter(({ answer }) => answer.correct).length &&
      row.summary.unanswered ===
        scored.filter(({ answer }) => !answer.selectedAnswers.length).length &&
      row.summary.unscored === row.items.length - scored.length &&
      sameKeys(Object.keys(row.summary.domains), Array.from(domainCounts.keys())) &&
      Object.entries(row.summary.domains).every(([id, totals]) => {
        const expected = domainCounts.get(id)!;
        return (
          totals.total === expected.total &&
          totals.correct === expected.correct &&
          totals.unanswered === expected.unanswered
        );
      })
    );
  }, 'Invalid mock result');

export const rowSchemas = {
  userSettings: z
    .strictObject({
      id: z.literal('settings'),
      theme: z.enum(['system', 'light', 'dark']),
      reduceMotion: z.boolean(),
      activeExamId: id,
      timeZone: text,
      dailyReviewLimit: positive,
      updatedAt: timestamp,
    })
    .refine(({ timeZone }) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone });
        return true;
      } catch {
        return false;
      }
    }, 'Invalid time zone'),
  examProfiles: z
    .strictObject({
      ...scoped,
      startedAt: timestamp,
      updatedAt: timestamp,
      completedStageIds: unique(id),
      completedLessonIds: unique(id),
    })
    .refine((row) => row.id === row.examId && row.startedAt <= row.updatedAt),
  learningGoals: z.strictObject({
    ...scoped,
    examDate: dateKey.nullable(),
    weekdayMinutes: count.max(1440),
    weekendMinutes: count.max(1440),
    studyDays: unique(count.max(6)),
    updatedAt: timestamp,
  }),
  studySessions: z
    .strictObject({
      ...scoped,
      kind: studyKind,
      startedAt: timestamp,
      endedAt: timestamp.nullable(),
      durationMs: count,
      questionIds: unique(id),
    })
    .refine((row) => row.endedAt === null || row.durationMs <= row.endedAt - row.startedAt),
  answerHistories: z
    .strictObject({
      ...scoped,
      sessionId: key,
      questionId: id,
      answeredAt: timestamp,
      dateKey,
      durationMs: count,
      snapshot: answerSnapshotSchema,
    })
    .refine((row) => row.questionId === row.snapshot.questionId),
  questionProgress: z
    .strictObject({
      ...scoped,
      questionId: id,
      attempts: positive,
      correctCount: count,
      firstCorrect: z.boolean(),
      lastCorrect: z.boolean(),
      lastAnsweredAt: timestamp,
      lastIncorrectAt: timestamp.nullable(),
      correctStreak: count,
      mastered: z.boolean(),
    })
    .refine(
      (row) =>
        row.correctCount <= row.attempts &&
        row.correctStreak <= row.correctCount &&
        (row.lastCorrect ? row.correctStreak > 0 : row.correctStreak === 0) &&
        (row.lastIncorrectAt === null || row.lastIncorrectAt <= row.lastAnsweredAt),
    ),
  reviewSchedules: z.strictObject({
    ...scoped,
    ...repetition,
    questionId: id,
    lastIncorrectAt: timestamp.nullable(),
  }),
  bookmarks: z.strictObject({
    ...scoped,
    questionId: id,
    createdAt: timestamp,
    note: z.string().optional(),
  }),
  notes: z
    .strictObject({
      ...scoped,
      questionId: id,
      body: z.string(),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .refine((row) => row.createdAt <= row.updatedAt),
  flashcardProgress: z.strictObject({
    ...scoped,
    ...repetition,
    cardId: id,
    ratings: z
      .array(
        z.strictObject({
          id: key,
          rating: z.enum(ratings),
          ratedAt: timestamp,
        }),
      )
      .min(1)
      .refine(uniqueIds),
  }),
  mockExamSessions: mockSessionSchema,
  mockExamResults: mockResultSchema,
  dailyStats: z
    .strictObject({
      ...scoped,
      dateKey,
      durationMs: count,
      answeredCount: count,
      correctCount: count,
      reviewCount: count,
      flashcardCount: count,
      lessonCount: count,
      mockCount: count,
    })
    .refine((row) => row.correctCount <= row.answeredCount),
  achievements: z.strictObject({ ...scoped, badgeId: id, earnedAt: timestamp }),
  xpTransactions: z
    .strictObject({
      ...scoped,
      kind: z.enum(xpKinds),
      amount: positive,
      eventId: key,
      subjectId: key,
      at: timestamp,
      dateKey,
    })
    .refine((row) => row.amount === xpAmounts[row.kind]),
  learningPlans: z
    .strictObject({
      ...scoped,
      generatedAt: timestamp,
      gapMinutes: count,
      days: z.array(
        z
          .strictObject({
            dateKey,
            capacityMinutes: count,
            plannedMinutes: count,
            reviewIds: unique(key),
            practice: z.array(z.strictObject({ domainId: id, questions: positive })),
            lessonIds: unique(id),
            mockIds: unique(key),
          })
          .refine((day) => day.plannedMinutes <= day.capacityMinutes),
      ),
    })
    .refine((row) =>
      row.days.every((day, index) => index === 0 || row.days[index - 1]!.dateKey < day.dateKey),
    ),
  contentVersions: z.strictObject({
    ...scoped,
    kind: z.enum([
      'questions',
      'flashcards',
      'services',
      'comparisons',
      'architectures',
      'lessons',
    ]),
    contentId: id,
    version,
    reviewStatus: reviewStatusSchema,
  }),
};

function rows<T extends z.ZodType<{ id: string }>>(schema: T) {
  return z.array(schema).refine(uniqueIds, 'Duplicate primary key');
}

const backupTables = z
  .strictObject({
    userSettings: rows(rowSchemas.userSettings),
    examProfiles: rows(rowSchemas.examProfiles),
    learningGoals: rows(rowSchemas.learningGoals),
    studySessions: rows(rowSchemas.studySessions),
    answerHistories: rows(rowSchemas.answerHistories),
    questionProgress: rows(rowSchemas.questionProgress),
    reviewSchedules: rows(rowSchemas.reviewSchedules),
    bookmarks: rows(rowSchemas.bookmarks),
    notes: rows(rowSchemas.notes),
    flashcardProgress: rows(rowSchemas.flashcardProgress),
    mockExamSessions: rows(rowSchemas.mockExamSessions),
    mockExamResults: rows(rowSchemas.mockExamResults),
    dailyStats: rows(rowSchemas.dailyStats),
    achievements: rows(rowSchemas.achievements),
    xpTransactions: rows(rowSchemas.xpTransactions),
    learningPlans: rows(rowSchemas.learningPlans),
    contentVersions: rows(rowSchemas.contentVersions),
  })
  .superRefine((tables, ctx) => {
    const keySets = [
      ['questionProgress', tables.questionProgress.map((row) => [row.examId, row.questionId])],
      ['reviewSchedules', tables.reviewSchedules.map((row) => [row.examId, row.questionId])],
      ['bookmarks', tables.bookmarks.map((row) => [row.examId, row.questionId])],
      ['flashcardProgress', tables.flashcardProgress.map((row) => [row.examId, row.cardId])],
      ['dailyStats', tables.dailyStats.map((row) => [row.examId, row.dateKey])],
      ['achievements', tables.achievements.map((row) => [row.examId, row.badgeId])],
      [
        'contentVersions',
        tables.contentVersions.map((row) => [row.examId, row.kind, row.contentId]),
      ],
      [
        'xpTransactions',
        tables.xpTransactions.map((row) => [
          row.examId,
          row.kind === 'first-correct' ? 'correct' : row.kind,
          row.eventId,
        ]),
      ],
    ] as const;
    for (const [table, keys] of keySets) {
      if (new Set(keys.map((key) => JSON.stringify(key))).size !== keys.length) {
        ctx.addIssue({ code: 'custom', path: [table], message: 'Duplicate logical key' });
      }
    }
    const once = tables.xpTransactions.filter(
      (row) =>
        row.kind === 'first-correct' ||
        row.kind === 'mission' ||
        row.kind === 'stage' ||
        row.kind === 'mock',
    );
    if (
      new Set(once.map((row) => JSON.stringify([row.examId, row.kind, row.subjectId]))).size !==
      once.length
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['xpTransactions'],
        message: 'Repeated one-time reward',
      });
    }
    if (tables.mockExamSessions.filter((session) => session.submittedAt === null).length > 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['mockExamSessions'],
        message: 'Multiple unfinished mock sessions',
      });
    }
    const results = new Map(tables.mockExamResults.map((row) => [row.id, row]));
    for (const session of tables.mockExamSessions) {
      const result = results.get(session.id);
      if (
        session.submittedAt === null
          ? result !== undefined
          : !result ||
            result.examId !== session.examId ||
            result.kind !== session.kind ||
            result.submittedAt !== session.submittedAt ||
            result.startedAt !== session.startedAt ||
            result.shortened !== session.shortened ||
            result.timedOut !== (session.submittedAt === session.endsAt) ||
            session.items.length !== result.items.length ||
            session.items.some(({ question, scored, optionOrder }, index) => {
              const item = result.items[index];
              return (
                !item ||
                item.scored !== scored ||
                item.answer.questionId !== question.id ||
                item.answer.questionVersion !== question.version ||
                !optionOrder.every((id, index) => item.answer.options[index]?.id === id) ||
                !sameKeys(
                  item.answer.selectedAnswers,
                  Object.hasOwn(session.answers, question.id) ? session.answers[question.id]! : [],
                )
              );
            })
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['mockExamSessions'],
          message: 'Session and submitted result disagree',
        });
        break;
      }
    }
  });

export const backupSchema = z.strictObject({
  format: z.literal('clouddrill-backup'),
  backupVersion: z.literal(1),
  dbVersion: z.literal(DB_VERSION),
  mode: learningModeSchema,
  exportedAt: z.iso.datetime(),
  tables: backupTables,
  auxiliary: auxiliarySnapshotSchema.optional(),
});
