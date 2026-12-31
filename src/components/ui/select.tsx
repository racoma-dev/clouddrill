import { Check, ChevronDown } from 'lucide-react';
import { Select as Primitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      className={cn(
        'transition-press inline-flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-sm border border-line-strong bg-surface px-3 text-sm text-fg hover:bg-subtle disabled:opacity-50 aria-invalid:border-error',
        className,
      )}
      {...props}
    >
      {children}
      <Primitive.Icon asChild>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </Primitive.Icon>
    </Primitive.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        position="popper"
        sideOffset={4}
        className={cn(
          'anim-pop z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) max-w-[calc(100vw-16px)] overflow-hidden rounded-md border bg-surface text-fg shadow-overlay',
          className,
        )}
        {...props}
      >
        <Primitive.Viewport className="p-1">{children}</Primitive.Viewport>
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  description,
  ...props
}: ComponentProps<typeof Primitive.Item> & { description?: ReactNode }) {
  return (
    <Primitive.Item
      className={cn(
        'relative flex min-h-11 cursor-pointer flex-col justify-center rounded-sm py-1 pr-12 pl-3 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-subtle',
        className,
      )}
      {...props}
    >
      <Primitive.ItemText>{children}</Primitive.ItemText>
      {description && <span className="text-xs text-muted">{description}</span>}
      <Primitive.ItemIndicator className="absolute right-3">
        <Check aria-hidden className="size-4 text-accent" />
      </Primitive.ItemIndicator>
    </Primitive.Item>
  );
}
