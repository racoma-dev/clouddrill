import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { selectMockQuestions } from '../../src/domain/question-selection';
import {
  demoDb,
  learningTransaction,
  personalDb,
  tableNames,
} from '../../src/repositories/database';
import { finalizeAnswer, rateFlashcard } from '../../src/repositories/learning';
import { startMockExam, submitMockExam, updateMockExam } from '../../src/repositories/mock-exams';
import { completeStudySession } from '../../src/repositories/study';
import { backupSchema } from '../../src/schemas/database';
import {
  exportBackup,
  exportHistoryCsv,
  importBackup,
  resetLearningData,
} from '../../src/services/backup';
import { scopeCatalog } from '../../src/services/content/catalog';
import { getContentProgress, syncContentVersions } from '../../src/services/content/sync';
import { generateDemoData, seedDemo } from '../../src/services/demo/seed-demo';
import {
  inCurrentContext,
  StaleLearningContextError,
  useLearningContext,
} from '../../src/stores/learning-context';
import type { ContentCatalog } from '../../src/types/content';
import type { LearningContext } from '../../src/types/context';
import { at, clf, flashcard, question, saa } from './fixtures';

const state = () => useLearningContext.getState();
const context = () => state().context;

function catalog(...questions: ContentCatalog['questions']): ContentCatalog {
  return {
    exams: [clf, saa],
    questions,
    services: [],
    comparisons: [],
    flashcards: [flashcard()],
    lessons: [],
    architectures: [],
  };
}

function recordInput(q = question()) {
  return {
    eventId: 'attempt',
    sessionId: 'study',
    question: q,
    selectedAnswers: ['b'],
    answeredAt: at,
    durationMs: 40_000,
    timeZone: 'Asia/Tokyo',
  };
}

beforeEach(async () => {
  state().setMode('personal');
  state().selectExam(clf.id);
  await Promise.all([personalDb.delete(), demoDb.delete()]);
  await Promise.all([personalDb.open(), demoDb.open()]);
});

describe('learning repository', () => {
  it('keeps physical databases separate and rejects stale generations before and during async work', async () => {
    const personal = context();
    expect(personalDb.name).toBe('CloudDrillDB');
    expect(demoDb.name).toBe('CloudDrillDemoDB');
    expect(tableNames).toHaveLength(17);
    await finalizeAnswer(personal, recordInput());
    const delayed = inCurrentContext(personal, async () => {
      state().setMode('demo');
      return 'personal';
    });
    await expect(delayed).rejects.toBeInstanceOf(StaleLearningContextError);
    await expect(finalizeAnswer(personal, recordInput())).rejects.toBeInstanceOf(
      StaleLearningContextError,
    );
    await finalizeAnswer(context(), { ...recordInput(), eventId: 'demo-only' });
    expect((await personalDb.rows('answerHistories').toArray())[0]?.id).toContain('attempt');
    expect((await demoDb.rows('answerHistories').toArray())[0]?.id).toContain('demo-only');

    state().setMode('personal');
    const beforeSwitch = context();
    await expect(
      learningTransaction(beforeSwitch, 'rw', ['notes'], async (db) => {
        await db.rows('notes').add({
          id: 'abort',
          examId: clf.id,
          questionId: 'q1',
          body: 'draft',
          createdAt: at,
          updatedAt: at,
        });
        state().selectExam(saa.id);
      }),
    ).rejects.toBeInstanceOf(StaleLearningContextError);
    expect(await personalDb.rows('notes').count()).toBe(0);
    state().selectExam(clf.id);
    expect(context().generation).toBeGreaterThan(beforeSwitch.generation);
  });

  it('retries concurrent answer and card rating without duplicating XP or schedules', async () => {
    const active = context();
    const [first, retry] = await Promise.all([
      finalizeAnswer(active, recordInput()),
      finalizeAnswer(active, recordInput()),
    ]);
    expect(first).toEqual(retry);
    expect(await personalDb.rows('answerHistories').count()).toBe(1);
    expect(await personalDb.rows('questionProgress').count()).toBe(1);
    expect(await personalDb.rows('reviewSchedules').count()).toBe(1);
    expect(await personalDb.rows('xpTransactions').count()).toBe(1);
    const cardInput = {
      eventId: 'rating',
      card: flashcard(),
      rating: 'good' as const,
      ratedAt: at,
      timeZone: 'UTC',
    };
    const [left, right] = await Promise.all([
      rateFlashcard(active, cardInput),
      rateFlashcard(active, cardInput),
    ]);
    expect(left).toEqual(right);
    expect(left.ratings).toHaveLength(1);
    expect(await personalDb.rows('flashcardProgress').count()).toBe(1);
    const rows = await personalDb.rows('dailyStats').toArray();
    expect(rows[0]).toMatchObject({ answeredCount: 1, flashcardCount: 1 });
  });

  it('keeps chronological progress when older answers arrive after a newer attempt', async () => {
    const active = context();
    await finalizeAnswer(active, {
      ...recordInput(),
      selectedAnswers: ['a'],
      answeredAt: at + 120_000,
    });
    await finalizeAnswer(active, { ...recordInput(), eventId: 'earlier' });
    expect((await personalDb.rows('questionProgress').toArray())[0]).toMatchObject({
      firstCorrect: false,
      lastCorrect: true,
      attempts: 2,
      correctCount: 1,
      correctStreak: 1,
      lastAnsweredAt: at + 120_000,
      lastIncorrectAt: at,
    });
  });

  it('stores active-time splits and deduplicates repeated session completion', async () => {
    const midnight = Date.parse('2026-03-09T15:00:00Z');
    const input = {
      sessionId: 'study',
      kind: 'practice' as const,
      startedAt: midnight - 10_000,
      endedAt: midnight + 20_000,
      timeZone: 'Asia/Tokyo',
      events: [{ kind: 'activity' as const, at: midnight - 10_000 }],
    };
    await completeStudySession(context(), input);
    await completeStudySession(context(), input);
    const dates = await personalDb.rows('dailyStats').orderBy('[examId+dateKey]').toArray();
    expect(dates.map(({ dateKey, durationMs }) => [dateKey, durationMs])).toEqual([
      ['2026-03-09', 10_000],
      ['2026-03-10', 20_000],
    ]);
  });

  it('automatically submits immutable mock results at the deadline and awards completion only once', async () => {
    const active = context();
    const choice = selectMockQuestions([question('q1'), question('q2')], clf, { seed: 9 });
    const session = await startMockExam(active, 'mock', choice, at);
    await updateMockExam(active, {
      sessionId: session.id,
      now: at + 1000,
      timeZone: 'UTC',
      answer: { questionId: 'q1', optionIds: ['a'] },
    });
    const rollback = await updateMockExam(active, {
      sessionId: session.id,
      now: at,
      timeZone: 'UTC',
    });
    expect(rollback.clock.clockRollback).toBe(true);
    await updateMockExam(active, {
      sessionId: session.id,
      now: at + 2000,
      timeZone: 'UTC',
      studyEvent: 'hidden',
    });
    const [expired, repeated] = await Promise.all([
      updateMockExam(active, {
        sessionId: session.id,
        now: session.endsAt,
        timeZone: 'UTC',
        answer: { questionId: 'q2', optionIds: ['a'] },
      }),
      submitMockExam(active, session.id, session.endsAt + 50_000, 'UTC'),
    ]);
    expect(expired.result).toEqual(repeated);
    expect(repeated).toMatchObject({ submittedAt: session.endsAt, timedOut: true });
    expect(
      repeated.items.find(({ answer }) => answer.questionId === 'q2')?.answer.selectedAnswers,
    ).toEqual([]);
    expect((await personalDb.rows('studySessions').toArray())[0]?.durationMs).toBe(2000);
    expect(await personalDb.rows('mockExamResults').count()).toBe(1);
    expect(await personalDb.rows('answerHistories').count()).toBe(1);
    expect(
      (await personalDb.rows('xpTransactions').toArray()).filter(({ kind }) => kind === 'mock'),
    ).toHaveLength(1);
  });

  it('preserves history, bookmarks, notes and results across revised, added and archived questions', async () => {
    const active = context();
    const original = question('q1');
    const unchanged = question('q2');
    const past = catalog(original, unchanged);
    expect(await syncContentVersions(active, scopeCatalog(past, clf.id))).toMatchObject({
      added: 3,
    });
    await finalizeAnswer(active, recordInput(original));
    await finalizeAnswer(active, { ...recordInput(unchanged), eventId: 'second' });
    await personalDb.rows('notes').add({
      id: 'note',
      examId: clf.id,
      questionId: original.id,
      body: 'memo',
      createdAt: at,
      updatedAt: at,
    });
    await personalDb
      .rows('bookmarks')
      .add({ id: 'bookmark', examId: clf.id, questionId: original.id, createdAt: at });
    await startMockExam(active, 'old-mock', selectMockQuestions([original], clf, { seed: 42 }), at);
    await updateMockExam(active, {
      sessionId: 'old-mock',
      now: at + 1000,
      timeZone: 'UTC',
      answer: { questionId: original.id, optionIds: ['a'] },
      submit: true,
    });
    const oldResult = await personalDb.rows('mockExamResults').get('old-mock');
    const oldAnswers = await personalDb.rows('answerHistories').toArray();
    const archived = { ...original, reviewStatus: 'archived' as const, version: 2 };
    const revised = { ...unchanged, version: 2, explanation: 'Updated explanation' };
    const shipped = scopeCatalog(catalog(archived, revised, question('q3')), clf.id);
    expect(await syncContentVersions(active, shipped)).toEqual({
      added: 1,
      updated: 1,
      retired: 1,
    });
    expect(await syncContentVersions(active, shipped)).toEqual({
      added: 0,
      updated: 0,
      retired: 0,
    });
    expect(await personalDb.rows('answerHistories').toArray()).toEqual(oldAnswers);
    expect(await personalDb.rows('mockExamResults').get('old-mock')).toEqual(oldResult);
    expect(await personalDb.rows('notes').count()).toBe(1);
    expect(await personalDb.rows('bookmarks').count()).toBe(1);
    expect(await personalDb.rows('reviewSchedules').count()).toBe(2);
    const current = await getContentProgress(active, shipped, at + 900_000);
    expect([...current.questionIds]).toEqual(['q2', 'q3']);
    expect(current.total).toBe(2);
    expect(current.answered).toBe(1);
    expect(current.reviewQueue).toMatchObject([{ questionId: 'q2' }]);
    await expect(
      finalizeAnswer(active, { ...recordInput(original), eventId: 'archived' }),
    ).rejects.toThrow('updated');
  });
});

describe('backup and demo services', () => {
  it('restores all rows, rejects corrupt or wrong-mode backups, and keeps CSV safe to open', async () => {
    const active = context();
    const q = question('q1', { question: '= example, with "quotes"' });
    await finalizeAnswer(active, recordInput(q));
    await startMockExam(active, 'roundtrip', selectMockQuestions([q], clf, { seed: 1 }), at);
    await submitMockExam(active, 'roundtrip', at + 2000, 'UTC');
    const json = await exportBackup(active, at);
    const backup = backupSchema.parse(JSON.parse(json));
    expect(Object.keys(backup.tables)).toHaveLength(17);
    expect(await exportHistoryCsv(active)).toContain('"\'= example, with ""quotes"""');
    const corrupt = JSON.parse(json);
    corrupt.tables.answerHistories[0].snapshot.selectedAnswers = ['unknown'];
    expect(() => importBackup(active, JSON.stringify(corrupt))).toThrow();
    expect(await personalDb.rows('answerHistories').count()).toBe(1);
    await resetLearningData(active, 'all');
    expect(await personalDb.rows('answerHistories').count()).toBe(0);
    await importBackup(active, json);
    expect(await exportBackup(active, at)).toBe(json);
    const demo = state().setMode('demo');
    expect(() => importBackup(demo, json)).toThrow('mode');
    expect(() => importBackup(demo, JSON.stringify({ ...backup, mode: 'demo' }))).toThrow(
      'personal mode',
    );
    expect(await demoDb.rows('answerHistories').count()).toBe(0);
  });

  it('rolls back the clear and previous table writes if replacement fails mid-transaction', async () => {
    const active = context();
    await finalizeAnswer(active, recordInput());
    const table = personalDb.rows('answerHistories');
    const original = await exportBackup(active, at);
    const fail = () => {
      throw new Error('Simulated storage write failure');
    };
    table.hook('creating', fail);
    try {
      await expect(importBackup(active, original)).rejects.toThrow();
    } finally {
      table.hook('creating').unsubscribe(fail);
    }
    expect(await exportBackup(active, at)).toBe(original);
  });

  it('resets only the selected qualification when requested', async () => {
    await finalizeAnswer(context(), recordInput());
    state().selectExam(saa.id);
    await finalizeAnswer(
      context(),
      recordInput(question('saa1', { exam: saa.code, examId: saa.id, domain: 'saa-d1' })),
    );
    await resetLearningData(context(), 'qualification');
    expect(
      (await personalDb.rows('answerHistories').toArray()).map(({ examId }) => examId),
    ).toEqual([clf.id]);
  });

  it('seeds 60 deterministic days per qualification and cannot target the personal DB', async () => {
    const data = catalog(
      question('q1'),
      question('q2'),
      question('s1', { exam: saa.code, examId: saa.id, domain: 'saa-d2' }),
    );
    const personal = context();
    await finalizeAnswer(personal, recordInput());
    expect(() =>
      seedDemo(personal as LearningContext<'demo'>, data, { now: at, reset: true }),
    ).toThrow('demo');
    const demo = state().setMode('demo');
    expect(generateDemoData(data, at)).toEqual(generateDemoData(data, at));
    expect(await seedDemo(demo, data, { now: at })).toBe(true);
    expect(await seedDemo(demo, data, { now: at })).toBe(false);
    expect(await personalDb.rows('answerHistories').count()).toBe(1);
    expect(await demoDb.rows('dailyStats').count()).toBe(120);
    expect(await demoDb.rows('mockExamResults').count()).toBe(6);
    expect(await demoDb.rows('notes').count()).toBeGreaterThan(0);
    expect(await demoDb.rows('reviewSchedules').count()).toBeGreaterThan(0);
    const first = await exportBackup(demo, at);
    backupSchema.parse(JSON.parse(first));
    expect(await seedDemo(demo, data, { now: at, reset: true })).toBe(true);
    expect(await exportBackup(demo, at)).toBe(first);
    expect(
      generateDemoData(catalog(), at).every(
        (exam) =>
          exam.days.length === 60 && exam.days.every((day) => !day.answers.length && !day.mock),
      ),
    ).toBe(true);
  }, 15_000);

  it("seeds today's study activity even when the demo starts before UTC noon", async () => {
    const data = catalog(question('q1'), question('q2'));
    const earlyNow = Date.parse('2026-03-09T08:00:00Z');
    const today = '2026-03-09';
    const [demoExam] = generateDemoData(data, earlyNow, 'UTC');
    const todaySession = demoExam!.days[59]!;
    expect(todaySession.start).toBeGreaterThanOrEqual(Date.parse(`${today}T00:00:00Z`));
    expect(todaySession.endedAt).toBeLessThanOrEqual(earlyNow);
    expect(todaySession.endedAt).toBeGreaterThan(todaySession.start);
    expect(todaySession.answers.length).toBeGreaterThan(0);

    const demo = state().setMode('demo');
    expect(await seedDemo(demo, data, { now: earlyNow, timeZone: 'UTC' })).toBe(true);
    const todayStats = await demoDb
      .rows('dailyStats')
      .where('[examId+dateKey]')
      .equals([clf.id, today])
      .first();
    expect(todayStats?.durationMs ?? 0).toBeGreaterThan(0);
    expect(todayStats?.answeredCount ?? 0).toBeGreaterThan(0);
    const todayAnswers = (await demoDb.rows('answerHistories').toArray()).filter(
      (row) => row.examId === clf.id && row.dateKey === today,
    );
    expect(todayAnswers.length).toBeGreaterThan(0);
    expect(todayAnswers.every((row) => row.answeredAt <= earlyNow)).toBe(true);
  }, 15_000);

  it("seeds today's study activity for Japan time between 00:00 and 09:00", async () => {
    const data = catalog(question('q1'), question('q2'));
    const earlyJst = Date.parse('2026-03-08T15:30:00Z'); // 2026-03-09 00:30 JST
    const today = '2026-03-09';
    const [demoExam] = generateDemoData(data, earlyJst, 'Asia/Tokyo');
    const todaySession = demoExam!.days[59]!;
    const startOfDay = Date.parse('2026-03-09T00:00:00+09:00');
    expect(todaySession.dateKey).toBe(today);
    expect(todaySession.start).toBeGreaterThanOrEqual(startOfDay);
    expect(todaySession.endedAt).toBeLessThanOrEqual(earlyJst);
    expect(todaySession.endedAt).toBeGreaterThan(todaySession.start);
    expect(todaySession.answers.length).toBeGreaterThan(0);

    const demo = state().setMode('demo');
    expect(await seedDemo(demo, data, { now: earlyJst, timeZone: 'Asia/Tokyo' })).toBe(true);
    const todayStats = await demoDb
      .rows('dailyStats')
      .where('[examId+dateKey]')
      .equals([clf.id, today])
      .first();
    expect(todayStats?.durationMs ?? 0).toBeGreaterThan(0);
    expect(todayStats?.answeredCount ?? 0).toBeGreaterThan(0);
    const todayAnswers = (await demoDb.rows('answerHistories').toArray()).filter(
      (row) => row.examId === clf.id && row.dateKey === today,
    );
    expect(todayAnswers.length).toBeGreaterThan(0);
    expect(todayAnswers.every((row) => row.answeredAt >= startOfDay && row.answeredAt <= earlyJst)).toBe(
      true,
    );
  }, 15_000);
});
