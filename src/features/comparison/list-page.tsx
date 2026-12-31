import { Scale, Search } from 'lucide-react';
import { useState } from 'react';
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
import type { ComparisonEntry, ServiceEntry } from '@/types/content';
import {
  comparisonCategoryLabel,
  loadComparisonContent,
  COMPARISON_CATEGORY_LABELS,
} from './catalog';

const COMPARISON_SUBTYPE_LABELS: Record<string, string> = {
  'rds-multi-az': 'RDS Multi-AZ',
  'rds-read-replica': 'RDS リードレプリカ',
  alb: 'ALB（Application Load Balancer）',
  nlb: 'NLB（Network Load Balancer）',
  gwlb: 'GWLB（Gateway Load Balancer）',
  'iam-user': 'IAM ユーザー',
  'iam-role': 'IAM ロール',
  'security-group': 'セキュリティグループ',
  'network-acl': 'ネットワーク ACL',
  'nat-gateway': 'NAT ゲートウェイ',
  'internet-gateway': 'インターネットゲートウェイ',
  'ssm-parameter-store': 'Systems Manager Parameter Store',
  's3-standard': 'S3 Standard',
  's3-intelligent-tiering': 'S3 Intelligent-Tiering',
  's3-standard-ia': 'S3 Standard-IA',
  's3-glacier-classes': 'S3 Glacier 系クラス',
  'savings-plans': 'Savings Plans',
  'reserved-instances': 'Reserved Instances',
  'spot-instances': 'Spot Instances',
  'ebs-rds-snapshots': 'EBS・RDS スナップショット',
  'simple-routing': 'シンプルルーティング',
  'weighted-routing': '加重ルーティング',
  'latency-routing': 'レイテンシルーティング',
  'failover-routing': 'フェイルオーバールーティング',
  'geolocation-routing': '位置情報ルーティング',
  'multivalue-answer-routing': '複数値回答ルーティング',
  'gateway-vpc-endpoint': 'ゲートウェイ VPC エンドポイント',
  'interface-vpc-endpoint': 'インターフェイス VPC エンドポイント',
};

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

function normalizeToken(value: string) {
  return normalize(value).replace(/[^a-z0-9]+/g, '');
}

function slugToken(value: string) {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function comparisonServiceLabel(
  id: string,
  serviceMap: ReadonlyMap<string, Pick<ServiceEntry, 'shortName'>>,
) {
  return serviceMap.get(id)?.shortName ?? COMPARISON_SUBTYPE_LABELS[id] ?? id;
}

export function comparisonRelatedServiceIds(comparison: ComparisonEntry): readonly string[] {
  const value = (comparison as ComparisonEntry & { relatedServiceIds?: readonly string[] })
    .relatedServiceIds;
  return Array.isArray(value) ? value : [];
}

function serviceTokens(service: Pick<ServiceEntry, 'id' | 'shortName' | 'abbreviation'>) {
  const tokens = new Set<string>();
  for (const raw of [service.id, service.shortName, service.abbreviation ?? '']) {
    const value = normalize(raw).trim();
    if (!value) continue;
    const withoutVendor = value.replace(/^(?:amazon|aws)[\s-]+/, '');
    for (const candidate of [value, withoutVendor]) {
      const compact = normalizeToken(candidate);
      if (compact.length >= 2) tokens.add(compact);
      const slug = slugToken(candidate);
      if (slug.length >= 2) tokens.add(slug);
    }
  }
  return tokens;
}

function textContainsToken(text: string, token: string) {
  if (!/^[a-z0-9]+$/.test(token)) return false;
  return new RegExp(`(^|[^a-z0-9])${token}($|[^a-z0-9])`).test(text);
}

export function comparisonMatchesService(
  comparison: ComparisonEntry,
  service: Pick<ServiceEntry, 'id' | 'shortName' | 'abbreviation'>,
) {
  if (comparison.serviceIds.includes(service.id)) return true;
  if (comparisonRelatedServiceIds(comparison).includes(service.id)) return true;
  const tokens = serviceTokens(service);
  const tags = new Set(comparison.relatedTags.map(normalizeToken));
  if ([...tokens].some((token) => tags.has(token))) return true;
  const text = normalize(`${comparison.title} ${comparison.summary}`);
  return [...tokens].some((token) => textContainsToken(text, token));
}

export default function ComparisonPage() {
  const { context, data, error, reload } = useLearningData(loadComparisonContent);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [preview, setPreview] = useState(false);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const source = preview ? data.preview : data.verified;
  const serviceMap = new Map(data.services.map((service) => [service.id, service]));
  const categoryIds = [...new Set(source.map((item) => item.category))];
  const currentCategory = category === 'all' || categoryIds.includes(category) ? category : 'all';

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const filtered = source.filter((item) => {
    if (currentCategory !== 'all' && item.category !== currentCategory) return false;
    if (words.length === 0) return true;
    const serviceText = item.serviceIds
      .map((id) => {
        const service = serviceMap.get(id);
        return service
          ? `${service.shortName} ${service.officialName} ${service.abbreviation ?? ''}`
          : comparisonServiceLabel(id, serviceMap);
      })
      .join(' ');
    const haystack = normalize(
      `${item.title} ${item.summary} ${item.relatedTags.join(' ')} ${serviceText} ${comparisonCategoryLabel(item.category)}`,
    );
    return words.every((word) => haystack.includes(word));
  });

  return (
    <>
      <PageHeader
        title="サービス比較"
        description="似た役割のAWSサービスを観点別に比べ、要件に応じた選び分けを確認します。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">比較テーマ {data.verified.length + data.preview.length} 組</Badge>
          </>
        }
      />

      {data.verified.length === 0 && !preview && (
        <StatusNotice tone="info" title="監修済みの比較テーマはまだありません">
          技術監修が済んだ比較は、この画面の通常表示に自動で追加されます。監修前の内容は「技術監修前プレビュー」で確認できます。
        </StatusNotice>
      )}

      <Switch
        label="技術監修前プレビューで見る"
        description={`監修前の${data.preview.length}組を表示します。内容に誤りが含まれる可能性があります。`}
        checked={preview}
        onCheckedChange={setPreview}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          料金モデルや仕様は変更される可能性があります。必ず公式ドキュメントで確認してください。
        </StatusNotice>
      )}

      <section aria-label="絞り込み" className="grid gap-4 sm:grid-cols-2">
        <Field label="キーワード検索" hint="テーマ、サービス名、タグから探せます。">
          {(control) => (
            <Input
              {...control}
              type="search"
              placeholder="例: S3、キューの違い"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </Field>
        <Field label="カテゴリ">
          {(control) => (
            <Select value={currentCategory} onValueChange={setCategory}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべてのカテゴリ</SelectItem>
                {(Object.keys(COMPARISON_CATEGORY_LABELS) as string[])
                  .filter((id) => categoryIds.includes(id))
                  .map((id) => (
                    <SelectItem key={id} value={id}>
                      {comparisonCategoryLabel(id)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </section>

      <p role="status" className="tnum text-sm text-muted">
        {filtered.length} 組を表示（全 {source.length} 組）
      </p>

      {filtered.length === 0 ? (
        source.length === 0 && !preview ? (
          <EmptyState
            icon={Scale}
            title="監修済みの比較テーマはまだありません"
            description="監修前の比較テーマは、上のプレビュー切替から確認できます。"
            action={
              <Button variant="primary" onClick={() => setPreview(true)}>
                技術監修前プレビューを見る
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title="条件に合う比較テーマが見つかりません"
            description="キーワードやカテゴリを変えて確認してください。"
            action={
              <Button
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                条件をリセット
              </Button>
            }
          />
        )
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {filtered.map((item) => (
            <li key={item.id}>
              <Link
                to={`/comparisons/${item.id}`}
                className="transition-press flex min-h-11 flex-col gap-2 p-4 hover:bg-subtle"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base">{item.title}</h2>
                  {item.reviewStatus !== 'verified' && (
                    <Badge tone="warning">技術監修前</Badge>
                  )}
                </div>
                <p className="max-w-[40em] text-sm text-muted">{item.summary}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{comparisonCategoryLabel(item.category)}</Badge>
                  {item.serviceIds.map((id) => (
                    <Badge key={id} tone="neutral">
                      {comparisonServiceLabel(id, serviceMap)}
                    </Badge>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
