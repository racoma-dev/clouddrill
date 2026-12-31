import { DAY_MS, getDateKey } from './scheduling';

export const ratings = ['again', 'hard', 'good', 'easy'] as const;
export type ReviewRating = (typeof ratings)[number];

export interface RepetitionState {
  dueAt: number;
  intervalDays: number;
  goodStreak: number;
  againCount: number;
  lastReviewDate: string;
  lastReviewedAt: number;
}

/** 期限前に評価しても、間隔の8割以上が経過している場合だけ延長を認める。 */
export const EARLY_REVIEW_PROGRESS_THRESHOLD = 0.8;

export function scheduleReview(
  previous: RepetitionState | undefined,
  rating: ReviewRating,
  now: number,
  timeZone: string,
): RepetitionState {
  const lastReviewDate = getDateKey(now, timeZone);
  const againCount = previous?.lastReviewDate === lastReviewDate ? previous.againCount : 0;
  const interval = previous?.intervalDays ?? 0;
  const previousIntervalMs = Math.max(600_000, interval * DAY_MS);
  const elapsed = previous ? now - previous.lastReviewedAt : 0;
  const progress = previous ? elapsed / previousIntervalMs : 1;
  const earlyHold =
    !!previous &&
    now < previous.dueAt &&
    rating !== 'again' &&
    progress < EARLY_REVIEW_PROGRESS_THRESHOLD;
  const goodStreak =
    rating === 'good'
      ? earlyHold
        ? (previous?.goodStreak ?? 0)
        : (previous?.goodStreak ?? 0) + 1
      : 0;
  const nextDays = earlyHold
    ? interval
    : {
        again: againCount < 2 && getDateKey(now + 600_000, timeZone) === lastReviewDate ? 0 : 1,
        hard: Math.max(1, interval * 1.2),
        good:
          goodStreak === 1
            ? Math.max(1, interval * 2)
            : goodStreak === 2
              ? Math.max(3, interval * 2)
              : interval * 2,
        easy: Math.max(3, interval * 2.5),
      }[rating];
  const intervalDays = Math.min(180, Math.ceil(nextDays));
  return {
    intervalDays,
    dueAt: now + (intervalDays ? intervalDays * DAY_MS : 600_000),
    againCount: rating === 'again' && !intervalDays ? againCount + 1 : againCount,
    goodStreak,
    lastReviewedAt: now,
    lastReviewDate,
  };
}

export function explainReview(state: RepetitionState) {
  return state.intervalDays
    ? `次の復習は約 ${state.intervalDays} 日後です。`
    : '次の復習は 10 分後です。';
}

export interface ReviewQueueEntry {
  id: string;
  dueAt: number;
  intervalDays: number;
  lastIncorrectAt?: number | null;
}

export function buildReviewQueue<T extends ReviewQueueEntry>(
  entries: readonly T[],
  now: number,
  options: { dailyLimit?: number; reviewedToday?: number; oldestSlots?: number } = {},
) {
  const limit = Math.max(0, Math.floor((options.dailyLimit ?? 30) - (options.reviewedToday ?? 0)));
  const due = entries.filter((entry) => entry.dueAt <= now);
  const byOldest = (a: T, b: T) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : Number(a.id !== b.id));
  const overdue = (entry: T) =>
    (now - entry.dueAt) / Math.max(600_000, entry.intervalDays * DAY_MS);
  const oldest = [...due]
    .sort(byOldest)
    .slice(0, Math.min(limit, Math.max(0, options.oldestSlots ?? 1)));
  const reserved = new Set(oldest);
  const priority = due
    .filter((entry) => !reserved.has(entry))
    .sort(
      (a, b) =>
        overdue(b) - overdue(a) ||
        (b.lastIncorrectAt ?? -1) - (a.lastIncorrectAt ?? -1) ||
        byOldest(a, b),
    );
  return [...oldest, ...priority.slice(0, limit - oldest.length)];
}
