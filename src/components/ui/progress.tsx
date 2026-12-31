import { cn } from './cn';

const tones = {
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
};

/** 進捗バー。色だけに頼らないよう、数値は showValue か近くの文字で必ず示す。 */
export function Progress({
  value,
  max = 100,
  label,
  tone = 'accent',
  showValue = false,
  className,
}: {
  value: number;
  max?: number;
  label: string;
  tone?: keyof typeof tones;
  showValue?: boolean;
  className?: string;
}) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = Math.round((clamped / safeMax) * 100);
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={`${percent}%`}
        className="h-2 flex-1 overflow-hidden rounded-full border bg-subtle"
      >
        <div
          className={cn(
            'h-full transition-[width] duration-(--duration-page) ease-out',
            tones[tone],
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      {showValue && <span className="tnum w-12 text-right font-mono text-sm">{percent}%</span>}
    </div>
  );
}
