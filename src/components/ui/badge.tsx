import type { ComponentProps } from 'react';
import { cn } from './cn';

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'error';

const tones: Record<Tone, string> = {
  neutral: 'border-line bg-subtle text-muted',
  accent: 'border-accent bg-surface text-accent',
  success: 'border-transparent bg-success-bg text-success-text',
  warning: 'border-transparent bg-warning-bg text-warning-text',
  error: 'border-transparent bg-error-bg text-error-text',
};

/** 状態や属性の表示専用。見出しの飾りには使わない（docs/DESIGN.md 6章）。 */
export function Badge({
  tone = 'neutral',
  mono = false,
  className,
  ...props
}: ComponentProps<'span'> & { tone?: Tone; mono?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-2 text-xs font-semibold whitespace-nowrap',
        mono && 'tnum font-mono',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
