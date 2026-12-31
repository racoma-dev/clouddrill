import { addDateDays, DAY_MS, getDateKey, weekday } from '@/domain/scheduling';
import type { PlanInput } from '@/domain/learning-plan';
import type { StudyContent } from '@/features/quiz/content';
import { readStudyRecords } from '@/features/quiz/content';
import { timeZone } from '@/app/learning';

export interface PlanSettings {
  examDate: string | null;
  weekdayMinutes: number;
  weekendMinutes: number;
  studyDays: number[];
  targetAccuracy: number;
}

export type PlanStudyRecords = Awaited<ReturnType<typeof readStudyRecords>>;

export function buildPlanInput(input: {
  content: StudyContent;
  records: PlanStudyRecords;
  settings: PlanSettings;
  today: string;
}): PlanInput {
  const { content, records, settings, today } = input;
  const activeIds = new Set(content.verified.questions.map((question) => question.id));
  const progress = new Map(
    records.progress.filter((row) => activeIds.has(row.questionId)).map((row) => [row.questionId, row]),
  );
  const domains = content.exam.domains.map((domain) => {
    const questions = content.verified.questions.filter((question) => question.domain === domain.id);
    const answered = questions.filter((question) => progress.has(question.id));
    const correct = answered.filter((question) => progress.get(question.id)?.lastCorrect).length;
    return {
      id: domain.id,
      mastery: answered.length ? correct / answered.length : null,
      remainingQuestions: questions.filter((question) => !progress.has(question.id)).length,
    };
  });
  const reviews = records.schedules
    .filter((row) => activeIds.has(row.questionId))
    .map((row) => ({ id: row.questionId, dueDate: getDateKey(row.dueAt, timeZone) }));
  const completedLessons = new Set(records.profile?.completedLessonIds ?? []);
  const lessons = content.verified.lessons
    .filter((lesson) => !completedLessons.has(lesson.id))
    .map((lesson) => ({ id: lesson.id, estimatedMinutes: lesson.estimatedMinutes }));
  return {
    today,
    examDate: settings.examDate,
    weekdayMinutes: settings.weekdayMinutes,
    weekendMinutes: settings.weekendMinutes,
    studyDays: settings.studyDays,
    domains,
    reviews,
    lessons,
  };
}

export function daysUntilExam(examDate: string | null, today: string): number | null {
  if (!examDate) return null;
  return Math.round((Date.parse(examDate) - Date.parse(today)) / DAY_MS);
}

export function nextStudyDays(
  settings: Pick<PlanSettings, 'studyDays'>,
  fromDate: string,
  count: number,
): string[] {
  const days: string[] = [];
  let cursor = fromDate;
  for (let index = 0; index < 366 && days.length < count; index++) {
    if (settings.studyDays.length === 0 || settings.studyDays.includes(weekday(cursor))) {
      days.push(cursor);
    }
    cursor = addDateDays(cursor, 1);
  }
  return days;
}

/** 受験日までの残り日数に応じた、模試を受ける目安の日付。 */
export function recommendedMockDates(settings: Pick<PlanSettings, 'examDate' | 'studyDays'>, today: string) {
  if (!settings.examDate || settings.examDate <= today) {
    const target = addDateDays(today, 6);
    return [{ dateKey: target >= (settings.examDate ?? '9999-12-31') ? today : target, reason: '1週間の学習の区切りに現在地を確認' }];
  }
  const days = daysUntilExam(settings.examDate, today) ?? 0;
  if (days <= 1) {
    return [{ dateKey: addDateDays(settings.examDate, -1), reason: '受験前日の最終確認（新しい問題は解かない）' }];
  }
  const candidates = Array.from(
    new Set([
      Math.max(1, Math.min(days - 1, Math.floor(days / 2))),
      Math.max(1, Math.min(days - 1, days - 7)),
      Math.max(1, Math.min(days - 1, days - 1)),
    ]),
  ).sort((a, b) => a - b);
  return candidates.map((offset, index) => {
    const dateKey = addDateDays(today, offset);
    const adjusted = settings.studyDays.includes(weekday(dateKey))
      ? dateKey
      : nextStudyDays(settings, dateKey, 1)[0] ?? dateKey;
    return {
      dateKey: adjusted,
      reason:
        index === candidates.length - 1
          ? '受験直前の総仕上げ'
          : offset >= days * 0.4 && offset <= days * 0.6
            ? '学習の中間地点で実力を確認'
            : '問題形式と時間配分に慣れる',
    };
  }).filter(
    (item, index, list) =>
      item.dateKey <= (settings.examDate ?? item.dateKey) &&
      list.findIndex((other) => other.dateKey === item.dateKey) === index,
  );
}
