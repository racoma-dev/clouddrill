import { closeSync, ftruncateSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  canonicalRows,
  completeOnboardingViaUi,
  finishCurrentPractice,
  readTable,
  startPracticeOfCount,
  watchPage,
} from './helpers';

const VERIFY_TABLES = [
  'answerHistories',
  'reviewSchedules',
  'questionProgress',
  'dailyStats',
  'bookmarks',
  'studySessions',
] as const;

const NOTE_META_KEY = 'clouddrill:note-meta:personal:clf-c02';
const FLASHCARD_FAV_KEY = 'clouddrill:favorites:flashcards:personal:clf-c02';
const SERVICE_BOOKMARK_KEY = 'clouddrill:bookmarks:services:personal:clf-c02';
const PLAN_TARGET_KEY = 'clouddrill:plan-target:personal:clf-c02';
const PERSONAL_PREFS_KEY = 'clouddrill:preferences:personal';

const originalAuxiliary = {
  noteMeta: {
    'qa-note-1': {
      title: '復元検証ノートメタ',
      tags: ['重要', 'VPC'],
      favorite: true,
      serviceId: 'vpc',
    },
  },
  flashcardFavorites: ['card-clf-001', 'card-clf-002'],
  serviceBookmarks: ['ec2', 'amazon-s3'],
  planTarget: { targetAccuracy: 85 },
};

async function seedExamAuxiliary(page: import('@playwright/test').Page) {
  await page.evaluate(
    (values) => {
      localStorage.setItem('clouddrill:note-meta:personal:clf-c02', JSON.stringify(values.noteMeta));
      localStorage.setItem(
        'clouddrill:favorites:flashcards:personal:clf-c02',
        JSON.stringify(values.flashcardFavorites),
      );
      localStorage.setItem(
        'clouddrill:bookmarks:services:personal:clf-c02',
        JSON.stringify(values.serviceBookmarks),
      );
      localStorage.setItem(
        'clouddrill:plan-target:personal:clf-c02',
        JSON.stringify(values.planTarget),
      );
    },
    originalAuxiliary,
  );
}

async function readExamAuxiliary(page: import('@playwright/test').Page) {
  return page.evaluate(
    ([noteKey, favKey, serviceKey, targetKey]) => ({
      noteMeta: JSON.parse(localStorage.getItem(noteKey) ?? 'null'),
      flashcardFavorites: JSON.parse(localStorage.getItem(favKey) ?? 'null'),
      serviceBookmarks: JSON.parse(localStorage.getItem(serviceKey) ?? 'null'),
      planTarget: JSON.parse(localStorage.getItem(targetKey) ?? 'null'),
    }),
    [NOTE_META_KEY, FLASHCARD_FAV_KEY, SERVICE_BOOKMARK_KEY, PLAN_TARGET_KEY],
  );
}

test.describe('Scenario E: データバックアップと復元', () => {
  test.setTimeout(180_000);

  test('エクスポート→全初期化→復元で履歴・復習・統計・補助状態が一致し、破損/モード不一致JSONで既存データを守る', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'CLF-C02');
    await startPracticeOfCount(page, 5);
    await page.getByRole('button', { name: 'ブックマーク', exact: true }).click();
    await finishCurrentPractice(page, {
      examId: 'clf-c02',
      correct: false,
      firstRatingLabel: '難しい',
    });

    // 補助状態（表示テーマ設定・ノートメタ・単語カードお気に入り・サービスブックマーク・計画目標）を作成。
    await page.getByRole('button', { name: /^テーマ:/ }).click();
    await page.getByRole('menuitemradio', { name: 'ダーク' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await seedExamAuxiliary(page);
    expect(await readExamAuxiliary(page)).toEqual(originalAuxiliary);

    // 実在する列だけでなく行全体を正規化して比較し、列名誤りによる空洞比較を防ぐ。
    const before: Record<string, string> = {};
    for (const table of VERIFY_TABLES) {
      const rows = await readTable(page, 'CloudDrillDB', table);
      before[table] = canonicalRows(rows);
    }
    expect((await readTable(page, 'CloudDrillDB', 'answerHistories')).length).toBe(5);
    expect((await readTable(page, 'CloudDrillDB', 'reviewSchedules')).length).toBeGreaterThan(0);
    expect((await readTable(page, 'CloudDrillDB', 'questionProgress')).length).toBe(5);
    expect((await readTable(page, 'CloudDrillDB', 'dailyStats')).length).toBeGreaterThan(0);
    expect((await readTable(page, 'CloudDrillDB', 'bookmarks')).length).toBeGreaterThan(0);
    expect(before.studySessions).not.toBe('[]');

    await page.goto('/#/data');
    await expect(page.getByRole('heading', { name: 'データ管理' })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSONバックアップを書き出す' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^clouddrill-backup-\d{8}-\d{4}\.json$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const exportedText = readFileSync(downloadPath!, 'utf8');
    const exported = JSON.parse(exportedText) as {
      format: string;
      mode: string;
      tables: Record<string, unknown[]>;
      auxiliary?: {
        preferences: { theme: string; onboarded: boolean };
        exams: Record<
          string,
          {
            noteMeta: unknown;
            flashcardFavorites: string[];
            serviceBookmarks: string[];
            planTarget: { targetAccuracy: number } | null;
          }
        >;
      };
    };
    expect(exported.format).toBe('clouddrill-backup');
    expect(exported.mode).toBe('personal');
    for (const table of VERIFY_TABLES) {
      expect(exported.tables[table], `エクスポートに ${table} が含まれていない`).toBeDefined();
      expect(canonicalRows(exported.tables[table] as Record<string, unknown>[])).toBe(before[table]);
    }
    expect(exported.auxiliary).toBeDefined();
    expect(exported.auxiliary!.preferences.theme).toBe('dark');
    expect(exported.auxiliary!.preferences.onboarded).toBe(true);
    expect(exported.auxiliary!.exams['clf-c02']).toEqual(originalAuxiliary);
    await expect(page.getByText('学習データのバックアップ（JSON）を書き出しました。')).toBeVisible();

    // 全データ初期化（確認ダイアログ経由）。
    await page.getByRole('button', { name: 'すべての学習データを初期化', exact: true }).click();
    const resetDialog = page.getByRole('dialog');
    await expect(
      resetDialog.getByRole('heading', { name: 'すべての学習データを初期化しますか' }),
    ).toBeVisible();
    await resetDialog.getByRole('button', { name: 'すべて初期化する', exact: true }).click();
    await expect(page).toHaveURL(/#\/welcome$/, { timeout: 30_000 });

    expect(await readTable(page, 'CloudDrillDB', 'answerHistories')).toEqual([]);
    expect(await readTable(page, 'CloudDrillDB', 'reviewSchedules')).toEqual([]);
    expect(await readTable(page, 'CloudDrillDB', 'questionProgress')).toEqual([]);
    expect(await readTable(page, 'CloudDrillDB', 'dailyStats')).toEqual([]);
    expect(await readExamAuxiliary(page)).toEqual({
      noteMeta: null,
      flashcardFavorites: null,
      serviceBookmarks: null,
      planTarget: null,
    });
    const prefsAfterReset = await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? '{}').state;
      return { onboarded: state?.onboarded, theme: state?.theme };
    }, PERSONAL_PREFS_KEY);
    expect(prefsAfterReset.onboarded).toBe(false);
    expect(prefsAfterReset.theme).not.toBe('dark');

    // 復元前に別の補助状態を書き込み、復元が既存の残存値を使い回さず上書きすることを確かめる。
    await page.evaluate(() => {
      localStorage.setItem(
        'clouddrill:note-meta:personal:clf-c02',
        JSON.stringify({
          'leftover-note': { title: '初期化後の残存メモ', tags: [], favorite: false, serviceId: null },
        }),
      );
      localStorage.setItem('clouddrill:plan-target:personal:clf-c02', JSON.stringify({ targetAccuracy: 10 }));
    });

    // バックアップから復元する。
    await page.goto('/#/data');
    await expect(page.getByRole('heading', { name: 'データ管理' })).toBeVisible();
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'clouddrill-backup-test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedText),
    });
    const importDialog = page.getByRole('dialog');
    await expect(
      importDialog.getByRole('heading', { name: 'バックアップから復元しますか' }),
    ).toBeVisible();
    await importDialog.getByRole('button', { name: '置き換えて復元する' }).click();
    await expect(page).toHaveURL(/#\/$/, { timeout: 30_000 });

    for (const table of VERIFY_TABLES) {
      const rows = await readTable(page, 'CloudDrillDB', table);
      expect(canonicalRows(rows), `${table} が復元されていません`).toBe(before[table]);
    }
    expect(await readExamAuxiliary(page)).toEqual(originalAuxiliary);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.reload();
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
    await expect(page.getByText('累計解答数')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await readExamAuxiliary(page)).toEqual(originalAuxiliary);
    const prefsAfterRestore = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}').state,
      PERSONAL_PREFS_KEY,
    );
    expect(prefsAfterRestore.theme).toBe('dark');
    expect(prefsAfterRestore.onboarded).toBe(true);

    // 1) 破損JSON
    await page.goto('/#/data');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format": broken-json,,,'),
    });
    await expect(page.getByText(/JSONファイルとして読み込めませんでした/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 2) スキーマ不正JSON
    await page.locator('input[type="file"]').setInputFiles({
      name: 'invalid-schema.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ app: 'other-app', version: 999 })),
    });
    await expect(page.getByText(/バックアップ形式に合いません/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 3) モード不一致JSON（デモ用バックアップを通常モードへ）
    const demoBackup = JSON.stringify({ ...exported, mode: 'demo' });
    await page.locator('input[type="file"]').setInputFiles({
      name: 'demo-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(demoBackup),
    });
    await expect(
      page.getByText(/デモモード用のバックアップは通常モードへ読み込めません/),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 4) 50MB超過ファイル（C-1: サイズ上限で読み込み拒否。スパースファイルで実体50MB+1Bを作る）
    const tmpDir = mkdtempSync(join(tmpdir(), 'cd-qa-oversize-'));
    const oversizePath = join(tmpDir, 'oversize.json');
    const fd = openSync(oversizePath, 'w');
    try {
      ftruncateSync(fd, 50 * 1024 * 1024 + 1);
    } finally {
      closeSync(fd);
    }
    try {
      await page.locator('input[type="file"]').setInputFiles(oversizePath);
      await expect(
        page.getByText('バックアップファイルが50MBを超えています。読み込めません。'),
      ).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }

    // すべての失敗操作の後も既存DBデータ・補助状態が完全一致していること。
    for (const table of VERIFY_TABLES) {
      const rows = await readTable(page, 'CloudDrillDB', table);
      expect(canonicalRows(rows)).toBe(before[table]);
    }
    expect(await readExamAuxiliary(page)).toEqual(originalAuxiliary);

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
