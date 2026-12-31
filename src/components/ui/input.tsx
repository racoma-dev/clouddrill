import type { ComponentProps } from 'react';
import { cn } from './cn';

// 16px 未満だと iOS が入力時に拡大するため text-base を保つ。
const base =
  'transition-press w-full min-w-0 rounded-sm border border-line-strong bg-surface px-3 text-base text-fg placeholder:text-muted hover:border-fg disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(base, 'min-h-11', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'min-h-24 py-2', className)} {...props} />;
}
