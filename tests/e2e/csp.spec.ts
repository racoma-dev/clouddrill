import { expect, test, type Page } from '@playwright/test';
import { readContentArray } from './helpers';

const serviceId = readContentArray<{ id: string }>('content/services/services.json', ['services'])[0]!.id;
const comparisonId = readContentArray<{ id: string }>(
  'content/comparisons/comparisons.json',
  ['comparisons'],
)[0]!.id;
const lessonId = readContentArray<{ id: string }>(
  'content/exams/clf-c02/lessons/lessons.json',
  ['lessons'],
)[0]!.id;
const fillBlankDiagram = readContentArray<{ id: string; pattern: string; reviewStatus: string }>(
  'content/diagrams/diagrams.json',
  ['diagrams'],
).find((item) => item.pattern === 'fill-in-blank' && item.reviewStatus === 'verified')!;
const questionId = readContentArray<{ id: string }>(
  'content/exams/clf-c02/questions/d01.json',
  ['questions'],
)[0]!.id;

const majorRoutes = [
  '/',
  '/welcome',
  '/start',
  '/start/plan',
  '/certifications',
  '/roadmap',
  '/plan',
  '/practice',
  '/exams',
  '/exams/history',
  '/domains',
  '/analytics',
  '/calendar',
  '/stats',
  '/achievements',
  '/review',
  '/review/wrong',
  '/questions',
  '/bookmarks',
  '/notes',
  '/services',
  `/services/${serviceId}`,
  '/comparisons',
  `/comparisons/${comparisonId}`,
  '/diagrams',
  `/diagrams/${fillBlankDiagram.id}`,
  '/flashcards',
  '/lessons',
  `/lessons/${lessonId}`,
  `/questions/${questionId}`,
  '/settings',
  '/data',
  '/help',
  '/references',
  '/demo',
];

type CspViolation = {
  effectiveDirective: string;
  violatedDirective: string;
  blockedURI: string;
  disposition: string;
  sample: string;
};

async function setupCspWatcher(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const externalRequests: string[] = [];
  const consoleCspErrors: string[] = [];
  const consoleAllErrors: string[] = [];
  const pageErrors: string[] = [];
  const violations: Array<{ at: string; violation: CspViolation }> = [];
  let locationLabel = 'init';

  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: CspViolation[] };
    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      w.__cspViolations?.push({
        effectiveDirective: event.effectiveDirective,
        violatedDirective: event.violatedDirective,
        blockedURI: event.blockedURI,
        disposition: event.disposition,
        sample: event.sample,
      });
    });
  });

  page.on('request', (request) => {
    const url = request.url();
    if (/^(data|blob|about):/.test(url)) return;
    try {
      if (new URL(url).origin !== origin) externalRequests.push(`${request.method()} ${url}`);
    } catch {
      externalRequests.push(`${request.method()} ${url}`);
    }
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    consoleAllErrors.push(message.text());
    if (/Content Security Policy|Refused to (execute|load|evaluate|connect|frame|parse)/i.test(message.text())) {
      consoleCspErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const drain = async (label = locationLabel) => {
    const batch = await page.evaluate(() => {
      const w = window as unknown as { __cspViolations?: CspViolation[] };
      const items = w.__cspViolations ?? [];
      w.__cspViolations = [];
      return items;
    });
    for (const item of batch) violations.push({ at: label, violation: item });
  };

  const visit = async (route: string) => {
    locationLabel = route;
    await page.goto(`/#${route}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => {
        const main = document.querySelector('main');
        return main && !main.querySelector('.anim-skeleton') && main.innerText.trim().length > 0;
      },
      null,
      { timeout: 20_000 },
    );
    await drain(`${route} (初期表示)`);
  };

  return {
    externalRequests,
    consoleCspErrors,
    consoleAllErrors,
    pageErrors,
    violations,
    drain,
    visit,
    setLabel: (label: string) => {
      locationLabel = label;
    },
  };
}

test.describe('本番ビルドの Content Security Policy 検証', () => {
  test.setTimeout(300_000);

  test('CSPポリシーが厳格（unsafe-inline/evalスクリプト禁止）であること', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    const scriptSrc = csp!.split(';').map((s) => s.trim()).find((s) => s.startsWith('script-src'))!;
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
  });

  test('全主要ルート・主要操作（演習回答・カード評価・ノートMarkdown・図スロット・設定切替）でCSP違反0・外部通信0', async ({
    page,
    baseURL,
  }) => {
    const csp = await setupCspWatcher(page, baseURL!);
    await page.addInitScript(() => {
      const prefs = JSON.stringify({
        state: {
          theme: 'light',
          certification: 'CLF-C02',
          mode: 'personal',
          reduceMotion: false,
          fontScale: 'normal',
          gamification: true,
          onboarded: true,
          profile: { experience: null, purpose: null, dailyQuestions: 10 },
        },
        version: 0,
      });
      if (!localStorage.getItem('clouddrill:preferences:personal')) {
        localStorage.setItem('clouddrill:preferences:personal', prefs);
        localStorage.setItem('clouddrill:preferences', prefs);
        localStorage.setItem('clouddrill:mode', 'personal');
      }
    });

    for (const route of majorRoutes) {
      await csp.visit(route);
    }

    // --- 演習の回答確定とページ送り ---
    await csp.visit('/practice');
    await page.getByRole('button', { name: '演習を始める', exact: true }).click();
    await expect(page).toHaveURL(/#\/practice\/session$/);
    await page.getByRole('heading', { name: /問題 1 \/ / }).waitFor({ state: 'visible' });
    csp.setLabel('演習セッション操作');
    const submitButton = page.getByRole('button', { name: '回答を確定', exact: true });
    const radios = page.getByRole('radio');
    if ((await radios.count()) > 0) {
      await radios.first().locator('xpath=ancestor::label[1]').click();
    } else {
      const checkboxes = page.getByRole('checkbox');
      const checkboxCount = await checkboxes.count();
      for (let i = 0; i < checkboxCount && !(await submitButton.isEnabled()); i++) {
        const checkbox = checkboxes.nth(i);
        if (!(await checkbox.isChecked())) {
          await checkbox.locator('xpath=ancestor::label[1]').click();
        }
      }
      await expect(submitButton).toBeEnabled();
    }
    await submitButton.click();
    await page.getByRole('button', { name: /次の問題|結果を見る/ }).first().waitFor({ state: 'visible' });
    await csp.drain();

    // --- 単語カードの裏返し・評価 ---
    await csp.visit('/flashcards');
    csp.setLabel('単語カード操作');
    const card = page.locator('button[aria-keyshortcuts="Space"]').first();
    await card.click();
    await page.getByRole('button', { name: /理解できた/ }).last().click();
    await csp.drain();

    // --- ノート作成・Markdownプレビュー ---
    await csp.visit('/notes');
    csp.setLabel('ノートMarkdownプレビュー');
    await page.getByRole('button', { name: '新規作成', exact: true }).click();
    await page.getByLabel('タイトル').fill('CSP検証ノート');
    await page.getByLabel('本文（Markdown）').fill('# 見出し\n\n**強調** `code` [リンク](https://aws.amazon.com/)');
    await page.getByRole('tab', { name: 'プレビュー' }).click();
    await expect(page.locator('[role="tabpanel"]:visible')).toContainText('強調');
    await csp.drain();

    // --- 構成図スロットへの候補配置 ---
    await csp.visit(`/diagrams/${fillBlankDiagram.id}`);
    csp.setLabel('構成図スロット操作');
    await page.getByText('図のテキスト説明を読む').click();
    await page.getByRole('region', { name: '演習' }).waitFor({ state: 'visible' });
    const firstCandidate = page.locator('#candidates-heading + div button').first();
    await firstCandidate.click();
    await csp.drain();

    // --- 設定画面のスイッチ切替とテーマ切替 ---
    await csp.visit('/settings');
    csp.setLabel('設定スイッチ・テーマ切替');
    const reduceSwitch = page.getByRole('switch', { name: '動きを軽減する' });
    await reduceSwitch.click();
    await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true');
    await reduceSwitch.click();
    await expect(page.locator('html')).not.toHaveAttribute('data-reduce-motion', 'true');
    await page.getByRole('button', { name: /^テーマ:/ }).click();
    await page.getByRole('menuitemradio', { name: 'ダーク' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: /^テーマ:/ }).click();
    await page.getByRole('menuitemradio', { name: 'ライト' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await csp.drain();

    // 非同期に遅れて発火する違反も取りこぼさないよう最後に回収する。
    await page.waitForLoadState('networkidle');
    await csp.drain('最終ドレイン');

    expect(csp.consoleCspErrors, `CSPコンソールエラー: ${csp.consoleCspErrors.join('\n')}`).toEqual([]);
    expect(csp.consoleAllErrors, `コンソールエラー: ${csp.consoleAllErrors.join('\n')}`).toEqual([]);
    expect(csp.pageErrors, `未処理例外: ${csp.pageErrors.join('\n')}`).toEqual([]);
    expect(csp.externalRequests, `外部通信: ${csp.externalRequests.join('\n')}`).toEqual([]);
    expect(
      csp.violations,
      `securitypolicyviolation イベント検出 (${csp.violations.length}件): ${JSON.stringify(csp.violations, null, 2)}`,
    ).toEqual([]);
  });
});
