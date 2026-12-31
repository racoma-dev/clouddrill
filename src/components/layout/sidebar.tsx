import { NavLink } from 'react-router-dom';
import { cn } from '@/components/ui/cn';
import { Logo } from './logo';
import { NAV_ITEMS } from './nav-items';

export function NavList({
  items = NAV_ITEMS,
  onNavigate,
}: {
  items?: typeof NAV_ITEMS;
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => (
        <li key={item.path}>
          <NavLink
            to={item.path}
            end={item.path === '/' || item.path === '/settings' || item.path === '/review'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'transition-press flex min-h-11 items-center gap-3 rounded-r-none border-l-2 px-3 text-sm',
                isActive
                  ? 'border-accent bg-subtle font-semibold text-fg'
                  : 'border-transparent text-muted hover:bg-subtle hover:text-fg',
              )
            }
          >
            <item.icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            {item.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function Sidebar() {
  return (
    <div className="fixed inset-y-0 left-0 hidden w-(--sidebar-width) flex-col border-r bg-surface lg:flex">
      <div className="flex h-(--topbar-height) shrink-0 items-center gap-2 border-b px-4">
        <Logo className="size-8" />
        <span className="font-semibold">CloudDrill</span>
      </div>
      <nav aria-label="メインメニュー" className="min-h-0 overflow-y-auto p-2">
        <NavList />
      </nav>
    </div>
  );
}
