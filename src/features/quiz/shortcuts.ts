import { useEffect, useRef } from 'react';

export type ShortcutHandlers = {
  choose: (index: number) => void;
  confirm: () => void;
  previous: () => void;
  next: () => void;
  bookmark?: () => void;
  note?: () => void;
  flag?: () => void;
  escape?: () => void;
};

/** キー入力を操作名へ変える。入力欄、IME変換中、ダイアログ表示中は何もしない。 */
export function shortcutFor(event: KeyboardEvent, dialogOpen: boolean) {
  if (event.isComposing || event.keyCode === 229) return null;
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return null;
  if (dialogOpen) return null;
  const target = event.target instanceof HTMLElement ? event.target : null;
  const input = target instanceof HTMLInputElement ? target : null;
  const choice = input?.type === 'radio' || input?.type === 'checkbox';
  if (
    target &&
    ((input && !choice) ||
      target.isContentEditable ||
      target.matches('textarea, select, [role="combobox"], [role="listbox"]'))
  )
    return null;
  if (/^[1-6]$/.test(event.key)) return { name: 'choose', index: Number(event.key) - 1 } as const;
  // ボタンやリンクにフォーカスがあるときの Enter は、その部品の操作を優先する。
  if (event.key === 'Enter')
    return target?.closest('button, a, summary') ? null : ({ name: 'confirm' } as const);
  // ラジオボタン上の矢印キーは、選択肢の移動に使う。
  if (event.key === 'ArrowLeft') return choice ? null : ({ name: 'previous' } as const);
  if (event.key === 'ArrowRight') return choice ? null : ({ name: 'next' } as const);
  if (event.key === 'Escape') return { name: 'escape' } as const;
  const letter = event.key.toLowerCase();
  if (letter === 'b') return { name: 'bookmark' } as const;
  if (letter === 'n') return { name: 'note' } as const;
  if (letter === 'f') return { name: 'flag' } as const;
  return null;
}

export function useQuizShortcuts(handlers: ShortcutHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const action = shortcutFor(event, !!document.querySelector('[role="dialog"]'));
      if (!action) return;
      const current = latest.current;
      if (action.name === 'choose') current.choose(action.index);
      else {
        const run = current[action.name];
        if (!run) return;
        run();
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
