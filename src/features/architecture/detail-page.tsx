import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Network,
  Play,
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
import type { DiagramProblem } from '@/types/content';
import {
  DIFFICULTY_LABELS,
  examCodeFor,
  goalLabel,
  loadDiagramContent,
  PATTERN_LABELS,
  type DiagramContent,
} from './catalog';
import {
  DataFlowPattern,
  FillBlankPattern,
  ImprovementPattern,
  ServiceSelectionPattern,
} from './patterns';

export default function DiagramSessionPage() {
  const params = useParams();
  const diagramId = params.diagramId ?? '';
  const { data, error, reload } = useLearningData(loadDiagramContent, [diagramId]);

  if (!data) return <LoadState error={error} onRetry={reload} />;

  const verified = data.verified.find((item) => item.id === diagramId);
  const preview = data.preview.find((item) => item.id === diagramId);
  const problem = verified ?? preview;
  const isPreview = !verified && !!preview;

  if (!problem) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={Network}
        title="構成図問題が見つかりません"
        description="指定された構成図問題は現在利用できません。一覧から選び直してください。"
        action={
          <Link to="/diagrams" className={buttonStyles({ variant: 'primary' })}>
            構成図学習へ戻る
          </Link>
        }
      />
    );
  }

  return (
    <DiagramSession
      key={`${problem.id}:${problem.version}`}
      problem={problem}
      content={data}
      isPreview={isPreview}
    />
  );
}

function DiagramSession({
  problem,
  content,
  isPreview,
}: {
  problem: DiagramProblem;
  content: DiagramContent;
  isPreview: boolean;
}) {
  const serviceMap = new Map(content.services.map((service) => [service.id, service]));
  const relatedServices = problem.relatedServices.map((id) => ({
    id,
    service: serviceMap.get(id),
  }));
  const relatedLessons = content.lessons
    .filter((lesson) =>
      lesson.relatedServices.some((id) => problem.relatedServices.includes(id)),
    )
    .slice(0, 3);

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link
          to="/diagrams"
          className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
        >
          構成図学習
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0">
          {problem.title}
        </span>
      </nav>

      <PageHeader
        title={problem.title}
        description="図と要件を読み、解答を確認すると解説が表示されます。"
        meta={
          <>
            <Badge tone="neutral">{PATTERN_LABELS[problem.pattern] ?? problem.pattern}</Badge>
            <Badge tone="neutral">{DIFFICULTY_LABELS[problem.difficulty] ?? problem.difficulty}</Badge>
            <Badge tone="neutral">{content.domainNames[problem.domain] ?? problem.domain}</Badge>
            {examCodeFor(problem, content.examCodes).map((code) => (
              <Badge key={code} tone="neutral" mono>
                {code}
              </Badge>
            ))}
            {isPreview && <Badge tone="warning">技術監修前</Badge>}
          </>
        }
        actions={
          <Link to="/diagrams" className={buttonStyles()}>
            <ArrowLeft aria-hidden className="size-4" />
            一覧へ戻る
          </Link>
        }
      />

      {isPreview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない問題です。内容に誤りが含まれる可能性があります。
        </StatusNotice>
      )}

      <Panel title="シナリオと要件">
        <div className="flex flex-col gap-3">
          <p className="max-w-[40em] whitespace-pre-line text-base">{problem.scenario}</p>
          <p className="max-w-[40em] rounded-sm border bg-subtle p-3 text-sm">{problem.prompt}</p>
          {problem.pattern === 'architecture-improvement' && (
            <p className="text-sm">
              <Badge tone="neutral">改善の目標: {goalLabel(problem.goal)}</Badge>
            </p>
          )}
        </div>
      </Panel>

      <section aria-label="演習" className="flex flex-col gap-4">
        <PatternRunner problem={problem} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="関連するサービス">
          {relatedServices.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {relatedServices.map(({ id, service }) => (
                <li key={id}>
                  <Link
                    to={`/services/${id}`}
                    className="transition-press flex min-h-11 items-center justify-between gap-2 text-sm hover:text-accent"
                  >
                    <span className="min-w-0">{service ? service.shortName : id}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">関連するサービスは登録されていません。</p>
          )}
        </Panel>
        <Panel title="関連するレッスン">
          {relatedLessons.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {relatedLessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    to={`/lessons/${lesson.id}`}
                    className="transition-press flex min-h-11 items-center justify-between gap-2 text-sm hover:text-accent"
                  >
                    <span className="min-w-0">{lesson.title}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">関連するレッスンはまだありません。</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <Link to="/lessons" className={buttonStyles()}>
              ミニレッスン一覧
            </Link>
            <Link to="/flashcards" className={buttonStyles()}>
              <Play aria-hidden className="size-4" />
              単語カードで確認
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title="出典と注意事項">
        <ul className="flex flex-col gap-2">
          {problem.references.map((reference) => (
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
          外部サイトへのリンクです。オフライン環境では開けません。本問題はCloudDrillの独自問題であり、AWS公式問題ではありません。
        </p>
        <p className="tnum mt-2 font-mono text-xs text-muted">
          更新日: {problem.lastVerifiedAt ?? '技術監修前'} / バージョン {problem.version}
        </p>
      </Panel>
    </>
  );
}

function PatternRunner({ problem }: { problem: DiagramProblem }) {
  switch (problem.pattern) {
    case 'fill-in-blank':
      return <FillBlankPattern problem={problem} />;
    case 'service-selection':
      return <ServiceSelectionPattern problem={problem} />;
    case 'data-flow':
      return <DataFlowPattern problem={problem} />;
    case 'architecture-improvement':
      return <ImprovementPattern problem={problem} />;
  }
}
