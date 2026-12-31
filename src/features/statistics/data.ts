import { timeZone } from '@/app/learning';
import { timeSeries, weekdayTrends } from '@/domain/analytics';
import { addDateDays, calculateStreak, getDateKey, weekday } from '@/domain/scheduling';
import { learningTransaction } from '@/repositories/database';
import { loadStudyContent } from '@/features/quiz/content';
import type { LearningContext } from '@/types/context';
import type { AnswerSnapshot, DatabaseRows } from '@/types/learning';
import { analyzePerformance } from '@/features/review/performance';

export const PERIODS = [
  { id: 'today', label: '今日' },
  { id: 'week', label: '今週' },
  { id: 'month', label: '今月' },
  { id: '7d', label: '直近7日' },
  { id: '30d', label: '直近30日' },
  { id: '90d', label: '直近90日' },
  { id: 'all', label: '全期間' },
] as const;

export type PeriodId = (typeof PERIODS)[number]['id'];

export function periodBounds(period: PeriodId, today: string): { from: string | null; to: string } {
  switch (period) {
    case 'today':
      return { from: today, to: today };
    case 'week': {
      const daysFromMonday = (weekday(today) + 6) % 7;
      return { from: addDateDays(today, -daysFromMonday), to: today };
    }
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case '7d':
      return { from: addDateDays(today, -6), to: today };
    case '30d':
      return { from: addDateDays(today, -29), to: today };
    case '90d':
      return { from: addDateDays(today, -89), to: today };
    case 'all':
      return { from: null, to: today };
  }
}

function hasActivity(row: DatabaseRows['dailyStats']) {
  return (
    row.durationMs > 0 ||
    row.answeredCount > 0 ||
    row.reviewCount > 0 ||
    row.flashcardCount > 0 ||
    row.lessonCount > 0 ||
    row.mockCount > 0
  );
}

export function loadStatisticsData(context: LearningContext) {
  return Promise.all([
    loadStudyContent(context),
    learningTransaction(
      context,
      'r',
      ['answerHistories', 'dailyStats', 'mockExamResults', 'learningGoals', 'studySessions'],
      async (db) => {
        const { examId } = context;
        const [answers, daily, mocks, goal, sessions] = await Promise.all([
          db.rows('answerHistories').where('examId').equals(examId).toArray(),
          db.rows('dailyStats').where('examId').equals(examId).toArray(),
          db.rows('mockExamResults').where('examId').equals(examId).toArray(),
          db.rows('learningGoals').get(examId),
          db.rows('studySessions').where('examId').equals(examId).toArray(),
        ]);
        return { answers, daily, mocks, goal, sessions };
      },
    ),
  ]).then(([content, rows]) => {
    const now = Date.now();
    return { content, rows, now, today: getDateKey(now, timeZone) };
  });
}

export type StatisticsData = Awaited<ReturnType<typeof loadStatisticsData>>;

export type StatisticsSummary = ReturnType<typeof summarizeStatistics>;

export function summarizeStatistics(data: StatisticsData, period: PeriodId) {
  const bounds = periodBounds(period, data.today);
  const inRange = (dateKey: string) =>
    (!bounds.from || dateKey >= bounds.from) && dateKey <= bounds.to;
  const allActiveDays = data.rows.daily.filter(hasActivity).map((row) => row.dateKey);
  const daily = data.rows.daily.filter((row) => inRange(row.dateKey)).sort((a, b) => (a.dateKey < b.dateKey ? -1 : Number(a.dateKey !== b.dateKey)));
  const answers = data.rows.answers.filter((row) => inRange(row.dateKey));
  const mocks = data.rows.mocks
    .filter((row) => inRange(getDateKey(row.submittedAt, timeZone)))
    .sort((a, b) => a.submittedAt - b.submittedAt);
  const activeQuestionIds = new Set(data.content.verified.questions.map((question) => question.id));
  const observations = answers
    .filter((row) => activeQuestionIds.has(row.questionId))
    .map((row) => ({
      id: row.id,
      answeredAt: row.answeredAt,
      durationMs: row.durationMs,
      snapshot: row.snapshot,
    }));
  const performance = analyzePerformance(observations, { activeQuestionIds });

  const sum = <K extends 'durationMs' | 'answeredCount' | 'correctCount' | 'mockCount' | 'reviewCount'>(
    rows: readonly DatabaseRows['dailyStats'][],
    key: K,
  ) => rows.reduce((total, row) => total + row[key], 0);
  const activeDaysInPeriod = daily.filter(hasActivity);
  const periodDurationMs = sum(daily, 'durationMs');
  const periodAnswered = sum(daily, 'answeredCount');
  const periodCorrect = sum(daily, 'correctCount');
  const cumulativeDurationMs = sum(data.rows.daily, 'durationMs');
  const cumulativeAnswers = sum(data.rows.daily, 'answeredCount');
  const learnedQuestionIds = new Set(
    data.rows.answers
      .filter((row) => activeQuestionIds.has(row.questionId))
      .map((row) => row.questionId),
  );

  const byQuestion = new Map<
    string,
    { answeredAt: number; correct: boolean; snapshot: AnswerSnapshot; durationMs: number }[]
  >();
  for (const row of [...answers].sort((a, b) => a.answeredAt - b.answeredAt)) {
    if (!activeQuestionIds.has(row.questionId)) continue;
    const list = byQuestion.get(row.questionId) ?? [];
    list.push({ answeredAt: row.answeredAt, correct: row.snapshot.correct, snapshot: row.snapshot, durationMs: row.durationMs });
    byQuestion.set(row.questionId, list);
  }
  let firstCorrect = 0;
  let firstTotal = 0;
  let reviewCorrect = 0;
  let reviewTotal = 0;
  for (const list of byQuestion.values()) {
    const [first, ...rest] = list;
    if (!first) continue;
    firstTotal++;
    if (first.correct) firstCorrect++;
    for (const row of rest) {
      reviewTotal++;
      if (row.correct) reviewCorrect++;
    }
  }

  const weekdays = weekdayTrends(daily);
  const chartDays =
    period === 'all'
      ? daily.filter(hasActivity).map((row) => ({
          dateKey: row.dateKey,
          durationMs: row.durationMs,
          answeredCount: row.answeredCount,
        }))
      : (() => {
          const from = bounds.from ?? data.today;
          const rows = new Map(daily.map((row) => [row.dateKey, row]));
          const days = [];
          for (let date = from; date <= bounds.to; date = addDateDays(date, 1)) {
            const row = rows.get(date);
            days.push({
              dateKey: date,
              durationMs: row?.durationMs ?? 0,
              answeredCount: row?.answeredCount ?? 0,
            });
          }
          return days;
        })();

  return {
    period,
    bounds,
    daily,
    answers,
    mocks,
    observations,
    performance,
    cumulativeDurationMs,
    cumulativeAnswers,
    learnedQuestions: learnedQuestionIds.size,
    periodDurationMs,
    periodAnswered,
    periodCorrect,
    periodAccuracy: periodAnswered ? periodCorrect / periodAnswered : null,
    periodActiveDays: activeDaysInPeriod.length,
    averageDurationPerActiveDay: activeDaysInPeriod.length
      ? periodDurationMs / activeDaysInPeriod.length
      : null,
    averageAnsweredPerActiveDay: activeDaysInPeriod.length
      ? periodAnswered / activeDaysInPeriod.length
      : null,
    firstAccuracy: firstTotal ? firstCorrect / firstTotal : null,
    reviewAccuracy: reviewTotal ? reviewCorrect / reviewTotal : null,
    firstTotal,
    reviewTotal,
    streak: calculateStreak(allActiveDays, data.today),
    weekdays,
    chartDays,
    series: timeSeries(
      daily,
      data.today,
      period === 'today' ? 1 : period === 'week' ? 7 : period === 'month' ? new Date(`${data.today}T00:00:00Z`).getUTCDate() : period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : Math.max(1, daily.length),
    ),
    goal: data.rows.goal ?? null,
    hasPeriodActivity:
      activeDaysInPeriod.length > 0 || answers.length > 0 || mocks.length > 0,
  };
}
