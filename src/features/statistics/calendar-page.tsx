import { CalendarDays, Check, CircleX, Clock, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, timeZone } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/components/ui/cn';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { addDateDays, calculateStreak, getDateKey, weekday } from '@/domain/scheduling';
import { learningTransaction } from '@/repositories/database';
import type { LearningContext } from '@/types/context';
import { formatDateTime, formatDuration, formatPercent } from '@/features/quiz/format';

const WEEKS = 26;
const DAYS = WEEKS * 7;
const levels = ['bg-subtle', 'bg-accent/30', 'bg-accent/55', 'bg-accent/80', 'bg-accent'];
const MOCK_KINDS = { official: '公式形式', domain: '分野別ミニ', weak: '弱点復習' } as const;

function loadCalendarData(context: LearningContext) {
  return learningTransaction(
    context,
    'r',
    ['dailyStats', 'answerHistories', 'mockExamResults', 'learningGoals', 'xpTransactions'],
    async (db) => {
      const { examId } = context;
      const [daily, answers, mocks, goal, xp] = await Promise.all([
        db.rows('dailyStats').where('examId').equals(examId).toArray(),
        db.rows('answerHistories').where('examId').equals(examId).toArray(),
        db.rows('mockExamResults').where('examId').equals(examId).toArray(),
        db.rows('learningGoals').get(examId),
        db.rows('xpTransactions').where('examId').equals(examId).toArray(),
      ]);
      return { daily, answers, mocks, goal, xp };
    },
  ).then((rows) => {
    const now = Date.now();
    return { ...rows, now, today: getDateKey(now, timeZone) };
  });
}

function heatLevel(durationMs: number, answered: number, extra: boolean) {
  if (!durationMs && !answered && !extra) return 0;
  const score = Math.max(durationMs / 60_000, answered, extra ? 1 : 0);
  return score < 5 ? 1 : score < 10 ? 2 : score < 20 ? 3 : 4;
}

function formatDateHeading(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  return new Intl.DateTimeFormat('ja-JP', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(date);
}

export default function CalendarPage() {
  const { context, data, error, reload } = useLearningData(loadCalendarData);
  const [selected, setSelected] = useState<string | null>(null);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { daily, answers, mocks, goal, xp, today } = data;
  const dailyMap = new Map(daily.map((row) => [row.dateKey, row]));
  const start = addDateDays(today, -(DAYS - 1));
  const days = Array.from({ length: DAYS }, (_, index) => {
    const dateKey = addDateDays(start, index);
    const row = dailyMap.get(dateKey);
    const dayOfWeek = weekday(dateKey);
    const goalMinutes = goal
      ? dayOfWeek === 0 || dayOfWeek === 6
        ? goal.weekendMinutes
        : goal.weekdayMinutes
      : 0;
    const activity =
      !!row &&
      (row.durationMs > 0 ||
        row.answeredCount > 0 ||
        row.reviewCount > 0 ||
        row.flashcardCount > 0 ||
        row.lessonCount > 0 ||
        row.mockCount > 0);
    const goalAchieved =
      goalMinutes > 0 && (row?.durationMs ?? 0) >= goalMinutes * 60_000 && (row?.durationMs ?? 0) > 0;
    return {
      dateKey,
      row,
      activity,
      goalMinutes,
      goalAchieved,
      level: heatLevel(row?.durationMs ?? 0, row?.answeredCount ?? 0, !!row && (row.mockCount > 0 || row.reviewCount > 0 || row.flashcardCount > 0 || row.lessonCount > 0)),
    };
  });
  const leading = weekday(days[0]!.dateKey);
  const activeDays = days.filter((day) => day.activity);
  const activeDateKeys = daily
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
  const streak = calculateStreak(activeDateKeys, today);
  const rangeDuration = days.reduce((sum, day) => sum + (day.row?.durationMs ?? 0), 0);
  const goalDays = days.filter((day) => day.goalAchieved).length;
  const mockDays = days.filter((day) => (day.row?.mockCount ?? 0) > 0).length;

  const selectedDate = selected;
  const selectedDay = selectedDate ? days.find((day) => day.dateKey === selectedDate) : undefined;
  const selectedRow = selectedDate ? dailyMap.get(selectedDate) : undefined;
  const selectedAnswers = selectedDate
    ? answers
        .filter((row) => row.dateKey === selectedDate)
        .sort((a, b) => a.answeredAt - b.answeredAt)
    : [];
  const selectedMocks = selectedDate
    ? mocks.filter((row) => getDateKey(row.submittedAt, timeZone) === selectedDate)
    : [];
  const selectedXp = selectedDate ? xp.filter((row) => row.dateKey === selectedDate) : [];
  const selectedXpTotal = selectedXp.reduce((sum, row) => sum + row.amount, 0);
  const selectedGoalMinutes = selectedDay?.goalMinutes ?? 0;
  const selectedGoalAchieved = selectedDay?.goalAchieved ?? false;
  const selectedHasActivity = !!selectedDay?.activity;

  return (
    <>
      <PageHeader
        title="学習カレンダー"
        description="日ごとの学習時間・回答数・目標達成・模試を確認します。日付を選ぶとその日の詳細を表示します。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">直近{WEEKS}週間</Badge>
          </>
        }
        actions={
          <>
            <Link to="/stats" className={buttonStyles()}>
              <TrendingUp aria-hidden className="size-4" />
              学習統計
            </Link>
            <Link to="/plan" className={buttonStyles()}>
              学習計画
            </Link>
          </>
        }
      />

      <MetricList className="sm:grid-cols-2 lg:grid-cols-5">
        <MetricBlock label="連続学習" value={streak.current} unit="日" note={`最長 ${streak.longest}日`} />
        <MetricBlock label={`${WEEKS}週間の学習日`} value={activeDays.length} unit="日" />
        <MetricBlock label={`${WEEKS}週間の学習時間`} value={formatDuration(rangeDuration)} />
        <MetricBlock
          label="目標を達成した日"
          value={goalDays}
          unit="日"
          note={goal ? '設定の1日目標時間と比較' : '目標時間が未設定です'}
        />
        <MetricBlock label="模擬試験の実施日" value={mockDays} unit="日" />
      </MetricList>

      <Panel
        title={`学習ヒートマップ（直近${WEEKS}週間）`}
        actions={
          <span className="tnum font-mono text-xs text-muted">
            {start} 〜 {today}
          </span>
        }
      >
        <p className="mb-3 text-sm">
          {WEEKS}週間のうち{activeDays.length}日学習しました。1マスの濃さは、学習時間と回答数の目安です。各マスの詳細は下の日付入力またはカレンダーの日付から確認できます。
        </p>
        <div
          role="region"
          aria-label={`直近${WEEKS}週間の学習ヒートマップ（横にスクロールできます）`}
          tabIndex={0}
          className="hidden max-w-full overflow-x-auto pb-2 sm:block"
        >
          <div
            aria-hidden
            className="mb-1 flex gap-0.5 pl-6 text-xs text-muted"
          >
            {Array.from({ length: Math.ceil((leading + DAYS) / 7) }, (_, week) => {
              const day = days[week * 7 - leading];
              return (
                <span key={week} className="w-4 shrink-0 overflow-visible whitespace-nowrap">
                  {day && new Date(`${day.dateKey}T00:00:00Z`).getUTCDate() <= 7
                    ? `${new Date(`${day.dateKey}T00:00:00Z`).getUTCMonth() + 1}月`
                    : ''}
                </span>
              );
            })}
          </div>
          <div className="flex gap-1">
            <div className="flex w-5 shrink-0 flex-col justify-between py-0.5 text-[10px] leading-none text-muted">
              <span>月</span>
              <span>水</span>
              <span>金</span>
            </div>
            <div
              className="grid grid-flow-col grid-rows-7 gap-0.5"
              style={{ gridTemplateColumns: `repeat(${Math.ceil((leading + DAYS) / 7)}, 1rem)` }}
            >
              {Array.from({ length: leading }, (_, index) => (
                <span key={`blank-${index}`} />
              ))}
              {days.map((day) => {
                const label = `${day.dateKey}: 回答${day.row?.answeredCount ?? 0}問、学習${formatDuration(day.row?.durationMs ?? 0)}${day.goalAchieved ? '、目標達成' : ''}${(day.row?.mockCount ?? 0) > 0 ? '、模試あり' : ''}`;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    title={label}
                    aria-label={`${label}。詳細を開く`}
                    onClick={() => setSelected(day.dateKey)}
                    className={cn(
                      'size-4 rounded-sm border transition-press hover:outline-2 hover:outline-accent',
                      levels[day.level],
                    )}
                  >
                    {day.goalAchieved && <span className="sr-only">目標達成</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <p aria-hidden className="mt-2 hidden items-center gap-1 text-xs text-muted sm:flex">
          少ない
          {levels.map((name) => (
            <span key={name} className={cn('size-3 rounded-sm border', name)} />
          ))}
          多い
        </p>

        <div className="sm:hidden">
          <h3 className="mb-2 text-sm font-semibold">直近の日別記録（押すと詳細を表示）</h3>
          <ul className="max-h-80 divide-y overflow-y-auto">
            {[...days]
              .slice(-35)
              .reverse()
              .map((day) => (
                <li key={day.dateKey}>
                  <button
                    type="button"
                    onClick={() => setSelected(day.dateKey)}
                    className="transition-press flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-subtle"
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('size-3 shrink-0 rounded-sm border', levels[day.level])} />
                      <span className="tnum font-mono">{day.dateKey}</span>
                    </span>
                    <span className="tnum font-mono text-xs text-muted">
                      {day.row?.answeredCount ?? 0}問 / {Math.round((day.row?.durationMs ?? 0) / 60_000)}分
                      {day.goalAchieved ? ' / 目標達成' : ''}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>

        <div className="mt-4 max-w-xs">
          <Field label="日付を指定して詳細を見る" hint="記録のない日も選べます。">
            {(control) => (
              <Input
                {...control}
                type="date"
                max={today}
                value={selectedDate ?? today}
                onChange={(event) => {
                  if (event.target.value) setSelected(event.target.value);
                }}
              />
            )}
          </Field>
        </div>
        <details className="mt-3 text-sm">
          <summary className="min-h-11 py-2 text-accent">学習した日を一覧で見る</summary>
          {activeDays.length === 0 ? (
            <p className="text-muted">この期間の学習記録はまだありません。</p>
          ) : (
            <ul className="tnum max-h-64 overflow-auto">
              {[...activeDays].reverse().map((day) => (
                <li key={day.dateKey}>
                  <button
                    type="button"
                    onClick={() => setSelected(day.dateKey)}
                    className="min-h-11 w-full text-left text-accent underline-offset-2 hover:underline"
                  >
                    {day.dateKey}: {day.row?.answeredCount ?? 0}問、{Math.round((day.row?.durationMs ?? 0) / 60_000)}分
                    {day.goalAchieved ? '（目標達成）' : ''}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      </Panel>

      <p className="text-xs text-muted">
        濃いマスは学習時間または回答数が多い日です。色だけで判断しなくてもよいよう、日付を選ぶと数値の詳細が開きます。学習時間は60秒以上の放置時間を除いて集計しています。
      </p>

      <Drawer
        open={selectedDate !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DrawerContent title={selectedDate ? `${formatDateHeading(selectedDate)}の学習` : '学習の詳細'} side="bottom">
          {selectedDate && (
            <div className="flex flex-col gap-4">
              {!selectedHasActivity && !selectedAnswers.length && !selectedMocks.length ? (
                <EmptyState
                  icon={CalendarDays}
                  title="この日の学習記録はありません"
                  description={
                    selectedGoalMinutes > 0
                      ? `この日の目標時間は${selectedGoalMinutes}分でした。`
                      : '日付を変えるか、問題演習を始めてください。'
                  }
                  action={
                    <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
                      問題演習へ
                    </Link>
                  }
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedGoalMinutes > 0 ? (
                      selectedGoalAchieved ? (
                        <Badge tone="success">
                          <Check aria-hidden className="size-4" />
                          目標達成（{selectedGoalMinutes}分）
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          目標未達（目標{selectedGoalMinutes}分）
                        </Badge>
                      )
                    ) : (
                      <Badge tone="neutral">目標時間は未設定</Badge>
                    )}
                    <Badge tone="neutral" mono>
                      {selectedDate}
                    </Badge>
                  </div>
                  <dl className="tnum grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ['学習時間', formatDuration(selectedRow?.durationMs ?? 0)],
                      ['回答数', `${selectedRow?.answeredCount ?? 0}問`],
                      ['正解数', `${selectedRow?.correctCount ?? 0}問`],
                      [
                        '正答率',
                        formatPercent(
                          selectedRow?.answeredCount
                            ? selectedRow.correctCount / selectedRow.answeredCount
                            : null,
                        ),
                      ],
                      ['復習', `${selectedRow?.reviewCount ?? 0}回`],
                      ['単語カード', `${selectedRow?.flashcardCount ?? 0}枚`],
                      ['レッスン', `${selectedRow?.lessonCount ?? 0}本`],
                      ['模擬試験', `${selectedRow?.mockCount ?? 0}回`],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-sm border p-3">
                        <dt className="text-xs text-muted">{label}</dt>
                        <dd className="font-mono text-base font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {selectedXpTotal > 0 && (
                    <p className="tnum text-sm">
                      獲得XP: <span className="font-mono font-semibold">{selectedXpTotal} XP</span>（{selectedXp.length}件）
                    </p>
                  )}
                  {selectedMocks.length > 0 && (
                    <section aria-labelledby="day-mocks" className="flex flex-col gap-2">
                      <h3 id="day-mocks" className="text-base">
                        この日の模擬試験
                      </h3>
                      <ul className="divide-y rounded-sm border">
                        {selectedMocks.map((mock) => (
                          <li key={mock.id} className="p-3 text-sm">
                            <Link
                              to={`/exams/${mock.examId}/result?session=${mock.id}`}
                              className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-2 hover:underline"
                            >
                              {MOCK_KINDS[mock.kind]}の結果を見る
                            </Link>
                            <p className="tnum font-mono text-xs text-muted">
                              CloudDrill 独自評価 {formatPercent(mock.summary.accuracy)}（{mock.summary.correct} / {mock.summary.total}問）
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {selectedAnswers.length > 0 && (
                    <section aria-labelledby="day-answers" className="flex flex-col gap-2">
                      <h3 id="day-answers" className="text-base">
                        この日の回答（{selectedAnswers.length}件）
                      </h3>
                      <ul className="divide-y rounded-sm border">
                        {selectedAnswers.slice(0, 30).map((answer) => (
                          <li key={answer.id} className="flex flex-col gap-1 p-3 text-sm">
                            <span className="flex items-start gap-2">
                              {answer.snapshot.correct ? (
                                <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" />
                              ) : (
                                <CircleX aria-hidden className="mt-1 size-4 shrink-0 text-error" />
                              )}
                              <span className="min-w-0 flex-1">
                                <Link
                                  to={`/questions/${answer.questionId}`}
                                  className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline"
                                >
                                  {answer.snapshot.question}
                                </Link>
                              </span>
                            </span>
                            <span className="flex flex-wrap items-center gap-2 pl-6 text-xs text-muted">
                              <Badge tone={answer.snapshot.correct ? 'success' : 'error'}>
                                {answer.snapshot.correct ? '正解' : '不正解'}
                              </Badge>
                              <span className="tnum font-mono">{formatDateTime(answer.answeredAt)}</span>
                              <span className="tnum font-mono">
                                <Clock aria-hidden className="mr-1 inline size-3" />
                                {Math.round(answer.durationMs / 1000)}秒
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                      {selectedAnswers.length > 30 && (
                        <p className="text-xs text-muted">ほか {selectedAnswers.length - 30} 件の回答があります。</p>
                      )}
                    </section>
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Link to="/stats" className={buttonStyles()}>
                  学習統計で期間を比較
                </Link>
                <Link to="/analytics" className={buttonStyles()}>
                  弱点分析
                </Link>
                <Link to="/review" className={buttonStyles()}>
                  復習キュー
                </Link>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      {daily.length === 0 && (
        <StatusNotice tone="info" title="学習記録がまだありません">
          問題演習や模試、単語カードを始めると、日ごとの記録がここに表示されます。
        </StatusNotice>
      )}
    </>
  );
}
