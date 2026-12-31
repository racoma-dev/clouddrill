import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  ExternalLink,
  NotebookPen,
  Play,
  Scale,
  TriangleAlert,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { comparisonMatchesService } from '@/features/comparison/list-page';
import { learningTransaction } from '@/repositories/database';
import type { ComparisonEntry, ServiceEntry } from '@/types/content';
import type { DatabaseRows } from '@/types/learning';
import {
  loadDictionaryContent,
  serviceCategoryLabel,
  type DictionaryContent,
} from './catalog';

const EXAM_LABELS: Record<string, string> = { 'clf-c02': 'CLF-C02', 'saa-c03': 'SAA-C03' };

type DetailData = { content: DictionaryContent; notes: DatabaseRows['notes'][] };

export function relatedComparisonsForService(
  comparisons: readonly ComparisonEntry[],
  service: ServiceEntry,
) {
  return comparisons.filter((item) => comparisonMatchesService(item, service));
}

function loadServiceDetail(context: Parameters<typeof loadDictionaryContent>[0]): Promise<DetailData> {
  return Promise.all([
    loadDictionaryContent(context),
    learningTransaction(context, 'r', ['notes'], (db) =>
      db.rows('notes').where('examId').equals(context.examId).toArray(),
    ),
  ]).then(([content, notes]) => ({ content, notes }));
}

export default function ServiceDetailPage() {
  const params = useParams();
  const serviceId = params.serviceId ?? '';
  const { data, error, reload } = useLearningData(loadServiceDetail, [serviceId]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, notes } = data;
  const verified = content.verified.services.find((item) => item.id === serviceId);
  const preview = content.preview.services.find((item) => item.id === serviceId);
  const service = verified ?? preview;
  const isPreview = !verified && !!preview;

  if (!service) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={BookOpen}
        title="サービスが見つかりません"
        description="指定されたサービスは現在利用できません。サービス図鑑から選び直してください。"
        action={
          <Link to="/services" className={buttonStyles({ variant: 'primary' })}>
            サービス図鑑へ戻る
          </Link>
        }
      />
    );
  }

  const set = isPreview ? content.preview : content.verified;
  const allQuestions = new Map(
    [...content.verified.questions, ...content.preview.questions].map((item) => [item.id, item]),
  );
  const serviceNames = new Map(content.allServices.map((item) => [item.id, item]));
  const comparisons = relatedComparisonsForService(set.comparisons, service);
  const lessons = set.lessons.filter((item) => item.relatedServices.includes(service.id));
  const questions = set.questions.filter((item) => item.relatedServices.includes(service.id));
  const questionIds = new Set(questions.map((item) => item.id));
  const serviceNotes = notes.filter((note) => questionIds.has(note.questionId));

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to="/services" className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          サービス図鑑
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0">
          {service.shortName}
        </span>
      </nav>

      <PageHeader
        title={service.officialName}
        description={service.oneLiner}
        meta={
          <>
            <span className="font-mono text-sm text-muted">{service.shortName}</span>
            {service.abbreviation && (
              <Badge tone="neutral" mono>
                {service.abbreviation}
              </Badge>
            )}
            <Badge tone="neutral">{serviceCategoryLabel(service.category)}</Badge>
            {service.examIds.map((examId) => (
              <Badge key={examId} tone="neutral" mono>
                {EXAM_LABELS[examId] ?? examId}
              </Badge>
            ))}
            {isPreview && <Badge tone="warning">技術監修前</Badge>}
          </>
        }
        actions={
          <>
            <Link
              to={`/practice?mode=service&serviceId=${service.id}`}
              className={buttonStyles({ variant: 'primary' })}
            >
              <Play aria-hidden className="size-4" />
              関連問題を演習
            </Link>
            <Link to="/services" className={buttonStyles()}>
              <ArrowLeft aria-hidden className="size-4" />
              一覧へ戻る
            </Link>
          </>
        }
      />

      {isPreview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない内容です。料金や仕様は必ず公式ドキュメントで確認してください。
        </StatusNotice>
      )}

      <Panel title="概要">
        <p className="max-w-[40em] text-base">{service.description}</p>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="主な特徴">
          <ul className="flex flex-col gap-2 text-sm">
            {service.keyFeatures.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" />
                <span className="min-w-0">{feature}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="利用シーン">
          <ul className="list-disc space-y-1 pl-6 text-sm">
            {service.useCases.map((useCase) => (
              <li key={useCase}>{useCase}</li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="代表構成">
          <p className="max-w-[40em] text-sm">{service.typicalArchitecture}</p>
        </Panel>
        <Panel title="課金の考え方">
          <p className="max-w-[40em] text-sm">{service.pricingModel}</p>
        </Panel>
      </div>

      <Panel title="混同しやすいポイント">
        <ul className="flex flex-col gap-3 text-sm">
          {service.confusionPoints.map((point) => (
            <li key={point} className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0 text-warning" />
              <span className="min-w-0">{point}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="試験での注目点">
        <div className="grid gap-4 sm:grid-cols-2">
          <section aria-labelledby="focus-clf" className="flex flex-col gap-2">
            <h3 id="focus-clf" className="flex items-center gap-2 text-base">
              <Badge tone="neutral" mono>
                CLF-C02
              </Badge>
              <span>基礎レベルで押さえる点</span>
            </h3>
            <p className="max-w-[40em] text-sm">{service.clfFocus}</p>
          </section>
          <section aria-labelledby="focus-saa" className="flex flex-col gap-2">
            <h3 id="focus-saa" className="flex items-center gap-2 text-base">
              <Badge tone="neutral" mono>
                SAA-C03
              </Badge>
              <span>設計判断で問われる点</span>
            </h3>
            <p className="max-w-[40em] text-sm">{service.saaFocus}</p>
          </section>
        </div>
      </Panel>

      <Panel title="関連用語">
        {service.relatedTerms.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {service.relatedTerms.map((term) => (
              <li key={term}>
                <Badge tone="neutral">{term}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">登録されている関連用語はありません。</p>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="類似サービス">
          {service.similarServices.length > 0 ? (
            <ul className="divide-y">
              {service.similarServices.map((id) => {
                const related = serviceNames.get(id);
                return (
                  <li key={id}>
                    <Link
                      to={`/services/${id}`}
                      className="transition-press flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-accent"
                    >
                      <span className="min-w-0">
                        {related ? related.shortName : id}
                        {related && related.oneLiner && (
                          <span className="block text-xs text-muted">{related.oneLiner}</span>
                        )}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">類似サービスは登録されていません。</p>
          )}
        </Panel>

        <Panel title="関連サービス比較">
          {comparisons.length > 0 ? (
            <ul className="divide-y">
              {comparisons.map((comparison) => (
                <li key={comparison.id}>
                  <Link
                    to={`/comparisons/${comparison.id}`}
                    className="transition-press flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-accent"
                  >
                    <span className="min-w-0">{comparison.title}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">このサービスを含む比較テーマはまだありません。</p>
          )}
          <Link
            to="/comparisons"
            className={buttonStyles({ className: 'mt-4' })}
          >
            <Scale aria-hidden className="size-4" />
            サービス比較一覧を見る
          </Link>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="関連する問題とレッスン">
          {questions.length > 0 ? (
            <section aria-labelledby="related-questions" className="flex flex-col gap-2">
              <h3 id="related-questions" className="text-sm font-semibold">
                関連問題（{questions.length}問）
              </h3>
              <ul className="divide-y">
                {questions.slice(0, 4).map((question) => (
                  <li key={question.id}>
                    <Link
                      to={`/questions/${question.id}`}
                      className="transition-press block min-h-11 py-2 text-sm hover:text-accent"
                    >
                      {question.question}
                    </Link>
                  </li>
                ))}
              </ul>
              {questions.length > 4 && (
                <p className="text-xs text-muted">ほか {questions.length - 4} 問があります。</p>
              )}
            </section>
          ) : (
            <p className="text-sm text-muted">このサービスに関連する問題はまだありません。</p>
          )}
          {lessons.length > 0 && (
            <section aria-labelledby="related-lessons" className="mt-4 flex flex-col gap-2">
              <h3 id="related-lessons" className="text-sm font-semibold">
                関連レッスン
              </h3>
              <ul className="divide-y">
                {lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <Link
                      to={`/lessons/${lesson.id}`}
                      className="transition-press flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-accent"
                    >
                      <span className="min-w-0">{lesson.title}</span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Link
            to={`/practice?mode=service&serviceId=${service.id}`}
            className={buttonStyles({ variant: 'primary', className: 'mt-4' })}
          >
            <Play aria-hidden className="size-4" />
            このサービスの問題を演習する
          </Link>
        </Panel>

        <Panel title="学習メモ">
          <p className="text-sm text-muted">
            このサービスに関連する問題に付けたメモが {serviceNotes.length} 件あります。
          </p>
          {serviceNotes.length > 0 ? (
            <ul className="mt-2 divide-y">
              {serviceNotes.slice(0, 4).map((note) => {
                const question = allQuestions.get(note.questionId);
                return (
                  <li key={note.id} className="py-2">
                    <Link
                      to={`/questions/${note.questionId}`}
                      className="transition-press flex min-h-11 flex-col justify-center text-sm hover:text-accent"
                    >
                      <span className="line-clamp-2 max-w-[40em]">{note.body}</span>
                      <span className="text-xs text-muted">
                        {question ? question.question : note.questionId}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm">
              問題演習でメモを付けると、関連する問題のメモがここに表示されます。
            </p>
          )}
          <Link to="/notes" className={buttonStyles({ className: 'mt-4' })}>
            <NotebookPen aria-hidden className="size-4" />
            学習ノートを開く
          </Link>
        </Panel>
      </div>

      <Panel title="公式ドキュメント">
        <ul className="flex flex-col gap-2">
          {service.references.map((reference) => (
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
        <p className="mt-2 text-xs text-muted">
          外部サイトへのリンクです。オフライン環境では開けません。料金・仕様は変更されるため、必ず公式情報を確認してください。
        </p>
        <p className="tnum mt-2 font-mono text-xs text-muted">
          更新日: {service.lastVerifiedAt ?? '技術監修前'} / バージョン {service.version}
        </p>
      </Panel>
    </>
  );
}
