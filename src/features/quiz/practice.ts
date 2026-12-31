import { z } from 'zod';
import { localSessionKey, readLocal, timeZone, writeLocal } from '@/app/learning';
import { finalizeAnswer, isContentUnavailableError } from '@/repositories/learning';
import { completeStudySession } from '@/repositories/study';
import {
  allocateByRemainder,
  selectPracticeQuestions,
  type QuestionMode,
} from '@/domain/question-selection';
import { shuffle } from '@/domain/random';
import type { StudyEvent } from '@/domain/scheduling';
import { createAnswerSnapshot } from '@/domain/scoring';
import { ratings, type ReviewRating } from '@/domain/repetition';
import { answerSnapshotSchema } from '@/schemas/database';
import { questionSchema } from '@/schemas/content';
import type { Question, Difficulty, ExamConfig } from '@/types/content';
import type { LearningContext } from '@/types/context';
import type { AnswerSnapshot } from '@/types/learning';
import { asSelectable, toOriginals } from './content';

export const MODE_LABELS: Record<QuestionMode, string> = {
  random: 'ランダム',
  domain: '分野別',
  service: 'サービス別',
  difficulty: '難易度別',
  unanswered: '未回答',
  wrong: '間違えた問題',
  bookmarked: 'ブックマーク',
  weak: '苦手',
  'due-review': '復習期限',
  'confusable-services': '混同サービス特訓',
  timed: '時間制限付き',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: '入門',
  standard: '標準',
  applied: '応用',
  practical: '実践',
};

export type PracticeItem = {
  question: Question;
  optionOrder: string[];
  selected: string[];
  flagged: boolean;
  /** 回答を確定すると入る。 */
  answer?: {
    snapshot: AnswerSnapshot;
    answeredAt: number;
    durationMs: number;
    rating?: ReviewRating;
    reviewCompleted: boolean;
    /** 学習データへの書き込みが済んだか。プレビューでは常に false。 */
    saved: boolean;
  };
};

export type PracticeSession = {
  id: string;
  kind: 'practice' | 'diagnosis';
  examId: string;
  title: string;
  preview: boolean;
  feedback: 'instant' | 'end';
  startedAt: number;
  endsAt: number | null;
  finishedAt: number | null;
  index: number;
  dueIds: string[];
  events: StudyEvent[];
  items: PracticeItem[];
};

export function createSession(input: {
  examId: string;
  questions: readonly Question[];
  title: string;
  preview: boolean;
  feedback: 'instant' | 'end';
  kind?: 'practice' | 'diagnosis';
  minutes?: number | null;
  dueIds?: string[];
  now?: number;
  seed?: number;
}): PracticeSession {
  const now = input.now ?? Date.now();
  const seed = input.seed ?? now % 2 ** 31;
  return {
    id: `${input.kind ?? 'practice'}-${now.toString(36)}`,
    kind: input.kind ?? 'practice',
    examId: input.examId,
    title: input.title,
    preview: input.preview,
    feedback: input.feedback,
    startedAt: now,
    endsAt: input.minutes ? now + input.minutes * 60_000 : null,
    finishedAt: null,
    index: 0,
    dueIds: input.dueIds ?? [],
    events: [{ at: now, kind: 'activity' }],
    items: input.questions.map((question, index) => ({
      question,
      optionOrder: shuffle(question.options, seed + index).map(({ id }) => id),
      selected: [],
      flagged: false,
    })),
  };
}

export function selectQuestions(
  questions: readonly Question[],
  preview: boolean,
  input: Parameters<typeof selectPracticeQuestions>[1],
) {
  const picked = selectPracticeQuestions(preview ? asSelectable(questions) : questions, input);
  return toOriginals(picked, questions);
}

/** 初回診断用。各分野からできるだけ均等に選ぶ。 */
export function selectDiagnosis(
  questions: readonly Question[],
  exam: ExamConfig,
  seed: number,
  total = 16,
) {
  const quotas = allocateByRemainder(
    total,
    exam.domains.map(({ id }) => ({ id, weightPercent: 1 })),
  );
  const pool = shuffle(questions, seed);
  return shuffle(
    exam.domains.flatMap(({ id }) =>
      pool.filter((question) => question.domain === id).slice(0, quotas.get(id)),
    ),
    seed + 1,
  );
}

const practiceItemSchema = z.object({
  question: questionSchema,
  optionOrder: z.array(z.string()),
  selected: z.array(z.string()),
  flagged: z.boolean(),
  answer: z
    .object({
      snapshot: answerSnapshotSchema,
      answeredAt: z.number(),
      durationMs: z.number().nonnegative(),
      rating: z.enum(ratings).optional(),
      reviewCompleted: z.boolean(),
      saved: z.boolean(),
    })
    .optional(),
});

const practiceSessionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['practice', 'diagnosis']),
  examId: z.string().min(1),
  title: z.string(),
  preview: z.boolean(),
  feedback: z.enum(['instant', 'end']),
  startedAt: z.number(),
  endsAt: z.number().nullable(),
  finishedAt: z.number().nullable(),
  index: z.number().int().nonnegative(),
  dueIds: z.array(z.string()),
  events: z.array(z.object({ at: z.number(), kind: z.enum(['activity', 'visible', 'hidden']) })),
  items: z.array(practiceItemSchema),
});

export function parsePracticeSession(raw: unknown): PracticeSession | null {
  const parsed = practiceSessionSchema.safeParse(raw);
  return parsed.success ? (parsed.data as PracticeSession) : null;
}

export const sessionKey = (context: LearningContext) => localSessionKey('practice', context);
export const loadSession = (context: LearningContext) => {
  const key = sessionKey(context);
  const raw = readLocal<unknown>(key);
  if (raw === null) return null;
  const session = parsePracticeSession(raw);
  if (!session) {
    writeLocal(key, null);
    return null;
  }
  return session;
};
export const storeSession = (context: LearningContext, session: PracticeSession | null) =>
  writeLocal(sessionKey(context), session);

export function answerItem(session: PracticeSession, index: number, now: number): PracticeSession {
  const item = session.items[index]!;
  if (item.answer || item.selected.length !== item.question.requiredAnswers) return session;
  const previousAt = session.items.reduce(
    (latest, entry) => Math.max(latest, entry.answer?.answeredAt ?? 0),
    session.startedAt,
  );
  return updateItem(session, index, {
    answer: {
      snapshot: createAnswerSnapshot(item.question, item.selected, item.optionOrder),
      answeredAt: now,
      durationMs: Math.min(now - previousAt, 600_000),
      reviewCompleted: session.dueIds.includes(item.question.id),
      saved: false,
    },
  });
}

export function updateItem(
  session: PracticeSession,
  index: number,
  patch: Partial<PracticeItem>,
): PracticeSession {
  return {
    ...session,
    items: session.items.map((item, at) => (at === index ? { ...item, ...patch } : item)),
  };
}

/**
 * 確定済みで未保存の回答を書き込む。自己評価は回答と同時にしか記録できないため、
 * 即時解説では評価するか次へ進むまで書き込みを待つ。同じ回答は二重に記録されない。
 */
export async function commitAnswer(
  context: LearningContext,
  session: PracticeSession,
  index: number,
): Promise<PracticeSession> {
  const item = session.items[index];
  if (!item?.answer || item.answer.saved || session.preview) return session;
  const { answeredAt, durationMs, rating, reviewCompleted, snapshot } = item.answer;
  await finalizeAnswer(context, {
    eventId: `${session.id}:${item.question.id}`,
    sessionId: session.id,
    question: item.question,
    selectedAnswers: snapshot.selectedAnswers,
    optionOrder: item.optionOrder,
    answeredAt,
    durationMs,
    timeZone,
    rating,
    reviewCompleted,
  });
  return updateItem(session, index, { answer: { ...item.answer, saved: true } });
}

export class SessionFinishError extends Error {
  readonly unsavedCount: number;
  readonly cause: unknown;

  constructor(message: string, unsavedCount: number, cause: unknown) {
    super(message);
    this.name = 'SessionFinishError';
    this.unsavedCount = unsavedCount;
    this.cause = cause;
  }
}

export function countUnsavedAnswers(session: PracticeSession) {
  if (session.preview) return 0;
  return session.items.filter((item) => item.answer && !item.answer.saved).length;
}

function finishErrorMessage(cause: unknown) {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return detail || '保存処理でエラーが発生しました。';
}

export async function finishSession(context: LearningContext, session: PracticeSession) {
  const now = Math.max(Date.now(), session.startedAt);
  let next = session;
  for (let index = 0; index < next.items.length; index++) {
    try {
      next = await commitAnswer(context, next, index);
    } catch (error) {
      // 教材が更新・廃止された問題だけは保存できないものとして残りを続行する。
      if (isContentUnavailableError(error)) {
        console.warn(error);
        continue;
      }
      const unsavedCount = countUnsavedAnswers(next);
      throw new SessionFinishError(
        `回答を保存できませんでした（未保存 ${unsavedCount} 件）: ${finishErrorMessage(error)}`,
        unsavedCount,
        error,
      );
    }
  }
  if (!next.preview) {
    try {
      await completeStudySession(context, {
        sessionId: next.id,
        kind: next.kind,
        startedAt: next.startedAt,
        endedAt: now,
        events: next.events,
        timeZone,
        questionIds: next.items.filter((item) => item.answer).map((item) => item.question.id),
      });
    } catch (error) {
      const unsavedCount = countUnsavedAnswers(next);
      throw new SessionFinishError(
        `学習セッションを保存できませんでした（未保存 ${unsavedCount} 件）: ${finishErrorMessage(error)}`,
        unsavedCount,
        error,
      );
    }
  }
  return { ...next, finishedAt: now };
}
