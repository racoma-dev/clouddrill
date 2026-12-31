import { Monitor, Moon, Sun } from 'lucide-react';
import { usePreferences, type ThemePreference } from '@/app/preferences';
import { iconButtonStyles } from '@/components/ui/button-styles';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const themes = [
  { value: 'system', label: '端末の設定に合わせる', Icon: Monitor },
  { value: 'light', label: 'ライト', Icon: Sun },
  { value: 'dark', label: 'ダーク', Icon: Moon },
] as const;

export function ThemeMenu() {
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const current = themes.find((item) => item.value === theme) ?? themes[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={iconButtonStyles} aria-label={`テーマ: ${current.label}`}>
        <current.Icon aria-hidden className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as ThemePreference)}
        >
          {themes.map(({ value, label, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden className="size-4 text-muted" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
