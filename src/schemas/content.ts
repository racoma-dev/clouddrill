import '../app/zod-config';
import { z } from 'zod';
import {
  count,
  documentDate,
  httpUrl,
  id,
  positive,
  sameKeys,
  text,
  unique,
  uniqueIds,
  version,
} from './primitives';

export const difficultySchema = z.enum(['beginner', 'standard', 'applied', 'practical']);
export const reviewStatusSchema = z.enum([
  'draft',
  'reviewed',
  'verified',
  'needs_revision',
  'archived',
]);
export const referenceSchema = z.object({ title: text, url: httpUrl });
const material = {
  id,
  references: z.array(referenceSchema).min(1),
  reviewStatus: reviewStatusSchema,
  lastVerifiedAt: documentDate.nullable(),
  version,
};
const verifiedDate = {
  message: 'Verified content requires lastVerifiedAt',
  path: ['lastVerifiedAt'],
};
const hasVerifiedDate = (value: { reviewStatus: string; lastVerifiedAt: string | null }) =>
  value.reviewStatus !== 'verified' || value.lastVerifiedAt !== null;

const examCode = z.string().regex(/^[A-Z][A-Z0-9]*-[A-Z][0-9]+$/);
const examDomain = z.object({
  id,
  code: text,
  name: text,
  shortName: text,
  weightPercent: positive.max(100),
  description: text,
});
const roadmapStage = z.object({
  id,
  order: positive,
  title: text,
  description: text,
  domainIds: unique(id).nonempty(),
  tags: unique(text),
  lessonIds: unique(id),
  targetQuestions: count,
});
export const examConfigSchema = z
  .object({
    id,
    code: examCode,
    name: text,
    shortName: text,
    level: text,
    version,
    durationMinutes: positive,
    questionCount: positive,
    scoredCount: positive,
    unscoredCount: count,
    domains: z.array(examDomain).min(1),
    scoring: z.object({
      scaledMin: count,
      scaledMax: positive,
      passingScore: positive,
      disclaimer: text,
    }),
    roadmap: z.array(roadmapStage).min(1),
    officialUrl: httpUrl,
    examGuideUrl: httpUrl,
    lastCheckedAt: documentDate,
  })
  .refine((exam) => exam.questionCount === exam.scoredCount + exam.unscoredCount, {
    message: 'Question total must match scored plus unscored',
    path: ['questionCount'],
  })
  .refine(
    ({ domains }) =>
      uniqueIds(domains) &&
      new Set(domains.map(({ code }) => code)).size === domains.length &&
      domains.reduce((sum, domain) => sum + domain.weightPercent, 0) === 100,
    { message: 'Domains must be unique and weights must total 100', path: ['domains'] },
  )
  .refine(
    ({ scoring: { scaledMin, scaledMax, passingScore } }) =>
      scaledMin < scaledMax && scaledMin <= passingScore && passingScore <= scaledMax,
    { message: 'Passing score must be inside the scoring range', path: ['scoring'] },
  )
  .refine(
    ({ roadmap, domains }) =>
      uniqueIds(roadmap) &&
      new Set(roadmap.map(({ order }) => order)).size === roadmap.length &&
      roadmap.every((stage) =>
        stage.domainIds.every((domain) => domains.some((entry) => entry.id === domain)),
      ),
    { message: 'Invalid stage order, stage ID or domain reference', path: ['roadmap'] },
  );

export const questionOptionSchema = z.object({ id, text });
export const questionSchema = z
  .object({
    ...material,
    examId: id,
    exam: examCode,
    domain: id,
    category: text,
    difficulty: difficultySchema,
    type: z.enum(['single', 'multiple']),
    question: text,
    scenario: z.string().trim().nullable(),
    requiredAnswers: positive,
    options: z.array(questionOptionSchema).min(2),
    correctAnswers: unique(id).min(1),
    explanation: text,
    optionExplanations: z.record(id, text),
    keyPoints: z.array(text),
    relatedServices: unique(id),
    tags: unique(text),
    deprecatedAt: documentDate.nullable().optional(),
  })
  .refine(hasVerifiedDate, verifiedDate)
  .superRefine((value, ctx) => {
    const optionIds = value.options.map((option) => option.id);
    if (
      !uniqueIds(value.options) ||
      new Set(value.options.map((option) => option.text.normalize('NFKC').toLowerCase())).size !==
        optionIds.length
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Options must have unique IDs and text',
      });
    }
    if (
      value.requiredAnswers !== value.correctAnswers.length ||
      (value.type === 'single' ? value.requiredAnswers !== 1 : value.requiredAnswers < 2) ||
      value.correctAnswers.some((answer) => !optionIds.includes(answer))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['correctAnswers'],
        message: 'Invalid answer count or option ID',
      });
    }
    if (!sameKeys(Object.keys(value.optionExplanations), optionIds)) {
      ctx.addIssue({
        code: 'custom',
        path: ['optionExplanations'],
        message: 'Explain every option exactly once',
      });
    }
  });

const examIds = unique(id).nonempty();
export const serviceEntrySchema = z
  .object({
    ...material,
    officialName: text,
    shortName: text,
    abbreviation: z.string().trim().nullable(),
    category: text,
    oneLiner: text,
    description: text,
    keyFeatures: z.array(text),
    useCases: z.array(text),
    typicalArchitecture: text,
    pricingModel: text,
    similarServices: unique(id),
    confusionPoints: z.array(text),
    clfFocus: text,
    saaFocus: text,
    relatedTerms: unique(text),
    examIds,
  })
  .refine(hasVerifiedDate, verifiedDate);

export const comparisonEntrySchema = z
  .object({
    ...material,
    title: text,
    category: text,
    examIds,
    serviceIds: unique(id).min(2),
    summary: text,
    axes: z.array(z.object({ id, label: text })).min(1),
    matrix: z.record(id, z.record(id, text)),
    bestFor: z.record(id, z.array(text)),
    notIdealFor: z.record(id, z.array(text)),
    examTips: z.array(text),
    scenarios: z.array(z.object({ requirement: text, recommendedServiceId: id, reason: text })),
    relatedTags: unique(text),
  })
  .refine(hasVerifiedDate, verifiedDate)
  .refine(
    (value) => {
      const axes = value.axes.map((axis) => axis.id);
      const completeMatrix =
        (sameKeys(Object.keys(value.matrix), axes) &&
          Object.values(value.matrix).every((row) =>
            sameKeys(Object.keys(row), value.serviceIds),
          )) ||
        (sameKeys(Object.keys(value.matrix), value.serviceIds) &&
          Object.values(value.matrix).every((row) => sameKeys(Object.keys(row), axes)));
      return (
        uniqueIds(value.axes) &&
        completeMatrix &&
        [value.bestFor, value.notIdealFor].every((record) =>
          sameKeys(Object.keys(record), value.serviceIds),
        ) &&
        value.scenarios.every((scenario) =>
          value.serviceIds.includes(scenario.recommendedServiceId),
        )
      );
    },
    { message: 'Comparison axes and service references must match the matrix and recommendations' },
  );

export const flashcardSchema = z
  .object({
    ...material,
    examId: id,
    domain: id,
    category: text,
    serviceId: id.optional(),
    abbreviation: text.optional(),
    front: text,
    questionPrompt: text,
    back: text,
    primaryUseCase: text,
    keyPoints: z.array(text),
    relatedServices: unique(id),
    confusableTerms: unique(text),
    tags: unique(text),
  })
  .refine(hasVerifiedDate, verifiedDate);

const diagramNode = z.object({
  id,
  label: text,
  sublabel: text.optional(),
  x: z.number(),
  y: z.number(),
  kind: text,
  slotId: id.optional(),
  highlight: z.boolean().optional(),
});
const diagramEdge = z.object({
  id: id.optional(),
  from: id,
  to: id,
  label: text.optional(),
  dashed: z.boolean().optional(),
});
const diagramGroup = z.object({
  id,
  label: text,
  nodeIds: unique(id).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  tone: text.optional(),
});
type Graph = { nodes: z.infer<typeof diagramNode>[]; edges: z.infer<typeof diagramEdge>[] };
function validGraph({ nodes, edges }: Graph) {
  const ids = new Set(nodes.map((node) => node.id));
  return ids.size === nodes.length && edges.every(({ from, to }) => ids.has(from) && ids.has(to));
}

export const miniLessonSchema = z
  .object({
    ...material,
    examId: id,
    domain: id,
    stageId: id,
    title: text,
    estimatedMinutes: positive,
    difficulty: difficultySchema,
    objectives: z.array(text),
    sections: z
      .array(
        z.object({
          heading: text,
          body: text,
          glossary: z.array(z.object({ term: text, meaning: text })).optional(),
        }),
      )
      .min(1),
    diagram: z
      .object({
        title: text,
        altText: text,
        nodes: z.array(diagramNode),
        edges: z.array(diagramEdge),
      })
      .refine(validGraph, 'Invalid diagram node IDs')
      .optional(),
    useCases: z.array(text),
    similarServiceNotes: z.array(text),
    examTips: z.array(text),
    checkQuestions: z
      .array(
        z
          .object({
            id,
            question: text,
            options: z.array(questionOptionSchema).min(2),
            correctAnswer: id,
            explanation: text,
          })
          .refine(
            (value) =>
              uniqueIds(value.options) &&
              value.options.some((option) => option.id === value.correctAnswer),
            'Invalid lesson check question options',
          ),
      )
      .refine(uniqueIds, 'Duplicate check question ID'),
    summary: z.array(text),
    relatedServices: unique(id),
  })
  .refine(hasVerifiedDate, verifiedDate);

const diagramFields = {
  ...material,
  examIds,
  domain: id,
  title: text,
  difficulty: difficultySchema,
  scenario: text,
  prompt: text,
  altText: text,
  nodes: z.array(diagramNode),
  edges: z.array(diagramEdge),
  groups: z.array(diagramGroup),
  hints: z.array(text),
  explanation: text,
  keyPoints: z.array(text),
  relatedServices: unique(id),
};
const diagramOptions = z
  .array(z.object({ id, label: text, description: text }))
  .min(2)
  .refine(uniqueIds);
export const diagramProblemSchema = z
  .discriminatedUnion('pattern', [
    z.object({
      ...diagramFields,
      pattern: z.literal('fill-in-blank'),
      slots: z
        .array(z.object({ id, label: text, x: z.number(), y: z.number() }))
        .min(1)
        .refine(uniqueIds),
      candidates: z
        .array(z.object({ id, label: text, category: text }))
        .min(1)
        .refine(uniqueIds),
      validSolutions: z.array(z.record(id, id)).min(1),
    }),
    z.object({
      ...diagramFields,
      pattern: z.literal('service-selection'),
      targetNodeId: id,
      options: diagramOptions,
      validOptionIds: unique(id).min(1),
      optionExplanations: z.record(id, text),
    }),
    z.object({
      ...diagramFields,
      pattern: z.literal('data-flow'),
      steps: z
        .array(z.object({ id, nodeId: id, label: text }))
        .min(1)
        .refine(uniqueIds),
      validOrders: z.array(unique(id)).min(1),
    }),
    z.object({
      ...diagramFields,
      pattern: z.literal('architecture-improvement'),
      goal: text,
      options: diagramOptions,
      correctOptionIds: unique(id).min(1),
      optionExplanations: z.record(id, text),
      improvedNodes: z.array(diagramNode),
      improvedEdges: z.array(diagramEdge),
    }),
  ])
  .refine(hasVerifiedDate, verifiedDate)
  .refine((value) => {
    if (
      !validGraph(value) ||
      !uniqueIds(value.groups) ||
      value.groups.some((group) =>
        group.nodeIds?.some((id) => !value.nodes.some((node) => node.id === id)),
      )
    ) {
      return false;
    }
    switch (value.pattern) {
      case 'fill-in-blank':
        return value.validSolutions.every(
          (solution) =>
            sameKeys(
              Object.keys(solution),
              value.slots.map((slot) => slot.id),
            ) &&
            Object.values(solution).every((id) =>
              value.candidates.some((candidate) => candidate.id === id),
            ),
        );
      case 'data-flow':
        return (
          value.steps.every((step) => value.nodes.some((node) => node.id === step.nodeId)) &&
          value.validOrders.every((order) =>
            sameKeys(
              order,
              value.steps.map((step) => step.id),
            ),
          )
        );
      case 'service-selection':
      case 'architecture-improvement': {
        const options = value.options.map((option) => option.id);
        const selected =
          value.pattern === 'service-selection' ? value.validOptionIds : value.correctOptionIds;
        return (
          selected.every((id) => options.includes(id)) &&
          sameKeys(Object.keys(value.optionExplanations), options) &&
          (value.pattern === 'service-selection'
            ? value.nodes.some((node) => node.id === value.targetNodeId)
            : validGraph({ nodes: value.improvedNodes, edges: value.improvedEdges }))
        );
      }
    }
  }, 'Invalid diagram references or solution');

export const contentSchemas = {
  exams: examConfigSchema,
  questions: questionSchema,
  services: serviceEntrySchema,
  comparisons: comparisonEntrySchema,
  flashcards: flashcardSchema,
  lessons: miniLessonSchema,
  architectures: diagramProblemSchema,
};
