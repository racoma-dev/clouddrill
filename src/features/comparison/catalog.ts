import { loadContentForLearning, loadUnverifiedContent } from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import type { ComparisonEntry, ExamConfig, ReviewStatus, ServiceEntry } from '@/types/content';

export const COMPARISON_CATEGORY_LABELS: Record<string, string> = {
  compute: 'コンピュート',
  storage: 'ストレージ',
  database: 'データベース',
  integration: '統合・メッセージング',
  networking: 'ネットワーキング',
  security: 'セキュリティ',
  monitoring: '監視・運用',
  cost: 'コスト管理',
  analytics: '分析',
  migration: '移行',
  ml: '機械学習',
  governance: 'ガバナンス',
};

export function comparisonCategoryLabel(category: string) {
  return COMPARISON_CATEGORY_LABELS[category] ?? category;
}

function isPreviewStatus(status: ReviewStatus) {
  return status !== 'verified' && status !== 'archived' && status !== 'needs_revision';
}

export type ComparisonContent = {
  exam: ExamConfig;
  verified: ComparisonEntry[];
  preview: ComparisonEntry[];
  services: ServiceEntry[];
};

export async function loadComparisonContent(
  context: LearningContext,
): Promise<ComparisonContent> {
  const [learning, unverified] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
  ]);
  if (!learning.exam) throw new Error('資格の設定がありません');
  const preview = unverified.comparisons.filter((item) => isPreviewStatus(item.reviewStatus));
  const services = new Map<string, ServiceEntry>();
  for (const item of [...learning.services, ...unverified.services]) {
    if (item.reviewStatus === 'archived') continue;
    if (!services.has(item.id)) services.set(item.id, item);
  }
  return {
    exam: learning.exam,
    verified: learning.comparisons,
    preview,
    services: [...services.values()],
  };
}
