import { addDateDays, weekday } from './scheduling';
import type { AnswerSnapshot } from '../types/learning';

export interface AnswerObservation {
  id: string;
  answeredAt: number;
  dateKey: string;
  snapshot: AnswerSnapshot;
}

export function analyzeAnswers(
  observations: readonly AnswerObservation[],
  options: {
    activeQuestionIds?: ReadonlySet<string>;
    minimumAnswers?: number;
    weakBelow?: number;
  } = {},
) {
  const buckets = new Map<string, Map<string, AnswerObservation[]>>();
  const ordered = [...observations].sort(
    (a, b) => a.answeredAt - b.answeredAt || (a.id < b.id ? -1 : Number(a.id !== b.id)),
  );
  for (const answer of ordered) {
    const { questionId, domain, difficulty, relatedServices, tags } = answer.snapshot;
    if (options.activeQuestionIds && !options.activeQuestionIds.has(questionId)) continue;
    const entries = {
      overall: ['all'],
      domain: [domain],
      difficulty: [difficulty],
      service: relatedServices,
      tag: tags,
    };
    for (const [dimension, keys] of Object.entries(entries)) {
      const groups = buckets.get(dimension) ?? new Map<string, AnswerObservation[]>();
      buckets.set(dimension, groups);
      for (const key of new Set(keys)) {
        const answers = groups.get(key) ?? [];
        groups.set(key, answers);
        answers.push(answer);
      }
    }
  }
  const accuracy = (answers: readonly AnswerObservation[]) =>
    answers.length
      ? answers.filter(({ snapshot }) => snapshot.correct).length / answers.length
      : null;
  const breakdown = (dimension: string) =>
    Array.from(buckets.get(dimension) ?? [], ([id, answers]) => {
      const first = new Map<string, AnswerObservation>();
      const latest = new Map<string, AnswerObservation>();
      for (const answer of answers) {
        const question = answer.snapshot.questionId;
        if (!first.has(question)) first.set(question, answer);
        latest.set(question, answer);
      }
      const latestAccuracy = accuracy([...latest.values()]);
      return {
        id,
        answers: answers.length,
        distinctQuestions: latest.size,
        accuracy: accuracy(answers),
        firstAccuracy: accuracy([...first.values()]),
        latestAccuracy,
        weak:
          latest.size >= Math.max(1, options.minimumAnswers ?? 5) &&
          latestAccuracy !== null &&
          latestAccuracy < (options.weakBelow ?? 0.65),
      };
    });
  const domain = breakdown('domain');
  const service = breakdown('service');
  const tag = breakdown('tag');
  return {
    overall: breakdown('overall')[0] ?? null,
    domain,
    service,
    difficulty: breakdown('difficulty'),
    tag,
    weakTopics: (
      [
        ['domain', domain],
        ['service', service],
        ['tag', tag],
      ] as const
    )
      .flatMap(([kind, entries]) =>
        entries.filter((entry) => entry.weak).map((entry) => ({ kind, ...entry })),
      )
      .sort(
        (a, b) =>
          a.latestAccuracy! - b.latestAccuracy! || b.distinctQuestions - a.distinctQuestions,
      ),
  };
}

interface DailyObservation {
  dateKey: string;
  durationMs: number;
  answeredCount: number;
  correctCount: number;
}

export function timeSeries(rows: readonly DailyObservation[], endDate: string, days = 30) {
  const totals = new Map<string, DailyObservation>();
  for (const row of rows) {
    const total = totals.get(row.dateKey);
    totals.set(
      row.dateKey,
      total
        ? {
            dateKey: row.dateKey,
            durationMs: total.durationMs + row.durationMs,
            answeredCount: total.answeredCount + row.answeredCount,
            correctCount: total.correctCount + row.correctCount,
          }
        : row,
    );
  }
  return Array.from({ length: days }, (_, index) => {
    const dateKey = addDateDays(endDate, index + 1 - days);
    const value = totals.get(dateKey) ?? {
      dateKey,
      durationMs: 0,
      answeredCount: 0,
      correctCount: 0,
    };
    return {
      ...value,
      accuracy: value.answeredCount ? value.correctCount / value.answeredCount : null,
      heatmapValue: value.durationMs || value.answeredCount,
    };
  });
}

export function weekdayTrends(rows: readonly DailyObservation[]) {
  return Array.from({ length: 7 }, (_, day) => {
    const matching = rows.filter((row) => weekday(row.dateKey) === day);
    const total = matching.reduce(
      (sum, row) => ({
        durationMs: sum.durationMs + row.durationMs,
        answered: sum.answered + row.answeredCount,
        correct: sum.correct + row.correctCount,
      }),
      { durationMs: 0, answered: 0, correct: 0 },
    );
    return {
      weekday: day,
      days: matching.length,
      ...total,
      accuracy: total.answered ? total.correct / total.answered : null,
    };
  });
}
