import type { AnswerSnapshot } from '@/types/learning';

export const MINIMUM_ANSWERS_FOR_JUDGEMENT = 5;
export const WEAK_ACCURACY_THRESHOLD = 0.65;

export type PerformanceSnapshot = Pick<
  AnswerSnapshot,
  'questionId' | 'domain' | 'difficulty' | 'relatedServices' | 'tags' | 'correct'
>;

export interface PerformanceObservation {
  id: string;
  answeredAt: number;
  snapshot: PerformanceSnapshot;
  durationMs?: number;
}

export interface PerformanceRow {
  id: string;
  answers: number;
  distinctQuestions: number;
  accuracy: number | null;
  firstAccuracy: number | null;
  latestAccuracy: number | null;
  averageDurationMs: number | null;
  maxIncorrectStreak: number;
  reviewImprovementRate: number | null;
  reviewImprovementSamples: number;
  weak: boolean;
  enoughSamples: boolean;
}

export type WeakTopicKind = 'domain' | 'service' | 'tag';
export type WeakTopic = PerformanceRow & { kind: WeakTopicKind };

export interface PerformanceAnalysis {
  overall: PerformanceRow;
  domain: PerformanceRow[];
  service: PerformanceRow[];
  difficulty: PerformanceRow[];
  tag: PerformanceRow[];
  weakTopics: WeakTopic[];
}

type Dimension = 'domain' | 'difficulty' | 'service' | 'tag';

function ratio(correct: number, total: number) {
  return total ? correct / total : null;
}

function summarize(
  id: string,
  observations: readonly PerformanceObservation[],
  minimumAnswers: number,
  weakBelow: number,
): PerformanceRow {
  const byQuestion = new Map<string, PerformanceObservation[]>();
  for (const observation of observations) {
    const list = byQuestion.get(observation.snapshot.questionId) ?? [];
    list.push(observation);
    byQuestion.set(observation.snapshot.questionId, list);
  }
  let durationTotal = 0;
  let maxIncorrectStreak = 0;
  let firstCorrect = 0;
  let latestCorrect = 0;
  let improveSamples = 0;
  let improved = 0;
  for (const list of byQuestion.values()) {
    const first = list[0]!;
    const latest = list[list.length - 1]!;
    if (first.snapshot.correct) firstCorrect++;
    if (latest.snapshot.correct) latestCorrect++;
    if (list.length >= 2 && !first.snapshot.correct) {
      improveSamples++;
      if (latest.snapshot.correct) improved++;
    }
    let streak = 0;
    for (const observation of list) {
      durationTotal += observation.durationMs ?? 0;
      if (observation.snapshot.correct) {
        streak = 0;
      } else {
        streak++;
        maxIncorrectStreak = Math.max(maxIncorrectStreak, streak);
      }
    }
  }
  const answers = observations.length;
  const distinctQuestions = byQuestion.size;
  const correct = observations.filter((observation) => observation.snapshot.correct).length;
  const accuracy = ratio(correct, answers);
  const firstAccuracy = ratio(firstCorrect, distinctQuestions);
  const latestAccuracy = ratio(latestCorrect, distinctQuestions);
  const enoughSamples = distinctQuestions >= minimumAnswers;
  return {
    id,
    answers,
    distinctQuestions,
    accuracy,
    firstAccuracy,
    latestAccuracy,
    averageDurationMs: answers ? durationTotal / answers : null,
    maxIncorrectStreak,
    reviewImprovementRate: improveSamples ? improved / improveSamples : null,
    reviewImprovementSamples: improveSamples,
    enoughSamples,
    weak:
      enoughSamples &&
      latestAccuracy !== null &&
      latestAccuracy < weakBelow,
  };
}

/**
 * 解答履歴から、分野・サービス・難易度・タグ別の指標を求める。
 * 回答した問題数が少ない項目は「参考値」として扱い、苦手判定には使わない。
 */
export function analyzePerformance(
  observations: readonly PerformanceObservation[],
  options: {
    activeQuestionIds?: ReadonlySet<string>;
    minimumAnswers?: number;
    weakBelow?: number;
  } = {},
): PerformanceAnalysis {
  const minimumAnswers = options.minimumAnswers ?? MINIMUM_ANSWERS_FOR_JUDGEMENT;
  const weakBelow = options.weakBelow ?? WEAK_ACCURACY_THRESHOLD;
  const ordered = [...observations]
    .filter((row) => !options.activeQuestionIds || options.activeQuestionIds.has(row.snapshot.questionId))
    .sort(
      (a, b) => a.answeredAt - b.answeredAt || (a.id < b.id ? -1 : Number(a.id !== b.id)),
    );

  const groups: Record<Dimension, Map<string, PerformanceObservation[]>> = {
    domain: new Map(),
    difficulty: new Map(),
    service: new Map(),
    tag: new Map(),
  };
  for (const observation of ordered) {
    const { domain, difficulty, relatedServices, tags } = observation.snapshot;
    const keys: Record<Dimension, readonly string[]> = {
      domain: [domain],
      difficulty: [difficulty],
      service: relatedServices,
      tag: tags,
    };
    for (const dimension of Object.keys(keys) as Dimension[]) {
      const bucket = groups[dimension];
      for (const key of new Set(keys[dimension])) {
        const list = bucket.get(key) ?? [];
        list.push(observation);
        bucket.set(key, list);
      }
    }
  }

  const rowsFor = (dimension: Dimension) =>
    Array.from(groups[dimension], ([id, rows]) =>
      summarize(id, rows, minimumAnswers, weakBelow),
    );

  const domain = rowsFor('domain');
  const service = rowsFor('service');
  const difficulty = rowsFor('difficulty');
  const tag = rowsFor('tag');
  const weakTopics: WeakTopic[] = (
    [
      ['domain', domain],
      ['service', service],
      ['tag', tag],
    ] as const
  )
    .flatMap(([kind, rows]) =>
      rows.filter((row) => row.weak).map((row) => ({ kind, ...row })),
    )
    .sort(
      (a, b) =>
        a.latestAccuracy! - b.latestAccuracy! || b.distinctQuestions - a.distinctQuestions,
    );

  return {
    overall: summarize('all', ordered, minimumAnswers, weakBelow),
    domain,
    service,
    difficulty,
    tag,
    weakTopics,
  };
}

export function formatAnswerTime(ms: number | null) {
  if (ms === null) return 'データなし';
  const seconds = ms / 1000;
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}秒`;
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  return `${minutes}分${remainder}秒`;
}
