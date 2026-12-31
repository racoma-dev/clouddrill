import Dexie from 'dexie';
import { getDateKey } from '../../domain/scheduling';
import { buildReviewQueue } from '../../domain/repetition';
import { learningTransaction, recordKey } from '../../repositories/database';
import { rowSchemas } from '../../schemas/database';
import type { LearningContext } from '../../types/context';
import type { DatabaseRows } from '../../types/learning';
import { materialKinds } from './catalog';
import type { ScopedCatalog } from './catalog';

export function syncContentVersions(context: LearningContext, catalog: ScopedCatalog) {
  if (catalog.exam?.id !== context.examId)
    throw new Error('Missing or mismatched qualification catalog');
  const examId = context.examId;
  const manifest = materialKinds.flatMap((kind) =>
    catalog[kind].map((item) =>
      rowSchemas.contentVersions.parse({
        id: recordKey(examId, kind, item.id),
        kind,
        examId,
        contentId: item.id,
        version: item.version,
        reviewStatus: item.reviewStatus,
      }),
    ),
  );
  return learningTransaction(context, 'rw', ['contentVersions'], async (db) => {
    const table = db.rows('contentVersions');
    const current = await table.where('examId').equals(examId).toArray();
    const identity = (row: DatabaseRows['contentVersions']) => recordKey(row.kind, row.contentId);
    const prior = new Map(current.map((row) => [identity(row), row]));
    const writes: DatabaseRows['contentVersions'][] = [];
    const changes = { added: 0, updated: 0, retired: 0 };
    for (const entry of manifest) {
      const previous = prior.get(identity(entry));
      prior.delete(identity(entry));
      if (!previous) {
        writes.push(entry);
        changes.added++;
      } else if (
        entry.version >= previous.version &&
        (entry.version !== previous.version || entry.reviewStatus !== previous.reviewStatus)
      ) {
        writes.push({ ...entry, id: previous.id });
        if (entry.reviewStatus === 'archived' && previous.reviewStatus !== 'archived')
          changes.retired++;
        else changes.updated++;
      }
    }
    for (const missing of prior.values()) {
      if (missing.reviewStatus === 'archived') continue;
      writes.push({ ...missing, reviewStatus: 'archived' });
      changes.retired++;
    }
    await table.bulkPut(writes);
    return changes;
  });
}

export function getContentProgress(
  context: LearningContext,
  catalog: ScopedCatalog,
  now: number,
  options: NonNullable<Parameters<typeof buildReviewQueue>[2]> & { timeZone?: string } = {},
) {
  if (catalog.exam?.id !== context.examId)
    throw new Error('Missing or mismatched qualification catalog');
  const examId = context.examId;
  return learningTransaction(
    context,
    'r',
    [
      'contentVersions',
      'questionProgress',
      'reviewSchedules',
      'flashcardProgress',
      'userSettings',
      'dailyStats',
    ],
    async (db) => {
      const [current, progress, schedules, cards, settings] = await Promise.all([
        db.rows('contentVersions').where('examId').equals(examId).toArray(),
        db.rows('questionProgress').where('examId').equals(examId).toArray(),
        db
          .rows('reviewSchedules')
          .where('[examId+dueAt]')
          .between([examId, Dexie.minKey], [examId, now], true, true)
          .toArray(),
        db
          .rows('flashcardProgress')
          .where('[examId+dueAt]')
          .between([examId, Dexie.minKey], [examId, now], true, true)
          .toArray(),
        db.rows('userSettings').get('settings'),
      ]);
      const versions = new Map(current.map((row) => [recordKey(row.kind, row.contentId), row]));
      const available = (
        kind: 'questions' | 'flashcards',
        item: ScopedCatalog[typeof kind][number],
      ) => {
        const row = versions.get(recordKey(kind, item.id));
        return (
          item.reviewStatus === 'verified' &&
          (!row || (row.reviewStatus === 'verified' && row.version === item.version))
        );
      };
      const questionIds = new Set(
        catalog.questions.filter((item) => available('questions', item)).map(({ id }) => id),
      );
      const cardIds = new Set(
        catalog.flashcards.filter((item) => available('flashcards', item)).map(({ id }) => id),
      );
      const dateKey = getDateKey(
        now,
        options.timeZone ?? settings?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      const stat = await db
        .rows('dailyStats')
        .where('[examId+dateKey]')
        .equals([examId, dateKey])
        .first();
      const queue = buildReviewQueue(
        [
          ...schedules
            .filter((row) => questionIds.has(row.questionId))
            .map((row) => ({ ...row, kind: 'question' as const })),
          ...cards
            .filter((row) => cardIds.has(row.cardId))
            .map((row) => ({ ...row, kind: 'flashcard' as const })),
        ],
        now,
        {
          ...options,
          dailyLimit: options.dailyLimit ?? settings?.dailyReviewLimit,
          reviewedToday: options.reviewedToday ?? stat?.reviewCount,
        },
      );
      const currentProgress = progress.filter((row) => questionIds.has(row.questionId));
      return {
        questionIds,
        cardIds,
        total: questionIds.size,
        answered: currentProgress.length,
        progress: currentProgress,
        mastery: currentProgress.filter((row) => row.mastered).length,
        reviewQueue: queue,
      };
    },
  );
}
