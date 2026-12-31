import { inCurrentContext } from '../../stores/learning-context';
import type { LearningContext } from '../../types/context';
import type { ContentCatalog, ReviewStatus } from '../../types/content';
import { parseContentFiles, scopeCatalog } from './catalog';
import { syncContentVersions } from './sync';

const files = import.meta.glob<unknown>('../../../content/**/*.json', { import: 'default' });

export function createContentLoader(loadFiles: () => Promise<Record<string, unknown>>) {
  let cached: Promise<ContentCatalog> | undefined;
  const load = () => {
    cached ??= loadFiles()
      .then((files) => {
        const { catalog, issues } = parseContentFiles(files);
        if (issues.some((issue) => issue.severity === 'error')) {
          throw new Error(issues.map(({ file, message }) => `${file}: ${message}`).join('\n'));
        }
        return catalog;
      })
      .catch((error: unknown) => {
        cached = undefined;
        throw error;
      });
    return cached;
  };
  async function visible(examId: string, include: (status: ReviewStatus) => boolean) {
    const catalog = scopeCatalog(await load(), examId);
    const matches = (item: { reviewStatus: ReviewStatus }) => include(item.reviewStatus);
    return {
      exam: catalog.exam,
      questions: catalog.questions.filter(matches),
      services: catalog.services.filter(matches),
      comparisons: catalog.comparisons.filter(matches),
      flashcards: catalog.flashcards.filter(matches),
      lessons: catalog.lessons.filter(matches),
      architectures: catalog.architectures.filter(matches),
    };
  }
  return {
    load,
    verified: (examId: string) => visible(examId, (status) => status === 'verified'),
    unverified: (examId: string) =>
      visible(
        examId,
        (status) => status === 'draft' || status === 'reviewed' || status === 'needs_revision',
      ),
  };
}

// Vite resolves these local JSON modules at build time.
const bundled = createContentLoader(async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(files).map(async ([file, load]) => [file, await load()] as const),
    ),
  ),
);

export const loadVerifiedContent = bundled.verified;
export const loadUnverifiedContent = bundled.unverified;
export const loadContentCatalog = bundled.load;

export function loadContentForLearning(context: LearningContext) {
  return inCurrentContext(context, async () => {
    const fullCatalog = scopeCatalog(await loadContentCatalog(), context.examId);
    if (fullCatalog.exam) await syncContentVersions(context, fullCatalog);
    return loadVerifiedContent(context.examId);
  });
}
