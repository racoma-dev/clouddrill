import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnswerChoice, type ChoiceResult } from '@/components/shared/answer-choice';
import { Badge } from '@/components/ui/badge';
import type { ExamConfig, Question, ServiceEntry } from '@/types/content';
import { DIFFICULTY_LABELS } from './practice';

export function QuestionMeta({ question, exam }: { question: Question; exam: ExamConfig }) {
  const domain = exam.domains.find((item) => item.id === question.domain);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge mono>{exam.code}</Badge>
      <Badge>{domain?.shortName ?? question.domain}</Badge>
      <Badge>難易度: {DIFFICULTY_LABELS[question.difficulty]}</Badge>
      {question.reviewStatus !== 'verified' && <Badge tone="warning">技術監修前</Badge>}
    </div>
  );
}

/** シナリオ、問題文、シャッフル済みの選択肢。revealed で正誤と解説を開く。 */
export function QuestionView({
  question,
  optionOrder,
  selected,
  revealed = false,
  onSelect,
}: {
  question: Question;
  optionOrder: readonly string[];
  selected: readonly string[];
  revealed?: boolean;
  onSelect?: (selected: string[]) => void;
}) {
  const single = question.type === 'single';
  const byId = new Map(question.options.map((option) => [option.id, option]));
  const resultFor = (id: string): ChoiceResult | undefined => {
    const correct = question.correctAnswers.includes(id);
    if (selected.includes(id)) return correct ? 'correct' : 'incorrect';
    return correct ? 'missed' : undefined;
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="float-left mb-3 w-full max-w-[40em] text-base">
        {question.scenario && <span className="mb-3 block text-muted">{question.scenario}</span>}
        <span className="block font-semibold">{question.question}</span>
        <span className="mt-1 block text-sm text-muted">
          {single ? '1つ選んでください。' : `${question.requiredAnswers}つ選んでください。`}
        </span>
      </legend>
      <div className="clear-both flex flex-col gap-2">
        {optionOrder.map((id, index) => {
          const checked = selected.includes(id);
          return (
            <AnswerChoice
              key={id}
              type={single ? 'radio' : 'checkbox'}
              name={question.id}
              value={id}
              marker={String(index + 1)}
              checked={checked}
              result={revealed ? resultFor(id) : undefined}
              explanation={revealed ? question.optionExplanations[id] : undefined}
              onChange={() => onSelect?.(toggleSelection(question, selected, id))}
            >
              {byId.get(id)?.text}
            </AnswerChoice>
          );
        })}
      </div>
    </fieldset>
  );
}

/** 単一選択は置き換え、複数選択は必要数まで追加する。 */
export function toggleSelection(question: Question, selected: readonly string[], id: string) {
  if (question.type === 'single') return [id];
  if (selected.includes(id)) return selected.filter((value) => value !== id);
  return selected.length < question.requiredAnswers ? [...selected, id] : [...selected];
}

export function Explanation({
  question,
  services,
}: {
  question: Question;
  services: readonly ServiceEntry[];
}) {
  return (
    <div className="flex max-w-[40em] flex-col gap-4 text-sm">
      <section>
        <h3 className="text-base">解説</h3>
        <p>{question.explanation}</p>
      </section>
      {question.keyPoints.length > 0 && (
        <section>
          <h3 className="text-base">覚えるポイント</h3>
          <ul className="list-disc pl-6">
            {question.keyPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      )}
      {question.relatedServices.length > 0 && (
        <section>
          <h3 className="text-base">関連サービス</h3>
          <ul className="flex flex-wrap gap-x-4">
            {question.relatedServices.map((id) => (
              <li key={id}>
                <Link
                  to={`/services/${id}`}
                  className="inline-flex min-h-11 items-center text-accent underline"
                >
                  {services.find((service) => service.id === id)?.shortName ?? id}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 className="text-base">公式ドキュメント</h3>
        <p className="text-xs text-muted">
          外部サイトを新しいタブで開きます。オフラインでは開けません。
        </p>
        <ul>
          {question.references.map((reference) => (
            <li key={reference.url}>
              <a
                href={reference.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 text-accent underline"
              >
                <ExternalLink aria-hidden className="size-4 shrink-0" />
                {reference.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
