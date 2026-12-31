import { ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDateTime, formatDuration, formatPercent } from '../quiz/format';
import { readMockRecords } from './store';

const kinds = { official: '公式形式', domain: '分野別ミニ', weak: '弱点復習' };

export default function MockHistoryPage() {
  const { context, data, error, reload } = useLearningData(readMockRecords);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader
        title="模擬試験の履歴"
        description="正答率は CloudDrill 独自評価です。公式の換算スコアではありません。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
      />
      {data.results.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="受験した模試はまだありません"
          description="技術監修前プレビューの結果は、履歴に残りません。"
          action={
            <Link to="/exams" className={buttonStyles({ variant: 'primary' })}>
              模試一覧へ
            </Link>
          }
        />
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {data.results.map((result) => (
            <li key={result.id} className="flex flex-col gap-1 p-4 text-sm">
              <Link
                to={`/exams/${result.examId}/result?session=${result.id}`}
                className="inline-flex min-h-11 items-center self-start font-semibold text-accent underline"
              >
                {formatDateTime(result.submittedAt)} の結果
              </Link>
              <p className="tnum">
                {kinds[result.kind]}
                {result.shortened && '（短縮）'}・独自評価 {formatPercent(result.summary.accuracy)}
                （{result.summary.correct} / {result.summary.total}問）・
                {formatDuration(result.durationMs)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
