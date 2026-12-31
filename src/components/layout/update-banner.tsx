import { RefreshCw } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

/** 新しい版の通知。受験中と演習中は適用を勧めず、終わってから更新してもらう。 */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const { pathname } = useLocation();
  const busy = pathname === '/practice/session' || /^\/exams\/(?!history$)[^/]+$/.test(pathname);
  return (
    <div role="status">
      {needRefresh && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-subtle px-4 py-1">
          <p className="text-xs">
            新しい版があります。
            {busy && '受験や演習を終えてから更新できます。'}
          </p>
          {!busy && (
            <Button size="sm" onClick={() => void updateServiceWorker(true)}>
              <RefreshCw aria-hidden className="size-4" />
              更新する
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
