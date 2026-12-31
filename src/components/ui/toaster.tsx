import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { Toast as Primitive } from 'radix-ui';
import type { Tone } from './badge';
import { buttonStyles, iconButtonStyles } from './button-styles';
import { cn } from './cn';
import { useToastStore } from './toast-store';

const icons: Record<Tone, { Icon: typeof Info; className: string }> = {
  neutral: { Icon: Info, className: 'text-muted' },
  accent: { Icon: Info, className: 'text-accent' },
  success: { Icon: CircleCheck, className: 'text-success' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
  error: { Icon: CircleAlert, className: 'text-error' },
};

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  return (
    <Primitive.Provider label="通知" swipeDirection="right">
      {toasts.map((item) => {
        const { Icon, className } = icons[item.tone ?? 'neutral'];
        return (
          <Primitive.Root
            key={item.id}
            duration={item.duration ?? 5000}
            onOpenChange={(open) => !open && dismiss(item.id)}
            className="anim-pop flex items-start gap-3 rounded-md border bg-surface py-2 pr-1 pl-4 shadow-overlay"
          >
            <Icon aria-hidden className={cn('mt-3 size-5 shrink-0', className)} />
            <div className="min-w-0 flex-1 py-2">
              <Primitive.Title className="text-sm font-semibold">{item.title}</Primitive.Title>
              {item.description && (
                <Primitive.Description className="text-sm text-muted">
                  {item.description}
                </Primitive.Description>
              )}
              {item.action && (
                <Primitive.Action
                  altText={item.action.label}
                  onClick={item.action.onSelect}
                  className={buttonStyles({ size: 'sm', className: 'mt-2' })}
                >
                  {item.action.label}
                </Primitive.Action>
              )}
            </div>
            <Primitive.Close className={iconButtonStyles} aria-label="通知を閉じる">
              <X aria-hidden className="size-4" />
            </Primitive.Close>
          </Primitive.Root>
        );
      })}
      <Primitive.Viewport className="fixed right-0 bottom-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom))] z-60 flex w-full max-w-96 flex-col gap-2 p-4 outline-none lg:bottom-0" />
    </Primitive.Provider>
  );
}
