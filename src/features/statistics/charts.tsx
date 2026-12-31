import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Panel } from '@/components/ui/panel';
import { formatDateTime, formatDuration, formatPercent } from '@/features/quiz/format';
import type { StatisticsSummary } from './data';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const MOCK_KINDS = { official: '公式形式', domain: '分野別ミニ', weak: '弱点復習' } as const;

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

function Figure({
  title,
  summary,
  head,
  rows,
  children,
}: {
  title: string;
  summary: string;
  head: string[];
  rows: string[][];
  children: ReactNode;
}) {
  return (
    <Panel title={title}>
      <p className="mb-3 text-sm">{summary}</p>
      <div aria-hidden className="h-56 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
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
              {rows.map((row, index) => (
                <tr key={`${row[0]}-${index}`} className="border-b">
                  {row.map((cell, cellIndex) =>
                    cellIndex === 0 ? (
                      <th key={cellIndex} scope="row" className="py-1 pr-2 font-normal">
                        {cell}
                      </th>
                    ) : (
                      <td key={cellIndex} className="py-1 pr-2">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

export default function StatisticsCharts({ summary }: { summary: StatisticsSummary }) {
  const weekdayData = summary.weekdays.map((row) => ({
    day: WEEKDAYS[row.weekday] ?? String(row.weekday),
    minutes: Math.round(row.durationMs / 60_000),
    answered: row.answered,
    accuracy: row.accuracy === null ? null : Math.round(row.accuracy * 100),
  }));
  const totalMinutes = weekdayData.reduce((sum, row) => sum + row.minutes, 0);
  const bestDay = [...weekdayData].sort((a, b) => b.minutes - a.minutes)[0];
  const activeWeekdays = weekdayData.filter((row) => row.minutes > 0 || row.answered > 0);

  const mockData = summary.mocks.map((mock, index) => ({
    name: `${index + 1}回目`,
    accuracy: rate(mock.summary.accuracy),
  }));
  const lastMock = summary.mocks.at(-1);

  const dailyData = summary.chartDays.map((row) => ({
    date: shortDate(row.dateKey),
    minutes: Math.round(row.durationMs / 60_000),
    answered: row.answeredCount,
  }));
  const activeDaily = dailyData.filter((row) => row.minutes > 0 || row.answered > 0);
  const periodMinutes = summary.periodDurationMs / 60_000;

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Figure
        title="曜日別の学習時間"
        summary={
          activeWeekdays.length === 0
            ? 'この期間の学習記録はまだありません。'
            : `この期間の学習時間は合計${Math.round(periodMinutes)}分です。最も多く学習した曜日は${bestDay?.day ?? '-'}曜日で、${Math.round(totalMinutes)}分です。`
        }
        head={['曜日', '学習時間', '解答数', '正答率']}
        rows={summary.weekdays.map((row) => [
          `${WEEKDAYS[row.weekday] ?? row.weekday}曜日`,
          formatDuration(row.durationMs),
          `${row.answered}問`,
          formatPercent(row.accuracy),
        ])}
      >
        {activeWeekdays.length > 0 ? (
          <BarChart data={weekdayData} margin={{ left: -20, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="day" tick={axis} />
            <YAxis tick={axis} allowDecimals={false} unit="分" />
            <Tooltip {...tooltip} cursor={{ fill: 'var(--surface-subtle)' }} />
            <Bar
              name="学習時間(分)"
              dataKey="minutes"
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            グラフに表示できる記録がありません
          </div>
        )}
      </Figure>

      <Figure
        title="模擬試験の推移"
        summary={
          summary.mocks.length === 0
            ? 'この期間の模擬試験の記録はありません。'
            : `この期間に${summary.mocks.length}回受験しました。直近の CloudDrill 独自評価は${formatPercent(lastMock?.summary.accuracy)}です。公式の換算スコアではありません。`
        }
        head={['受験日時', '種別', '独自評価', '正答数']}
        rows={summary.mocks.map((mock) => [
          formatDateTime(mock.submittedAt),
          MOCK_KINDS[mock.kind],
          formatPercent(mock.summary.accuracy),
          `${mock.summary.correct} / ${mock.summary.total}問`,
        ])}
      >
        {mockData.length > 0 ? (
          <LineChart data={mockData} margin={{ left: -20, right: 16, top: 8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" tick={axis} />
            <YAxis domain={[0, 100]} tick={axis} unit="%" />
            <Tooltip {...tooltip} />
            <Line
              name="CloudDrill 独自評価(%)"
              dataKey="accuracy"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--accent)' }}
              isAnimationActive={false}
            />
          </LineChart>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            グラフに表示できる記録がありません
          </div>
        )}
      </Figure>

      <Figure
        title="日別の学習時間"
        summary={
          activeDaily.length === 0
            ? 'この期間の学習記録はまだありません。'
            : `記録のある${activeDaily.length}日分を表示しています。合計${Math.round(periodMinutes)}分です。`
        }
        head={['日付', '学習時間', '解答数']}
        rows={activeDaily.map((row, index) => {
          const source = summary.chartDays.filter((day) => day.durationMs > 0 || day.answeredCount > 0)[index];
          return [
            source?.dateKey ?? row.date,
            `${row.minutes}分`,
            `${row.answered}問`,
          ];
        })}
      >
        {activeDaily.length > 0 ? (
          <BarChart data={dailyData} margin={{ left: -20, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="date" tick={axis} minTickGap={20} />
            <YAxis tick={axis} allowDecimals={false} unit="分" />
            <Tooltip {...tooltip} cursor={{ fill: 'var(--surface-subtle)' }} />
            <Bar
              name="学習時間(分)"
              dataKey="minutes"
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            グラフに表示できる記録がありません
          </div>
        )}
      </Figure>
    </div>
  );
}
