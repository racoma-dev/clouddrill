import { learningTransaction } from '@/repositories/database';
import { loadContentForLearning, loadUnverifiedContent } from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import type { ExamConfig, Flashcard, ReviewStatus, ServiceEntry } from '@/types/content';
import type { DatabaseRows } from '@/types/learning';

export const FLASHCARD_MODES = [
  'name-to-description',
  'description-to-name',
  'abbreviation',
  'confusable',
] as const;

export type FlashcardMode = (typeof FLASHCARD_MODES)[number];

export const FLASHCARD_MODE_LABELS: Record<FlashcardMode, string> = {
  'name-to-description': 'サービス名から説明',
  'description-to-name': '説明からサービス名',
  abbreviation: '略称から正式名称',
  confusable: '混同用語の区別',
};

export const FLASHCARD_MODE_HINTS: Record<FlashcardMode, string> = {
  'name-to-description': '用語やサービス名を見て、役割と説明を思い出す',
  'description-to-name': '説明や問いを読んで、用語やサービス名を答える',
  abbreviation: '略称だけを見て、正式名称と役割を答える',
  confusable: '似た用語・サービスとの違いを説明できるか確認する',
};

export const FLASHCARD_CATEGORY_LABELS: Record<string, string> = {
  'cloud-concepts': 'クラウドの概念',
  security: 'セキュリティ',
  compute: 'コンピュート',
  containers: 'コンテナ',
  storage: 'ストレージ',
  database: 'データベース',
  networking: 'ネットワーキング',
  integration: '統合・メッセージング',
  management: '監視・管理',
  billing: '請求・コスト',
  support: 'サポート',
  resilience: '可用性・耐障害性',
  performance: '性能・スケーラビリティ',
  cost: 'コスト最適化',
};

export function flashcardCategoryLabel(category: string) {
  return FLASHCARD_CATEGORY_LABELS[category] ?? category;
}

export const FLASHCARD_RATINGS = [
  { value: 1, rating: 'again', label: 'まだ覚えていない', hint: 'もう一度' },
  { value: 2, rating: 'hard', label: '難しい', hint: '迷った' },
  { value: 3, rating: 'good', label: '理解できた', hint: '説明できる' },
  { value: 4, rating: 'easy', label: '覚えた', hint: '即答できる' },
] as const;

export function cardsForMode(cards: readonly Flashcard[], mode: FlashcardMode) {
  switch (mode) {
    case 'abbreviation':
      return cards.filter((card) => !!card.abbreviation?.trim());
    case 'confusable':
      return cards.filter((card) => card.confusableTerms.length > 0);
    default:
      return [...cards];
  }
}

function isPreviewStatus(status: ReviewStatus) {
  return status !== 'verified' && status !== 'archived' && status !== 'needs_revision';
}

export type FlashcardContent = {
  exam: ExamConfig;
  verified: Flashcard[];
  preview: Flashcard[];
  services: ServiceEntry[];
  progress: DatabaseRows['flashcardProgress'][];
  now: number;
};

export async function loadFlashcardContent(context: LearningContext): Promise<FlashcardContent> {
  const [learning, unverified, progress] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
    learningTransaction(context, 'r', ['flashcardProgress'], (db) =>
      db.rows('flashcardProgress').where('examId').equals(context.examId).toArray(),
    ),
  ]);
  if (!learning.exam) throw new Error('資格の設定がありません');
  const services = new Map<string, ServiceEntry>();
  for (const item of [...learning.services, ...unverified.services]) {
    if (item.reviewStatus === 'archived') continue;
    if (!services.has(item.id)) services.set(item.id, item);
  }
  return {
    exam: learning.exam,
    verified: learning.flashcards,
    preview: unverified.flashcards.filter((item) => isPreviewStatus(item.reviewStatus)),
    services: [...services.values()],
    progress,
    now: Date.now(),
  };
}
