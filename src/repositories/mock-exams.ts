import { getMockTime, submitMock } from '../domain/mock-exam';
import { calculateStudyTime, getDateKey } from '../domain/scheduling';
import type { StudyEvent } from '../domain/scheduling';
import type { selectMockQuestions } from '../domain/question-selection';
import { rowSchemas } from '../schemas/database';
import type { LearningContext, LearningMode } from '../types/context';
import type { MockExamSession } from '../types/learning';
import { learningTransaction, recordKey } from './database';
import type { CloudDrillDatabase } from './database';
import {
  addDailyStat,
  addXp,
  answerTables,
  assertActiveMaterial,
  recordAnswer,
  refreshBadges,
} from './learning';

const mockTables = [
  'mockExamSessions',
  'mockExamResults',
  'studySessions',
  'achievements',
  ...answerTables,
  'contentVersions',
] as const;

export function startMockExam(
  context: LearningContext,
  sessionId: string,
  selection: ReturnType<typeof selectMockQuestions>,
  now: number,
) {
  return learningTransaction(context, 'rw', ['mockExamSessions', 'contentVersions'], async (db) => {
    const sessions = db.rows('mockExamSessions');
    const existing = await sessions.get(sessionId);
    if (existing) {
      if (existing.examId !== context.examId) throw new Error('Mock session ID already in use');
      return existing;
    }
    if (await sessions.filter((session) => session.submittedAt === null).first()) {
      throw new Error('An unfinished mock session already exists');
    }
    const session = rowSchemas.mockExamSessions.parse({
      id: sessionId,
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
      studyEvents: [{ at: now, kind: 'activity' }],
    });
    for (const { question } of session.items)
      await assertActiveMaterial(db, context.examId, 'questions', question);
    await sessions.add(session);
    return session;
  });
}

export function discardMockExam(context: LearningContext, sessionId: string) {
  return learningTransaction(context, 'rw', ['mockExamSessions'], async (db) => {
    const table = db.rows('mockExamSessions');
    const session = await table.get(sessionId);
    if (session?.examId === context.examId && session.submittedAt === null)
      await table.delete(sessionId);
  });
}

export async function persistSubmission(
  db: CloudDrillDatabase<LearningMode>,
  session: MockExamSession,
  now: number,
  timeZone: string,
) {
  const result = rowSchemas.mockExamResults.parse(submitMock(session, now));
  const { submittedAt, examId, id } = result;
  const dateKey = getDateKey(submittedAt, timeZone);
  await db.rows('mockExamResults').add(result);
  await db
    .rows('mockExamSessions')
    .put({ ...session, submittedAt, lastObservedAt: Math.max(session.lastObservedAt, now) });
  const timing = calculateStudyTime(session.studyEvents ?? [], submittedAt, timeZone);
  await db.rows('studySessions').add({
    id: recordKey('mock', id),
    examId,
    kind: 'mock',
    startedAt: session.startedAt,
    endedAt: submittedAt,
    durationMs: timing.durationMs,
    questionIds: session.items.map(({ question }) => question.id),
  });
  for (const { answer } of result.items) {
    if (!answer.selectedAnswers.length) continue;
    const manifest = await db
      .rows('contentVersions')
      .where('[examId+kind+contentId]')
      .equals([examId, 'questions', answer.questionId])
      .first();
    await recordAnswer(
      db,
      {
        id: recordKey(examId, 'mock', id, answer.questionId),
        examId,
        sessionId: id,
        questionId: answer.questionId,
        answeredAt: submittedAt,
        dateKey,
        durationMs: 0,
        snapshot: answer,
      },
      { timeZone, updateReview: !manifest || manifest.reviewStatus === 'verified' },
    );
  }
  for (const [dateKey, durationMs] of Object.entries(timing.byDate)) {
    await addDailyStat(db, examId, dateKey, { durationMs });
  }
  await addDailyStat(db, examId, dateKey, { mockCount: 1 });
  await addXp(db, { kind: 'mock', eventId: id, subjectId: id, examId, at: submittedAt, dateKey });
  await refreshBadges(db, examId, submittedAt, dateKey);
  return result;
}

export function updateMockExam(
  context: LearningContext,
  input: {
    sessionId: string;
    now: number;
    timeZone: string;
    submit?: boolean;
    studyEvent?: StudyEvent['kind'];
    answer?: { questionId: string; optionIds: string[] };
    flag?: { questionId: string; value: boolean };
  },
) {
  return learningTransaction(context, 'rw', mockTables, async (db) => {
    const sessions = db.rows('mockExamSessions');
    const session = await sessions.get(input.sessionId);
    if (!session || session.examId !== context.examId) throw new Error('Unknown mock session');
    const clock = getMockTime(session, input.now);
    const existing = await db.rows('mockExamResults').get(session.id);
    if (existing) return { session, clock, result: existing };
    if (clock.expired) {
      const result = await persistSubmission(db, session, input.now, input.timeZone);
      return {
        session: { ...session, submittedAt: result.submittedAt, lastObservedAt: clock.observedAt },
        clock: { ...clock, remainingMs: 0 },
        result,
      };
    }
    session.lastObservedAt = clock.observedAt;
    const kind = input.studyEvent ?? (input.answer || input.flag ? 'activity' : undefined);
    if (kind) {
      session.studyEvents = [...(session.studyEvents ?? []), { kind, at: clock.observedAt }];
    }
    if (input.answer)
      session.answers = { ...session.answers, [input.answer.questionId]: input.answer.optionIds };
    if (input.flag) {
      if (!session.items.some(({ question }) => question.id === input.flag?.questionId)) {
        throw new Error('Unknown flagged question');
      }
      session.flaggedIds = session.flaggedIds.filter((id) => id !== input.flag?.questionId);
      if (input.flag.value) session.flaggedIds.push(input.flag.questionId);
    }
    const validated = rowSchemas.mockExamSessions.parse(session);
    if (input.submit) {
      const result = await persistSubmission(db, validated, input.now, input.timeZone);
      return {
        session: { ...validated, submittedAt: result.submittedAt },
        clock: { ...clock, remainingMs: 0 },
        result,
      };
    }
    await sessions.put(validated);
    return { session: validated, clock, result: null };
  });
}

export async function submitMockExam(
  context: LearningContext,
  sessionId: string,
  now: number,
  timeZone: string,
) {
  const { result } = await updateMockExam(context, { sessionId, now, timeZone, submit: true });
  if (!result) throw new Error('Mock submission did not produce a result');
  return result;
}
