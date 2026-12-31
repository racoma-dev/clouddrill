import { Button } from '@/components/ui/button';
import { PageSkeleton } from '@/components/ui/skeleton';
import { StatusNotice } from './status-notice';

export function LoadState({ error, onRetry }: { error?: Error; onRetry: () => void }) {
  if (!error) return <PageSkeleton />;
  return (
    <StatusNotice
      tone="error"
      title="読み込めませんでした"
      live
      action={<Button onClick={onRetry}>もう一度読み込む</Button>}
    >
      このブラウザで保存領域が使えない場合があります。プライベートウィンドウを閉じて開き直してください。
    </StatusNotice>
  );
}
