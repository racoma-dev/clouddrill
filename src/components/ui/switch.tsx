import { Switch as Primitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from './cn';

/** ラベル全体を押せる行として表示する。 */
export function Switch({
  label,
  description,
  className,
  ...props
}: ComponentProps<typeof Primitive.Root> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-2">
        <span className="block text-sm font-semibold">{label}</span>
        {description && (
          <span id={`${id}-description`} className="block text-xs text-muted">
            {description}
          </span>
        )}
      </label>
      <Primitive.Root
        id={id}
        aria-describedby={description ? `${id}-description` : undefined}
        className="group flex size-11 shrink-0 items-center justify-center rounded-sm disabled:opacity-50"
        {...props}
      >
        <span className="transition-press flex h-6 w-11 items-center rounded-full border border-line-strong bg-subtle px-1 group-data-[state=checked]:border-solid group-data-[state=checked]:bg-solid">
          <Primitive.Thumb className="block size-4 rounded-full bg-line-strong transition-transform duration-(--duration-press) data-[state=checked]:translate-x-4 data-[state=checked]:bg-on-solid" />
        </span>
      </Primitive.Root>
    </div>
  );
}
