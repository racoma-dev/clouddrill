import { Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { DIFFICULTY_LABELS } from '@/features/quiz/practice';
import { loadStudyContent, readStudyRecords } from '@/features/quiz/content';
import type { Difficulty } from '@/types/content';

function loadQuestionsData(context: Parameters<typeof readStudyRecords>[0]) {
  return Promise.all([loadStudyContent(context), readStudyRecords(context)]).then(
    ([content, records]) => ({ content, records }),
  );
}

const DIFFICULTIES: Difficulty[] = ['beginner', 'standard', 'applied', 'practical'];
const DIFFICULTY_ORDER: Record<Difficulty, number> = {
  beginner: 0,
  standard: 1,
  applied: 2,
  practical: 3,
};

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

export default function QuestionsPage() {
  const [params] = useSearchParams();
  const { context, data, error, reload } = useLearningData(loadQuestionsData);
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState(params.get('domain') ?? 'all');
  const [difficulty, setDifficulty] = useState('all');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('id');
  const [preview, setPreview] = useState(false);
  const [visible, setVisible] = useState(30);

  const filtered = useMemo(() => {
    if (!data) return [];
    const source = preview ? data.content.preview.questions : data.content.verified.questions;
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const progress = new Map(data.records.progress.map((row) => [row.questionId, row]));
    const rows = source.filter((question) => {
      if (domain !== 'all' && question.domain !== domain) return false;
      if (difficulty !== 'all' && question.difficulty !== difficulty) return false;
      if (type !== 'all' && question.type !== type) return false;
      if (words.length === 0) return true;
      const haystack = normalize(
        [
          question.id,
          question.question,
          question.scenario ?? '',
          question.explanation,
          question.tags.join(' '),
        ].join(' '),
      );
      return words.every((word) => haystack.includes(word));
    });
    return [...rows].sort((a, b) => {
      if (sort === 'difficulty') {
        return (
          DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] ||
          (a.id < b.id ? -1 : Number(a.id !== b.id))
        );
      }
      if (sort === 'recent') {
        const left = progress.get(a.id)?.lastAnsweredAt ?? 0;
        const right = progress.get(b.id)?.lastAnsweredAt ?? 0;
        return right - left || (a.id < b.id ? -1 : Number(a.id !== b.id));
      }
      return a.id < b.id ? -1 : Number(a.id !== b.id);
    });
  }, [data, preview, query, domain, difficulty, type, sort]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, records } = data;
  const progress = new Map(records.progress.map((row) => [row.questionId, row]));
  const source = preview ? content.preview.questions : content.verified.questions;
  const shown = filtered.slice(0, visible);
  const resetFilters = () => {
    setQuery('');
    setDomain('all');
    setDifficulty('all');
    setType('all');
    setSort('id');
    setVisible(30);
  };

  return (
    <>
      <PageHeader
        title="問題一覧"
        description="監修済みの問題を検索し、分野・難易度・形式で絞り込んで詳細を確認します。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">表示 {source.length}問</Badge>
          </>
        }
        actions={
          <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
            演習を設定する
          </Link>
        }
      />

      <Switch
        label="技術監修前プレビューで見る"
        description={`監修前の${content.preview.questions.length}問を表示します。内容に誤りが含まれる可能性があります。`}
        checked={preview}
        onCheckedChange={(checked) => {
          setPreview(checked);
          setVisible(30);
        }}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない問題です。通常の演習・模試・復習の対象外で、回答も記録されません。
        </StatusNotice>
      )}

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="キーワード検索" hint="問題文、解説、タグ、問題IDから探せます。">
          {(control) => (
            <Input
              {...control}
              type="search"
              placeholder="例: S3、暗号化、責任共有"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisible(30);
              }}
            />
          )}
        </Field>
        <Field label="分野">
          {(control) => (
            <Select value={domain} onValueChange={setDomain}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての分野</SelectItem>
                {content.exam.domains.map((item) => (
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
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての難易度</SelectItem>
                {DIFFICULTIES.map((id) => (
                  <SelectItem key={id} value={id}>
                    {DIFFICULTY_LABELS[id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="問題形式">
          {(control) => (
            <Select value={type} onValueChange={setType}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての形式</SelectItem>
                <SelectItem value="single">単一選択</SelectItem>
                <SelectItem value="multiple">複数選択</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="並び順">
          {(control) => (
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="id">問題ID順</SelectItem>
                <SelectItem value="difficulty">難易度順</SelectItem>
                <SelectItem value="recent">最近の解答日順</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="tnum text-sm text-muted">
          {filtered.length}問を表示（{preview ? '技術監修前' : '監修済み'} {source.length}問）
        </p>
        {(query || domain !== 'all' || difficulty !== 'all' || type !== 'all' || sort !== 'id') && (
          <Button size="sm" variant="ghost" onClick={resetFilters}>
            <SlidersHorizontal aria-hidden className="size-4" />
            絞り込みを解除
          </Button>
        )}
      </div>

      {source.length === 0 || filtered.length === 0 ? (
        source.length === 0 && !preview ? (
          <EmptyState
            icon={Search}
            title="監修済みの問題はまだありません"
            description="技術監修が済んだ問題は通常表示に追加されます。監修前の問題は「技術監修前プレビューで見る」から確認できます。"
            action={
              <Button variant="primary" onClick={() => setPreview(true)}>
                技術監修前プレビューを見る
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="条件に合う問題が見つかりません"
            description="キーワードや分野、難易度、形式の条件を変えて確認してください。"
            action={<Button onClick={resetFilters}>条件をリセット</Button>}
          />
        )
      ) : (
        <>
          <ul className="divide-y overflow-hidden rounded-md border bg-surface">
            {shown.map((question) => {
              const row = progress.get(question.id);
              return (
                <li key={question.id} className="flex flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      {content.exam.domains.find((item) => item.id === question.domain)?.shortName ??
                        question.domain}
                    </Badge>
                    <Badge tone="neutral">難易度: {DIFFICULTY_LABELS[question.difficulty]}</Badge>
                    <Badge tone="neutral">
                      {question.type === 'single' ? '単一選択' : `複数選択（${question.requiredAnswers}つ）`}
                    </Badge>
                    {question.reviewStatus !== 'verified' && <Badge tone="warning">技術監修前</Badge>}
                  </div>
                  <Link
                    to={`/questions/${question.id}`}
                    className="inline-flex min-h-11 items-center text-base font-semibold text-accent underline-offset-2 hover:underline"
                  >
                    {question.question}
                  </Link>
                  {question.scenario && (
                    <p className="line-clamp-2 max-w-[40em] text-sm text-muted">{question.scenario}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>
                      {row
                        ? `回答${row.attempts}回・正解${row.correctCount}回・直近${row.lastCorrect ? '正解' : '不正解'}`
                        : '未回答'}
                    </span>
                    {question.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="rounded-sm border px-1">
                        {tag}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {filtered.length > shown.length && (
            <Button className="self-start" onClick={() => setVisible((value) => value + 30)}>
              さらに表示（残り {filtered.length - shown.length}問）
            </Button>
          )}
        </>
      )}
    </>
  );
}
