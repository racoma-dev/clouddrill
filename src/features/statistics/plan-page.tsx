import {
  AlertTriangle,
  CalendarDays,
  Check,
  Play,
  RefreshCw,
  Target,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { readLocal, timeZone, writeLocal } from '@/app/learning';
import { planTargetKeyFor } from '@/services/auxiliary';
import {
  CERTIFICATIONS,
  usePreferences,
  type CertificationCode,
} from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Checkbox } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast-store';
import {
  generateLearningPlan,
  recalculateLearningPlan,
} from '@/domain/learning-plan';
import { getDateKey, weekday } from '@/domain/scheduling';
import { learningTransaction } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import type { LearningContext } from '@/types/context';
import { loadStudyContent, readStudyRecords } from '@/features/quiz/content';
import {
  buildPlanInput,
  daysUntilExam,
  recommendedMockDates,
  type PlanSettings,
} from './plan-input';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function targetKey(context: LearningContext) {
  return planTargetKeyFor(context);
}

function initialSettings(
  context: LearningContext,
  goal: Awaited<ReturnType<typeof readGoalRow>>,
): PlanSettings {
  const saved = readLocal<{ targetAccuracy?: number }>(targetKey(context));
  return {
    examDate: goal?.examDate ?? null,
    weekdayMinutes: goal?.weekdayMinutes ?? 20,
    weekendMinutes: goal?.weekendMinutes ?? 20,
    studyDays: goal?.studyDays && goal.studyDays.length > 0 ? [...goal.studyDays] : [0, 1, 2, 3, 4, 5, 6],
    targetAccuracy:
      typeof saved?.targetAccuracy === 'number' && saved.targetAccuracy >= 0 && saved.targetAccuracy <= 100
        ? saved.targetAccuracy
        : 70,
  };
}

function readGoalRow(context: LearningContext) {
  return learningTransaction(context, 'r', ['learningGoals'], (db) =>
    db.rows('learningGoals').get(context.examId),
  );
}

function loadPlanData(context: LearningContext) {
  return Promise.all([
    loadStudyContent(context),
    readStudyRecords(context),
    readGoalRow(context),
  ]).then(([content, records, goal]) => {
    const now = Date.now();
    return { content, records, goal, now, today: getDateKey(now, timeZone) };
  });
}

export default function PlanPage() {
  const { context, data, error, reload } = useLearningData(loadPlanData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <PlanView
      key={`${context.mode}:${context.examId}`}
      context={context}
      data={data}
    />
  );
}

function PlanView({
  context,
  data,
}: {
  context: LearningContext;
  data: Awaited<ReturnType<typeof loadPlanData>>;
}) {
  const { content, records, goal, today } = data;
  const certification = usePreferences((state) => state.certification);
  const setCertification = usePreferences((state) => state.setCertification);
  const [initial] = useState(() => initialSettings(context, goal));
  const [settings, setSettings] = useState<PlanSettings>(initial);
  const [plan, setPlan] = useState(() =>
    generateLearningPlan(
      buildPlanInput({ content, records, settings: initial, today }),
    ),
  );
  const [examDate, setExamDate] = useState(initial.examDate ?? '');
  const [weekdayMinutes, setWeekdayMinutes] = useState(String(initial.weekdayMinutes));
  const [weekendMinutes, setWeekendMinutes] = useState(String(initial.weekendMinutes));
  const [targetAccuracy, setTargetAccuracy] = useState(String(initial.targetAccuracy));
  const [studyDays, setStudyDays] = useState<number[]>(initial.studyDays);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [recalculatedAt, setRecalculatedAt] = useState<number | null>(null);

  const input = useMemo(
    () => buildPlanInput({ content, records, settings, today }),
    [content, records, settings, today],
  );
  const remainingDays = daysUntilExam(settings.examDate, today);
  const mockDates = recommendedMockDates(settings, today);
  const mockDateMap = new Map(mockDates.map((item) => [item.dateKey, item.reason]));
  const domainName = (id: string) =>
    content.exam.domains.find((domain) => domain.id === id)?.name ?? id;
  const lessonTitle = (id: string) =>
    content.all.lessons.find((lesson) => lesson.id === id)?.title ?? id;
  const weeks: (typeof plan.days)[] = [];
  for (let index = 0; index < plan.days.length; index += 7) {
    weeks.push(plan.days.slice(index, index + 7));
  }
  const totalPractice = plan.days.reduce(
    (sum, day) => sum + day.practice.reduce((daySum, item) => daySum + item.questions, 0),
    0,
  );
  const totalReview = plan.days.reduce((sum, day) => sum + day.reviewIds.length, 0);
  const activeDays = plan.days.filter((day) => day.capacityMinutes > 0);
  const recommendedPerDay = activeDays.length ? Math.round(totalPractice / activeDays.length) : 0;
  const capacityDays = plan.days.filter((day) => day.capacityMinutes > 0).length;
  const dueToday = input.reviews.filter((review) => review.dueDate <= today).length;
  const weakDomains = input.domains
    .filter(
      (domain) =>
        domain.mastery !== null && domain.mastery < settings.targetAccuracy / 100,
    )
    .sort((a, b) => (a.mastery ?? 0) - (b.mastery ?? 0));
  const untouchedDomains = input.domains
    .filter((domain) => domain.mastery === null && domain.remainingQuestions > 0)
    .sort((a, b) => b.remainingQuestions - a.remainingQuestions);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    const weekdayValue = Number(weekdayMinutes);
    const weekendValue = Number(weekendMinutes);
    const targetValue = Number(targetAccuracy);
    if (
      weekdayMinutes.trim() === '' ||
      !Number.isInteger(weekdayValue) ||
      weekdayValue < 0 ||
      weekdayValue > 1440 ||
      weekendMinutes.trim() === '' ||
      !Number.isInteger(weekendValue) ||
      weekendValue < 0 ||
      weekendValue > 1440
    ) {
      setErrorMessage('確保時間は0から1440までの整数（分）で入力してください。');
      return;
    }
    if (weekdayValue + weekendValue <= 0) {
      setErrorMessage('平日または休日の確保時間を1分以上にしてください。');
      return;
    }
    if (!Number.isInteger(targetValue) || targetValue < 0 || targetValue > 100) {
      setErrorMessage('目標正答率は0から100までの整数（%）で入力してください。');
      return;
    }
    if (studyDays.length === 0) {
      setErrorMessage('学習する曜日を1日以上選んでください。');
      return;
    }
    if (examDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate) || Number.isNaN(Date.parse(`${examDate}T00:00:00Z`))) {
        setErrorMessage('受験予定日は日付で入力してください。');
        return;
      }
      if (examDate < today) {
        setErrorMessage(`受験予定日は今日（${today}）以降の日付にしてください。`);
        return;
      }
    }
    const next: PlanSettings = {
      examDate: examDate || null,
      weekdayMinutes: weekdayValue,
      weekendMinutes: weekendValue,
      studyDays: [...new Set(studyDays)].sort((a, b) => a - b),
      targetAccuracy: targetValue,
    };
    setBusy(true);
    try {
      await learningTransaction(context, 'rw', ['learningGoals'], async (db) => {
        await db.rows('learningGoals').put(
          rowSchemas.learningGoals.parse({
            id: context.examId,
            examId: context.examId,
            examDate: next.examDate,
            weekdayMinutes: next.weekdayMinutes,
            weekendMinutes: next.weekendMinutes,
            studyDays: next.studyDays,
            updatedAt: Date.now(),
          }),
        );
      });
      if (!writeLocal(targetKey(context), { targetAccuracy: next.targetAccuracy })) {
        throw new Error('Could not save target accuracy');
      }
      setSettings(next);
      setPlan(generateLearningPlan(buildPlanInput({ content, records, settings: next, today })));
      setRecalculatedAt(null);
      toast({ title: '学習計画を更新しました' });
    } catch (error) {
      console.error(error);
      setErrorMessage('学習計画を保存できませんでした。ブラウザの保存容量を確認してください。');
    } finally {
      setBusy(false);
    }
  };

  const recalculate = () => {
    const next = recalculateLearningPlan(
      plan,
      buildPlanInput({ content, records, settings, today }),
    );
    setPlan(next);
    setRecalculatedAt(Date.now());
    toast({
      title: '計画を再計算しました',
      description: '今日以降の予定を、いまの学習状況に合わせて作り直しました。',
    });
  };

  return (
    <>
      <PageHeader
        title="学習計画"
        description="受験予定日と確保時間から、日ごとの演習・復習・レッスンの目安を作ります。計画は目安で、達成を保証するものではありません。"
        meta={
          <span className="tnum font-mono text-sm text-muted">{content.exam.code}</span>
        }
        actions={
          <>
            <Button onClick={recalculate}>
              <RefreshCw aria-hidden className="size-4" />
              実績で再計算
            </Button>
            <Link to="/calendar" className={buttonStyles()}>
              <CalendarDays aria-hidden className="size-4" />
              学習カレンダー
            </Link>
          </>
        }
      />

      {recalculatedAt && (
        <StatusNotice tone="info" title="計画を再計算しました" live>
          {new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(recalculatedAt)} に、現在の進捗と復習期限から作り直しました。フォームの内容を変えた場合は「計画を保存して更新」を押してください。
        </StatusNotice>
      )}

      {!settings.examDate && (
        <StatusNotice tone="info" title="受験予定日は未設定でも学習できます">
          受験予定日を設定すると、試験日までの残り日数に合わせた計画と直前の重点項目を表示します。未設定の間は、今日から1週間分の目安を表示しています。
        </StatusNotice>
      )}

      <form onSubmit={submit} className="flex flex-col gap-6">
        <Panel title="計画条件">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="目標資格">
              {(control) => (
                <Select
                  value={certification}
                  onValueChange={(value) => setCertification(value as CertificationCode)}
                >
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CERTIFICATIONS.map((item) => (
                      <SelectItem key={item.code} value={item.code} description={item.name}>
                        {item.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="受験予定日（任意）" hint={`今日: ${today}`}>
              {(control) => (
                <Input
                  {...control}
                  type="date"
                  min={today}
                  value={examDate}
                  onChange={(event) => setExamDate(event.target.value)}
                />
              )}
            </Field>
            <Field label="目標正答率（%）" hint="苦手判定と重点項目の目安に使います。">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={targetAccuracy}
                  onChange={(event) => setTargetAccuracy(event.target.value)}
                />
              )}
            </Field>
            <Field label="平日の確保時間（分）">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1440}
                  value={weekdayMinutes}
                  onChange={(event) => setWeekdayMinutes(event.target.value)}
                />
              )}
            </Field>
            <Field label="休日の確保時間（分）">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1440}
                  value={weekendMinutes}
                  onChange={(event) => setWeekendMinutes(event.target.value)}
                />
              )}
            </Field>
          </div>
          <fieldset className="mt-4 flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">学習する曜日</legend>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4 lg:grid-cols-7">
              {WEEKDAYS.map((label, day) => (
                <Checkbox
                  key={label}
                  label={`${label}曜日`}
                  checked={studyDays.includes(day)}
                  onCheckedChange={(checked) =>
                    setStudyDays((current) => {
                      const next = checked ? [...current, day] : current.filter((value) => value !== day);
                      return [...new Set(next)].sort((a, b) => a - b);
                    })
                  }
                />
              ))}
            </div>
          </fieldset>
          {errorMessage && (
            <div className="mt-4">
              <StatusNotice tone="error" title="入力内容を確認してください" live>
                {errorMessage}
              </StatusNotice>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={busy}>
              計画を保存して更新
            </Button>
            <p className="text-xs text-muted">
              入力内容はこの端末に保存します。資格を切り替えると、その資格の目標を読み込みます。
            </p>
          </div>
        </Panel>
      </form>

      <MetricList className="sm:grid-cols-2 lg:grid-cols-5">
        <MetricBlock
          label="受験まで"
          value={remainingDays === null ? '未設定' : remainingDays < 0 ? '経過' : remainingDays}
          unit={remainingDays !== null && remainingDays >= 0 ? '日' : undefined}
          note={settings.examDate ?? '受験予定日なし'}
        />
        <MetricBlock label="計画日数" value={plan.days.length} unit="日" note={`学習日 ${capacityDays}日`} />
        <MetricBlock
          label="1日推奨問題数"
          value={recommendedPerDay}
          unit="問"
          note="新規演習の平均（1問2分換算）"
        />
        <MetricBlock label="新規演習の合計" value={totalPractice} unit="問" note="計画期間内" />
        <MetricBlock label="復習の予定" value={totalReview} unit="問" note={`今日が期限 ${dueToday}問`} />
      </MetricList>

      {plan.warning && (
        <StatusNotice
          tone="warning"
          title="確保時間だけでは計画が終わりません"
          action={
            <Button onClick={recalculate}>
              <RefreshCw aria-hidden className="size-4" />
              再計算する
            </Button>
          }
        >
          <p>{plan.warning}</p>
          <p className="tnum font-mono">
            必要時間の目安 {plan.requiredMinutes}分 / 確保可能 {plan.capacityMinutes}分 / 不足 {plan.gapMinutes}分
          </p>
          <p>
            平日・休日の確保時間を増やすか、学習する曜日を見直してください。目標正答率は{settings.targetAccuracy}%です。
          </p>
        </StatusNotice>
      )}

      {!plan.warning && plan.days.length > 0 && (
        <StatusNotice tone="success" title="確保時間の範囲に収まっています">
          <span className="tnum font-mono">
            必要時間の目安 {plan.requiredMinutes}分 / 確保可能 {plan.capacityMinutes}分
          </span>
        </StatusNotice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="模試の推奨日">
          {mockDates.length === 0 ? (
            <p className="text-sm text-muted">受験予定日を設定すると、模試を受ける目安の日を表示します。</p>
          ) : (
            <>
              <p className="text-sm text-muted">
                公式形式模試（{content.exam.questionCount}問・{content.exam.durationMinutes}分）を受ける目安です。模試は CloudDrill 独自評価で、公式の換算スコアではありません。
              </p>
              <ul className="mt-3 divide-y">
                {mockDates.map((item) => (
                  <li key={item.dateKey} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning">推奨日</Badge>
                      <span className="tnum font-mono font-semibold">{item.dateKey}（{WEEKDAYS[weekday(item.dateKey)]}）</span>
                    </span>
                    <span className="text-xs text-muted">{item.reason}</span>
                  </li>
                ))}
              </ul>
              <Link to="/exams" className={buttonStyles({ className: 'mt-3' })}>
                <Play aria-hidden className="size-4" />
                模擬試験へ
              </Link>
            </>
          )}
        </Panel>

        <Panel title="直前の重点項目">
          <ul className="list-disc space-y-2 pl-6 text-sm">
            {weakDomains.length > 0 ? (
              <li>
                目標正答率{settings.targetAccuracy}%を下回る分野: {weakDomains.map((domain) => `${domainName(domain.id)}（${Math.round((domain.mastery ?? 0) * 100)}%）`).join('、')}
              </li>
            ) : (
              <li>目標正答率を下回る記録のある分野は今のところありません。</li>
            )}
            {untouchedDomains.length > 0 && (
              <li>
                未着手の問題がある分野: {untouchedDomains.slice(0, 4).map((domain) => `${domainName(domain.id)}（残り${domain.remainingQuestions}問）`).join('、')}
              </li>
            )}
            <li>
              復習待ち: 期限到来 {dueToday}問 / 計画期間内の復習 {totalReview}問（1日30問を目安に持ち越しあり）
            </li>
            <li>未読レッスン: {(input.lessons ?? []).length}本</li>
            <li>
              受験直前は新しい問題を増やしすぎず、誤答の復習と模試の見直しを中心にしてください。気になる分野は
              <Link to="/analytics" className="inline-flex min-h-11 items-center text-accent underline">
                弱点分析
              </Link>
              から対策へ進めます。
            </li>
          </ul>
        </Panel>
      </div>

      <section aria-labelledby="daily-plan" className="flex flex-col gap-3">
        <h2 id="daily-plan" className="text-xl">
          日ごとの計画
        </h2>
        {content.verified.questions.length === 0 && (
          <StatusNotice tone="info" title="監修済みの問題がまだありません">
            演習の予定は、監修済みの問題が追加されると自動で配分されます。それまでは復習とレッスンの予定を表示します。
          </StatusNotice>
        )}
        {plan.days.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="計画を作成できる学習日がありません"
            description="受験予定日が今日以前になっています。受験予定日を明日以降に設定するか、受験予定日を空にして通常の学習を行ってください。"
            action={
              <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
                <Target aria-hidden className="size-4" />
                問題演習へ
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {weeks.map((week, weekIndex) => {
              const first = week[0]!;
              const last = week[week.length - 1]!;
              return (
                <details
                  key={first.dateKey}
                  open={weekIndex === 0}
                  className="rounded-md border bg-surface"
                >
                  <summary className="flex min-h-11 flex-wrap items-center gap-2 px-4 py-2 text-sm font-semibold">
                    第{weekIndex + 1}週
                    <span className="tnum font-mono text-xs font-normal text-muted">
                      {first.dateKey} 〜 {last.dateKey}
                    </span>
                  </summary>
                  <ol className="divide-y border-t">
                    {week.map((day) => {
                      const practiceTotal = day.practice.reduce((sum, item) => sum + item.questions, 0);
                      const mockReason = mockDateMap.get(day.dateKey);
                      return (
                        <li key={day.dateKey} className="flex flex-col gap-2 p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tnum font-mono text-sm font-semibold">
                              {day.dateKey}（{WEEKDAYS[weekday(day.dateKey)]}）
                            </span>
                            <Badge tone={day.capacityMinutes === 0 ? 'neutral' : 'accent'}>
                              確保 {day.capacityMinutes}分 / 予定 {day.plannedMinutes}分
                            </Badge>
                            {day.capacityMinutes === 0 && <Badge tone="neutral">学習しない日</Badge>}
                            {mockReason && <Badge tone="warning">模試推奨日</Badge>}
                          </div>
                          {mockReason && <p className="text-xs text-muted">模試の目安: {mockReason}</p>}
                          {day.capacityMinutes > 0 && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                              <span>復習 {day.reviewIds.length}問</span>
                              <span>
                                新規演習 {practiceTotal}問
                                {day.practice.length > 0 && (
                                  <span className="text-muted">
                                    （{day.practice.map((item) => `${domainName(item.domainId)} ${item.questions}問`).join('、')}）
                                  </span>
                                )}
                              </span>
                              {day.lessonIds.length > 0 && (
                                <span>
                                  レッスン:
                                  {day.lessonIds.map((id, index) => (
                                    <span key={id}>
                                      {index > 0 && '、'}
                                      <Link to={`/lessons/${id}`} className="inline-flex min-h-11 items-center text-accent underline">
                                        {lessonTitle(id)}
                                      </Link>
                                    </span>
                                  ))}
                                </span>
                              )}
                              {day.mockIds.length > 0 && <span>模試 {day.mockIds.length}回</span>}
                            </div>
                          )}
                          {day.capacityMinutes > 0 &&
                            day.reviewIds.length === 0 &&
                            practiceTotal === 0 &&
                            day.lessonIds.length === 0 &&
                            day.mockIds.length === 0 && (
                              <p className="text-xs text-muted">
                                この日の予定はありません。苦手分野の復習や弱点分析を確認できます。
                              </p>
                            )}
                          {day.capacityMinutes > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {practiceTotal > 0 && (
                                <Link to="/practice" className={buttonStyles({ size: 'sm' })}>
                                  <Play aria-hidden className="size-4" />
                                  演習を始める
                                </Link>
                              )}
                              {day.reviewIds.length > 0 && (
                                <Link to="/review" className={buttonStyles({ size: 'sm' })}>
                                  <Check aria-hidden className="size-4" />
                                  復習キューへ
                                </Link>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </details>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <Link to="/stats" className={buttonStyles()}>
          学習統計を見る
        </Link>
        <Link to="/analytics" className={buttonStyles()}>
          弱点分析を見る
        </Link>
        <Link to="/settings" className={buttonStyles()}>
          目標時間を設定で変える
        </Link>
      </div>
    </>
  );
}
