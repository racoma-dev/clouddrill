import { BookOpen, Database, ExternalLink, HelpCircle, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { buttonStyles } from '@/components/ui/button-styles';
import { Panel } from '@/components/ui/panel';

const faqs = [
  {
    q: 'ログインやアカウント作成は必要ですか？',
    a: '不要です。CloudDrill はアカウントを持たず、学習データはこの端末のブラウザ内（設定は localStorage、学習履歴は IndexedDB）だけに保存します。個人名やメールアドレスも入力しません。',
  },
  {
    q: '別の端末やブラウザに学習データを引き継げますか？',
    a: '自動の同期はありません。データ管理画面から JSON バックアップを書き出し、引き継ぎ先の通常モードでインポートしてください。デモ用のバックアップは通常モードへインポートできません。',
  },
  {
    q: '学習データはどこに保存され、いつ消えますか？',
    a: 'このブラウザ内にだけ保存されます。ブラウザの閲覧データ削除、プライベートウィンドウの終了、端末の変更や故障で失われることがあります。定期的に JSON バックアップを書き出してください。',
  },
  {
    q: '問題は AWS 公式の問題ですか？',
    a: 'いいえ。掲載している問題・解説はすべて CloudDrill が独自に作成したもので、AWS 公式試験の問題・過去問ではありません。出典とレビュー状態を確認し、技術監修が済んだ verified の教材だけを通常の演習・模試・統計に使います。',
  },
  {
    q: '正答率は公式試験のスコアに換算できますか？',
    a: 'できません。演習・模試・統計の正答率は CloudDrill 独自評価の参考値です。公式試験の換算スコア（1000点満点）や合否を予測・保証するものではありません。',
  },
  {
    q: '学習時間はどうやって数えていますか？',
    a: '画面が表示されていて操作がある間だけを学習時間として数えます。60秒以上操作がない時間は区切り、タブが非表示の間の時間は含めません。このルールで放置時間を除いて集計します。',
  },
  {
    q: '復習の間隔はどう決まりますか？',
    a: '回答の正誤と4段階の自己評価（もう一度・難しい・できた・簡単）から、次に解く時期を計算する独自の簡易ルールです。1日あたり最大30問を目安にし、超えた分は持ち越されます。記憶の定着率を科学的に予測するものではありません。',
  },
  {
    q: 'デモモードのデータは通常の記録と混ざりますか？',
    a: '混ざりません。デモ用の設定と学習データは、通常モードとは別の保存領域（別DB・別キー）に保存されます。デモ中の成績・履歴はサンプルで、通常の統計やエクスポートには含まれません。',
  },
  {
    q: '文字サイズやテーマを変えられますか？',
    a: '設定画面で、テーマ（システム・ライト・ダーク）、文字サイズ（標準・大きめ・特大）、動きの軽減、ゲーミフィケーション演出のオン・オフを変更できます。文字サイズは本文・見出し・入力欄に反映されます。',
  },
  {
    q: 'すべてのデータを消すには？',
    a: '設定のデータ管理画面から、資格ごとの初期化またはすべての学習データの初期化を実行できます。どちらも確認ダイアログがあり、元に戻せません。必要なら先に JSON バックアップを書き出してください。',
  },
];

export default function HelpPage() {
  return (
    <>
      <PageHeader
        title="ヘルプ・出典・免責"
        description="CloudDrill の使い方、復習の仕組み、模試の採点、オフライン利用、出典と免責をまとめています。"
        meta={
          <span className="inline-flex items-center gap-1 text-sm text-muted">
            <HelpCircle aria-hidden className="size-4" />
            試験仕様の基準日: 2026-12-29
          </span>
        }
        actions={
          <>
            <Link to="/references" className={buttonStyles()}>
              <BookOpen aria-hidden className="size-4" />
              参考資料
            </Link>
            <Link to="/settings/data" className={buttonStyles()}>
              <Database aria-hidden className="size-4" />
              データ管理
            </Link>
          </>
        }
      />

      <Panel title="学習の進め方">
        <ol className="list-decimal space-y-2 pl-6 text-sm">
          <li>
            <Link to="/start" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              学習の目標
            </Link>
            で対象資格（CLF-C02 / SAA-C03）、受験予定日、1日の目標時間を決めます。あとから設定で変更できます。
          </li>
          <li>
            <Link to="/practice" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              問題演習
            </Link>
            で分野・サービス・苦手問題などを選んで解きます。回答後は4段階で自己評価を付けられます。
          </li>
          <li>
            <Link to="/review" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              復習
            </Link>
            で期限が来た問題や間違えた問題を解き直します。1日30問を目安に、持ち越しも確認できます。
          </li>
          <li>
            <Link to="/analytics" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              弱点分析
            </Link>
            と
            <Link to="/stats" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              学習統計
            </Link>
            で分野・サービス別の傾向と学習時間の推移を確認します。
          </li>
          <li>
            <Link to="/exams" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              模擬試験
            </Link>
            で時間配分を確かめ、結果から誤答を復習します。
          </li>
          <li>
            <Link to="/plan" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              学習計画
            </Link>
            と
            <Link to="/calendar" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
              学習カレンダー
            </Link>
            で日々のペースを調整します。
          </li>
        </ol>
      </Panel>

      <Panel title="復習（間隔反復）の仕組み">
        <div className="flex max-w-[40em] flex-col gap-3 text-sm">
          <p>
            間違えた問題や、自己評価で「もう一度」「難しい」を選んだ問題は、復習キューに登録されます。次に解く時期は、回答の正誤と4段階の自己評価から計算します。
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>「もう一度」は翌日（短時間に2回続けた場合は10分後を目安）に戻します。</li>
            <li>「難しい」は現在の間隔を維持し、初回は翌日です。</li>
            <li>「できた」「簡単」は正解を重ねるほど間隔を延ばし、上限は180日です。</li>
            <li>1日あたりの目安は30問です。上限を超える分は持ち越しとして残り、必要なら追加で解けます。</li>
            <li>問題の克服状況は、誤答で「未克服」、連続2回正解で「克服」を目安に更新されます。</li>
          </ul>
          <p className="text-xs text-muted">
            この間隔は学習の優先順位を付けるための目安であり、記憶の定着率や忘却曲線を科学的に予測・保証するものではありません。
          </p>
        </div>
      </Panel>

      <Panel title="模擬試験の採点と公式換算スコアの違い">
        <p className="mb-3 max-w-[40em] text-sm">
          模擬試験は「独自作成・非公式」です。CloudDrill の採点結果は独自評価であり、公式試験の換算スコアや合否判定ではありません。
        </p>
        <div role="region" aria-label="公式試験と模擬試験の比較（横にスクロールできます）" tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <caption className="sr-only">公式試験と CloudDrill 模擬試験の違い</caption>
            <thead>
              <tr className="border-b bg-subtle text-left">
                <th scope="col" className="p-3 font-semibold">項目</th>
                <th scope="col" className="p-3 font-semibold">AWS 公式試験（CLF-C02 / SAA-C03）</th>
                <th scope="col" className="p-3 font-semibold">CloudDrill 模擬試験</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['問題数', '65問（採点50問・非採点15問）', '65問（採点対象50問・非採点15問として内部処理）'],
                ['試験時間', 'CLF-C02 90分 / SAA-C03 130分', 'CLF-C02 90分 / SAA-C03 130分（公式形式の場合）'],
                ['評価方法', '100〜1000点の換算スコアで合否を判定', '正答率ベースの CloudDrill 独自評価。換算スコアなし'],
                ['合格基準', 'CLF-C02 700 / SAA-C03 720（公式の最低換算スコア）', '合否判定なし。合格見込み・合格確率も表示しない'],
                ['問題の出典', 'AWS 公式試験', 'すべて CloudDrill が独自に作成した問題'],
              ].map(([item, official, app]) => (
                <tr key={item} className="border-b last:border-b-0">
                  <th scope="row" className="p-3 text-left align-top font-semibold">{item}</th>
                  <td className="p-3 align-top">{official}</td>
                  <td className="p-3 align-top">{app}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          試験仕様は 2026-12-29 時点で公式試験ガイドを確認したものです。問題数・時間・合格基準は変更されることがあるため、最新情報は
          <Link to="/references" className="inline-flex min-h-11 min-w-11 items-center justify-center text-accent underline">
            参考資料
          </Link>
          の公式リンクで確認してください。
        </p>
      </Panel>

      <Panel title="オフライン利用と PWA インストール">
        <div className="flex max-w-[40em] flex-col gap-3 text-sm">
          <p className="flex items-start gap-2">
            <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            一度読み込んだアセットは Service Worker にキャッシュされ、オフラインでも主要機能を利用できます。オフライン時は上部バー下に「オフラインです」の帯を表示します。外部リンクはオフラインでは開けません。
          </p>
          <ol className="list-decimal space-y-1 pl-6">
            <li>インターネットに接続した状態で CloudDrill をブラウザで開きます。</li>
            <li>Chrome / Edge ではアドレスバーやメニューの「アプリをインストール」を選びます。</li>
            <li>iPhone / iPad の Safari では共有ボタンから「ホーム画面に追加」を選びます。</li>
            <li>ホーム画面のアイコンから起動すると、アプリとして表示され、読み込み済みの教材をオフラインで使えます。</li>
          </ol>
          <p className="text-xs text-muted">
            新しい版があるときは自動で再読み込みせず、画面上のお知らせから「更新する」を選んだときだけ反映します。演習中・模試中は更新を後回しにできます。学習データは端末内のブラウザに保存されるため、アプリを削除してもデータは消えず、ブラウザのデータ削除で消えます。
          </p>
        </div>
      </Panel>

      <Panel title="よくある質問">
        <div className="flex flex-col divide-y">
          {faqs.map((faq) => (
            <details key={faq.q} className="text-sm">
              <summary className="flex min-h-11 items-center py-2 font-semibold">{faq.q}</summary>
              <p className="max-w-[40em] pb-3 text-muted">{faq.a}</p>
            </details>
          ))}
        </div>
      </Panel>

      <Panel title="データ保存と移行">
        <div className="flex max-w-[40em] flex-col gap-3 text-sm">
          <p>
            学習データはこのブラウザ内の IndexedDB、表示・文字サイズなどの設定は localStorage に保存します。クラウド同期や外部送信はありません。ブラウザのデータ削除、端末変更、故障で失われる可能性があるため、データ管理画面から定期的に JSON バックアップを書き出してください。
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/settings/data" className={buttonStyles()}>
              <Database aria-hidden className="size-4" />
              データ管理を開く
            </Link>
            <Link to="/welcome" className={buttonStyles()}>
              ようこそ画面
            </Link>
          </div>
        </div>
      </Panel>

      <Panel title="出典・ライセンス・免責">
        <div className="flex max-w-[46em] flex-col gap-3 text-sm">
          <p>
            CloudDrill は個人・学習目的の非公式学習ツールであり、Amazon Web Services, Inc. またはその関連会社と提携、後援、承認されていません。
          </p>
          <p className="max-w-[34em]">
            AWS、Amazon Web Services、AWS Certified および関連する名称・ロゴは、Amazon.com, Inc. またはその関連会社の商標です。
          </p>
          <p>
            掲載している問題・解説はすべて CloudDrill が独自に作成したものであり、AWS 公式試験の問題・過去問ではありません。
          </p>
          <p>
            CloudDrill の正答率・独自評価は学習の参考値であり、公式試験の換算スコアや合否を予測・保証するものではありません。
          </p>
          <p>
            試験仕様は 2026-12-29 時点で公式試験ガイドを確認したものです。最新情報は AWS 公式サイトを確認してください。
          </p>
          <p className="text-xs text-muted">
            教材の情報源は公式試験ガイド、AWS 公式ドキュメント、AWS Well-Architected Framework などを優先し、出典 URL・取得日・対象資格を記録しています。料金・仕様は変更されるため、必ず公式情報を確認してください。教材の状態（draft / reviewed / verified / needs_revision / archived）とレビュー記録に従い、verified のみを通常の学習に表示します。
          </p>
          <section aria-labelledby="oss-licenses">
            <h3 id="oss-licenses" className="text-base">
              OSS ライセンス
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-6 text-xs text-muted">
              <li>React / React Router / Vite / Tailwind CSS / Radix UI / Recharts / Zod: MIT License</li>
              <li>Dexie: Apache License 2.0</li>
              <li>Lucide: ISC License</li>
              <li>Inter Variable / JetBrains Mono Variable: SIL Open Font License 1.1</li>
            </ul>
          </section>
          <section aria-labelledby="release-history">
            <h3 id="release-history" className="text-base">
              更新履歴
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-6 text-xs text-muted">
              <li>アプリ v0.1.0: 学習管理・分析・復習・実績・ノート・設定・データ管理・ヘルプを実装</li>
              <li>2026-12-29: 試験仕様（CLF-C02 / SAA-C03）を公式試験ガイドで確認</li>
            </ul>
          </section>
          <Link to="/references" className={buttonStyles({ className: 'self-start' })}>
            <ExternalLink aria-hidden className="size-4" />
            公式の参考資料を見る
          </Link>
        </div>
      </Panel>

      <StatusNotice tone="info" title="困ったときは">
        画面を表示できない場合は再読み込みしてください。それでも直らない場合は、ブラウザの保存領域が使えない可能性があります。プライベートウィンドウを閉じて通常のウィンドウで開き直すか、データ管理画面でバックアップを確認してください。
      </StatusNotice>
    </>
  );
}
