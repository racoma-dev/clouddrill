import { ArrowRight, BookOpen, ClipboardCheck, Play, RotateCcw } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { codeFor, switchMode } from '@/app/learning';
import { usePreferences } from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatPercent } from '../quiz/format';
import { loadSession } from '../quiz/practice';
import { loadDashboard } from './data';
import { Heatmap } from './heatmap';

const Charts = lazy(() => import('./charts'));

export default function DashboardPage() {
  const onboarded = usePreferences((state) => state.onboarded);
  const dailyQuestions = usePreferences((state) => state.profile.dailyQuestions);
  const { context, data, error, reload } = useLearningData(loadDashboard);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, rows, summary } = data;
  if (!onboarded && context.mode === 'personal' && !summary.hasData) {
    return <Navigate to="/welcome" replace />;
  }
  const session = loadSession(context);
  const resume = session && !session.finishedAt ? session : null;
  const done = summary.today.stat?.answeredCount ?? 0;
  const rate = Math.min(100, Math.round((done / dailyQuestions) * 100));
  const weakDomain = summary.domains
    .filter((domain) => domain.accuracy !== null && domain.accuracy < 0.65)
    .sort((a, b) => a.accuracy! - b.accuracy!)[0];
  const untouched = [...content.exam.domains]
    .sort((a, b) => b.weightPercent - a.weightPercent)
    .find((domain) => summary.domains.some((row) => row.id === domain.id && row.answered === 0));
  const completed = new Set(rows.profile?.completedLessonIds);
  const lesson = content.verified.lessons.find((item) => !completed.has(item.id));
  const recommendations = [
    summary.today.due > 0 && {
      icon: RotateCcw,
      title: `復習の期限が来た問題が${summary.today.due}問あります`,
      to: '/practice?mode=due-review',
    },
    weakDomain && {
      icon: Play,
      title: `間違いの多い分野「${weakDomain.name}」を演習する`,
      to: `/practice?mode=domain&domain=${weakDomain.id}`,
    },
    untouched && {
      icon: Play,
      title: `まだ解いていない分野「${untouched.name}」（配分${untouched.weightPercent}%）`,
      to: `/practice?mode=domain&domain=${untouched.id}`,
    },
    lesson && {
      icon: BookOpen,
      title: `ミニレッスン「${lesson.title}」`,
      to: `/lessons/${lesson.id}`,
    },
    { icon: ClipboardCheck, title: '模擬試験で時間配分を確かめる', to: '/exams' },
  ].filter((item) => !!item);

  return (
    <>
      <PageHeader
        title="ダッシュボード"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
      />
      <Panel title="今日の学習">
        <dl className="tnum grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['本日の目標', `${dailyQuestions}問・${summary.today.targetMinutes}分`],
            ['解答数', `${done}問`],
            ['学習時間', formatDuration(summary.today.stat?.durationMs ?? 0)],
            ['達成率', `${rate}%`],
            ['復習予定', `${summary.today.due}問`],
            ['新規問題', `${summary.today.fresh}問`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-mono text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <Progress className="mt-4" value={rate} label="今日の目標問題数の達成率" />
        <div className="mt-4 flex flex-wrap gap-2">
          {resume ? (
            <>
              <Link to="/practice/session" className={buttonStyles({ variant: 'primary' })}>
                <RotateCcw aria-hidden className="size-4" />
                前回の続き（{resume.index + 1} / {resume.items.length}問目）
              </Link>
              <Link to="/practice" className={buttonStyles()}>
                別の演習を始める
              </Link>
            </>
          ) : (
            <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
              <Play aria-hidden className="size-4" />
              学習を始める
            </Link>
          )}
          <Link to="/roadmap" className={buttonStyles()}>
            学習ロードマップ
          </Link>
          <Link to="/diagnosis" className={buttonStyles()}>
            実力診断
          </Link>
        </div>
      </Panel>
      <Panel title="おすすめ" bodyClassName="p-0 sm:p-0">
        <ul className="divide-y">
          {recommendations.map((item) => (
            <li key={item.title}>
              <Link
                to={item.to}
                className="transition-press flex min-h-12 items-center gap-3 px-4 py-2 text-sm hover:bg-subtle sm:px-6"
              >
                <item.icon aria-hidden className="size-4 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">{item.title}</span>
                <ArrowRight aria-hidden className="size-4 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      {summary.hasData ? (
        <>
          <section aria-labelledby="overall" className="flex flex-col gap-3">
            <h2 id="overall" className="text-xl">
              全体の進捗
            </h2>
            {summary.questionCount === 0 && (
              <p className="text-sm">
                監修済みの問題がまだないため、問題数と正答率は表示できません。
              </p>
            )}
            <MetricList className="sm:grid-cols-2 lg:grid-cols-5">
              <MetricBlock
                label="試験日まで"
                value={
                  summary.daysLeft === null
                    ? '未設定'
                    : summary.daysLeft < 0
                      ? '経過'
                      : summary.daysLeft
                }
                unit={summary.daysLeft !== null && summary.daysLeft >= 0 ? '日' : undefined}
                note={summary.examDate}
              />
              <MetricBlock label="総学習時間" value={formatDuration(summary.durationMs)} />
              <MetricBlock label="累計解答数" value={summary.answers} unit="問" />
              <MetricBlock
                label="学習済み"
                value={summary.answeredCount}
                unit="問"
                note={`監修済み${summary.questionCount}問中`}
              />
              <MetricBlock
                label="未学習"
                value={summary.questionCount - summary.answeredCount}
                unit="問"
              />
              <MetricBlock label="習得済み" value={summary.mastered} unit="問" />
              <MetricBlock label="初回の正答率" value={formatPercent(summary.firstAccuracy)} />
              <MetricBlock label="直近の正答率" value={formatPercent(summary.latestAccuracy)} />
              <MetricBlock
                label="連続学習"
                value={summary.streak.current}
                unit="日"
                note={`最長${summary.streak.longest}日`}
              />
              <MetricBlock
                label="レベル"
                value={summary.level.level}
                note={`${summary.level.title}・XP ${summary.level.xp}`}
              />
            </MetricList>
          </section>
          <Panel title="分野別の進捗">
            <ul className="flex flex-col gap-4">
              {summary.domains.map((domain) => (
                <li key={domain.id}>
                  <p className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>{domain.name}</span>
                    <span className="tnum font-mono">
                      {domain.answered} / {domain.total}問
                    </span>
                  </p>
                  <Progress
                    value={domain.answered}
                    max={domain.total}
                    label={`${domain.name}の進捗`}
                    showValue
                  />
                </li>
              ))}
            </ul>
          </Panel>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <Charts summary={summary} />
          </Suspense>
          <Heatmap days={summary.heatmap} />
          <Panel title="苦手サービス">
            {summary.weakServices.length ? (
              <ol className="divide-y">
                {summary.weakServices.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      to={`/services/${entry.id}`}
                      className="inline-flex min-h-11 items-center text-accent underline"
                    >
                      {content.all.services.find((service) => service.id === entry.id)?.shortName ??
                        entry.id}
                    </Link>
                    <span className="tnum font-mono">
                      正答率{formatPercent(entry.accuracy)}（{entry.answers}回答
                      {entry.answers < 5 && '・参考値'}）
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">間違えたサービスはまだありません。</p>
            )}
          </Panel>
          <p className="text-xs text-muted">
            正答率はすべて CloudDrill
            独自の参考値です。公式試験の換算スコアや合否を示すものではありません。
          </p>
        </>
      ) : (
        <EmptyState
          title="学習記録はまだありません"
          description={
            summary.questionCount === 0
              ? '監修済みの問題を準備中です。実力診断や演習は、技術監修前プレビューで試せます（記録は残りません）。'
              : '問題を解くと、ここに進み具合と分野別の成績が表示されます。'
          }
          action={
            <>
              <Link to="/diagnosis" className={buttonStyles({ variant: 'primary' })}>
                実力診断から始める
              </Link>
              {context.mode === 'personal' && (
                <Button onClick={() => void switchMode('demo').catch(console.error)}>
                  デモデータで画面を見る
                </Button>
              )}
            </>
          }
        />
      )}
    </>
  );
}
