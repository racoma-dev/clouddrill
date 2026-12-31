# ARCHITECTURE.md — CloudDrill 全体アーキテクチャ

最終更新: 2026-12-29 / 状態: 実装確認版（`src/`、`vite.config.ts`、`package.json`、`scripts/` の読み取り確認に基づく）

本書は CloudDrill の静的 SPA としての構造、レイヤ分離、資格非依存の考え方、技術選定、新規資格・問題の追加手順を示す。画面仕様は `PRODUCT_SPEC.md`、データ構造は `DATABASE.md`、教材スキーマは `CONTENT_SCHEMA.md`、運用は `DEPLOYMENT.md` / `BACKUP.md` / `PWA.md` を参照する。

## 1. 全体像

CloudDrill はサーバーを持たない、ブラウザ完結型の静的 SPA である。

- ビルド成果物は HTML / CSS / JS / 画像 / SVG / Web App Manifest / Service Worker のみで、`dist/` に出力される。
- 教材は `content/**/*.json` を Vite の `import.meta.glob` でビルド時に同梱し、実行時に外部取得しない。
- 学習データはブラウザ内に保存する。設定・補助状態は `localStorage`、学習履歴・進捗・教材バージョンは IndexedDB（Dexie）に置く。
- 通常利用（personal）とデモ（demo）は IndexedDB の物理 DB 名を分け、`learningContext` の `mode` / `examId` / `generation` で操作対象を切り替える。
- ルーティングは React Router の `createHashRouter`（`#/...`）を使用する。
- PWA は `vite-plugin-pwa` の `registerType: 'prompt'` で、Workbox による同一オリジンの事前キャッシュと、利用者操作による更新反映を行う。

```text
src/main.tsx
  └─ App.tsx（ErrorBoundary / MotionConfig / TooltipProvider / HashRouter / Toaster）
       ├─ AppShell（Sidebar / Topbar / BottomNav / SearchDialog / Route 画面）
       │    └─ features/*（各画面。useLearningData で読み込み）
       ├─ app/learning.ts（起動時・切替時の LearningContext 同期）
       ├─ app/preferences.ts（localStorage 永続化の表示・資格・モード設定）
       └─ services/content/loader.ts（content/**/*.json を Zod 検証してカタログ化）

features/* ──▶ domain/*（純粋ロジック）
features/* ──▶ repositories/*（Dexie トランザクションと永続化）
features/* ──▶ services/*（コンテンツ読込・同期、バックアップ、デモ生成）
repositories/* / services/* ──▶ schemas/*（Zod 定義）
stores/learning-context.ts（mode / examId / generation）
```

## 2. ディレクトリと責務

| パス | 責務 | 主な内容 |
| --- | --- | --- |
| `src/main.tsx` | エントリポイント | `#root` に `App` をマウント |
| `src/app/` | アプリ起動・ルーティング・設定同期 | `App.tsx`、`routes.tsx`、`preferences.ts`、`learning.ts`、`data-revision.ts`、`use-learning-data.ts`、`use-apply-preferences.ts` |
| `src/components/layout/` | 共通レイアウト | `app-shell.tsx`、`topbar.tsx`、`sidebar.tsx`、`bottom-nav.tsx`、`demo-mode.tsx`、`update-banner.tsx`、`search-dialog.tsx` |
| `src/components/ui/` / `shared/` | 共通 UI 部品 | Radix UI ベースの部品、ダイアログ、トースト、フォーム、状態表示、自己評価 |
| `src/features/` | 画面と画面固有ロジック | オンボーディング、ダッシュボード、演習、模試、復習、図鑑、比較、構成図、単語カード、レッスン、統計、計画、設定、データ管理 など |
| `src/domain/` | 副作用のない純粋ロジック | `random.ts`、`scoring.ts`、`question-selection.ts`、`mock-exam.ts`、`repetition.ts`、`scheduling.ts`、`learning-plan.ts`、`analytics.ts`、`achievements.ts` |
| `src/repositories/` | 永続化・トランザクション境界 | `database.ts`（Dexie 定義と `learningTransaction`）、`learning.ts`、`study.ts`、`mock-exams.ts` |
| `src/services/` | 外部境界に近い処理 | `content/loader.ts`、`content/catalog.ts`、`content/sync.ts`、`backup.ts`、`demo/seed-demo.ts` |
| `src/schemas/` | Zod スキーマ | `primitives.ts`、`content.ts`、`database.ts` |
| `src/stores/` | 学習コンテキスト | `learning-context.ts`（Zustand） |
| `src/types/` | 型定義 | `content.ts`、`learning.ts`、`context.ts` |
| `src/styles/` | デザイントークンとグローバル CSS | `tokens.css`、`global.css` |
| `content/` | オリジナル教材 JSON | 資格設定、問題、単語カード、レッスン、構成図、サービス、比較 |
| `scripts/` | 検証・レポート | `validate-content.ts`、`report-content.ts`、`design-scan.mjs` |
| `public/` | 静的配信アセット | `favicon.svg`、PWA アイコン |
| `tests/` | 単体・コンテンツテスト | `tests/unit/`、`tests/content/` |

## 3. レイヤ分離

### 3.1 UI / App 層

- `App.tsx` は `createHashRouter(routes)` でルートを生成し、`MotionConfig` の `reducedMotion` を `usePreferences` の `reduceMotion` に連動させる。
- 画面は `React.lazy` で読み込まれる。`AppShell` は `useLocation` と `useLearningContext` から `viewKey`（`pathname:mode:examId`、`/start` のみ例外）を作り、資格・モード切替時に画面状態を作り直す。
- `useLearningData(loader, deps)` は現在の `LearningContext` で非同期読み込みを行い、`generation` 変更後に届いた古い結果を `isCurrentContext` で破棄する。`useDataRevision` の `revision` が変わると再読み込みする。
- `useApplyPreferences` は `data-theme`、`data-reduce-motion`、`data-font-scale` を `<html>` に反映する。初回描画前は `public/theme-init.js`（`index.html` から同期読み込み）が現在モードの `clouddrill:preferences:<mode>` を読み、テーマと `reduceMotion` を仮適用する。`index.html` は CSP（`script-src 'self'` など）を設定し、インラインスクリプトを持たない。

### 3.2 画面（features）層

- 各画面は `useLearningData` で必要なデータを読み込み、`features/quiz/content.ts` の `loadStudyContent` などを通じて「監修済み教材」と「技術監修前プレビュー教材」を分離して扱う。
- 演習セッションの途中状態は `localStorage`（`clouddrill:session:...`）に保存し、Zod で検証して破損時は破棄する。回答確定時にリポジトリのトランザクションで IndexedDB へ記録する。
- プレビュー教材（`draft` / `reviewed` など）は、出題ロジックに入れる際に `asSelectable` で一時的に `reviewStatus: 'verified'` の複製を作り、`toOriginals` で元の教材に戻す。保存・統計・復習には反映しない。

### 3.3 Domain 層

- `domain/` は React、Dexie、ブラウザ API に依存しない純粋関数群として実装されている。
- 乱数・シャッフルは `seededRandom(seed)` と Fisher–Yates の `shuffle(values, seed)` に統一し、テスト・デモ・出題の決定論を確保する。
- 採点・SRS・計画・学習時間・連続日数・実績はそれぞれ独立したファイルに分かれ、単体テストの対象になる。

### 3.4 Repository 層

- `repositories/database.ts` が Dexie のテーブル定義、DB 名、`learningTransaction` を管理する。
- すべての書き込みは `learningTransaction(context, mode, tables, run)` を通す。開始前・トランザクション内・終了後に `assertCurrentContext(context)` を実行し、途中で資格やモードが切り替わった場合は `StaleLearningContextError` を投げ、アクティブなトランザクションを `abort()` する。
- 読み取りも `learningTransaction(context, 'r', ...)` を通し、必要なテーブルを明示する。
- 書き込み時に `rowSchemas.*.parse` で Zod 検証する（例: `dailyStats`、`questionProgress`、`flashcardProgress`、`studySessions`、`mockExamSessions`、`mockExamResults`、`examProfiles`、`notes` など）。

### 3.5 Service 層

- **コンテンツ読込** (`services/content/`): `import.meta.glob('../../../content/**/*.json')` で全 JSON を読み込み、`parseContentFiles` でスキーマ検証・ID 重複・資格ディレクトリ整合・分野/ロードマップ参照を検証する。エラーが 1 件でもあれば読み込みを失敗させる。成功結果は Promise キャッシュし、失敗時はキャッシュをリセットする。
- **コンテンツ同期** (`sync.ts`): 学習開始時に資格単位のカタログで `contentVersions` テーブルを同期する。`getContentProgress` は監修済みかつ現行バージョンの問題・カードだけを進捗・復習キューに反映する。
- **バックアップ** (`backup.ts`): 17 テーブルの JSON エクスポート / インポート、履歴 CSV、資格単位・全体リセット、ブラウザ推定容量の取得を行う。
- **デモ** (`demo/seed-demo.ts`): デモ専用 DB に 60 日分の決定論的サンプルを生成する。詳細は `DEMO_MODE.md`。

### 3.6 Content 層

- `content/` の JSON は正本であり、`src/` に教材本文を直書きしない。
- 主な配置は `content/exams/<examId>/exam-config.json` と、その配下の `questions/`・`flashcards/`・`lessons/`・`diagrams/` である。
- 共通教材は `content/services/`、`content/comparisons/`、`content/diagrams/` にも置ける。ファイルパス判定は `identifyContentFile` が行う。
- 教材は `reviewStatus` を持ち、通常の学習・模試・復習・統計・デモは `verified` のみを使う。詳細は `CONTENT_SCHEMA.md` と `CONTENT_REVIEW.md`。

### 3.7 PWA 層

- `vite.config.ts` の `VitePWA` が `manifest.webmanifest` と Workbox の Service Worker を生成する。
- `base: './'`、`manifest.start_url: './'`、`scope: './'` により、サブパス配信でも動作する。
- 更新は自動リロードせず、`UpdateBanner`（`useRegisterSW`）が「新しい版があります」を表示する。`/practice/session` と `/exams/:examId`（`/exams/history` を除く）では更新ボタンを出さず、演習・模試の終了後に反映する。
- オフライン状態は `useOnlineStatus`（`online` / `offline` イベント）で検知し、`Topbar` に帯を表示する。詳細は `PWA.md`。

## 4. 資格非依存設計

CloudDrill は特定の資格コードを UI ロジックに直接埋め込まず、`LearningContext`（`mode` / `examId` / `generation`）と `ExamConfig` を基準に動作する。

- すべての学習データテーブルは `examId` を持ち、インデックスまたは複合キーで資格ごとに分離される。`userSettings` だけが資格横断の単一レコード（`id: 'settings'`）である。
- 教材は `examId` または `examIds` を持ち、`scopeCatalog(catalog, examId)` が資格単位のカタログを切り出す。
- 模試の出題数・試験時間・採点対象数・分野配分は `ExamConfig`（`exam-config.json`）から読む。`selectMockQuestions` や `allocateByRemainder` は資格固有の定数を持たない。
- 画面のルートは `/exams/:examId` など資格 ID をパラメータで受け取る。
- 一方、現時点で資格固有の記述が残る箇所は次のとおりである。新規資格追加時はここも更新する必要がある。
  - `src/app/preferences.ts` の `CERTIFICATIONS`（`CLF-C02` / `SAA-C03` と `examId` の対応、`codeFor` の既定値）。
  - `scripts/validate-content.ts` の必須資格チェック（`clf-c02`、`saa-c03`）。
  - `src/services/content/catalog.ts` の旧配置パス判定（`content/questions/clf|saa`）。
  - `src/features/architecture/catalog.ts` の `loadDiagramContent`（`clf-c02` / `saa-c03` を明示的にマージ）。
  - `src/services/demo/seed-demo.ts` の `demoExamIds`。
  - `src/features/settings/references-page.tsx` の公式リンク集。

## 5. 技術選定と理由

| 領域 | 採用技術 | 主な理由 |
| --- | --- | --- |
| 言語・型 | TypeScript `~6.0.3`（strict、`noUncheckedIndexedAccess` など） | 教材・状態・DB 行の型不整合をコンパイル時に検出する |
| UI | React `19` + React Router `7`（`createHashRouter`） | 静的配信でサーバーリライト不要。画面分割は `React.lazy` |
| ビルド | Vite `8`（`base: './'`、`rolldownOptions` のコード分割） | 相対パス出力でサブパス配信に対応。react / charts / dnd / data を分割 |
| スタイル | Tailwind CSS `v4`、Radix UI、Lucide React、`clsx` / `tailwind-merge` | トークン化された UI とアクセシブルな部品、同梱アイコン |
| 状態 | Zustand `5` | 軽量な学習コンテキスト、画面設定、データ更新番号の管理 |
| 永続化 | Dexie `4`（IndexedDB） | 複数テーブル・複合インデックス・トランザクションをブラウザ内で扱える |
| 検証 | Zod `4` | 教材・DB 行・バックアップの一元検証。型推論と実行時検証を共有 |
| グラフ | Recharts `3` | ダッシュボード・統計のグラフ描画（遅延読み込み） |
| 動き | Motion `15` | `MotionConfig` で `prefers-reduced-motion` と設定に連動 |
| ドラッグ＆ドロップ | `@dnd-kit/core` / `sortable` / `utilities` | 構成図の配置式・順序式の操作とキーボード代替 |
| PWA | `vite-plugin-pwa` + Workbox | 同一オリジンの事前キャッシュと更新プロンプト制御 |
| フォント | `@fontsource-variable/inter` / `jetbrains-mono` | 実行時の外部フォント配信を避け、同梱で配信する |
| テスト | Vitest、Testing Library、Playwright、`fake-indexeddb` | 純粋ロジック・DB トランザクション・コンテンツ検証・E2E の土台 |
| パッケージ管理 | pnpm `10.33.2`、Node.js `>=22.12` | `pnpm-lock.yaml` で固定。`npm install` は使わない |

外部サービス（BaaS、外部 DB、認証、解析、CDN、Web フォント配信、AI API）は採用していない。実行時の通信は同一オリジンの静的アセット取得と、利用者が明示的に開く参考リンク遷移のみである。

## 6. 処理フロー

### 6.1 起動時

1. `public/theme-init.js` が現在モードの `clouddrill:preferences:<mode>`（後方互換ミラーを含む）を読み、テーマと `reduceMotion` を `<html>` に反映する。
2. `src/app/learning.ts` が読み込まれた時点で `apply()` を実行し、`usePreferences` の `certification` と `mode` を `useLearningContext` に反映する。さらに `usePreferences.subscribe(apply)` で変更を購読する。
3. `App` がハッシュルーターを描画する。画面は `useLearningData` で `loadStudyContent` や各機能のローダーを呼ぶ。
4. `loadStudyContent` は次の 3 つを並行取得する。
   - `loadContentForLearning(context)`: カタログ全体を読み込み、`syncContentVersions` で `contentVersions` を更新し、`verified` のみを返す。
   - `loadUnverifiedContent(examId)`: `draft` / `reviewed` / `needs_revision` を返す（プレビュー用。画面側で `needs_revision` を除外する）。
   - `loadContentCatalog()`: 全資格のカタログ（関連リンク・別資格の構成図表示などに使用）。

### 6.2 回答の記録

1. 演習画面が `commitAnswer` を呼び、`finalizeAnswer(context, input)` に遷移する。
2. `finalizeAnswer` は `answerHistories`・`questionProgress`・`reviewSchedules`・`dailyStats`・`xpTransactions`・`contentVersions`・`achievements` を 1 つの `rw` トランザクションで更新する。
3. 同じ `eventId` の再送は既存の `answerHistories` を返して冪等になる。問題の現行バージョン・`verified` 状態は `assertActiveMaterial` で確認する。
4. 回答スナップショット（`AnswerSnapshot`）を保存するため、後から教材が改訂・廃止されても過去の解答・模試結果は当時の内容を保持する。

### 6.3 モード・資格の切り替え

- `switchExam(examId)` は `usePreferences.setCertification(codeFor(examId))` を呼び、購読経由で `useLearningContext.selectExam` が走る。
- `switchMode(mode)` は `usePreferences.setMode(mode)` を呼び、`demo` の場合は `initDemo(false)` でデモ DB を初期化（未作成時のみ）する。
- コンテキスト変更で `generation` が増加し、進行中のトランザクションは中断、古い非同期結果は画面で破棄される。

## 7. 新規資格追加マニュアル

1. **資格設定を追加する**: `content/exams/<examId>/exam-config.json` を作成する。`id` はディレクトリ名と一致させ、`code` は `^[A-Z][A-Z0-9]*-[A-Z][0-9]+$` に従う。`domains` の `weightPercent` 合計は 100、`questionCount = scoredCount + unscoredCount`、`scoring.passingScore` は範囲内に収める。
2. **教材を追加する**: 同じ `content/exams/<examId>/` 配下に `questions/*.json`、`flashcards/*.json`、`lessons/*.json`、`diagrams/*.json` を配置する。各教材の `examId`（または `examIds`）を設定と一致させる。詳細は `CONTENT_SCHEMA.md`。
3. **コード側の固定一覧を更新する**:
   - `src/app/preferences.ts` の `CERTIFICATIONS` に `{ code, examId, name }` を追加する。
   - `scripts/validate-content.ts` の必須資格チェック（現在 `clf-c02` / `saa-c03` 固定）を更新する。
   - `src/features/architecture/catalog.ts` の `loadDiagramContent` が全資格の構成図をマージするように更新する（現状は CLF / SAA を明示列挙）。
   - 必要に応じて `src/services/demo/seed-demo.ts` の `demoExamIds`、`src/services/content/catalog.ts` の旧パス判定、`src/features/settings/references-page.tsx` の参考リンクを更新する。
4. **検証する**: `pnpm content:validate`（エラー 0）、`pnpm test:content`、`pnpm typecheck`、`pnpm lint`、`pnpm build` を実行する。画面追加・変更がある場合は `DESIGN.md` に従い `node scripts/design-scan.mjs` の対象も確認する。
5. **確認する**: 通常画面・模試・復習・統計・デモのすべてで新資格が選べ、既存資格のデータと混ざらないことを確認する。

## 8. 問題追加マニュアル

1. **配置先を決める**: 推奨は `content/exams/<examId>/questions/<任意のファイル名>.json` に配列で追加する。旧配置 `content/questions/clf/...` または `content/questions/saa/...` も `identifyContentFile` が対応するが、新規追加は資格ディレクトリ配下が明確である。
2. **必須項目を埋める**: `CONTENT_SCHEMA.md` の `Question` に従い、`id`、`examId`、`exam`（試験コード、例 `CLF-C02`）、`domain`（分野 ID またはコード）、`category`、`difficulty`、`type`、`question`、`scenario`、`requiredAnswers`、`options`、`correctAnswers`、`explanation`、`optionExplanations`、`references`、`reviewStatus`、`lastVerifiedAt`、`version` などを設定する。
   - `optionExplanations` は全選択肢 ID を過不足なく持ち、各解説を空にしない。
   - 選択肢テキストは NFKC 正規化・小文字化して重複しないこと。
   - `single` は `requiredAnswers = 1`、`multiple` は `requiredAnswers >= 2` で、`correctAnswers.length = requiredAnswers`。
   - `verified` にする場合は `lastVerifiedAt` が必須。それ以外は `null` にできる。
3. **レビュー状態を守る**: 新規問題は `draft` から始め、`CONTENT_REVIEW.md` の状態遷移（一次レビュー → 独立技術監修）に従う。`verified` を直接編集せず、修正時は `needs_revision` に戻して `version` を上げる。
4. **自動検証を実行する**: `pnpm content:validate` でエラーを 0 にする。`pnpm report:content` で状態別・分野別・難易度別のカバレッジを確認する。警告（重複類似・配分不足・難易度偏りなど）は内容を確認して調整する。
5. **画面で確認する**: `pnpm dev` で問題一覧・演習（通常／技術監修前プレビュー）・模試・復習を確認する。プレビュー教材は学習記録に保存されない。`verified` にした問題だけが通常の演習・模試・復習・統計・デモに載る。
