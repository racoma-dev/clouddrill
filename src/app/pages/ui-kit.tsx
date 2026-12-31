import { Inbox } from 'lucide-react';
import { useState } from 'react';
import { AnswerChoice } from '@/components/shared/answer-choice';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { SelfRating, type SelfRatingValue } from '@/components/shared/self-rating';
import { StatusNotice } from '@/components/shared/status-notice';
import * as ui from '@/components/ui';

/** 開発時だけ使う部品の一覧。表示とキーボード操作の確認用で、本番ビルドには含めない。 */
export default function UiKitPage() {
  const [choice, setChoice] = useState('a');
  const [answered, setAnswered] = useState(false);
  const [rating, setRating] = useState<SelfRatingValue>();
  return (
    <>
      <PageHeader
        title="UI部品一覧"
        description="開発時の表示確認用です。"
        actions={<ui.Button variant="primary">主な操作</ui.Button>}
      />
      <MetricList>
        <MetricBlock label="正答率" value="72" unit="%" />
        <MetricBlock label="解いた問題" value="1,248" unit="問" />
        <MetricBlock label="連続学習" value="9" unit="日" />
        <MetricBlock label="残り時間" value="64:09" />
      </MetricList>
      <ui.Panel title="ボタンと状態">
        <div className="flex flex-wrap items-center gap-2">
          <ui.Button variant="primary">開始する</ui.Button>
          <ui.Button>中断する</ui.Button>
          <ui.Button variant="ghost">後で</ui.Button>
          <ui.Button variant="danger">記録を削除</ui.Button>
          <ui.Button size="sm">小</ui.Button>
          <ui.Button disabled>無効</ui.Button>
          <ui.Button loading>保存中</ui.Button>
          <ui.Badge>未着手</ui.Badge>
          <ui.Badge tone="accent" mono>
            S3
          </ui.Badge>
          <ui.Badge tone="success">定着</ui.Badge>
          <ui.Badge tone="warning">要復習</ui.Badge>
          <ui.Badge tone="error">苦手</ui.Badge>
          <ui.Tooltip content="補足の説明">
            <ui.Button variant="ghost">ヒント</ui.Button>
          </ui.Tooltip>
          <ui.Button
            onClick={() =>
              ui.toast({ title: '保存しました', description: '学習記録を更新', tone: 'success' })
            }
          >
            通知を出す
          </ui.Button>
          <ui.Dialog>
            <ui.DialogTrigger className={ui.buttonStyles()}>ダイアログ</ui.DialogTrigger>
            <ui.DialogContent
              title="試験を終了しますか"
              description="未回答の問題は不正解になります。"
              footer={
                <ui.DialogClose className={ui.buttonStyles({ variant: 'primary' })}>
                  終了する
                </ui.DialogClose>
              }
            />
          </ui.Dialog>
          <ui.Drawer>
            <ui.DrawerTrigger className={ui.buttonStyles()}>ドロワー</ui.DrawerTrigger>
            <ui.DrawerContent title="問題一覧">内容</ui.DrawerContent>
          </ui.Drawer>
        </div>
      </ui.Panel>
      <ui.Panel title="入力">
        <div className="grid gap-4 sm:grid-cols-2">
          <ui.Field label="目標日" hint="後から変えられます">
            {(control) => <ui.Input type="date" {...control} />}
          </ui.Field>
          <ui.Field label="1日の問題数" error="1以上を入力してください">
            {(control) => <ui.Input inputMode="numeric" defaultValue="0" {...control} />}
          </ui.Field>
          <ui.Field label="出題分野">
            {(control) => (
              <ui.Select defaultValue="all">
                <ui.SelectTrigger {...control}>
                  <ui.SelectValue />
                </ui.SelectTrigger>
                <ui.SelectContent>
                  <ui.SelectItem value="all">すべて</ui.SelectItem>
                  <ui.SelectItem value="security">セキュリティ</ui.SelectItem>
                </ui.SelectContent>
              </ui.Select>
            )}
          </ui.Field>
          <ui.Switch label="動きを減らす" description="画面の動きを止めます" />
          <ui.RadioGroup defaultValue="10" aria-label="問題数">
            <ui.RadioItem value="10" label="10問" />
            <ui.RadioItem value="20" label="20問" />
          </ui.RadioGroup>
          <ui.Checkbox label="間違えた問題だけ" />
          <ui.Progress label="学習の進捗" value={42} showValue />
          <ui.Skeleton className="h-11" />
        </div>
      </ui.Panel>
      <ui.Tabs defaultValue="question">
        <ui.TabsList aria-label="表示の切り替え">
          <ui.TabsTrigger value="question">問題</ui.TabsTrigger>
          <ui.TabsTrigger value="notes">メモ</ui.TabsTrigger>
        </ui.TabsList>
        <ui.TabsContent value="question">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-3">静的ファイルの保存に適したサービスはどれですか。</legend>
            {[
              ['a', 'A', 'Amazon S3', 'オブジェクトストレージで、静的ファイルの配信に向きます。'],
              ['b', 'B', 'Amazon EBS', 'EC2に接続するブロックストレージです。'],
            ].map(([value = '', marker = '', label, explanation]) => (
              <AnswerChoice
                key={value}
                type="radio"
                name="demo"
                value={value}
                marker={marker}
                checked={choice === value}
                onChange={() => setChoice(value)}
                result={
                  answered
                    ? value === 'a'
                      ? choice === 'a'
                        ? 'correct'
                        : 'missed'
                      : choice === value
                        ? 'incorrect'
                        : undefined
                    : undefined
                }
                explanation={answered ? explanation : undefined}
              >
                {label}
              </AnswerChoice>
            ))}
          </fieldset>
          <div className="mt-4 flex flex-col gap-4">
            <ui.Button variant="primary" onClick={() => setAnswered((value) => !value)}>
              {answered ? 'やり直す' : '回答する'}
            </ui.Button>
            {answered && <SelfRating value={rating} onChange={setRating} />}
          </div>
        </ui.TabsContent>
        <ui.TabsContent value="notes">
          <ui.Textarea aria-label="メモ" />
        </ui.TabsContent>
      </ui.Tabs>
      <StatusNotice tone="info" title="お知らせ">
        模擬試験は中断して再開できます。
      </StatusNotice>
      <StatusNotice tone="success" title="保存しました" />
      <StatusNotice tone="warning" title="残り5分です" />
      <StatusNotice tone="error" title="読み込みに失敗しました">
        もう一度お試しください。
      </StatusNotice>
      <ui.EmptyState icon={Inbox} title="復習する問題はありません" />
    </>
  );
}
