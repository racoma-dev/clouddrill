import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';
import { cn } from './cn';

/** 1px の境界線で囲む面。影は付けない。すべてをこれで囲まず、区切り線で足りる所は線を使う。 */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-md border bg-surface p-4 sm:p-6', className)} {...props} />;
}

/** 見出し付きの区画。 */
export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn('min-w-0 rounded-md border bg-surface', className)}
    >
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 sm:px-6">
        <h2 id={headingId} className="text-base">
          {title}
        </h2>
        {actions}
      </div>
      <div className={cn('p-4 sm:p-6', bodyClassName)}>{children}</div>
    </section>
  );
}
