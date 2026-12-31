import { BookOpen, Search, SlidersHorizontal } from 'lucide-react';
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
  loadDictionaryContent,
  SERVICE_CATEGORIES,
  serviceCategoryLabel,
} from './catalog';

const EXAM_FILTERS = [
  ['all', 'すべての資格'],
  ['clf-c02', 'CLF-C02'],
  ['saa-c03', 'SAA-C03'],
] as const;

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

export default function ServicesPage() {
  const { context, data, error, reload } = useLearningData(loadDictionaryContent);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [examFilter, setExamFilter] = useState('all');
  const [preview, setPreview] = useState(false);

  const allServices = data?.allServices ?? [];
  const verifiedCount = data?.verified.services.length ?? 0;
  const source = useMemo(
    () => (data ? (preview ? data.preview.services : data.verified.services) : []),
    [data, preview],
  );

  const filtered = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return source.filter((service) => {
      if (category !== 'all' && service.category !== category) return false;
      if (examFilter !== 'all' && !service.examIds.includes(examFilter)) return false;
      if (words.length === 0) return true;
      const haystack = normalize(
        [
          service.officialName,
          service.shortName,
          service.abbreviation ?? '',
          service.oneLiner,
          service.description,
          service.relatedTerms.join(' '),
          serviceCategoryLabel(service.category),
        ].join(' '),
      );
      return words.every((word) => haystack.includes(word));
    });
  }, [source, query, category, examFilter]);

  if (!data) return <LoadState error={error} onRetry={reload} />;

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setExamFilter('all');
  };

  return (
    <>
      <PageHeader
        title="サービス図鑑"
        description="AWSサービスの役割、使い分け、試験での注目点を調べられます。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">掲載 {allServices.length} サービス</Badge>
          </>
        }
      />

      {verifiedCount === 0 && !preview && (
        <StatusNotice tone="info" title="監修済みのサービスはまだありません">
          AWSの技術監修が済んだサービスは、この画面の通常表示に自動で追加されます。監修前の内容は「技術監修前プレビュー」で確認できます。
        </StatusNotice>
      )}

      <Switch
        label="技術監修前プレビューで見る"
        description={`監修前の${data.preview.services.length}サービスを表示します。内容に誤りが含まれる可能性があります。`}
        checked={preview}
        onCheckedChange={setPreview}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          表示している内容はAWSの技術監修が済んでいません。料金や仕様は必ず公式ドキュメントで確認してください。
        </StatusNotice>
      )}

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="キーワード検索" hint="サービス名、略称、説明、関連用語から探せます。">
          {(control) => (
            <Input
              {...control}
              type="search"
              placeholder="例: S3、負荷分散、暗号化"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </Field>
        <Field label="カテゴリ">
          {(control) => (
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべてのカテゴリ</SelectItem>
                {SERVICE_CATEGORIES.map((id) => (
                  <SelectItem key={id} value={id}>
                    {serviceCategoryLabel(id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="対象資格">
          {(control) => (
            <Select value={examFilter} onValueChange={setExamFilter}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXAM_FILTERS.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="tnum text-sm text-muted">
          {filtered.length} 件を表示（全 {source.length} 件）
        </p>
        {(query || category !== 'all' || examFilter !== 'all') && (
          <Button size="sm" variant="ghost" onClick={resetFilters}>
            <SlidersHorizontal aria-hidden className="size-4" />
            絞り込みを解除
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        source.length === 0 && !preview ? (
          <EmptyState
            icon={BookOpen}
            title="監修済みのサービスはまだありません"
            description="監修前の内容を確認するには、上の「技術監修前プレビューで見る」をオンにしてください。"
            action={
              <Button variant="primary" onClick={() => setPreview(true)}>
                技術監修前プレビューを見る
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="条件に合うサービスが見つかりません"
            description="キーワードやカテゴリ、対象資格の条件を変えて探してください。"
            action={<Button onClick={resetFilters}>条件をリセット</Button>}
          />
        )
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {filtered.map((service) => (
            <li key={service.id}>
              <Link
                to={`/services/${service.id}`}
                className="transition-press flex min-h-11 flex-col gap-2 p-4 hover:bg-subtle sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base">{service.shortName}</h2>
                    {service.abbreviation && (
                      <Badge tone="neutral" mono>
                        {service.abbreviation}
                      </Badge>
                    )}
                    {service.reviewStatus !== 'verified' && (
                      <Badge tone="warning">技術監修前</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted">{service.officialName}</p>
                  <p className="mt-2 max-w-[40em] text-sm">{service.oneLiner}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Badge tone="neutral">{serviceCategoryLabel(service.category)}</Badge>
                  {service.examIds.map((examId) => (
                    <Badge key={examId} tone="neutral" mono>
                      {examId === 'clf-c02' ? 'CLF-C02' : 'SAA-C03'}
                    </Badge>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Link to="/comparisons" className={buttonStyles()}>
          サービス比較を見る
        </Link>
        <Link to="/flashcards" className={buttonStyles()}>
          単語カードで覚える
        </Link>
      </div>
    </>
  );
}
