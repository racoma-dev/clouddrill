import {
  BookOpen,
  Database,
  FlaskConical,
  HelpCircle,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Sun,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, timeZone } from '@/app/learning';
import {
  CERTIFICATIONS,
  usePreferences,
  type CertificationCode,
  type FontScale,
  type ThemePreference,
} from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { RadioGroup, RadioItem, Checkbox } from '@/components/ui/choice';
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
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast-store';
import { getDateKey } from '@/domain/scheduling';
import { learningTransaction } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import type { LearningContext } from '@/types/context';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function loadSettingsData(context: LearningContext) {
  return learningTransaction(context, 'r', ['learningGoals'], (db) =>
    db.rows('learningGoals').get(context.examId),
  ).then((goal) => ({ goal, today: getDateKey(Date.now(), timeZone) }));
}

export default function SettingsPage() {
  const { context, data, error, reload } = useLearningData(loadSettingsData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <SettingsView
      key={`${context.mode}:${context.examId}`}
      context={context}
      goal={data.goal}
      today={data.today}
    />
  );
}

function SettingsView({
  context,
  goal,
  today,
}: {
  context: LearningContext;
  goal: Awaited<ReturnType<typeof loadSettingsData>>['goal'];
  today: string;
}) {
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const reduceMotion = usePreferences((state) => state.reduceMotion);
  const setReduceMotion = usePreferences((state) => state.setReduceMotion);
  const fontScale = usePreferences((state) => state.fontScale);
  const setFontScale = usePreferences((state) => state.setFontScale);
  const gamification = usePreferences((state) => state.gamification);
  const setGamification = usePreferences((state) => state.setGamification);
  const certification = usePreferences((state) => state.certification);
  const setCertification = usePreferences((state) => state.setCertification);
  const profile = usePreferences((state) => state.profile);
  const setProfile = usePreferences((state) => state.setProfile);

  const [examDate, setExamDate] = useState(goal?.examDate ?? '');
  const [weekdayMinutes, setWeekdayMinutes] = useState(String(goal?.weekdayMinutes ?? 20));
  const [weekendMinutes, setWeekendMinutes] = useState(String(goal?.weekendMinutes ?? 20));
  const [studyDays, setStudyDays] = useState<number[]>(
    goal?.studyDays && goal.studyDays.length > 0 ? [...goal.studyDays] : [0, 1, 2, 3, 4, 5, 6],
  );
  const [dailyQuestions, setDailyQuestions] = useState(String(profile.dailyQuestions));
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [saved, setSaved] = useState(false);

  const saveLearningSettings = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    setSaved(false);
    const weekdayValue = Number(weekdayMinutes);
    const weekendValue = Number(weekendMinutes);
    const questionsValue = Number(dailyQuestions);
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
      setErrorMessage('平日または休日の目標時間を1分以上にしてください。');
      return;
    }
    if (!Number.isInteger(questionsValue) || questionsValue < 1 || questionsValue > 200) {
      setErrorMessage('1日の目標問題数は1から200までの整数で入力してください。');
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
    setBusy(true);
    try {
      await learningTransaction(context, 'rw', ['learningGoals'], async (db) => {
        await db.rows('learningGoals').put(
          rowSchemas.learningGoals.parse({
            id: context.examId,
            examId: context.examId,
            examDate: examDate || null,
            weekdayMinutes: weekdayValue,
            weekendMinutes: weekendValue,
            studyDays: [...new Set(studyDays)].sort((a, b) => a - b),
            updatedAt: Date.now(),
          }),
        );
      });
      setProfile({ dailyQuestions: questionsValue });
      setSaved(true);
      toast({ title: '学習設定を保存しました' });
    } catch (error) {
      console.error(error);
      setErrorMessage('学習設定を保存できませんでした。ブラウザの保存容量を確認してください。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="設定"
        description="学習目標、表示、出題に関わる設定、データ管理への入口をまとめています。変更内容はこの端末に保存されます。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
        actions={
          <>
            <Link to="/settings/data" className={buttonStyles()}>
              <Database aria-hidden className="size-4" />
              データ管理
            </Link>
            <Link to="/help" className={buttonStyles()}>
              <HelpCircle aria-hidden className="size-4" />
              ヘルプ
            </Link>
          </>
        }
      />

      <Panel title="学習設定">
        <form onSubmit={saveLearningSettings} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="目標資格" hint="上部バーの資格切替と同じ設定です。">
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
            <Field label="1日の目標問題数" hint="ダッシュボードの今日の目標に使います。">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={200}
                  value={dailyQuestions}
                  onChange={(event) => setDailyQuestions(event.target.value)}
                />
              )}
            </Field>
            <Field label="平日の目標時間（分）">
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
            <Field label="休日の目標時間（分）">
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
          <fieldset className="flex flex-col gap-2">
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
            <StatusNotice tone="error" title="入力内容を確認してください" live>
              {errorMessage}
            </StatusNotice>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={busy}>
              <Save aria-hidden className="size-4" />
              学習設定を保存
            </Button>
            {saved && (
              <span role="status" className="text-sm text-success-text">
                保存しました
              </span>
            )}
            <Link to="/start" className={buttonStyles({ className: 'whitespace-normal text-left' })}>
              <RotateCcw aria-hidden className="size-4 shrink-0" />
              オンボーディングを再実行（学習データは残ります）
            </Link>
          </div>
        </form>
      </Panel>

      <Panel title="表示設定">
        <div className="flex flex-col gap-6">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">テーマ</legend>
            <RadioGroup
              aria-label="テーマ"
              value={theme}
              onValueChange={(value) => setTheme(value as ThemePreference)}
              className="grid gap-2 sm:grid-cols-3"
            >
              <RadioItem
                value="system"
                label={
                  <span className="flex items-center gap-2">
                    <Monitor aria-hidden className="size-4" />
                    端末の設定に合わせる
                  </span>
                }
              />
              <RadioItem
                value="light"
                label={
                  <span className="flex items-center gap-2">
                    <Sun aria-hidden className="size-4" />
                    ライト
                  </span>
                }
              />
              <RadioItem
                value="dark"
                label={
                  <span className="flex items-center gap-2">
                    <Moon aria-hidden className="size-4" />
                    ダーク
                  </span>
                }
              />
            </RadioGroup>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">文字サイズ</legend>
            <RadioGroup
              aria-label="文字サイズ"
              value={fontScale}
              onValueChange={(value) => setFontScale(value as FontScale)}
              className="grid gap-2 sm:grid-cols-3"
            >
              <RadioItem value="normal" label="標準" />
              <RadioItem value="large" label="大きめ" />
              <RadioItem value="xlarge" label="特大" />
            </RadioGroup>
            <p className="mt-2 text-xs text-muted">
              本文・見出し・入力欄の文字が大きくなります。設定はすぐに全画面へ反映されます。
            </p>
          </fieldset>
          <Switch
            label="動きを軽減する"
            description="画面の切り替えや開閉のアニメーションを実質的に止めます。端末の「視差効果を減らす」設定にも従います。"
            checked={reduceMotion}
            onCheckedChange={setReduceMotion}
          />
          <Switch
            label="ゲーミフィケーション演出"
            description="XPやレベル・バッジ・デイリーミッションを強調して表示します。オフにすると実績画面は落ち着いた控えめな表示になります。"
            checked={gamification}
            onCheckedChange={setGamification}
          />
        </div>
      </Panel>

      <Panel title="データとアプリ">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          {[
            ['保存先', 'この端末', 'ブラウザ内（クラウド同期なし）'],
            ['アプリ', 'v0.1.0', null],
            ['試験仕様の基準日', '2026-12-29', null],
          ].map(([label, value, note]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-mono font-semibold">{value}</dd>
              {note && <dd className="text-xs text-muted">{note}</dd>}
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/settings/data" className={buttonStyles()}>
            <Database aria-hidden className="size-4" />
            データ管理・バックアップ
          </Link>
          <Link to="/demo" className={buttonStyles()}>
            <FlaskConical aria-hidden className="size-4" />
            デモモード
          </Link>
          <Link to="/references" className={buttonStyles()}>
            <BookOpen aria-hidden className="size-4" />
            参考資料
          </Link>
          <Link to="/help" className={buttonStyles()}>
            ヘルプ・免責
          </Link>
        </div>
        <p className="mt-3 text-xs text-muted">
          CloudDrill は非公式の学習ツールです。学習データはブラウザ内だけに保存されるため、ブラウザのデータ削除や端末変更で失われます。定期的にデータ管理画面からバックアップを書き出してください。
        </p>
      </Panel>

      <Panel title="キーボードショートカット">
        <dl className="divide-y text-sm">
          {[
            ['横断検索を開く', ['Ctrl', 'K']],
            ['演習: 選択肢を選ぶ', ['1', '〜', '6']],
            ['演習: 回答を確定・次へ', ['Enter']],
            ['演習: 前の問題・次の問題', ['←', '→']],
            ['演習: ブックマーク', ['B']],
            ['演習: メモ', ['N']],
            ['演習: 後で確認に追加', ['F']],
            ['演習: 中断（メモ表示中は閉じる）', ['Esc']],
            ['単語カード: めくる', ['Space']],
            ['単語カード: 評価（もう一度〜簡単）', ['1', '〜', '4']],
            ['単語カード: 前・次', ['←', '→']],
            ['単語カード: お気に入り', ['F']],
          ].map(([label, keys]) => (
            <div
              key={String(label)}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0"
            >
              <dt className="font-semibold">{label}</dt>
              <dd className="flex flex-wrap items-center gap-1">
                {(keys as string[]).map((key, index) => (
                  <kbd key={`${key}-${index}`} className="rounded-sm border px-1.5 py-0.5 font-mono text-xs">
                    {key}
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          入力欄への文字入力中や日本語入力の変換中、ダイアログ表示中はショートカットを無効にします。ボタンやリンクにフォーカスがあるときの Enter と Space は、その部品の標準操作を優先します。
        </p>
      </Panel>

      {context.mode === 'demo' && (
        <Badge tone="warning" className="whitespace-normal">
          デモモードで表示しています。設定はデモ用の領域に保存されます。
        </Badge>
      )}
    </>
  );
}
