import { expect, test } from '@playwright/test';
import { readContentArray, watchPage } from './helpers';

const firstDomainId = readContentArray<{ id: string }>(
  'content/exams/clf-c02/exam-config.json',
  ['domains'],
)[0]!.id;

const serviceId = readContentArray<{ id: string }>('content/services/services.json', ['services'])[0]!.id;
const comparisonId = readContentArray<{ id: string }>(
  'content/comparisons/comparisons.json',
  ['comparisons'],
)[0]!.id;
const diagramId = readContentArray<{ id: string }>('content/diagrams/diagrams.json', ['diagrams'])[0]!
  .id;
const lessonId = readContentArray<{ id: string }>(
  'content/exams/clf-c02/lessons/lessons.json',
  ['lessons'],
)[0]!.id;
const questionId = readContentArray<{ id: string }>(
  'content/exams/clf-c02/questions/d01.json',
  ['questions'],
)[0]!.id;

const allStaticRoutes = [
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
];

const allRoutes = [
  ...allStaticRoutes,
  '/domains/' + firstDomainId,
  `/services/${serviceId}`,
  `/comparisons/${comparisonId}`,
  `/compare/${comparisonId}`,
  `/diagrams/${diagramId}`,
  `/lessons/${lessonId}`,
  `/questions/${questionId}`,
  '/exams/clf-c02',
  '/exams/saa-c03',
  '/non-existent-route-qa',
];

async function seedOnboardedPreference(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('clouddrill:preferences')) {
      localStorage.setItem(
        'clouddrill:preferences',
        JSON.stringify({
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
        }),
      );
    }
  });
}

test.describe('レスポンシブ・アクセシビリティ・外部通信・コンソール監査', () => {
  test.setTimeout(300_000);

  test('全34画面以上の全ルートで外部通信0・コンソールエラー0・未処理例外0・ページタイトル正常', async ({
    page,
    baseURL,
  }) => {
    const audit = watchPage(page, baseURL!);
    await seedOnboardedPreference(page);

    const routeProblems: string[] = [];
    for (const route of allRoutes) {
      await page.goto(`/#${route}`);
      await page.waitForFunction(
        () => {
          const main = document.querySelector('main');
          return main && !main.querySelector('.anim-skeleton') && main.innerText.trim().length > 0;
        },
        null,
        { timeout: 20_000 },
      );
      await expect(page.locator('main')).toBeVisible();
      const title = await page.title();
      if (!title.endsWith('| CloudDrill')) {
        routeProblems.push(`${route}: document.title = ${title}`);
      }
      const mainText = (await page.locator('main').innerText()).trim();
      if (mainText.length < 2) routeProblems.push(`${route}: main本文が空または極端に短い`);
      const htmlLang = await page.getByRole('main').evaluate(() => document.documentElement.lang);
      if (htmlLang !== 'ja') routeProblems.push(`${route}: lang=${htmlLang}`);
    }

    expect(routeProblems, routeProblems.join('\n')).toEqual([]);
    expect(audit.externalRequests, audit.externalRequests.join('\n')).toEqual([]);
    expect(audit.pageErrors, audit.pageErrors.join('\n')).toEqual([]);
    expect(audit.consoleErrors, audit.consoleErrors.join('\n')).toEqual([]);
  });

  test('320/390/768/1440pxで横スクロールはみ出し0（主要22ルート＋詳細画面）', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await seedOnboardedPreference(page);

    const targetRoutes = [
      ...allStaticRoutes.filter((r) =>
        [
          '/',
          '/welcome',
          '/certifications',
          '/roadmap',
          '/practice',
          '/exams',
          '/diagrams',
          '/services',
          '/comparisons',
          '/flashcards',
          '/lessons',
          '/review',
          '/analytics',
          '/calendar',
          '/stats',
          '/plan',
          '/achievements',
          '/notes',
          '/settings',
          '/data',
          '/help',
          '/references',
        ].includes(r),
      ),
      `/comparisons/${comparisonId}`,
      `/services/${serviceId}`,
      `/diagrams/${diagramId}`,
      `/lessons/${lessonId}`,
      `/questions/${questionId}`,
    ];

    const overflows: string[] = [];
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of targetRoutes) {
        await page.goto(`/#${route}`);
        await page.waitForFunction(
          () => {
            const main = document.querySelector('main');
            return main && !main.querySelector('.anim-skeleton');
          },
          null,
          { timeout: 20_000 },
        );
        await expect(page.locator('main')).toBeVisible();
        const result = await page.evaluate(() => {
          const limit = window.innerWidth;
          const docWidth = document.documentElement.scrollWidth;
          if (docWidth <= limit) return null;
          const offenders = Array.from(document.querySelectorAll('main *'))
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              if (style.position === 'fixed' || rect.width === 0) return false;
              // overflow-x-auto の内側のテーブル等はページの横スクロールを起こさないので除外。
              let parent = el.parentElement;
              let insideScroller = false;
              while (parent && parent !== document.body) {
                const ps = getComputedStyle(parent);
                if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
                  insideScroller = true;
                  break;
                }
                parent = parent.parentElement;
              }
              return !insideScroller && rect.right > limit + 1;
            })
            .slice(0, 5)
            .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 80)}`);
          return `doc=${docWidth}, limit=${limit}, offenders=${offenders.join(' | ')}`;
        });
        if (result) overflows.push(`${route} @${width}px: ${result}`);
      }
    }
    expect(overflows, overflows.join('\n')).toEqual([]);
  });

  test('ライト/ダーク両モードの本文コントラスト・prefers-reduced-motion・スキップリンク・44pxタッチ領域', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);

    const reducedContext = await browser.newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    try {
      const reducedPage = await reducedContext.newPage();
      await seedOnboardedPreference(reducedPage);
      await reducedPage.goto('/#/');
      await expect(reducedPage.getByRole('heading', { name: 'ダッシュボード', exact: true })).toBeVisible();
      expect(await reducedPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
        true,
      );
      const animDuration = await reducedPage.locator('.anim-page').first().evaluate((el) =>
        getComputedStyle(el).animationDuration,
      );
      expect(parseFloat(animDuration)).toBeLessThanOrEqual(0.01);

      // スキップリンクが最初のTabでフォーカスされ、画面上に現れること。
      await reducedPage.keyboard.press('Tab');
      const skipLink = reducedPage.locator('a').filter({ hasText: '本文へ移動' }).first();
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toBeInViewport();

      // アプリ内の動き軽減設定でも data-reduce-motion が付くこと。
      await reducedPage.goto('/#/settings');
      await reducedPage.getByRole('switch', { name: '動きを軽減する' }).click();
      await expect(reducedPage.locator('html')).toHaveAttribute('data-reduce-motion', 'true');
    } finally {
      await reducedContext.close();
    }

    // ライト・ダークで本文と補助文字のコントラスト比を測定する。
    for (const theme of ['light', 'dark'] as const) {
      const themeContext = await browser.newContext({
        baseURL,
        viewport: { width: 1440, height: 900 },
      });
      try {
        const themePage = await themeContext.newPage();
        await themePage.addInitScript((t) => {
          localStorage.setItem(
            'clouddrill:preferences',
            JSON.stringify({
              state: {
                theme: t,
                certification: 'CLF-C02',
                mode: 'personal',
                reduceMotion: false,
                fontScale: 'normal',
                gamification: true,
                onboarded: true,
                profile: { experience: null, purpose: null, dailyQuestions: 10 },
              },
              version: 0,
            }),
          );
        }, theme);
        for (const route of ['/', '/practice', '/services']) {
          await themePage.goto(`/#${route}`, { waitUntil: 'networkidle' });
          await expect(themePage.locator('main h1').first()).toBeVisible();
          await expect(themePage.locator('html')).toHaveAttribute('data-theme', theme);
          const contrast = await themePage.evaluate(() => {
            const parseRgb = (s: string): [number, number, number] => {
              const m = s.match(/[\d.]+/g);
              return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [0, 0, 0];
            };
            const lum = (rgb: [number, number, number]) => {
              const c = rgb.map((v) => {
                const x = v / 255;
                return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
              });
              return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
            };
            const effectiveBg = (el: HTMLElement) => {
              let node: HTMLElement | null = el;
              while (node) {
                const bg = getComputedStyle(node).backgroundColor;
                if (bg && !bg.endsWith(', 0)') && bg !== 'transparent') return parseRgb(bg);
                node = node.parentElement;
              }
              return [255, 255, 255] as [number, number, number];
            };
            const ratio = (fg: string, bg: [number, number, number]) => {
              const l1 = lum(parseRgb(fg));
              const l2 = lum(bg);
              return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            };
            const low: string[] = [];
            const candidates = Array.from(document.querySelectorAll('main p, main li, main span, main h1, main h2, main h3, main td, main th, main button, main label'))
              .filter((el) => {
                const rect = el.getBoundingClientRect();
                const hasDirectText = Array.from(el.childNodes).some(
                  (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim().length > 0,
                );
                return hasDirectText && rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight * 3;
              })
              .slice(0, 120);
            for (const el of candidates) {
              const style = getComputedStyle(el as HTMLElement);
              const r = ratio(style.color, effectiveBg(el as HTMLElement));
              if (r < 4.5) low.push(`${el.tagName}.${String((el as HTMLElement).className).slice(0, 50)} (${r.toFixed(2)})`);
            }
            return low;
          });
          expect(contrast, `${theme} ${route} の4.5:1未満テキスト: ${contrast.join(', ')}`).toEqual([]);
        }
      } finally {
        await themeContext.close();
      }
    }

    // モバイル幅(390px, coarse pointer)のタップ領域44px測定。下部ナビ・主要操作は必須、一覧は証跡として添付する。
    const touchContext = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      const touchPage = await touchContext.newPage();
      await seedOnboardedPreference(touchPage);
      const smallTargets: Record<string, string[]> = {};
      const touchRoutes = [
        '/',
        '/practice',
        '/exams',
        '/services',
        '/flashcards',
        '/diagrams',
        '/review',
        '/analytics',
        '/calendar',
        '/notes',
        '/settings',
        '/data',
        '/help',
        '/references',
      ];
      for (const route of touchRoutes) {
        await touchPage.goto(`/#${route}`, { waitUntil: 'networkidle' });
        await expect(touchPage.locator('main')).toBeVisible();
        const list = await touchPage.evaluate(() => {
          return Array.from(
            document.querySelectorAll<HTMLElement>(
              'button:not([disabled]), a[href], summary, [role="switch"]',
            ),
          )
            .filter((el) => {
              if (el.closest('[aria-hidden="true"], [inert]')) return false;
              if (!el.checkVisibility()) return false;
              if (el.offsetWidth === 0 || el.offsetHeight === 0) return false;
              // offsetWidth/Height はレイアウト寸法（遷移アニメーションの一時的な transform 影響を受けない）。
              return el.offsetWidth < 44 || el.offsetHeight < 44;
            })
            .map((el) => {
              return `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 24)}" ${el.offsetWidth}x${el.offsetHeight}`;
            });
        });
        smallTargets[route] = list;
      }

      // ヘルプ画面の全リンク（本文中のリンクを含む）を個別に厳密検証する。
      await touchPage.goto('/#/help', { waitUntil: 'networkidle' });
      await touchPage.locator('main').waitFor({ state: 'visible' });
      const helpSmallLinks = await touchPage.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLAnchorElement>('main a[href]'))
          .filter(
            (el) =>
              el.checkVisibility() &&
              !el.closest('[aria-hidden="true"]') &&
              el.offsetWidth > 0 &&
              el.offsetHeight > 0,
          )
          .map((el) => ({
            label: (el.textContent ?? '').trim().slice(0, 30),
            w: el.offsetWidth,
            h: el.offsetHeight,
          }))
          .filter((item) => item.w < 44 || item.h < 44)
          .map((item) => `${item.label} ${item.w}x${item.h}`),
      );
      expect(helpSmallLinks, 'ヘルプ画面に44x44px未満のリンクがある').toEqual([]);
      smallTargets['/help-links-only'] = helpSmallLinks;

      // 下部ナビの全項目も 44px 以上であること。
      await touchPage.goto('/#/');
      await touchPage.locator('nav').last().locator('a').first().waitFor({ state: 'visible' });
      const navHeights = await touchPage.evaluate(() => {
        const links = Array.from(document.querySelectorAll('nav a, nav button')).filter(
          (a) => a.getBoundingClientRect().bottom > window.innerHeight - 80,
        );
        return links.map((a) => a.getBoundingClientRect().height);
      });
      expect(navHeights.length).toBeGreaterThanOrEqual(5);
      for (const h of navHeights) expect(h).toBeGreaterThanOrEqual(44);

      expect(
        Object.entries(smallTargets).filter(([, list]) => list.length > 0),
        `44x44px未満の操作要素: ${JSON.stringify(smallTargets, null, 2)}`,
      ).toEqual([]);
      await test.info().attach('touch-target-under-44px.json', {
        body: JSON.stringify(smallTargets, null, 2),
        contentType: 'application/json',
      });
    } finally {
      await touchContext.close();
    }
  });
});
