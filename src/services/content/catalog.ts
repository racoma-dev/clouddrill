import { contentSchemas } from '../../schemas/content';
import type { ContentCatalog, ContentKind, MaterialKind } from '../../types/content';

export const materialKinds = [
  'questions',
  'services',
  'comparisons',
  'flashcards',
  'lessons',
  'architectures',
] as const satisfies readonly MaterialKind[];

export interface ContentIssue {
  severity: 'error' | 'warning';
  file: string;
  message: string;
}

export function identifyContentFile(
  file: string,
): { kind: ContentKind; examId?: string } | undefined {
  const parts = file.split('/');
  const root = parts.lastIndexOf('content');
  if (root < 0 || !file.endsWith('.json')) return;
  const [folder, second, third] = parts.slice(root + 1);
  if (folder === 'exams' && second && third) {
    if (parts.length === root + 4 && third === 'exam-config.json')
      return { kind: 'exams', examId: second };
    if (third === 'diagrams') return { kind: 'architectures', examId: second };
    if (materialKinds.some((kind) => kind === third))
      return { kind: third as MaterialKind, examId: second };
    return;
  }
  if (folder === 'questions' && (second === 'clf' || second === 'saa') && third) {
    return { kind: folder, examId: second === 'clf' ? 'clf-c02' : 'saa-c03' };
  }
  if (folder === 'diagrams') return { kind: 'architectures' };
  if (materialKinds.some((kind) => kind === folder)) return { kind: folder as MaterialKind };
}

function parseEntry<K extends ContentKind>(kind: K, data: unknown) {
  const parsed = contentSchemas[kind].safeParse(data);
  if (parsed.success) return { value: parsed.data as ContentCatalog[K][number] };
  return {
    errors: parsed.error.issues.map(
      (issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`,
    ),
  };
}

export function parseContentFiles(files: Readonly<Record<string, unknown>>) {
  const catalog: ContentCatalog = {
    exams: [],
    questions: [],
    services: [],
    comparisons: [],
    flashcards: [],
    lessons: [],
    architectures: [],
  };
  const issues: ContentIssue[] = [];
  const paths = new Map<string, string>();
  const entryKey = (kind: ContentKind, id: string) => `${kind}/${id}`;
  const issueFor = (kind: ContentKind, entry: { id: string }, message: string) => {
    const key = entryKey(kind, entry.id);
    issues.push({ severity: 'error', file: paths.get(key) ?? key, message });
  };
  function addFile<K extends ContentKind>(
    kind: K,
    file: string,
    data: unknown,
    expectedExamId?: string,
  ) {
    const entries = Array.isArray(data) && kind !== 'exams' ? data : [data];
    for (const [index, entry] of entries.entries()) {
      const source = Array.isArray(data) ? `${file}[${index}]` : file;
      const parsed = parseEntry(kind, entry);
      if (!parsed.value) {
        for (const message of parsed.errors ?? [])
          issues.push({ severity: 'error', file: source, message });
        continue;
      }
      const value = parsed.value;
      const key = entryKey(kind, value.id);
      if (paths.has(key)) {
        issues.push({
          severity: 'error',
          file: source,
          message: `Duplicate ID ${value.id}, also used in ${paths.get(key)}`,
        });
        continue;
      }
      const qualificationMatches =
        kind === 'exams'
          ? value.id === expectedExamId
          : !expectedExamId ||
            ('examId' in value
              ? value.examId === expectedExamId
              : 'examIds' in value && value.examIds.includes(expectedExamId));
      if (!qualificationMatches) {
        issues.push({
          severity: 'error',
          file: source,
          message: 'Qualification does not match the directory',
        });
        continue;
      }
      paths.set(key, source);
      (catalog[kind] as ContentCatalog[K][number][]).push(value);
    }
  }
  for (const file of Object.keys(files).sort()) {
    const location = identifyContentFile(file);
    if (location) addFile(location.kind, file, files[file], location.examId);
  }

  const exams = new Map(catalog.exams.map((exam) => [exam.id, exam]));
  const codes = new Set<string>();
  for (const exam of catalog.exams) {
    if (codes.has(exam.code)) issueFor('exams', exam, `Duplicate exam code ${exam.code}`);
    codes.add(exam.code);
  }
  for (const kind of materialKinds) {
    for (const item of catalog[kind]) {
      const examIds = 'examIds' in item ? item.examIds : [item.examId];
      for (const examId of examIds) {
        const exam = exams.get(examId);
        if (!exam) {
          issueFor(kind, item, `Unknown exam ID ${examId}`);
          continue;
        }
        if ('exam' in item && item.exam !== exam.code)
          issueFor(kind, item, `Expected exam code ${exam.code}`);
        if ('domain' in item) {
          const domain = exam.domains.find(
            (domain) => domain.id === item.domain || domain.code === item.domain,
          );
          if (!domain) issueFor(kind, item, `Unknown domain ${item.domain} for ${examId}`);
          else if (!('examIds' in item)) item.domain = domain.id;
        }
        if (
          'stageId' in item &&
          !exam.roadmap.some(
            (stage) => stage.id === item.stageId && stage.domainIds.includes(item.domain),
          )
        ) {
          issueFor(kind, item, `Unknown stage or stage domain mismatch: ${item.stageId}`);
        }
      }
    }
  }
  return { catalog, issues };
}

function forExam<T extends { examIds: readonly string[] } | { examId: string }>(
  items: readonly T[],
  examId: string,
) {
  return items.filter((item) =>
    'examIds' in item ? item.examIds.includes(examId) : item.examId === examId,
  );
}

export function scopeCatalog(catalog: ContentCatalog, examId: string) {
  const exam = catalog.exams.find((exam) => exam.id === examId) ?? null;
  return {
    exam,
    questions: forExam(catalog.questions, examId),
    services: forExam(catalog.services, examId),
    comparisons: forExam(catalog.comparisons, examId),
    flashcards: forExam(catalog.flashcards, examId),
    lessons: forExam(catalog.lessons, examId),
    architectures: forExam(catalog.architectures, examId).map((item) => ({
      ...item,
      domain: exam?.domains.find((domain) => domain.code === item.domain)?.id ?? item.domain,
    })),
  };
}

export type ScopedCatalog = ReturnType<typeof scopeCatalog>;
