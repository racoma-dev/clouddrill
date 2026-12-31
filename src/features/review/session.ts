import {
  createSession,
  finishSession,
  loadSession,
  storeSession,
} from '@/features/quiz/practice';
import type { Question } from '@/types/content';
import type { LearningContext } from '@/types/context';

/** 復習・間違い直しなどから、設定画面を挟まずに演習セッションを始める。 */
export async function startPracticeNow(
  context: LearningContext,
  questions: readonly Question[],
  options: { title: string; dueIds?: readonly string[]; feedback?: 'instant' | 'end' },
) {
  if (questions.length === 0) throw new Error('No questions to start');
  const unfinished = loadSession(context);
  if (unfinished && !unfinished.finishedAt) {
    try {
      await finishSession(context, unfinished);
    } catch (error) {
      console.error(error);
    }
  }
  const session = createSession({
    examId: context.examId,
    questions: [...questions],
    title: options.title,
    preview: false,
    feedback: options.feedback ?? 'instant',
    dueIds: [...(options.dueIds ?? [])],
  });
  if (!storeSession(context, session)) throw new Error('Could not store practice session');
}
