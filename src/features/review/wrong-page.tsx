import { ArrowLeft, Play, RotateCcw, SearchX, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast-store';
import { difficultySchema } from '@/schemas/content';
import type { Difficulty } from '@/types/content';
import { DIFFICULTY_LABELS } from '@/features/quiz/practice';
import { formatDateTime } from '@/features/quiz/format';
import { loadReviewData } from './data';
import { startPracticeNow } from './session';

export default function WrongQuestionsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { context, data, error, reload } = useLearningData(loadReviewData);
  const initialDomain = params.get('domain') ?? 'all';
  const initialDifficulty = params.get('difficulty') ?? 'all';
  const [domain, setDomain] = useState(initialDomain);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [busy, setBusy] = useState(false);

  const entries = useMemo(() => {
    if (!data) return [];
    const questionMap = new Map(data.content.verified.questions.map((question) => [question.id, question]));
    return data.rows.progress
      .filter((row) => !row.lastCorrect && questionMap.has(row.questionId))
      .map((row) => ({ row, question: questionMap.get(row.questionId)! }))
      .sort((a, b) => (b.row.lastIncorrectAt ?? 0) - (a.row.lastIncorrectAt ?? 0) || (a.question.id < b.question.id ? -1 : Number(a.question.id !== b.question.id)));
  }, [data]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, rows } = data;
  const { exam } = content;
  const validDomain = exam.domains.some((item) => item.id === domain) ? domain : 'all';
  const validDifficulty =
    difficulty === 'all' || difficultySchema.options.includes(difficulty as Difficulty)
      ? difficulty
      : 'all';
  const filtered = entries.filter(
    (entry) =>
      (validDomain === 'all' || entry.question.domain === validDomain) &&
      (validDifficulty === 'all' || entry.question.difficulty === validDifficulty),
  );
  const serviceFilter = params.get('service');
  const tagFilter = params.get('tag');
  const contextual = filtered.filter(
    (entry) =>
      (!serviceFilter || entry.question.relatedServices.includes(serviceFilter)) &&
      (!tagFilter || entry.question.tags.includes(tagFilter)),
  );
  const totalWrongAttempts = entries.reduce((sum, entry) => sum + (entry.row.attempts - entry.row.correctCount), 0);
  const unresolvedQuestions = entries.length;
  const masteredSinceWrong = rows.progress.filter(
    (row) => row.attempts > row.correctCount && row.lastCorrect,
  ).length;

  const retry = async (list: typeof entries, title: string) => {
    if (!list.length) return;
    setBusy(true);
    try {
      await startPracticeNow(
        context,
        list.map((entry) => entry.question),
        { title, feedback: 'instant' },
      );
      navigate('/practice/session');
    } catch (cause) {
      console.error(cause);
      toast({ title: '演習を開始できませんでした', tone: 'error' });
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="間違えた問題"
        description="直近の回答が不正解だった問題を、分野と難易度で絞り込んで解き直せます。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Link to="/review" className="inline-flex min-h-11 items-center gap-1 text-sm text-accent underline-offset-2 hover:underline">
              <ArrowLeft aria-hidden className="size-4" />
              復習キューへ
            </Link>
          </>
        }
      />

      <MetricList className="sm:grid-cols-3">
        <MetricBlock label="未克服の問題" value={unresolvedQuestions} unit="問" note="直近の回答が不正解" />
        <MetricBlock label="誤答の延べ回数" value={totalWrongAttempts} unit="回" />
        <MetricBlock label="誤答後に正解した問題" value={masteredSinceWrong} unit="問" note="克服状況は演習で更新" />
      </MetricList>

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-2">
        <Field label="分野">
          {(control) => (
            <Select value={validDomain} onValueChange={setDomain}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての分野</SelectItem>
                {exam.domains.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="難易度">
          {(control) => (
            <Select value={validDifficulty} onValueChange={setDifficulty}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての難易度</SelectItem>
                {difficultySchema.options.map((id) => (
                  <SelectItem key={id} value={id}>
                    {DIFFICULTY_LABELS[id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="tnum text-sm text-muted">
          {contextual.length}問を表示（未克服 {entries.length}問）
          {serviceFilter || tagFilter ? '（弱点分析からの絞り込み中）' : ''}
        </p>
        {contextual.length > 0 && (
          <Button variant="primary" loading={busy} onClick={() => void retry(contextual, '間違えた問題の復習')}>
            <Play aria-hidden className="size-4" />
            表示中の{contextual.length}問を解き直す
          </Button>
        )}
      </div>

      {contextual.length === 0 ? (
        <EmptyState
          icon={entries.length === 0 ? XCircle : SearchX}
          title={entries.length === 0 ? '間違えた問題はまだありません' : '条件に合う問題がありません'}
          description={
            entries.length === 0
              ? '演習で不正解だった問題や、自信のなかった問題がここに集まります。'
              : '分野や難易度の条件を変えて確認してください。'
          }
          action={
            entries.length === 0 ? (
              <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
                <RotateCcw aria-hidden className="size-4" />
                問題演習へ
              </Link>
            ) : (
              <Button
                onClick={() => {
                  setDomain('all');
                  setDifficulty('all');
                }}
              >
                条件をリセット
              </Button>
            )
          }
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {contextual.map(({ row, question }) => (
            <li key={question.id} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{exam.domains.find((item) => item.id === question.domain)?.shortName ?? question.domain}</Badge>
                <Badge tone="neutral">難易度: {DIFFICULTY_LABELS[question.difficulty]}</Badge>
                <Badge tone="error">誤答 {row.attempts - row.correctCount}回</Badge>
                <Badge tone="neutral">回答 {row.attempts}回 / 正解 {row.correctCount}回</Badge>
              </div>
              <Link
                to={`/questions/${question.id}`}
                className="inline-flex min-h-11 items-center text-base font-semibold text-accent underline-offset-2 hover:underline"
              >
                {question.question}
              </Link>
              {question.scenario && <p className="line-clamp-2 text-sm text-muted">{question.scenario}</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>直近の回答: {formatDateTime(row.lastAnsweredAt)}</span>
                {row.lastIncorrectAt !== null && <span>最終誤答: {formatDateTime(row.lastIncorrectAt)}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/questions/${question.id}`} className={buttonStyles()}>
                  問題の詳細と解説
                </Link>
                <Button onClick={() => void retry([{ row, question }], '間違えた問題の復習')} loading={busy}>
                  <Play aria-hidden className="size-4" />
                  この問題を解き直す
                </Button>
                <Link to={`/notes?question=${encodeURIComponent(question.id)}`} className={buttonStyles()}>
                  メモを見る
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
