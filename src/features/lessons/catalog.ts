import { learningTransaction } from '@/repositories/database';
import { loadContentForLearning, loadUnverifiedContent } from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import type { ExamConfig, MiniLesson, ReviewStatus, ServiceEntry } from '@/types/content';

export const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: '入門',
  standard: '標準',
  applied: '応用',
  practical: '実践',
};

function isPreviewStatus(status: ReviewStatus) {
  return status !== 'verified' && status !== 'archived' && status !== 'needs_revision';
}

export type LessonContent = {
  exam: ExamConfig;
  verified: MiniLesson[];
  preview: MiniLesson[];
  services: ServiceEntry[];
  completedLessonIds: string[];
};

export async function loadLessonContent(context: LearningContext): Promise<LessonContent> {
  const [learning, unverified, profile] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
    learningTransaction(context, 'r', ['examProfiles'], (db) =>
      db.rows('examProfiles').get(context.examId),
    ),
  ]);
  if (!learning.exam) throw new Error('資格の設定がありません');
  const services = new Map<string, ServiceEntry>();
  for (const item of [...learning.services, ...unverified.services]) {
    if (item.reviewStatus === 'archived' || item.reviewStatus === 'needs_revision') continue;
    if (!services.has(item.id)) services.set(item.id, item);
  }
  return {
    exam: learning.exam,
    verified: learning.lessons,
    preview: unverified.lessons.filter((item) => isPreviewStatus(item.reviewStatus)),
    services: [...services.values()],
    completedLessonIds: profile?.completedLessonIds ?? [],
  };
}

export function domainNameFor(exam: ExamConfig, domainId: string) {
  const domain = exam.domains.find((item) => item.id === domainId || item.code === domainId);
  return domain?.name ?? domainId;
}
