import { addDateDays, weekday } from './scheduling';

export interface PlanInput {
  today: string;
  examDate: string | null;
  weekdayMinutes: number;
  weekendMinutes: number;
  studyDays?: readonly number[];
  domains: readonly { id: string; mastery: number | null; remainingQuestions: number }[];
  reviews: readonly { id: string; dueDate: string }[];
  lessons?: readonly { id: string; estimatedMinutes: number }[];
  mocks?: readonly { id: string; estimatedMinutes: number }[];
}

export function generateLearningPlan(input: PlanInput) {
  const plannedThrough = input.examDate
    ? addDateDays(input.examDate, -1)
    : addDateDays(input.today, 6);
  const days = [];
  const domainQueue = [...input.domains]
    .sort(
      (a, b) =>
        (a.mastery ?? 0.5) - (b.mastery ?? 0.5) || (a.id < b.id ? -1 : Number(a.id !== b.id)),
    )
    .map((domain) => ({ ...domain }));
  const reviews = [...new Map(input.reviews.map((review) => [review.id, review])).values()].sort(
    (a, b) => (a.dueDate < b.dueDate ? -1 : Number(a.dueDate !== b.dueDate)),
  );
  const tasks = [
    ...(input.lessons ?? []).map((task) => ({ ...task, kind: 'lesson' as const })),
    ...(input.mocks ?? []).map((task) => ({ ...task, kind: 'mock' as const })),
  ];
  let reviewIndex = 0;
  const reviewLimit = reviews.findIndex((review) => review.dueDate > plannedThrough);
  const dueByEnd = reviewLimit < 0 ? reviews.length : reviewLimit;
  let capacity = 0;
  const requiredMinutes =
    dueByEnd +
    domainQueue.reduce((sum, domain) => sum + domain.remainingQuestions * 2, 0) +
    tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);

  for (let date = input.today; date <= plannedThrough; date = addDateDays(date, 1)) {
    const day = weekday(date);
    const minutes =
      !input.studyDays || input.studyDays.includes(day)
        ? Math.max(
            0,
            Math.floor(day === 0 || day === 6 ? input.weekendMinutes : input.weekdayMinutes),
          )
        : 0;
    capacity += minutes;
    let remaining = minutes;
    const reviewIds: string[] = [];
    while (remaining > 0 && reviewIndex < dueByEnd && reviews[reviewIndex]!.dueDate <= date) {
      reviewIds.push(reviews[reviewIndex++]!.id);
      remaining--;
    }
    const scheduledTasks = tasks.filter((task) => {
      if (task.estimatedMinutes > remaining) return false;
      // Fit longer uninterrupted sessions before assigning two-minute question slots.
      remaining -= task.estimatedMinutes;
      return true;
    });
    for (const task of scheduledTasks) tasks.splice(tasks.indexOf(task), 1);
    const practice = domainQueue.flatMap((domain) => {
      const questions = Math.min(domain.remainingQuestions, Math.floor(remaining / 2));
      domain.remainingQuestions -= questions;
      remaining -= questions * 2;
      return questions ? [{ domainId: domain.id, questions }] : [];
    });
    days.push({
      dateKey: date,
      capacityMinutes: minutes,
      plannedMinutes: minutes - remaining,
      reviewIds,
      practice,
      lessonIds: scheduledTasks.filter((task) => task.kind === 'lesson').map((task) => task.id),
      mockIds: scheduledTasks.filter((task) => task.kind === 'mock').map((task) => task.id),
    });
  }
  const gapMinutes =
    dueByEnd -
    reviewIndex +
    domainQueue.reduce((sum, domain) => sum + domain.remainingQuestions * 2, 0) +
    tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
  return {
    days,
    requiredMinutes,
    capacityMinutes: capacity,
    gapMinutes,
    warning: gapMinutes > 0 ? `予定期間内に約 ${gapMinutes} 分の学習が残ります。` : null,
  };
}

export function recalculateLearningPlan(
  previous: ReturnType<typeof generateLearningPlan>,
  input: PlanInput,
) {
  const next = generateLearningPlan(input);
  return {
    ...next,
    days: [...previous.days.filter((day) => day.dateKey < input.today), ...next.days],
  };
}
