import { Panel } from '@/components/ui/panel';
import { cn } from '@/components/ui/cn';
import { weekday } from '@/domain/scheduling';
import type { DashboardSummary } from './data';

const levels = ['bg-subtle', 'bg-accent/30', 'bg-accent/55', 'bg-accent/80', 'bg-accent'];

function level(durationMs: number, answered: number) {
  if (!durationMs && !answered) return 0;
  const score = Math.max(durationMs / 60_000, answered);
  return score < 5 ? 1 : score < 10 ? 2 : score < 20 ? 3 : 4;
}

/** 曜日を行、週を列にした学習カレンダー。 */
export function Heatmap({ days }: { days: DashboardSummary['heatmap'] }) {
  const studied = days.filter((day) => day.durationMs || day.answeredCount);
  return (
    <Panel title="学習カレンダー（17週）">
      <p className="mb-3 text-sm">17週のうち{studied.length}日学習しました。</p>
      <div
        aria-hidden
        className="grid grid-flow-col grid-rows-7 justify-start gap-0.5 overflow-hidden"
      >
        {Array.from({ length: weekday(days[0]!.dateKey) }, (_, index) => (
          <span key={index} />
        ))}
        {days.map((day) => (
          <span
            key={day.dateKey}
            title={`${day.dateKey}: ${day.answeredCount}問、${Math.round(day.durationMs / 60_000)}分`}
            className={cn('size-3 border', levels[level(day.durationMs, day.answeredCount)])}
          />
        ))}
      </div>
      <p aria-hidden className="mt-2 flex items-center gap-1 text-xs text-muted">
        少ない
        {levels.map((name) => (
          <span key={name} className={cn('size-3 border', name)} />
        ))}
        多い
      </p>
      <details className="mt-2 text-sm">
        <summary className="min-h-11 py-2 text-accent">学習した日を一覧で見る</summary>
        <ul className="tnum max-h-64 overflow-auto">
          {studied.map((day) => (
            <li key={day.dateKey}>
              {day.dateKey}: {day.answeredCount}問、{Math.round(day.durationMs / 60_000)}分
            </li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}
