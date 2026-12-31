export type FlashcardAction =
  | { name: 'flip' }
  | { name: 'rate'; index: number }
  | { name: 'previous' }
  | { name: 'next' }
  | { name: 'favorite' };

/**
 * フラッシュカードのキー操作を解釈する。
 * 入力欄・IME変換中・修飾キー付き・ダイアログ表示中は何もしない。
 */
export function flashcardShortcutFor(
  event: KeyboardEvent,
  dialogOpen: boolean,
): FlashcardAction | null {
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
  ) {
    return null;
  }
  if (event.key === ' ') {
    // ボタンやリンク上の Space は、その部品の標準操作を優先する。
    return target?.closest('button, a, summary') ? null : { name: 'flip' };
  }
  if (/^[1-4]$/.test(event.key)) return { name: 'rate', index: Number(event.key) - 1 };
  const inRadioGroup = !!target?.closest('[role="radiogroup"]');
  if (event.key === 'ArrowLeft')
    return choice || inRadioGroup ? null : { name: 'previous' };
  if (event.key === 'ArrowRight')
    return choice || inRadioGroup ? null : { name: 'next' };
  if (event.key.toLowerCase() === 'f') return { name: 'favorite' };
  return null;
}
