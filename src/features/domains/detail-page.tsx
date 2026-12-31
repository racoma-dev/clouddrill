import { ArrowLeft, BookOpen, ChevronRight, Play, Shapes } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { formatPercent } from '@/features/quiz/format';
import { loadStudyContent, readStudyRecords } from '@/features/quiz/content';

function loadDomainData(context: Parameters<typeof readStudyRecords>[0]) {
  return Promise.all([loadStudyContent(context), readStudyRecords(context)]).then(
    ([content, records]) => ({ content, records }),
  );
}

export default function DomainDetailPage() {
  const { domainId = '' } = useParams();
  const { context, data, error, reload } = useLearningData(loadDomainData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, records } = data;
  const domain = content.exam.domains.find((item) => item.id === domainId);
  if (!domain) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={Shapes}
        title="分野が見つかりません"
        description="指定された分野は現在利用できません。分野別学習の一覧から選び直してください。"
        action={
          <Link to="/domains" className={buttonStyles({ variant: 'primary' })}>
            分野別学習へ
          </Link>
        }
      />
    );
  }
  const progress = new Map(records.progress.map((row) => [row.questionId, row]));
  const questions = content.verified.questions.filter((question) => question.domain === domain.id);
  const answered = questions.filter((question) => progress.has(question.id));
  const correct = answered.filter((question) => progress.get(question.id)?.lastCorrect).length;
  const accuracy = answered.length ? correct / answered.length : null;
  const serviceIds = [
    ...new Set(questions.flatMap((question) => question.relatedServices)),
  ];
  const services = serviceIds
    .map((id) => content.all.services.find((service) => service.id === id))
    .filter((service): service is NonNullable<typeof service> => !!service);
  const lessons = content.all.lessons.filter(
    (lesson) =>
      lesson.domain === domain.id &&
      lesson.reviewStatus !== 'archived' &&
      lesson.reviewStatus !== 'needs_revision',
  );
  const tagStats = [...new Set(questions.flatMap((question) => question.tags))]
    .map((tag) => {
      const tagged = questions.filter((question) => question.tags.includes(tag));
      const done = tagged.filter((question) => progress.has(question.id));
      const right = done.filter((question) => progress.get(question.id)?.lastCorrect).length;
      return {
        tag,
        total: tagged.length,
        answered: done.length,
        accuracy: done.length ? right / done.length : null,
      };
    })
    .sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag, 'ja'));

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to="/domains" className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          分野別学習
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0">
          {domain.name}
        </span>
      </nav>

      <PageHeader
        title={domain.name}
        description={domain.description}
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral" mono>
              {domain.code}
            </Badge>
            <Badge tone="neutral">配分 {domain.weightPercent}%</Badge>
          </>
        }
        actions={
          <>
            <Link
              to={`/practice?mode=domain&domain=${encodeURIComponent(domain.id)}`}
              className={buttonStyles({ variant: 'primary' })}
            >
              <Play aria-hidden className="size-4" />
              この分野を演習
            </Link>
            <Link to="/domains" className={buttonStyles()}>
              <ArrowLeft aria-hidden className="size-4" />
              一覧へ戻る
            </Link>
          </>
        }
      />

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock label="監修済み問題数" value={questions.length} unit="問" />
        <MetricBlock label="学習済み" value={answered.length} unit="問" note={`未着手 ${questions.length - answered.length}問`} />
        <MetricBlock
          label="直近の正答率"
          value={formatPercent(accuracy)}
          note={answered.length > 0 && answered.length < 5 ? '参考値（回答数が少ない）' : 'CloudDrill 独自の参考値'}
        />
        <MetricBlock label="配分" value={domain.weightPercent} unit="%" note={`${domain.code} / ${content.exam.code}`} />
      </MetricList>

      <Panel title="学習の進捗">
        <p className="text-sm">
          {answered.length === 0
            ? 'まだ演習していません。この分野の問題を解くと、正答率と学習済み数が更新されます。'
            : `監修済み${questions.length}問のうち${answered.length}問を学習しました。`}
        </p>
        <Progress
          className="mt-2"
          value={answered.length}
          max={Math.max(questions.length, 1)}
          label={`${domain.name}の学習済み問題数`}
          showValue={questions.length > 0}
        />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="下位トピック（タグ）">
          {tagStats.length === 0 ? (
            <p className="text-sm text-muted">この分野にタグ付きの監修済み問題はまだありません。</p>
          ) : (
            <ul className="divide-y">
              {tagStats.map((item) => (
                <li key={item.tag} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
                  <span className="font-semibold">{item.tag}</span>
                  <span className="tnum font-mono text-xs text-muted">
                    {item.answered} / {item.total}問・正答率 {formatPercent(item.accuracy)}
                    {item.answered > 0 && item.answered < 5 && '（参考値）'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="関連するレッスンとサービス">
          <div className="flex flex-col gap-4">
            <section aria-labelledby="domain-lessons">
              <h3 id="domain-lessons" className="text-sm font-semibold">
                関連レッスン
              </h3>
              {lessons.length === 0 ? (
                <p className="mt-1 text-sm text-muted">この分野のレッスンはまだありません。</p>
              ) : (
                <ul className="mt-1 divide-y">
                  {lessons.map((lesson) => (
                    <li key={lesson.id}>
                      <Link
                        to={`/lessons/${lesson.id}`}
                        className="transition-press flex min-h-11 items-center justify-between gap-2 py-1 text-sm hover:text-accent"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <BookOpen aria-hidden className="size-4 shrink-0 text-muted" />
                          <span className="min-w-0">{lesson.title}</span>
                        </span>
                        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="domain-services">
              <h3 id="domain-services" className="text-sm font-semibold">
                関連サービス
              </h3>
              {services.length === 0 ? (
                <p className="mt-1 text-sm text-muted">関連するサービスはまだ登録されていません。</p>
              ) : (
                <ul className="mt-1 flex flex-wrap gap-2">
                  {services.map((service) => (
                    <li key={service.id}>
                      <Link
                        to={`/services/${service.id}`}
                        className={buttonStyles({ size: 'sm' })}
                      >
                        {service.shortName}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </Panel>
      </div>

      <Panel title="この分野の問題" bodyClassName="p-0 sm:p-0">
        {questions.length === 0 ? (
          <p className="p-4 text-sm text-muted sm:p-6">
            監修済みの問題はまだありません。
            <Link to="/questions" className="ml-2 inline-flex min-h-11 items-center text-accent underline">
              問題一覧を見る
            </Link>
          </p>
        ) : (
          <ul className="divide-y">
            {questions.map((question) => (
              <li key={question.id} className="flex flex-col gap-1 px-4 py-3 sm:px-6">
                <Link
                  to={`/questions/${question.id}`}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-2 hover:underline"
                >
                  {question.question}
                </Link>
                <span className="text-xs text-muted">
                  {progress.has(question.id)
                    ? `回答済み・直近${progress.get(question.id)?.lastCorrect ? '正解' : '不正解'}`
                    : '未回答'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Link to={`/questions?domain=${encodeURIComponent(domain.id)}`} className={buttonStyles()}>
          この分野の問題を検索
        </Link>
        <Link to="/analytics" className={buttonStyles()}>
          弱点分析を見る
        </Link>
        <Link to="/plan" className={buttonStyles()}>
          学習計画を見る
        </Link>
      </div>
    </>
  );
}
