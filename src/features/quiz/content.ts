import { learningTransaction, recordKey } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import {
  loadContentCatalog,
  loadContentForLearning,
  loadUnverifiedContent,
} from '@/services/content/loader';
import { scopeCatalog } from '@/services/content/catalog';
import type { LearningContext } from '@/types/context';
import type { Question } from '@/types/content';

/**
 * 通常の学習に使う監修済み教材と、記録しないプレビュー用の監修前教材をまとめて読む。
 * 両者は混ぜない。
 */
export async function loadStudyContent(context: LearningContext) {
  const [verified, unverified, catalog] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
    loadContentCatalog(),
  ]);
  const scoped = scopeCatalog(catalog, context.examId);
  if (!verified.exam) throw new Error('資格の設定がありません');
  // needs_revision は誤りが見つかった状態なので、プレビューにも出さない。
  const preview = <T extends { reviewStatus: string }>(items: T[]) =>
    items.filter((item) => item.reviewStatus !== 'needs_revision');
  return {
    exam: verified.exam,
    verified,
    preview: {
      questions: preview(unverified.questions),
      lessons: preview(unverified.lessons),
      services: preview(unverified.services),
      comparisons: preview(unverified.comparisons),
    },
    all: scoped,
  };
}
export type StudyContent = Awaited<ReturnType<typeof loadStudyContent>>;

/**
 * 出題ロジックは監修済みだけを選ぶため、プレビューでは状態を差し替えた複製で抽選し、
 * 必ず元の教材へ戻して返す。複製は保存しない。
 */
export function asSelectable(questions: readonly Question[]): Question[] {
  return questions.map((question) => ({ ...question, reviewStatus: 'verified' }));
}
export function toOriginals(
  selected: readonly { id: string }[],
  originals: readonly Question[],
): Question[] {
  const byId = new Map(originals.map((question) => [question.id, question]));
  return selected.map(({ id }) => byId.get(id)!);
}

export function readStudyRecords(context: LearningContext) {
  return learningTransaction(
    context,
    'r',
    ['questionProgress', 'bookmarks', 'reviewSchedules', 'notes', 'examProfiles'],
    async (db) => {
      const { examId } = context;
      const of = <K extends 'questionProgress' | 'bookmarks' | 'reviewSchedules' | 'notes'>(
        table: K,
      ) => db.rows(table).where('examId').equals(examId).toArray();
      const [progress, bookmarks, schedules, notes, profile] = await Promise.all([
        of('questionProgress'),
        of('bookmarks'),
        of('reviewSchedules'),
        of('notes'),
        db.rows('examProfiles').get(examId),
      ]);
      return { progress, bookmarks, schedules, notes, profile };
    },
  );
}

export function setBookmark(context: LearningContext, questionId: string, value: boolean) {
  return learningTransaction(context, 'rw', ['bookmarks'], async (db) => {
    const table = db.rows('bookmarks');
    const existing = await table
      .where('[examId+questionId]')
      .equals([context.examId, questionId])
      .first();
    if (!value) {
      if (existing) await table.delete(existing.id);
    } else if (!existing) {
      await table.add(
        rowSchemas.bookmarks.parse({
          id: recordKey(context.examId, questionId),
          examId: context.examId,
          questionId,
          createdAt: Date.now(),
        }),
      );
    }
  });
}

/** 問題ごとのメモは1件。空にすると削除する。 */
export function saveNote(context: LearningContext, questionId: string, body: string) {
  return learningTransaction(context, 'rw', ['notes'], async (db) => {
    const table = db.rows('notes');
    const existing = await table
      .where('[examId+questionId]')
      .equals([context.examId, questionId])
      .first();
    if (!body.trim()) {
      if (existing) await table.delete(existing.id);
      return;
    }
    const now = Date.now();
    await table.put(
      rowSchemas.notes.parse({
        id: existing?.id ?? recordKey(context.examId, 'note', questionId),
        examId: context.examId,
        questionId,
        body,
        createdAt: existing?.createdAt ?? now,
        updatedAt: Math.max(now, existing?.createdAt ?? now),
      }),
    );
  });
}
