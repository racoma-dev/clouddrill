import { Check, CircleCheck, CircleX } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';

export type ChoiceResult = 'correct' | 'incorrect' | 'missed';

const results = {
  correct: { label: '正解', Icon: CircleCheck, box: 'border-success', tag: 'text-success-text' },
  incorrect: { label: '不正解', Icon: CircleX, box: 'border-error', tag: 'text-error-text' },
  missed: {
    label: '正解（未選択）',
    Icon: CircleCheck,
    box: 'border-success border-dashed',
    tag: 'text-success-text',
  },
};

/**
 * 問題演習の選択肢。fieldset と legend の中に並べて使う。
 * 回答後は result と explanation を渡すと、その場に解説を展開する。
 */
export function AnswerChoice({
  type,
  name,
  value,
  marker,
  checked,
  onChange,
  result,
  explanation,
  children,
}: {
  type: 'radio' | 'checkbox';
  name: string;
  value: string;
  marker: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  result?: ChoiceResult;
  explanation?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const answered = result !== undefined || explanation !== undefined;
  const state = result ? results[result] : undefined;
  return (
    <div
      className={cn(
        'transition-press rounded-md border bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        checked && !state && 'border-accent bg-subtle',
        state?.box,
      )}
    >
      <label
        htmlFor={id}
        className={cn('flex min-h-12 items-start gap-3 p-3', !answered && 'cursor-pointer')}
      >
        <input
          id={id}
          type={type}
          name={name}
          value={value}
          checked={checked}
          disabled={answered}
          onChange={(event) => onChange(event.target.checked)}
          className="sr-only"
          aria-describedby={explanation ? `${id}-explanation` : undefined}
        />
        <span
          aria-hidden
          className={cn(
            'mt-px flex size-6 shrink-0 items-center justify-center border font-mono text-xs font-semibold',
            type === 'radio' ? 'rounded-full' : 'rounded-sm',
            checked ? 'border-solid bg-solid text-on-solid' : 'border-line-strong text-muted',
          )}
        >
          {checked && !state ? <Check className="size-4" /> : marker}
        </span>
        <span className="min-w-0 flex-1 text-base">
          {children}
          {state && (
            <span className={cn('flex items-center gap-1 text-sm font-semibold', state.tag)}>
              <state.Icon aria-hidden className="size-4" />
              {state.label}
              {checked && '・あなたの回答'}
            </span>
          )}
        </span>
      </label>
      {explanation && (
        <div id={`${id}-explanation`} className="anim-page border-t py-3 pr-3 pl-12 text-sm">
          <div className="max-w-[40em]">{explanation}</div>
        </div>
      )}
    </div>
  );
}
