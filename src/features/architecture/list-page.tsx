import { Network, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { codeFor } from '@/app/learning';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  examCodeFor,
  loadDiagramContent,
  PATTERN_LABELS,
  PATTERNS,
} from './catalog';

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

export default function DiagramsPage() {
  const { context, data, error, reload } = useLearningData(loadDiagramContent);
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [pattern, setPattern] = useState('all');
  const [exam, setExam] = useState('all');
  const [preview, setPreview] = useState(false);

  const source = useMemo(
    () => (data ? (preview ? data.preview : data.verified) : []),
    [data, preview],
  );
  const filtered = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return source.filter((item) => {
      if (difficulty !== 'all' && item.difficulty !== difficulty) return false;
      if (pattern !== 'all' && item.pattern !== pattern) return false;
      if (exam !== 'all' && !item.examIds.includes(exam)) return false;
      if (words.length === 0) return true;
      const haystack = normalize(`${item.title} ${item.scenario} ${item.prompt}`);
      return words.every((word) => haystack.includes(word));
    });
  }, [source, query, difficulty, pattern, exam]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const total = data.verified.length + data.preview.length;
  const resetFilters = () => {
    setQuery('');
    setDifficulty('all');
    setPattern('all');
    setExam('all');
  };

  return (
    <>
      <PageHeader
        title="構成図学習"
        description="AWSの構成図を読み、サービスを配置したり処理順を並べ替えたりして学びます。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">全 {total} 問</Badge>
          </>
        }
      />

      {data.verified.length === 0 && !preview && (
        <StatusNotice tone="info" title="監修済みの構成図問題はまだありません">
          技術監修が済んだ問題は通常表示に追加されます。監修前の問題は「技術監修前プレビュー」で試せます。
        </StatusNotice>
      )}

      <Switch
        label="技術監修前プレビューで見る"
        description={`監修前の${data.preview.length}問を表示します。内容に誤りが含まれる可能性があります。`}
        checked={preview}
        onCheckedChange={setPreview}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない問題です。演習結果は学習記録に反映されません。
        </StatusNotice>
      )}

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="キーワード検索">
          {(control) => (
            <Input
              {...control}
              type="search"
              placeholder="例: マルチAZ、SQS"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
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
        <Field label="出題パターン">
          {(control) => (
            <Select value={pattern} onValueChange={setPattern}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべてのパターン</SelectItem>
                {PATTERNS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {PATTERN_LABELS[id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="対象資格">
          {(control) => (
            <Select value={exam} onValueChange={setExam}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべての資格</SelectItem>
                <SelectItem value="clf-c02">CLF-C02</SelectItem>
                <SelectItem value="saa-c03">SAA-C03</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <p role="status" className="tnum text-sm text-muted">
        {filtered.length} 問を表示（全 {source.length} 問）
      </p>

      {filtered.length === 0 ? (
        source.length === 0 && !preview ? (
          <EmptyState
            icon={Network}
            title="監修済みの構成図問題はまだありません"
            description="監修前の問題は、上の「技術監修前プレビューで見る」から確認できます。"
            action={
              <Button variant="primary" onClick={() => setPreview(true)}>
                技術監修前プレビューを見る
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="条件に合う構成図問題が見つかりません"
            description="難易度・パターン・対象資格の条件を変えて確認してください。"
            action={<Button onClick={resetFilters}>条件をリセット</Button>}
          />
        )
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {filtered.map((item) => (
            <li key={item.id}>
              <Link
                to={`/diagrams/${item.id}`}
                className="transition-press flex min-h-11 flex-col gap-2 p-4 hover:bg-subtle"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base">{item.title}</h2>
                  {item.reviewStatus !== 'verified' && (
                    <Badge tone="warning">技術監修前</Badge>
                  )}
                </div>
                <p className="line-clamp-2 max-w-[40em] text-sm text-muted">{item.scenario}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{PATTERN_LABELS[item.pattern] ?? item.pattern}</Badge>
                  <Badge tone="neutral">{DIFFICULTY_LABELS[item.difficulty] ?? item.difficulty}</Badge>
                  <Badge tone="neutral">
                    {data.domainNames[item.domain] ?? item.domain}
                  </Badge>
                  {examCodeFor(item, data.examCodes).map((code) => (
                    <Badge key={code} tone="neutral" mono>
                      {code}
                    </Badge>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        <Link to="/lessons" className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline">
          関連するミニレッスンを読む
        </Link>
        <Link to="/services" className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline">
          サービス図鑑で確認する
        </Link>
      </div>
    </>
  );
}
