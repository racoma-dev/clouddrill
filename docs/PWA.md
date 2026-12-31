# PWA.md — PWA・オフライン利用・更新通知

最終更新: 2026-12-29 / 状態: 実装確認版（`vite.config.ts`、`index.html`、`src/components/layout/update-banner.tsx`、`src/components/layout/use-online-status.ts`、`src/components/layout/topbar.tsx`、`src/features/settings/help-page.tsx`、ビルド出力の確認に基づく）

本書は CloudDrill の PWA 構成、Service Worker のキャッシュ範囲、オフラインで使える機能と制限、更新通知の挙動、ブラウザ別のインストール手順と制約を記述する。

## 1. 構成

PWA は Vite プラグイン `vite-plugin-pwa`（`VitePWA`）で生成し、Service Worker は Workbox を使う。設定は `vite.config.ts` に集約されている。

### 1.1 基本設定

- `base: './'` — ビルド成果物のアセット参照を相対パスにし、サブパス配信（例: GitHub Pages のプロジェクトページ）でも動作させる。
- `registerType: 'prompt'` — 新しい Service Worker を検出しても自動で再読み込みしない。利用者が「更新する」を選んだときだけ反映する。
- `includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png']` — マニフェスト・アイコンとして事前に含めるアセット。
- 出力: 本番ビルドで `dist/index.html`、`dist/manifest.webmanifest`、`dist/sw.js`、`dist/workbox-*.js`、`dist/assets/*`、`dist/icons/*`、`dist/favicon.svg` が生成される（`dist/` は `.gitignore` 対象）。
- `devOptions` は設定していないため、Service Worker の登録・オフライン動作は主に本番ビルド（`pnpm build` / `pnpm preview`）または HTTPS 配信で確認する。

### 1.2 Web App Manifest

`vite.config.ts` の `manifest` とビルド出力 `manifest.webmanifest` の内容:

| 項目 | 値 |
| --- | --- |
| `name` / `short_name` | `CloudDrill` |
| `description` | `AWS認定資格（CLF-C02 / SAA-C03）の学習ワークベンチ` |
| `lang` | `ja` |
| `start_url` / `scope` | `./` |
| `display` | `standalone` |
| `background_color` | `#F6F8FC` |
| `theme_color` | `#2563EB` |
| `icons` | `icons/icon-192.png`（192x192）、`icons/icon-512.png`（512x512）、`icons/icon-maskable-512.png`（512x512、`purpose: 'maskable'`）、`favicon.svg`（`any`、`image/svg+xml`） |

`index.html` には `lang="ja"`、`viewport`（`viewport-fit=cover`）、`description`、`theme-color`（初期値 `#F6F8FC`）、`favicon.svg`、`apple-touch-icon`、タイトルがある。テーマカラーは `useApplyPreferences` がライト時 `#F6F8FC`、ダーク時 `#0B1120` に更新する。

### 1.3 Workbox の事前キャッシュ

```ts
workbox: {
  globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
  globIgnores: ['**/*-{cyrillic,greek,vietnamese}*.woff2', '**/*-extra-*.woff2'],
  cleanupOutdatedCaches: true,
  navigateFallback: 'index.html',
}
```

- `globPatterns` に従い、ビルド成果物の JS / CSS / HTML / SVG / PNG / WOFF2 / JSON を事前キャッシュする。
- 教材 JSON はビルド時に `import.meta.glob` で JS バンドルへ取り込まれる。実行時の `fetch` ではなく、キャッシュ対象の JS に同梱される。
- フォントは `@fontsource-variable/inter` と `@fontsource-variable/jetbrains-mono` を同梱する。欧文・数字中心の画面のため、キリル文字・ギリシャ文字・ベトナム語・extra の WOFF2 は `globIgnores` で事前取得対象から外す。
- `cleanupOutdatedCaches: true` で古い Workbox キャッシュを整理する。
- `navigateFallback: 'index.html'` により、オフライン時の画面遷移でも `index.html` を返す。ルーティングはハッシュ方式（`#/...`）なので、サーバー側のリライト設定は不要である。
- `runtimeCaching` は設定していない。外部オリジンのキャッシュや API キャッシュは行わない。

## 2. オフラインで利用できる範囲

一度オンラインでアプリを開き、Service Worker が事前キャッシュを完了した後は、次の範囲がネットワークなしで動作する。

- **動作する**: アプリの起動、ハッシュルーティングによる画面遷移、同梱教材（問題・解説・図鑑・比較・構成図・単語カード・レッスン）の閲覧、演習、模試、復習、学習計画、統計、実績、ノート、ブックマーク、設定、データ管理（JSON エクスポート、CSV 出力、JSON インポート、初期化）、デモモード。
- **学習データ**: すべて端末内の IndexedDB / `localStorage` に保存されるため、オフラインでも保存・読み出しできる。
- **動作しない / 制限**:
  - 参考資料画面（`/references`）の外部リンク先、教材の出典 URL など外部サイトへの遷移はインターネット接続が必要。
  - 初回アクセス時のダウンロード、Service Worker の初回インストール、新しいアプリ版の取得はオンラインが必要。
  - ブラウザの機能制限（プライベートウィンドウ、ストレージ容量超過、サイトデータ削除）がある環境では保存・読込が失敗する場合がある。
  - プッシュ通知、バックグラウンド同期、定期的なバックグラウンド更新は実装していない。

### 2.1 オフライン表示

`Topbar` が `useOnlineStatus()`（`online` / `offline` イベントを購読し、`navigator.onLine` を返す）を使い、オフライン時は次の帯を常時表示する。

> オフラインです。保存済みの内容は引き続き使えます。

## 3. 更新通知と模試中の更新延期

### 3.1 登録と検出

`src/components/layout/update-banner.tsx` が `useRegisterSW`（`virtual:pwa-register/react`）を使い、`needRefresh` と `updateServiceWorker` を受け取る。新しい Service Worker が待機状態になると `needRefresh[0]` が真になる。

### 3.2 表示と操作

- 更新が必要なとき、`Topbar` 内の `UpdateBanner` に次の文言を表示する。
  > 新しい版があります。
- 更新可能な画面では「更新する」ボタンを表示し、押すと `updateServiceWorker(true)` を呼んで新しい Service Worker を有効化・再読み込みする。
- 更新は自動で行われず、利用者の操作を待つ。実習中・模試中の回答が勝手にリロードで失われるのを防ぐためである。

### 3.3 演習中・模試中の延期

`useLocation().pathname` で現在のルートを判定し、次の画面では「更新する」ボタンを表示しない。

```ts
const busy = pathname === '/practice/session' || /^\/exams\/(?!history$)[^/]+$/.test(pathname);
```

- `/practice/session`: 演習中。更新ボタンを出さず、「新しい版があります。受験や演習を終えてから更新できます。」と案内する。
- `/exams/:examId`: 模試受験中（`/exams/history` は除外）。同じく更新を延期する。
- `/exams/:examId/result`（結果画面）やその他の画面はパターンに一致しないため、更新ボタンを表示できる。
- 演習・模試を終えて一覧やダッシュボードへ戻ると、同じ通知から「更新する」を押せる。

## 4. インストール手順とブラウザ別の制約

ヘルプ画面（`/help`「オフライン利用と PWA インストール」）で案内している手順を基本とする。独自の「インストール」ボタン（`beforeinstallprompt` の独自 UI）は実装していないため、ブラウザ標準の機能を使う。

### 4.1 デスクトップ（Chrome / Edge）

1. インターネット接続下で CloudDrill を HTTPS（またはローカルの `localhost` / `127.0.0.1`）で開く。
2. アドレスバーのインストールアイコン、またはメニューの「アプリをインストール」を選ぶ。
3. インストール後は独立したウィンドウ（`display: standalone`）で起動でき、読み込み済みの教材をオフラインで使える。

### 4.2 iOS / iPadOS（Safari）

1. Safari で CloudDrill を開く。
2. 共有ボタンから「ホーム画面に追加」を選ぶ。
3. ホーム画面のアイコンから起動する。

### 4.3 Android（Chrome など）

1. Chrome で CloudDrill を開く。
2. メニューの「アプリをインストール」または「ホーム画面に追加」を選ぶ。
3. ホーム画面またはアプリ一覧から起動する。

### 4.4 ブラウザ・環境ごとの制約

- **HTTPS または localhost が必須**: Service Worker はセキュアコンテキスト（`https://` または `http://localhost` / `127.0.0.1`）でのみ動作する。`pnpm preview` を LAN の IP アドレスや HTTP で開くと、オフラインキャッシュや更新通知は動作しない場合がある。本番相当の確認は HTTPS のプレビュー／ホスティングで行う。
- **インストール UI の違い**: デスクトップ Chrome / Edge はインストール可能条件を満たすとアドレスバー等に UI を出すが、ブラウザ・OS・バージョンによって表示場所や名称が異なる。Safari（iOS）は「ホーム画面に追加」のみで、インストールプロンプトは出ない。Firefox のデスクトップ版は PWA のインストール機能を標準では提供しない（タブで利用する）。
- **アプリを削除しても学習データは残る場合がある**: 学習データはブラウザのサイトデータ（IndexedDB / `localStorage`）にある。PWA をアンインストールしてもサイトデータが残る限りデータは残るが、ブラウザの「サイトデータを削除」や履歴・閲覧データの消去では失われる。逆に、サイトデータを消すとアプリを残していても学習履歴は消える。
- **共有端末・複数ブラウザ**: インストールしたアプリとブラウザタブは同じオリジンのストレージを共有するが、別ブラウザ・別プロファイル・別端末とは同期しない。移行は JSON バックアップ／インポートで行う。
- **ストレージ容量**: ブラウザのストレージ上限と空き容量に依存する。容量超過時は保存が失敗し、画面がエラーを表示する。データ管理画面から不要データの初期化またはバックアップを行う。
- **オフライン時の外部リンク**: 出典 URL・参考資料の外部リンクはオフラインでは開けない。アプリ本体は外部通信を行わないため、オフラインでも動作する範囲に影響しない。
- **更新の反映**: 画面を開いたままにすると新しい版の検知が遅れる場合がある。オンラインで再読み込みすると検知しやすい。更新を延期している間も、保存済みデータは現在の版のスキーマで読み書きされる。
