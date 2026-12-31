import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatCoverageReport } from '../../scripts/report-content';
import { initDemo, localSessionKey, switchExam } from '../../src/app/learning';
import { resetPreferences, usePreferences } from '../../src/app/preferences';
import { selectMockQuestions } from '../../src/domain/question-selection';
import {
  createMockSessionSaver,
  readPreview,
  startExam,
  updateExam,
  type MockUpdate,
} from '../../src/features/mock-exam/store';
import { demoDb, personalDb } from '../../src/repositories/database';
import { startMockExam } from '../../src/repositories/mock-exams';
import {
  flashcardFavoritesKey,
  LEGACY_PREFERENCES_KEY,
  preferencesKey,
  readStoredPreferences,
  serviceBookmarksKey,
} from '../../src/services/auxiliary';
import { exportBackup, importBackup } from '../../src/services/backup';
import { useLearningContext } from '../../src/stores/learning-context';
import { at, clf, question, saa } from './fixtures';

const context = () => useLearningContext.getState().context;

beforeEach(async () => {
  localStorage.clear();
  resetPreferences();
  await Promise.all([personalDb.delete(), demoDb.delete()]);
  await Promise.all([personalDb.open(), demoDb.open()]);
});

afterEach(() => vi.restoreAllMocks());

describe('N-1 mock session save retries', () => {
  const selection = () => selectMockQuestions([question('q1'), question('q2')], clf, { seed: 9 });

  it('resends all unsaved answers and flags on the next successful operation', async () => {
    const active = context();
    const initial = await startMockExam(active, 'mock', selection(), at);
    const saver = createMockSessionSaver(active, initial);
    const table = personalDb.rows('mockExamSessions');
    const fail = () => {
      throw new Error('Simulated IndexedDB write failure');
    };
    table.hook('updating', fail);
    try {
      expect(
        await saver.save({ answer: { questionId: 'q1', optionIds: ['a'] } }, at + 1000),
      ).toMatchObject({ status: 'failed', phase: 'save' });
      expect(
        await saver.save({ flag: { questionId: 'q1', value: true } }, at + 2000),
      ).toMatchObject({ status: 'failed', phase: 'save' });
      expect(await table.get(initial.id)).toMatchObject({ answers: {}, flaggedIds: [] });
    } finally {
      table.hook('updating').unsubscribe(fail);
    }

    expect(await saver.save({ answer: { questionId: 'q2', optionIds: ['b'] } }, at + 3000)).toEqual(
      { status: 'saved' },
    );
    expect(await table.get(initial.id)).toMatchObject({
      answers: { q1: ['a'], q2: ['b'] },
      flaggedIds: ['q1'],
    });
  });

  it('blocks manual and automatic submission while a flush fails, then scores only pre-deadline edits', async () => {
    const active = context();
    const initial = await startMockExam(active, 'mock', selection(), at);
    const saver = createMockSessionSaver(active, initial);
    const table = personalDb.rows('mockExamSessions');
    const fail = (changes: object) => {
      if (!Object.hasOwn(changes, 'submittedAt')) throw new Error('Simulated flush failure');
    };
    table.hook('updating', fail);
    try {
      await saver.save({ answer: { questionId: 'q1', optionIds: ['a'] } }, at + 1000);
      expect(await saver.save({ submit: true }, at + 2000)).toMatchObject({
        status: 'failed',
        phase: 'save',
        submitting: true,
      });
      expect(await saver.save({}, initial.endsAt)).toMatchObject({
        status: 'failed',
        phase: 'save',
        submitting: true,
      });
      expect(await personalDb.rows('mockExamResults').count()).toBe(0);
      expect(await table.get(initial.id)).toMatchObject({ submittedAt: null });
    } finally {
      table.hook('updating').unsubscribe(fail);
    }

    expect(
      await saver.save({ answer: { questionId: 'q2', optionIds: ['a'] } }, initial.endsAt + 1000),
    ).toMatchObject({ status: 'submitted' });
    const result = await personalDb.rows('mockExamResults').get(initial.id);
    expect(result).toMatchObject({ timedOut: true, submittedAt: initial.endsAt });
    expect(
      Object.fromEntries(
        result!.items.map(({ answer }) => [answer.questionId, answer.selectedAnswers]),
      ),
    ).toEqual({ q1: ['a'], q2: [] });
  });

  it('keeps the latest edit when preview storage fails while another save is queued', async () => {
    const active = context();
    await startExam(active, selection(), true);
    const initial = readPreview(active)!.session;
    const saver = createMockSessionSaver(active, initial);
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('Simulated localStorage write failure');
    });
    const first = saver.save({ answer: { questionId: 'q1', optionIds: ['a'] } });
    const latest = saver.save({ answer: { questionId: 'q1', optionIds: ['c'] } });

    expect(await first).toMatchObject({ status: 'failed', phase: 'save' });
    expect(await latest).toEqual({ status: 'saved' });
    expect(readPreview(active)?.session.answers).toEqual({ q1: ['c'] });
    expect(setItem).toHaveBeenCalledTimes(2);
  });
});

describe.each(['normal', 'preview'] as const)('R-1 submitted mock in two tabs (%s)', (mode) => {
  const cases: { name: string; change: MockUpdate; expired?: boolean }[] = [
    { name: 'answer', change: { answer: { questionId: 'q2', optionIds: ['b'] } } },
    { name: 'manual submit', change: { submit: true } },
    { name: 'automatic submit', change: {}, expired: true },
  ];

  it.each(cases)('returns the first tab’s submission on $name after a failed save', async ({
    change,
    expired,
  }) => {
    const active = context();
    const selection = selectMockQuestions([question('q1'), question('q2')], clf, { seed: 9 });
    const preview = mode === 'preview';
    const initial = preview
      ? await startExam(active, selection, true).then(() => readPreview(active)!.session)
      : await startMockExam(active, 'mock', selection, at);
    const firstTab = createMockSessionSaver(active, initial);
    const secondTab = createMockSessionSaver(active, initial);
    const now = initial.startedAt;

    const fail = () => {
      throw new Error('Simulated save failure in the second tab');
    };
    const sessions = personalDb.rows('mockExamSessions');
    if (preview) vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(fail);
    else sessions.hook('updating', fail);
    try {
      expect(
        await secondTab.save(
          {
            answer: { questionId: 'q1', optionIds: ['b'] },
            flag: { questionId: 'q2', value: true },
          },
          now + 1000,
        ),
      ).toMatchObject({ status: 'failed', phase: 'save' });
    } finally {
      if (!preview) sessions.hook('updating').unsubscribe(fail);
    }

    const completed = await firstTab.save(
      { answer: { questionId: 'q1', optionIds: ['a'] }, submit: true },
      now + 2000,
    );
    expect(completed).toMatchObject({
      status: 'submitted',
      session: { answers: { q1: ['a'] }, flaggedIds: [], submittedAt: now + 2000 },
      result: { id: initial.id, submittedAt: now + 2000, timedOut: false },
    });
    expect(await secondTab.save(change, expired ? initial.endsAt : now + 3000)).toEqual(completed);
    expect(await secondTab.save({ submit: true }, initial.endsAt + 1000)).toEqual(completed);

    const stored = await updateExam(active, initial.id, {}, initial.endsAt + 1000);
    expect({ status: 'submitted', ...stored }).toEqual(completed);
    expect(await personalDb.rows('mockExamResults').count()).toBe(preview ? 0 : 1);
  });
});

it('N-2 resets demo data and preferences while keeping the selected certification and personal data', async () => {
  const personal = context();
  usePreferences.getState().setTheme('dark');
  await personalDb
    .rows('bookmarks')
    .add({ id: 'own', examId: clf.id, questionId: 'q1', createdAt: at });
  const original = await exportBackup(personal, at);
  const originalMirror = localStorage.getItem(LEGACY_PREFERENCES_KEY);
  usePreferences.getState().setMode('demo');
  switchExam(saa.id);
  usePreferences.getState().setTheme('light');
  const demoKey = localSessionKey('practice', context());
  localStorage.setItem(demoKey, '{"id":"demo"}');
  await demoDb
    .rows('bookmarks')
    .add({ id: 'demo-only', examId: saa.id, questionId: 'q2', createdAt: at });

  await initDemo(true);

  expect(context()).toMatchObject({ mode: 'demo', examId: saa.id });
  expect(usePreferences.getState()).toMatchObject({ certification: saa.code, theme: 'system' });
  expect(readStoredPreferences('demo')).toMatchObject({ certification: saa.code, theme: 'system' });
  expect(localStorage.getItem(demoKey)).toBeNull();
  expect(await demoDb.rows('bookmarks').get('demo-only')).toBeUndefined();
  expect(localStorage.getItem(LEGACY_PREFERENCES_KEY)).toBe(originalMirror);
  usePreferences.getState().setMode('personal');
  expect(await exportBackup(context(), at)).toBe(original);
});

it('N-3 returns failed auxiliary keys after committing the IndexedDB restore', async () => {
  const active = context();
  const failedKey = flashcardFavoritesKey('personal', clf.id);
  const successfulKey = serviceBookmarksKey('personal', clf.id);
  localStorage.setItem(failedKey, '["incoming-card"]');
  localStorage.setItem(successfulKey, '["amazon-s3"]');
  await personalDb
    .rows('bookmarks')
    .add({ id: 'backup', examId: clf.id, questionId: 'q1', createdAt: at });
  const backup = await exportBackup(active, at);
  await personalDb.rows('bookmarks').clear();
  localStorage.setItem(failedKey, '["existing-card"]');
  localStorage.removeItem(successfulKey);

  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === failedKey) throw new Error('Simulated localStorage write failure');
    write.call(this, key, value);
  });

  expect(await importBackup(active, backup)).toEqual({ restoredCount: 3, failedKeys: [failedKey] });
  expect(await personalDb.rows('bookmarks').get('backup')).toBeDefined();
  expect(localStorage.getItem(failedKey)).toBe('["existing-card"]');
  expect(localStorage.getItem(successfulKey)).toBe('["amazon-s3"]');
  expect(localStorage.getItem(preferencesKey('personal'))).not.toBeNull();
});

it('M-7 reports unique longest correct options per exam, excluding ties and multiple choice', () => {
  const options = (texts: string[]) => texts.map((text, index) => ({ id: 'abc'[index]!, text }));
  const report = formatCoverageReport({
    exams: [clf, saa],
    questions: [
      question('longest', { options: options(['長い正解', '短い', '短']) }),
      question('tie', { options: options(['正解', '誤答', '短']) }),
      question('multiple', {
        options: options(['長い正解', '次の正解', '短']),
        type: 'multiple',
        requiredAnswers: 2,
        correctAnswers: ['a', 'b'],
      }),
      question('saa-longer-distractor', {
        examId: saa.id,
        exam: saa.code,
        domain: 'saa-d1',
        options: options(['短', '長い誤答', '次']),
      }),
    ],
    services: [],
    comparisons: [],
    flashcards: [],
    lessons: [],
    architectures: [],
  });
  const [clfSection, saaSection] = report.split(`## ${saa.code}`);
  expect(clfSection).toContain('単一選択の正解が単独最長（同率を除く） | 1 / 2 | 50.0%');
  expect(saaSection).toContain('単一選択の正解が単独最長（同率を除く） | 0 / 1 | 0.0%');
});
