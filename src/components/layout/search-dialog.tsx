import { Search } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/choice';
import { cn } from '@/components/ui/cn';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useLearningContext } from '@/stores/learning-context';
import { buildSearchIndex, PAGE_ENTRIES, searchEntries, type SearchEntry } from './search-index';

/** Ctrl+K で開く横断検索。画面、サービス、比較、レッスン、問題、ノートを探す。 */
export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="検索" className="top-4 translate-y-0 sm:top-24">
        <SearchBody onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// 開くたびに入力内容と索引を作り直すため、中身を分けている。
function SearchBody({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const context = useLearningContext((state) => state.context);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [preview, setPreview] = useState(false);
  const [index, setIndex] = useState<SearchEntry[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    buildSearchIndex(context).then(
      (entries) => current && setIndex(entries),
      (error: unknown) => {
        console.error(error);
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [context]);

  const matches = searchEntries(
    query.trim() ? [...PAGE_ENTRIES, ...(index ?? [])] : PAGE_ENTRIES,
    query,
    preview,
  );
  const selected = matches[active];

  const go = (path: string) => {
    onDone();
    navigate(path);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // 日本語入力の確定キーで移動しないようにする。
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (active + step + matches.length) % Math.max(matches.length, 1);
      setActive(next);
      document.getElementById(`search-option-${next}`)?.scrollIntoView({ block: 'nearest' });
    }
    if (event.key === 'Enter' && selected) {
      event.preventDefault();
      go(selected.path);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        role="combobox"
        aria-label="画面と教材を検索"
        aria-expanded
        aria-controls="search-results"
        aria-activedescendant={selected ? `search-option-${active}` : undefined}
        autoComplete="off"
        placeholder="サービス名、用語、画面名"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <Checkbox
        label="技術監修前の教材も含める"
        checked={preview}
        onCheckedChange={(value) => {
          setPreview(value === true);
          setActive(0);
        }}
      />
      <ul
        id="search-results"
        role="listbox"
        aria-label="検索結果"
        className="max-h-[50dvh] overflow-y-auto"
      >
        {matches.map((entry, at) => (
          <li
            key={`${entry.group}:${entry.key}`}
            id={`search-option-${at}`}
            role="option"
            aria-selected={at === active}
            onClick={() => go(entry.path)}
            onPointerMove={() => setActive(at)}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-3 py-1 text-sm',
              at === active && 'bg-subtle',
            )}
          >
            <span className="w-16 shrink-0 text-xs text-muted">{entry.group}</span>
            <span className="line-clamp-2 min-w-0 flex-1">{entry.title}</span>
            {entry.preview && <Badge tone="warning">監修前</Badge>}
          </li>
        ))}
      </ul>
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        {failed ? (
          '教材を読み込めなかったため、画面名だけを検索しています。'
        ) : query.trim() && !index ? (
          '読み込み中'
        ) : matches.length === 0 ? (
          <>
            <Search aria-hidden className="size-4" />
            該当する項目がありません
          </>
        ) : null}
      </p>
    </div>
  );
}
