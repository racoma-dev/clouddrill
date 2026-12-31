import type { ExamConfig, Question } from '@/types/content';
import type { DatabaseRows } from '@/types/learning';

export type StageStatus = 'new' | 'learning' | 'review' | 'mastered';
export const STATUS_LABELS: Record<StageStatus, string> = {
  new: '未学習',
  learning: '学習中',
  review: '復習推奨',
  mastered: '習得済み',
};

/** ステージのタグに合う問題。合う問題がなければ分野全体で代用する。 */
export function stageQuestions(
  stage: ExamConfig['roadmap'][number],
  questions: readonly Question[],
) {
  const inDomain = questions.filter((question) => stage.domainIds.includes(question.domain));
  const tagged = inDomain.filter((question) =>
    question.tags.some((tag) => stage.tags.includes(tag)),
  );
  return tagged.length ? tagged : inDomain;
}

export function stageStatus(input: {
  questions: readonly Question[];
  target: number;
  progress: ReadonlyMap<string, DatabaseRows['questionProgress']>;
  dueIds: ReadonlySet<string>;
  completed: boolean;
  lessonDone: boolean;
}): StageStatus {
  const rows = input.questions.flatMap((question) => input.progress.get(question.id) ?? []);
  const required = Math.min(input.target, input.questions.length);
  if (input.questions.some((question) => input.dueIds.has(question.id))) return 'review';
  if (rows.length >= 3 && rows.filter((row) => row.lastCorrect).length / rows.length < 0.65)
    return 'review';
  if (input.completed || (required > 0 && rows.filter((row) => row.mastered).length >= required))
    return 'mastered';
  return rows.length || input.lessonDone ? 'learning' : 'new';
}
