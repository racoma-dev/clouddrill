import { expect, test } from '@playwright/test';
import {
  canonicalRows,
  completeOnboardingViaUi,
  finishCurrentPractice,
  readTable,
  watchPage,
} from './helpers';

test.describe('Scenario D: オフラインと外部通信0', () => {
  test.setTimeout(240_000);

  test('Service Worker準備後にオフライン化しても演習・採点・保存・再読み込み復元が動き外部通信0件', async ({
    page,
    context,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'CLF-C02');
    await page.goto('/#/practice');
    await expect(page.getByRole('heading', { name: '問題演習', exact: true })).toBeVisible();

    await page.evaluate(async () => {
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Service Worker ready timeout')), 30_000),
        ),
      ]);
    });

    // 初回ロード時はページがSWに制御されていない場合があるため、オンラインで1回再読み込みして制御下に入れる。
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    if (!controlled) {
      await page.reload();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
        timeout: 30_000,
      });
    }
    await page.goto('/#/practice');
    await expect(page.getByRole('button', { name: '演習を始める', exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');

    try {
      await context.setOffline(true);
      await expect(
        page.getByText('オフラインです。保存済みの内容は引き続き使えます。'),
      ).toBeVisible();

      // オフラインのままページを再読み込みしてから10問演習する。
      await page.reload();
      await expect(page.getByRole('heading', { name: '問題演習', exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole('button', { name: '演習を始める', exact: true }).click();
      await expect(page).toHaveURL(/#\/practice\/session$/);
      await expect(page.getByRole('heading', { name: '問題 1 / 10' })).toBeVisible();

      await finishCurrentPractice(page, {
        examId: 'clf-c02',
        correct: false,
      });
      await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible();
      await expect(page.getByText(/\/ 10問正解/).first()).toBeVisible();

      const historiesOffline = await readTable<Record<string, unknown>>(
        page,
        'CloudDrillDB',
        'answerHistories',
      );
      expect(historiesOffline.filter((row) => row.examId === 'clf-c02')).toHaveLength(10);
      const sessionsOffline = await readTable<Record<string, unknown>>(
        page,
        'CloudDrillDB',
        'studySessions',
      );
      expect(sessionsOffline.length).toBeGreaterThanOrEqual(1);

      // オフラインのまま結果ページを再読み込みし、採点結果と学習履歴が復元されることを確認する。
      await page.reload();
      await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText(/\/ 10問正解/).first()).toBeVisible();

      const historiesAfterReload = await readTable<Record<string, unknown>>(
        page,
        'CloudDrillDB',
        'answerHistories',
      );
      expect(canonicalRows(historiesAfterReload)).toBe(canonicalRows(historiesOffline));

      await page.goto('/#/');
      await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
      await expect(page.getByText('累計解答数')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    // オフライン時のブラウザのネットワーク到達失敗ログ以外のアプリ由来エラーがないこと。
    expect(
      audit.consoleErrors.filter((line) => !/net::ERR_INTERNET_DISCONNECTED/.test(line)),
    ).toEqual([]);
  });
});
