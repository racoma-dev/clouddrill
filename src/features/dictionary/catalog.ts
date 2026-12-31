import { loadContentForLearning, loadUnverifiedContent } from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import type {
  ComparisonEntry,
  ExamConfig,
  MiniLesson,
  Question,
  ReviewStatus,
  ServiceEntry,
} from '@/types/content';

export const SERVICE_CATEGORIES = [
  'compute',
  'storage',
  'database',
  'networking',
  'security',
  'monitoring',
  'integration',
  'analytics',
  'migration',
  'ml',
  'cost',
  'governance',
] as const;

export const SERVICE_CATEGORY_LABELS: Record<string, string> = {
  compute: 'コンピュート',
  storage: 'ストレージ',
  database: 'データベース',
  networking: 'ネットワーキング',
  security: 'セキュリティ',
  monitoring: '監視・運用',
  integration: '統合・メッセージング',
  analytics: '分析',
  migration: '移行',
  ml: '機械学習',
  cost: 'コスト管理',
  governance: 'ガバナンス',
};

export function serviceCategoryLabel(category: string) {
  return SERVICE_CATEGORY_LABELS[category] ?? category;
}

export function isPreviewStatus(status: ReviewStatus) {
  return status !== 'verified' && status !== 'archived' && status !== 'needs_revision';
}

export type DictionarySet = {
  services: ServiceEntry[];
  comparisons: ComparisonEntry[];
  lessons: MiniLesson[];
  questions: Question[];
};

export type DictionaryContent = {
  exam: ExamConfig;
  verified: DictionarySet;
  preview: DictionarySet;
  allServices: ServiceEntry[];
};

function visiblePreview<T extends { reviewStatus: ReviewStatus }>(items: readonly T[]) {
  return items.filter((item) => item.reviewStatus !== 'needs_revision' && item.reviewStatus !== 'archived');
}

export async function loadDictionaryContent(context: LearningContext): Promise<DictionaryContent> {
  const [learning, unverified] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
  ]);
  if (!learning.exam) throw new Error('資格の設定がありません');
  const preview: DictionarySet = {
    services: visiblePreview(unverified.services),
    comparisons: visiblePreview(unverified.comparisons),
    lessons: visiblePreview(unverified.lessons),
    questions: visiblePreview(unverified.questions),
  };
  const verified: DictionarySet = {
    services: learning.services,
    comparisons: learning.comparisons,
    lessons: learning.lessons,
    questions: learning.questions,
  };
  return {
    exam: learning.exam,
    verified,
    preview,
    allServices: [...verified.services, ...preview.services],
  };
}
