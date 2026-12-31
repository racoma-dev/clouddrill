import { buildReviewQueue, type ReviewQueueEntry } from '@/domain/repetition';
import type { DatabaseRows } from '@/types/learning';

export const DAILY_REVIEW_LIMIT = 30;

export function summarizeReviewQueue<
  T extends ReviewQueueEntry & Pick<DatabaseRows['reviewSchedules'], 'questionId'>,
>(input: {
  schedules: readonly T[];
  activeQuestionIds: ReadonlySet<string>;
  now: number;
  reviewedToday: number;
  dailyLimit?: number;
}) {
  const dailyLimit = input.dailyLimit ?? DAILY_REVIEW_LIMIT;
  const active = input.schedules.filter((row) => input.activeQuestionIds.has(row.questionId));
  const due = active.filter((row) => row.dueAt <= input.now);
  const queue = buildReviewQueue(active, input.now, {
    dailyLimit,
    reviewedToday: input.reviewedToday,
  });
  const remainingSlots = Math.max(0, dailyLimit - input.reviewedToday);
  return {
    dailyLimit,
    reviewedToday: input.reviewedToday,
    remainingSlots,
    due,
    queue,
    carryover: Math.max(0, due.length - queue.length),
    upcoming: active.filter((row) => row.dueAt > input.now),
  };
}
