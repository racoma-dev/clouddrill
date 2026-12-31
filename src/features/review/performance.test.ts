import { describe, expect, it } from 'vitest';
import { analyzePerformance, formatAnswerTime, type PerformanceObservation } from './performance';
import { summarizeReviewQueue } from './logic';

function observation(
  id: string,
  questionId: string,
  answeredAt: number,
  correct: boolean,
  options: {
    domain?: string;
    difficulty?: string;
    services?: string[];
    tags?: string[];
    durationMs?: number;
  } = {},
): PerformanceObservation {
  return {
    id,
    answeredAt,
    durationMs: options.durationMs ?? 30_000,
    snapshot: {
      questionId,
      domain: options.domain ?? 'clf-d1',
      difficulty: (options.difficulty ?? 'standard') as PerformanceObservation['snapshot']['difficulty'],
      relatedServices: options.services ?? ['s3'],
      tags: options.tags ?? ['storage'],
      correct,
    },
  };
}

describe('analyzePerformance', () => {
  it('少ない回答数は参考値として扱い、苦手判定しない', () => {
    const rows = Array.from({ length: 4 }, (_, index) =>
      observation(`a-${index}`, `q-${index}`, index + 1, false),
    );
    const result = analyzePerformance(rows);
    expect(result.overall.enoughSamples).toBe(false);
    expect(result.overall.weak).toBe(false);
    expect(result.weakTopics).toEqual([]);
    const domain = result.domain[0]!;
    expect(domain.distinctQuestions).toBe(4);
    expect(domain.latestAccuracy).toBe(0);
    expect(domain.enoughSamples).toBe(false);
  });

  it('5問以上の回答がある項目だけ苦手と判定し、改善率と連続不正解を数える', () => {
    const rows: PerformanceObservation[] = [];
    // 5問: 4問は初回不正解→再回答で正解、1問は不正解のまま（直近正答率 80% なので苦手ではない）
    // 別分野（clf-d2）の5問はすべて不正解のまま。
    for (let index = 0; index < 5; index++) {
      rows.push(
        observation(`d1-a-${index}`, `d1-q-${index}`, 100 + index, false, {
          domain: 'clf-d1',
          durationMs: 20_000,
        }),
      );
      rows.push(
        observation(`d1-b-${index}`, `d1-q-${index}`, 200 + index, index !== 0, {
          domain: 'clf-d1',
          durationMs: 40_000,
        }),
      );
      rows.push(
        observation(`d2-a-${index}`, `d2-q-${index}`, 300 + index, false, {
          domain: 'clf-d2',
          services: ['ec2'],
          durationMs: 60_000,
        }),
      );
    }
    const result = analyzePerformance(rows, { minimumAnswers: 5, weakBelow: 0.65 });
    const d1 = result.domain.find((row) => row.id === 'clf-d1')!;
    expect(d1.answers).toBe(10);
    expect(d1.distinctQuestions).toBe(5);
    expect(d1.latestAccuracy).toBe(0.8);
    expect(d1.firstAccuracy).toBe(0);
    expect(d1.weak).toBe(false);
    expect(d1.reviewImprovementRate).toBe(0.8);
    expect(d1.reviewImprovementSamples).toBe(5);
    expect(d1.averageDurationMs).toBe(30_000);
    const d2 = result.domain.find((row) => row.id === 'clf-d2')!;
    expect(d2.latestAccuracy).toBe(0);
    expect(d2.weak).toBe(true);
    expect(d2.maxIncorrectStreak).toBe(1);
    expect(result.weakTopics.some((topic) => topic.id === 'clf-d2' && topic.kind === 'domain')).toBe(
      true,
    );
    expect(result.service.find((row) => row.id === 'ec2')?.weak).toBe(true);
    expect(result.difficulty[0]?.answers).toBe(15);
  });

  it('連続不正解の最大数と平均回答時間なしを扱う', () => {
    const rows = [
      observation('1', 'q1', 1, false),
      observation('2', 'q1', 2, false),
      observation('3', 'q1', 3, false),
      observation('4', 'q1', 4, true),
    ];
    const result = analyzePerformance(rows);
    expect(result.overall.maxIncorrectStreak).toBe(3);
    expect(result.overall.firstAccuracy).toBe(0);
    expect(result.overall.latestAccuracy).toBe(1);
    expect(analyzePerformance([]).overall.averageDurationMs).toBeNull();
    expect(formatAnswerTime(null)).toBe('データなし');
    expect(formatAnswerTime(45_000)).toBe('45秒');
    expect(formatAnswerTime(90_000)).toBe('1分30秒');
  });
});

describe('summarizeReviewQueue', () => {
  const schedules = Array.from({ length: 35 }, (_, index) => ({
    id: `s-${index}`,
    examId: 'clf-c02',
    questionId: `q-${index}`,
    dueAt: 1000 + index,
    intervalDays: 1,
    goodStreak: 0,
    againCount: 0,
    lastReviewDate: '2026-01-01',
    lastReviewedAt: 1000 + index,
    lastIncorrectAt: null,
  }));
  const active = new Set(schedules.map((row) => row.questionId));

  it('1日の上限30問と持ち越しを計算する', () => {
    const summary = summarizeReviewQueue({
      schedules,
      activeQuestionIds: active,
      now: 10_000,
      reviewedToday: 0,
      dailyLimit: 30,
    });
    expect(summary.queue).toHaveLength(30);
    expect(summary.carryover).toBe(5);
    expect(summary.remainingSlots).toBe(30);
    expect(summary.due).toHaveLength(35);
  });

  it('復習済みの分だけ今日の枠が減る', () => {
    const summary = summarizeReviewQueue({
      schedules,
      activeQuestionIds: active,
      now: 10_000,
      reviewedToday: 28,
      dailyLimit: 30,
    });
    expect(summary.queue).toHaveLength(2);
    expect(summary.carryover).toBe(33);
    expect(summary.remainingSlots).toBe(2);
  });

  it('監修済みでない問題はキューに含めない', () => {
    const onlyOne = new Set(['q-1']);
    const summary = summarizeReviewQueue({
      schedules,
      activeQuestionIds: onlyOne,
      now: 10_000,
      reviewedToday: 0,
    });
    expect(summary.queue.map((row) => row.questionId)).toEqual(['q-1']);
    expect(summary.carryover).toBe(0);
  });
});
