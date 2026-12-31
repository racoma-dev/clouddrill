import {
  loadContentCatalog,
  loadContentForLearning,
  loadUnverifiedContent,
  loadVerifiedContent,
} from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import type { DiagramProblem, ExamConfig, MiniLesson, ServiceEntry } from '@/types/content';

export const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: '入門',
  standard: '標準',
  applied: '応用',
  practical: '実践',
};

export const PATTERN_LABELS: Record<string, string> = {
  'fill-in-blank': 'サービス配置',
  'service-selection': 'サービス選択',
  'data-flow': '処理順序',
  'architecture-improvement': '構成改善',
};

export const PATTERNS = [
  'fill-in-blank',
  'service-selection',
  'data-flow',
  'architecture-improvement',
] as const;

export const DIFFICULTIES = ['beginner', 'standard', 'applied', 'practical'] as const;

export const GOAL_LABELS: Record<string, string> = {
  availability: '可用性・耐障害性',
  security: 'セキュリティ',
  performance: '性能・拡張性',
  cost: 'コスト最適化',
  resilience: '回復性・耐障害性',
  operations: '運用の効率化',
};

export function goalLabel(goal: string) {
  return GOAL_LABELS[goal] ?? goal;
}

function isPreviewStatus(status: string) {
  return status !== 'verified' && status !== 'archived' && status !== 'needs_revision';
}

function mergeById<T extends { id: string }>(...lists: readonly (readonly T[])[]): T[] {
  const map = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
  }
  return [...map.values()];
}

export type DiagramContent = {
  exam: ExamConfig;
  verified: DiagramProblem[];
  preview: DiagramProblem[];
  services: ServiceEntry[];
  lessons: MiniLesson[];
  domainNames: Record<string, string>;
  examCodes: Record<string, string>;
};

export async function loadDiagramContent(context: LearningContext): Promise<DiagramContent> {
  const currentUnverified = loadUnverifiedContent(context.examId);
  const [learning, clfVerified, saaVerified, clfUnverified, saaUnverified, catalog, unverified] =
    await Promise.all([
      loadContentForLearning(context),
      loadVerifiedContent('clf-c02'),
      loadVerifiedContent('saa-c03'),
      loadUnverifiedContent('clf-c02'),
      loadUnverifiedContent('saa-c03'),
      loadContentCatalog(),
      currentUnverified,
    ]);
  if (!learning.exam) throw new Error('資格の設定がありません');

  const verified = mergeById(
    learning.architectures,
    clfVerified.architectures,
    saaVerified.architectures,
  );
  const preview = mergeById(
    unverified.architectures,
    clfUnverified.architectures,
    saaUnverified.architectures,
  ).filter((item) => isPreviewStatus(item.reviewStatus));

  const services = new Map<string, ServiceEntry>();
  for (const item of [
    ...learning.services,
    ...clfUnverified.services,
    ...saaUnverified.services,
  ]) {
    if (item.reviewStatus === 'archived') continue;
    if (!services.has(item.id)) services.set(item.id, item);
  }

  const lessons = mergeById(
    learning.lessons,
    clfVerified.lessons,
    saaVerified.lessons,
    clfUnverified.lessons,
    saaUnverified.lessons,
  ).filter((item) => item.reviewStatus !== 'archived' && item.reviewStatus !== 'needs_revision');

  const domainNames: Record<string, string> = {};
  const examCodes: Record<string, string> = {};
  for (const exam of catalog.exams) {
    examCodes[exam.id] = exam.code;
    for (const domain of exam.domains) {
      domainNames[domain.id] = domain.name;
      if (!(domain.code in domainNames)) domainNames[domain.code] = domain.name;
    }
  }

  return {
    exam: learning.exam,
    verified,
    preview,
    services: [...services.values()],
    lessons,
    domainNames,
    examCodes,
  };
}

export function examCodeFor(item: { examIds: readonly string[] }, codes: Record<string, string>) {
  return item.examIds.map((id) => codes[id] ?? id);
}
