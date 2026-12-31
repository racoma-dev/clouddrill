import { X } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { iconButtonStyles } from './button-styles';
import { cn } from './cn';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export function DialogContent({
  title,
  description,
  children,
  footer,
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Content>, 'title'> & {
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="anim-fade fixed inset-0 z-40 bg-scrim" />
      <Primitive.Content
        // 説明がないときは、存在しない ID を参照しないようにする。
        {...(description ? {} : { 'aria-describedby': undefined })}
        className={cn(
          'anim-pop fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-md border bg-surface shadow-overlay',
          className,
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-2 py-2 pr-2 pl-4 sm:pl-6">
          <div className="min-w-0 py-2">
            <Primitive.Title className="text-lg font-semibold">{title}</Primitive.Title>
            {description && (
              <Primitive.Description className="text-sm text-muted">
                {description}
              </Primitive.Description>
            )}
          </div>
          <Primitive.Close className={iconButtonStyles} aria-label="閉じる">
            <X aria-hidden className="size-5" />
          </Primitive.Close>
        </div>
        {children && <div className="min-h-0 overflow-y-auto px-4 pb-4 sm:px-6">{children}</div>}
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t px-4 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
