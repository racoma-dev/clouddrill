import { describe, expect, it } from 'vitest';
import {
  awardXp,
  earnedBadges,
  generateDailyMissions,
  getLevel,
} from '../../src/domain/achievements';
import { analyzeAnswers, timeSeries, weekdayTrends } from '../../src/domain/analytics';
import { generateLearningPlan, recalculateLearningPlan } from '../../src/domain/learning-plan';
import { getMockTime } from '../../src/domain/mock-exam';
import {
  allocateByRemainder,
  selectMockQuestions,
  selectPracticeQuestions,
} from '../../src/domain/question-selection';
import type { QuestionMode } from '../../src/domain/question-selection';
import { buildReviewQueue, explainReview, scheduleReview } from '../../src/domain/repetition';
import {
  addDateDays,
  calculateStreak,
  calculateStudyTime,
  DAY_MS,
  getDateKey,
} from '../../src/domain/scheduling';
import {
  aggregateResults,
  createAnswerSnapshot,
  isExactAnswer,
  shuffleOptions,
} from '../../src/domain/scoring';
import type { XpTransaction } from '../../src/types/learning';
import { at, clf, question, saa } from './fixtures';

describe('scoring and selection', () => {
  it('preserves IDs, grades exact unordered sets, and retains historical display data', () => {
    const q = question('multi', {
      type: 'multiple',
      requiredAnswers: 2,
      correctAnswers: ['a', 'c'],
    });
    const order = shuffleOptions(q, 713).map((option) => option.id);
    expect(shuffleOptions(q, 713).map((option) => option.id)).toEqual(order);
    expect([...order].sort()).toEqual(['a', 'b', 'c']);
    expect(isExactAnswer(q.correctAnswers, ['c', 'a'])).toBe(true);
    for (const selected of [[], ['a'], ['a', 'b'], ['a', 'a'], ['a', 'c', 'b']]) {
      expect(isExactAnswer(q.correctAnswers, selected)).toBe(false);
    }
    const snapshot = createAnswerSnapshot(q, ['c', 'a'], order);
    q.options[0]!.text = 'Changed';
    expect(snapshot.options.find((option) => option.id === 'a')?.text).toBe('Answer A');
    expect(() => createAnswerSnapshot(q, ['id-missing'])).toThrow();
    const unscored = createAnswerSnapshot(q, []);
    const result = aggregateResults('mock', [
      { answer: snapshot },
      { answer: unscored, scored: false },
    ]);
    expect(result).toMatchObject({
      label: 'CloudDrill 独自評価',
      accuracy: 1,
      total: 1,
      unscored: 1,
    });
    expect(aggregateResults('diagnosis', [{ answer: unscored }]).unanswered).toBe(1);
    expect(aggregateResults('practice', []).accuracy).toBeNull();
  });

  it('filters all practice modes and keeps the queue order and qualification boundary', () => {
    const first = question('a', { difficulty: 'beginner', tags: ['weak-tag'] });
    const second = question('b', { domain: 'clf-d2', relatedServices: ['other'] });
    const questions = [
      first,
      second,
      question('draft', { reviewStatus: 'draft' }),
      first,
      question('saa', { examId: saa.id }),
      question('excluded'),
    ];
    const parameters = {
      examId: clf.id,
      limit: 20,
      seed: 20,
      excludedIds: new Set(['excluded']),
      domainIds: ['clf-d2'],
      serviceIds: ['sample-service'],
      difficulty: 'beginner' as const,
      progress: new Map([['a', { lastCorrect: false, attempts: 1, lastAnsweredAt: at }]]),
      bookmarkedIds: new Set(['b']),
      weakTags: new Set(['weak-tag']),
      dueQuestionIds: ['b', 'a', 'draft'],
    };
    const expected: Record<QuestionMode, string[]> = {
      random: ['a', 'b'],
      timed: ['a', 'b'],
      domain: ['b'],
      service: ['a'],
      difficulty: ['a'],
      unanswered: ['b'],
      wrong: ['a'],
      bookmarked: ['b'],
      weak: ['a'],
      'due-review': ['b', 'a'],
      'confusable-services': ['a'],
    };
    for (const [mode, ids] of Object.entries(expected)) {
      const selected = selectPracticeQuestions(questions, {
        ...parameters,
        mode: mode as QuestionMode,
      }).map(({ id }) => id);
      expect(ids.length === 2 && mode !== 'due-review' ? selected.sort() : selected, mode).toEqual(
        ids,
      );
    }
  });

  it('allocates full official exams, uses 50 scored items and returns shortfalls without duplicates', () => {
    const pool = clf.domains.flatMap((domain) =>
      Array.from({ length: 32 }, (_, index) =>
        question(`${domain.id}-${index}`, {
          domain: domain.id,
          ...(index === 0
            ? { type: 'multiple', requiredAnswers: 2, correctAnswers: ['a', 'c'] }
            : {}),
        }),
      ),
    );
    const selected = selectMockQuestions(pool, clf, { seed: 20 });
    expect(selected.items).toHaveLength(65);
    expect(selected.items.filter(({ scored }) => scored)).toHaveLength(50);
    expect(selected.shortened).toBe(false);
    expect(new Set(selected.items.map(({ question }) => question.type)).size).toBe(2);
    expect(new Set(selected.items.map(({ question }) => question.id)).size).toBe(65);
    const target = allocateByRemainder(65, clf.domains);
    for (const domain of clf.domains) {
      expect(selected.items.filter(({ question }) => question.domain === domain.id)).toHaveLength(
        target.get(domain.id)!,
      );
    }
    const scoredTargets = allocateByRemainder(50, clf.domains);
    for (const domain of clf.domains) {
      expect(
        selected.items.filter((item) => item.scored && item.question.domain === domain.id),
      ).toHaveLength(scoredTargets.get(domain.id)!);
    }
    expect(selectMockQuestions([], saa, { seed: 1, kind: 'weak' }).durationMs).toBe(40 * 60_000);
    const few = selectMockQuestions(
      [pool[0]!, pool[0]!, question('archived', { reviewStatus: 'archived' })],
      clf,
      { seed: 3 },
    );
    expect(few).toMatchObject({ shortened: true, expected: 65, items: [{ scored: true }] });
    const mini = selectMockQuestions(pool, clf, { seed: 20, kind: 'domain', domainId: 'clf-d1' });
    expect(mini.durationMs).toBe(30 * 60_000);
    expect(mini.items.every(({ scored, question }) => scored && question.domain === 'clf-d1')).toBe(
      true,
    );
  });
});

describe('time and repetition', () => {
  it('uses wall deadline and does not add time when the clock rolls back', () => {
    const session = { endsAt: at + 60_000, lastObservedAt: at + 25_000, submittedAt: null };
    expect(getMockTime(session, at - 1)).toMatchObject({
      remainingMs: 35_000,
      clockRollback: true,
      expired: false,
    });
    expect(getMockTime(session, session.endsAt)).toMatchObject({ remainingMs: 0, expired: true });
  });

  it('counts only visible active time split at local midnight', () => {
    const midnight = Date.parse('2024-02-28T15:00:00Z');
    const result = calculateStudyTime(
      [
        { at: midnight - 10_000, kind: 'activity' },
        { at: midnight + 5_000, kind: 'activity' },
        { at: midnight + 10_000, kind: 'hidden' },
        { at: midnight + 20_000, kind: 'activity' },
        { at: midnight + 100_000, kind: 'visible' },
        { at: midnight + 110_000, kind: 'activity' },
      ],
      midnight + 300_000,
      'Asia/Tokyo',
    );
    expect(result).toEqual({
      durationMs: 80_000,
      byDate: { '2024-02-28': 10_000, '2024-02-29': 70_000 },
    });
    expect(getDateKey(midnight, 'Pacific/Honolulu')).toBe('2024-02-28');
    expect(getDateKey(Date.parse('2026-03-08T07:00:00Z'), 'America/New_York')).toBe('2026-03-08');
    expect(addDateDays('2024-02-29', 1)).toBe('2024-03-01');
    expect(calculateStreak(['2024-12-31', '2025-01-01', '2025-01-02'], '2025-01-03')).toEqual({
      current: 3,
      longest: 3,
    });
  });

  it('applies SRS multipliers, two same-day retries and the 180-day cap', () => {
    const first = scheduleReview(undefined, 'good', at, 'UTC');
    const second = scheduleReview(first, 'good', first.dueAt, 'UTC');
    const third = scheduleReview(second, 'good', second.dueAt, 'UTC');
    expect([first.intervalDays, second.intervalDays, third.intervalDays]).toEqual([1, 3, 6]);
    expect(scheduleReview(second, 'hard', second.dueAt, 'UTC').intervalDays).toBe(4);
    expect(scheduleReview(undefined, 'easy', at, 'UTC').intervalDays).toBe(3);
    expect(
      scheduleReview({ ...second, intervalDays: 170 }, 'easy', second.dueAt, 'UTC').intervalDays,
    ).toBe(180);
    const a = scheduleReview(undefined, 'again', at, 'UTC');
    const b = scheduleReview(a, 'again', a.dueAt, 'UTC');
    const c = scheduleReview(b, 'again', b.dueAt, 'UTC');
    expect([a.dueAt - at, b.dueAt - a.dueAt, c.dueAt - b.dueAt]).toEqual([
      600_000,
      600_000,
      DAY_MS,
    ]);
    expect(explainReview(c)).toContain('1 日後');
    expect(scheduleReview(c, 'again', c.dueAt, 'UTC').intervalDays).toBe(0);
  });

  it('does not inflate intervals when good is rated every minute before the due date', () => {
    let state = scheduleReview(undefined, 'good', at, 'UTC');
    expect(state.intervalDays).toBe(1);
    for (let index = 0; index < 7; index += 1) {
      state = scheduleReview(state, 'good', state.lastReviewedAt + 60_000, 'UTC');
      expect(state.intervalDays).toBe(1);
    }
    expect(state.intervalDays).toBeLessThan(3);
    expect(state.intervalDays).toBe(1);
    const earlyHard = scheduleReview(
      { ...state, intervalDays: 10, dueAt: at + DAY_MS * 10 },
      'hard',
      state.lastReviewedAt + 60_000,
      'UTC',
    );
    expect(earlyHard.intervalDays).toBe(10);
    expect(
      scheduleReview({ ...state, intervalDays: 10, dueAt: at + DAY_MS * 10 }, 'easy', state.lastReviewedAt + 60_000, 'UTC')
        .intervalDays,
    ).toBe(10);
  });

  it('reserves oldest due work without exceeding the daily budget', () => {
    const entries = [
      { id: 'future', dueAt: at + 1, intervalDays: 0 },
      { id: 'oldest', dueAt: at - DAY_MS * 4, intervalDays: 180 },
      { id: 'high', dueAt: at - DAY_MS, intervalDays: 1 },
      { id: 'wrong', dueAt: at - DAY_MS, intervalDays: 1, lastIncorrectAt: at - 100 },
    ];
    expect(
      buildReviewQueue(entries, at, { dailyLimit: 3, reviewedToday: 1 }).map(({ id }) => id),
    ).toEqual(['oldest', 'wrong']);
    expect(buildReviewQueue(entries, at, { reviewedToday: 30 })).toEqual([]);
  });
});

describe('progress metrics', () => {
  it('requires enough distinct questions and calculates first versus latest accuracy', () => {
    const observations = Array.from({ length: 5 }, (_, index) => {
      const q = question('q' + index);
      return [
        {
          id: q.id,
          answeredAt: at,
          dateKey: '2026-03-09',
          snapshot: createAnswerSnapshot(q, ['a']),
        },
        {
          id: q.id + '-retry',
          answeredAt: at + 1,
          dateKey: '2026-03-09',
          snapshot: createAnswerSnapshot(q, ['b']),
        },
      ];
    }).flat();
    const result = analyzeAnswers(observations);
    expect(result.domain[0]).toMatchObject({ firstAccuracy: 1, latestAccuracy: 0, weak: true });
    expect(analyzeAnswers(observations, { activeQuestionIds: new Set(['q0']) }).weakTopics).toEqual(
      [],
    );
    const rows = [{ dateKey: '2026-03-09', durationMs: 120, answeredCount: 2, correctCount: 1 }];
    const series = timeSeries(rows, '2026-03-09');
    expect(series).toHaveLength(30);
    expect(series.at(-1)).toMatchObject({ accuracy: 0.5, heatmapValue: 120 });
    expect(series[0]?.accuracy).toBeNull();
    expect(weekdayTrends(series)[1]).toMatchObject({ answered: 2, accuracy: 0.5 });
  });

  it('makes XP grants idempotent and honors the cooldown, daily limit and per-mock limit', () => {
    const ledger: XpTransaction[] = [];
    const event = {
      eventId: 'a',
      subjectId: 'q1',
      examId: clf.id,
      at,
      dateKey: '2026-03-09',
      kind: 'correct' as const,
    };
    ledger.push(awardXp(event, ledger)!);
    expect(ledger[0]?.amount).toBe(20);
    expect(awardXp(event, ledger)).toBeUndefined();
    expect(awardXp({ ...event, eventId: 'b' }, ledger)).toBeUndefined();
    for (const [index, eventId] of ['b', 'c', 'd'].entries()) {
      ledger.push(awardXp({ ...event, eventId, at: at + (index + 1) * 1_800_000 }, ledger)!);
    }
    expect(ledger.map(({ amount }) => amount)).toEqual([20, 10, 10, 10]);
    expect(awardXp({ ...event, eventId: 'e', at: at + 120 * 60_000 }, ledger)).toBeUndefined();
    const mock = { ...event, kind: 'mock' as const, subjectId: 'mock-1' };
    ledger.push(awardXp(mock, ledger)!);
    expect(awardXp({ ...mock, eventId: 'different' }, ledger)).toBeUndefined();
    expect(getLevel([])).toMatchObject({ level: 1, title: 'Cloud Beginner' });
    expect(getLevel([{ amount: 20000 }])).toMatchObject({ level: 50, title: 'Cloud Master' });
    expect(
      earnedBadges({
        answers: 200,
        correct: 200,
        streak: 30,
        reviews: 30,
        mocks: 5,
        stages: 5,
        missions: 7,
      }).length,
    ).toBeGreaterThanOrEqual(14);
    expect(generateDailyMissions(event.dateKey, clf.id)).toHaveLength(3);
    expect(generateDailyMissions(event.dateKey, clf.id)).toEqual(
      generateDailyMissions(event.dateKey, clf.id),
    );
  });

  it('prioritizes weak domains and recalculates only the remaining days when behind', () => {
    const input = {
      today: '2024-12-30',
      examDate: '2025-01-02',
      weekdayMinutes: 4,
      weekendMinutes: 8,
      reviews: [{ id: 'review', dueDate: '2024-12-30' }],
      domains: [
        { id: 'strong', mastery: 0.9, remainingQuestions: 3 },
        { id: 'weak', mastery: 0.4, remainingQuestions: 4 },
      ],
    };
    const plan = generateLearningPlan(input);
    expect(plan.days[0]).toMatchObject({
      reviewIds: ['review'],
      practice: [{ domainId: 'weak', questions: 1 }],
    });
    expect(plan.gapMinutes).toBeGreaterThan(0);
    const newPlan = recalculateLearningPlan(plan, {
      ...input,
      today: '2024-12-31',
      weekdayMinutes: 20,
    });
    expect(newPlan.days[0]).toEqual(plan.days[0]);
    expect(newPlan.gapMinutes).toBe(0);
  });
});
