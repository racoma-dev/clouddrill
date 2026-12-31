import { learningTransaction } from '@/repositories/database';
import type { LearningContext } from '@/types/context';
import { loadStudyContent } from '@/features/quiz/content';

export function loadNotesData(context: LearningContext) {
  return Promise.all([
    loadStudyContent(context),
    learningTransaction(context, 'r', ['notes'], (db) =>
      db.rows('notes').where('examId').equals(context.examId).toArray(),
    ),
  ]).then(([content, notes]) => ({
    content,
    notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
  }));
}

export type NotesData = Awaited<ReturnType<typeof loadNotesData>>;
