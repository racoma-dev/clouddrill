import { aggregateResults, createAnswerSnapshot } from './scoring';
import type { MockExamSession } from '../types/learning';

export function getMockTime(
  session: Pick<MockExamSession, 'endsAt' | 'lastObservedAt' | 'submittedAt'>,
  now: number,
) {
  const clockRollback = now < session.lastObservedAt;
  const observedAt = Math.max(now, session.lastObservedAt);
  const remainingMs = session.submittedAt === null ? Math.max(0, session.endsAt - observedAt) : 0;
  return { remainingMs, clockRollback, expired: observedAt >= session.endsAt, observedAt };
}

export function submitMock(session: MockExamSession, now: number) {
  if (session.submittedAt !== null) return null;
  const clock = getMockTime(session, now);
  const submittedAt = Math.min(clock.observedAt, session.endsAt);
  const items = session.items.map(({ question, scored, optionOrder }) => ({
    scored,
    answer: createAnswerSnapshot(
      question,
      Object.hasOwn(session.answers, question.id) ? session.answers[question.id]! : [],
      optionOrder,
    ),
  }));
  return {
    id: session.id,
    examId: session.examId,
    kind: session.kind,
    startedAt: session.startedAt,
    submittedAt,
    durationMs: submittedAt - session.startedAt,
    shortened: session.shortened,
    timedOut: clock.expired,
    items,
    summary: aggregateResults('mock', items),
  };
}
