import { X } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { iconButtonStyles } from './button-styles';
import { cn } from './cn';

export const Drawer = Primitive.Root;
export const DrawerTrigger = Primitive.Trigger;
export const DrawerClose = Primitive.Close;

const sides = {
  right: 'anim-drawer-right inset-y-0 right-0 w-[min(360px,calc(100%-48px))] border-l',
  bottom: 'anim-drawer-bottom inset-x-0 bottom-0 max-h-[85dvh] rounded-t-md border-t',
};

export function DrawerContent({
  title,
  side = 'right',
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Content>, 'title'> & {
  title: ReactNode;
  side?: keyof typeof sides;
}) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="anim-fade fixed inset-0 z-40 bg-scrim" />
      <Primitive.Content
        aria-describedby={undefined}
        className={cn('fixed z-50 flex flex-col bg-surface shadow-overlay', sides[side], className)}
        {...props}
      >
        <div className="flex items-center justify-between gap-2 border-b py-1 pr-2 pl-4">
          <Primitive.Title className="text-base font-semibold">{title}</Primitive.Title>
          <Primitive.Close className={iconButtonStyles} aria-label="閉じる">
            <X aria-hidden className="size-5" />
          </Primitive.Close>
        </div>
        <div className="min-h-0 overflow-y-auto p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </Primitive.Content>
    </Primitive.Portal>
  );
}
