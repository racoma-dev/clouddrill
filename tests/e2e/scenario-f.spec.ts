import { expect, test } from '@playwright/test';
import {
  canonicalRows,
  completeOnboardingViaUi,
  finishCurrentPractice,
  readTable,
  startPracticeOfCount,
  watchPage,
} from './helpers';

test.describe('Scenario F: デモデータ完全分離', () => {
  test.setTimeout(240_000);

  test('通常履歴→デモ(常時バナー/60日データ/演習/初期化)→通常復帰で本人履歴が無損失', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'CLF-C02');

    // 本人の学習履歴を作成する。
    await startPracticeOfCount(page, 5);
    await finishCurrentPractice(page, {
      examId: 'clf-c02',
      correct: false,
      firstRatingLabel: 'もう一度',
    });
    const personalTables = ['answerHistories', 'studySessions', 'questionProgress', 'reviewSchedules'];
    const personalBefore: Record<string, string> = {};
    for (const table of personalTables) {
      personalBefore[table] = canonicalRows(await readTable(page, 'CloudDrillDB', table));
    }

    // デモモードへ移動する。
    await page.goto('/#/demo');
    await expect(page.getByRole('heading', { name: 'デモモード', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'デモを始める', exact: true }).click();

    const bannerText = page.getByText('デモモード: 架空のサンプルデータです');
    await expect(bannerText).toBeVisible({ timeout: 30_000 });

    // 60日分のサンプルデータがデモ専用DBに生成されるまで待つ。
    await expect
      .poll(
        async () =>
          (await readTable<{ examId: string }>(page, 'CloudDrillDemoDB', 'dailyStats')).filter(
            (row) => row.examId === 'clf-c02',
          ).length,
        { timeout: 60_000 },
      )
      .toBe(60);

    const demoDailyStats = (
      await readTable<{ examId: string; dateKey: string }>(page, 'CloudDrillDemoDB', 'dailyStats')
    ).filter((row) => row.examId === 'clf-c02');
    expect(new Set(demoDailyStats.map((row) => row.dateKey)).size).toBe(60);

    // 全画面共通でバナーが出ることをダッシュボード・演習設定・図鑑で確認する。
    for (const route of ['/', '/practice', '/services']) {
      await page.goto(`/#${route}`);
      await expect(bannerText).toBeVisible();
      await expect(page.getByRole('button', { name: '通常モードへ' })).toBeVisible();
    }

    // ダッシュボードに架空の成績が表示されていることを確認する。
    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
    await expect(page.getByText('累計解答数')).toBeVisible();
    const demoAnswersSeedCount = (
      await readTable<{ examId: string }>(page, 'CloudDrillDemoDB', 'answerHistories')
    ).filter((row) => row.examId === 'clf-c02').length;
    expect(demoAnswersSeedCount).toBeGreaterThan(50);

    // デモ内で問題演習を開始し回答・保存する。
    await startPracticeOfCount(page, 5);
    await finishCurrentPractice(page, {
      mode: 'demo',
      examId: 'clf-c02',
      correct: true,
      firstRatingLabel: '簡単',
    });
    await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible();

    await expect
      .poll(async () => {
        const rows = await readTable<{ examId: string }>(
          page,
          'CloudDrillDemoDB',
          'answerHistories',
        );
        return rows.filter((row) => row.examId === 'clf-c02').length;
      })
      .toBe(demoAnswersSeedCount + 5);

    // デモ操作直後の時点でも通常DBが1件も変わっていないこと。
    for (const table of personalTables) {
      expect(canonicalRows(await readTable(page, 'CloudDrillDB', table))).toBe(
        personalBefore[table],
      );
    }

    // デモデータを初期化し、追加分が消えて初期サンプル件数へ戻ることを確認する。
    await page.getByRole('button', { name: '初期化', exact: true }).click();
    await expect(page.getByText('デモデータを初期化しました').first()).toBeVisible({
      timeout: 60_000,
    });
    await expect
      .poll(async () => {
        const rows = await readTable<{ examId: string }>(
          page,
          'CloudDrillDemoDB',
          'answerHistories',
        );
        return rows.filter((row) => row.examId === 'clf-c02').length;
      })
      .toBe(demoAnswersSeedCount);

    // 通常モードへ復帰する。
    await page.getByRole('button', { name: '通常モードへ', exact: true }).click();
    await expect(bannerText).toHaveCount(0, { timeout: 30_000 });
    const modeAfter = await page.evaluate(
      () => JSON.parse(localStorage.getItem('clouddrill:preferences') ?? '{}').state?.mode,
    );
    expect(modeAfter).toBe('personal');

    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();

    // 本人の学習履歴が1件も消えておらず、デモデータも混入していないこと。
    for (const table of personalTables) {
      const rows = await readTable(page, 'CloudDrillDB', table);
      expect(canonicalRows(rows), `${table} が通常モード復帰後に変化しています`).toBe(
        personalBefore[table],
      );
      expect(rows.every((row) => row.examId !== 'demo')).toBe(true);
    }

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
