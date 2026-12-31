import { cn } from '@/components/ui/cn';

export const SELF_RATINGS = [
  { value: 1, label: 'もう一度', hint: '理解できていない' },
  { value: 2, label: '難しい', hint: '迷った' },
  { value: 3, label: 'できた', hint: '根拠を言える' },
  { value: 4, label: '簡単', hint: '即答できた' },
] as const;

export type SelfRatingValue = (typeof SELF_RATINGS)[number]['value'];

/** 回答後の4段階自己評価。 */
export function SelfRating({
  value,
  onChange,
}: {
  value?: SelfRatingValue;
  onChange: (value: SelfRatingValue) => void;
}) {
  return (
    <div
      role="group"
      aria-label="理解度の自己評価"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {SELF_RATINGS.map((rating) => (
        <button
          key={rating.value}
          type="button"
          aria-pressed={value === rating.value}
          onClick={() => onChange(rating.value)}
          className={cn(
            'transition-press min-h-12 rounded-sm border border-line-strong bg-surface px-2 py-1 text-center hover:bg-subtle active:translate-y-px',
            'aria-pressed:border-solid aria-pressed:bg-solid aria-pressed:text-on-solid',
          )}
        >
          <span className="block text-sm font-semibold">{rating.label}</span>
          <span className="block text-xs opacity-90">{rating.hint}</span>
        </button>
      ))}
    </div>
  );
}
