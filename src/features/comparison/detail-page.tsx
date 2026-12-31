import {
  ArrowLeft,
  Check,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  Play,
  RotateCcw,
  Scale,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { RadioGroup, RadioItem } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import type { ComparisonEntry } from '@/types/content';
import {
  comparisonCategoryLabel,
  loadComparisonContent,
  type ComparisonContent,
} from './catalog';
import { comparisonMatchesService, comparisonServiceLabel } from './list-page';

function matrixCell(entry: ComparisonEntry, axisId: string, serviceId: string) {
  return entry.matrix[axisId]?.[serviceId] ?? entry.matrix[serviceId]?.[axisId] ?? '';
}

export default function ComparisonDetailPage() {
  const params = useParams();
  const comparisonId = params.comparisonId ?? '';
  const { data, error, reload } = useLearningData(loadComparisonContent, [comparisonId]);

  if (!data) return <LoadState error={error} onRetry={reload} />;

  const verified = data.verified.find((item) => item.id === comparisonId);
  const preview = data.preview.find((item) => item.id === comparisonId);
  const entry = verified ?? preview;
  const isPreview = !verified && !!preview;

  if (!entry) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={Scale}
        title="比較テーマが見つかりません"
        description="指定された比較は現在利用できません。比較一覧から選び直してください。"
        action={
          <Link to="/comparisons" className={buttonStyles({ variant: 'primary' })}>
            サービス比較一覧へ戻る
          </Link>
        }
      />
    );
  }

  return (
    <ComparisonDetail
      key={entry.id}
      entry={entry}
      content={data}
      isPreview={isPreview}
    />
  );
}

function ComparisonDetail({
  entry,
  content,
  isPreview,
}: {
  entry: ComparisonEntry;
  content: ComparisonContent;
  isPreview: boolean;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const serviceMap = new Map(content.services.map((service) => [service.id, service]));
  const serviceName = (id: string) => comparisonServiceLabel(id, serviceMap);
  const parentServices = entry.serviceIds.some((id) => !serviceMap.has(id))
    ? content.services.filter(
        (service) =>
          !entry.serviceIds.includes(service.id) && comparisonMatchesService(entry, service),
      )
    : [];
  const answeredCount = Object.keys(answers).length;

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link
          to="/comparisons"
          className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
        >
          サービス比較
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0">
          {entry.title}
        </span>
      </nav>

      <PageHeader
        title={entry.title}
        description={entry.summary}
        meta={
          <>
            <Badge tone="neutral">{comparisonCategoryLabel(entry.category)}</Badge>
            {entry.examIds.map((examId) => (
              <Badge key={examId} tone="neutral" mono>
                {examId === 'clf-c02' ? 'CLF-C02' : 'SAA-C03'}
              </Badge>
            ))}
            {isPreview && <Badge tone="warning">技術監修前</Badge>}
          </>
        }
        actions={
          <>
            <Link
              to="/practice?mode=confusable-services"
              className={buttonStyles({ variant: 'primary' })}
            >
              <Play aria-hidden className="size-4" />
              関連問題を演習
            </Link>
            <Link to="/comparisons" className={buttonStyles()}>
              <ArrowLeft aria-hidden className="size-4" />
              一覧へ戻る
            </Link>
          </>
        }
      />

      {isPreview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない内容です。料金モデルと仕様は公式ドキュメントで確認してください。
        </StatusNotice>
      )}

      <Panel title="比較するサービス">
        <ul className="flex flex-col gap-2">
          {entry.serviceIds.map((id) => {
            const service = serviceMap.get(id);
            if (!service) {
              return (
                <li
                  key={id}
                  className="flex min-h-11 items-center gap-2 rounded-sm border border-dashed px-3 py-2 text-sm"
                >
                  <Badge tone="neutral">{serviceName(id)}</Badge>
                </li>
              );
            }
            return (
              <li key={id}>
                <Link
                  to={`/services/${id}`}
                  className="transition-press flex min-h-11 items-center justify-between gap-2 rounded-sm border px-3 py-2 text-sm hover:bg-subtle"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{service.shortName}</span>
                    <span className="block text-xs text-muted">{service.oneLiner}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
        {parentServices.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            <p className="text-xs font-semibold text-muted">関連するサービス図鑑</p>
            <ul className="flex flex-wrap gap-2">
              {parentServices.map((service) => (
                <li key={service.id}>
                  <Link
                    to={`/services/${service.id}`}
                    className="transition-press inline-flex min-h-11 items-center rounded-sm border px-3 text-sm hover:bg-subtle hover:text-accent"
                  >
                    {service.shortName}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      <Panel title="観点別の比較表" bodyClassName="p-0 sm:p-0">
        <p className="border-b px-4 py-2 text-xs text-muted md:hidden">
          比較表は横にスクロールできます。
        </p>
        <div
          role="region"
          aria-label="観点別の比較表（横にスクロールできます）"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">{entry.title}の観点別比較表</caption>
            <thead>
              <tr className="border-b bg-subtle">
                <th
                  scope="col"
                  className="min-w-36 border-r p-3 text-left align-top font-semibold"
                >
                  観点
                </th>
                {entry.serviceIds.map((id) => (
                  <th key={id} scope="col" className="min-w-48 p-3 text-left align-top font-semibold">
                    {serviceMap.has(id) ? (
                      <Link
                        to={`/services/${id}`}
                        className="underline-offset-2 hover:text-accent hover:underline"
                      >
                        {serviceName(id)}
                      </Link>
                    ) : (
                      <span>{serviceName(id)}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entry.axes.map((axis) => (
                <tr key={axis.id} className="border-b last:border-b-0">
                  <th
                    scope="row"
                    className="border-r bg-surface p-3 text-left align-top font-semibold"
                  >
                    {axis.label}
                  </th>
                  {entry.serviceIds.map((id) => (
                    <td key={id} className="p-3 align-top">
                      {matrixCell(entry, axis.id, id)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="向くケースと向かないケース">
        <div className="flex flex-col gap-6">
          {entry.serviceIds.map((id) => (
            <section key={id} aria-labelledby={`fit-${id}`} className="flex flex-col gap-2">
              <h3 id={`fit-${id}`} className="text-base">
                {serviceMap.has(id) ? (
                  <Link
                    to={`/services/${id}`}
                    className="underline-offset-2 hover:text-accent hover:underline"
                  >
                    {serviceName(id)}
                  </Link>
                ) : (
                  <span>{serviceName(id)}</span>
                )}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold">
                    <Check aria-hidden className="size-4 shrink-0 text-success" />
                    向くケース
                  </h4>
                  <ul className="mt-1 list-disc space-y-1 pl-6 text-sm">
                    {(entry.bestFor[id] ?? []).map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-semibold">
                    <XCircle aria-hidden className="size-4 shrink-0 text-error" />
                    向かないケース
                  </h4>
                  <ul className="mt-1 list-disc space-y-1 pl-6 text-sm">
                    {(entry.notIdealFor[id] ?? []).map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ))}
        </div>
      </Panel>

      <Panel title="試験対策のポイント">
        <ul className="list-disc space-y-2 pl-6 text-sm">
          {entry.examTips.map((tip) => (
            <li key={tip} className="max-w-[40em]">
              {tip}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="シナリオで選び分けを確認"
        actions={
          answeredCount > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setAnswers({})}>
              <RotateCcw aria-hidden className="size-4" />
              やり直す
            </Button>
          ) : undefined
        }
      >
        <p className="text-sm text-muted">
          要件を読んで、最も適したサービスを1つ選んでください。選択すると理由が表示されます。
        </p>
        <ol className="mt-4 flex flex-col gap-6">
          {entry.scenarios.map((scenario, index) => {
            const selected = answers[index];
            const correct = selected === scenario.recommendedServiceId;
            return (
              <li key={`${index}-${scenario.requirement}`} className="flex flex-col gap-3">
                <p className="max-w-[40em] text-sm font-semibold">
                  <span className="tnum mr-2 font-mono text-muted">Q{index + 1}.</span>
                  {scenario.requirement}
                </p>
                <RadioGroup
                  aria-label={`Q${index + 1}の推奨サービス`}
                  value={selected ?? ''}
                  onValueChange={(value) =>
                    setAnswers((current) => ({ ...current, [index]: value }))
                  }
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {entry.serviceIds.map((id) => (
                    <RadioItem key={id} value={id} label={serviceName(id)} />
                  ))}
                </RadioGroup>
                {selected && (
                  <div role="status">
                    <StatusNotice
                      tone={correct ? 'success' : 'error'}
                      title={correct ? '正解です' : '別のサービスが適しています'}
                    >
                      <p>
                        推奨: <strong>{serviceName(scenario.recommendedServiceId)}</strong>
                      </p>
                      <p>{scenario.reason}</p>
                    </StatusNotice>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Panel>

      <Panel title="関連サービス図鑑と問題演習">
        <div className="flex flex-wrap gap-2">
          <Link to="/services" className={buttonStyles()}>
            <Scale aria-hidden className="size-4" />
            サービス図鑑を見る
          </Link>
          <Link
            to="/practice?mode=confusable-services"
            className={buttonStyles({ variant: 'primary' })}
          >
            <Play aria-hidden className="size-4" />
            混同サービス特訓を始める
          </Link>
        </div>
        {entry.relatedTags.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {entry.relatedTags.map((tag) => (
              <li key={tag}>
                <Badge tone="neutral">{tag}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="出典と注意事項">
        <ul className="flex flex-col gap-2">
          {entry.references.map((reference) => (
            <li key={reference.url}>
              <a
                href={reference.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 text-sm text-accent underline-offset-2 hover:text-accent-hover hover:underline"
              >
                <ExternalLink aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0">{reference.title}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex items-start gap-2 text-xs text-muted">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            外部サイトへのリンクです。オフライン環境では開けません。料金は具体的な金額を断定せず、公式の料金ページで確認してください。
          </span>
        </p>
        <p className="tnum mt-2 font-mono text-xs text-muted">
          更新日: {entry.lastVerifiedAt ?? '技術監修前'} / バージョン {entry.version}
        </p>
      </Panel>
    </>
  );
}
