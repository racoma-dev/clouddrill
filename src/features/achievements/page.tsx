import {
  Award,
  Check,
  CircleCheck,
  Clock,
  Flame,
  Lock,
  Settings,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, timeZone } from '@/app/learning';
import { usePreferences } from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { toast } from '@/components/ui/toast-store';
import {
  generateDailyMissions,
  getLevel,
  xpAmounts,
  type XpKind,
} from '@/domain/achievements';
import { calculateStreak, getDateKey } from '@/domain/scheduling';
import { completeMilestone } from '@/repositories/study';
import { learningTransaction } from '@/repositories/database';
import { loadStudyContent } from '@/features/quiz/content';
import { formatDateTime } from '@/features/quiz/format';
import type { LearningContext } from '@/types/context';

const XP_LABELS: Record<XpKind, string> = {
  'first-correct': '初回正解',
  correct: '正解',
  incorrect: '挑戦',
  review: '復習',
  mission: 'デイリーミッション',
  stage: 'ステージ達成',
  mock: '模擬試験',
};

const BADGES = [
  { id: 'first-answer', name: 'はじめの一歩', description: '初めて問題に回答した', metric: 'answers', threshold: 1, unit: '問' },
  { id: 'answers-25', name: '25問クリア', description: '合計25問に回答した', metric: 'answers', threshold: 25, unit: '問' },
  { id: 'answers-100', name: '100問クリア', description: '合計100問に回答した', metric: 'answers', threshold: 100, unit: '問' },
  { id: 'first-correct', name: '初正解', description: '初めて正解した', metric: 'correct', threshold: 1, unit: '問' },
  { id: 'correct-50', name: '正解50', description: '合計50問に正解した', metric: 'correct', threshold: 50, unit: '問' },
  { id: 'correct-200', name: '正解200', description: '合計200問に正解した', metric: 'correct', threshold: 200, unit: '問' },
  { id: 'streak-3', name: '3日継続', description: '3日連続で学習した', metric: 'streak', threshold: 3, unit: '日' },
  { id: 'streak-7', name: '1週間継続', description: '7日連続で学習した', metric: 'streak', threshold: 7, unit: '日' },
  { id: 'streak-30', name: '30日継続', description: '30日連続で学習した', metric: 'streak', threshold: 30, unit: '日' },
  { id: 'first-review', name: '初めての復習', description: '初めて復習を完了した', metric: 'reviews', threshold: 1, unit: '回' },
  { id: 'reviews-30', name: '復習30回', description: '合計30回復習した', metric: 'reviews', threshold: 30, unit: '回' },
  { id: 'first-mock', name: '初模試', description: '初めて模擬試験を受けた', metric: 'mocks', threshold: 1, unit: '回' },
  { id: 'mocks-5', name: '模試5回', description: '模擬試験を5回受験した', metric: 'mocks', threshold: 5, unit: '回' },
  { id: 'first-stage', name: '最初のステージ', description: 'ロードマップのステージを1つ完了した', metric: 'stages', threshold: 1, unit: '個' },
  { id: 'stages-5', name: 'ステージ5', description: 'ロードマップのステージを5つ完了した', metric: 'stages', threshold: 5, unit: '個' },
  { id: 'missions-7', name: 'ミッション7', description: 'デイリーミッションを7回達成した', metric: 'missions', threshold: 7, unit: '回' },
] as const;

type BadgeMetric = (typeof BADGES)[number]['metric'];

function missionLabel(kind: 'answer' | 'correct' | 'review' | 'study-minutes' | 'lesson' | 'flashcard', target: number) {
  switch (kind) {
    case 'answer':
      return { label: `問題に${target}問回答する`, unit: '問' };
    case 'correct':
      return { label: `正解を${target}問積み上げる`, unit: '問' };
    case 'review':
      return { label: `復習を${target}回完了する`, unit: '回' };
    case 'study-minutes':
      return { label: `${target}分学習する`, unit: '分' };
    case 'lesson':
      return { label: `ミニレッスンを${target}本読む`, unit: '本' };
    case 'flashcard':
      return { label: `単語カードを${target}枚評価する`, unit: '枚' };
  }
}

function loadAchievementData(context: LearningContext) {
  return Promise.all([
    loadStudyContent(context),
    learningTransaction(
      context,
      'r',
      ['xpTransactions', 'dailyStats', 'achievements'],
      async (db) => {
        const { examId } = context;
        const [xp, daily, achievements] = await Promise.all([
          db.rows('xpTransactions').where('examId').equals(examId).toArray(),
          db.rows('dailyStats').where('examId').equals(examId).toArray(),
          db.rows('achievements').where('examId').equals(examId).toArray(),
        ]);
        return { xp, daily, achievements };
      },
    ),
  ]).then(([content, rows]) => {
    const now = Date.now();
    return { content, rows, now, today: getDateKey(now, timeZone) };
  });
}

export default function AchievementsPage() {
  const { context, data, error, reload } = useLearningData(loadAchievementData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return <AchievementsView context={context} data={data} onReload={reload} />;
}

function AchievementsView({
  context,
  data,
  onReload,
}: {
  context: LearningContext;
  data: Awaited<ReturnType<typeof loadAchievementData>>;
  onReload: () => void;
}) {
  const gamification = usePreferences((state) => state.gamification);
  const [claiming, setClaiming] = useState<string | null>(null);
  const { content, rows, today } = data;
  const level = getLevel(rows.xp);
  const todayStat = rows.daily.find((row) => row.dateKey === today);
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
  const streak = calculateStreak(activeDays, today);
  const metrics: Record<BadgeMetric, number> = {
    answers: rows.daily.reduce((sum, row) => sum + row.answeredCount, 0),
    correct: rows.daily.reduce((sum, row) => sum + row.correctCount, 0),
    streak: streak.longest,
    reviews: rows.daily.reduce((sum, row) => sum + row.reviewCount, 0),
    mocks: rows.daily.reduce((sum, row) => sum + row.mockCount, 0),
    stages: rows.xp.filter((row) => row.kind === 'stage').length,
    missions: rows.xp.filter((row) => row.kind === 'mission').length,
  };
  const earnedTimes = new Map(rows.achievements.map((row) => [row.badgeId, row.earnedAt]));
  const earnedCount = BADGES.filter(
    (badge) => earnedTimes.has(badge.id) || metrics[badge.metric] >= badge.threshold,
  ).length;
  const levelProgress =
    level.level >= 50 ? 100 : Math.round(((level.xp - (level.level - 1) * 200) / 200) * 100);

  const missions = generateDailyMissions(today, context.examId);
  const missionProgress = (kind: (typeof missions)[number]['kind']) => {
    switch (kind) {
      case 'answer':
        return todayStat?.answeredCount ?? 0;
      case 'correct':
        return todayStat?.correctCount ?? 0;
      case 'review':
        return todayStat?.reviewCount ?? 0;
      case 'study-minutes':
        return Math.floor((todayStat?.durationMs ?? 0) / 60_000);
      case 'lesson':
        return todayStat?.lessonCount ?? 0;
      case 'flashcard':
        return todayStat?.flashcardCount ?? 0;
    }
  };
  const isClaimed = (missionId: string) =>
    rows.xp.some((row) => row.kind === 'mission' && row.eventId === missionId);

  const claimMission = async (missionId: string, label: string) => {
    setClaiming(missionId);
    try {
      await completeMilestone(context, {
        id: missionId,
        kind: 'mission',
        now: data.now,
        timeZone,
      });
      toast({ title: `デイリーミッション達成: ${label}`, description: `+${xpAmounts.mission} XP` });
      onReload();
    } catch (error) {
      console.error(error);
      toast({ title: '達成を記録できませんでした', tone: 'error' });
    } finally {
      setClaiming(null);
    }
  };

  const subjectLabel = (subjectId: string) => {
    const question = content.all.questions.find((item) => item.id === subjectId);
    if (question) return question.question.length > 42 ? `${question.question.slice(0, 42)}…` : question.question;
    const card = content.all.flashcards.find((item) => item.id === subjectId);
    if (card) return card.front;
    const stage = content.exam.roadmap.find((item) => item.id === subjectId);
    if (stage) return stage.title;
    if (subjectId.startsWith('mock-') || subjectId.startsWith('preview-')) return '模擬試験';
    if (subjectId.includes(':') && subjectId.split(':').length >= 3) return 'デイリーミッション';
    return subjectId;
  };
  const sortedXp = [...rows.xp].sort((a, b) => b.at - a.at);

  return (
    <>
      <PageHeader
        title="実績"
        description="CloudDrill 独自の学習レベル、経験値（XP）、バッジ、デイリーミッションを確認します。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">獲得バッジ {earnedCount} / {BADGES.length}</Badge>
          </>
        }
        actions={
          <Link to="/settings" className={buttonStyles()}>
            <Settings aria-hidden className="size-4" />
            表示設定
          </Link>
        }
      />

      <StatusNotice tone="info" title="CloudDrill 独自のレベルです">
        Level 1〜50 の名称（Cloud Beginner〜Cloud Master）はアプリ内の学習継続を表す独自の呼び名で、AWS 認定資格の称号ではありません。XPは解答・復習・模試などの学習行動に応じて貯まります。
      </StatusNotice>

      {!gamification && (
        <StatusNotice tone="info" title="ゲーミフィケーション演出はオフです">
          設定でオフにしているため、控えめに表示しています。レベル・バッジ・ミッションの記録はこれまでどおり確認できます。強調表示に戻すには
          <Link to="/settings" className="inline-flex min-h-11 items-center text-accent underline">
            設定
          </Link>
          を開いてください。
        </StatusNotice>
      )}

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock label="レベル" value={`Lv.${level.level}`} note={level.title} />
        <MetricBlock
          label="累計XP"
          value={gamification ? level.xp : `${level.xp}`}
          unit="XP"
          note={level.level >= 50 ? '最高レベル' : `次のレベルまで ${level.xpToNext} XP`}
        />
        <MetricBlock label="獲得バッジ" value={earnedCount} unit={`/ ${BADGES.length}`} />
        <MetricBlock label="連続学習" value={streak.current} unit="日" note={`最長 ${streak.longest}日`} />
      </MetricList>

      <Panel title={`レベル ${level.level}・${level.title}`}>
        <p className="text-sm">
          {level.level >= 50
            ? '最高レベルに到達しています。'
            : `次のレベルまであと ${level.xpToNext} XP です。`}
        </p>
        <Progress
          className="mt-2"
          value={level.level >= 50 ? 100 : Math.max(0, Math.min(100, levelProgress))}
          label="現在のレベルの進捗"
          showValue
        />
        <p className="mt-2 text-xs text-muted">
          レベルは200XPごとに上がり、上限は Level 50 です。バッジの連続学習日数は、これまでで最も長い連続日数で判定します。
        </p>
      </Panel>

      <Panel title="本日のデイリーミッション">
        <p className="text-sm text-muted">
          毎日3件のミッションが入れ替わります（日付 {today}）。達成すると1件につき {xpAmounts.mission} XP を受け取れます。
        </p>
        <ul className="mt-3 divide-y">
          {missions.map((mission) => {
            const { label, unit } = missionLabel(mission.kind, mission.target);
            const value = Math.min(missionProgress(mission.kind), mission.target);
            const achieved = missionProgress(mission.kind) >= mission.target;
            const claimed = isClaimed(mission.id);
            return (
              <li key={mission.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Target aria-hidden className="size-4 shrink-0 text-accent" />
                    {label}
                  </span>
                  {claimed ? (
                    <Badge tone="success">
                      <CircleCheck aria-hidden className="size-4" />
                      受け取り済み
                    </Badge>
                  ) : achieved ? (
                    <Badge tone="success">
                      <Check aria-hidden className="size-4" />
                      達成
                    </Badge>
                  ) : (
                    <Badge tone="neutral">進行中</Badge>
                  )}
                </div>
                <Progress
                  value={value}
                  max={mission.target}
                  label={`${label}の進捗`}
                  tone={achieved ? 'success' : 'accent'}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tnum font-mono text-xs text-muted">
                    {value} / {mission.target} {unit}
                  </span>
                  {achieved && !claimed && (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={claiming === mission.id}
                      onClick={() => void claimMission(mission.id, label)}
                    >
                      <Sparkles aria-hidden className="size-4" />
                      受け取る（+{xpAmounts.mission} XP）
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <section aria-labelledby="badges-heading" className="flex flex-col gap-3">
        <h2 id="badges-heading" className="text-xl">
          バッジ一覧
        </h2>
        <p className="max-w-[40em] text-sm text-muted">
          獲得済みのバッジはチェックと「獲得済み」で示します。未獲得のバッジも進捗バーで残りを確認できます。
        </p>
        {rows.achievements.length === 0 && metrics.answers === 0 && (
          <EmptyState
            icon={Trophy}
            title="バッジはまだありません"
            description="問題に回答したり、復習や模試に取り組むと、条件を満たしたバッジが獲得できます。"
            action={
              <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
                問題演習へ
              </Link>
            }
          />
        )}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BADGES.map((badge) => {
            const earnedAt = earnedTimes.get(badge.id);
            const current = metrics[badge.metric];
            const earned = !!earnedAt || current >= badge.threshold;
            return (
              <li key={badge.id} className="flex flex-col gap-2 rounded-md border bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {earned ? (
                      <Award aria-hidden className="size-5 shrink-0 text-accent" />
                    ) : (
                      <Lock aria-hidden className="size-5 shrink-0 text-muted" />
                    )}
                    {badge.name}
                  </span>
                  <Badge tone={earned ? 'success' : 'neutral'}>
                    {earned ? (
                      <>
                        <Check aria-hidden className="size-4" />
                        獲得済み
                      </>
                    ) : (
                      '未獲得'
                    )}
                  </Badge>
                </div>
                <p className="text-sm text-muted">{badge.description}</p>
                <Progress
                  value={Math.min(current, badge.threshold)}
                  max={badge.threshold}
                  label={`${badge.name}の進捗`}
                  tone={earned ? 'success' : 'accent'}
                />
                <p className="tnum font-mono text-xs text-muted">
                  {Math.min(current, badge.threshold)} / {badge.threshold} {badge.unit}
                  {earnedAt ? ` ・ ${formatDateTime(earnedAt)} に獲得` : ''}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <Panel title="XPの履歴" bodyClassName="p-0 sm:p-0">
        {sortedXp.length === 0 ? (
          <p className="p-4 text-sm text-muted sm:p-6">
            XPの記録はまだありません。問題演習や復習を始めると記録されます。
          </p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {sortedXp.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm sm:px-6">
                <span className="flex min-w-0 items-center gap-2">
                  <Clock aria-hidden className="size-4 shrink-0 text-muted" />
                  <span className="min-w-0">
                    <span className="font-semibold">{XP_LABELS[row.kind]}</span>
                    <span className="ml-2 text-xs text-muted">{subjectLabel(row.subjectId)}</span>
                  </span>
                </span>
                <span className="tnum flex items-center gap-3 font-mono text-xs">
                  <span className="text-muted">{formatDateTime(row.at)}</span>
                  <span className="font-semibold">+{row.amount} XP</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
          演習を始める
        </Link>
        <Link to="/calendar" className={buttonStyles()}>
          <Flame aria-hidden className="size-4" />
          学習カレンダー
        </Link>
        <Link to="/stats" className={buttonStyles()}>
          学習統計
        </Link>
      </div>
    </>
  );
}
