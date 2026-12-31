import { expect, test } from '@playwright/test';
import {
  canonicalRows,
  completeOnboardingViaUi,
  finishCurrentPractice,
  readTable,
  startPracticeOfCount,
  switchExamViaTopbar,
  watchPage,
} from './helpers';

type AnswerRow = { id: string; examId: string };

test.describe('Scenario C: 資格切り替え', () => {
  test.setTimeout(240_000);

  test('CLF-C02とSAA-C03の学習履歴・復習予定が切替を跨いで完全に保持される', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'CLF-C02');

    // CLF-C02で5問演習し、自己評価・ブックマークも保存する。
    await startPracticeOfCount(page, 5);
    await page.getByRole('button', { name: 'ブックマーク', exact: true }).click();
    await finishCurrentPractice(page, {
      examId: 'clf-c02',
      correct: false,
      firstRatingLabel: '難しい',
    });
    await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible();

    const clfHistoriesBefore = await readTable<AnswerRow>(page, 'CloudDrillDB', 'answerHistories');
    const clfRowsOnly = clfHistoriesBefore.filter((row) => row.examId === 'clf-c02');
    expect(clfRowsOnly.length).toBeGreaterThanOrEqual(5);
    const clfSnapshot = canonicalRows(clfHistoriesBefore as unknown as Record<string, unknown>[]);
    const clfProgressBefore = canonicalRows(
      (await readTable(page, 'CloudDrillDB', 'questionProgress')).filter(
        (row) => row.examId === 'clf-c02',
      ),
    );
    const clfSchedulesBefore = canonicalRows(
      (await readTable(page, 'CloudDrillDB', 'reviewSchedules')).filter(
        (row) => row.examId === 'clf-c02',
      ),
    );
    expect(clfProgressBefore).not.toBe('[]');

    // SAA-C03へ切り替えて別の5問を解く。
    await switchExamViaTopbar(page, 'SAA-C03');
    await startPracticeOfCount(page, 5);
    await finishCurrentPractice(page, {
      examId: 'saa-c03',
      correct: true,
      firstRatingLabel: 'できた',
    });
    await expect(page.getByRole('heading', { name: '演習結果', exact: true })).toBeVisible();

    const allHistories = await readTable<AnswerRow>(page, 'CloudDrillDB', 'answerHistories');
    expect(allHistories.filter((row) => row.examId === 'saa-c03').length).toBeGreaterThanOrEqual(5);
    expect(canonicalRows(allHistories as unknown as Record<string, unknown>[])).not.toBe(
      clfSnapshot,
    );

    // CLF-C02へ戻り、元の学習履歴・進捗・復習予定が1件も失われていないことを確認する。
    await switchExamViaTopbar(page, 'CLF-C02');
    await page.goto('/#/certifications');
    await expect(page.getByRole('heading', { name: '資格を選ぶ' })).toBeVisible();
    const clfRegion = page.getByRole('region', { name: 'CLF-C02 Cloud Practitioner' });
    await expect(clfRegion).toBeVisible();
    await expect(clfRegion).toContainText('選択中');
    await expect(clfRegion).toContainText('5 / 150問');

    const clfHistoriesAfter = (await readTable<AnswerRow>(page, 'CloudDrillDB', 'answerHistories'))
      .filter((row) => row.examId === 'clf-c02');
    expect(canonicalRows(clfHistoriesAfter as unknown as Record<string, unknown>[])).toBe(
      canonicalRows(clfRowsOnly as unknown as Record<string, unknown>[]),
    );
    expect(
      canonicalRows(
        (await readTable(page, 'CloudDrillDB', 'questionProgress')).filter(
          (row) => row.examId === 'clf-c02',
        ),
      ),
    ).toBe(clfProgressBefore);
    expect(
      canonicalRows(
        (await readTable(page, 'CloudDrillDB', 'reviewSchedules')).filter(
          (row) => row.examId === 'clf-c02',
        ),
      ),
    ).toBe(clfSchedulesBefore);

    // ページ再読み込み後のダッシュボード・統計画面でもCLFの履歴が表示される。
    await page.goto('/#/');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByText('CLF-C02').first()).toBeVisible();
    await expect(page.getByText(/監修済み150問中/)).toBeVisible();

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
