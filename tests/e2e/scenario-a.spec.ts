import { expect, test } from '@playwright/test';
import {
  finishCurrentPractice,
  practiceStorageKey,
  readTable,
  watchPage,
} from './helpers';

test.describe('Scenario A: 初回学習', () => {
  test.setTimeout(240_000);

  test('初回アクセス→CLF-C02目標設定→実力診断→ダッシュボード→10問演習→結果→誤答復習', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);

    await page.goto('/');
    await expect(page).toHaveURL(/#\/welcome$/);
    await expect(
      page.getByRole('heading', { name: 'AWS認定の学習を、この端末ひとつで。' }),
    ).toBeVisible();

    await page.getByRole('link', { name: '学習を始める' }).click();
    await expect(page).toHaveURL(/#\/start$/);
    const clfRadio = page.getByRole('radio', { name: /CLF-C02 Cloud Practitioner/ });
    await clfRadio.check({ force: true });
    await expect(clfRadio).toBeChecked();
    await page.getByLabel('1日の学習時間（分）').fill('30');
    await page.getByLabel('1日の目標問題数').fill('10');
    await page.getByRole('button', { name: '次へ', exact: true }).click();

    await expect(page).toHaveURL(/#\/start\/plan$/);
    await expect(page.getByRole('heading', { name: '1日の進め方' })).toBeVisible();
    await expect(page.getByText('30').first()).toBeVisible();

    await page.getByRole('link', { name: '実力診断を受ける' }).click();
    await expect(page).toHaveURL(/#\/diagnosis$/);
    await expect(page.getByRole('heading', { name: '初回実力診断' })).toBeVisible();
    const diagnosisButton = page.getByRole('button', { name: /\d+問の診断を始める/ });
    await expect(diagnosisButton).toBeVisible();
    const diagnosisLabel = (await diagnosisButton.textContent()) ?? '';
    const diagnosisCount = Number(diagnosisLabel.match(/(\d+)問/)?.[1] ?? 0);
    expect(diagnosisCount).toBeGreaterThanOrEqual(10);
    await diagnosisButton.click();

    await expect(page).toHaveURL(/#\/practice\/session$/);
    const diagnosisDone = await finishCurrentPractice(page, {
      examId: 'clf-c02',
      correct: false,
      maxQuestions: diagnosisCount,
    });
    expect(diagnosisDone.finishedAt).not.toBeNull();
    await expect(page.getByRole('heading', { name: '初回実力診断の結果' })).toBeVisible();
    await expect(page.getByText('不正解', { exact: true }).first()).toBeVisible();

    await page.locator('#main').getByRole('link', { name: 'ダッシュボード', exact: true }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByText('CLF-C02').first()).toBeVisible();

    // ダッシュボードから通常の10問演習を開始する。
    await page.getByRole('link', { name: '学習を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/practice$/);
    await expect(page.getByRole('heading', { name: '問題演習', exact: true })).toBeVisible();
    await expect(page.getByText(/^10問を出題します/)).toBeVisible();
    await page.getByRole('button', { name: '演習を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/practice\/session$/);
    await expect(page.getByRole('heading', { name: '問題 1 / 10' })).toBeVisible();

    const result = await finishCurrentPractice(page, {
      examId: 'clf-c02',
      correct: false,
      firstRatingLabel: 'もう一度',
    });
    expect(result.items).toHaveLength(10);

    await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible();
    await expect(page.getByText(/10問正解/)).toBeVisible();
    await expect(page.getByText(/CloudDrill.*独自|公式試験の合否とは関係ありません/).first()).toBeVisible();

    const histories = await readTable<{ examId: string }>(
      page,
      'CloudDrillDB',
      'answerHistories',
    );
    expect(histories.filter((row) => row.examId === 'clf-c02').length).toBeGreaterThanOrEqual(
      10 + diagnosisCount,
    );

    // セッション保存領域に完了結果が残っていることも確認する。
    const savedFinished = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.finishedAt as number | null,
      practiceStorageKey('personal', 'clf-c02'),
    );
    expect(savedFinished).not.toBeNull();

    const retryButton = page.getByRole('button', { name: /間違えた\d+問を解き直す/ });
    await expect(retryButton).toBeVisible();
    await retryButton.click();
    await expect(page).toHaveURL(/#\/practice\/session$/);
    await expect(page.getByText('間違えた問題の復習').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /^問題 1 \/ / })).toBeVisible();

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
