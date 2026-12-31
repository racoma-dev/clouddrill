import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive, RadioGroup as RadioPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

export const RadioGroup = ({ className, ...props }: ComponentProps<typeof RadioPrimitive.Root>) => (
  <RadioPrimitive.Root className={cn('flex flex-col gap-2', className)} {...props} />
);

// 行全体を操作部品にして、押せる範囲を 44px 以上にする。
const row =
  'group transition-press flex min-h-11 w-full items-center gap-3 rounded-sm border px-3 py-2 text-left text-sm data-[state=checked]:border-accent data-[state=checked]:bg-subtle disabled:opacity-50';
const control =
  'flex size-5 shrink-0 items-center justify-center border border-line-strong bg-surface group-data-[state=checked]:border-solid group-data-[state=checked]:bg-solid';

export function RadioItem({
  label,
  className,
  ...props
}: ComponentProps<typeof RadioPrimitive.Item> & { label: ReactNode }) {
  return (
    <RadioPrimitive.Item className={cn(row, className)} {...props}>
      <span aria-hidden className={cn(control, 'rounded-full')}>
        <RadioPrimitive.Indicator className="size-2 rounded-full bg-on-solid" />
      </span>
      <span className="min-w-0 flex-1">{label}</span>
    </RadioPrimitive.Item>
  );
}

export function Checkbox({
  label,
  className,
  ...props
}: ComponentProps<typeof CheckboxPrimitive.Root> & { label: ReactNode }) {
  return (
    <CheckboxPrimitive.Root className={cn(row, className)} {...props}>
      <span aria-hidden className={cn(control, 'rounded-sm')}>
        <CheckboxPrimitive.Indicator>
          <Check className="size-4 text-on-solid" />
        </CheckboxPrimitive.Indicator>
      </span>
      <span className="min-w-0 flex-1">{label}</span>
    </CheckboxPrimitive.Root>
  );
}
