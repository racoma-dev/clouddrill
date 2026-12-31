import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/components/ui/cn';
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/ui/drawer';
import { NAV_ITEMS } from './nav-items';
import { NavList } from './sidebar';

const itemStyles =
  'flex min-h-16 w-full flex-col items-center justify-center gap-1 border-t-2 text-xs leading-none -outline-offset-4';
const state = (active: boolean) =>
  active ? 'border-accent font-semibold text-fg' : 'border-transparent text-muted';

export function BottomNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const primary = NAV_ITEMS.filter((item) => item.primary);
  const rest = NAV_ITEMS.filter((item) => !item.primary);
  const restActive = rest.some((item) => pathname.startsWith(item.path));
  return (
    <nav
      aria-label="メインメニュー"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {primary.map((item) => (
          <li key={item.path}>
            <NavLink
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => cn(itemStyles, state(isActive))}
            >
              <item.icon aria-hidden className="size-5" strokeWidth={1.75} />
              {item.shortLabel}
            </NavLink>
          </li>
        ))}
        <li>
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerTrigger className={cn(itemStyles, state(restActive))}>
              <Ellipsis aria-hidden className="size-5" />
              その他
            </DrawerTrigger>
            <DrawerContent title="その他のメニュー" side="bottom">
              <NavList items={rest} onNavigate={() => setOpen(false)} />
            </DrawerContent>
          </Drawer>
        </li>
      </ul>
    </nav>
  );
}
