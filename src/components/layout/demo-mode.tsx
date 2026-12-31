import { FlaskConical, RotateCcw, LogOut } from 'lucide-react';
import { useState } from 'react';
import { initDemo, switchMode } from '@/app/learning';
import { usePreferences } from '@/app/preferences';
import { Button } from '@/components/ui/button';
import { iconButtonStyles } from '@/components/ui/button-styles';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast-store';

function attempt(action: () => Promise<void>) {
  action().catch((error: unknown) => {
    console.error(error);
    toast({ title: '操作できませんでした', tone: 'error' });
  });
}

export function DemoModeControl() {
  const demo = usePreferences((state) => state.mode === 'demo');
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={`${iconButtonStyles} sm:w-auto sm:gap-2 sm:px-3`}>
        <FlaskConical aria-hidden className="size-5 sm:size-4" />
        <span className="sr-only text-sm sm:not-sr-only">{demo ? 'デモ中' : 'デモモード'}</span>
      </DialogTrigger>
      <DialogContent
        title={demo ? 'デモモードで表示しています' : 'デモモードを始めますか'}
        description={
          demo
            ? '表示している成績と履歴は架空のサンプルです。通常の学習記録には触れません。'
            : '架空の学習データで画面を試せます。通常の学習記録とは別に保存し、混ざることはありません。'
        }
        footer={
          <>
            <DialogClose asChild>
              <Button>閉じる</Button>
            </DialogClose>
            <Button
              variant="primary"
              onClick={() => {
                setOpen(false);
                attempt(() => switchMode(demo ? 'personal' : 'demo'));
              }}
            >
              {demo ? '通常モードに戻る' : 'デモを始める'}
            </Button>
          </>
        }
      />
    </Dialog>
  );
}

/** デモ中はどの画面でも常に表示する。 */
export function DemoBanner() {
  const demo = usePreferences((state) => state.mode === 'demo');
  if (!demo) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t bg-warning-bg px-4 py-1 text-warning-text">
      <p className="flex items-center gap-2 text-xs font-semibold">
        <FlaskConical aria-hidden className="size-4 shrink-0" />
        デモモード: 架空のサンプルデータです
      </p>
      <div className="flex gap-1">
        <Button
          size="sm"
          onClick={() =>
            attempt(async () => {
              await initDemo(true);
              toast({ title: 'デモデータを初期化しました' });
            })
          }
        >
          <RotateCcw aria-hidden className="size-4" />
          初期化
        </Button>
        <Button size="sm" onClick={() => attempt(() => switchMode('personal'))}>
          <LogOut aria-hidden className="size-4" />
          通常モードへ
        </Button>
      </div>
    </div>
  );
}
