import { describe, expect, it } from 'vitest';
import { searchEntries, type SearchEntry } from '../../src/components/layout/search-index';
import {
  answerItem,
  createSession,
  selectDiagnosis,
  updateItem,
} from '../../src/features/quiz/practice';
import { shortcutFor } from '../../src/features/quiz/shortcuts';
import { buildSelection } from '../../src/features/mock-exam/store';
import { stageStatus } from '../../src/features/roadmap/status';
import type { Question } from '../../src/types/content';
import { clf as exam, question } from './fixtures';

function key(value: string, target: Element = document.body, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: value, ...init });
  Object.defineProperty(event, 'target', { value: target });
  return event;
}

describe('quiz shortcuts', () => {
  it('maps keys', () => {
    expect(shortcutFor(key('2'), false)).toEqual({ name: 'choose', index: 1 });
    expect(shortcutFor(key('B'), false)).toEqual({ name: 'bookmark' });
  });
  it('ignores text input, IME, modifiers and dialogs', () => {
    expect(shortcutFor(key('b', document.createElement('textarea')), false)).toBeNull();
    expect(shortcutFor(key('1', document.createElement('input')), false)).toBeNull();
    expect(shortcutFor(key('Enter', document.body, { isComposing: true }), false)).toBeNull();
    expect(shortcutFor(key('k', document.body, { ctrlKey: true }), false)).toBeNull();
    expect(shortcutFor(key('1'), true)).toBeNull();
  });
  it('keeps native behaviour of buttons and radios', () => {
    const radio = document.createElement('input');
    radio.type = 'radio';
    expect(shortcutFor(key('ArrowRight', radio), false)).toBeNull();
    expect(shortcutFor(key('Enter', radio), false)).toEqual({ name: 'confirm' });
    expect(shortcutFor(key('Enter', document.createElement('button')), false)).toBeNull();
  });
});

describe('study sessions', () => {
  const questions: Question[] = exam.domains.flatMap((domain) =>
    Array.from({ length: 6 }, (_, index) => ({
      ...question(),
      id: `${domain.id}-${index}`,
      domain: domain.id,
      reviewStatus: 'draft' as const,
    })),
  );

  it('confirms an answer only with the required count', () => {
    const session = createSession({
      examId: exam.id,
      questions: questions.slice(0, 1),
      title: 't',
      preview: true,
      feedback: 'instant',
      now: 1000,
    });
    expect(answerItem(session, 0, 2000).items[0]?.answer).toBeUndefined();
    const selected = updateItem(session, 0, { selected: [...questions[0]!.correctAnswers] });
    expect(answerItem(selected, 0, 2000).items[0]?.answer?.snapshot.correct).toBe(true);
  });

  it('balances the diagnosis across domains', () => {
    const picked = selectDiagnosis(questions, exam, 1);
    for (const domain of exam.domains) {
      const count = picked.filter((question) => question.domain === domain.id).length;
      expect(count).toBeGreaterThanOrEqual(Math.floor(16 / exam.domains.length));
    }
  });

  it('builds a preview mock from unverified questions without relabelling them', () => {
    expect(buildSelection(questions, exam, false, 1).items).toHaveLength(0);
    const preview = buildSelection(questions, exam, true, 1);
    expect(preview.items.length).toBeGreaterThan(0);
    expect(preview.items.every((item) => item.question.reviewStatus === 'draft')).toBe(true);
    expect(preview.shortened).toBe(true);
  });

  it('keeps an untouched stage as not started', () => {
    expect(
      stageStatus({
        questions,
        target: 10,
        progress: new Map(),
        dueIds: new Set(),
        completed: false,
        lessonDone: false,
      }),
    ).toBe('new');
  });
});

describe('search', () => {
  const entry = (title: string, preview: boolean): SearchEntry => ({
    key: title,
    group: 'サービス',
    title,
    text: '',
    path: '/',
    preview,
  });
  it('excludes unverified content unless requested and normalizes width', () => {
    const entries = [entry('Amazon S3', false), entry('Amazon S3 Glacier', true)];
    expect(searchEntries(entries, 'ｓ３', false)).toHaveLength(1);
    expect(searchEntries(entries, 's3', true)).toHaveLength(2);
  });
});
