import { loadStudyContent } from '@/features/quiz/content';
import { learningTransaction } from '@/repositories/database';
import type { LearningContext } from '@/types/context';

export function loadReviewData(context: LearningContext) {
  return Promise.all([
    loadStudyContent(context),
    learningTransaction(
      context,
      'r',
      [
        'answerHistories',
        'questionProgress',
        'reviewSchedules',
        'bookmarks',
        'dailyStats',
        'notes',
        'examProfiles',
        'userSettings',
        'mockExamResults',
        'flashcardProgress',
      ],
      async (db) => {
        const { examId } = context;
        const scoped = <
          K extends
            | 'answerHistories'
            | 'questionProgress'
            | 'reviewSchedules'
            | 'bookmarks'
            | 'dailyStats'
            | 'notes'
            | 'mockExamResults'
            | 'flashcardProgress',
        >(
          table: K,
        ) => db.rows(table).where('examId').equals(examId).toArray();
        const [answers, allAnswers, progress, schedules, bookmarks, daily, notes, mocks, cards, profile, settings] =
          await Promise.all([
            scoped('answerHistories'),
            db.rows('answerHistories').toArray(),
            scoped('questionProgress'),
            scoped('reviewSchedules'),
            scoped('bookmarks'),
            scoped('dailyStats'),
            scoped('notes'),
            scoped('mockExamResults'),
            scoped('flashcardProgress'),
            db.rows('examProfiles').get(examId),
            db.rows('userSettings').get('settings'),
          ]);
        return { answers, allAnswers, progress, schedules, bookmarks, daily, notes, mocks, cards, profile, settings };
      },
    ),
  ]).then(([content, rows]) => ({ content, rows, now: Date.now() }));
}

export type ReviewData = Awaited<ReturnType<typeof loadReviewData>>;
