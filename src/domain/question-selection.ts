import type { Difficulty, ExamConfig, Question } from '../types/content';
import { seededRandom, shuffle } from './random';

export const questionModes = [
  'random',
  'domain',
  'service',
  'difficulty',
  'unanswered',
  'wrong',
  'bookmarked',
  'weak',
  'due-review',
  'confusable-services',
  'timed',
] as const;
export type QuestionMode = (typeof questionModes)[number];

interface PracticeFilters {
  domainIds?: readonly string[];
  serviceIds?: readonly string[];
  difficulty?: Difficulty;
  progress?: ReadonlyMap<
    string,
    { attempts: number; lastCorrect: boolean; lastAnsweredAt: number }
  >;
  bookmarkedIds?: ReadonlySet<string>;
  weakDomains?: ReadonlySet<string>;
  weakTags?: ReadonlySet<string>;
  dueQuestionIds?: readonly string[];
  excludedIds?: ReadonlySet<string>;
}

function verifiedPool(
  questions: readonly Question[],
  examId: string,
  excluded?: ReadonlySet<string>,
) {
  const seen = new Set(excluded);
  return questions
    .filter((question) => {
      if (
        question.examId !== examId ||
        question.reviewStatus !== 'verified' ||
        seen.has(question.id)
      )
        return false;
      seen.add(question.id);
      return true;
    })
    .sort((a, b) => (a.id < b.id ? -1 : Number(a.id !== b.id)));
}

export function selectPracticeQuestions(
  questions: readonly Question[],
  input: PracticeFilters & { mode: QuestionMode; examId: string; limit: number; seed: number },
) {
  const dueOrder = new Map(input.dueQuestionIds?.map((id, index) => [id, index]));
  const eligible = verifiedPool(questions, input.examId, input.excludedIds).filter((question) => {
    const progress = input.progress?.get(question.id);
    switch (input.mode) {
      case 'random':
      case 'timed':
        return true;
      case 'domain':
        return input.domainIds?.includes(question.domain);
      case 'service':
      case 'confusable-services':
        return question.relatedServices.some((id) => input.serviceIds?.includes(id));
      case 'difficulty':
        return question.difficulty === input.difficulty;
      case 'unanswered':
        return !progress?.attempts;
      case 'wrong':
        return progress?.lastCorrect === false;
      case 'bookmarked':
        return input.bookmarkedIds?.has(question.id);
      case 'weak':
        return (
          input.weakDomains?.has(question.domain) ||
          question.tags.some((tag) => input.weakTags?.has(tag))
        );
      case 'due-review':
        return dueOrder.has(question.id);
    }
  });
  const ordered =
    input.mode === 'due-review'
      ? eligible.sort((a, b) => dueOrder.get(a.id)! - dueOrder.get(b.id)!)
      : shuffle(eligible, input.seed);
  return ordered.slice(0, Math.max(0, input.limit));
}

export function allocateByRemainder(
  total: number,
  domains: readonly { id: string; weightPercent: number }[],
) {
  const weights = domains.reduce((sum, domain) => sum + domain.weightPercent, 0);
  if (weights <= 0 || !Number.isSafeInteger(total) || total < 0)
    throw new RangeError('Invalid allocation');
  const shares = domains.map(({ id, weightPercent }, index) => {
    const numerator = total * weightPercent;
    return { id, base: Math.floor(numerator / weights), remainder: numerator % weights, index };
  });
  let remaining = total - shares.reduce((sum, share) => sum + share.base, 0);
  shares.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const share of shares) {
    if (remaining <= 0) break;
    share.base++;
    remaining--;
  }
  return new Map(shares.map(({ id, base }) => [id, base]));
}

export type MockKind = 'official' | 'domain' | 'weak';

export function selectMockQuestions(
  questions: readonly Question[],
  exam: ExamConfig,
  input: Pick<PracticeFilters, 'progress' | 'excludedIds' | 'weakDomains' | 'weakTags'> & {
    seed: number;
    kind?: MockKind;
    domainId?: string;
  },
) {
  const kind = input.kind ?? 'official';
  const official = kind === 'official';
  const expected = official ? exam.questionCount : 20;
  const activeDomains = new Set(exam.domains.map((domain) => domain.id));
  const pool = shuffle(verifiedPool(questions, exam.id, input.excludedIds), input.seed).filter(
    (question) =>
      activeDomains.has(question.domain) &&
      (kind !== 'domain' || question.domain === input.domainId),
  );
  const priority = (question: Question) => {
    const history = input.progress?.get(question.id);
    const weak =
      input.weakDomains?.has(question.domain) ||
      question.tags.some((tag) => input.weakTags?.has(tag));
    return (
      (kind === 'weak' && (weak || history?.lastCorrect === false) ? -2 : 0) +
      (history?.attempts ? 1 : 0)
    );
  };
  pool.sort(
    (a, b) =>
      priority(a) - priority(b) ||
      (input.progress?.get(a.id)?.lastAnsweredAt ?? 0) -
        (input.progress?.get(b.id)?.lastAnsweredAt ?? 0),
  );

  let selected: Question[];
  const quotas = official ? allocateByRemainder(expected, exam.domains) : undefined;
  if (quotas) {
    selected = exam.domains.flatMap(({ id }) =>
      pool.filter((question) => question.domain === id).slice(0, quotas.get(id)),
    );
    const picked = new Set(selected.map((question) => question.id));
    selected.push(
      ...pool.filter((question) => !picked.has(question.id)).slice(0, expected - selected.length),
    );
  } else {
    selected = pool.slice(0, expected);
  }

  // Preserve the domain allocation when an alternative form is available within a selected domain.
  if (selected.length > 1 && selected.every((question) => question.type === selected[0]?.type)) {
    const alternate =
      pool.find(
        (question) =>
          question.type !== selected[0]?.type &&
          selected.some((pick) => pick.domain === question.domain),
      ) ?? pool.find((question) => question.type !== selected[0]?.type);
    if (alternate) {
      const sameDomain = selected.findLastIndex((question) => question.domain === alternate.domain);
      selected[sameDomain < 0 ? selected.length - 1 : sameDomain] = alternate;
    }
  }

  const order = shuffle(selected, input.seed ^ 0x1b873593);
  const scoredCount = official
    ? Math.max(
        order.length ? 1 : 0,
        Math.round((order.length * exam.scoredCount) / exam.questionCount),
      )
    : order.length;
  const next = seededRandom(input.seed ^ 0x6d2b79f5);
  const scoringOrder = shuffle(order, Math.floor(next() * 2 ** 32));
  const scoredQuotas = official ? allocateByRemainder(scoredCount, exam.domains) : undefined;
  const scored = new Set(
    scoredQuotas
      ? exam.domains.flatMap(({ id }) =>
          scoringOrder
            .filter((question) => question.domain === id)
            .slice(0, scoredQuotas.get(id))
            .map((question) => question.id),
        )
      : order.map(({ id }) => id),
  );
  for (const question of scoringOrder) {
    if (scored.size >= scoredCount) break;
    scored.add(question.id);
  }
  const minutes = official
    ? exam.durationMinutes
    : Math.ceil((exam.durationMinutes * expected) / (exam.questionCount * 10)) * 10;
  return {
    kind,
    expected,
    shortened: order.length < expected,
    durationMs: minutes * 60_000,
    items: order.map((question) => ({
      question,
      scored: scored.has(question.id),
      optionOrder: shuffle(question.options, Math.floor(next() * 2 ** 32)).map(({ id }) => id),
    })),
  };
}
