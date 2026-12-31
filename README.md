<img src="assets/icon.svg" width="64" height="64" alt="">

# CloudDrill

**CloudDrill — 理解する。定着する。合格へ近づく。**

AWS 認定資格 **CLF-C02（AWS Certified Cloud Practitioner）** と **SAA-C03（AWS Certified Solutions Architect - Associate）** の学習者向け、**完全無料・ログイン不要・ブラウザ完結型**の学習ワークベンチです。

- サーバー、外部 DB、アカウント、API キー、有料サービス、実行時の外部通信を使わず、静的ファイル（PWA）だけで動作します。
- 学習データは端末内のブラウザ（`IndexedDB` / `localStorage`）のみに保存し、JSON バックアップで手動移行できます。
- 全 601 件のオリジナル教材が、作成 → 一次レビュー → 独立技術監修の 3 者分離を経て `verified`（100%）になっています。
- **非公式・非提携**の個人学習ツールです。AWS 公式問題・過去問の再現ではなく、合格を保証するものでもありません。

**公開状況（2026-12-31）**: [https://racoma-dev.github.io/clouddrill/](https://racoma-dev.github.io/clouddrill/) で公開中です（HTTPS 強制、GitHub Pages）。公開リポジトリは [https://github.com/racoma-dev/clouddrill](https://github.com/racoma-dev/clouddrill)（Public）、デプロイは `.github/workflows/deploy-pages.yml`（GitHub Actions）で行います。独自ドメイン `clouddrill.racoma.dev` は Cloudflare DNS の CNAME 未設定のため未接続です（次の任意設定）。

> **重要（評価について）**  
> 公式試験の換算スコアは CLF-C02 が **700 / 1000**、SAA-C03 が **720 / 1000** です。CloudDrill の正答率・模試結果は **「CloudDrill 独自評価」** であり、公式の換算スコア・合否判定とは別物です。公式スコアへの換算、合否予測、合格率・合格見込みの表示は行いません。試験仕様は 2026-12-29 時点の公式試験ガイドで確認しています（詳細: [`docs/EXAM_SPECS.md`](docs/EXAM_SPECS.md)）。

---

## スクリーンショット

| PC ダッシュボード | ダークモード |
| --- | --- |
| ![PC ダッシュボード（ライト）](docs/screenshots/pc-dashboard.png) | ![PC ダッシュボード（ダーク）](docs/screenshots/pc-dark-dashboard.png) |

| 演習（詳細解説） | 本番形式模擬試験 |
| --- | --- |
| ![演習の詳細解説](docs/screenshots/pc-practice-explanation.png) | ![本番形式模擬試験](docs/screenshots/pc-mock-exam.png) |

| 構成図トレーニング | 弱点分析・統計 |
| --- | --- |
| ![構成図トレーニング](docs/screenshots/pc-diagram.png) | ![弱点分析・統計](docs/screenshots/pc-analytics.png) |

| スマートフォン（ダッシュボード） | スマートフォン（構成図） |
| --- | --- |
| ![スマートフォンのダッシュボード](docs/screenshots/mobile-dashboard.png) | ![スマートフォンの構成図](docs/screenshots/mobile-diagram.png) |

その他のスクリーンショット（模試結果・単語カード・サービス図鑑・比較・ロードマップ・学習カレンダー・資格設定・ダークモード各種・モバイル演習）は [`docs/screenshots/`](docs/screenshots/) にあります（全 19 点、2026-12-29 撮影）。

---

## 対象資格と公式仕様

| 項目 | CLF-C02 | SAA-C03 |
| --- | --- | --- |
| 正式名称 | AWS Certified Cloud Practitioner | AWS Certified Solutions Architect - Associate |
| レベル | Foundational | Associate |
| 問題数 | 65 問（採点 50・非採点 15） | 65 問（採点 50・非採点 15） |
| 試験時間 | 90 分 | 130 分 |
| 出題形式 | 単一選択・複数選択 | 単一選択・複数選択 |
| 公式の合格換算スコア（参考） | 700 / 1000 | 720 / 1000 |
| 分野配分（アプリ教材も同配分） | D1 24% / D2 30% / D3 34% / D4 12% | D1 30% / D2 26% / D3 24% / D4 20% |

本番形式模試は 65 問・90/130 分で出題し、50 問を採点・15 問を非採点として扱います（どの問題が非採点かは提出後に表示）。結果は **CloudDrill 独自評価** として表示し、公式換算スコアや合否には変換しません。

---

## 主な機能

34 画面（S01〜S34。404 と開発専用 `#/ui-kit` は画面数に含めません）で学習ループを実装しています。

### 学習の入口・計画

- **オンボーディング**（`#/welcome` → `#/start` → `#/start/plan`）: 対象資格（CLF / SAA / 両方）、学習経験、受験予定日、1 日の目標時間、学習曜日を設定。スキップ可・後から変更可。
- **初回実力診断**（`#/diagnosis`）: 分野配分に基づく 16 問の診断。結果はダッシュボードと計画に反映。
- **ダッシュボード**（`#/`）: 今日の目標と実績、続きから学習、復習待ち、直近成績、教材カバー率、資格切替。
- **ロードマップ**（`#/roadmap`）: ステージ別の学習進捗と次に学ぶ領域。
- **自動学習計画**（`#/plan`）: 受験日・確保時間・学習曜日・分野習熟度・復習期限・未読レッスンから、端末内で決定論的に日次メニューを生成（サーバー・通知なし、ギャップ警告と再計算あり）。

### 演習・模試・復習

- **11 モードの演習**（`#/practice`）: ランダム／分野別／サービス別／難易度別／未回答／間違えた問題／ブックマーク／苦手／復習期限／混同サービス特訓／時間制限付き。
- **シャッフル対応の詳細解説**: 問題・選択肢を seed 付き疑似乱数で決定論的に並べ替え。即時解説（選択肢ごとの解説）／テスト形式、4 段階自己評価、フラグ、ブックマーク、メモ、中断・再開、キーボード操作に対応。回答は `AnswerSnapshot` として凍結保存し、後から教材が改訂・廃止されても過去の履歴の表示を保持します。
- **本番形式模擬試験**（`#/exams`）: 65 問・90/130 分、採点 50／非採点 15、`endsAt` による締切と自動提出、時計巻き戻し対策、途中再開・提出再試行、履歴（`#/exams/history`）。独自評価と非公式免責を常時表示。監修前プレビュー模試は学習記録に残しません。
- **間隔反復学習（SRS）**（`#/review`）: 4 段階評価（もう一度／難しい／できた／簡単）と固定倍率、最大 180 日、同日 `again` は最大 2 回・10 分後、1 日の問題復習は 30 件＋最古期限の予約枠。単語カードは問題の復習枠を消費せず別枠で記録。期限前の連打によるインフレを防ぐ据え置きルール付き。
- **苦手分析・分野別学習**（`#/analytics` / `#/domains`）: 学習時間、正答率推移、分野別成績、模試推移、連続学習日数、カバー率。グラフは数値・表・代替テキストを併記。
- **間違いノート・ブックマーク・問題検索**（`#/mistakes` / `#/bookmarks` / `#/questions`）: 誤答の克服状況、メモ、再出題、出典・関連教材・解答履歴の確認。
- **学習カレンダー・統計・実績**（`#/calendar` / `#/stats` / `#/achievements`）: ヒートマップ、学習時間（可視タブ・操作ベース、最大 60 秒単位）、ストリーク、XP・レベル（最大 50）・バッジ 16 種・デイリーミッション。

### 教材・ナレッジ

- **AWS サービス図鑑 94 種**（`#/services`）: 検索・カテゴリ／資格絞り込み、試験ポイント、関連サービス・比較・問題・レッスンへのリンク、出典。
- **サービス比較 25 組**（`#/compare`）: 観点別比較表、選び分け、アンチパターン、SAA 5 観点、320px 対応の横スクロール表。
- **単語カード 100 枚**（`#/flashcards`）: めくる操作、4 段階評価、SRS 連携、お気に入り、キーボード操作。
- **構成図トレーニング 12 問・4 パターン**（`#/diagrams`）: `fill-in-blank`（サービス配置）／`service-selection`（サービス選択）／`data-flow`（処理順序）／`architecture-improvement`（構成改善）。独自 SVG＋代替テキスト＋テキスト版、ドラッグ＆ドロップとタップ／キーボード代替、色だけに依存しない表示。
- **ミニレッスン 20 本**（`#/lessons`）: 5〜10 分、学習目標・よくある誤解・確認問題・関連教材・出典・読了記録。
- **安全な Markdown 学習ノート**（`#/notes`）: 見出し・太字・コード・リスト・引用・`https://` リンクのみを React 要素として描画し、HTML タグやスクリプトは解釈しません（`dangerouslySetInnerHTML` 不使用）。XSS 入力は文字列として表示されます。

### データ管理・デモ・PWA

- **50MB JSON バックアップ／CSV 出力**（`#/settings/data`）: IndexedDB 17 テーブル＋補助状態（表示設定、ノート付加情報、お気に入り、ブックマーク、目標正答率）を非整形 JSON で書き出し・検証・原子的置換。書き出し時・読み込み時に 50MB 上限を検証。CSV は 1 行 1 回答で、表計算の数式解釈を防ぐ先頭文字の無害化あり。資格別・全体初期化にも対応。
- **完全 DB 分離デモモード**（`#/demo`）: 通常 DB `CloudDrillDB` とデモ DB `CloudDrillDemoDB` を物理分離し、`localStorage` も `<mode>` 付きキーで分離。60 日分の決定論的サンプルデータ、全画面常時バナー、インポート禁止、デモ側だけの初期化。`clouddrill:preferences` は個人モード専用の後方互換ミラーです。
- **PWA オフライン対応**: Manifest・アイコン（192/512/maskable）、Workbox による同一オリジン事前キャッシュ、オフライン帯、更新プロンプト（演習・模試中は更新を延期し、自動リロードで回答を消さない）。Service Worker は HTTPS または `localhost` で動作します。
- **アクセシビリティ**: スキップリンク、ルート遷移時のフォーカス移動、見出し・ランドマーク、フォーカスリング、`prefers-reduced-motion` と設定の連動、代替テキスト、色以外の手がかり、44px 以上のタップ領域、320px からのレスポンシブ。

---

## 教材カバレッジ実測表

集計日: 2026-12-29 / 集計元: `pnpm report:content` の実測出力と `content/` 全 JSON 集計（詳細: [`docs/QUESTION_COVERAGE.md`](docs/QUESTION_COVERAGE.md)）

| 教材種別 | 初期目標 | 実測 `verified` | 内訳 |
| --- | ---: | ---: | --- |
| 問題（CLF-C02） | 150 | **150** | D1 36 / D2 45 / D3 51 / D4 18（単一選択 120・複数選択 30） |
| 問題（SAA-C03） | 200 | **200** | D1 60 / D2 52 / D3 48 / D4 40（単一選択 160・複数選択 40） |
| AWS サービス図鑑（共通） | 84 | **94** | CLF/SAA 共通 |
| サービス比較（共通） | 25 | **25** | CLF/SAA 共通 |
| 単語カード | 100 | **100** | CLF 50 + SAA 50 |
| 構成図問題 | 12 | **12** | SAA-C03 12（うち 3 問は CLF-C02 にも表示）、4 パターン |
| ミニレッスン | 20 | **20** | CLF 10 + SAA 10 |
| **合計（重複なし）** | **591** | **601** | **100% `verified`** |

- 状態内訳: `verified` 601 / `draft` 0 / `reviewed` 0 / `needs_revision` 0 / `archived` 0（全 601 件）。
- **3 者分離**: 作成 **DeepSeek V4.1 Flash** → 一次レビュー **Kimi K3.2 Flash** → 独立技術監修 **Claude Opus 5.6**。作成者・一次レビュアー・技術監修者は別モデルで、各教材の記録は [`docs/CONTENT_REVIEW_LOG.md`](docs/CONTENT_REVIEW_LOG.md) に保存しています。
- 全教材が 10 観点のレビューと独立技術監修を通過し、**出典 URL（一意 360 件）は全件到達確認済み**（2026-12-29、HTTP 200 等）。
- `pnpm validate:content` は **0 errors / 2 warnings**。警告は既存の難易度分布のみ（`clf-c02: practical 0/150`、`saa-c03: beginner 0/200`）で、検証状態やカバレッジには影響しません。
- `verified` のみを通常の演習・模試・復習・統計・デモ・完成数に使用し、`reviewed` 等は専用のプレビュー領域に分離しています（詳細: [`docs/CONTENT_REVIEW.md`](docs/CONTENT_REVIEW.md)）。

---

## 完全無料・0 円運用・プライバシー保護アーキテクチャ

```text
[ビルド時（開発端末のみ・環境変数なし）]
  content/**/*.json（オリジナル教材）
        │  Zod 検証・content:validate・ビルド時に同梱
        ▼
  dist/（HTML / CSS / JS / JSON / SVG / PNG / WOFF2 / manifest / sw.js）
        │  承認済みの GitHub Actions で GitHub Pages へデプロイ（またはローカル配信）
        ▼
[学習者のブラウザ]
  ├─ React SPA（ハッシュルーティング `#/...`、`base: './'`）
  ├─ 学習ロジック（採点・SRS・模試タイマー・学習計画・統計をすべてクライアント実行）
  ├─ PWA Service Worker（同一オリジンのみ事前キャッシュ、更新は利用者操作）
  ├─ 端末内ストレージ
  │    ├─ 設定・補助状態: localStorage（モード別キー、`clouddrill:preferences` は個人モード専用ミラー）
  │    └─ 学習データ: IndexedDB（Dexie、17 テーブル）
  │         ├─ 通常: CloudDrillDB
  │         └─ デモ: CloudDrillDemoDB（物理分離）
  └─ CSP（meta タグ）
       default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
       img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
       worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'
```

- **バックエンドなし**: サーバー、サーバーレス関数、外部 DB、BaaS（Supabase / Firebase 等）、AWS アカウント、ログイン・認証、API キー、有料 AI API、解析 SDK、広告、外部フォント配信、CDN、埋め込み画像は **すべて 0**。
- **実行時通信**: 同一オリジンの静的アセット取得のみ。外部通信は利用者が明示的に開く出典・参考リンク遷移だけです（`rel="noopener noreferrer"`）。
- **プライバシー**: 個人情報を入力・収集せず、学習データを端末外へ送信しません。データの書き出し・復元・削除は利用者が `#/settings/data` で行います。
- **月額 0 円**: 無料の **GitHub Pages**（Public リポジトリ `racoma-dev/clouddrill`、`https://racoma-dev.github.io/clouddrill/`）で公開中。予備は Cloudflare Pages / Netlify Free（詳細 [`docs/COST.md`](docs/COST.md)）。有料プラン・有料ドメイン・有料 API は導入しません。
- **厳格 CSP**: インラインスクリプトを持たず、テーマ初期化は `public/theme-init.js` に外部化。`unsafe-eval` は不使用で、Zod は `z.config({ jitless: true })` により JIT 評価（`Function('')`）を無効化し、CSP 違反 0 件を E2E（`tests/e2e/csp.spec.ts` 4/4）および公開 URL の P10-08 実測で確認しています。
- **公開済み・追加変更は承認制**: 2026-12-31 に利用者承認のもとで初回公開（Public リポジトリ化・GitHub Pages デプロイ）を完了しました。公開後の `git push`・PR 作成・手動デプロイ・設定変更は、引き続き利用者の明示許可があるまで行いません。

---

## 技術スタック

| 領域 | 採用技術 |
| --- | --- |
| 言語・型 | TypeScript `~6.0.3`（strict） |
| UI | React 19、React Router 7（`createHashRouter`）、Tailwind CSS v4、Radix UI、Lucide React、`clsx` / `tailwind-merge` |
| ビルド | Vite 8（`base: './'`、ルート遅延読み込み、react / charts / dnd / data のコード分割） |
| 状態管理 | Zustand 5 |
| 永続化 | Dexie 4（IndexedDB、17 テーブル）、`localStorage`（モード別設定・補助状態） |
| 検証 | Zod 4（`jitless: true`）— 教材・DB 行・バックアップ・補助状態を一元検証 |
| グラフ・動き・DnD | Recharts 3、Motion 15（`prefers-reduced-motion` 連動）、`@dnd-kit` |
| PWA | `vite-plugin-pwa` / Workbox（同一オリジン事前キャッシュ、更新プロンプト） |
| フォント | `@fontsource-variable/inter`、`@fontsource-variable/jetbrains-mono`（同梱、SIL OFL 1.1） |
| テスト・品質 | Vitest 5、Testing Library、`fake-indexeddb`、Playwright、ESLint 10、Prettier、`tsx` |
| パッケージ管理 | pnpm 10.33.2（`packageManager` 固定）、Node.js `>=22.12` |

---

## ローカル起動・検証・ビルド

### 必要環境

- Node.js `>=22.12`
- pnpm `10.33.2`（`pnpm-lock.yaml` を使用。`npm install` は使わない）
- **環境変数・API キー・`.env` は不要**です。

### 起動

```bash
# まとめて実行する場合
pnpm install --frozen-lockfile && pnpm dev
```

（個別に実行する場合は `pnpm install --frozen-lockfile` の後に `pnpm dev`。）表示された URL（例: `http://localhost:5173`）を開きます。ルーティングはハッシュ方式のため、`http://localhost:5173/#/practice` のようにアクセスします。開発時のみ `#/ui-kit`（UI 部品一覧）が利用できます。

### 検証コマンド一覧

| 目的 | コマンド | 内容 |
| --- | --- | --- |
| 型チェック | `pnpm typecheck` | `tsc -b` |
| Lint | `pnpm lint` | `eslint . --max-warnings 0` |
| 単体テスト | `pnpm test:unit`（または `pnpm test`） | Vitest（純ロジック・DB トランザクション・補助状態・CSP 修正等） |
| コンテンツテスト | `pnpm test:content` | `tests/content`（カタログ検証・選択肢記号参照等） |
| 教材検証 | `pnpm content:validate` / `pnpm validate:content` | Zod スキーマ・参照整合・出典・分野配分・禁止表現等 |
| 教材件数レポート | `pnpm report:content` | 資格別・状態別・分野別の実測集計 |
| E2E テスト | `pnpm test:e2e` | Playwright（シナリオ A〜G・監査・CSP。本番ビルドを `preview` で起動） |
| 本番ビルド | `pnpm build` | `pnpm validate:content && tsc -b && vite build` |
| ビルドのプレビュー | `pnpm preview` | `dist/` の静的プレビュー |
| デザイン検査 | `node scripts/design-scan.mjs <URL> <パス...>` | PC 1440px / スマホ 390px のレイアウト・アクセシビリティ検査 |

2026-12-29 時点の実測: `typecheck` / `lint`（0 warnings）成功、`test:unit` **10 ファイル / 84 passed / 0 failed**、`test:content` **2 ファイル / 26 passed / 0 failed**、`validate:content` **0 errors / 2 warnings**、`build` 成功、CSP 検査 **4/4**、`design-scan` **44 スキャン（22 ルート × 2 幅）すべて 0 件**、E2E **26 passed / 0 failed / 0 skipped（Chromium desktop + mobile、所要約 3.6 分、CSP 違反 0・外部通信 0）**。加えて **Firefox / WebKit 実ブラウザ**で主要導線（オンボーディング・SAA 切替・デモ初期化後の資格維持・演習・模試リロード復元と提出・構成図・バックアップ復元）が両ブラウザとも全ステップ PASS（コンソールエラー 0・ページエラー 0・CSP 違反 0・外部オリジン通信 0）、**200% ズーム相当（640px / DPR 2）**で全 6 主要ルートの横はみ出し **0px**・見出し重なり 0・画面外操作要素 0・キーボードフォーカス正常を確認しています。最終検証の記録は [`docs/PROGRESS.md`](docs/PROGRESS.md) と [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md)、要件対応は [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md) を参照してください。

### 本番ビルド

```bash
pnpm install --frozen-lockfile
pnpm build
```

`dist/` に静的ファイル（`index.html`、`assets/*`、`icons/*`、`manifest.webmanifest`、`sw.js` 等）が出力されます。`dist/` は `.gitignore` 対象です。ローカル確認は `pnpm preview --host 127.0.0.1 --port 4173` または `python3 -m http.server 4173 -d dist` で行います。ハッシュルーティングのためサーバー側 SPA リライトは不要で、サブパス配信でも `base: './'` により動作します。

### 公開状況と無料静的ホスティング

手順の正本は [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) です。**2026-12-31 に利用者承認のもと、GitHub Pages（Public リポジトリ `racoma-dev/clouddrill`）への初回公開を完了しました。**

1. 公開 URL: **https://racoma-dev.github.io/clouddrill/**（HTTPS 強制・GitHub Pages プロジェクトページ）
2. 公開リポジトリ: **https://github.com/racoma-dev/clouddrill**（Public）
3. デプロイ方式: `.github/workflows/deploy-pages.yml`（GitHub Actions）。初回公開は Run **`#52904315505`**（build 47s / deploy 8s、`typecheck` / `lint` / `test:unit` / `test:content` / `build` / `deploy-pages` 全ステップ成功）。
4. 公開後疎通確認（P10-08・2026-12-31）: HTTP/2 200・`strict-transport-security: max-age=31556952`、`manifest.webmanifest` / `sw.js` 各 HTTP 200、Playwright（Chromium）でタイトル「ようこそ | CloudDrill」・`#/practice` / `#/services` / `#/diagrams` / `#/settings` の遷移とリロード正常・コンソール/ページエラー 0・HTTP 4xx/5xx 0・外部オリジン通信 0・CSP 違反 0・Service Worker 登録（`count: 1`、`scope: https://racoma-dev.github.io/clouddrill/`）を確認。
5. **未実施の任意設定**: 独自ドメイン `clouddrill.racoma.dev` は Cloudflare DNS の CNAME が未設定のため**未接続**です（手順は `docs/DEPLOYMENT.md` 4.3.2）。
6. 公開後の変更は、利用者の明示許可を得てから `push`・デプロイ・PR 作成を行います。予備ホストは **Cloudflare Pages** で、ローカル静的配信でも全機能を利用でき月額 0 円を維持できます。

### デモモードの使い方

- 初回ランディング（`#/welcome`）の「デモで試す」、または `#/demo` から開始します。
- デモは通常データと物理的に別の DB（`CloudDrillDemoDB`）とモード別キーを使い、60 日分の決定論的サンプル（学習履歴・模試・ブックマーク・ノート・単語カード評価・目標）を表示します。全画面にデモバナーが常時表示されます。
- デモ中は通常モード用のインポート・初期化を無効化し、デモのエクスポートは `mode: 'demo'` のため通常モードへ復元できません。`#/demo` の「デモデータを初期化」でデモ側だけを初期状態に戻せます。
- デモデータを初期化しても、現在選択中の対象資格（例: `SAA-C03`）は維持されます（N-2 解消済み。単体テストおよび Firefox / WebKit 実ブラウザで確認）。詳細は [`docs/DEMO_MODE.md`](docs/DEMO_MODE.md)。

### PWA のインストールとオフライン利用

- 本番ビルドを HTTPS または `localhost` で配信して開き、Service Worker の初回キャッシュ完了後に利用します。
- Chrome / Edge: アドレスバーまたは画面のインストールアイコンから「インストール」。Android Chrome: メニューの「アプリをインストール」／「ホーム画面に追加」。iOS Safari: 共有メニューの「ホーム画面に追加」。
- 初回読み込み後は、外部の出典リンク先を除き、演習・模試・復習・図鑑・レッスン・データ管理・デモなどがオフラインで動作します。
- 新しい版がある場合は更新通知が表示されます。演習中・模試受験中は更新ボタンを表示せず、終了後に更新できます（回答を自動リロードで消しません）。詳細は [`docs/PWA.md`](docs/PWA.md)。

### バックアップと復元

- `#/settings/data`（設定 → データ管理）で学習データの内訳を確認し、**JSON バックアップ**（最大 50MB、非整形 JSON、17 テーブル＋補助状態）を書き出します。
- 復元は通常モードのみ。形式・モード・すべての参照整合を検証し、確認後に 1 トランザクションで置き換えます。失敗時は既存データを変更しません。旧形式（`auxiliary` なし）も受け付けます。復元後に補助状態（`localStorage`）の書き込みが失敗した場合は、失敗項目名付きの警告と空き容量確保の対処案内を表示し、次の操作開始時に警告をクリアします（N-3 / R-3 解消済み）。
- **大容量復元の実測（2026-12-29・Chromium UI 経由）**: 10.00MB（3,739 行）**2.02 秒**、18.00MB（6,102 行）**3.00 秒**、37.87MB（14,897 行）**6.23 秒**。いずれも復元後に全件がリロード後も完全一致し、エラー 0 件でした（50MB 上限ちょうどでの実測は未実施）。
- 学習履歴の **CSV** は 1 行 1 回答（問題文・正誤・回答時刻・回答時間等）で書き出せます。CSV は閲覧用で復元には使えません。
- 演習・模試の途中セッションやプレビュー模試はバックアップに含まれません。詳細は [`docs/BACKUP.md`](docs/BACKUP.md)。

---

## 問題・新規資格の追加ガイド

- 教材の書き方・出典ルール: [`docs/CONTENT_GUIDELINES.md`](docs/CONTENT_GUIDELINES.md)
- レビュー観点・状態遷移・3 者分離: [`docs/CONTENT_REVIEW.md`](docs/CONTENT_REVIEW.md)
- 教材 JSON のスキーマ: [`docs/CONTENT_SCHEMA.md`](docs/CONTENT_SCHEMA.md)
- 記入用テンプレート（Zod・カタログ検証エラー 0 の 7 ファイル）: [`docs/templates/README.md`](docs/templates/README.md)
- 新規資格・問題の追加手順（更新が必要なファイル一覧）: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) の「新規資格追加マニュアル」「問題追加マニュアル」
- 追加後は `pnpm content:validate`、`pnpm test:content`、`pnpm typecheck`、`pnpm lint`、`pnpm build` を実行し、`verified` のみを通常学習に反映します。既存の `verified` 教材は直接編集せず、`needs_revision` に戻して再レビューします。

---

## ドキュメント一覧

| ドキュメント | 内容 |
| --- | --- |
| [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) | 目的・制約・機能／非機能要件・完成条件 |
| [`docs/EXAM_SPECS.md`](docs/EXAM_SPECS.md) | 対象資格の公式仕様・分野配分・評価と禁止表現 |
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | 34 画面・導線・各モードの仕様 |
| [`docs/DESIGN.md`](docs/DESIGN.md) | 色・文字・余白・動き・守るルールの正本 |
| [`docs/CONTENT_GUIDELINES.md`](docs/CONTENT_GUIDELINES.md) | 教材作成基準・情報源の優先順位 |
| [`docs/CONTENT_REVIEW.md`](docs/CONTENT_REVIEW.md) | レビュー観点・状態遷移・独立技術監修 |
| [`docs/CONTENT_REVIEW_LOG.md`](docs/CONTENT_REVIEW_LOG.md) | 全 601 件のレビュー・監修記録 |
| [`docs/CONTENT_SCHEMA.md`](docs/CONTENT_SCHEMA.md) | 教材スキーマ・参照整合・検証規則 |
| [`docs/QUESTION_COVERAGE.md`](docs/QUESTION_COVERAGE.md) | 教材カバレッジ実測（601/601 `verified`） |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 全体アーキテクチャ・レイヤ分離・資格／問題追加手順 |
| [`docs/DATABASE.md`](docs/DATABASE.md) | IndexedDB 17 テーブル・`localStorage`・トランザクション |
| [`docs/SCORING.md`](docs/SCORING.md) | 出題・採点・回答スナップショット・模試タイマー |
| [`docs/SPACED_REPETITION.md`](docs/SPACED_REPETITION.md) | 間隔反復学習（SRS）アルゴリズム |
| [`docs/LEARNING_PLAN.md`](docs/LEARNING_PLAN.md) | 学習計画生成・学習時間計測 |
| [`docs/DEMO_MODE.md`](docs/DEMO_MODE.md) | デモモードの分離設計・決定論的サンプル |
| [`docs/BACKUP.md`](docs/BACKUP.md) | JSON バックアップ／復元・CSV・初期化 |
| [`docs/PWA.md`](docs/PWA.md) | PWA・オフライン・更新通知 |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | ローカル起動・本番ビルド・無料静的ホスティング手順 |
| [`docs/COST.md`](docs/COST.md) | 月額 0 円運用・外部サービス非依存 |
| [`docs/PORTFOLIO.md`](docs/PORTFOLIO.md) | ポートフォリオ向け紹介文・技術選定・工夫 |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 設計判断ログ（ADR）・独立レビュー指摘対応 |
| [`docs/TASKS.md`](docs/TASKS.md) | Phase 0〜11 のタスクと状態 |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | 進捗正本（Wave 9 最終同期版） |
| [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) | 検証・テスト・レビュー実測報告（単体 84・教材 26・E2E 26・Firefox/WebKit・200% ズーム・大容量復元） |
| [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md) | 全 40 要件（FR-01〜24・NFR-01〜16）のトレーサビリティマトリクス |
| [`docs/templates/`](docs/templates/) | 教材記入テンプレート一式（7 ファイル） |
| [`docs/screenshots/`](docs/screenshots/) | スクリーンショット 19 点 |

---

## 既知の制約・今後の改善予定

### 既知の制約・既知の不具合（記録済み）

- **M-7（v1.1 課題）**: 単一選択問題の正解が単独最長になる率（`pnpm report:content` で可視化）は CLF **82/120 = 68.3%**、SAA **105/160 = 65.6%** です。全 601 件が `verified` 済みのため、`verified` 教材を黙って変更せず、本文の選択肢長平準化は次回教材改訂（v1.1）の課題として記録しています（可視化のみ実施済み）。
- **解消済みの旧指摘（Wave 9・2026-12-29）**:
  - **N-1 / R-1 解消**: 模試の未保存回答・見直しフラグはキュー保持して再送し、提出前のフラッシュ失敗時は提出を中断して再試行 UI を表示します。別タブで提出済みの模試の通常・プレビュー両モード復帰も 6 件の回帰テストで検証済みです。
  - **N-2 解消**: デモ初期化時も選択中の対象資格を維持します（単体テスト＋Firefox / WebKit 実ブラウザ確認）。
  - **N-3 / R-3 解消**: バックアップ復元時の `localStorage` 補助状態書き込み失敗を項目名付きで警告し、空き容量確保の対処案内を表示します。
  - **N-5 大幅改善 / R-2 改善**: SVG グループラベルの折り返し（全 12 図 26 ラベルで枠外はみ出し 0・最小実効 12.70px）、レイヤー描画順、エッジラベルの背景ピル＆折り返し（文字切れ 0）を改善しました。軽微な見た目残件は v1.1 軽微 polish として記録しています。
  - **N-4 訂正済み**: `clouddrill:preferences` は「個人モード専用の互換ミラー」です。
- **v1.1 軽微 polish・任意の軽微メモ（4 件・記録済み）**: 構成図 `diag-011` 改善後の斜め線とグループラベルの交差、一部エッジラベルの語中改行、別タブで模試が破棄・置換された場合の案内改善、`data-page.tsx` の成功メッセージクリア、デモ開始直後の資格切替競合時のエラーログ扱い。
- **ブラウザ・実機の検証範囲**: Chromium 系（Playwright、320/390/768/1440px、ライト／ダーク、オフライン、CSP、外部通信 0）に加え、**Firefox / WebKit 実ブラウザ**で主要導線（オンボーディング・SAA 切替・デモ初期化後の資格維持・演習・模試リロード復元と提出・構成図・バックアップ復元）が全ステップ PASS（コンソールエラー 0・ページエラー 0・CSP 違反 0・外部オリジン通信 0）、**200% ズーム相当（640px / DPR 2）**で全 6 主要ルートの横はみ出し 0px を確認済みです。一方で **実機スマートフォン（iOS Safari / Android Chrome）、Safari 実機、スクリーンリーダー（NVDA / VoiceOver）での手動確認、Lighthouse CLI 実測、外部問題集との機械的転載照合は未実施**です。WCAG 2.2 AA を目標に設計・自動検査していますが、完全な適合を保証するものではありません。
- **データは端末内のみ**: ログイン・クラウド同期はありません。ブラウザのデータ削除、プライベートウィンドウの終了、端末変更・故障でデータは失われるため、JSON バックアップによる手動移行が必要です。
- **バックアップの範囲**: 進行中の演習・模試セッション、プレビュー模試、CSV は復元対象外です。
- **大容量復元の実測範囲**: 37.87MB（14,897 行）まで実測済みです。50MB 上限ちょうどでの復元所要時間は未計測です。
- **学習計画**: 計画結果は画面内で計算して表示し、`learningPlans` テーブルへの保存は行っていません（目標条件と目標正答率のみ保存）。
- **模試 UI**: 公式形式の 65 問模試に対応しています。分野別・弱点復習の 20 問ミニ模試ロジックはありますが、専用の開始 UI は未提供です。
- **教材の難易度分布**: 検証警告は 2 件（`clf-c02: practical 0/150`、`saa-c03: beginner 0/200`）で、エラーではありません。
- **PWA の制約**: Service Worker は HTTPS または `localhost` でのみ動作します。プッシュ通知・バックグラウンド同期は未実装です。iOS は「ホーム画面に追加」のみ対応です。外部の出典リンクはオフラインでは開けません。
- **公開状況（2026-12-31）**: **公開済み**です。公開 URL は https://racoma-dev.github.io/clouddrill/（HTTPS 強制）、公開リポジトリは https://github.com/racoma-dev/clouddrill（Public）、デプロイは `.github/workflows/deploy-pages.yml`（GitHub Actions Run `#52904315505`、build 47s / deploy 8s、全ステップ成功）。P10-08 実測で HTTP/2 200・`strict-transport-security: max-age=31556952`、`manifest.webmanifest` / `sw.js` 各 HTTP 200、Chromium 実ブラウザで主要 4 ルート遷移・リロード正常、コンソール/ページエラー 0・HTTP 4xx/5xx 0・外部オリジン通信 0・CSP 違反 0・Service Worker 登録（`count: 1`、`scope: https://racoma-dev.github.io/clouddrill/`）を確認しました。**独自ドメイン `clouddrill.racoma.dev` は Cloudflare DNS の CNAME 未設定のため未接続**（次の任意設定）。実機スマホ・Safari 実機・スクリーンリーダー手動確認・Lighthouse CLI 実測は引き続き未実施です。公開後の `git push`・PR 作成・デプロイは利用者の明示許可があるまで行いません。
- **最終検証**: 最終自動検証（`typecheck` / `lint` / `validate:content` / `build` / 単体 84 / 教材 26 / E2E 26）と Wave 9 のクロスブラウザ・200% ズーム・大容量復元の実測を完了し、**Claude Opus 5.6 最終独立再レビュー（W9-4B）で「完了可（重大な残存・回帰なし）」**の判定を得ています。詳細は [`docs/PROGRESS.md`](docs/PROGRESS.md) と [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) を参照してください。

### 今後の改善予定（未実装・次期候補）

- v1.1 教材改訂: M-7（単一選択の選択肢長平準化。可視化済み・本文改訂は `needs_revision` 経由で再レビュー）。
- v1.1 軽微 polish・任意の軽微メモ 4 件: `diag-011` 改善後の線交差・一部エッジラベルの語中改行、別タブで模試が破棄・置換された場合の案内、`data-page.tsx` の成功メッセージクリア、デモ開始直後の資格切替競合時のエラーログ扱い。
- 模試の追加形式 UI（分野別・弱点復習の 20 問ミニ模試の専用開始画面と結果導線）。
- 学習計画結果の永続化と比較、復習上限の設定 UI。
- エクスポート範囲の拡張（設定・進行中セッション等の検討）。
- 教材増加に備えた資格・分野単位の遅延読み込みと事前キャッシュサイズ計測。
- 多言語化・英語 UI、E2E／アクセシビリティ検査の CI 連携（無料枠内）。
- 独自ドメイン `clouddrill.racoma.dev` の Cloudflare DNS（CNAME / DNS only）接続と GitHub Pages Custom domain / Enforce HTTPS 設定（未実施・任意、手順は `docs/DEPLOYMENT.md` 4.3.2）。
- 実機スマートフォン・Safari 実機・スクリーンリーダー手動確認、Lighthouse CLI 実測（必要に応じて追加検証）。
- 新規資格の追加（`ARCHITECTURE.md` の手順に従う）。

---

## ライセンス・免責

- CloudDrill は個人・学習目的の**非公式**学習ツールであり、Amazon Web Services, Inc. およびその関連会社と提携・後援・承認されていません。AWS、Amazon 等の名称は各社の商標です。
- 掲載している問題・解説・図・比較・レッスンはすべて CloudDrill が独自に作成したもので、AWS 公式問題・過去問・他教材からの転載ではありません。出典は AWS 公式ドキュメント等を記録し、全件 `verified` のみを通常学習に使用しています。
- OSS ライセンス（アプリ内ヘルプにも表示）: React / React Router / Vite / Tailwind CSS / Radix UI / Recharts / Zod は MIT、Dexie は Apache-2.0、Lucide は ISC、Inter Variable / JetBrains Mono Variable は SIL OFL 1.1。
- CloudDrill の正答率・独自評価は学習の参考値であり、公式試験の換算スコア・合否を予測・保証しません。最新の試験仕様は必ず AWS 公式情報を確認してください。

Built with [T3 Code](https://t3.codes).
