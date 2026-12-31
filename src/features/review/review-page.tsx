import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChartColumn,
  CircleHelp,
  Clock,
  ListChecks,
  NotebookPen,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, timeZone } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { toast } from '@/components/ui/toast-store';
import { addDateDays, calculateStreak, DAY_MS, getDateKey } from '@/domain/scheduling';
import { loadReviewData } from './data';
import { DAILY_REVIEW_LIMIT, summarizeReviewQueue } from './logic';
import { startPracticeNow } from './session';
import { DIFFICULTY_LABELS } from '@/features/quiz/practice';

export default function ReviewPage() {
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(loadReviewData);
  const [busy, setBusy] = useState(false);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, rows, now } = data;
  const today = getDateKey(now, timeZone);
  const questions = content.verified.questions;
  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const activeIds = new Set(questionMap.keys());
  const todayStat = rows.daily.find((row) => row.dateKey === today);
  const summary = summarizeReviewQueue({
    schedules: rows.schedules,
    activeQuestionIds: activeIds,
    now,
    reviewedToday: todayStat?.reviewCount ?? 0,
    dailyLimit: rows.settings?.dailyReviewLimit ?? DAILY_REVIEW_LIMIT,
  });
  const dueQuestions = summary.queue
    .map((schedule) => ({ schedule, question: questionMap.get(schedule.questionId) }))
    .filter((item): item is { schedule: typeof summary.queue[number]; question: NonNullable<typeof item.question> } => !!item.question);
  const allDueQuestions = summary.due
    .map((schedule) => ({ schedule, question: questionMap.get(schedule.questionId) }))
    .filter((item): item is { schedule: typeof summary.due[number]; question: NonNullable<typeof item.question> } => !!item.question);
  const answeredSet = new Set(rows.progress.filter((row) => activeIds.has(row.questionId)).map((row) => row.questionId));
  const unanswered = questions.filter((question) => !answeredSet.has(question.id)).length;
  const dueBeforeToday = summary.due.filter((row) => getDateKey(row.dueAt, timeZone) < today).length;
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

  const begin = async (extra = false) => {
    const list = (extra ? allDueQuestions : dueQuestions).map((item) => item.question);
    if (!list.length) return;
    setBusy(true);
    try {
      await startPracticeNow(context, list, {
        title: extra ? '復習（追加）' : '復習',
        dueIds: list.map((question) => question.id),
      });
      navigate('/practice/session');
    } catch (cause) {
      console.error(cause);
      toast({ title: '復習を開始できませんでした', description: 'ブラウザの保存容量を確認してください。', tone: 'error' });
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="復習"
        description="間違えた問題や、復習の時期が来た問題を解き直します。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
        actions={
          <Link to="/analytics" className={buttonStyles()}>
            <ChartColumn aria-hidden className="size-4" />
            弱点分析
          </Link>
        }
      />

      {questions.length === 0 && (
        <StatusNotice tone="info" title="監修済みの問題はまだありません">
          復習は監修済みの問題だけを対象にします。監修が済むと、間違えた問題や自己評価の低い問題がここに表示されます。演習の設定画面から技術監修前プレビューを試せます。
        </StatusNotice>
      )}

      <MetricList className="sm:grid-cols-2 lg:grid-cols-5">
        <MetricBlock label="復習待ち" value={summary.due.length} unit="問" note={dueBeforeToday ? `うち期限超過 ${dueBeforeToday}問` : 'すべて今日が期限'} />
        <MetricBlock label="今日の復習枠" value={Math.min(summary.reviewedToday, summary.dailyLimit)} unit={`/ ${summary.dailyLimit}問`} note={`残り ${summary.remainingSlots}問`} />
        <MetricBlock label="いま解く問題" value={dueQuestions.length} unit="問" note="今日の枠に収まる分" />
        <MetricBlock label="持ち越し残件" value={summary.carryover} unit="問" note="1日の上限を超えた分" />
        <MetricBlock label="連続学習" value={streak.current} unit="日" note={`最長 ${streak.longest}日`} />
      </MetricList>

      {summary.due.length > 0 ? (
        <Panel
          title="復習キュー"
          actions={
            <div className="flex flex-wrap gap-2">
              {dueQuestions.length > 0 && (
                <Button variant="primary" loading={busy} onClick={() => void begin()}>
                  <Play aria-hidden className="size-4" />
                  復習を始める（{dueQuestions.length}問）
                </Button>
              )}
              {summary.carryover > 0 && (
                <Button loading={busy} onClick={() => void begin(true)}>
                  追加で復習する（全{allDueQuestions.length}問）
                </Button>
              )}
            </div>
          }
          bodyClassName="p-0 sm:p-0"
        >
          <p className="border-b px-4 py-2 text-sm text-muted sm:px-6">
            1日あたり最大{summary.dailyLimit}問を目安にしています。今日は{summary.reviewedToday}問復習済みです（問題の復習のみを数え、単語カードの評価は含みません）。上限を超える{summary.carryover}問は翌日以降に持ち越されますが、「追加で復習する」から今日まとめて解くこともできます。
          </p>
          <ul className="divide-y">
            {dueQuestions.map(({ schedule, question }) => {
              const dueDate = getDateKey(schedule.dueAt, timeZone);
              const overdueDays = Math.max(0, Math.floor((Date.parse(today) - Date.parse(dueDate)) / DAY_MS));
              return (
                <li key={question.id} className="flex flex-col gap-2 px-4 py-3 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {overdueDays > 0 ? (
                      <Badge tone="warning">
                        <Clock aria-hidden className="size-4" />
                        {overdueDays}日超過
                      </Badge>
                    ) : (
                      <Badge tone="accent">本日期限</Badge>
                    )}
                    <Badge tone="neutral">難易度: {DIFFICULTY_LABELS[question.difficulty]}</Badge>
                    <Badge tone="neutral">間隔 {schedule.intervalDays}日</Badge>
                  </div>
                  <Link
                    to={`/questions/${question.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-2 hover:underline"
                  >

                    {question.question}
                  </Link>
                  <p className="text-xs text-muted">
                    期限日: {dueDate}
                    {schedule.lastIncorrectAt
                      ? ` / 直近の誤答: ${getDateKey(schedule.lastIncorrectAt, timeZone)}`
                      : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : (
        <EmptyState
          icon={RotateCcw}
          title={summary.due.length === 0 ? '復習待ちはありません' : '今日の復習枠は使い切りました'}
          description={
            summary.due.length > 0
              ? `持ち越しが${summary.due.length}問あります。追加で復習するか、明日また確認してください。`
              : unanswered > 0
                ? `未学習の問題が${unanswered}問あります。新しい問題を解くと、復習キューに追加されます。`
                : '問題を解くと、間違えた問題や自信のなかった問題がここに集まります。'
          }
          action={
            summary.due.length > 0 ? (
              <Button variant="primary" loading={busy} onClick={() => void begin(true)}>
                追加で復習する（{allDueQuestions.length}問）
              </Button>
            ) : (
              <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
                <ListChecks aria-hidden className="size-4" />
                問題演習へ
              </Link>
            )
          }
        />
      )}

      {summary.upcoming.length > 0 && (
        <p className="text-sm text-muted">
          期限前の問題が{summary.upcoming.length}問あります。次に期限が来るのは
          {getDateKey(Math.min(...summary.upcoming.map((row) => row.dueAt)), timeZone)}
          です。
        </p>
      )}

      <Panel
        title="復習のしくみ"
        actions={
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <CircleHelp aria-hidden className="size-4" />
            折りたたみで確認できます
          </span>
        }
      >
        <details className="text-sm">
          <summary className="flex min-h-11 items-center font-semibold text-accent">
            間隔反復（SRS）のルールを見る
          </summary>
          <div className="mt-2 flex max-w-[40em] flex-col gap-3">
            <p>
              CloudDrill
              の復習は、回答の正誤と4段階の自己評価（もう一度・難しい・できた・簡単）をもとに、次に解く時期を計算する独自の簡易ルールです。
            </p>
            <ul className="list-disc space-y-1 pl-6">
              <li>「もう一度」を選ぶと、翌日（短時間に2回続けた場合は10分後を目安）に戻ります。</li>
              <li>「難しい」は現在の間隔を維持し、初回は翌日です。</li>
              <li>「できた」「簡単」は正解を重ねるほど間隔を延ばし、上限は180日です。</li>
              <li>誤答した問題は、正解するまで復習対象に戻ります。</li>
              <li>1日あたりの目安は{summary.dailyLimit}問で、超過分は持ち越しになります。</li>
            </ul>
            <p className="text-xs text-muted">
              この間隔は学習の優先順位を付けるための目安であり、記憶の定着率や忘却曲線を科学的に予測するものではありません。試験直前の確認や、苦手分野の分析と併せて使ってください。
            </p>
          </div>
        </details>
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Link to="/review/wrong" className={buttonStyles()}>
          間違えた問題を一覧で見る
          <ArrowRight aria-hidden className="size-4" />
        </Link>
        <Link to="/bookmarks" className={buttonStyles()}>
          ブックマーク
        </Link>
        <Link to="/notes" className={buttonStyles()}>
          <NotebookPen aria-hidden className="size-4" />
          学習ノート
        </Link>
        <Link to="/flashcards" className={buttonStyles()}>
          <BookOpen aria-hidden className="size-4" />
          単語カード
        </Link>
        <Link to="/plan" className={buttonStyles()}>
          <CalendarClock aria-hidden className="size-4" />
          学習計画
        </Link>
      </div>

      <p className="text-xs text-muted">
        復習の期限はこの端末の時刻で計算します。日付をまたいだ記録は、その日の学習日として集計されます（今日: {today}、明日: {addDateDays(today, 1)}）。
      </p>
    </>
  );
}
