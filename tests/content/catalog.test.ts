import { describe, expect, it } from 'vitest';
import { formatCoverageReport } from '../../scripts/report-content';
import { inspectCoverage, validateContent } from '../../scripts/validate-content';
import { diagramProblemSchema, examConfigSchema, questionSchema } from '../../src/schemas/content';
import { parseContentFiles } from '../../src/services/content/catalog';
import {
  createContentLoader,
  loadContentCatalog,
  loadVerifiedContent,
} from '../../src/services/content/loader';
import { clf, flashcard, question, reference, saa } from '../unit/fixtures';

const configs = {
  'content/exams/clf-c02/exam-config.json': clf,
  'content/exams/saa-c03/exam-config.json': saa,
};

describe('catalog validation', () => {
  it('includes the shipped exam specifications and checks qualification-independent constraints', async () => {
    const catalog = await loadContentCatalog();
    expect(catalog.exams).toEqual(expect.arrayContaining([clf, saa]));
    expect([clf.roadmap.length, saa.roadmap.length]).toEqual([14, 16]);
    expect(clf.domains.map(({ weightPercent }) => weightPercent)).toEqual([24, 30, 34, 12]);
    expect(saa.domains.map(({ weightPercent }) => weightPercent)).toEqual([30, 26, 24, 20]);
    expect(examConfigSchema.safeParse({ ...clf, questionCount: 66 }).success).toBe(false);
    expect(
      examConfigSchema.safeParse({ ...clf, domains: [...clf.domains, clf.domains[0]] }).success,
    ).toBe(false);
    expect((await validateContent()).issues.filter((issue) => issue.severity === 'error')).toEqual(
      [],
    );
  });

  it('rejects dangling or repeated answer IDs, blank explanations and invalid references', () => {
    const q = question();
    for (const invalid of [
      { ...q, correctAnswers: ['unknown'] },
      { ...q, options: [q.options[0], q.options[0]] },
      { ...q, options: [q.options[0], { id: 'b', text: 'Answer A' }] },
      { ...q, type: 'single', requiredAnswers: 2, correctAnswers: ['a', 'b'] },
      { ...q, type: 'multiple', requiredAnswers: 1 },
      { ...q, explanation: ' ' },
      { ...q, optionExplanations: { a: 'Known' } },
      { ...q, references: [{ title: 'Bad', url: 'file:///thing' }] },
      { ...q, lastVerifiedAt: null },
    ])
      expect(questionSchema.safeParse(invalid).success).toBe(false);
  });

  it('reports duplicate IDs, directory/exam mismatches, and unknown domain codes', () => {
    const { issues } = parseContentFiles({
      ...configs,
      'content/questions/clf/questions.json': [
        question('dup'),
        question('dup'),
        question('bad-domain', { domain: 'D9' }),
        question('wrong-code', { exam: saa.code }),
        question('wrong-exam', { examId: saa.id }),
      ],
    });
    expect(issues.map(({ message }) => message)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Duplicate ID'),
        expect.stringContaining('Unknown domain'),
        expect.stringContaining('Expected exam code'),
        expect.stringContaining('directory'),
      ]),
    );
  });

  it('normalizes domain codes and isolates every unverified status from normal loading', async () => {
    const files = {
      ...configs,
      'content/exams/clf-c02/questions/all.json': [
        question('verified', { domain: 'D1' }),
        question('draft', { reviewStatus: 'draft', lastVerifiedAt: null }),
        question('reviewed', { reviewStatus: 'reviewed', lastVerifiedAt: null }),
        question('revision', { reviewStatus: 'needs_revision' }),
        question('archived', { reviewStatus: 'archived' }),
      ],
      'content/exams/clf-c02/flashcards/cards.json': [flashcard({ domain: 'D1' })],
    };
    const loader = createContentLoader(async () => files);
    expect((await loader.verified(clf.id)).questions).toMatchObject([
      { id: 'verified', domain: 'clf-d1' },
    ]);
    expect((await loader.verified(clf.id)).flashcards).toMatchObject([
      { id: 'card1', domain: 'clf-d1' },
    ]);
    expect((await loader.unverified(clf.id)).questions.map(({ id }) => id)).toEqual([
      'draft',
      'reviewed',
      'revision',
    ]);
    expect((await loader.verified('future')).exam).toBeNull();
    expect(
      (await loadVerifiedContent(clf.id)).questions.every(
        ({ reviewStatus }) => reviewStatus === 'verified',
      ),
    ).toBe(true);
    expect((await createContentLoader(async () => ({})).verified(clf.id)).questions).toEqual([]);
  });

  it('detects normalized duplicates and warns on high-similarity original text', () => {
    const stem =
      'オブジェクトを長期間保存する設計です。取り出し頻度は年に一回で、取り出しまで数時間待機できます。最も要件に沿うストレージを選択します。';
    const { catalog } = parseContentFiles({
      ...configs,
      'content/questions/clf/questions.json': [
        question('one', { question: stem }),
        question('two', { question: stem.replace('一年', '1年') + ' ' }),
        question('three', { question: stem.replace('数時間', '半日') }),
      ],
    });
    const issues = inspectCoverage(catalog);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'error',
          message: expect.stringContaining('Exact duplicate'),
        }),
        expect.objectContaining({
          severity: 'warning',
          message: expect.stringContaining('Jaccard'),
        }),
      ]),
    );
    expect(formatCoverageReport(catalog)).toContain('| 問題 | 3 | 3 | 0 |');
  });

  it('discriminates all four diagram patterns and validates node, choice and solution references', () => {
    const base = {
      id: 'diagram',
      examIds: [clf.id],
      domain: 'D1',
      title: 'Architecture',
      difficulty: 'beginner',
      scenario: 'Example',
      prompt: 'Choose',
      altText: 'A diagram showing two nodes',
      groups: [],
      hints: [],
      explanation: 'Explanation',
      keyPoints: [],
      relatedServices: [],
      references: [reference],
      reviewStatus: 'draft',
      lastVerifiedAt: null,
      version: 1,
      nodes: [
        { id: 'n1', label: 'Origin', kind: 'service', x: 0, y: 0 },
        { id: 'n2', label: 'Target', kind: 'service', x: 1, y: 1 },
      ],
      edges: [{ from: 'n1', to: 'n2' }],
    };
    const choices = {
      options: [
        { id: 'a', label: 'Option A', description: 'A' },
        { id: 'b', label: 'Option B', description: 'B' },
      ],
      optionExplanations: { a: 'Reason A', b: 'Reason B' },
    };
    const variants = [
      {
        ...base,
        pattern: 'fill-in-blank',
        slots: [{ id: 'slot', label: 'Target', x: 1, y: 1 }],
        candidates: [{ id: 'a', label: 'A', category: 'database' }],
        validSolutions: [{ slot: 'a' }],
      },
      {
        ...base,
        ...choices,
        pattern: 'service-selection',
        targetNodeId: 'n2',
        validOptionIds: ['a'],
      },
      {
        ...base,
        pattern: 'data-flow',
        steps: [{ id: 'step', nodeId: 'n1', label: 'Start' }],
        validOrders: [['step']],
      },
      {
        ...base,
        ...choices,
        pattern: 'architecture-improvement',
        goal: 'Lower costs',
        correctOptionIds: ['a'],
        improvedNodes: base.nodes,
        improvedEdges: base.edges,
      },
    ];
    for (const variant of variants)
      expect(diagramProblemSchema.safeParse(variant).success, variant.pattern).toBe(true);
    expect(
      diagramProblemSchema.safeParse({ ...variants[0], validSolutions: [{ missing: 'a' }] })
        .success,
    ).toBe(false);
    expect(
      diagramProblemSchema.safeParse({ ...variants[1], targetNodeId: 'missing' }).success,
    ).toBe(false);
    expect(
      diagramProblemSchema.safeParse({ ...variants[2], validOrders: [['missing']] }).success,
    ).toBe(false);
    expect(
      diagramProblemSchema.safeParse({
        ...variants[3],
        improvedEdges: [{ from: 'n1', to: 'missing' }],
      }).success,
    ).toBe(false);
  });
});
