// 起動中のサイトを PC 幅とスマートフォン幅で開き、impeccable の detect でデザインを検査する。
// 使い方: node scripts/design-scan.mjs http://127.0.0.1:4321 / /en/ [--json <保存先フォルダ>]
// detect に URL を直接渡すと、サンドボックスを使えない Linux では起動できない。
// そのため Playwright の Chromium を開き、手元だけで待ち受けるポートに接続して検査する。
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const ENGINE = '.agents/skills/impeccable/scripts/impeccable';
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
const PARALLEL = 3;

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonDir = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : undefined;
const [base, ...paths] = args;
if (!base || paths.length === 0 || (jsonAt >= 0 && !jsonDir)) {
  console.error(
    '使い方: node scripts/design-scan.mjs <サイトのURL> <パス...> [--json <保存先フォルダ>]',
  );
  process.exit(2);
}
if (jsonDir) await mkdir(jsonDir, { recursive: true });

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const detect = (port) =>
  new Promise((resolve) => {
    execFile(
      ENGINE,
      ['detect', '--json', '--cdp', String(port), '--target', new URL(base).host],
      {
        maxBuffer: 5e7,
        timeout: 60_000,
        env: { ...process.env, IMPECCABLE_NO_UPDATE_CHECK: '1', DO_NOT_TRACK: '1' },
      },
      (error, stdout, stderr) => resolve({ error, stdout, stderr }),
    );
  });

async function scan(path, viewport) {
  const label = `${path} ${viewport.width}px`;
  const port = await freePort();
  const browser = await chromium.launch({
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
  });
  try {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    const response = await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
    if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
    const { error, stdout, stderr } = await detect(port);
    let findings;
    try {
      // 指摘があると終了コードは 0 以外になるため、成否は JSON を読めるかで判断する。
      const parsed = JSON.parse(stdout);
      findings = Array.isArray(parsed) ? parsed : (parsed.findings ?? parsed.results);
    } catch {
      throw new Error(stderr.trim() || error?.message || '検査結果を読めません');
    }
    if (!Array.isArray(findings)) throw new Error('検査結果の形式が想定と違います');
    if (jsonDir) {
      const name = `${path.replace(/\W+/g, '_')}${viewport.width}.json`;
      await writeFile(join(jsonDir, name), stdout);
    }
    const groups = new Map();
    for (const item of findings) {
      const rule = item.antipattern ?? item.id ?? 'unknown';
      groups.set(rule, [...(groups.get(rule) ?? []), item]);
    }
    const lines = [...groups].flatMap(([rule, items]) => [
      `  ${rule} x${items.length}`,
      ...items.map((item) => `    ${item.snippet ?? ''}  ${item.selector ?? ''}`.slice(0, 200)),
    ]);
    return { ok: true, text: [`== ${label}: ${findings.length}件`, ...lines].join('\n') };
  } catch (error) {
    return { ok: false, text: `== ${label}: 検査できませんでした: ${error.message}` };
  } finally {
    await browser.close();
  }
}

const jobs = paths.flatMap((path) => VIEWPORTS.map((viewport) => [path, viewport]));
let failed = 0;
for (let i = 0; i < jobs.length; i += PARALLEL) {
  const results = await Promise.all(jobs.slice(i, i + PARALLEL).map((job) => scan(...job)));
  for (const { ok, text } of results) {
    console.log(text);
    if (!ok) failed += 1;
  }
}
process.exitCode = failed ? 1 : 0;
