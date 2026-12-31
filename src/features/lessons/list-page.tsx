import { BookOpen, Check, GraduationCap, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { codeFor } from '@/app/learning';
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
import {
  DIFFICULTY_LABELS,
  domainNameFor,
  loadLessonContent,
} from './catalog';

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

export default function LessonsPage() {
  const { context, data, error, reload } = useLearningData(loadLessonContent);
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [preview, setPreview] = useState(false);

  const source = useMemo(
    () => (data ? (preview ? data.preview : data.verified) : []),
    [data, preview],
  );
  const filtered = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return source.filter((lesson) => {
      if (domain !== 'all' && lesson.domain !== domain) return false;
      if (difficulty !== 'all' && lesson.difficulty !== difficulty) return false;
      if (words.length === 0) return true;
      const haystack = normalize(
        `${lesson.title} ${lesson.objectives.join(' ')} ${lesson.summary.join(' ')}`,
      );
      return words.every((word) => haystack.includes(word));
    });
  }, [source, query, domain, difficulty]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const completed = new Set(data.completedLessonIds);
  const completedVisible = source.filter((lesson) => completed.has(lesson.id)).length;
  const resetFilters = () => {
    setQuery('');
    setDomain('all');
    setDifficulty('all');
  };

  return (
    <>
      <PageHeader
        title="ミニレッスン"
        description="短時間で読める解説と理解度チェックで、基礎と設計の考え方を押さえます。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">
              読了 {completedVisible} / {source.length}
            </Badge>
          </>
        }
        actions={
          <Link to="/roadmap" className={buttonStyles()}>
            学習ロードマップ
          </Link>
        }
      />

      {data.verified.length === 0 && !preview && (
        <StatusNotice tone="info" title="監修済みのミニレッスンはまだありません">
          技術監修が済んだレッスンは通常表示に追加されます。監修前のレッスンは「技術監修前プレビュー」で読めます（読了は記録されません）。
        </StatusNotice>
      )}

      <Switch
        label="技術監修前プレビューで読む"
        description={`監修前の${data.preview.length}本を表示します。読了状態は記録されません。`}
        checked={preview}
        onCheckedChange={setPreview}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいないレッスンです。内容に誤りが含まれる可能性があります。
        </StatusNotice>
      )}

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-3">
        <Field label="キーワード検索">
          {(control) => (
            <Input
              {...control}
              type="search"
              placeholder="例: VPC、責任共有"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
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
                {data.exam.domains.map((item) => (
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
                {Object.entries(DIFFICULTY_LABELS).map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <p role="status" className="tnum text-sm text-muted">
        {filtered.length} 本を表示（全 {source.length} 本）
      </p>

      {filtered.length === 0 ? (
        source.length === 0 && !preview ? (
          <EmptyState
            icon={GraduationCap}
            title="監修済みのミニレッスンはまだありません"
            description="監修前のレッスンは、上の「技術監修前プレビューで読む」から確認できます。"
            action={
              <Button variant="primary" onClick={() => setPreview(true)}>
                技術監修前プレビューを見る
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="条件に合うミニレッスンが見つかりません"
            description="キーワードや分野、難易度の条件を変えて確認してください。"
            action={<Button onClick={resetFilters}>条件をリセット</Button>}
          />
        )
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {filtered.map((lesson) => {
            const done = completed.has(lesson.id);
            return (
              <li key={lesson.id}>
                <Link
                  to={`/lessons/${lesson.id}`}
                  className="transition-press flex min-h-11 flex-col gap-2 p-4 hover:bg-subtle"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base">{lesson.title}</h2>
                    {done && (
                      <Badge tone="success">
                        <Check aria-hidden className="size-4" />
                        読了
                      </Badge>
                    )}
                    {lesson.reviewStatus !== 'verified' && (
                      <Badge tone="warning">技術監修前</Badge>
                    )}
                  </div>
                  <p className="line-clamp-2 max-w-[40em] text-sm text-muted">{lesson.summary[0]}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{domainNameFor(data.exam, lesson.domain)}</Badge>
                    <Badge tone="neutral">
                      {DIFFICULTY_LABELS[lesson.difficulty] ?? lesson.difficulty}
                    </Badge>
                    <span className="tnum font-mono text-xs text-muted">
                      約 {lesson.estimatedMinutes} 分
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Link to="/services" className={buttonStyles()}>
          <BookOpen aria-hidden className="size-4" />
          サービス図鑑を見る
        </Link>
        <Link to="/diagrams" className={buttonStyles()}>
          構成図学習へ
        </Link>
      </div>
    </>
  );
}
