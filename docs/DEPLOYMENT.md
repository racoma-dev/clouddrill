# DEPLOYMENT.md — ローカル起動・本番ビルド・無料静的ホスティング公開

最終更新: 2026-12-31 / 状態: GitHub Pages 初回公開済み・P10-08 実測完了（公開 URL `https://racoma-dev.github.io/clouddrill/`、Cloudflare DNS による独自ドメイン接続のみ未実施）

> **重要**: 2026-12-31 に利用者が **GitHub Pages（Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions 自動デプロイ）** および Cloudflare DNS 管理の `racoma.dev` サブドメイン接続を承認し（`DECISIONS.md` ADR-0010）、同日に **GitHub Pages へ初回公開**した。公開 URL は `https://racoma-dev.github.io/clouddrill/`（HTTPS 強制）、初回デプロイは `.github/workflows/deploy-pages.yml` の GitHub Actions Run `#52904315505`（build 47s / deploy 8s、`typecheck` / `lint` / `test:unit` / `test:content` / `build` / `deploy-pages` 全ステップ成功）、公開後疎通確認（P10-08）も同日実測完了した（4.3.3）。ただし、エージェント・実装担当による公開後の `git push`・PR 作成・デプロイ実行・リポジトリ公開設定変更は、**個別の明示的な許可があるまで禁止**である（`AGENTS.md`）。**独自ドメイン `clouddrill.racoma.dev` の接続（4.3.2）は CNAME 未設定のため未実施**であり、次の任意設定である。

## 1. 前提環境

- Node.js `>=22.12`（`package.json` の `engines`）
- pnpm `10.33.2`（`packageManager` 指定。`pnpm-lock.yaml` をコミットし、`npm install` は使わない）
- 実行時にサーバーサイド・データベース・認証・API キー・環境変数は不要。静的な成果物（HTML / CSS / JS / JSON 同梱 / SVG / PNG / WOFF2 / Web App Manifest / Service Worker）のみで動作する。
- ビルド時に必要な環境変数はない（`.env` を作る必要はない）。秘密情報・API キーを設定しない。

## 2. ローカル起動手順

```bash
# 依存関係のインストール（ロックファイルに厳密に従う）
pnpm install --frozen-lockfile

# 開発サーバーの起動（http://localhost:5173 など Vite の表示する URL）
pnpm dev
```

- ルーティングはハッシュ方式（`#/`）なので、`http://localhost:5173/#/practice` のようにアクセスする。
- 開発時のみ `/ui-kit`（UI 部品一覧）のルートが追加される（`import.meta.env.DEV` のとき）。本番ビルドには含まれない。
- PWA の Service Worker 登録とオフライン動作は、本番ビルドを `pnpm preview` などで配信して確認するのが基本（`vite.config.ts` に `devOptions` の設定はない）。Service Worker は HTTPS または `localhost` / `127.0.0.1` でのみ動作する。

### 2.1 検証コマンド（`package.json`）

| 目的 | コマンド |
| --- | --- |
| 型チェック | `pnpm typecheck`（`tsc -b`） |
| Lint | `pnpm lint`（`eslint . --max-warnings 0`） |
| 単体テスト | `pnpm test` / `pnpm test:unit`（Vitest。`test:unit` は `tests/content/**` などを除外） |
| コンテンツテスト | `pnpm test:content`（Vitest `tests/content`） |
| 教材検証 | `pnpm content:validate` / `pnpm validate:content`（`tsx scripts/validate-content.ts`） |
| 教材レポート | `pnpm report:content`（`tsx scripts/report-content.ts`） |
| E2E テスト | `pnpm test:e2e`（Playwright。`tests/e2e` が未整備でも `--pass-with-no-tests`） |
| 本番ビルド | `pnpm build`（`tsc -b && vite build`） |
| ビルドのプレビュー | `pnpm preview` |

- テストの実行結果・合否は `docs/PROGRESS.md` / `docs/TEST_REPORT.md` 等の記録を参照する。未実行の検証を本書で成功扱いしない。
- Playwright の設定（`playwright.config.ts`）は `tests/e2e` を対象に、`pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort` を `webServer` として起動する。

## 3. 本番ビルド

```bash
pnpm install --frozen-lockfile
pnpm build
```

- `pnpm build` は `tsc -b` の成功後に `vite build` を実行し、`dist/` に静的ファイルを出力する。
- 主な出力: `dist/index.html`、`dist/assets/*`（JS / CSS / フォント等）、`dist/icons/*`、`dist/favicon.svg`、`dist/manifest.webmanifest`、`dist/sw.js`、`dist/workbox-*.js`。
- `vite.config.ts` の設定:
  - `base: './'` — アセット参照を相対パスにし、サブパス配信（GitHub Pages の `https://<user>.github.io/<repo>/` 等）に対応する。
  - `build.target: 'es2022'`
  - `rolldownOptions.output.codeSplitting.groups` で `react`、`charts`（Recharts / d3 等）、`dnd`（@dnd-kit）、`data`（dexie / zod / date-fns）を分割する。
  - `VitePWA` が Workbox の Service Worker と Manifest を生成する。
- ビルド成果物 `dist/` は `.gitignore` に含まれており、リポジトリにコミットしない。配布・アップロードはビルドした成果物を対象に行う。

### 3.1 ビルドのローカル確認

```bash
pnpm preview --host 127.0.0.1 --port 4173
# または
python3 -m http.server 4173 -d dist
```

- ハッシュルーティングのため、サーバー側の SPA リライト設定（すべてのパスを `index.html` に返す設定）は不要である。
- サブパス配信の確認: `dist/` を適当なディレクトリ配下（例: `site/clouddrill/`）に置いて静的サーバーで配信し、相対パスでアセットが読み込まれることを確認する。
- PWA / オフライン確認は HTTPS または `localhost` / `127.0.0.1` で行う。独自の `runtimeCaching` はなく、同一オリジンの事前キャッシュのみで動作する。

## 4. 無料静的ホスティングでの公開手順（承認後）

### 4.0 採用ホスティング（2026-12-31 確定）

- **採用: GitHub Pages**（Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions）
  - 初回・通常の配信 URL: `https://racoma-dev.github.io/clouddrill/`（プロジェクトページのサブパス配信）
  - カスタムドメイン接続後: `https://clouddrill.racoma.dev/`（例。Cloudflare DNS 設定と GitHub 側の Custom domain / Enforce HTTPS 完了後）
- **予備: Cloudflare Pages**（Private リポジトリ要件・帯域超過・HTTP レスポンスヘッダーが必要になった場合の移行先）
- 2026-12-31 時点の状態: ワークフロー `.github/workflows/deploy-pages.yml` により **GitHub Pages へ初回公開済み**（Run `#52904315505`、build 47s / deploy 8s、全ステップ成功）。**公開後疎通確認（P10-08）も実測完了**（4.3.3）。**Cloudflare DNS 設定・Custom domain / Enforce HTTPS 設定・TLS 証明書発行・`https://clouddrill.racoma.dev/` での疎通確認は未実施**（CNAME 未設定のため独自ドメインは未接続、次の任意設定）。

### 4.1 共通の公開前チェック

公開は次のすべてを満たし、利用者の明示許可を得てから行う。

1. `pnpm install --frozen-lockfile`、`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm content:validate`、`pnpm build` が成功している（結果を記録する）。
2. `pnpm preview` およびローカル静的サーバーで主要導線（オンボーディング、演習、模試、復習、図鑑、比較、構成図、単語カード、レッスン、設定、データ管理、デモ、ヘルプ）を確認する。
3. `COST.md` 5.2 の外部非依存チェック（ソース検査、実行時リクエスト監査、オフライン動作、データローカル性、CSP 方針、依存ライセンス）を実施・記録する。
4. 公開先の無料枠・利用規約・アカウント条件（クレジットカード不要か、無料サブドメイン、帯域・ビルド回数・ファイル数、非商用条件等）を公式情報で再確認し、`DECISIONS.md` ADR-0010 と `PROGRESS.md` に確認日・結果を記録する。
5. 公開操作（アップロード、デプロイ、リポジトリ公開、自動デプロイ有効化、push、PR 作成）について利用者の明示許可を得る。
6. 自動デプロイ（push 契機）は 2026-12-31 に承認された GitHub Pages 用ワークフロー（`.github/workflows/deploy-pages.yml`）の範囲に限定する。

### 4.2 Cloudflare Pages（予備）

`docs/COST.md` のとおり、2026-12-31 の採用確定により **予備** へ移行した。Private リポジトリ要件が生じた場合・GitHub Pages の帯域超過時・HTTP レスポンスヘッダー設定が必要な場合の移行先。無料枠の帯域が大きく、Direct Upload ならリポジトリを公開せずに配信できる。

- Direct Upload を使う場合:
  1. ローカルで `pnpm build` を実行する。
  2. Cloudflare ダッシュボードの Pages で新規プロジェクトを作成し、Direct Upload で `dist/` をアップロードする。
  3. 無料の `*.pages.dev` サブドメインで公開される。独自ドメインは設定しない（費用を発生させない）。
- Git 連携を使う場合（利用者承認後）:
  - Build command: `pnpm build`
  - Build output directory: `dist`
  - 環境変数は不要。Node.js のバージョンが `>=22.12` を満たすか確認する。
  - 自動デプロイを有効にする場合は承認を得る。
- 公開後に HTTPS で Service Worker・オフライン動作・主要導線・コンソールエラーを確認する。

### 4.3 GitHub Pages（採用ホスティング）

- 2026-12-31 の利用者承認により、Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions を採用した。無料利用には Public リポジトリが必要であり、その公開に利用者が合意済み。ソース・教材は公開されるため、秘密情報・個人情報を置かない。
- プロジェクトページはサブパス配信（`https://racoma-dev.github.io/clouddrill/`）になるが、`vite.config.ts` の `base: './'` と `HashRouter`、`index.html` の `<meta http-equiv="Content-Security-Policy">` により **アプリ側の改修は不要**。
- GitHub Pages は HTTP レスポンスヘッダーをカスタム設定できないため、CSP は `<meta>` 方式を維持する。
- 公開後は `https://racoma-dev.github.io/clouddrill/#/` のように `#/` 付きで遷移する。
- `public/CNAME` は作成しない。DNS の CNAME レコード設定前に `CNAME` ファイルを置くと GitHub Pages の TLS 証明書発行が失敗するため、カスタムドメインは GitHub リポジトリ Settings > Pages > Custom domain から設定する（4.3.2）。

#### 4.3.1 GitHub Actions ワークフロー（`.github/workflows/deploy-pages.yml`）

2026-12-31 に作成した自動デプロイ用ワークフロー。秘密鍵・API キー・外部サービス課金・実行時の外部通信は含まず、GitHub 標準の OIDC（`id-token: write`）で Pages にデプロイする。

- **名前**: `Deploy CloudDrill to GitHub Pages`
- **トリガー**: `push`（`branches: [main]`）および `workflow_dispatch`（手動実行）
- **権限**: `contents: read`、`pages: write`、`id-token: write`
- **同時実行制御**: `concurrency: group: pages`、`cancel-in-progress: false`（配信中に後続をキャンセルせず待機）
- **`build` ジョブ**（`ubuntu-latest`）:
  1. `actions/checkout@v4`
  2. `pnpm/action-setup@v4`（`package.json` の `packageManager: pnpm@10.33.2` を自動参照。`version` は重複指定しない）
  3. `actions/setup-node@v4`（`node-version: 22`、`cache: pnpm`）
  4. `pnpm install --frozen-lockfile`
  5. `pnpm typecheck` → `pnpm lint` → `pnpm test:unit` → `pnpm test:content` → `pnpm build`
  6. `touch dist/.nojekyll`（Jekyll 処理を無効化し、アンダースコア始まり等のファイルも配信）
  7. `actions/configure-pages@v5`
  8. `actions/upload-pages-artifact@v3`（`path: dist`）
- **`deploy` ジョブ**（`ubuntu-latest`、`needs: build`）:
  - `environment`: `name: github-pages`、`url: ${{ steps.deployment.outputs.page_url }}`
  - `actions/deploy-pages@v4`（`id: deployment`）

初回導入時の GitHub 側設定（利用者または許可された担当が実施）:

1. リポジトリの Settings > Pages > Build and deployment で **Source を「GitHub Actions」** に設定する。
2. `main` ブランチへ push するか、Actions タブから `Deploy CloudDrill to GitHub Pages` を `workflow_dispatch` で実行する。
3. ワークフロー成功後、`https://racoma-dev.github.io/clouddrill/` で疎通・HTTPS・Service Worker・主要導線を確認する（**2026-12-31 に実施済み・4.3.3 参照**）。

#### 4.3.2 Cloudflare DNS で `racoma.dev` サブドメイン（例: `clouddrill.racoma.dev`）を接続する手順

`racoma.dev` は Cloudflare で取得・DNS 管理済みのドメイン。追加費用なしで GitHub Pages に接続する。**初回デプロイは 2026-12-31 に完了済み**であり、以下は **未実施の次の任意設定**（CNAME 未設定のため `clouddrill.racoma.dev` は未接続）である。

1. **Cloudflare ダッシュボード** → 対象ゾーン `racoma.dev` → **DNS** → Records で以下を追加する。
   - **Type**: `CNAME`
   - **Name**: `clouddrill`（結果は `clouddrill.racoma.dev`）
   - **Target**: `racoma-dev.github.io`
   - **Proxy status**: **DNS only（灰色雲）** にする
     - 理由: GitHub Pages の初回 TLS 証明書発行（Let's Encrypt）と自動更新の検証を通すため。オレンジ雲（Proxied）は証明書発行・更新の妨げになる。
   - TTL は Auto でよい。既存の `clouddrill` レコードがある場合は競合する A / AAAA / CNAME を削除してから追加する。
2. **GitHub リポジトリ** `racoma-dev/clouddrill` → **Settings > Pages > Custom domain** に `clouddrill.racoma.dev` を入力して **Save** する。
   - これは GitHub 側にカスタムドメインを登録する操作であり、`public/CNAME` を手動でコミットしない（GitHub が必要に応じて管理する。DNS 未設定のまま `CNAME` を先に置くと TLS 証明書発行が失敗する）。
3. GitHub の **DNS Check** が完了（`DNS check successful` 等）するまで待つ。伝播に時間がかかる場合は数十分〜数時間待って再確認する。
4. **Enforce HTTPS** を有効化する（TLS 証明書が発行・反映されてから。チェックボックスが選べない場合は証明書発行待ち）。
5. 接続後の確認:
   - `https://clouddrill.racoma.dev/` で HTTP 200・HTTPS 有効・`#/` ルーティング動作・Service Worker 登録・コンソールエラーなし・外部オリジン通信 0 を確認する。
   - 旧 URL `https://racoma-dev.github.io/clouddrill/` の扱い（リダイレクト等）を確認し、PWA のキャッシュ・学習データ（オリジン単位の `localStorage` / IndexedDB）がドメイン変更で引き継がれない点を案内する必要があるか判断する。
6. 問題時は Cloudflare の CNAME を削除し、GitHub Settings > Pages の Custom domain を解除して `https://racoma-dev.github.io/clouddrill/` 配信に戻す。

> **2026-12-31 時点の状態**: 初回デプロイ（4.3.1）と P10-08 疎通確認（4.3.3）は完了済み。一方、上記 Cloudflare DNS レコード追加（`CNAME` / `clouddrill` → `racoma-dev.github.io` / DNS only）・Custom domain 設定・DNS Check・Enforce HTTPS・`https://clouddrill.racoma.dev/` での疎通確認は **すべて未実施**（CNAME 未設定のため独自ドメインは未接続）。独自ドメインが利用可能と記録しない。

#### 4.3.3 公開後疎通確認（P10-08・2026-12-31 実測完了）

公開 URL `https://racoma-dev.github.io/clouddrill/`（HTTPS 強制）で以下を実測した。

- HTTP 確認: `curl -sI https://racoma-dev.github.io/clouddrill/` → `HTTP/2 200`、`strict-transport-security: max-age=31556952`。`manifest.webmanifest` は HTTP 200、`sw.js` は HTTP 200。
- Playwright（Chromium）実ブラウザ:
  - タイトル「ようこそ | CloudDrill」
  - `#/practice`・`#/services`・`#/diagrams`・`#/settings` の遷移およびリロードが正常
  - コンソールエラー 0・ページエラー 0
  - HTTP 4xx / 5xx 0
  - 外部オリジン通信 0
  - CSP 違反（`securitypolicyviolation`）0
  - Service Worker 登録確認（`count: 1`、`scope: https://racoma-dev.github.io/clouddrill/`）
- 記録: `PROGRESS.md` 第 6・8 章、`TEST_REPORT.md` 第 7 章、`TASKS.md` P10-08。

### 4.4 Netlify Free（代替候補）

- ビルドコマンド: `pnpm build`、Publish directory: `dist`。
- 環境変数は不要。Node.js バージョンが `>=22.12` であることを確認する。
- ハッシュルーティングのため `_redirects` 等の SPA リライト設定は不要。
- 無料枠・条件は変更されやすいため、公開判断時に最新の規約を確認する。自動デプロイは承認後にのみ有効化する。

### 4.5 Vercel Hobby（条件確認時のみ）

- Hobby プランは非商用・個人利用向けの条件がある。このアプリの利用形態が条件に合うと確認できた場合のみ候補にする。条件を満たさない場合は使用しない。

### 4.6 公開しない場合（ローカル配信）

- 公開しない選択も有効である。`pnpm build` の `dist/` をローカル静的サーバーで配信するか、社内・LAN 内で確認する。
- 月額 0 円・外部依存なしを維持できる。ただし LAN 配信を HTTPS 以外で行うと Service Worker が動かない場合がある。

## 5. 公開後の運用と制約

- 実行時に外部サービスへ通信しない構成を維持する。新しい依存・フォント・画像・解析・AI API を追加しない。
- 無料枠・規約変更は定期的（四半期ごと、通知時）に確認し、条件が変わった場合は別の無料静的ホストまたはローカル配信へ切り替える。有料プランへ自動移行しない。
- 公開 URL で新しいバージョンを配信すると、利用者の画面に更新通知が出る。演習中・模試中は更新が延期され、利用者が「更新する」を押したときに反映される（`PWA.md`）。
- 静的ホスティング側で新規の有料ドメイン・有料プラン・有料認証等を設定しない。費用が発生する変更は事前承認と `DECISIONS.md` への記録が必要。取得済み `racoma.dev` のサブドメイン接続（Cloudflare DNS の CNAME / DNS only）は 2026-12-31 に承認済みの無料構成であり、4.3.2 の手順に従う。
- 公開・デプロイ・`git push`・PR 作成は、その都度または指定された範囲で利用者の明示許可を得て行う。本書に手順があることを許可とみなさない。
