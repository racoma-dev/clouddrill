import { Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router-dom';
import { ErrorBoundary } from '@/components/shared/error-boundary';
import { PageSkeleton } from '@/components/ui/skeleton';
import { useLearningContext } from '@/stores/learning-context';
import { BottomNav } from './bottom-nav';
import { SearchDialog } from './search-dialog';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

export function AppShell() {
  const { pathname } = useLocation();
  const { mode, examId } = useLearningContext((state) => state.context);
  // 資格やモードを切り替えたら画面を作り直し、前の状態を持ち越さない。
  // 目標設定の画面は保存の途中で資格を切り替えるため除く。
  const viewKey = pathname === '/start' ? pathname : `${pathname}:${mode}:${examId}`;
  const matches = useMatches();
  const title = (matches.at(-1)?.handle as { title?: string } | undefined)?.title;
  const [searchOpen, setSearchOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  useEffect(() => {
    document.title = title ? `${title} | CloudDrill` : 'CloudDrill';
  }, [title]);

  // 画面を移ったら本文へフォーカスを移し、読み上げの起点を合わせる。
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ハッシュルーターのため、href="#main" は使わずにフォーカスを移す。
  const skipToMain = (event: MouseEvent) => {
    event.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        onClick={skipToMain}
        className="fixed top-2 left-2 z-60 flex min-h-11 -translate-y-24 items-center rounded-sm border bg-surface px-4 text-sm text-accent focus:translate-y-0"
      >
        本文へ移動
      </a>
      <Sidebar />
      <div className="lg:pl-(--sidebar-width)">
        <Topbar onOpenSearch={() => setSearchOpen(true)} />
        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-6 pb-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom)+32px)] outline-none sm:px-6 lg:px-8 lg:pb-12"
        >
          <ErrorBoundary resetKey={viewKey}>
            <Suspense fallback={<PageSkeleton />}>
              <div key={viewKey} className="anim-page flex flex-col gap-6">
                <Outlet />
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
      <ScrollRestoration />
    </div>
  );
}
