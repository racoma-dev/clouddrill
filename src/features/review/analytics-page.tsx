import {
  ArrowRight,
  BookOpen,
  ChartColumn,
  ExternalLink,
  GraduationCap,
  ListChecks,
  Play,
  RotateCcw,
  Scale,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, timeZone } from '@/app/learning';
import { CERTIFICATIONS } from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { calculateStreak, getDateKey } from '@/domain/scheduling';
import { formatPercent } from '@/features/quiz/format';
import { loadReviewData } from './data';
import {
  analyzePerformance,
  formatAnswerTime,
  type PerformanceRow,
  type WeakTopic,
  type WeakTopicKind,
} from './performance';

const kindLabels: Record<WeakTopicKind, string> = {
  domain: '分野',
  service: 'サービス',
  tag: 'タグ',
};

function breakdownStatus(row: PerformanceRow) {
  if (row.weak) return { label: '苦手', tone: 'error' as const };
  if (!row.enoughSamples) return { label: '参考値（十分な回答数がまだありません）', tone: 'warning' as const };
  return null;
}

function BreakdownTable({
  title,
  rows,
  nameFor,
}: {
  title: string;
  rows: readonly PerformanceRow[];
  nameFor: (id: string) => string;
}) {
  if (rows.length === 0) {
    return (
      <Panel title={title}>
        <p className="text-sm text-muted">この項目の回答記録はまだありません。</p>
      </Panel>
    );
  }
  const ordered = [...rows].sort(
    (a, b) =>
      b.answers - a.answers ||
      (a.latestAccuracy ?? 1) - (b.latestAccuracy ?? 1) ||
      (a.id < b.id ? -1 : Number(a.id !== b.id)),
  );
  return (
    <Panel title={title} bodyClassName="p-0 sm:p-0">
      <p className="border-b px-4 py-2 text-xs text-muted sm:px-6">
        回答数が少ない項目は「参考値」とし、得意・苦手の判定には使いません。5問以上の異なる問題に回答すると判定の対象になります。
      </p>
      <div role="region" aria-label={`${title}の表（横にスクロールできます）`} tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b bg-subtle text-left">
              <th scope="col" className="p-3 font-semibold">項目</th>
              <th scope="col" className="p-3 font-semibold">延べ回答</th>
              <th scope="col" className="p-3 font-semibold">問題数</th>
              <th scope="col" className="p-3 font-semibold">正答率</th>
              <th scope="col" className="p-3 font-semibold">初回</th>
              <th scope="col" className="p-3 font-semibold">直近</th>
              <th scope="col" className="p-3 font-semibold">平均回答時間</th>
              <th scope="col" className="p-3 font-semibold">連続不正解</th>
              <th scope="col" className="p-3 font-semibold">復習後改善率</th>
              <th scope="col" className="p-3 font-semibold">判定</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((row) => {
              const status = breakdownStatus(row);
              return (
                <tr key={row.id} className="border-b last:border-b-0">
                  <th scope="row" className="p-3 text-left align-top font-semibold">
                    {nameFor(row.id)}
                  </th>
                  <td className="tnum p-3 align-top font-mono">{row.answers}</td>
                  <td className="tnum p-3 align-top font-mono">{row.distinctQuestions}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.accuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.firstAccuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatPercent(row.latestAccuracy)}</td>
                  <td className="tnum p-3 align-top font-mono">{formatAnswerTime(row.averageDurationMs)}</td>
                  <td className="tnum p-3 align-top font-mono">{row.maxIncorrectStreak}回</td>
                  <td className="tnum p-3 align-top font-mono">
                    {row.reviewImprovementRate === null
                      ? 'データなし'
                      : `${formatPercent(row.reviewImprovementRate)}（${row.reviewImprovementSamples}問）`}
                  </td>
                  <td className="p-3 align-top">
                    {status ? (
                      <Badge tone={status.tone}>{status.label}</Badge>
                    ) : (
                      <span className="text-xs text-muted">十分な回答数</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export default function AnalyticsPage() {
  const { context, data, error, reload } = useLearningData(loadReviewData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, rows } = data;
  const { exam } = content;
  const activeIds = new Set(content.verified.questions.map((question) => question.id));
  const observations = rows.answers
    .filter((row) => activeIds.has(row.questionId))
    .map((row) => ({
      id: row.id,
      answeredAt: row.answeredAt,
      durationMs: row.durationMs,
      snapshot: row.snapshot,
    }));
  const analysis = analyzePerformance(observations, { activeQuestionIds: activeIds });
  const overall = analysis.overall;
  const activeDays = rows.daily
    .filter(
      (row) =>
        row.durationMs > 0 ||
        row.answeredCount > 0 ||
        row.reviewCount > 0 ||
        row.flashcardCount > 0 ||
        row.lessonCount > 0 ||
        row.mockCount > 0,
    )
    .map((row) => row.dateKey);
  const streak = calculateStreak(activeDays, getDateKey(data.now, timeZone));
  const currentWrong = rows.progress.filter((row) => activeIds.has(row.questionId) && !row.lastCorrect).length;

  const examIds = Array.from(new Set([context.examId, ...rows.allAnswers.map((row) => row.examId)]));
  const examSummaries = examIds.map((examId) => {
    const list = rows.allAnswers.filter((row) => row.examId === examId);
    const correct = list.filter((row) => row.snapshot.correct).length;
    const distinct = new Set(list.map((row) => row.questionId)).size;
    return {
      examId,
      code: CERTIFICATIONS.find((item) => item.examId === examId)?.code ?? examId,
      answers: list.length,
      distinct,
      accuracy: list.length ? correct / list.length : null,
    };
  });

  const serviceName = (id: string) =>
    content.all.services.find((service) => service.id === id)?.shortName ?? id;
  const domainName = (id: string) => exam.domains.find((domain) => domain.id === id)?.name ?? id;

  const lessonFor = (topic: WeakTopic) => {
    const lessons = content.all.lessons.filter(
      (lesson) => lesson.reviewStatus !== 'archived' && lesson.reviewStatus !== 'needs_revision',
    );
    if (topic.kind === 'domain') return lessons.find((lesson) => lesson.domain === topic.id);
    if (topic.kind === 'service')
      return lessons.find((lesson) => lesson.relatedServices.includes(topic.id));
    const word = topic.id.toLowerCase();
    return lessons.find(
      (lesson) =>
        lesson.title.toLowerCase().includes(word) ||
        lesson.id.toLowerCase().includes(word) ||
        lesson.objectives.some((item) => item.toLowerCase().includes(word)),
    );
  };
  const comparisonFor = (topic: WeakTopic) => {
    const comparisons = content.all.comparisons.filter(
      (item) => item.reviewStatus !== 'archived' && item.reviewStatus !== 'needs_revision',
    );
    if (topic.kind === 'service')
      return comparisons.find((item) => item.serviceIds.includes(topic.id));
    if (topic.kind === 'tag')
      return comparisons.find((item) => item.relatedTags.includes(topic.id));
    return undefined;
  };
  const docsFor = (topic: WeakTopic) => {
    if (topic.kind === 'service') {
      const service = content.all.services.find((item) => item.id === topic.id);
      const reference = service?.references[0];
      if (reference) return { url: reference.url, label: reference.title };
    }
    return { url: exam.examGuideUrl, label: `${exam.code} 公式試験ガイド` };
  };
  const weakPracticeFor = (topic: WeakTopic) => {
    if (topic.kind === 'domain')
      return `/practice?mode=domain&domain=${encodeURIComponent(topic.id)}&count=5`;
    if (topic.kind === 'service')
      return `/practice?mode=service&serviceId=${encodeURIComponent(topic.id)}&count=5`;
    return '/practice?mode=weak&count=5';
  };
  const wrongReviewFor = (topic: WeakTopic) => {
    if (topic.kind === 'domain')
      return `/review/wrong?domain=${encodeURIComponent(topic.id)}`;
    if (topic.kind === 'service')
      return `/review/wrong?service=${encodeURIComponent(topic.id)}`;
    return `/review/wrong?tag=${encodeURIComponent(topic.id)}`;
  };

  return (
    <>
      <PageHeader
        title="弱点分析"
        description="CloudDrill 独自評価の参考値です。公式試験の換算スコアや合否とは関係ありません。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">対象: {exam.code}</Badge>
          </>
        }
        actions={
          <>
            <Link to="/stats" className={buttonStyles()}>
              <TrendingUp aria-hidden className="size-4" />
              学習統計
            </Link>
            <Link to="/review" className={buttonStyles()}>
              <RotateCcw aria-hidden className="size-4" />
              復習キュー
            </Link>
          </>
        }
      />

      {!overall.enoughSamples && (
        <StatusNotice tone="warning" title="参考値（十分な回答数がまだありません）">
          {overall.distinctQuestions > 0
            ? `${overall.distinctQuestions}問に回答しています。異なる問題に5問以上回答すると、分野ごとの苦手判定を表示します。`
            : '監修済みの問題に回答すると、ここに分野・サービス別の傾向が表示されます。'}
        </StatusNotice>
      )}

      {content.verified.questions.length === 0 && (
        <EmptyState
          icon={ChartColumn}
          title="分析できる問題がまだありません"
          description="監修済みの問題が追加されると、演習結果から分野やサービスの傾向を表示できます。演習の設定から技術監修前プレビューも試せます。"
          action={
            <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
              <Play aria-hidden className="size-4" />
              問題演習へ
            </Link>
          }
        />
      )}

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock
          label="累計解答数"
          value={overall.answers}
          unit="問"
          note={`異なる問題 ${overall.distinctQuestions}問`}
        />
        <MetricBlock label="全体の正答率" value={formatPercent(overall.accuracy)} note="延べ回答ベース" />
        <MetricBlock
          label="初回の正答率"
          value={formatPercent(overall.firstAccuracy)}
          note="各問題の最初の回答"
        />
        <MetricBlock
          label="直近の正答率"
          value={formatPercent(overall.latestAccuracy)}
          note="各問題の最新の回答"
        />
        <MetricBlock label="平均回答時間" value={formatAnswerTime(overall.averageDurationMs)} />
        <MetricBlock
          label="連続不正解（最大）"
          value={overall.maxIncorrectStreak}
          unit="回"
          note={`直近が不正解のまま ${currentWrong}問`}
        />
        <MetricBlock
          label="復習後の改善率"
          value={
            overall.reviewImprovementRate === null
              ? 'データなし'
              : formatPercent(overall.reviewImprovementRate)
          }
          note={
            overall.reviewImprovementSamples
              ? `初回誤答の${overall.reviewImprovementSamples}問が対象`
              : '初回誤答後に再回答した問題が対象'
          }
        />
        <MetricBlock label="連続学習" value={streak.current} unit="日" note={`最長 ${streak.longest}日`} />
      </MetricList>

      <p className="text-xs text-muted">
        復習後の改善率は「初回に誤答した問題のうち、再回答して正解に至った割合」です。平均回答時間は解答履歴に記録された回答時間の平均です。
      </p>

      <Panel title="資格別の学習状況">
        <ul className="divide-y">
          {examSummaries.map((summary) => (
            <li key={summary.examId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
              <span className="flex items-center gap-2">
                <Badge tone={summary.examId === context.examId ? 'accent' : 'neutral'} mono>
                  {summary.code}
                </Badge>
                {summary.examId === context.examId && <span className="text-xs text-muted">表示中</span>}
              </span>
              <span className="tnum font-mono">
                解答 {summary.answers}問 / 学習した問題 {summary.distinct}問 / 正答率{' '}
                {formatPercent(summary.accuracy)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          資格を切り替えると、その資格の分野・サービス・問題を分析します。切り替えは上部バーの資格選択から行えます。
        </p>
      </Panel>

      <section aria-labelledby="weak-topics" className="flex flex-col gap-3">
        <h2 id="weak-topics" className="text-xl">
          苦手分野と対策
        </h2>
        <p className="max-w-[40em] text-sm text-muted">
          5問以上の異なる問題に回答し、直近の正答率が65%未満の項目を苦手として表示します。項目ごとに、次に取る5つの行動へ直接進めます。
        </p>
        {analysis.weakTopics.length === 0 ? (
          <StatusNotice tone="info" title="判定できる苦手項目はまだありません">
            回答数が5問に満たない項目は参考値として扱います。演習を重ねると、ここに苦手な分野・サービス・タグが表示されます。
          </StatusNotice>
        ) : (
          <ul className="flex flex-col gap-4">
            {analysis.weakTopics.map((topic) => {
              const lesson = lessonFor(topic);
              const comparison = comparisonFor(topic);
              const docs = docsFor(topic);
              const label =
                topic.kind === 'domain'
                  ? domainName(topic.id)
                  : topic.kind === 'service'
                    ? serviceName(topic.id)
                    : topic.id;
              return (
                <li key={`${topic.kind}:${topic.id}`} className="rounded-md border bg-surface p-4 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{kindLabels[topic.kind]}</Badge>
                    <Badge tone="error">苦手</Badge>
                    <h3 className="text-lg">{label}</h3>
                  </div>
                  <p className="tnum mt-1 font-mono text-sm text-muted">
                    直近正答率 {formatPercent(topic.latestAccuracy)}（{topic.distinctQuestions}問） / 初回{' '}
                    {formatPercent(topic.firstAccuracy)} / 延べ{topic.answers}回答
                  </p>
                  <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                    <li>
                      <Link
                        to={lesson ? `/lessons/${lesson.id}` : '/lessons'}
                        className={buttonStyles({ className: 'h-full w-full justify-start text-left whitespace-normal' })}
                      >
                        <GraduationCap aria-hidden className="size-4 shrink-0" />
                        関連レッスンを読む{lesson ? `（${lesson.title}）` : '（一覧から探す）'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={comparison ? `/compare/${comparison.id}` : '/compare'}
                        className={buttonStyles({ className: 'h-full w-full justify-start text-left whitespace-normal' })}
                      >
                        <Scale aria-hidden className="size-4 shrink-0" />
                        サービス比較を見る{comparison ? `（${comparison.title}）` : ''}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={weakPracticeFor(topic)}
                        className={buttonStyles({
                          variant: 'primary',
                          className: 'h-full w-full justify-start text-left whitespace-normal',
                        })}
                      >
                        <ListChecks aria-hidden className="size-4 shrink-0" />
                        苦手問題を5問解く
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={wrongReviewFor(topic)}
                        className={buttonStyles({ className: 'h-full w-full justify-start text-left whitespace-normal' })}
                      >
                        <RotateCcw aria-hidden className="size-4 shrink-0" />
                        間違えた問題を復習する
                      </Link>
                    </li>
                    <li>
                      <a
                        href={docs.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonStyles({ className: 'h-full w-full justify-start text-left whitespace-normal' })}
                      >
                        <ExternalLink aria-hidden className="size-4 shrink-0" />
                        公式ドキュメント確認（{docs.label}）
                      </a>
                    </li>
                  </ul>
                  <p className="mt-2 text-xs text-muted">
                    外部リンクは新しいタブで開きます。オフラインでは開けません。
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <BreakdownTable
        title="分野別"
        rows={analysis.domain}
        nameFor={domainName}
      />
      <BreakdownTable
        title="サービス別"
        rows={analysis.service}
        nameFor={serviceName}
      />
      <BreakdownTable
        title="難易度別"
        rows={analysis.difficulty}
        nameFor={(id) =>
          ({ beginner: '入門', standard: '標準', applied: '応用', practical: '実践' })[id] ?? id
        }
      />
      {analysis.tag.length > 0 && (
        <BreakdownTable title="タグ別" rows={analysis.tag} nameFor={(id) => id} />
      )}

      <div className="flex flex-wrap gap-2">
        <Link to="/plan" className={buttonStyles()}>
          <BookOpen aria-hidden className="size-4" />
          学習計画を見る
        </Link>
        <Link to="/calendar" className={buttonStyles()}>
          学習カレンダー
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </>
  );
}
