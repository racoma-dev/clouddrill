import { cn } from './cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('anim-skeleton h-4 rounded-sm bg-subtle', className)} />;
}

/** 画面の読み込み中表示。読み上げには1回だけ状態を伝える。 */
export function PageSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">読み込み中</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="w-full max-w-lg" />
      <Skeleton className="mt-4 h-48 w-full" />
    </div>
  );
}
