import { readFileSync } from 'node:fs';
import { expect, type Browser, type Page } from '@playwright/test';

export type Row = Record<string, unknown>;

export function readContentArray<T = Row>(relativePath: string, keys: string[]): T[] {
  const url = new URL(`../../${relativePath}`, import.meta.url);
  const parsed = JSON.parse(readFileSync(url, 'utf8')) as unknown;
  if (Array.isArray(parsed)) return parsed as T[];
  if (parsed && typeof parsed === 'object') {
    for (const key of keys) {
      const value = (parsed as Record<string, unknown>)[key];
      if (Array.isArray(value)) return value as T[];
    }
    for (const value of Object.values(parsed)) {
      if (Array.isArray(value)) return value as T[];
    }
  }
  throw new Error(`配列データを取得できません: ${relativePath}`);
}

export function watchPage(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const externalRequests: string[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return;
    try {
      if (new URL(url).origin !== origin) externalRequests.push(`${request.method()} ${url}`);
    } catch {
      externalRequests.push(`${request.method()} ${url}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  return { externalRequests, consoleErrors, pageErrors };
}

export async function readTable<T = Row>(
  page: Page,
  dbName: string,
  storeName: string,
): Promise<T[]> {
  const readInBrowser = async (args: {
    dbName: string;
    storeName: string;
  }): Promise<T[]> => {
    const databases = await indexedDB.databases();
    if (!databases.some((db) => db.name === args.dbName)) return [];
    return new Promise<T[]>((resolve, reject) => {
      const request = indexedDB.open(args.dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(args.storeName)) {
          db.close();
          resolve([]);
          return;
        }
        const tx = db.transaction(args.storeName, 'readonly');
        const getAll = tx.objectStore(args.storeName).getAll();
        getAll.onsuccess = () => {
          db.close();
          resolve(getAll.result as T[]);
        };
        getAll.onerror = () => {
          db.close();
          reject(getAll.error);
        };
        tx.onabort = () => {
          db.close();
          reject(new Error(`IndexedDB transaction aborted: ${args.dbName}.${args.storeName}`));
        };
      };
    });
  };
  return page.evaluate(readInBrowser, { dbName, storeName });
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const entry = (value as Record<string, unknown>)[key];
      if (entry !== undefined) sorted[key] = sortKeysDeep(entry);
    }
    return sorted;
  }
  return value;
}

export function canonicalRows(rows: Row[], fields?: string[]): string {
  const pick = (row: Row) => {
    if (!fields) return row;
    return Object.fromEntries(fields.map((key) => [key, row[key]]));
  };
  return JSON.stringify(
    [...rows]
      .map(pick)
      .map(sortKeysDeep)
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}

export function practiceStorageKey(mode: 'personal' | 'demo', examId: string) {
  return `clouddrill:session:${mode}:practice:${examId}`;
}

export type PracticeSessionSnapshot = {
  id: string;
  examId: string;
  index: number;
  finishedAt: number | null;
  feedback: 'instant' | 'end';
  items: Array<{
    selected: string[];
    question: {
      id: string;
      type: 'single' | 'multiple';
      requiredAnswers: number;
      correctAnswers: string[];
      options: Array<{ id: string }>;
    };
    optionOrder: string[];
  }>;
};

export async function readPracticeSession(
  page: Page,
  mode: 'personal' | 'demo',
  examId: string,
): Promise<PracticeSessionSnapshot> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error(`演習セッションが見つかりません: ${key}`);
    return JSON.parse(raw);
  }, practiceStorageKey(mode, examId)) as Promise<PracticeSessionSnapshot>;
}

function optionIdsFor(item: PracticeSessionSnapshot['items'][number], correct: boolean) {
  if (correct) return item.question.correctAnswers;
  const wrongIds = item.question.options
    .map((option) => option.id)
    .filter((id) => !item.question.correctAnswers.includes(id));
  const needed = item.question.requiredAnswers;
  const candidate = [...wrongIds, ...item.question.correctAnswers].slice(0, needed);
  const isCorrect =
    candidate.length === item.question.correctAnswers.length &&
    candidate.every((id) => item.question.correctAnswers.includes(id));
  return isCorrect ? item.question.correctAnswers : candidate;
}

export async function answerCurrentQuestion(
  page: Page,
  options: {
    mode?: 'personal' | 'demo';
    examId?: string;
    correct?: boolean;
    ratingLabel?: string;
  } = {},
) {
  const mode = options.mode ?? 'personal';
  const examId = options.examId ?? 'clf-c02';
  const session = await readPracticeSession(page, mode, examId);
  const index = session.index;
  const item = session.items[index]!;
  const ids = optionIdsFor(item, options.correct ?? false);
  const role = item.question.type === 'single' ? 'radio' : 'checkbox';

  // localStorageのindexが先に進み、DOMがまだ前の問題を表示している瞬間を防ぐ。
  await expect(
    page.getByRole('heading', { name: `問題 ${index + 1} / ${session.items.length}` }),
  ).toBeVisible();
  await expect(page.locator('fieldset input').first()).toHaveAttribute(
    'name',
    item.question.id,
  );

  for (const id of ids) {
    const at = item.optionOrder.indexOf(id);
    const input = page.getByRole(role).nth(at);
    await expect(input).toHaveAttribute('value', id);
    // sr-onlyのinputではなく表示されているlabelを実ユーザーと同様にクリックする。
    await input.locator('xpath=ancestor::label[1]').click();
    await expect(input).toBeChecked();
  }
  await expect
    .poll(async () =>
      readPracticeSession(page, mode, examId).then((s) => s.items[index]!.selected.length),
    )
    .toBe(item.question.requiredAnswers);

  await page.getByRole('button', { name: '回答を確定', exact: true }).click();
  if (options.ratingLabel) {
    const group = page.getByRole('group', { name: '理解度の自己評価' });
    await expect(group).toBeVisible();
    await group
      .getByRole('button', { name: new RegExp(`^${options.ratingLabel}(\\s|$)`) })
      .click();
  }
}

export async function finishCurrentPractice(
  page: Page,
  options: {
    mode?: 'personal' | 'demo';
    examId?: string;
    correct?: boolean;
    firstRatingLabel?: string;
    maxQuestions?: number;
  } = {},
) {
  const mode = options.mode ?? 'personal';
  const examId = options.examId ?? 'clf-c02';
  const initial = await readPracticeSession(page, mode, examId);
  const max = options.maxQuestions ?? initial.items.length;
  expect(max).toBeLessThanOrEqual(initial.items.length);

  for (let step = 0; step < max; step += 1) {
    const current = await readPracticeSession(page, mode, examId);
    expect(current.finishedAt).toBeNull();
    const last = current.index === initial.items.length - 1 || step + 1 === max;
    await answerCurrentQuestion(page, {
      mode,
      examId,
      correct: options.correct ?? false,
      ratingLabel: step === 0 ? options.firstRatingLabel : undefined,
    });
    if (last) {
      await page.getByRole('button', { name: '結果を見る', exact: true }).click();
      break;
    }
    await page.getByRole('button', { name: '次の問題', exact: true }).click();
  }
  await expect(page).toHaveURL(/#\/practice\/result\?session=/, { timeout: 30_000 });
  return readPracticeSession(page, mode, examId);
}

export async function completeOnboardingViaUi(
  page: Page,
  examCode: 'CLF-C02' | 'SAA-C03' = 'CLF-C02',
) {
  await page.goto('/#/welcome');
  await expect(page.getByRole('heading', { name: /AWS認定の学習を/ })).toBeVisible();
  await page.getByRole('link', { name: '学習を始める' }).click();
  await expect(page).toHaveURL(/#\/start$/);
  const radioName =
    examCode === 'CLF-C02' ? /CLF-C02 Cloud Practitioner/ : /SAA-C03 Solutions Architect/;
  await page.getByRole('radio', { name: radioName }).check({ force: true });
  await expect(page.getByRole('radio', { name: radioName })).toBeChecked();
  await page.getByRole('button', { name: '次へ', exact: true }).click();
  await expect(page).toHaveURL(/#\/start\/plan$/);
  await page.getByRole('link', { name: 'ダッシュボードへ' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
}

export async function switchExamViaTopbar(page: Page, code: 'CLF-C02' | 'SAA-C03') {
  await page.getByRole('combobox', { name: '学習する資格' }).click();
  await page.getByRole('option', { name: new RegExp(`^${code}`) }).click();
  await expect(page.getByRole('combobox', { name: '学習する資格' })).toContainText(code);
}

export async function startPracticeOfCount(
  page: Page,
  count: 5 | 10,
) {
  await page.goto('/#/practice');
  await expect(page.getByRole('heading', { name: '問題演習', exact: true })).toBeVisible();
  if (count !== 10) {
    await page.getByRole('combobox', { name: '問題数' }).click();
    await page.getByRole('option', { name: `${count}問`, exact: true }).click();
  }
  await expect(page.getByText(new RegExp(`^${count}問を出題します`))).toBeVisible();
  await page.getByRole('button', { name: '演習を始める', exact: true }).click();
  await expect(page).toHaveURL(/#\/practice\/session$/);
  await expect(page.getByRole('heading', { name: `問題 1 / ${count}` })).toBeVisible();
}

export async function openNewBrowserPage(
  browser: Browser,
  baseURL: string,
  options: Parameters<Browser['newContext']>[0] = {},
) {
  const context = await browser.newContext({
    baseURL,
    serviceWorkers: 'block',
    ...options,
  });
  const page = await context.newPage();
  return { context, page };
}
