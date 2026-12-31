import { shuffle } from './random';
import type { Question } from '../types/content';

export function shuffleOptions(question: Question, seed: number) {
  return shuffle(question.options, seed);
}

export function isExactAnswer(correct: readonly string[], selected: readonly string[]) {
  return (
    correct.length > 0 &&
    selected.length === correct.length &&
    new Set(selected).size === selected.length &&
    selected.every((id) => correct.includes(id))
  );
}

export function createAnswerSnapshot(
  question: Question,
  selected: readonly string[],
  optionOrder: readonly string[] = question.options.map((option) => option.id),
) {
  const byId = new Map(question.options.map((option) => [option.id, option]));
  if (
    optionOrder.length !== byId.size ||
    new Set(optionOrder).size !== byId.size ||
    optionOrder.some((id) => !byId.has(id))
  ) {
    throw new Error('Invalid option order');
  }
  if (
    selected.some((id) => !byId.has(id)) ||
    new Set(selected).size !== selected.length ||
    selected.length > question.requiredAnswers
  ) {
    throw new Error('Invalid selection');
  }
  return {
    questionId: question.id,
    questionVersion: question.version,
    domain: question.domain,
    difficulty: question.difficulty,
    type: question.type,
    requiredAnswers: question.requiredAnswers,
    question: question.question,
    scenario: question.scenario,
    options: optionOrder.map((id) => ({ ...byId.get(id)! })),
    correctAnswers: [...question.correctAnswers],
    selectedAnswers: [...selected],
    explanation: question.explanation,
    optionExplanations: { ...question.optionExplanations },
    relatedServices: [...question.relatedServices],
    tags: [...question.tags],
    correct: isExactAnswer(question.correctAnswers, selected),
  };
}

export const evaluationLabel = 'CloudDrill 独自評価';

export function aggregateResults(
  kind: 'diagnosis' | 'practice' | 'mock',
  items: readonly {
    answer: Pick<ReturnType<typeof createAnswerSnapshot>, 'correct' | 'domain' | 'selectedAnswers'>;
    scored?: boolean;
  }[],
) {
  const counts = { total: 0, correct: 0, unanswered: 0 };
  const domains = new Map<string, typeof counts>();
  for (const { answer, scored } of items) {
    if (scored === false) continue;
    const domain = domains.get(answer.domain) ?? { total: 0, correct: 0, unanswered: 0 };
    domains.set(answer.domain, domain);
    for (const row of [counts, domain]) {
      row.total++;
      row.correct += Number(answer.correct);
      row.unanswered += Number(answer.selectedAnswers.length === 0);
    }
  }
  const includeRate = (row: typeof counts) => ({
    ...row,
    accuracy: row.total ? row.correct / row.total : null,
  });
  return {
    kind,
    label: evaluationLabel,
    ...includeRate(counts),
    unscored: items.length - counts.total,
    domains: Object.fromEntries(Array.from(domains, ([domain, row]) => [domain, includeRate(row)])),
  };
}
