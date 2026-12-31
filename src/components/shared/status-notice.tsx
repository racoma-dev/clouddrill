import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

const tones = {
  info: { Icon: Info, box: 'border-accent bg-surface', icon: 'text-accent' },
  success: { Icon: CircleCheck, box: 'border-success bg-success-bg', icon: 'text-success-text' },
  warning: { Icon: TriangleAlert, box: 'border-warning bg-warning-bg', icon: 'text-warning-text' },
  error: { Icon: CircleAlert, box: 'border-error bg-error-bg', icon: 'text-error-text' },
};

/** 画面内の状態通知。色に加えてアイコンと見出しで意味を伝える。 */
export function StatusNotice({
  tone = 'info',
  title,
  children,
  action,
  live = false,
}: {
  tone?: keyof typeof tones;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** 操作の結果として後から現れる通知は true にして読み上げる。 */
  live?: boolean;
}) {
  const { Icon, box, icon } = tones[tone];
  return (
    <div
      role={live ? (tone === 'error' ? 'alert' : 'status') : undefined}
      className={cn('flex items-start gap-3 rounded-sm border p-3 text-fg', box)}
    >
      <Icon aria-hidden className={cn('mt-1 size-5 shrink-0', icon)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="text-sm">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
