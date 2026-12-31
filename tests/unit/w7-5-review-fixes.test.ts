import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localSessionKey } from '../../src/app/learning';
import { summarizeReviewQueue } from '../../src/features/review/logic';
import {
  createSession,
  answerItem,
  finishSession,
  loadSession,
  SessionFinishError,
  updateItem,
} from '../../src/features/quiz/practice';
import { readPreview } from '../../src/features/mock-exam/store';
import { readFlashcardFavorites } from '../../src/features/review/extras';
import {
  DIAGRAM_GROUP_LABEL_FONT_SIZE,
  DIAGRAM_EDGE_LABEL_FONT_SIZE,
  DIAGRAM_LABEL_FONT_SIZE,
  DIAGRAM_MIN_WIDTH,
  DIAGRAM_NODE_HEIGHT,
  DIAGRAM_NODE_WIDTH,
  DIAGRAM_SUBLABEL_FONT_SIZE,
} from '../../src/features/architecture/diagram';
import {
  LESSON_DIAGRAM_MIN_WIDTH,
  LESSON_EDGE_LABEL_FONT_SIZE,
  LESSON_LABEL_FONT_SIZE,
  LESSON_NODE_HEIGHT,
  LESSON_NODE_WIDTH,
  LESSON_SUBLABEL_FONT_SIZE,
} from '../../src/features/lessons/lesson-diagram';
import {
  demoDb,
  personalDb,
  recordKey,
} from '../../src/repositories/database';
import { finalizeAnswer, rateFlashcard } from '../../src/repositories/learning';
import {
  assertBackupSize,
  backupByteLength,
  exportBackup,
  exportHistoryCsv,
  importBackup,
  MAX_BACKUP_BYTES,
  resetLearningData,
} from '../../src/services/backup';
import {
  clearModeAuxiliary,
  flashcardFavoritesKey,
  noteMetaKey,
  planTargetKey,
  serviceBookmarksKey,
  writeActiveMode,
  writeStoredPreferences,
} from '../../src/services/auxiliary';
import { defaultPreferencesSnapshot } from '../../src/schemas/auxiliary';
import { loadContentCatalog } from '../../src/services/content/loader';
import { useLearningContext } from '../../src/stores/learning-context';
import type { LearningContext } from '../../src/types/context';
import { at, clf, flashcard, question } from './fixtures';

const state = () => useLearningContext.getState();
const context = () => state().context;

function recordInput(q = question(), eventId = 'attempt') {
  return {
    eventId,
    sessionId: 'study',
    question: q,
    selectedAnswers: ['b'],
    answeredAt: at,
    durationMs: 40_000,
    timeZone: 'Asia/Tokyo',
  };
}

beforeEach(async () => {
  localStorage.clear();
  state().setMode('personal');
  state().selectExam(clf.id);
  await Promise.all([personalDb.delete(), demoDb.delete()]);
  await Promise.all([personalDb.open(), demoDb.open()]);
});

describe('C-1 backup size and compact serialization', () => {
  it('uses a 50MB limit and rejects overflow clearly', () => {
    expect(MAX_BACKUP_BYTES).toBe(50 * 1024 * 1024);
    expect(() => assertBackupSize(MAX_BACKUP_BYTES)).not.toThrow();
    expect(() => assertBackupSize(MAX_BACKUP_BYTES + 1)).toThrow('50MB');
  });

  it('round-trips a compact backup over 5MB', async () => {
    const active = context();
    const largeBody = 'x'.repeat(1024);
    const rows = Array.from({ length: 6000 }, (_, index) => ({
      id: `bulk-${index}`,
      examId: clf.id,
      questionId: 'q1',
      body: largeBody,
      createdAt: at,
      updatedAt: at,
    }));
    await personalDb.rows('notes').bulkAdd(rows);
    const serialized = await exportBackup(active, at);
    expect(backupByteLength(serialized)).toBeGreaterThan(5 * 1024 * 1024);
    expect(backupByteLength(serialized)).toBeLessThanOrEqual(MAX_BACKUP_BYTES);
    expect(serialized).not.toContain('\n  "');
    const parsed = JSON.parse(serialized) as { auxiliary?: unknown };
    expect(parsed.auxiliary).toBeDefined();

    await resetLearningData(active, 'all');
    expect(await personalDb.rows('notes').count()).toBe(0);
    await importBackup(active, serialized);
    expect(await personalDb.rows('notes').count()).toBe(6000);
    expect(await exportBackup(active, at)).toBe(serialized);
  }, 30_000);
});

describe('M-1 auxiliary state separation and backup', () => {
  it('clears only demo auxiliary keys during demo reset', () => {
    const personalMeta = JSON.stringify({
      q1: { title: 'personal', tags: ['memo'], favorite: true, serviceId: null },
    });
    const demoMeta = JSON.stringify({
      q1: { title: 'demo', tags: ['sample'], favorite: false, serviceId: null },
    });
    localStorage.setItem(noteMetaKey('personal', clf.id), personalMeta);
    localStorage.setItem(noteMetaKey('demo', clf.id), demoMeta);
    localStorage.setItem(flashcardFavoritesKey('personal', clf.id), JSON.stringify(['card1']));
    localStorage.setItem(flashcardFavoritesKey('demo', clf.id), JSON.stringify(['card1']));
    localStorage.setItem(serviceBookmarksKey('personal', clf.id), JSON.stringify(['amazon-s3']));
    localStorage.setItem(serviceBookmarksKey('demo', clf.id), JSON.stringify(['amazon-s3']));
    localStorage.setItem(planTargetKey('personal', clf.id), JSON.stringify({ targetAccuracy: 70 }));
    localStorage.setItem(planTargetKey('demo', clf.id), JSON.stringify({ targetAccuracy: 80 }));
    localStorage.setItem('clouddrill:session:personal:practice:clf-c02', '{"id":"personal"}');
    localStorage.setItem('clouddrill:session:demo:practice:clf-c02', '{"id":"demo"}');
    writeStoredPreferences('personal', { ...defaultPreferencesSnapshot, theme: 'dark' }, true);
    writeStoredPreferences('demo', { ...defaultPreferencesSnapshot, theme: 'light' }, false);
    writeActiveMode('demo');

    clearModeAuxiliary('demo');

    expect(localStorage.getItem(noteMetaKey('personal', clf.id))).toBe(personalMeta);
    expect(localStorage.getItem(flashcardFavoritesKey('personal', clf.id))).toBe('["card1"]');
    expect(localStorage.getItem(serviceBookmarksKey('personal', clf.id))).toBe('["amazon-s3"]');
    expect(localStorage.getItem(planTargetKey('personal', clf.id))).toBe('{"targetAccuracy":70}');
    expect(localStorage.getItem('clouddrill:session:personal:practice:clf-c02')).toBe(
      '{"id":"personal"}',
    );
    expect(localStorage.getItem('clouddrill:preferences:personal')).toContain('"theme":"dark"');

    expect(localStorage.getItem(noteMetaKey('demo', clf.id))).toBeNull();
    expect(localStorage.getItem(flashcardFavoritesKey('demo', clf.id))).toBeNull();
    expect(localStorage.getItem(serviceBookmarksKey('demo', clf.id))).toBeNull();
    expect(localStorage.getItem(planTargetKey('demo', clf.id))).toBeNull();
    expect(localStorage.getItem('clouddrill:session:demo:practice:clf-c02')).toBeNull();
    expect(localStorage.getItem('clouddrill:preferences:demo')).toBeNull();
  });

  it('backs up and restores personal auxiliary state and stays compatible with old backups', async () => {
    const active = context();
    await finalizeAnswer(active, recordInput());
    const personalMeta = JSON.stringify({
      q1: { title: 'タイトル', tags: ['tag'], favorite: true, serviceId: 'amazon-s3' },
    });
    localStorage.setItem(noteMetaKey('personal', clf.id), personalMeta);
    localStorage.setItem(flashcardFavoritesKey('personal', clf.id), JSON.stringify(['card1']));
    localStorage.setItem(serviceBookmarksKey('personal', clf.id), JSON.stringify(['amazon-s3']));
    localStorage.setItem(planTargetKey('personal', clf.id), JSON.stringify({ targetAccuracy: 75 }));
    const personalPrefs = {
      ...defaultPreferencesSnapshot,
      theme: 'dark' as const,
      onboarded: true,
    };
    writeStoredPreferences('personal', personalPrefs, true);
    writeActiveMode('personal');
    localStorage.setItem(flashcardFavoritesKey('demo', clf.id), JSON.stringify(['demo-card']));
    localStorage.setItem('clouddrill:session:personal:practice:clf-c02', '{"stale":true}');

    const serialized = await exportBackup(active, at);
    const parsed = JSON.parse(serialized) as {
      auxiliary?: {
        preferences: { theme: string; onboarded: boolean };
        exams: Record<string, { noteMeta: Record<string, unknown>; planTarget: unknown }>;
      };
      tables: Record<string, unknown>;
    };
    expect(parsed.auxiliary?.preferences.theme).toBe('dark');
    expect(parsed.auxiliary?.preferences.onboarded).toBe(true);
    expect(parsed.auxiliary?.exams[clf.id]?.noteMeta).toHaveProperty('q1');
    expect(parsed.auxiliary?.exams[clf.id]?.planTarget).toEqual({ targetAccuracy: 75 });

    localStorage.removeItem(noteMetaKey('personal', clf.id));
    localStorage.setItem(flashcardFavoritesKey('personal', clf.id), JSON.stringify([]));
    localStorage.removeItem(serviceBookmarksKey('personal', clf.id));
    localStorage.removeItem(planTargetKey('personal', clf.id));
    writeStoredPreferences('personal', defaultPreferencesSnapshot, true);

    await importBackup(active, serialized);
    expect(localStorage.getItem(noteMetaKey('personal', clf.id))).toBe(personalMeta);
    expect(localStorage.getItem(flashcardFavoritesKey('personal', clf.id))).toBe('["card1"]');
    expect(localStorage.getItem(serviceBookmarksKey('personal', clf.id))).toBe('["amazon-s3"]');
    expect(localStorage.getItem(planTargetKey('personal', clf.id))).toBe('{"targetAccuracy":75}');
    expect(localStorage.getItem('clouddrill:preferences:personal')).toContain('"theme":"dark"');
    expect(localStorage.getItem('clouddrill:session:personal:practice:clf-c02')).toBeNull();
    expect(localStorage.getItem(flashcardFavoritesKey('demo', clf.id))).toBe('["demo-card"]');

    // 補助状態を含まない旧形式バックアップは、現在の補助状態を残して復元する。
    const old = JSON.parse(serialized) as Record<string, unknown>;
    delete old.auxiliary;
    localStorage.setItem(
      noteMetaKey('personal', clf.id),
      JSON.stringify({
        q1: { title: 'keep', tags: [], favorite: false, serviceId: null },
      }),
    );
    await importBackup(active, JSON.stringify(old));
    expect(localStorage.getItem(noteMetaKey('personal', clf.id))).toContain('keep');
  });
});

describe('M-2 answer save failure is not swallowed', () => {
  function answeredSession() {
    const q = question('q1');
    const session = createSession({
      examId: clf.id,
      questions: [q],
      title: '保存失敗テスト',
      preview: false,
      feedback: 'instant',
      now: at,
    });
    const selected = updateItem(session, 0, { selected: ['a'] });
    return answerItem(selected, 0, at + 1000);
  }

  it('keeps the session unfinished on an unknown save error and allows retry', async () => {
    const active = context();
    const session = answeredSession();
    const fail = () => {
      throw new Error('Simulated answer write failure');
    };
    personalDb.rows('answerHistories').hook('creating', fail);
    try {
      await expect(finishSession(active, session)).rejects.toMatchObject({
        name: 'SessionFinishError',
        unsavedCount: 1,
      });
    } finally {
      personalDb.rows('answerHistories').hook('creating').unsubscribe(fail);
    }
    expect(await personalDb.rows('studySessions').count()).toBe(0);
    expect(await personalDb.rows('answerHistories').count()).toBe(0);

    const retried = await finishSession(active, session);
    expect(retried.finishedAt).not.toBeNull();
    expect(retried.items[0]?.answer?.saved).toBe(true);
    expect(await personalDb.rows('studySessions').count()).toBe(1);
    expect(await personalDb.rows('answerHistories').count()).toBe(1);
  });

  it('allows finishing and reports unsaved items when content was updated', async () => {
    const active = context();
    const session = answeredSession();
    const q = session.items[0]!.question;
    await personalDb.rows('contentVersions').put({
      id: recordKey(clf.id, 'questions', q.id),
      examId: clf.id,
      kind: 'questions',
      contentId: q.id,
      version: 2,
      reviewStatus: 'verified',
    });
    const done = await finishSession(active, session);
    expect(done.finishedAt).not.toBeNull();
    expect(done.items[0]?.answer?.saved).toBe(false);
    expect(await personalDb.rows('answerHistories').count()).toBe(0);
    expect(await personalDb.rows('studySessions').count()).toBe(1);
    expect(done).toBeDefined();
  });

  it('rejects non-Error save failure shape through SessionFinishError', () => {
    const error = new SessionFinishError('failed', 2, new Error('root'));
    expect(error.unsavedCount).toBe(2);
  });
});

describe('M-4 flashcards do not consume the question review slots', () => {
  it('keeps due questions in the queue after 30 flashcard ratings', async () => {
    const active = context();
    const q1 = question('q1');
    const q2 = question('q2');
    await finalizeAnswer(active, recordInput(q1, 'incorrect-answer-1'));
    await finalizeAnswer(active, recordInput(q2, 'incorrect-answer-2'));
    for (let index = 0; index < 30; index += 1) {
      await rateFlashcard(active, {
        eventId: `card-rating-${index}`,
        card: flashcard(),
        rating: 'good',
        ratedAt: at + (index + 1) * 1000,
        timeZone: 'Asia/Tokyo',
      });
    }
    const dateKey = '2026-03-09';
    const stat = await personalDb
      .rows('dailyStats')
      .where('[examId+dateKey]')
      .equals([clf.id, dateKey])
      .first();
    expect(stat).toMatchObject({ reviewCount: 0, flashcardCount: 30 });
    const schedules = await personalDb
      .rows('reviewSchedules')
      .where('examId')
      .equals(clf.id)
      .toArray();
    const summary = summarizeReviewQueue({
      schedules,
      activeQuestionIds: new Set([q1.id, q2.id]),
      now: at + 20 * 60_000,
      reviewedToday: stat?.reviewCount ?? 0,
    });
    expect(summary.reviewedToday).toBe(0);
    expect(summary.remainingSlots).toBe(30);
    expect(summary.queue.map((row) => row.questionId).sort()).toEqual([q1.id, q2.id]);
  });
});

describe('M-6 diagrams keep text readable on phones', () => {
  const minArchFont = Math.min(
    DIAGRAM_LABEL_FONT_SIZE,
    DIAGRAM_SUBLABEL_FONT_SIZE,
    DIAGRAM_EDGE_LABEL_FONT_SIZE,
    DIAGRAM_GROUP_LABEL_FONT_SIZE,
  );
  const minLessonFont = Math.min(
    LESSON_LABEL_FONT_SIZE,
    LESSON_SUBLABEL_FONT_SIZE,
    LESSON_EDGE_LABEL_FONT_SIZE,
  );

  it('keeps effective SVG font sizes at 12px or more at the minimum display width', async () => {
    expect(minArchFont).toBeGreaterThanOrEqual(12);
    expect(minLessonFont).toBeGreaterThanOrEqual(12);
    const catalog = await loadContentCatalog();

    for (const problem of catalog.architectures) {
      const sets = [problem.nodes, ...('improvedNodes' in problem ? [problem.improvedNodes] : [])];
      for (const nodes of sets) {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const node of nodes) {
          xs.push(node.x - DIAGRAM_NODE_WIDTH / 2, node.x + DIAGRAM_NODE_WIDTH / 2);
          ys.push(node.y - DIAGRAM_NODE_HEIGHT / 2, node.y + DIAGRAM_NODE_HEIGHT / 2);
        }
        for (const group of problem.groups) {
          if (
            group.x === undefined ||
            group.y === undefined ||
            group.width === undefined ||
            group.height === undefined
          )
            continue;
          xs.push(group.x, group.x + group.width);
          ys.push(group.y, group.y + group.height);
        }
        const width = Math.max(
          200,
          Math.max(...xs) - Math.min(...xs) + 52,
        );
        const displayWidth = Math.max(DIAGRAM_MIN_WIDTH, width);
        const effective = minArchFont * (displayWidth / width);
        expect(effective, `${problem.id}:${effective}`).toBeGreaterThanOrEqual(12);
      }
    }

    for (const lesson of catalog.lessons) {
      const diagram = lesson.diagram;
      if (!diagram) continue;
      const xs = diagram.nodes.flatMap((node) => [
        node.x * 8 - LESSON_NODE_WIDTH / 2,
        node.x * 8 + LESSON_NODE_WIDTH / 2,
      ]);
      const ys = diagram.nodes.flatMap((node) => [
        node.y * 7.6 - LESSON_NODE_HEIGHT / 2,
        node.y * 7.6 + LESSON_NODE_HEIGHT / 2,
      ]);
      const width = xs.length
        ? Math.max(240, Math.max(...xs) - Math.min(...xs) + 56)
        : 800;
      expect(ys.length).toBeGreaterThan(0);
      const displayWidth = Math.max(LESSON_DIAGRAM_MIN_WIDTH, width);
      const effective = minLessonFont * (displayWidth / width);
      expect(effective, `${lesson.id}:${effective}`).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('Minor: CSV formula prefixes and corrupt localStorage', () => {
  it('neutralizes both ASCII and full-width formula prefixes in CSV', async () => {
    const prefixes = ['=', '+', '-', '@', '＝', '＋', '－', '＠'];
    for (const [index, prefix] of prefixes.entries()) {
      const q = question(`formula-${index}`, { question: `${prefix}SUM(1)` });
      await finalizeAnswer(context(), {
        ...recordInput(q, `formula-${index}`),
        selectedAnswers: ['a'],
      });
    }
    const csv = await exportHistoryCsv(context());
    for (const prefix of prefixes) {
      expect(csv).toContain(`"'${prefix}SUM(1)"`);
    }
  });

  it('discards corrupt practice session, preview mock and favorites safely', () => {
    const active = context();
    const badSessionKey = localSessionKey('practice', active);
    localStorage.setItem(badSessionKey, JSON.stringify({ id: 'broken' }));
    expect(loadSession(active as LearningContext)).toBeNull();
    expect(localStorage.getItem(badSessionKey)).toBeNull();

    const badPreviewKey = localSessionKey('mock-preview', active);
    localStorage.setItem(badPreviewKey, '{not-json');
    expect(readPreview(active as LearningContext)).toBeNull();
    expect(localStorage.getItem(badPreviewKey)).toBeNull();

    const favoritesKey = flashcardFavoritesKey('personal', clf.id);
    localStorage.setItem(favoritesKey, JSON.stringify({ not: 'an array' }));
    expect(readFlashcardFavorites(active as LearningContext)).toEqual([]);
    expect(localStorage.getItem(favoritesKey)).toBeNull();
  });
});
