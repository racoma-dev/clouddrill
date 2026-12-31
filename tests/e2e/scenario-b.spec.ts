import { expect, test } from '@playwright/test';
import { completeOnboardingViaUi, readTable, watchPage } from './helpers';

type MockRow = {
  id: string;
  examId: string;
  endsAt: number;
  startedAt: number;
  answers: Record<string, string[]>;
  flaggedIds: string[];
  items: Array<{ question: { id: string; requiredAnswers: number } }>;
  submittedAt: number | null;
};

test.describe('Scenario B: 模擬試験', () => {
  test.setTimeout(180_000);

  test('SAA-C03 65問130分・回答/フラグ/再読み込み復元・提出と換算スコア注記・誤答復習', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'SAA-C03');

    await page.goto('/#/exams');
    await expect(page.getByRole('heading', { name: '模擬試験', exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByText('SAA-C03').first()).toBeVisible();
    await expect(page.getByText('65 / 65問')).toBeVisible();
    await expect(page.getByText('130分', { exact: true })).toBeVisible();
    await expect(page.getByText(/公式の換算スコア/).first()).toBeVisible();

    await page.getByRole('button', { name: '模試を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/exams\/saa-c03/);
    await expect(page.getByRole('heading', { name: '問題 1 / 65' })).toBeVisible();

    const before = await readTable<MockRow>(page, 'CloudDrillDB', 'mockExamSessions');
    const open = before.filter((row) => row.submittedAt === null);
    expect(open).toHaveLength(1);
    const sessionRow = open[0]!;
    expect(sessionRow.examId).toBe('saa-c03');
    expect(sessionRow.items).toHaveLength(65);
    expect(sessionRow.endsAt - sessionRow.startedAt).toBe(130 * 60_000);

    // 1問目の選択肢を選び、見直しフラグを付ける。
    const q1 = sessionRow.items[0]!.question;
    const role1 = q1.requiredAnswers === 1 ? 'radio' : 'checkbox';
    for (let i = 0; i < q1.requiredAnswers; i += 1) {
      const input = page.getByRole(role1).nth(i);
      await input.locator('xpath=ancestor::label[1]').click();
      await expect(input).toBeChecked();
    }
    await page.getByRole('button', { name: '見直しに追加', exact: true }).click();
    await expect(page.getByRole('button', { name: '見直しに追加済み' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // 次の問題にも回答し、一覧から1問目へ戻る。
    await page.getByRole('button', { name: '次へ', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: '問題 2 / 65' })).toBeVisible();
    const q2 = sessionRow.items[1]!.question;
    const role2 = q2.requiredAnswers === 1 ? 'radio' : 'checkbox';
    for (let i = 0; i < q2.requiredAnswers; i += 1) {
      const input = page.getByRole(role2).nth(i);
      await input.locator('xpath=ancestor::label[1]').click();
      await expect(input).toBeChecked();
    }

    await expect
      .poll(async () => {
        const rows = await readTable<MockRow>(page, 'CloudDrillDB', 'mockExamSessions');
        const current = rows.find((row) => row.id === sessionRow.id);
        return (
          current &&
          current.flaggedIds.length === 1 &&
          Object.keys(current.answers).filter((key) => current.answers[key]!.length > 0).length ===
            2
        );
      })
      .toBe(true);

    const savedBeforeReload = (
      await readTable<MockRow>(page, 'CloudDrillDB', 'mockExamSessions')
    ).find((row) => row.id === sessionRow.id)!;
    const clockBefore = await page
      .locator('p.font-mono')
      .filter({ hasText: /残り時間|残りわずか/ })
      .first()
      .textContent();
    const parseClock = (text: string | null) => {
      const trimmed = (text ?? '').trim();
      const hms = trimmed.match(/(\d+):(\d{2}):(\d{2})/);
      if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
      const ms = trimmed.match(/(\d+):(\d{2})/);
      return ms ? Number(ms[1]) * 60 + Number(ms[2]) : -1;
    };
    const remainingBeforeSec = parseClock(clockBefore ?? '');
    expect(remainingBeforeSec).toBeGreaterThan(120 * 60);

    page.on('dialog', (dialog) => void dialog.accept());
    await page.reload();

    // 再読み込み後は未回答の先頭（1・2問目に回答済みなので3問目）から継続し、回答済み数は保持される。
    await expect(page.getByRole('heading', { name: '問題 3 / 65' })).toBeVisible({
      timeout: 30_000,
    });
    // 問題一覧パネル（狭い画面では「一覧」ダイアログ）から2問目が回答済みであることを確認する。
    const gridButton = page.getByRole('button', { name: '一覧', exact: true });
    if (await gridButton.isVisible()) {
      await gridButton.click();
      const navDialog = page.getByRole('dialog');
      await expect(
        navDialog.getByRole('button', { name: /問題2、回答済み/ }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(navDialog).toHaveCount(0);
    } else {
      await expect(
        page.locator('aside[aria-label="問題一覧"]').getByRole('button', { name: /問題2、回答済み/ }),
      ).toBeVisible();
    }

    const clockAfterLocator = page
      .locator('p.font-mono')
      .filter({ hasText: /残り時間|残りわずか/ })
      .first();
    await expect(clockAfterLocator).toBeVisible();
    const remainingAfterSec = parseClock(await clockAfterLocator.textContent());
    const expectedRemainingSec = Math.floor((sessionRow.endsAt - Date.now()) / 1000);
    expect(Math.abs(remainingAfterSec - expectedRemainingSec)).toBeLessThanOrEqual(15);
    expect(remainingAfterSec).toBeLessThanOrEqual(remainingBeforeSec);

    // 1問目へ移動し、選択状態とフラグが復元されていることを確認する。
    if (await gridButton.isVisible()) {
      await gridButton.click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /問題1、回答済み、見直し/ })
        .click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } else {
      await page
        .locator('aside[aria-label="問題一覧"]')
        .getByRole('button', { name: /問題1、回答済み、見直し/ })
        .click();
    }
    await expect(page.getByRole('heading', { name: '問題 1 / 65' })).toBeVisible();
    await expect(page.getByRole('button', { name: '見直しに追加済み' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const checkedValues = await page
      .locator('fieldset input:checked')
      .evaluateAll((inputs) => inputs.map((el) => (el as HTMLInputElement).value).sort());
    expect(checkedValues).toEqual([...savedBeforeReload.answers[q1.id]!].sort());
    expect(
      savedBeforeReload.answers[q1.id]?.length ?? 0,
    ).toBeGreaterThan(0);

    // 確認ダイアログを経て提出する。
    await page.getByRole('button', { name: '提出する', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: '模試を提出しますか' })).toBeVisible();
    await dialog.getByRole('button', { name: '提出する', exact: true }).click();

    await expect(page).toHaveURL(/#\/exams\/saa-c03\/result\?session=/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: '模擬試験の結果' })).toBeVisible();
    await expect(page.getByText(/CloudDrill 独自評価（採点対象50問）/).first()).toBeVisible();
    await expect(
      page.getByText(/公式の換算スコア（100〜1000点）ではなく、合否を予測・保証しません/),
    ).toBeVisible();
    await expect(page.getByText(/合格に必要な換算スコアは\s*720/)).toBeVisible();

    const results = await readTable<{ id: string; summary: { total: number; unscored: number } }>(
      page,
      'CloudDrillDB',
      'mockExamResults',
    );
    expect(results).toHaveLength(1);
    expect(results[0]!.summary.total).toBe(50);
    expect(results[0]!.summary.unscored).toBe(15);

    const reviewButton = page.getByRole('button', { name: '間違えた問題を復習する' });
    await expect(reviewButton).toBeVisible();
    await reviewButton.click();
    await expect(page).toHaveURL(/#\/practice\/session$/);
    await expect(page.getByText('模試で間違えた問題').first()).toBeVisible();

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });

  test('制限時間到達時およびendsAtが過去の状態でのリロードで自動提出・採点結果表示が行われる', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await completeOnboardingViaUi(page, 'CLF-C02');

    const shiftDeadline = async (mode: 'near-future' | 'past') => {
      return page.evaluate(
        async (nextMode) => {
          const now = Date.now();
          await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open('CloudDrillDB');
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const db = req.result;
              const tx = db.transaction('mockExamSessions', 'readwrite');
              const store = tx.objectStore('mockExamSessions');
              const getAll = store.getAll();
              getAll.onsuccess = () => {
                type StoredSession = {
                  id: string;
                  startedAt: number;
                  endsAt: number;
                  lastObservedAt: number;
                  submittedAt: number | null;
                  studyEvents?: Array<{ at: number; kind: string }>;
                  [key: string]: unknown;
                };
                const openRows = (getAll.result as StoredSession[]).filter(
                  (row) => row.submittedAt === null,
                );
                if (openRows.length !== 1) {
                  reject(new Error(`未提出セッション数が不正: ${openRows.length}`));
                  return;
                }
                const row = openRows[0]!;
                const targetEndsAt =
                  nextMode === 'near-future'
                    ? now + 12_000
                    : Math.floor((row.startedAt + now) / 2);
                if (targetEndsAt <= row.startedAt) {
                  reject(new Error('endsAt が startedAt を下回りました'));
                  return;
                }
                const updated = {
                  ...row,
                  endsAt: targetEndsAt,
                  lastObservedAt: nextMode === 'past' ? targetEndsAt : row.lastObservedAt,
                  studyEvents: (row.studyEvents ?? []).filter((e) => e.at <= targetEndsAt),
                };
                store.put(updated);
              };
              tx.oncomplete = () => {
                db.close();
                resolve();
              };
              tx.onerror = () => {
                db.close();
                reject(tx.error);
              };
            };
          });
        },
        mode,
      );
    };

    // --- A. セッション画面の残り時間が0に到達した際の自動提出（リロードなし） ---
    await page.goto('/#/exams');
    await expect(page.getByRole('heading', { name: '模擬試験', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '模試を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/exams\/clf-c02/);
    await expect(page.getByRole('heading', { name: /^問題 \d+ \/ / })).toBeVisible();

    const firstQ = page.locator('fieldset input').first();
    await firstQ.locator('xpath=ancestor::label[1]').click();
    await expect(firstQ).toBeChecked();

    await shiftDeadline('near-future');
    // SPA内でダッシュボードへ遷移してから模試セッションへ戻り、最新のendsAtをReact stateへ載せる。
    await page.evaluate(() => {
      window.location.hash = '#/';
    });
    await expect(page.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
    await page.evaluate(() => {
      window.location.hash = '#/exams/clf-c02';
    });
    await expect(page.getByRole('heading', { name: /^問題 \d+ \/ / })).toBeVisible();

    // 手動操作なしで制限時間到達→自動提出→結果画面へ遷移する。
    await expect(page).toHaveURL(/#\/exams\/clf-c02\/result\?session=/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: '模擬試験の結果' })).toBeVisible();
    await expect(page.getByText('制限時間になったため自動で提出しました。')).toBeVisible();

    const afterFirstTimeout = await readTable<MockRow & { timedOut?: boolean }>(
      page,
      'CloudDrillDB',
      'mockExamSessions',
    );
    expect(afterFirstTimeout).toHaveLength(1);
    expect(afterFirstTimeout[0]!.submittedAt).toBe(afterFirstTimeout[0]!.endsAt);
    const resultsAfterFirst = await readTable<{
      id: string;
      timedOut: boolean;
      submittedAt: number;
      summary: { total: number };
    }>(page, 'CloudDrillDB', 'mockExamResults');
    expect(resultsAfterFirst).toHaveLength(1);
    expect(resultsAfterFirst[0]!.timedOut).toBe(true);
    expect(resultsAfterFirst[0]!.submittedAt).toBe(afterFirstTimeout[0]!.endsAt);
    expect(resultsAfterFirst[0]!.summary.total).toBeGreaterThan(0);

    // --- B. endsAt が過去になった状態でリロードした際の自動提出 ---
    await page.goto('/#/exams');
    await expect(page.getByRole('heading', { name: '模擬試験', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '模試を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/exams\/clf-c02/);
    await expect(page.getByRole('heading', { name: /^問題 \d+ \/ / })).toBeVisible();

    const secondQ = page.locator('fieldset input').first();
    await secondQ.locator('xpath=ancestor::label[1]').click();
    await expect(secondQ).toBeChecked();
    await shiftDeadline('past');

    page.on('dialog', (dialog) => void dialog.accept());
    await page.reload();
    await expect(page).toHaveURL(/#\/exams\/clf-c02\/result\?session=/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: '模擬試験の結果' })).toBeVisible();
    await expect(page.getByText('制限時間になったため自動で提出しました。')).toBeVisible();

    const sessionsAtEnd = await readTable<MockRow>(page, 'CloudDrillDB', 'mockExamSessions');
    expect(sessionsAtEnd).toHaveLength(2);
    expect(sessionsAtEnd.filter((row) => row.submittedAt === null)).toEqual([]);
    const resultsAtEnd = await readTable<{ id: string; timedOut: boolean; summary: { total: number } }>(
      page,
      'CloudDrillDB',
      'mockExamResults',
    );
    expect(resultsAtEnd).toHaveLength(2);
    expect(resultsAtEnd.every((row) => row.timedOut && row.summary.total > 0)).toBe(true);

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
