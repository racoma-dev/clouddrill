import { expect, test } from '@playwright/test';
import {
  canonicalRows,
  completeOnboardingViaUi,
  finishCurrentPractice,
  readContentArray,
  readPracticeSession,
  readTable,
  startPracticeOfCount,
  watchPage,
} from './helpers';

type ServiceItem = { id: string };
type ComparisonItem = { id: string; title: string };
type QuestionItem = { id: string };
type LessonItem = { id: string };
type DiagramItem = {
  id: string;
  pattern: string;
  reviewStatus: string;
  slots?: Array<{ id: string; label: string }>;
  candidates?: Array<{ id: string; label: string }>;
  validSolutions?: Array<Record<string, string>>;
  options?: Array<{ id: string; label: string }>;
  validOptionIds?: string[];
  correctOptionIds?: string[];
};

const services = readContentArray<ServiceItem>('content/services/services.json', ['services']);
const comparisons = readContentArray<ComparisonItem>('content/comparisons/comparisons.json', [
  'comparisons',
]);
const questions = ['clf-c02', 'saa-c03'].flatMap((examId) =>
  ['d01', 'd02', 'd03', 'd04'].flatMap((domain) =>
    readContentArray<QuestionItem>(
      `content/exams/${examId}/questions/${domain}.json`,
      ['questions'],
    ),
  ),
);
const lessons = [
  ...readContentArray<LessonItem>('content/exams/clf-c02/lessons/lessons.json', ['lessons']),
  ...readContentArray<LessonItem>('content/exams/saa-c03/lessons/lessons.json', ['lessons']),
];
const allDiagrams = readContentArray<DiagramItem>('content/diagrams/diagrams.json', ['diagrams']);

test.describe('Scenario G: ビジュアル学習・主要操作・教材更新耐性', () => {
  test.setTimeout(300_000);

  test('図鑑・比較リンク切れ0・構成図4形式・単語カード・レッスン・ノートXSS・IME・320px・ダーク・廃止耐性', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__xssExecuted = false;
      window.alert = () => {
        (window as unknown as Record<string, unknown>).__xssExecuted = true;
      };
    });
    await completeOnboardingViaUi(page, 'CLF-C02');

    // --- サービス図鑑 ---
    await page.goto('/#/services');
    await expect(page.getByRole('heading', { name: 'サービス図鑑' })).toBeVisible();
    const firstServiceLink = page.locator('main a[href^="#/services/"]').first();
    await expect(firstServiceLink).toBeVisible();
    await firstServiceLink.click();
    await expect(page).toHaveURL(/#\/services\/.+/);
    await expect(page.getByRole('navigation', { name: 'パンくず' })).toBeVisible();
    await expect(page.getByText('見つかりません', { exact: true })).toHaveCount(0);

    // --- サービス比較（25件すべての詳細と内部リンク切れゼロを確認） ---
    await page.goto('/#/comparisons');
    await expect(page.getByRole('heading', { name: 'サービス比較', exact: true })).toBeVisible();
    await expect(page.getByText('25 組を表示（全 25 組）')).toBeVisible();

    const comparisonHrefs = await page
      .locator('main a[href^="#/comparisons/"]')
      .evaluateAll((anchors) => [
        ...new Set(anchors.map((a) => a.getAttribute('href')!).filter(Boolean)),
      ]);
    expect(comparisonHrefs.length).toBe(25);

    const serviceIds = new Set(services.map((item) => item.id));
    const comparisonIds = new Set(comparisons.map((item) => item.id));
    const lessonIds = new Set(lessons.map((item) => item.id));
    const questionIds = new Set(questions.map((item) => item.id));
    const diagramIds = new Set(allDiagrams.map((item) => item.id));
    const staticRoutes = new Set([
      '/',
      '/welcome',
      '/start',
      '/start/plan',
      '/certifications',
      '/diagnosis',
      '/roadmap',
      '/plan',
      '/practice',
      '/exams',
      '/exams/history',
      '/demo',
      '/domains',
      '/analytics',
      '/calendar',
      '/stats',
      '/statistics',
      '/achievements',
      '/review',
      '/review/wrong',
      '/wrong',
      '/mistakes',
      '/questions',
      '/bookmarks',
      '/notes',
      '/services',
      '/compare',
      '/comparisons',
      '/diagrams',
      '/flashcards',
      '/flashcards/run',
      '/lessons',
      '/settings',
      '/settings/data',
      '/data',
      '/help',
      '/references',
    ]);
    const brokenLinks: string[] = [];

    for (const href of comparisonHrefs) {
      await page.goto(`/${href}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.getByText('ページが見つかりません')).toHaveCount(0);
      await expect(page.getByText('比較テーマが見つかりません')).toHaveCount(0);

      const links = await page
        .locator('main a')
        .evaluateAll((anchors) =>
          anchors.map((a) => ({
            href: a.getAttribute('href') ?? '',
            target: a.getAttribute('target') ?? '',
            rel: a.getAttribute('rel') ?? '',
          })),
        );
      for (const link of links) {
        if (link.href.startsWith('https://') || link.href.startsWith('http://')) {
          if (!link.href.startsWith('https://') || !link.rel.includes('noopener') || !link.rel.includes('noreferrer')) {
            brokenLinks.push(`外部リンク属性不正: ${href} -> ${link.href}`);
          }
          continue;
        }
        if (!link.href.startsWith('#/')) {
          brokenLinks.push(`不正な内部href: ${href} -> ${link.href}`);
          continue;
        }
        const pathname = link.href.slice(1).split('?')[0]!;
        const segments = pathname.split('/').filter(Boolean);
        let ok = staticRoutes.has(pathname);
        if (!ok && segments.length === 2) {
          const [root, param] = segments;
          if (root === 'services') ok = serviceIds.has(param!);
          else if (root === 'comparisons' || root === 'compare') ok = comparisonIds.has(param!);
          else if (root === 'lessons') ok = lessonIds.has(param!);
          else if (root === 'questions') ok = questionIds.has(param!);
          else if (root === 'diagrams') ok = diagramIds.has(param!);
        }
        if (!ok) brokenLinks.push(`参照切れ内部リンク: ${href} -> ${link.href}`);
      }
    }
    expect(brokenLinks).toEqual([]);

    // 実クリックで比較→サービス詳細へ遷移できることも確認する。
    await page.goto('/#/comparisons');
    await page.locator('main a[href^="#/comparisons/"]').first().click();
    await expect(page).toHaveURL(/#\/comparisons\/.+/);
    const serviceLinkOnComparison = page.locator('main a[href^="#/services/"]').first();
    await expect(serviceLinkOnComparison).toBeVisible();
    await serviceLinkOnComparison.click();
    await expect(page).toHaveURL(/#\/services\/.+/);
    await expect(page.locator('main h1').first()).toBeVisible();

    // --- 構成図4パターン ---
    const patterns = [
      'fill-in-blank',
      'service-selection',
      'data-flow',
      'architecture-improvement',
    ] as const;
    for (const pattern of patterns) {
      const problem = allDiagrams.find((item) => item.pattern === pattern && item.reviewStatus === 'verified');
      expect(problem, `verified な ${pattern} の構成図問題が存在すること`).toBeTruthy();
      await page.goto(`/#/diagrams/${problem!.id}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText('図のテキスト説明を読む')).toBeVisible();
      await page.getByText('図のテキスト説明を読む').click();
      await expect(page.getByRole('region', { name: '演習' })).toBeVisible();

      if (pattern === 'fill-in-blank') {
        const solution = problem!.validSolutions![0]!;
        for (const slot of problem!.slots!) {
          const candidateId = solution[slot.id]!;
          const candidate = problem!.candidates!.find((c) => c.id === candidateId)!;
          await page
            .locator('button')
            .filter({ has: page.getByText(candidate.label, { exact: true }) })
            .first()
            .click();
          const slotItem = page
            .locator('li')
            .filter({ has: page.getByText(slot.label, { exact: true }) })
            .first();
          await slotItem.locator('button').last().click();
        }
      } else if (pattern === 'service-selection' || pattern === 'architecture-improvement') {
        const ids =
          pattern === 'service-selection'
            ? problem!.validOptionIds!
            : problem!.correctOptionIds!;
        for (const id of ids) {
          const option = problem!.options!.find((o) => o.id === id)!;
          await page
            .locator('button')
            .filter({ has: page.getByText(option.label, { exact: true }) })
            .first()
            .click();
        }
      }

      if (pattern === 'data-flow') {
        // キーボード代替の上下移動ボタンが操作できることを確認する。
        const downButton = page.getByRole('button', { name: /を下に移動$/ }).first();
        await expect(downButton).toBeVisible();
        await downButton.click();
      }

      await page.getByRole('button', { name: '解答を確認', exact: true }).click();
      if (pattern === 'data-flow') {
        await expect(page.getByText('不正解です', { exact: true }).first()).toBeVisible();
        await page.getByRole('button', { name: '完成例を表示' }).click();
        await expect(page.getByText('完成例（正しい処理順）')).toBeVisible();
      } else {
        await expect(page.getByText('正解です', { exact: true }).first()).toBeVisible();
      }
      await expect(page.getByRole('heading', { name: '解説', exact: true })).toBeVisible();
    }

    // --- 単語カード（裏返し＆評価） ---
    await page.goto('/#/flashcards');
    await expect(page.getByRole('heading', { name: '単語カード' })).toBeVisible();
    const cardButton = page.locator('button[aria-keyshortcuts="Space"]').first();
    await expect(cardButton).toHaveAttribute('aria-expanded', 'false');
    await cardButton.click();
    await expect(cardButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('答えを表示中（クリックで表に戻す）')).toBeVisible();

    const ratingButton = page.getByRole('button', { name: /理解できた/ }).last();
    await expect(ratingButton).toBeEnabled();
    await ratingButton.click();
    await expect(page.getByText(/を「理解できた」と評価しました/)).toBeVisible();
    const cardProgress = await readTable(page, 'CloudDrillDB', 'flashcardProgress');
    expect(cardProgress.length).toBeGreaterThanOrEqual(1);

    // --- ミニレッスン ---
    await page.goto('/#/lessons');
    await expect(page.getByRole('heading', { name: 'ミニレッスン' })).toBeVisible();
    await page.locator('main a[href^="#/lessons/"]').first().click();
    await expect(page).toHaveURL(/#\/lessons\/.+/);
    const completeButton = page.getByRole('button', { name: '読了にする' });
    await expect(completeButton).toBeVisible();
    await completeButton.click();
    await expect(page.getByRole('button', { name: '読了済み' })).toBeDisabled();
    await page.reload();
    await expect(page.getByRole('button', { name: '読了済み' })).toBeDisabled();

    // --- 学習ノート XSS 非実行 ---
    await page.goto('/#/notes');
    await expect(page.getByRole('heading', { name: '学習ノート', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '新規作成', exact: true }).click();
    await page.getByLabel('タイトル').fill('QA-XSS-検証ノート');
    const xssPayload =
      '<img src=x onerror="window.__xssExecuted=true"><script>window.__xssExecuted=true</script>\n' +
      '<a href="javascript:window.__xssExecuted=true">bad-link</a>\n' +
      '[clickme](javascript:window.__xssExecuted=true)\n' +
      '**太字の検証**';
    await page.getByLabel('本文（Markdown）').fill(xssPayload);
    await page.getByLabel('タイトル').click();
    await expect(page.getByText('自動保存済み').first()).toBeVisible({ timeout: 10_000 });

    await page.getByRole('tab', { name: 'プレビュー' }).click();
    const preview = page.locator('[role="tabpanel"]:visible');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('<script>');
    await expect(preview.locator('script, img, iframe, object, embed')).toHaveCount(0);
    await expect(preview.locator('a[href^="javascript:"], a[href^="data:"]')).toHaveCount(0);
    await expect(preview.getByText('https:// のリンクのみ開けます').first()).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as Record<string, unknown>).__xssExecuted),
    ).toBe(false);

    await page.reload();
    await page.getByRole('button', { name: /QA-XSS-検証ノート/ }).first().click();
    await page.getByRole('tab', { name: 'プレビュー' }).click();
    await expect(preview.locator('script, img, iframe, object, embed')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as unknown as Record<string, unknown>).__xssExecuted),
    ).toBe(false);

    // --- キーボードショートカット（IME変換中は無視） ---
    await startPracticeOfCount(page, 5);
    await page.locator('#main').focus();
    const selectedBefore = (await readPracticeSession(page, 'personal', 'clf-c02')).items[0]!.selected;
    expect(selectedBefore).toEqual([]);

    await page.evaluate(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', isComposing: true, bubbles: true, cancelable: true }),
      );
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'b', isComposing: true, bubbles: true, cancelable: true }),
      );
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true }),
      );
    });
    expect((await readPracticeSession(page, 'personal', 'clf-c02')).items[0]!.selected).toEqual([]);
    await expect(page.getByRole('button', { name: 'ブックマーク', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // 変換確定後の通常キー入力は効くこと。
    await page.evaluate(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', isComposing: false, bubbles: true, cancelable: true }),
      );
    });
    await expect
      .poll(async () => (await readPracticeSession(page, 'personal', 'clf-c02')).items[0]!.selected.length)
      .toBe(1);

    // --- 320px 横スクロールゼロ ---
    await page.setViewportSize({ width: 320, height: 800 });
    const narrowRoutes = [
      '/',
      '/practice',
      '/services',
      `/comparisons/${comparisons[0]!.id}`,
      '/diagrams',
      '/flashcards',
      '/lessons',
      '/notes',
      '/settings',
      '/data',
      '/help',
    ];
    const overflows: string[] = [];
    for (const route of narrowRoutes) {
      await page.goto(`/#${route}`);
      await page.locator('main h1').first().waitFor({ state: 'visible' });
      const widths = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        inner: window.innerWidth,
      }));
      if (widths.doc > widths.inner || widths.body > widths.inner) {
        overflows.push(`${route}: doc=${widths.doc}, body=${widths.body}, inner=${widths.inner}`);
      }
    }
    expect(overflows).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 720 });

    // --- ダークモード切替 ---
    await page.getByRole('button', { name: /^テーマ:/ }).click();
    await page.getByRole('menuitemradio', { name: 'ダーク' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe('rgb(11, 17, 32)');

    await page.getByRole('button', { name: /^テーマ:/ }).click();
    await page.getByRole('menuitemradio', { name: 'ライト' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // --- 教材更新耐性：廃止・削除された問題への参照があってもクラッシュせず、履歴スナップショットを保持 ---
    await startPracticeOfCount(page, 5);
    await finishCurrentPractice(page, { examId: 'clf-c02', correct: true });
    const historySnapshotBefore = canonicalRows(
      await readTable(page, 'CloudDrillDB', 'answerHistories'),
    );

    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('CloudDrillDB');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('bookmarks', 'readwrite');
          tx.objectStore('bookmarks').put({
            id: JSON.stringify(['clf-c02', 'removed-by-update-question']),
            examId: 'clf-c02',
            questionId: 'removed-by-update-question',
            createdAt: Date.now(),
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
        req.onerror = () => reject(req.error);
      });
    });
    await page.goto('/#/bookmarks');
    await expect(
      page.getByText('この教材は現在利用できません（アーカイブ）'),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByText('removed-by-update-question').first()).toBeVisible();
    expect(canonicalRows(await readTable(page, 'CloudDrillDB', 'answerHistories'))).toBe(
      historySnapshotBefore,
    );

    expect(audit.externalRequests).toEqual([]);
    expect(audit.pageErrors).toEqual([]);
    expect(audit.consoleErrors).toEqual([]);
  });
});
