import { ChevronRight, Play, Shapes } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { formatPercent } from '@/features/quiz/format';
import { loadStudyContent, readStudyRecords } from '@/features/quiz/content';

function loadDomainsData(context: Parameters<typeof readStudyRecords>[0]) {
  return Promise.all([loadStudyContent(context), readStudyRecords(context)]).then(
    ([content, records]) => ({ content, records }),
  );
}

export default function DomainsPage() {
  const { context, data, error, reload } = useLearningData(loadDomainsData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, records } = data;
  const progress = new Map(records.progress.map((row) => [row.questionId, row]));
  const domains = content.exam.domains.map((domain) => {
    const questions = content.verified.questions.filter((question) => question.domain === domain.id);
    const answered = questions.filter((question) => progress.has(question.id));
    const correct = answered.filter((question) => progress.get(question.id)?.lastCorrect).length;
    return {
      domain,
      total: questions.length,
      answered: answered.length,
      accuracy: answered.length ? correct / answered.length : null,
    };
  });

  return (
    <>
      <PageHeader
        title="分野別学習"
        description="資格の出題分野ごとに、配分・監修済み問題数・学習状況・正答率を確認します。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
        actions={
          <>
            <Link to="/roadmap" className={buttonStyles()}>
              学習ロードマップ
            </Link>
            <Link to="/analytics" className={buttonStyles()}>
              弱点分析
            </Link>
          </>
        }
      />

      {content.verified.questions.length === 0 && (
        <StatusNotice tone="info" title="監修済みの問題はまだありません">
          分野ごとの問題数と正答率は、監修済みの問題が追加されると表示されます。技術監修前プレビューは問題一覧から確認できます。
        </StatusNotice>
      )}

      {domains.length === 0 ? (
        <EmptyState icon={Shapes} title="分野の設定がありません" />
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {domains.map(({ domain, total, answered, accuracy }) => (
            <li key={domain.id} className="flex flex-col gap-3 p-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg">
                  <Link
                    to={`/domains/${domain.id}`}
                    className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline"
                  >
                    {domain.name}
                  </Link>
                </h2>
                <Badge tone="neutral" mono>
                  {domain.code}
                </Badge>
                <Badge tone="neutral">配分 {domain.weightPercent}%</Badge>
              </div>
              <p className="max-w-[40em] text-sm text-muted">{domain.description}</p>
              <p className="tnum font-mono text-sm">
                監修済み {total}問 / 学習済み {answered}問 / 直近正答率{' '}
                {formatPercent(accuracy)}
                {answered > 0 && answered < 5 && '（参考値）'}
                {answered === 0 && '（未着手）'}
              </p>
              <Progress
                value={answered}
                max={Math.max(total, 1)}
                label={`${domain.name}の学習済み問題数`}
                showValue={total > 0}
              />
              <div className="flex flex-wrap gap-2">
                <Link to={`/domains/${domain.id}`} className={buttonStyles()}>
                  分野の詳細
                  <ChevronRight aria-hidden className="size-4" />
                </Link>
                <Link
                  to={`/practice?mode=domain&domain=${encodeURIComponent(domain.id)}`}
                  className={buttonStyles({ variant: 'primary' })}
                >
                  <Play aria-hidden className="size-4" />
                  この分野を演習
                </Link>
                <Link
                  to={`/questions?domain=${encodeURIComponent(domain.id)}`}
                  className={buttonStyles()}
                >
                  問題一覧
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
