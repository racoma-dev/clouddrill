import clfConfig from '../../content/exams/clf-c02/exam-config.json';
import saaConfig from '../../content/exams/saa-c03/exam-config.json';
import { examConfigSchema } from '../../src/schemas/content';
import type { Flashcard, Question } from '../../src/types/content';

export const clf = examConfigSchema.parse(clfConfig);
export const saa = examConfigSchema.parse(saaConfig);
export const at = Date.parse('2026-03-09T12:00:00Z');
export const reference = { title: 'Fixture source', url: 'https://example.com/resource' };

export function question(id = 'q1', overrides: Partial<Question> = {}): Question {
  return {
    id,
    examId: clf.id,
    exam: clf.code,
    domain: 'clf-d1',
    category: 'sample',
    difficulty: 'standard',
    type: 'single',
    question: `Fixture question ${id}`,
    scenario: null,
    requiredAnswers: 1,
    options: [
      { id: 'a', text: 'Answer A' },
      { id: 'b', text: 'Answer B' },
      { id: 'c', text: 'Answer C' },
    ],
    correctAnswers: ['a'],
    explanation: 'Explanation',
    optionExplanations: { a: 'Correct', b: 'Reason B', c: 'Reason C' },
    keyPoints: ['Sample'],
    relatedServices: ['sample-service'],
    tags: ['sample'],
    references: [reference],
    reviewStatus: 'verified',
    lastVerifiedAt: '2026-03-01',
    version: 1,
    ...overrides,
  };
}

export function flashcard(overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id: 'card1',
    examId: clf.id,
    domain: 'clf-d1',
    category: 'basics',
    front: 'Front',
    questionPrompt: 'Prompt',
    back: 'Back',
    primaryUseCase: 'Example',
    keyPoints: [],
    relatedServices: [],
    confusableTerms: [],
    tags: [],
    references: [reference],
    reviewStatus: 'verified',
    lastVerifiedAt: '2026-03-01',
    version: 1,
    ...overrides,
  };
}
