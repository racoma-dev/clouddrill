import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { materialKinds, scopeCatalog } from '../src/services/content/catalog';
import type { ContentCatalog, ReviewStatus } from '../src/types/content';
import { validateContent } from './validate-content';

function statusCounts(items: readonly { reviewStatus: ReviewStatus }[]) {
  const status = { draft: 0, reviewed: 0, verified: 0, needs_revision: 0, archived: 0 };
  for (const { reviewStatus } of items) status[reviewStatus]++;
  return [
    items.length,
    status.verified,
    status.draft + status.reviewed + status.needs_revision,
    status.draft,
    status.reviewed,
    status.needs_revision,
    status.archived,
  ];
}

const header =
  '| 区分 | 作成済み | 検証済み | 未検証 | 下書き | 一次レビュー済み | 修正待ち | アーカイブ |';
const divider = '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |';

function row(title: string, items: Parameters<typeof statusCounts>[0]) {
  return `| ${title.replaceAll('|', '\\|').replace(/\s+/g, ' ')} | ${statusCounts(items).join(' | ')} |`;
}

const labels = {
  questions: '問題',
  services: 'サービス図鑑',
  comparisons: 'サービス比較',
  flashcards: '単語カード',
  lessons: 'ミニレッスン',
  architectures: '構成図問題',
} satisfies Record<(typeof materialKinds)[number], string>;

export function formatCoverageReport(catalog: ContentCatalog) {
  const lines = ['# 教材カバレッジ', ''];
  for (const exam of catalog.exams) {
    const scoped = scopeCatalog(catalog, exam.id);
    const singleChoice = scoped.questions.filter((question) => question.type === 'single');
    const uniquelyLongest = singleChoice.filter(({ options, correctAnswers: [correctId] }) => {
      const lengths = options.map(({ id, text }) => ({ id, length: Array.from(text).length }));
      const correct = lengths.find(({ id }) => id === correctId);
      return (
        correct && lengths.every(({ id, length }) => id === correctId || length < correct.length)
      );
    }).length;
    const percentage = singleChoice.length
      ? `${((100 * uniquelyLongest) / singleChoice.length).toFixed(1)}%`
      : '対象なし';
    lines.push(
      `## ${exam.code}`,
      '',
      header,
      divider,
      ...materialKinds.map((kind) => row(labels[kind], scoped[kind])),
      '',
      '### 分野別の問題',
      '',
      header,
      divider,
      ...exam.domains.map((domain) =>
        row(
          `${domain.code} ${domain.name}（公式配分 ${domain.weightPercent}%）`,
          scoped.questions.filter((question) => question.domain === domain.id),
        ),
      ),
      '',
      '### 難易度・出題形式別の問題',
      '',
      header,
      divider,
      ...(['beginner', 'standard', 'applied', 'practical'] as const).map((difficulty) =>
        row(
          difficulty,
          scoped.questions.filter((question) => question.difficulty === difficulty),
        ),
      ),
      row('単一選択', singleChoice),
      row(
        '複数選択',
        scoped.questions.filter((question) => question.type === 'multiple'),
      ),
      '',
      '### 参考品質指標',
      '',
      '| 指標 | 件数 / 対象数 | 割合 |',
      '| --- | ---: | ---: |',
      `| 単一選択の正解が単独最長（同率を除く） | ${uniquelyLongest} / ${singleChoice.length} | ${percentage} |`,
      '',
    );
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { catalog, issues } = await validateContent();
    const errors = issues.filter((issue) => issue.severity === 'error');
    if (errors.length) {
      for (const issue of errors) console.error(`${issue.file}: ${issue.message}`);
      process.exitCode = 1;
    } else {
      process.stdout.write(formatCoverageReport(catalog));
    }
  } catch (error) {
    console.error(String(error));
    process.exitCode = 1;
  }
}
