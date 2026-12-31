import { Search, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IconButton } from '@/components/ui/button';
import { CertificationSwitcher } from './certification-switcher';
import { DemoBanner, DemoModeControl } from './demo-mode';
import { Logo } from './logo';
import { ThemeMenu } from './theme-menu';
import { UpdateBanner } from './update-banner';
import { useOnlineStatus } from './use-online-status';

export function Topbar({ onOpenSearch }: { onOpenSearch: () => void }) {
  const online = useOnlineStatus();
  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <div className="flex h-(--topbar-height) items-center gap-1 px-3 sm:gap-2 lg:px-6">
        <Link
          to="/"
          aria-label="CloudDrill ホーム"
          className="hidden size-11 shrink-0 items-center justify-center rounded-sm xs:flex lg:hidden"
        >
          <Logo className="size-8" />
        </Link>
        <CertificationSwitcher />
        <div className="ml-auto flex items-center gap-1">
          <DemoModeControl />
          <button
            type="button"
            onClick={onOpenSearch}
            aria-keyshortcuts="Control+K Meta+K"
            className="transition-press hidden min-h-11 w-56 items-center gap-2 rounded-sm border border-line-strong bg-bg px-3 text-sm text-muted hover:bg-subtle md:flex"
          >
            <Search aria-hidden className="size-4" />
            検索
            <kbd className="ml-auto rounded-sm border px-1 text-xs">Ctrl K</kbd>
          </button>
          <IconButton label="検索" onClick={onOpenSearch} className="md:hidden">
            <Search aria-hidden className="size-5" />
          </IconButton>
          <ThemeMenu />
        </div>
      </div>
      <DemoBanner />
      <UpdateBanner />
      <div role="status">
        {!online && (
          <p className="flex items-center gap-2 border-t bg-warning-bg px-4 py-1 text-xs text-warning-text">
            <WifiOff aria-hidden className="size-4 shrink-0" />
            オフラインです。保存済みの内容は引き続き使えます。
          </p>
        )}
      </div>
    </header>
  );
}
