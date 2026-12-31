import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

/** 指標は横並びの定義リストにし、区切りは1pxの線で表す。 */
export function MetricList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-line sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]',
        className,
      )}
    >
      {children}
    </dl>
  );
}

export function MetricBlock({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-surface p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tnum font-mono text-2xl font-semibold">
        {value}
        {unit && <span className="ml-1 font-sans text-sm font-normal text-muted">{unit}</span>}
      </dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}
