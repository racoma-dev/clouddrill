import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import {
  buttonStyles,
  iconButtonStyles,
  type ButtonSize,
  type ButtonVariant,
} from './button-styles';
import { cn } from './cn';

export type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

export function Button({
  variant,
  size,
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonStyles({ variant, size, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** アイコンだけのボタン。読み上げ名（label）を必須にする。 */
export function IconButton({
  label,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <button type={type} aria-label={label} className={cn(iconButtonStyles, className)} {...props} />
  );
}
