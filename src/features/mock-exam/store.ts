import { z } from 'zod';
import { localSessionKey, readLocal, timeZone, writeLocal } from '@/app/learning';
import { selectMockQuestions } from '@/domain/question-selection';
import { getMockTime, submitMock } from '@/domain/mock-exam';
import { startMockExam, updateMockExam } from '@/repositories/mock-exams';
import { learningTransaction } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import { questionSchema } from '@/schemas/content';
import { assertCurrentContext } from '@/stores/learning-context';
import type { ExamConfig, Question } from '@/types/content';
import type { LearningContext } from '@/types/context';
import type { MockExamResult, MockExamSession } from '@/types/learning';
import { asSelectable, toOriginals } from '../quiz/content';

export type MockUpdate = {
  answer?: { questionId: string; optionIds: string[] };
  flag?: { questionId: string; value: boolean };
  studyEvent?: 'activity' | 'visible' | 'hidden';
  submit?: boolean;
};

export type MockState = { session: MockExamSession; result: MockExamResult | null };
type SubmittedMockState = MockState & { result: MockExamResult };

const PREVIEW_PREFIX = 'preview-';
export const isPreviewSession = (id: string) => id.startsWith(PREVIEW_PREFIX);

// 監修前のプレビュー模試はDBに入れず、この端末の localStorage にだけ置く。
const previewKey = (context: LearningContext) => localSessionKey('mock-preview', context);

const previewSessionSchema = z.object({
  id: z.string().min(1),
  examId: z.string().min(1),
  kind: z.enum(['official', 'domain', 'weak']),
  startedAt: z.number(),
  endsAt: z.number(),
  lastObservedAt: z.number(),
  submittedAt: z.number().nullable(),
  shortened: z.boolean(),
  items: z
    .array(
      z.object({
        question: questionSchema,
        scored: z.boolean(),
        optionOrder: z.array(z.string()),
      }),
    )
    .min(1),
  answers: z.record(z.string(), z.array(z.string())),
  flaggedIds: z.array(z.string()),
  studyEvents: z.array(
    z.object({ at: z.number(), kind: z.enum(['activity', 'visible', 'hidden']) }),
  ),
});

const previewStateSchema = z.object({
  session: previewSessionSchema,
  result: rowSchemas.mockExamResults.nullable(),
});

export function parsePreviewState(raw: unknown): MockState | null {
  const parsed = previewStateSchema.safeParse(raw);
  if (!parsed.success) return null;
  const state = parsed.data;
  if (!isPreviewSession(state.session.id)) return null;
  if (state.result && state.result.id !== state.session.id) return null;
  return state as MockState;
}

export const readPreview = (context: LearningContext) => {
  const key = previewKey(context);
  const raw = readLocal<unknown>(key);
  if (raw === null) return null;
  const state = parsePreviewState(raw);
  if (!state) {
    writeLocal(key, null);
    return null;
  }
  return state;
};

export function buildSelection(
  questions: readonly Question[],
  exam: ExamConfig,
  preview: boolean,
  seed: number,
) {
  const selection = selectMockQuestions(preview ? asSelectable(questions) : questions, exam, {
    seed,
  });
  if (!preview) return selection;
  const originals = toOriginals(
    selection.items.map(({ question }) => question),
    questions,
  );
  return {
    ...selection,
    items: selection.items.map((item, index) => ({ ...item, question: originals[index]! })),
  };
}

export async function startExam(
  context: LearningContext,
  selection: ReturnType<typeof buildSelection>,
  preview: boolean,
) {
  const now = Date.now();
  const id = `${preview ? PREVIEW_PREFIX : 'mock-'}${context.examId}-${now.toString(36)}`;
  if (!preview) return (await startMockExam(context, id, selection, now)).id;
  const session: MockExamSession = {
    id,
    examId: context.examId,
    kind: selection.kind,
    shortened: selection.shortened,
    startedAt: now,
    endsAt: now + selection.durationMs,
    lastObservedAt: now,
    submittedAt: null,
    items: selection.items,
    answers: {},
    flaggedIds: [],
    studyEvents: [],
  };
  if (!writeLocal(previewKey(context), { session, result: null })) throw new Error('storage');
  return id;
}

export async function updateExam(
  context: LearningContext,
  sessionId: string,
  change: Pick<MockUpdate, 'studyEvent' | 'submit'>,
  now = Date.now(),
): Promise<MockState> {
  if (!isPreviewSession(sessionId)) {
    const { session, result } = await updateMockExam(context, {
      sessionId,
      now,
      timeZone,
      ...change,
    });
    return { session, result };
  }
  assertCurrentContext(context);
  const state = readPreview(context);
  if (!state || state.session.id !== sessionId) throw new Error('Unknown mock session');
  if (state.result) return state;
  const session = { ...state.session };
  const clock = getMockTime(session, now);
  session.lastObservedAt = clock.observedAt;
  const result = (
    clock.expired || change.submit ? submitMock(session, now) : null
  ) as MockExamResult | null;
  if (result) session.submittedAt = result.submittedAt;
  const next = { session, result };
  if (!writeLocal(previewKey(context), next)) throw new Error('storage');
  return next;
}

async function flushExamEdits(
  context: LearningContext,
  sessionId: string,
  answers: ReadonlyMap<string, string[]>,
  flags: ReadonlyMap<string, boolean>,
  event: NonNullable<MockExamSession['studyEvents']>[number],
): Promise<SubmittedMockState | null> {
  const apply = (session: MockExamSession): MockExamSession => {
    const flaggedIds = new Set(session.flaggedIds);
    for (const [id, flagged] of flags) {
      if (flagged) flaggedIds.add(id);
      else flaggedIds.delete(id);
    }
    return {
      ...session,
      answers: { ...session.answers, ...Object.fromEntries(answers) },
      flaggedIds: [...flaggedIds],
      lastObservedAt: Math.max(session.lastObservedAt, event.at),
      studyEvents: [...(session.studyEvents ?? []), event],
    };
  };

  if (isPreviewSession(sessionId)) {
    assertCurrentContext(context);
    const state = readPreview(context);
    if (state?.session.id !== sessionId) throw new Error('Unknown mock session');
    if (state.result) return { session: state.session, result: state.result };
    if (state.session.submittedAt !== null) throw new Error('Missing mock result');
    const next = { ...state, session: apply(state.session) };
    if (!writeLocal(previewKey(context), next)) throw new Error('storage');
    return null;
  }
  return learningTransaction(
    context,
    'rw',
    ['mockExamSessions', 'mockExamResults'],
    async (db) => {
      const sessions = db.rows('mockExamSessions');
      const session = await sessions.get(sessionId);
      if (!session || session.examId !== context.examId) throw new Error('Unknown mock session');
      if (session.submittedAt !== null) {
        const result = await db.rows('mockExamResults').get(sessionId);
        if (!result) throw new Error('Missing mock result');
        return { session, result };
      }
      await sessions.put(rowSchemas.mockExamSessions.parse(apply(session)));
      return null;
    },
  );
}

type SaveOutcome =
  | { status: 'saved' }
  | ({ status: 'submitted' } & SubmittedMockState)
  | { status: 'failed'; phase: 'save' | 'submit'; submitting: boolean; error: unknown };

/** 制限時間内に受け付けた変更を順番に処理し、書き込みが成功するまで保持する。 */
export function createMockSessionSaver(context: LearningContext, initial: MockExamSession) {
  const answers = new Map<string, string[]>();
  const flags = new Map<string, boolean>();
  let pendingAt = initial.lastObservedAt;
  let lastObservedAt = initial.lastObservedAt;
  let queue: Promise<unknown> = Promise.resolve();
  let submitted: SubmittedMockState | null = null;

  const save = (change: MockUpdate, now = Date.now()) => {
    const clock = getMockTime({ ...initial, lastObservedAt }, now);
    lastObservedAt = clock.observedAt;
    const submitting = Boolean(change.submit || clock.expired);
    const task = queue.then(async (): Promise<SaveOutcome> => {
      if (submitted) return { status: 'submitted', ...submitted };
      if (!clock.expired && (change.answer || change.flag)) {
        if (change.answer) answers.set(change.answer.questionId, change.answer.optionIds);
        if (change.flag) flags.set(change.flag.questionId, change.flag.value);
        pendingAt = clock.observedAt;
      }

      let phase: 'save' | 'submit' = 'save';
      try {
        const dirty = answers.size > 0 || flags.size > 0;
        if (dirty) {
          const activity = !clock.expired && (change.answer || change.flag || change.studyEvent);
          submitted = await flushExamEdits(context, initial.id, answers, flags, {
            at: activity ? clock.observedAt : pendingAt,
            kind: (activity && change.studyEvent) || 'activity',
          });
          answers.clear();
          flags.clear();
        }
        if (!submitted && (submitting || !dirty)) {
          if (submitting) phase = 'submit';
          const { session, result } = await updateExam(
            context,
            initial.id,
            { submit: submitting, studyEvent: dirty ? undefined : change.studyEvent },
            clock.observedAt,
          );
          if (result) submitted = { session, result };
        }
        return submitted ? { status: 'submitted', ...submitted } : { status: 'saved' };
      } catch (error) {
        return { status: 'failed', phase, submitting, error };
      }
    });
    queue = task;
    return task;
  };
  return { save, canEdit: (now: number) => Math.max(now, lastObservedAt) < initial.endsAt };
}

/** 通常の模試記録。未提出は資格をまたいで1件だけ。 */
export function readMockRecords(context: LearningContext) {
  return learningTransaction(context, 'r', ['mockExamSessions', 'mockExamResults'], async (db) => {
    const [sessions, results] = await Promise.all([
      db.rows('mockExamSessions').toArray(),
      db.rows('mockExamResults').where('examId').equals(context.examId).toArray(),
    ]);
    return {
      unfinished: sessions.find((session) => session.submittedAt === null) ?? null,
      results: results.sort((a, b) => b.submittedAt - a.submittedAt),
    };
  });
}
