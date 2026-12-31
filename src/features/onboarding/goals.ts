import { learningTransaction } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import { useLearningContext } from '@/stores/learning-context';

export function readGoal() {
  const context = useLearningContext.getState().context;
  return learningTransaction(context, 'r', ['learningGoals'], (db) =>
    db.rows('learningGoals').get(context.examId),
  );
}

export function saveGoal(input: { examDate: string | null; minutes: number; studyDays: number[] }) {
  const context = useLearningContext.getState().context;
  return learningTransaction(context, 'rw', ['learningGoals'], async (db) => {
    await db.rows('learningGoals').put(
      rowSchemas.learningGoals.parse({
        id: context.examId,
        examId: context.examId,
        examDate: input.examDate,
        weekdayMinutes: input.minutes,
        weekendMinutes: input.minutes,
        studyDays: input.studyDays,
        updatedAt: Date.now(),
      }),
    );
  });
}
