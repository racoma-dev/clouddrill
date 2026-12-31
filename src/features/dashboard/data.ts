import { timeZone } from '@/app/learning';
import { getLevel } from '@/domain/achievements';
import { analyzeAnswers, timeSeries } from '@/domain/analytics';
import { buildReviewQueue } from '@/domain/repetition';
import { addDateDays, calculateStreak, getDateKey, DAY_MS } from '@/domain/scheduling';
import { learningTransaction } from '@/repositories/database';
import type { LearningContext } from '@/types/context';
import type { DatabaseRows } from '@/types/learning';
import { loadStudyContent, type StudyContent } from '../quiz/content';

export function readDashboardRows(context: LearningContext) {
  return learningTransaction(
    context,
    'r',
    [
      'answerHistories',
      'questionProgress',
      'reviewSchedules',
      'dailyStats',
      'xpTransactions',
      'mockExamResults',
      'examProfiles',
      'learningGoals',
      'userSettings',
    ],
    async (db) => {
      const { examId } = context;
      const of = <
        K extends
          | 'answerHistories'
          | 'questionProgress'
          | 'reviewSchedules'
          | 'dailyStats'
          | 'xpTransactions'
          | 'mockExamResults',
      >(
        table: K,
      ) => db.rows(table).where('examId').equals(examId).toArray();
      const [answers, progress, schedules, daily, xp, mocks, profile, goal] = await Promise.all([
        of('answerHistories'),
        of('questionProgress'),
        of('reviewSchedules'),
        of('dailyStats'),
        of('xpTransactions'),
        of('mockExamResults'),
        db.rows('examProfiles').get(examId),
        db.rows('learningGoals').get(examId),
      ]);
      return { answers, progress, schedules, daily, xp, mocks, profile, goal };
    },
  );
}

export type DashboardRows = Awaited<ReturnType<typeof readDashboardRows>>;

export async function loadDashboard(context: LearningContext) {
  const [content, rows] = await Promise.all([
    loadStudyContent(context),
    readDashboardRows(context),
  ]);
  return { content, rows, summary: summarize(content, rows, Date.now()) };
}

export function summarize(content: StudyContent, rows: DashboardRows, now: number) {
  // dailyStats の dateKey は端末のタイムゾーン基準で作られる。
  const today = getDateKey(now, timeZone);
  const questions = content.verified.questions;
  const ids = new Set(questions.map((question) => question.id));
  const progress = rows.progress.filter((row) => ids.has(row.questionId));
  const answered = new Set(progress.map((row) => row.questionId));
  const todayStat = rows.daily.find((row) => row.dateKey === today);
  const due = buildReviewQueue(
    rows.schedules.filter((row) => ids.has(row.questionId)),
    now,
    { reviewedToday: todayStat?.reviewCount },
  );
  const total = (key: keyof Pick<DatabaseRows['dailyStats'], 'durationMs' | 'answeredCount'>) =>
    rows.daily.reduce((sum, row) => sum + row[key], 0);
  const analysis = analyzeAnswers(rows.answers);
  const activeDays = rows.daily
    .filter((row) => row.durationMs || row.answeredCount || row.flashcardCount || row.lessonCount)
    .map((row) => row.dateKey);
  const domains = content.exam.domains.map((domain) => {
    const inDomain = questions.filter((question) => question.domain === domain.id);
    const stats = analysis.domain.find((entry) => entry.id === domain.id);
    return {
      id: domain.id,
      name: domain.name,
      shortName: domain.shortName,
      total: inDomain.length,
      answered: inDomain.filter((question) => answered.has(question.id)).length,
      accuracy: stats?.latestAccuracy ?? null,
      distinct: stats?.distinctQuestions ?? 0,
    };
  });
  const examDate = rows.goal?.examDate ?? null;
  return {
    today: {
      stat: todayStat,
      targetMinutes: rows.goal?.weekdayMinutes ?? 20,
      due: due.length,
      fresh: questions.length - answered.size,
    },
    daysLeft: examDate ? Math.round((Date.parse(examDate) - Date.parse(today)) / DAY_MS) : null,
    examDate,
    durationMs: total('durationMs'),
    answers: total('answeredCount'),
    questionCount: questions.length,
    answeredCount: answered.size,
    mastered: progress.filter((row) => row.mastered).length,
    firstAccuracy: analysis.overall?.firstAccuracy ?? null,
    latestAccuracy: analysis.overall?.latestAccuracy ?? null,
    streak: calculateStreak(activeDays, today),
    level: getLevel(rows.xp),
    domains,
    series: timeSeries(rows.daily, today, 30),
    heatmap: timeSeries(rows.daily, addDateDays(today, 0), 119),
    mocks: [...rows.mocks].sort((a, b) => a.submittedAt - b.submittedAt).slice(-10),
    weakServices: analysis.service
      .filter((entry) => entry.accuracy !== null && entry.accuracy < 1)
      .sort((a, b) => a.accuracy! - b.accuracy! || b.answers - a.answers)
      .slice(0, 5),
    hasData: rows.daily.length > 0 || rows.answers.length > 0,
  };
}
export type DashboardSummary = ReturnType<typeof summarize>;
