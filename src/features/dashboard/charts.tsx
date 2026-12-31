import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Panel } from '@/components/ui/panel';
import { formatDateTime, formatPercent } from '../quiz/format';
import type { DashboardSummary } from './data';

const axis = { fontSize: 12, fill: 'var(--text-muted)' };
const tooltip = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--line-strong)',
    borderRadius: 6,
    fontSize: 12,
    color: 'var(--text)',
  },
  itemStyle: { color: 'var(--text)' },
};
const shortDate = (key: string) => key.slice(5).replace('-', '/');
const rate = (value: number | null) => (value === null ? null : Math.round(value * 100));

/** 1系列のグラフと、同じ値の表。グラフは装飾扱いにし、読み上げには要約と表を使う。 */
function Figure({
  title,
  summary,
  head,
  rows,
  children,
}: {
  title: string;
  summary: string;
  head: [string, string];
  rows: [string, string][];
  children: ReactNode;
}) {
  return (
    <Panel title={title}>
      <p className="mb-3 text-sm">{summary}</p>
      {children && (
        <div aria-hidden className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      )}
      <details className="mt-2 text-sm">
        <summary className="min-h-11 py-2 text-accent">数値を表で見る</summary>
        <div className="max-h-64 overflow-auto">
          <table className="tnum w-full text-left">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b">
                {head.map((label) => (
                  <th key={label} className="py-1 pr-2 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label} className="border-b">
                  <th scope="row" className="py-1 pr-2 font-normal">
                    {label}
                  </th>
                  <td className="py-1">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

export default function DashboardCharts({ summary }: { summary: DashboardSummary }) {
  const { domains, series, mocks } = summary;
  const active = series.filter((day) => day.answeredCount || day.durationMs);
  const answered = series.reduce((sum, day) => sum + day.answeredCount, 0);
  const correct = series.reduce((sum, day) => sum + day.correctCount, 0);
  const minutes = series.reduce((sum, day) => sum + day.durationMs, 0) / 60_000;
  const trend = series.map((day) => ({
    date: shortDate(day.dateKey),
    accuracy: rate(day.accuracy),
    minutes: Math.round(day.durationMs / 60_000),
  }));
  const radarReady = domains.every((domain) => domain.accuracy !== null);
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Figure
        title="分野別の理解度"
        summary={
          radarReady
            ? `各問題の直近の回答の正答率です。最も低い分野は${[...domains].sort((a, b) => a.accuracy! - b.accuracy!)[0]!.name}です。`
            : '全分野に回答すると、レーダーチャートを表示します。'
        }
        head={['分野', '直近正答率']}
        rows={domains.map((domain) => [
          domain.name,
          `${formatPercent(domain.accuracy)}（${domain.distinct}問）`,
        ])}
      >
        {radarReady && (
          <RadarChart
            data={domains.map((domain) => ({
              name: domain.shortName,
              accuracy: rate(domain.accuracy),
            }))}
            outerRadius="65%"
          >
            <PolarGrid stroke="var(--line)" />
            <PolarAngleAxis dataKey="name" tick={axis} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              name="正答率(%)"
              dataKey="accuracy"
              stroke="var(--accent)"
              strokeWidth={2}
              fill="var(--accent)"
              fillOpacity={0.15}
              isAnimationActive={false}
            />
            <Tooltip {...tooltip} />
          </RadarChart>
        )}
      </Figure>
      <Figure
        title="正答率の推移（30日）"
        summary={
          answered
            ? `30日間で${answered}問に回答し、正答率は${Math.round((correct / answered) * 100)}%です。`
            : '30日間の回答はまだありません。'
        }
        head={['日付', '正答率']}
        rows={active.map((day) => [day.dateKey, formatPercent(day.accuracy)])}
      >
        {answered > 0 && (
          <LineChart data={trend} margin={{ left: -20, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="date" tick={axis} minTickGap={24} />
            <YAxis domain={[0, 100]} tick={axis} unit="%" />
            <Tooltip {...tooltip} />
            <Line
              name="正答率(%)"
              dataKey="accuracy"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--accent)' }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        )}
      </Figure>
      <Figure
        title="学習時間の推移（30日）"
        summary={`30日間の学習時間は合計${Math.round(minutes)}分です。`}
        head={['日付', '学習時間']}
        rows={active.map((day) => [day.dateKey, `${Math.round(day.durationMs / 60_000)}分`])}
      >
        {minutes > 0 && (
          <BarChart data={trend} margin={{ left: -20, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="date" tick={axis} minTickGap={24} />
            <YAxis tick={axis} allowDecimals={false} />
            <Tooltip {...tooltip} cursor={{ fill: 'var(--surface-subtle)' }} />
            <Bar
              name="学習時間(分)"
              dataKey="minutes"
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        )}
      </Figure>
      <Figure
        title="模擬試験の成績推移"
        summary={
          mocks.length
            ? `直近の独自評価は${formatPercent(mocks.at(-1)!.summary.accuracy)}です（${mocks.length}回分）。公式の換算スコアではありません。`
            : '模擬試験の記録はまだありません。'
        }
        head={['受験日時', '独自評価']}
        rows={mocks.map((mock) => [
          formatDateTime(mock.submittedAt),
          formatPercent(mock.summary.accuracy),
        ])}
      >
        {mocks.length > 0 && (
          <LineChart
            data={mocks.map((mock, index) => ({
              name: `${index + 1}回目`,
              accuracy: rate(mock.summary.accuracy),
            }))}
            margin={{ left: -20, right: 16, top: 8 }}
          >
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" tick={axis} />
            <YAxis domain={[0, 100]} tick={axis} unit="%" />
            <Tooltip {...tooltip} />
            <Line
              name="独自評価(%)"
              dataKey="accuracy"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--accent)' }}
              isAnimationActive={false}
            />
          </LineChart>
        )}
      </Figure>
    </div>
  );
}
