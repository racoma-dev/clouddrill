# TEST_REPORT.md — CloudDrill 検証・テスト・レビュー実測報告

最終更新: 2026-12-31 / 更新者: DeepSeek（文書担当、公開・P10-08 実測反映）／ Opus 5.6 W9-4B「完了可」・2026-12-31 公開後疎通確認
対象チェックアウト: `clouddrill` リポジトリ（2026-12-29 時点のローカル検証および 2026-12-31 時点の公開 URL 実測）
関連文書: [`PROGRESS.md`](PROGRESS.md)（進捗正本）、[`TASKS.md`](TASKS.md)、[`DECISIONS.md`](DECISIONS.md)、[`TRACEABILITY.md`](TRACEABILITY.md)、[`CONTENT_REVIEW_LOG.md`](CONTENT_REVIEW_LOG.md)、[`QUESTION_COVERAGE.md`](QUESTION_COVERAGE.md)

> 本書は **実行して確認できた実測結果のみ** を記載する。未実施・未確認の項目は「未検証項目・環境上の制約」に明記し、成功として扱わない。2026-12-31 に利用者承認のもと GitHub Pages（`https://racoma-dev.github.io/clouddrill/`）へ初回公開し、P10-08 の公開後疎通確認を実測した（第 7 章）。公開後の `git push`・PR 作成・デプロイは引き続き利用者の明示許可が必要。

---

## 1. 結論サマリー

| 検証領域 | 結果（2026-12-29 実測） |
| --- | --- |
| 静的検証・ビルド | `typecheck` 成功（exit 0・エラー 0）／`lint` 成功（exit 0・エラー 0・警告 0）／`validate:content` 成功（exit 0・2 資格・350 問・エラー 0・警告 2）／`build` 成功（exit 0・PWA precache 134 entries） |
| 単体・結合テスト | **10 ファイル / 84 passed / 0 failed** |
| 教材テスト | **2 ファイル / 26 passed / 0 failed** |
| Playwright E2E | **26 passed / 0 failed / 0 skipped**（Chromium desktop + mobile Pixel 7、所要約 3.6 分、現行 `dist/` 配信） |
| Firefox & WebKit 実ブラウザ | **両ブラウザとも主要 7 導線すべて PASS**（コンソールエラー 0・ページエラー 0・CSP 違反 0・外部オリジン通信 0） |
| 200% ズーム相当（640px / DPR 2） | 全 6 主要ルートで横はみ出し **0px**・見出し重なり 0・画面外操作要素 0・キーボードフォーカス正常 |
| 大容量バックアップ復元実測 | 10.00MB（3,739 行）**2.02 秒** / 18.00MB（6,102 行）**3.00 秒** / 37.87MB（14,897 行）**6.23 秒**（全件リロード後完全一致・エラー 0） |
| デザイン検査 | 全 22 主要ルート × PC 1440px / スマホ 390px = **44 スキャンすべて指摘 0 件** |
| 実行時外部通信・コンソール・CSP | 外部オリジン通信 **0 件**（全 49 ルート＋全 E2E シナリオ＋Firefox / WebKit）、コンソールエラー / 未処理例外 / CSP 違反イベント **すべて 0 件** |
| アクセシビリティ・レスポンシブ自動検査 | 横スクロール 0 件（320 / 375 / 390 / 768 / 1440px）、44×44px 未満タッチ操作部品 0 件、コントラスト比 4.5:1 未満 0 件（ライト / ダーク） |
| サブパス静的配信 | `/sub/index.html#/practice` 正常動作（HTTP 4xx / 5xx 0 件） |
| 教材 3 者分離レビュー | **601 / 601 件 = 100% `verified`**（作成 DeepSeek → 一次レビュー Kimi → 独立技術監修 Opus 5.6） |
| 独立コード・セキュリティ・UI レビュー | Opus 5.6 最終独立再レビュー **W9-4B「完了可（重大な残存・回帰なし）」**（R-1・R-2・R-3 解消確認、W9-4A 全件合格） |
| 公開 URL 疎通確認（P10-08・2026-12-31 実測） | **成功**。`https://racoma-dev.github.io/clouddrill/` で `HTTP/2 200`・`strict-transport-security: max-age=31556952`、`manifest.webmanifest` / `sw.js` 各 HTTP 200。Playwright（Chromium）でタイトル「ようこそ \| CloudDrill」・`#/practice` / `#/services` / `#/diagrams` / `#/settings` 遷移＆リロード正常・コンソール/ページエラー 0・HTTP 4xx/5xx 0・外部オリジン通信 0・CSP 違反 0・Service Worker 登録（`count: 1`、`scope: https://racoma-dev.github.io/clouddrill/`） |
| 未検証項目 | Lighthouse 実測、実機スマホ・Safari 実機・スクリーンリーダー手動確認、50MB 上限ちょうどの復元所要時間、外部問題集との機械的転載照合、独自ドメイン `clouddrill.racoma.dev` の DNS 接続は **未実施** |

---

## 2. 静的検証・本番ビルド（2026-12-29 実測）

| コマンド | 内容 | 結果 | 補足 |
| --- | --- | --- | --- |
| `pnpm typecheck` | `tsc -b` | **成功（exit 0・エラー 0）** | TypeScript strict 構成（Wave 9 再実行） |
| `pnpm lint` | `eslint . --max-warnings 0` | **成功（exit 0・エラー 0・警告 0）** | 警告ゼロ設定を通過（Wave 9 再実行） |
| `pnpm validate:content` | `tsx scripts/validate-content.ts` | **成功（exit 0）** | `Content validation: 2 qualifications, 350 questions, 0 errors, 2 warnings`（Wave 9 再実行） |
| `pnpm build` | `pnpm validate:content && tsc -b && vite build` | **成功（exit 0）** | PWA precache **134 entries**、`public/theme-init.js` を precache に含む（Wave 9 再実行） |

### 2.1 `validate:content` の警告内容

`validate:content` の警告 2 件は既存教材の難易度分布に関するもので、**エラーではない**。教材の検証状態・カバレッジには影響しない。

- `clf-c02: Difficulty imbalance: practical 0/150`
- `saa-c03: Difficulty imbalance: beginner 0/200`

### 2.2 ビルド成果物の実測値

- PWA 事前キャッシュ: **134 entries / 約 4.0 MB**（`dist/sw.js` の precache エントリ数 134、対象ファイル合計 4.00 MB）
- 初回 JS gzip: **約 250 KB**（`index.html` が読み込む初期 JS 群の gzip 合計約 248.5 KB）
- `public/theme-init.js` はインラインスクリプトを使わない厳格 CSP 対応のため外部化され、precache に含まれる
- `dist/` は静的配信可能な PWA 出力（`index.html`、`assets/*`、`icons/*`、`manifest.webmanifest`、`sw.js` 等）

### 2.3 サブパス静的配信

- `/sub/index.html#/practice` でのサブパス配信が正常動作することを確認
- 確認時の HTTP 4xx / 5xx: **0 件**

---

## 3. 自動テスト

### 3.1 単体・結合テスト（`pnpm test:unit`）

**結果: 10 ファイル / 84 passed / 0 failed**（2026-12-29 Wave 9 最終実行）

対象ファイル（10 ファイル）: `src/components/ui/ui.test.tsx`、`src/features/notes/markdown.test.tsx`、`src/features/review/performance.test.ts`、`tests/unit/core.test.ts`、`tests/unit/database.test.ts`、`tests/unit/diagram.test.ts`、`tests/unit/revision-fixes.test.ts`、`tests/unit/ui-logic.test.ts`、`tests/unit/w7-5-review-fixes.test.ts`、`tests/unit/w7-9-review-fixes.test.ts`

確認している主な領域:

- 採点（単一 / 複数選択、部分点なし、順序非依存、未回答、`AnswerSnapshot` による過去表示保持）
- 出題・シャッフル（seed 付き決定論的並べ替え、演習モードのフィルタ、分野配分・65 問模試の 50 採点 / 15 非採点）
- 間隔反復（SRS 4 段階評価、固定倍率、1 日 30 件＋予約枠、同日 `again` 上限、**期限前連打による間隔インフレ防止**、**単語カード評価が問題の復習枠を消費しないこと**）
- 学習時間・タイムゾーン（可視タブ・操作ベース計測、ローカル日付境界での分割、デモの当日シードが UTC 午前・日本時間 0〜9 時でも正しいこと）
- 学習計画・進捗指標（苦手判定、XP 冪等性、遅延時の残日数再計算）
- ストレージ・データ管理（Dexie **17 テーブル**、`CloudDrillDB` / `CloudDrillDemoDB` の**物理 DB 分離**、世代管理、並行更新の再試行、失敗時のロールバック）
- バックアップ・CSV（**50MB 上限**と超過拒否、**5MB 超の非整形 JSON 往復**、補助状態のモード分離・旧形式互換、破損 / モード不一致拒否、**CSV 数式無害化**（半角・全角プレフィックス）、CSV の安全性）
- 模試・履歴（締切時刻 `endsAt` と時計巻き戻し対策、自動提出の冪等性、**Scenario G の教材改訂・追加・廃止を跨いだ履歴・ブックマーク・ノート・結果の保持**）
- **Wave 9 回帰テスト（`w7-9-review-fixes.test.ts` 等）**: N-1 / R-1（模試の未保存回答・見直しフラグのキュー保持と再送、提出前フラッシュ失敗時の提出中断と再試行 UI、別タブ提出済み模試の通常・プレビュー両モード復帰の 6 回帰テスト）、N-2（デモ初期化時の選択資格維持）、N-3 / R-3（復元時の `localStorage` 書き込み失敗警告・項目名・次操作開始時クリア）、N-5 / R-2（構成図ラベル折り返し・描画順・エッジラベル）
- 安全 Markdown（HTML / script を要素として解釈せず、`https://` リンクのみ安全な属性で描画）
- 構成図（**全 12 図のノード重なり 0・未配置スロット枠内収容**、ラベル折り返し、代替テキスト、**スマホ最小表示幅での実効文字サイズ ≥ 12px**、**全 12 図 26 ラベルで枠外はみ出し 0・最小実効 12.70px**）
- UI ロジック（キーボードショートカット・IME ガード・ダイアログ制御・検索の未検証除外等）

> 注: 上記はテスト名・検証内容の要約であり、総件数は実測の **84 passed**。追加の修正履歴は `DECISIONS.md`（W7-5 節・ADR-0015）を参照。

### 3.2 教材テスト（`pnpm test:content`）

**結果: 2 ファイル / 26 passed / 0 failed**

対象ファイル: `tests/content/catalog.test.ts`、`tests/content/explanation-references.test.ts`

- 教材カタログのスキーマ・参照整合・状態・禁止表現・出典等の検証
- 選択肢記号参照チェッカー（`explanation-references.test.ts`）: **20 テスト**を含む 26 テストすべて合格

### 3.3 Playwright E2E テスト（`pnpm test:e2e`）

**結果: 26 passed / 0 failed / 0 skipped**（Chromium desktop + mobile Pixel 7、現行 `dist/` 配信、所要約 3.6 分・W9 再実行）

| 区分 | 確認内容 |
| --- | --- |
| Scenario A（初回学習） | 初回アクセス → CLF-C02 目標設定 → 16 問実力診断 → ダッシュボード → 10 問演習 → 結果 → 誤答復習 |
| Scenario B（模試） | SAA-C03 65 問 / 130 分、回答・フラグ・リロード復元、提出と換算スコア注記、誤答復習、**制限時間到達時および `endsAt` 経過後のリロードによる時間切れ自動提出 2 経路**、採点結果表示 |
| Scenario C（資格切替） | CLF-C02 ⇔ SAA-C03 の切替を跨いだ学習履歴・復習予定の完全保持 |
| Scenario D（オフライン） | Service Worker 準備後のオフライン化でも演習・採点・保存・再読み込み復元が動作し、**外部通信 0 件** |
| Scenario E（バックアップ） | JSON エクスポート → 全初期化 → 復元で履歴・復習・統計・補助状態が一致。**破損 / モード不一致 / 50MB 超過を拒否**し既存データを保護 |
| Scenario F（デモモード） | 通常履歴 → デモ（常時バナー・60 日データ・演習・初期化）→ 通常復帰で本人履歴が**完全保持**・分離 |
| Scenario G（ビジュアル教材・操作） | 図鑑・比較リンク切れ 0、構成図 4 形式、単語カード、レッスン、**安全 Markdown で XSS 不発**、**IME ガード**、**320px 横はみ出し 0**、ダークモード、教材更新・廃止耐性 |
| 全ルート監査 | 全 34 画面以上（全 49 ルート）で外部通信 0・コンソールエラー 0・未処理例外 0・ページタイトル正常 |
| レスポンシブ監査 | 320 / 390 / 768 / 1440px で横スクロールはみ出し 0（主要 22 ルート＋詳細画面） |
| a11y / 44px / コントラスト監査 | ライト / ダーク両モードの本文・補助テキストのコントラスト 4.5:1 以上、`prefers-reduced-motion`、スキップリンク、44×44px タッチ領域 |
| 厳格 CSP 監査（`tests/e2e/csp.spec.ts`） | 4/4 合格。`securitypolicyviolation` **0 件**、CSP ポリシーに `'unsafe-eval'` なし、主要ルート・主要操作（演習回答・カード評価・ノート Markdown・図スロット・設定切替）で CSP 違反 0・外部通信 0 |

> 履歴上の補足: W7-8 時点では 25/26 合格（失敗 1 件は製品バグではなく `tests/e2e/csp.spec.ts` の複数選択操作のテスト側前提不足）。W7-10 でテスト側を修正してフル再実行し、**26/26** を最終確定した。Wave 9（W9-2A / 4A）でも同じ 26 件を再実行し、26 passed / 0 failed / 0 skipped（約 3.6 分）を確認した。

### 3.4 Firefox & WebKit 実ブラウザ検証（W9-2A / 4A・Kimi）

**結果: Firefox / WebKit 両ブラウザとも全ステップ PASS**

| 対象導線 | Firefox | WebKit |
| --- | --- | --- |
| オンボーディング | PASS | PASS |
| SAA-C03 への資格切替 | PASS | PASS |
| デモ初期化後の資格維持（N-2） | PASS | PASS |
| 演習（回答・採点・保存） | PASS | PASS |
| 模試リロード復元・提出 | PASS | PASS |
| 構成図 | PASS | PASS |
| バックアップ復元 | PASS | PASS |

- 両ブラウザとも **コンソールエラー 0・ページエラー 0・CSP 違反 0・外部オリジン通信 0**。

### 3.5 200% ズーム相当（640px / DPR 2）検証（W9-2A / 4A・Kimi）

**結果: 全 6 主要ルートで横はみ出し 0px・見出し重なり 0・画面外操作要素 0・キーボードフォーカス正常**

### 3.6 大容量バックアップ復元の実測（W9-2A / 4A・Kimi、Chromium UI 経由）

| バックアップサイズ | 行数 | 復元所要時間 | リロード後の照合 | エラー |
| --- | ---: | ---: | --- | ---: |
| 10.00MB | 3,739 行 | **2.02 秒** | 全件完全一致 | 0 |
| 18.00MB | 6,102 行 | **3.00 秒** | 全件完全一致 | 0 |
| 37.87MB | 14,897 行 | **6.23 秒** | 全件完全一致 | 0 |

- 50MB 上限ちょうどでの復元所要時間は未計測（37.87MB が実測最大）。

---

## 4. デザイン検査（`node scripts/design-scan.mjs`）

**結果: 全 22 主要ルート × PC（1440px）/ スマホ（390px）= 44 スキャンすべて指摘 0 件**

- 検査エンジン: `.agents/skills/impeccable/scripts/impeccable`（Playwright Chromium 経由）
- 対象: 全 22 主要ルートを 1440px / 390px の 2 幅で検査
- 結果: 44 スキャンすべて **0 件（指摘 0）**
- 補足: 0 件は目的ではなく、指摘を修正または `DESIGN.md` の意図した例外に記録する運用（`AGENTS.md` 6 章）に従った結果。AD による実画面確認済み（`TASKS.md` P0-08 / P8-01）。

---

## 5. セキュリティ・0 円制約・アクセシビリティ実測

| 項目 | 実測結果 | 確認方法・範囲 |
| --- | --- | --- |
| 実行時外部オリジン通信 | **0 件** | 全 49 ルート＋全 E2E シナリオ（Scenario A〜G・監査・CSP）＋Firefox / WebKit 実ブラウザ検証でリクエスト監視 |
| コンソールエラー | **0 件** | 全 49 ルート＋E2E シナリオ＋Firefox / WebKit 実ブラウザ検証 |
| 未処理例外（pageerror） | **0 件** | 全 49 ルート＋E2E シナリオ＋Firefox / WebKit 実ブラウザ検証 |
| CSP 違反イベント（`securitypolicyviolation`） | **0 件** | `tests/e2e/csp.spec.ts` 4/4＋Firefox / WebKit 実ブラウザ検証。`script-src 'self'`、`'unsafe-eval'` なし、インラインスクリプトなし（`public/theme-init.js` 外部化）、Zod は `jitless: true`。Wave 9 の静的 OGP / Twitter Card 8 タグ追加でも CSP は無緩和 |
| 横スクロール | **0 件**（320 / 375 / 390 / 768 / 1440px、200% ズーム相当 640px / DPR 2 の全 6 主要ルートで 0px） | レスポンシブ自動監査・200% ズーム検証・QA 確認 |
| 44×44px 未満のタッチ操作部品 | **0 件** | モバイル幅（390px）タッチ領域監査・ヘルプ画面全リンク・下部ナビ含む |
| コントラスト比 4.5:1 未満 | **0 件**（ライト / ダーク） | 本文・補助文字の自動計測（`/`・`/practice`・`/services` 等） |
| サブパス静的配信 | 正常（`/sub/index.html#/practice`、HTTP 4xx / 5xx 0 件） | 静的サーバー配信確認 |
| オフライン動作 | 正常（Scenario D） | Service Worker 事前キャッシュ、オフライン演習・採点・保存・再読み込み復元 |
| バックエンド・有料サービス・外部送信 | なし（0 円・バックエンドレス） | コード・依存・実行時リクエスト監査。学習データは `IndexedDB` / `localStorage` のみ |
| 教材の状態分離 | `verified` 601 / それ以外 0 | `validate:content`・`report:content`・教材テスト |

> 注: 実測は **Chromium（Playwright）自動検証**に加え、**Firefox / WebKit 実ブラウザ**（主要 7 導線）と **200% ズーム相当（640px / DPR 2）** を確認済み。実機スマホ・Safari 実機・スクリーンリーダーでの手動確認は第 8 章のとおり未実施。WCAG 2.2 AA を目標としているが、完全適合を保証するものではない。

---

## 6. 独立レビュー・技術監修結果

### 6.1 教材 3 者分離レビュー

- **全 601 / 601 件 = 100% `verified`**
  - 作成・改訂: DeepSeek V4.1 Flash
  - 一次レビュー（`draft` → `reviewed`）: Kimi K3.2 Flash（一部、先行担当 GPT-6.2 Sol の検証スクリプト強化・20 テスト追加・出典 HTTP 200 確認を経て、Codex 枠切れ後に Kimi が引き継ぎ）
  - 独立技術監修（`reviewed` → `verified`）: Claude Opus 5.6（作成者・一次レビュアーと別モデル、読み取り専用）
- 状態内訳: `verified: 601`、`reviewed: 0`、`draft: 0`、`needs_revision: 0`、`archived: 0`
- 教材内訳: CLF-C02 150 問、SAA-C03 200 問、サービス図鑑 94、サービス比較 25、単語カード 100、構成図問題 12、ミニレッスン 20
- 詳細記録: [`CONTENT_REVIEW_LOG.md`](CONTENT_REVIEW_LOG.md)（一次レビュー・技術監修・最終 6 件の `verified` 昇格）、[`QUESTION_COVERAGE.md`](QUESTION_COVERAGE.md)（実測カバレッジ）

### 6.2 コード・セキュリティ・UI 独立レビュー

- 担当: Claude Opus 5.6（読み取り専用、設計・実装・改善に関与していない独立担当）
- 経緯: **W7-3** 初回最終レビュー「要修正」（Critical C-1、Major M-1〜M-7、Minor 複数）→ **W7-5 / W7-7** 修正 → **W7-9** 最終独立再レビュー「条件付き可」→ **Wave 9（W9-1A / 1B / 3A）** 残課題解消 → **W9-4B** 最終独立再レビュー
- **W9-4B 最終判定: 「完了可（重大な残存・回帰なし）」**
  - **R-1・R-2・R-3 すべて解消確認**（N-1 / N-3 / N-5 関連の回帰指摘）。
  - 並行 QA **W9-4A（Kimi）も全件合格完了**（単体 10 ファイル / 84 passed、教材 26 passed、E2E 26 passed、Firefox / WebKit、200% ズーム相当、大容量復元実測）。
  - 任意の軽微メモ 4 件（別タブで模試が破棄・置換された場合の案内改善、`data-page.tsx` の成功メッセージクリア、デモ開始直後の資格切替競合時のエラーログ扱い、`diag-011` 改善後の線交差・語中改行）は **v1.1 軽微改善**として記録。
- W7-9 条件付き可の完了条件 3 点はすべて充足済み:
  1. E2E 26/26 最終確定 — W7-10 で確定、W9 でも 26 passed / 0 failed / 0 skipped を再確認
  2. Wave 8 文書更新 — W8-1 / W8-2 で更新
  3. N-1〜N-5 および M-7 の記録 — N-1〜N-3・N-5 は Wave 9 で解消、N-4 は訂正済み、M-7 は可視化のうえ v1.1 課題として維持
- 解消確認済みの主な指摘（W7-9）:
  - C-1: バックアップ上限 5MB の自己破綻 → 50MB 上限＋非整形 JSON＋書き出し・読み込み時の上限検証
  - M-1: 補助状態のバックアップ分離と旧形式互換
  - M-2: 回答保存失敗の握りつぶし → `SessionFinishError` で終了処理を中断・再試行 UI
  - M-3: CSP 未実装 → 厳格 CSP、`public/theme-init.js` 外部化、`z.config({ jitless: true })` により `'unsafe-eval'` なしで違反 0
  - M-4: 単語カード評価の問題復習枠消費 → 別枠記録
  - M-5: 期限前評価による 180 日インフレ → 期限前据え置きルール
  - M-6: スマホ構成図・レッスン図の実効文字サイズ → 最小 12px 以上（390px で 12.7px / 14.68px 確認）
  - Minor 8〜15: 解消確認済み
- 詳細: [`DECISIONS.md`](DECISIONS.md) の W7-5 節・ADR-0014・ADR-0015

---

## 7. 公開 URL 疎通確認（P10-08・2026-12-31 実測）

2026-12-31 に利用者承認のもと **GitHub Pages（Public リポジトリ `racoma-dev/clouddrill`）** へ初回公開し、公開 URL **`https://racoma-dev.github.io/clouddrill/`**（HTTPS 強制）で以下を実測した。

| 項目 | 実測結果 |
| --- | --- |
| デプロイ方式 | `.github/workflows/deploy-pages.yml`（GitHub Actions） |
| 初回デプロイ Run | **`#52904315505`**（build 47s / deploy 8s、`typecheck` / `lint` / `test:unit` / `test:content` / `build` / `deploy-pages` 全ステップ成功） |
| 公開 URL ヘッダー（`curl -sI https://racoma-dev.github.io/clouddrill/`） | `HTTP/2 200`、`strict-transport-security: max-age=31556952` |
| `manifest.webmanifest` | HTTP 200 |
| `sw.js` | HTTP 200 |
| Playwright（Chromium）タイトル | 「ようこそ \| CloudDrill」 |
| ルート遷移・リロード | `#/practice`・`#/services`・`#/diagrams`・`#/settings` の遷移およびリロードが正常 |
| コンソールエラー / ページエラー | 0 / 0 |
| HTTP 4xx / 5xx | 0 |
| 外部オリジン通信 | 0 |
| CSP 違反（`securitypolicyviolation`） | 0 |
| Service Worker 登録 | `count: 1`、`scope: https://racoma-dev.github.io/clouddrill/` |

- 公開リポジトリ（Public）: `https://github.com/racoma-dev/clouddrill`
- 独自ドメイン `clouddrill.racoma.dev`（Cloudflare DNS 管理）: **CNAME 未設定のため未接続（次の任意設定）**。DNS 接続・Custom domain / Enforce HTTPS 設定・独自ドメインでの疎通確認は未実施（手順は `DEPLOYMENT.md` 4.3.2）。
- 実機スマホ・Safari 実機・スクリーンリーダー手動確認・Lighthouse CLI 実測は引き続き未実施（第 8 章）。

---

## 8. 未検証項目・環境上の制約（正直な記録）

以下は **2026-12-31 時点で未実施・未確認** であり、成功・完了として扱わない（2026-12-31 に GitHub Pages 公開と P10-08 実測は完了）。

| # | 未検証項目 | 状況・制約 |
| --- | --- | --- |
| 1 | **Lighthouse CLI 実測値** | 未計測。スコア数値は記載しない（性能の定量的スコアは未検証） |
| 2 | **実機スマートフォン（iOS Safari / Android Chrome）** | 未実施。Playwright のモバイルエミュレーション（Pixel 7）のみ確認 |
| 3 | **Safari 実機** | 未実施。Chromium 自動検証と Firefox / WebKit 実ブラウザ検証（主要 7 導線 PASS）は完了 |
| 4 | **スクリーンリーダー（NVDA / VoiceOver）** | 未実施。自動検査（フォーカス・代替テキスト・コントラスト・44px・200% ズーム相当・キーボードフォーカス等）のみ確認 |
| 5 | **50MB 上限ちょうどの端末復元所要時間** | 未計測。10.00MB（2.02 秒）・18.00MB（3.00 秒）・37.87MB（6.23 秒）は Chromium UI 経由で実測済み |
| 6 | **外部問題集との機械的な転載照合** | 未実施。全問オリジナル・出典記録・レビュー記録はあるが、外部問題集との機械的照合は行っていない |
| 7 | **独自ドメイン接続（`clouddrill.racoma.dev`）** | 未実施。Cloudflare DNS の CNAME 未設定のため未接続。GitHub Pages Custom domain / Enforce HTTPS 設定・独自ドメインでの疎通確認は未実施（次の任意設定）。GitHub Pages の無料条件確認・公開承認・初回デプロイ・P10-08 疎通確認は 2026-12-31 に完了済み（第 7 章） |

### 7.1 既知の軽微・中程度事項（記録済み）

| ID | 内容 | 扱い |
| --- | --- | --- |
| **M-7** | 単一選択問題の正解が単独最長になる率（**CLF 82/120 = 68.3% / SAA 105/160 = 65.6%**） | `scripts/report-content.ts` で可視化済み。**v1.1 の教材改訂課題**。全 601 件が `verified` のため本文は変更せず、`needs_revision` 経由の再レビューで対応予定 |
| **N-1 / R-1** | 模試の未保存回答・見直しフラグの再送、提出前フラッシュ失敗時の中断・再試行、別タブ提出済み復帰 | **解消済み（Wave 9）**。6 回帰テストで確認 |
| **N-2** | デモ初期化時の選択資格維持 | **解消済み（Wave 9）**。単体テスト＋Firefox / WebKit 確認 |
| **N-3 / R-3** | 復元時の `localStorage` 補助状態書き込み失敗の警告・対処案内 | **解消済み（Wave 9）**。項目名付き警告、次操作開始時クリア |
| **N-4** | `clouddrill:preferences` の説明が実装と不一致だった | **訂正済み**（「個人モード専用の互換ミラー」へ修正。未解決制限ではない） |
| **N-5 / R-2** | 構成図ラベルの折り返し・描画順・エッジラベル背景ピル | **大幅改善（Wave 9）**。全 12 図 26 ラベルで枠外はみ出し 0・最小実効 12.70px、文字切れ 0 |
| **v1.1 軽微 polish・任意メモ（4 件）** | `diag-011` 改善後の斜め線とグループラベルの交差、一部エッジラベルの語中改行、別タブで模試が破棄・置換された場合の案内、`data-page.tsx` の成功メッセージクリア、デモ開始直後の資格切替競合時のエラーログ扱い | **v1.1 軽微改善として記録**（学習データ保護・主要導線に影響なし） |

> Wave 9 の解消は Opus 5.6 W9-4B で「重大な残存・回帰なし（完了可）」と確認された。M-7 の本文改訂と v1.1 軽微 polish は未実施のまま正直に記録し、v1.1 で対応する。

---

## 9. 再現用コマンド一覧

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm validate:content
pnpm test:unit
pnpm test:content
pnpm build
pnpm test:e2e        # Playwright（desktop + mobile Pixel 7、`pnpm build` + `preview` を起動）
pnpm report:content  # 教材件数の実測集計
node scripts/design-scan.mjs http://127.0.0.1:4173 / /welcome ...  # 起動中のサイトを 1440px / 390px で検査
```

- デザイン検査のパス指定は `AGENTS.md` 6 章に従いハッシュルート（例: `/#/practice`）。

---

## 10. 更新履歴

| 日付 | 更新者 | 内容 |
| --- | --- | --- |
| 2026-12-29 | DeepSeek（文書担当、W8-2） | 新規作成。静的検証・ビルド、自動テスト（単体 9 ファイル / 70、教材 2 ファイル / 26、E2E 26/26）、デザイン検査 44 スキャン 0 件、セキュリティ・0 円制約・アクセシビリティ実測、教材 3 者分離 601/601 `verified`、独立レビュー条件充足、未検証項目・既知の制限（M-7、N-1〜N-5）を記録 |
| 2026-12-29 | DeepSeek（文書担当、Wave 9 最終同期） | Wave 9 の実測を反映。単体 **10 ファイル / 84 passed**・教材 **2 ファイル / 26 passed**・E2E **26 passed（約 3.6 分）**、Firefox / WebKit 実ブラウザ全ステップ PASS、200% ズーム相当（640px / DPR 2）0px、大容量バックアップ復元実測表（10.00MB 2.02 秒 / 18.00MB 3.00 秒 / 37.87MB 6.23 秒）、Opus 5.6 W9-4B **「完了可（重大な残存・回帰なし）」**、R-1〜R-3 解消、M-7 可視化・v1.1 軽微 polish、未実施項目を更新 |
| 2026-12-31 | DeepSeek（文書担当、公開・P10-08 実測反映） | 対象チェックアウトの絶対パス表記をリポジトリ相対表現へ変更。第 7 章「公開 URL 疎通確認（P10-08・2026-12-31 実測）」を追加（GitHub Pages 初回公開・Run `#52904315505` build 47s / deploy 8s 全ステップ成功、`HTTP/2 200`・HSTS `max-age=31556952`、`manifest.webmanifest` / `sw.js` 200、Playwright Chromium でタイトル「ようこそ \| CloudDrill」・4 ルート遷移＆リロード正常・エラー 0・HTTP 4xx/5xx 0・外部オリジン通信 0・CSP 違反 0・Service Worker 登録 `count: 1`）。未実施項目を独自ドメイン DNS 接続ほかへ更新 |
