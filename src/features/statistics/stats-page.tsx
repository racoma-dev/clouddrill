import { CalendarDays, ChartColumn, Clock, LineChart as LineChartIcon } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { Panel } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatPercent } from '@/features/quiz/format';
import { formatAnswerTime, type PerformanceRow } from '@/features/review/performance';
import { loadStatisticsData, PERIODS, summarizeStatistics, type PeriodId } from './data';

const StatisticsCharts = lazy(() => import('./charts'));

function BreakdownTable({
  title,
  rows,
  nameFor,
}: {
  title: string;
  rows: readonly PerformanceRow[];
  nameFor: (id: string) => string;
}) {
  if (rows.length === 0) {
    return (
      <Panel title={title}>
        <p className="text-sm text-muted">この期間の回答記録はまだありません。</p>
      </Panel>
    );
  }
  return (
    <Panel title={title} bodyClassName="p-0 sm:p-0">
      <div role="region" aria-label={`${title}の表（横にスクロールできます）`} tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b bg-subtle text-left">
              <th scope="col" className="p-3 font-semibold">項目</th>
              <th scope="col" className="p-3 font-semibold">延べ回答</th>
              <th scope="col" className="p-3 font-semibold">問題数</th>
              <th scope="col" className="p-3 font-semibold">正答率</th>
              <th scope="col" className="p-3 font-semibold">初回</th>
              <th scope="col" className="p-3 font-semibold">直近</th>
              <th scope="col" className="p-3 font-semibold">平均回答時間</th>
              <th scope="col" className="p-3 font-semibold">判定</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => b.answers - a.answers || (a.latestAccuracy ?? 1) - (b.latestAccuracy ?? 1))
              .map((row) => (
                <tr key={row.id} className="border-b last:border-b-0">
                  <th scope="row" className="p-3 text-left align-top font-semibold">
                    {nameFor(row.id)}
                  </th>
                  <td className="tnum p-3 align-top font-mono">{row.answers}</td>
                  <td className="tnum p-3 align-top font-mono">{row.distinctQuestions}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.accuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.firstAccuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.latestAccuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatAnswerTime(row.averageDurationMs)}</td>
                  <td className="p-3 align-top">
                    {row.weak ? (
                      <Badge tone="error">苦手</Badge>
                    ) : !row.enoughSamples ? (
                      <Badge tone="warning">参考値（十分な回答数がまだありません）</Badge>
                    ) : (
                      <span className="text-xs text-muted">十分な回答数</span>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export default function StatisticsPage() {
  const { context, data, error, reload } = useLearningData(loadStatisticsData);
  const [period, setPeriod] = useState<PeriodId>('30d');
  const summary = useMemo(
    () => (data ? summarizeStatistics(data, period) : null),
    [data, period],
  );
  if (!data || !summary) return <LoadState error={error} onRetry={reload} />;
  const periodLabel = PERIODS.find((item) => item.id === period)?.label ?? period;
  const domainName = (id: string) =>
    data.content.exam.domains.find((domain) => domain.id === id)?.name ?? id;
  const serviceName = (id: string) =>
    data.content.all.services.find((service) => service.id === id)?.shortName ?? id;
  const difficultyLabel = (id: string) => {
    const labels: Record<string, string> = {
      beginner: '入門',
      standard: '標準',
      applied: '応用',
      practical: '実践',
    };
    return labels[id] ?? id;
  };
  const overall = summary.performance.overall;
  const rangeLabel = summary.bounds.from
    ? `${summary.bounds.from} から ${summary.bounds.to}`
    : `全期間（基準日 ${summary.bounds.to}）`;

  return (
    <>
      <PageHeader
        title="学習統計"
        description="学習時間、解答数、正答率の推移を集計します。正答率はすべて CloudDrill 独自評価の参考値で、公式の換算スコアではありません。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">{rangeLabel}</Badge>
          </>
        }
        actions={
          <>
            <Link to="/calendar" className={buttonStyles()}>
              <CalendarDays aria-hidden className="size-4" />
              学習カレンダー
            </Link>
            <Link to="/analytics" className={buttonStyles()}>
              <ChartColumn aria-hidden className="size-4" />
              弱点分析
            </Link>
          </>
        }
      />

      <section aria-labelledby="period-heading" className="flex flex-col gap-2">
        <h2 id="period-heading" className="text-base font-semibold">
          集計期間
        </h2>
        <div role="group" aria-label="集計期間" className="flex flex-wrap gap-2">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={period === item.id}
              onClick={() => setPeriod(item.id)}
              className={`transition-press min-h-11 rounded-sm border border-line-strong px-3 text-sm font-semibold ${
                period === item.id ? 'bg-solid text-on-solid' : 'bg-surface text-fg hover:bg-subtle'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {!summary.hasPeriodActivity && (
        <StatusNotice tone="info" title={`${periodLabel}の学習記録はありません`}>
          期間を広げるか、問題演習を始めてください。累計の記録は下に表示しています。
        </StatusNotice>
      )}

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock label="累計解答数" value={summary.cumulativeAnswers} unit="問" note="全期間" />
        <MetricBlock
          label="学習済み問題数"
          value={summary.learnedQuestions}
          unit="問"
          note={`監修済み ${data.content.verified.questions.length}問中`}
        />
        <MetricBlock label="累計学習時間" value={formatDuration(summary.cumulativeDurationMs)} note="放置時間を除く" />
        <MetricBlock
          label="連続学習日数"
          value={summary.streak.current}
          unit="日"
          note={`最長 ${summary.streak.longest}日`}
        />
      </MetricList>

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock label={`${periodLabel}の解答数`} value={summary.periodAnswered} unit="問" note={`学習日 ${summary.periodActiveDays}日`} />
        <MetricBlock label={`${periodLabel}の学習時間`} value={formatDuration(summary.periodDurationMs)} />
        <MetricBlock
          label="平均学習時間"
          value={
            summary.averageDurationPerActiveDay === null
              ? 'データなし'
              : formatDuration(summary.averageDurationPerActiveDay)
          }
          note="学習した日あたり"
        />
        <MetricBlock
          label="平均解答数"
          value={
            summary.averageAnsweredPerActiveDay === null
              ? 'データなし'
              : Math.round(summary.averageAnsweredPerActiveDay)
          }
          unit={summary.averageAnsweredPerActiveDay === null ? undefined : '問'}
          note="学習した日あたり"
        />
        <MetricBlock label={`${periodLabel}の正答率`} value={formatPercent(summary.periodAccuracy)} note="延べ回答ベース" />
        <MetricBlock
          label="初回の正答率"
          value={formatPercent(summary.firstAccuracy)}
          note={`${summary.firstTotal}問が対象`}
        />
        <MetricBlock
          label="復習の正答率"
          value={formatPercent(summary.reviewAccuracy)}
          note={`2回目以降 ${summary.reviewTotal}回答が対象`}
        />
        <MetricBlock
          label="初回と直近の比較"
          value={`${formatPercent(overall.firstAccuracy)} → ${formatPercent(overall.latestAccuracy)}`}
          note="問題ごとの最初と最後の回答"
        />
      </MetricList>

      <p className="text-xs text-muted">
        放置時間除外ルール: 学習時間は、画面が表示されている間の操作から60秒間操作がないところで区切って集計します。タブが非表示の間の時間と、放置した時間は含みません。平均学習時間は記録のある日だけで割っています。
      </p>

      {summary.hasPeriodActivity && (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <StatisticsCharts summary={summary} />
        </Suspense>
      )}

      <section aria-labelledby="breakdown-heading" className="flex flex-col gap-3">
        <h2 id="breakdown-heading" className="text-xl">
          正答率の内訳（{periodLabel}）
        </h2>
        <p className="max-w-[40em] text-sm text-muted">
          5問以上の異なる問題に回答していない項目は「参考値」と表示し、苦手判定は行いません。
        </p>
        <BreakdownTable title="分野別の正答率" rows={summary.performance.domain} nameFor={domainName} />
        <BreakdownTable title="難易度別の正答率" rows={summary.performance.difficulty} nameFor={difficultyLabel} />
        <BreakdownTable title="サービス別の正答率" rows={summary.performance.service} nameFor={serviceName} />
      </section>

      <div className="flex flex-wrap gap-2">
        <Link to="/plan" className={buttonStyles()}>
          <LineChartIcon aria-hidden className="size-4" />
          学習計画を見る
        </Link>
        <Link to="/review" className={buttonStyles()}>
          <Clock aria-hidden className="size-4" />
          復習キュー
        </Link>
      </div>
    </>
  );
}
