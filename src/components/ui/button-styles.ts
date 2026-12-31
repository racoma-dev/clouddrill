import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary: 'border-transparent bg-solid text-on-solid hover:bg-solid-hover',
  secondary: 'border-line-strong bg-surface text-fg hover:bg-subtle',
  ghost: 'border-transparent text-fg hover:bg-subtle',
  danger: 'border-error bg-surface text-error-text hover:bg-error-bg',
};

// sm は PC の密な一覧向け。指で押す端末では 44px を下回らない。
const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-3 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-6 text-base',
};

/** リンクをボタンの見た目にするときにも使う。 */
export function buttonStyles({
  variant = 'secondary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    'transition-press inline-flex items-center justify-center gap-2 rounded-sm border font-semibold whitespace-nowrap select-none',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  );
}

export const iconButtonStyles =
  'transition-press inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-subtle hover:text-fg active:translate-y-px disabled:pointer-events-none disabled:opacity-50';
