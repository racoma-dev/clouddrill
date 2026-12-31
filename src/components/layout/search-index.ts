import { learningTransaction } from '@/repositories/database';
import { loadContentForLearning, loadUnverifiedContent } from '@/services/content/loader';
import type { LearningContext } from '@/types/context';
import { NAV_ITEMS } from './nav-items';

export type SearchEntry = {
  key: string;
  group: '画面' | 'サービス' | '比較' | 'レッスン' | '問題' | 'ノート';
  title: string;
  text: string;
  path: string;
  preview: boolean;
};

export const PAGE_ENTRIES: SearchEntry[] = NAV_ITEMS.map((item) => ({
  key: item.path,
  group: '画面',
  title: item.label,
  text: `${item.shortLabel} ${item.path}`,
  path: item.path,
  preview: false,
}));

export async function buildSearchIndex(context: LearningContext): Promise<SearchEntry[]> {
  const [verified, unverified, notes] = await Promise.all([
    loadContentForLearning(context),
    loadUnverifiedContent(context.examId),
    learningTransaction(context, 'r', ['notes'], (db) =>
      db.rows('notes').where('examId').equals(context.examId).toArray(),
    ),
  ]);
  const content = (source: typeof verified, preview: boolean): SearchEntry[] => {
    const entry = (
      group: SearchEntry['group'],
      path: string,
      title: string,
      text: string,
    ): SearchEntry => ({ key: path, group, title, text, path, preview });
    return [
      ...source.services.map((item) =>
        entry(
          'サービス',
          `/services/${item.id}`,
          item.officialName,
          `${item.shortName} ${item.abbreviation ?? ''} ${item.oneLiner}`,
        ),
      ),
      ...source.comparisons.map((item) =>
        entry('比較', `/compare/${item.id}`, item.title, item.summary),
      ),
      ...source.lessons.map((item) =>
        entry('レッスン', `/lessons/${item.id}`, item.title, item.summary.join(' ')),
      ),
      ...source.questions.map((item) =>
        entry(
          '問題',
          `/questions/${item.id}`,
          item.question,
          `${item.scenario ?? ''} ${item.tags.join(' ')}`,
        ),
      ),
    ];
  };
  return [
    ...content(verified, false),
    ...content(
      {
        ...unverified,
        // 誤りが見つかった教材は検索にも出さない。
        services: unverified.services.filter((item) => item.reviewStatus !== 'needs_revision'),
        comparisons: unverified.comparisons.filter(
          (item) => item.reviewStatus !== 'needs_revision',
        ),
        lessons: unverified.lessons.filter((item) => item.reviewStatus !== 'needs_revision'),
        questions: unverified.questions.filter((item) => item.reviewStatus !== 'needs_revision'),
      },
      true,
    ),
    ...notes.map((note): SearchEntry => ({
      key: note.id,
      group: 'ノート',
      title: note.body.slice(0, 80),
      text: note.body,
      path: `/questions/${note.questionId}`,
      preview: false,
    })),
  ];
}

const normalize = (value: string) => value.normalize('NFKC').toLowerCase();

export function searchEntries(
  entries: readonly SearchEntry[],
  query: string,
  includePreview: boolean,
  limit = 30,
) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return entries
    .filter((entry) => includePreview || !entry.preview)
    .filter((entry) => {
      const haystack = normalize(`${entry.title} ${entry.text}`);
      return words.every((word) => haystack.includes(word));
    })
    .slice(0, limit);
}
