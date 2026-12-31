# COST.md — 月額 0 円運用・外部サービス非依存

最終更新: 2026-12-31 / 状態: GitHub Pages 初回公開済み・P10-08 実測完了（公開 URL `https://racoma-dev.github.io/clouddrill/`、外部通信 0・月額 0 円維持。独自ドメインは DNS 未設定で未接続）
関連: `REQUIREMENTS.md`（完全無料運用制約）、`DECISIONS.md`（ADR-0001 / 0007 / 0009 / 0010）、`DEPLOYMENT.md`、`AGENTS.md`（禁止事項）。

## 1. 方針

- **学習者は無料**: 有料プラン、課金、広告、アフィリエイト、有料コンテンツなし。
- **運営者の月額維持費は 0 円**: 必須の支出をゼロにする。有料オプション・有料ドメイン・有料プランへ自動移行しない。
- **外部サービスに依存しない**: 実行時にアプリが通信するのは、静的ファイルを配信するホスト（同一オリジン）のみ。ホストは交換可能な静的ファイル配信先に過ぎない。
- **開発・制作コストの扱い**: 開発に使う AI モデル・PC・電気代等はアプリの月額維持費に含めない（開発環境側の負担）。アプリ自体は有料 AI API や外部 API を実行時に呼び出さない。

## 2. 月額 0 円アーキテクチャ

```text
[ビルド時（開発端末 / 無料 CI は任意）]
  content/*.json（オリジナル教材）
        │  content:validate / ビルド時に同梱
        ▼
  dist/（HTML・CSS・JS・JSON・SVG・画像のみの静的ファイル）
        │  アップロード（利用者承認後のみ）
        ▼
[無料の静的ホスティング or ローカル静的サーバー]
        │  同一オリジンの静的ファイル取得のみ
        ▼
[学習者のブラウザ]
  ├─ UI（React SPA、ハッシュルーティング）
  ├─ 学習ロジック（採点・間隔反復・計画をすべてクライアントで実行）
  ├─ PWA Service Worker（同一オリジンのアセットを事前キャッシュ）
  └─ 端末内ストレージ（設定: localStorage / 学習履歴: IndexedDB、デモは分離）
        ・ログインなし
        ・バックエンドなし
        ・外部 DB なし
        ・API キーなし
        ・解析 / 広告 / 外部フォント / CDN なし
```

- 教材データはビルド時にアプリへ同梱する。実行時の取得先は同一オリジンの静的アセットのみ。
- 学習データの保存・復元・エクスポート・インポートはすべてブラウザ内で完結する。
- サーバーサイドの処理、データベース、認証、メール、プッシュ通知、AI API 呼び出しは存在しない。

## 3. 費用内訳

| 項目 | 月額 | 前提・条件 |
| --- | --- | --- |
| 静的ホスティング | **0 円** | **GitHub Pages（採用）** の無料枠（Public リポジトリ、1 GB、帯域目安 100 GB/月）の範囲内。2026-12-31 公開済み。`https://racoma-dev.github.io/clouddrill/` で配信（HTTPS 強制） |
| 独自ドメイン | **0 円** | `racoma.dev` は取得済みの既存ドメインで、そのサブドメイン（`clouddrill.racoma.dev`）を Cloudflare DNS の CNAME（DNS only）で接続する方針。**2026-12-31 時点では CNAME 未設定のため未接続**（次の任意設定）。新規のドメイン取得・有料プランは行わない |
| TLS/HTTPS 証明書 | **0 円** | 無料ホスティングの標準機能（自動証明書） |
| バックエンド / サーバーレス | **0 円** | 使用しない |
| データベース / BaaS | **0 円** | 使用しない（Supabase / Firebase 等を導入しない） |
| 認証・ログイン | **0 円** | 使用しない |
| 外部 AI API / 有料 API | **0 円** | 使用しない（実行時の AI 呼び出しなし） |
| フォント・アイコン・画像 | **0 円** | Inter Variable / JetBrains Mono Variable（SIL OFL 1.1、`@fontsource-variable` で同梱）、和文は端末書体、アイコンは Lucide React と自作 SVG |
| 解析・監視・広告 | **0 円** | 導入しない（利用状況の外部送信なし） |
| 通知・メール | **0 円** | 使用しない（計画・復習は画面内表示のみ） |
| ビルド・CI | **0 円** | 開発端末でローカル実行。GitHub Actions は Public リポジトリで無料（標準ランナー）。有料枠・追加課金なし |
| ドメイン以外の運用ツール | **0 円** | 有料ツール・有料プランを必須にしない |
| **合計（必須）** | **0 円 / 月** | 上記条件を守る限り |

- 開発環境の AI 利用料・端末代・通信費は上記に含めない（アプリの維持費ではない）。
- 費用が 1 円でも発生する変更（有料プラン、カスタムドメイン、有料 API、有料フォント、広告除去課金等）は、事前に利用者の明示承認を得て `DECISIONS.md` に記録する。承認なく導入しない。

## 4. 無料静的ホスティングの選択肢と条件

> 以下の無料枠・条件は **2026-12 時点の目安**であり、各サービスの利用規約・料金は変更される。採用ホスティングについては 2026-12-31 に確認し、`DECISIONS.md` ADR-0010 に記録した。数値は保証ではないため、公開後も定期確認する。

**採用ホスティング: GitHub Pages（Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions、2026-12-31 確認・利用者承認済み）**

| 候補 | 無料枠の目安（2026-12 時点） | 長所 | 注意点・条件 |
| --- | --- | --- | --- |
| **GitHub Pages**（採用） | Public リポジトリで無料、公開サイト 1 GB、帯域 100 GB/月（ソフトリミット）、ビルド 10 回/時、静的ファイルのみ。GitHub Actions も Public リポジトリは標準ランナー無料 | GitHub リポジトリと一体化し CI で検証してから配信。無料サブドメイン `*.github.io`、HTTPS 標準。`gh` CLI 認証済みで追加契約不要 | **無料で使うには Public リポジトリが必要**（利用者承認済み）。ソース・教材が公開される。独自の HTTP レスポンスヘッダー設定不可（CSP は `<meta>` で対応済み）。カスタムドメインの TLS 発行・Enforce HTTPS 完了までは独自ドメインで HTTPS 配信できない |
| **Cloudflare Pages**（予備） | 静的リクエスト・帯域は無制限（合理的利用の範囲）、ビルド 500 回/月、ファイル数 20,000、1 ファイル 25 MiB 目安 | 無料枠の帯域制限が実質なく、Direct Upload と Git 連携の両方に対応。無料の `*.pages.dev` サブドメイン。プライベートリポジトリも接続可能 | Cloudflare アカウントが必要（無料）。Private リポジトリ要件が生じた場合・帯域超過時・HTTP レスポンスヘッダーが必要な場合の移行先。Git 連携の自動デプロイは公開許可後にのみ有効化する |
| **Netlify Free** | 帯域 100 GB/月、ビルド 300 分/月 目安 | シンプルな Git 連携、無料サブドメイン、HTTPS | 無料枠の数値・条件が変わりやすい。ビルド超過時の挙動を確認。自動デプロイに注意 |
| **Vercel Hobby** | 帯域 100 GB/月 目安の無料 Hobby プラン | 静的配信が簡単 | Hobby は**非商用・個人利用向け**の条件。条件に合わない場合は使用しない。規約・数値の確認必須 |
| **ローカル静的配信**（公開しない場合） | 0 円 | 外部サービス・アカウント一切不要。`dist/` をローカルサーバーで配信、または LAN 内で確認 | インターネット公開はされない。利用者自身の端末で使う場合の配布方法を別途検討（ファイル配布はハッシュルーティングで動作可） |

### 4.1 選定条件（公開前に確認するチェックリスト）

- [ ] 静的ファイルのみで動作する（サーバーサイド関数・エッジ関数・環境変数を必要としない）。
- [ ] 無料プランで開始でき、クレジットカード登録が必須でない。
- [ ] 無料の HTTPS とサブドメインが使える（独自ドメインを必須にしない）。
- [ ] 利用規約が本プロジェクトの利用形態（非商用の無料学習ツール）に適合する。
- [ ] 帯域・ビルド回数・ファイル数・リポジトリ公開条件を確認し、想定規模（静的ファイル数 MB 程度）で無料枠内に収まる。
- [ ] 自動デプロイ（push 契機）は承認済み範囲（GitHub Pages 用 `.github/workflows/deploy-pages.yml`）に限定する。
- [ ] 成果物をいつでも別ホストへ移せる（ホスト固有 API・リライト設定に依存しない）。
- [ ] ハッシュルーティングのため、サーバー側の SPA リライト設定を不要にしている。
- [ ] GitHub Pages のプロジェクトページのようにサブパス配信になる場合、`base` 設定とアセットパスを確認している。
- [ ] 公開（またはリポジトリ公開設定の変更）は、利用者の明示許可を得ている。

### 4.2 採用構成と代替

- **採用（2026-12-31 利用者承認済み・同日公開済み）: GitHub Pages** — Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions（`.github/workflows/deploy-pages.yml`）。公開 URL は `https://racoma-dev.github.io/clouddrill/`（GitHub Actions Run `#52904315505`、build 47s / deploy 8s、全ステップ成功）。Cloudflare DNS で `racoma.dev` のサブドメイン（`clouddrill.racoma.dev`）を CNAME（DNS only）で接続する設定は **未実施（CNAME 未設定のため未接続、次の任意設定。手順は `DEPLOYMENT.md` 4.3.2）**。追加費用なし。
- **予備: Cloudflare Pages** — Private リポジトリ要件・帯域超過・HTTP レスポンスヘッダー設定が必要になった場合の移行先。無料枠の帯域が大きく、Direct Upload でリポジトリ公開なしに配信できる。
- その他の候補: Netlify Free、Vercel Hobby（非商用条件を確認できる場合のみ）。
- 公開しない選択も尊重する。その場合もローカル配信・静的ファイルとしての動作確認を行い、月額 0 円を維持する。
- 無料枠の変更・停止時: 別の無料静的ホスティング（予備の Cloudflare Pages 等）へ成果物を移すか、ローカル配信に切り替える。有料プランへ自動アップグレードしない。

## 5. 外部サービス非依存の証明

### 5.1 依存の分類

| 層 | 依存 | 実行時の外部依存 | 根拠・代替 |
| --- | --- | --- | --- |
| コンテンツ | `content/*.json` をビルド時に同梱 | なし | 実行時に取得しない。教材内の出典 URL は文字列データであり、利用者がリンクを開くまで通信しない |
| UI / ロジック | `dist/` の HTML / CSS / JS | なし | 自ホストの同一オリジンのみ。CDN・外部フォント・解析なし |
| オフラインキャッシュ | PWA Service Worker（`vite-plugin-pwa`） | なし | 同一オリジンのビルド成果物のみを事前キャッシュ。外部キャッシュ・外部 API なし |
| データ保存 | ブラウザ内（設定: `localStorage`、学習データ: `IndexedDB` / Dexie） | なし | 端末外に送信しない。エクスポート / インポートはローカルファイル |
| 認証・API | なし | なし | ログイン・API キー・外部 DB なし |
| 配信 | 静的ホスティング（GitHub Pages 公開済み） | 配信元のみ | 同一オリジンのみ。任意の静的ファイルサーバーへ交換可能。ローカル配信でも同等に動作 |
| ビルド | Node.js / pnpm パッケージ取得 | ビルド時のみ | 実行時不要。依存は `pnpm-lock.yaml` で固定し、取得済みならオフラインビルド可能 |

### 5.2 検証手順（リリース前・変更時に実施）

実施結果は `PROGRESS.md` の検証表に「実施日・実施者・結果」を記録する。未実施を合格としない。

1. **ソース検査**
   - `src/` と `index.html` に `fetch(` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `navigator.sendBeacon` による外部通信がないこと（同一オリジンの静的アセット取得を除く）。
   - 外部 URL の読み込み（`<script src="http...">`、`<link href="http...">`、CSS の `url(http...)`、`@import`、Web フォント配信、外部画像）がないこと。
   - 出典リンクは `<a href="https://...">` の利用者遷移のみで、`rel="noopener noreferrer"` を付ける。
   - 秘密情報・API キー・`.env` 参照・外部アカウント ID がないこと。
2. **実行時リクエスト監査（E2E）**
   - Playwright で全 34 画面と主要操作（オンボーディング、演習、模試、復習、図鑑、比較、構成図、単語カード、レッスン、設定、エクスポート、インポート、デモ）を実行し、`page.on('request')` で記録した全リクエストのオリジンが配信元と同一（または `data:` / `blob:`）であることを自動テストで検証する。
   - 外部リンクのクリック遷移はテスト対象外とし、別途「利用者操作時のみ外部に出る」ことを確認する。
3. **オフライン動作確認**
   - 一度読み込んだ後、ブラウザをオフラインにして、演習・復習・模試・閲覧・設定・エクスポートが動作することを確認する。外部リンクのみ開けない旨を確認する。
4. **静的ホスティング可搬性**
   - `pnpm build` の `dist/` を、プロジェクトと無関係なローカル静的サーバー（例: `python3 -m http.server`）で配信し、主要導線が動作することを確認する。`base: './'` の相対出力により、サブパス配信（GitHub Pages のプロジェクトページ相当）でもアセットが読み込まれることを確認する。
   - Service Worker は HTTPS または localhost でのみ動作するため、本番相当の確認は HTTPS のプレビュー／無料ホスティングで行う。
5. **データローカル性**
   - ブラウザの開発者ツールで、学習操作後に設定（`localStorage` の `clouddrill:preferences` 等）または学習データ（IndexedDB）の該当ストレージのみが更新され、外部送信がないことを確認する。
   - エクスポート → 全削除 → インポートで復元できること、デモ操作がユーザー用の DB・キーを変更しないことを確認する。
6. **CSP・ヘッダー方針**
   - CSP を設定する（例: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`）。`unsafe-eval` は使わない。初回描画前にテーマを反映するインライン初期化スクリプトがある場合は、SHA-256 ハッシュを許可するか外部ファイル化し、`unsafe-inline` を避ける。静的ホスティングがヘッダー設定不可の場合は `<meta http-equiv="Content-Security-Policy">` を利用する（`frame-ancestors` 等の非対応ディレクティブに注意）。
   - 外部フォント・外部スクリプトを追加しない（フォントは `@fontsource-variable/*` を同梱）。依存追加時はビルド成果物とリクエスト監査を再実施する。
7. **依存・ライセンス・費用の確認**
   - 追加した依存が無料・OSS（または利用可能なライセンス）で、テレメトリ・有料機能・外部 API を含まないことを確認する。ライセンス一覧をヘルプ（S34）に反映する。
   - ホストの無料枠条件とアカウント条件を公開判断時に再確認する。

### 5.3 証明の記録（2026-12-29 実測）

| 検証項目 | 実施日 | 実施者 | 結果 | 証拠の保存先 |
| --- | --- | --- | --- | --- |
| ソース検査（外部通信・外部読み込みなし） | 2026-12-29 | 実装 / QA 確認 | 外部通信・外部読み込みなし。`src/` と `index.html` に外部 URL 読み込みなし（Wave 9 追加の静的 OGP / Twitter Card 8 タグも外部 URL・外部画像ゼロ） | `PROGRESS.md` 第 6 章、`TEST_REPORT.md` 第 2・5 章、`index.html` の CSP |
| 全画面リクエスト監査（同一オリジンのみ） | 2026-12-29 | QA（Kimi） / 実装 | 外部オリジン通信 **0 件**（全 49 ルート＋全 E2E シナリオ。Firefox / WebKit 実ブラウザ検証でも 0 件） | `TEST_REPORT.md` 第 3.3・3.4・5 章 |
| オフライン主要機能 | 2026-12-29 | QA（Kimi） | 成功（E2E Scenario D）。Service Worker 準備後のオフライン演習・採点・保存・再読み込み復元、外部通信 0 | `TEST_REPORT.md` 第 3.3・5 章、`docs/PWA.md` |
| 独立静的サーバー・サブパス配信 | 2026-12-29 | QA / 実装 | 成功。`/sub/index.html#/practice` が正常動作（HTTP 4xx / 5xx 0 件） | `TEST_REPORT.md` 第 2.3・5 章 |
| 端末内ストレージ分離（設定・学習データ・デモ）・エクスポート/インポート | 2026-12-29 | QA / 実装 | 成功。単体テスト・E2E Scenario E / F（50MB 上限・破損/モード不一致拒否・デモ分離・補助状態復元）。大容量復元実測: 10.00MB 2.02 秒 / 18.00MB 3.00 秒 / 37.87MB 6.23 秒（全件リロード後一致・エラー 0） | `TEST_REPORT.md` 第 3.1・3.3・3.6 章、`docs/DATABASE.md`、`docs/BACKUP.md` |
| CSP 設定確認 | 2026-12-29 | QA（Kimi） | 成功。`tests/e2e/csp.spec.ts` 4/4、`securitypolicyviolation` **0 件**、`'unsafe-eval'` なし、`public/theme-init.js` 外部化、Zod `jitless: true`。Firefox / WebKit でも CSP 違反 0 件。OGP / Twitter Card 追加で CSP は無緩和 | `TEST_REPORT.md` 第 3.3・3.4・5 章、`index.html` |
| 依存ライセンス・無料条件確認 | 2026-12-29 | 実装 / 文書 | OSS ライセンス一覧をヘルプ（S34）・README に記載。有料・テレメトリ・外部通信依存なし。当時は無料ホスティングの最新無料枠・規約の公開前再確認（P10-02）は未実施 | `README.md`、`PROGRESS.md` 第 6 章、`TASKS.md` P10-02 |
| 採用ホスティング（GitHub Pages）無料条件確認 | 2026-12-31 | 文書 / インフラ設定 | GitHub Pages: Public リポジトリ無料・公開サイト 1 GB・帯域目安 100 GB/月、GitHub Actions: Public リポジトリ無料で採用。Cloudflare Pages は予備として維持。利用者が Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions + `racoma.dev` サブドメイン接続（Cloudflare DNS）を承認。`.github/workflows/deploy-pages.yml` 作成・YAML 検証済み。同日初回公開を実施（Run `#52904315505`、build 47s / deploy 8s、`typecheck` / `lint` / `test:unit` / `test:content` / `build` / `deploy-pages` 全ステップ成功）。カスタムドメイン接続（Cloudflare DNS）は未実施 | `DECISIONS.md` ADR-0010、`DEPLOYMENT.md`、`.github/workflows/deploy-pages.yml` |
| 公開 URL 実測（P10-08）・外部通信 0・月額 0 円維持 | 2026-12-31 | QA / FE | 公開 URL `https://racoma-dev.github.io/clouddrill/`（HTTPS 強制）。`curl -sI`: `HTTP/2 200`・`strict-transport-security: max-age=31556952`。`manifest.webmanifest`: HTTP 200、`sw.js`: HTTP 200。Playwright（Chromium）: タイトル「ようこそ \| CloudDrill」、`#/practice`・`#/services`・`#/diagrams`・`#/settings` 遷移＆リロード正常、コンソール/ページエラー 0、HTTP 4xx/5xx 0、**外部オリジン通信 0**、CSP 違反 0、Service Worker 登録（`count: 1`、`scope: https://racoma-dev.github.io/clouddrill/`）。有料サービス・追加課金なしで **月額 0 円を維持** | `PROGRESS.md` 第 6・8 章、`TEST_REPORT.md` 第 7 章、`TASKS.md` P10-08 |

- 証拠は要約（コマンド・結果・日付）のみを残し、生ログや秘密情報を文書に貼らない。
- 上記 2026-12-29 の実測で実行時の外部サービス非依存を確認済み。2026-12-31 に採用ホスティング（GitHub Pages）の無料枠・条件を確認し、利用者承認のもと **GitHub Pages へ初回公開**（`.github/workflows/deploy-pages.yml` Run `#52904315505`、build 47s / deploy 8s、全ステップ成功）して **公開 URL `https://racoma-dev.github.io/clouddrill/` で P10-08 実測を完了**した。公開 URL 実測でも **外部オリジン通信 0**・CSP 違反 0・HTTP 4xx/5xx 0 を確認し、**月額 0 円を維持**している。**未実施は独自ドメイン `clouddrill.racoma.dev` の Cloudflare DNS 接続（DNS 未設定のため未接続、次の任意設定）** と、実機スマホ・Safari 実機・スクリーンリーダー手動・Lighthouse CLI 実測のみを残件として記録する。

## 6. コストガードレール

- 有料 API・有料 SaaS・有料プラン・有料フォント・有料画像・有料テンプレートを追加しない。
- 実行時の外部通信を追加する変更（解析、エラー監視 SaaS、Web フォント配信、画像 CDN、AI API 等）は禁止。必要と判断した場合は、導入せず PM 経由で利用者の承認を得る。
- 無料枠を超えないよう、画像・SVG・JS を最適化し、不要な大きな依存を避ける。自動デプロイ（GitHub Actions）は 2026-12-31 の利用者承認済み範囲（`main` への push と手動実行による GitHub Pages 配信）に限定し、それ以外の自動化・有料機能は追加しない。
- ホストの「無料トライアル終了後に自動課金」「従量課金への自動移行」が発生しない設定を確認する。支払い方法の登録が必須のサービスは原則使わない。
- 依存追加時は、ライセンス・テレメトリ・実行時外部通信・バンドルサイズを確認して `DECISIONS.md` に記録する。
- 費用が発生する可能性を発見した場合は、作業を止めて PM に報告し、有料化せず代替案（無料ホスティングの変更、ローカル配信、機能の静的化）を検討する。

## 7. 公開・デプロイの制約

- **無断の外部公開・push・PR 作成・デプロイは禁止**。2026-12-31 に利用者が GitHub Pages（Public リポジトリ `racoma-dev/clouddrill` + GitHub Actions 自動デプロイ）および `racoma.dev` サブドメイン接続を承認済みだが、実装担当・エージェントによる `git push`・PR 作成・デプロイ実行は個別の明示許可があるまで行わない。
- 公開手順（Phase 10）: ビルド → ローカルプレビュー → 検証（5.2）→ 費用・無料枠確認 → PM 確認 → 利用者承認 → GitHub Pages へデプロイ → 公開 URL で疎通・リクエスト監査を再確認 → `PROGRESS.md` に記録。2026-12-31 時点のステータスは **「GitHub Pages 初回公開完了・P10-08 疎通実測済み（`https://racoma-dev.github.io/clouddrill/`、Run `#52904315505`）」**。独自ドメイン `clouddrill.racoma.dev` の Cloudflare DNS 接続のみ未実施（CNAME 未設定のため未接続、次の任意設定）。
- 公開後も、無料枠・規約の変更を定期確認（四半期ごと、および通知があったとき）し、必要なら別の無料静的ホストまたはローカル配信へ切り替える。
