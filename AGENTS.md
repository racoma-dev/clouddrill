# AGENTS.md — CloudDrill エージェント作業規約

最終更新: 2026-12-29 / 状態: 初版

CloudDrill（AWS 資格学習プラットフォーム）で作業するすべての AI エージェント向けのプロジェクト固有規約です。上位の指示（利用者の明示指示、T3 Code 共通ルール `~/.config/ai/orchestration.md`、秘密情報の取り扱い）を守ったうえで、本ファイルと各ドキュメントに従ってください。

## 1. 最初に読むもの

作業開始前に、次の順で必要な範囲を確認します。

1. `AGENTS.md`（本ファイル）
2. `docs/REQUIREMENTS.md` — 目的・制約・完成条件
3. `docs/EXAM_SPECS.md` — 対象資格の公式仕様と禁止表現（コンテンツ・採点に関わる場合）
4. `docs/PRODUCT_SPEC.md` — 34 画面・導線・各種機能仕様
5. `docs/DESIGN.md` — 見た目の正本（2026-12-29 時点で記入済み。変更は AD / 主要 UI 担当の責任で行う）
6. `docs/CONTENT_GUIDELINES.md` / `docs/CONTENT_REVIEW.md` — 教材制作・レビュー
7. `docs/COST.md` — 無料運用制約と外部サービス非依存
8. `docs/DECISIONS.md` — 採用済みの設計判断
9. `docs/TASKS.md` / `docs/PROGRESS.md` — タスクと現在の進捗

## 2. プロジェクトの不変条件

- **完全無料**: 学習者にとって無料、運営者にとって月額維持費 0 円。有料サービス・有料 API・有料プラン・広告・課金機能を持ち込まない。
- **バックエンドレス**: バックエンドサーバー、外部 DB、ログイン、API キー、有料 AI API を使わない。Supabase / Firebase / AWS アカウントも使わない。
- **データは端末内**: 学習データはブラウザ内（`localStorage` / `IndexedDB`）のみ。クラウド同期しない。エクスポート / インポート / リセットで利用者が管理できる。
- **静的配信**: 成果物は静的ファイルのみ（PWA の Service Worker を含む）。実行時に外部サービスへ通信しない（CDN・Web フォント・解析・画像ホットリンクを含む）。
- **教材は全問オリジナル**: 公式問題・過去問・問題集・転載コンテンツを使わない。出典を記録し、独立レビューと技術監修を経た `verified` のみ完成教材として数える。
- **公式仕様とアプリ評価を混同しない**: 対象は CLF-C02 と SAA-C03。公式の換算スコア（700/1000、720/1000）とアプリの正答率・独自評価を明確に区別し、合格保証や根拠のない合格確率を表示しない。
- **無断公開禁止**: push、PR 作成、外部公開、デプロイは利用者の明示許可があるまで行わない。
- **未実施を完了と書かない**: 進捗・テスト・レビュー・教材状態は、証拠があるものだけを完了・`verified` として記録する。

## 3. ドキュメントの正本と優先順位

| ドキュメント | 正本として扱う範囲 | 主な更新担当 |
| --- | --- | --- |
| `docs/REQUIREMENTS.md` | 目的、制約、機能/非機能要件、完成条件 | 文書担当（DeepSeek） |
| `docs/EXAM_SPECS.md` | 対象資格の公式仕様、分野配分、評価・禁止表現 | 文書担当（DeepSeek）＋ PM 確認 |
| `docs/PRODUCT_SPEC.md` | サービス設定、34 画面、導線、各モードの振る舞い | 文書担当（DeepSeek）＋ UI/UX 確認 |
| `docs/DESIGN.md` | 色・文字・余白・動き・守るルール | AD / 主要 UI 担当（**文書担当は編集しない**） |
| `docs/CONTENT_GUIDELINES.md` | 教材の作成基準・情報源・品質ルール | 文書担当（DeepSeek） |
| `docs/CONTENT_REVIEW.md` | レビュー観点、状態遷移、独立監修、未検証分離 | 文書担当（DeepSeek）＋ PM 確認 |
| `docs/COST.md` | 0 円アーキテクチャ、無料ホスティング条件、非依存証明 | 文書担当（DeepSeek） |
| `docs/TASKS.md` | Phase 0〜11 のタスク分解と担当 | PM（Neon）／文書担当が更新 |
| `docs/PROGRESS.md` | 現在の進捗・教材数・検証結果（**唯一の進捗正本**） | 各担当の報告を PM が反映 |
| `docs/DECISIONS.md` | ADR 形式の設計判断ログ | PM／文書担当 |

- ドキュメント間で矛盾を見つけたら、勝手に片方を書き換えず、PM に「箇所・矛盾内容・採用したい解釈」を報告する。
- 実装・試験結果とドキュメントが食い違う場合は、実際の状態を優先して記録し、仕様側の修正が必要か PM が判断する。
- 公式試験ガイドの改訂が疑われる場合は、`EXAM_SPECS.md` の基準日を確認し、PM に報告する。

## 4. 役割と編集境界

T3 Code 共通ルールの役割分担に従います。代表的な担当は次のとおりです（PM が案件ごとに必要な役割だけを起動する）。

| 役割 | 第一担当（代替） | 主な責任 |
| --- | --- | --- |
| PM | Neon（Sol） | 要件整理、担当決め、統合判断、最終検証、進捗正本の管理 |
| テックリード | Astra（Opus 5.6） | 重要設計の事前レビュー、難問の原因分析。読み取り専用 |
| AD / UI・UX 設計 | Neon（Opus 5.6） | `DESIGN.md` の確定、画面・導線・アクセシビリティ設計 |
| 主要 UI 実装 | Sonnet（DeepSeek） | 共通 UI・主要画面・モーション・コピーの基準作り |
| 画面・機能実装、文書、コンテンツ制作 | DeepSeek（Sonnet） | 画面展開、状態管理、ロジック、単体テスト、教材執筆、文書更新 |
| シニアエンジニア | Sol（設計確定後は DeepSeek へ分割可） | 難易度の高い実装・修正と回帰テスト |
| QA | Kimi（Haiku） | E2E・回帰・画面・操作・アクセシビリティ・コンテンツ検査。**編集はテストのみ** |
| 独立レビュアー | Opus 5.6 → Opus 5.5 → Astra | 実装・設計の独立レビュー。**編集禁止** |

- 子エージェントは再委任、push、PR 作成をしない。
- 調査・設計相談・レビューは読み取り専用。レビュアーは製品コード・教材を書き換えない。
- コンテンツの作成者・レビュアー・技術監修者は同一人物/同一エージェントにしない（詳細は `CONTENT_REVIEW.md`）。
- 編集範囲は担当ごとに分ける。同じファイルを複数担当が同時に編集しない。
- 親（PM）は原則コード編集しない。例外は利用者が明示した場合のみ。

## 5. ディレクトリ方針

2026-12-29 の確認時点で、既存の資産は `README.md`、`assets/icon.svg`、`docs/`（管理文書と `DESIGN.md`）、`scripts/design-scan.mjs`、pnpm/Vite/React のアプリ基盤（`package.json`、`pnpm-lock.yaml`、`index.html`、`src/`、`public/` 等）です。`content/` と `tests/e2e/` はまだ作成されていません（実装は並行作業中のため、作業前に実際のファイル一覧を確認すること）。

```text
/
├── AGENTS.md                  # 本ファイル
├── README.md                  # 既存。許可なく編集しない
├── assets/                    # 原画・素材。icon.svg は変更禁止
├── docs/                      # 仕様・管理文書（本群）
├── content/                   # 教材データ（JSON、Phase 2 以降に作成）
│   ├── questions/clf/         # CLF-C02 問題
│   ├── questions/saa/         # SAA-C03 問題
│   ├── services/              # AWS サービス図鑑
│   ├── comparisons/           # サービス比較
│   ├── diagrams/              # 構成図問題（SVG + メタデータ）
│   ├── flashcards/            # 単語カード
│   └── lessons/               # ミニレッスン
├── src/                       # アプリ本体（TypeScript + React 19 + Vite）
│   ├── app/                   # ルーティング（ハッシュ）、レイアウト、設定
│   ├── components/            # 共通 UI（ui / layout / shared）
│   ├── features/              # 画面・機能単位（追加予定）
│   ├── lib/                   # ストレージ（Dexie 等）、採点、SRS、検証
│   ├── content/               # 同梱コンテンツの型付きローダー
│   └── styles/                # DESIGN.md のトークン実装（tokens.css / global.css）
├── public/                    # 実行時に配信する静的ファイル（アイコン等）
├── scripts/                   # 検証・補助スクリプト（design-scan.mjs 等）
├── tests/                     # 単体・E2E・コンテンツ検証（整備予定）
├── package.json / pnpm-lock.yaml / tsconfig*.json / vite.config.ts / vitest.config.ts / playwright.config.ts
└── .agents/ .claude/          # ツール用スキル（勝手に変更しない）
```

- パッケージマネージャーは **pnpm**（`package.json` の `packageManager: pnpm@10.33.2`、Node.js `>=22.12`）。`package-lock.json` を作らない。
- 技術スタック: TypeScript（strict）、React 19、Vite、React Router（ハッシュルーティング）、Tailwind CSS v4、Radix UI、Zustand、Dexie（IndexedDB）、Zod、Recharts、Motion、vite-plugin-pwa、Vitest / Testing Library / Playwright。
- 教材データは `content/` の JSON を正本とし、`src/` に教材本文を直書きしない。
- コンテンツはビルド時に同梱し、実行時に外部から取得しない。フォントは `@fontsource-variable/inter` と `@fontsource-variable/jetbrains-mono` を同梱し、外部フォント配信を使わない。
- 一時ファイル・調査メモを作業領域に残さない。成果物と混在させない。
- 秘密情報（鍵・トークン・認証情報・`.env` の実値）を読まない・書き込まない・コミットしない。

## 6. 品質基準（Definition of Done）

挙動を変える作業は、次をすべて満たして初めて完了と報告できます。

- 仕様（`REQUIREMENTS.md` / `PRODUCT_SPEC.md` / `EXAM_SPECS.md` / `CONTENT_GUIDELINES.md`）と一致している。
- 関連する単体テスト・E2E・`content:validate` が追加または更新され、実行して成功している。
- `pnpm typecheck`、`pnpm lint`、`pnpm build` が成功している（基盤整備後）。
- 画面変更がある場合、`node scripts/design-scan.mjs <URL> <パス...>` を PC 幅（1440px）とスマートフォン幅（390px）で実行し、結果を記録している。ハッシュルーティングのためパスは `/#/practice` のように指定する。指摘は修正するか、`DESIGN.md` の「意図した例外」に理由を書いて残す（0 件は目的にしない）。あわせて 320px で横スクロールが起きないことを確認する。
- キーボード操作、フォーカス表示、コントラスト、`prefers-reduced-motion`、代替テキストを確認している。
- 実行時に外部オリジンへのリクエストがないことを確認している（`COST.md` の検証手順）。
- QA を実装担当と別モデル（Kimi または Haiku）が実施している。
- 挙動を変える実装・修正は、対象の設計・実装・修正に関与していないモデル（Opus 5.6 → Opus 5.5 → Astra）が独立レビューしている。軽微な誤字・整形のみ省略可（理由を記録）。
- 教材を追加・変更した場合、`CONTENT_REVIEW.md` の状態遷移と記録に従い、`verified` のみを完成教材として数えている。
- `TASKS.md` / `PROGRESS.md` / `DECISIONS.md` を実態に合わせて更新している。
- **未実行の検証を「成功」と書かない。未実施・失敗・確認済みを区別する。**

## 7. コマンド一覧

`package.json` の scripts に定義済みのコマンド（2026-12-29 確認時点）。パッケージマネージャーは **pnpm**。`validate:content` / `report:content` は scripts ファイル未整備のため、実行前に `scripts/validate-content.ts` 等の存在と動作を確認すること。実行できないコマンドを成功と報告してはいけません。

| 目的 | コマンド | 備考 |
| --- | --- | --- |
| 依存インストール | `pnpm install --frozen-lockfile` | `pnpm-lock.yaml` を使用。`npm install` は使わない |
| 開発サーバー | `pnpm dev` | Vite |
| 型チェック | `pnpm typecheck` | `tsc -b` |
| Lint | `pnpm lint` | `eslint . --max-warnings 0` |
| 単体テスト | `pnpm test` / `pnpm test:unit` | Vitest |
| コンテンツ検証テスト | `pnpm test:content` | `tests/content`（未整備） |
| E2E テスト | `pnpm test:e2e` | Playwright（`tests/e2e` 未整備） |
| 教材スキーマ・出典・状態検証 | `pnpm content:validate`（`pnpm validate:content`） | `scripts/validate-content.ts` が未作成の間は実行不可 |
| 教材件数レポート | `pnpm report:content` | `scripts/report-content.ts` が未作成の間は実行不可 |
| 本番ビルド | `pnpm build` | `tsc -b && vite build` |
| ビルド結果の静的プレビュー | `pnpm preview` | Vite preview |
| 整形 | `pnpm format` | Prettier（実行前に差分を確認） |
| デザイン検査 | `node scripts/design-scan.mjs <URL> <パス...> [--json <保存先>]` | 起動中のサイトの PC 1440px / スマホ 390px を検査。Playwright と `.agents/skills/impeccable` が必要 |

- 禁止コマンド: デプロイ（`gh-pages`、`wrangler deploy` 等）、`git push`、PR 作成、外部サービスへのアップロード、有料サービスへのサインアップ。
- `git` の破壊的操作（`reset --hard`、`clean -fd`、履歴書き換え、強制 push）は禁止。必要な場合は PM 経由で利用者の許可を得る。

## 8. 禁止事項

### 8.1 サービス・構成

- Supabase、Firebase、AWS アカウント、外部 DB、バックエンドサーバー、ログイン/認証、API キー、有料 AI API の導入。
- 実行時の外部通信（CDN、Google Fonts 等の Web フォント、解析 SDK、広告、埋め込み、画像の外部 URL 参照）。
- 有料プラン・有料ドメイン・有料依存を前提にした設計。月額 0 円の制約を破る変更。
- 利用者の学習データを外部へ送信・保存すること。

### 8.2 公開・権限

- 明示許可のない `git push`、PR 作成、外部公開、デプロイ、リポジトリの公開設定変更。
- `README.md`、`assets/icon.svg`、`docs/DESIGN.md` の無断変更（それぞれ所有者・別担当の領域）。
- 認証・権限の拒否を別ツールや別経路で迂回すること。
- 秘密情報・認証情報の読み取り、表示、保存、送信、他エージェントへの取得依頼。

### 8.3 コンテンツ・表現

- 公式問題・過去問・問題集・有料教材・他サイトからの転載、軽微な言い換えによる流用。
- AWS 公式ドキュメントの長文引用、公式ロゴ・図表の無断利用。
- 合格保証、根拠のない合格率・合格確率、公式換算スコアとの混同、公式問題・本番再現をうたう表現（詳細は `EXAM_SPECS.md`）。
- 出典未記録、レビュー未実施、状態を偽った教材の公開。
- 未検証（`reviewed` / `draft` / `needs_revision`）教材を通常画面・模試・完成数に混ぜること。
- デモモードのデータと実データの混在。

### 8.4 進捗・報告

- 未実施の作業・テスト・レビューを完了と書くこと。
- 失敗・スキップ・未実行を明記せず成功と報告すること。
- 他担当の成果を自分の担当として報告すること。
- 一時的な利用制限・ツール停止を、テスト失敗や実装完了として扱うこと。

## 9. 教材作成・レビューの要点

詳細は `docs/CONTENT_GUIDELINES.md` と `docs/CONTENT_REVIEW.md` に従います。

- 全問オリジナル。情報源は公式試験ガイド → AWS 公式ドキュメント等の優先順位で、出典 URL・取得日・対象資格を記録する。
- 状態は `draft` → `reviewed` → `verified`（必要時に `needs_revision` / `archived`）。作成者自身によるレビュー・技術監修は認めない。
- レビュー観点は 10 項目すべてを確認し、記録を残す。SAA 問題は SAA 5 観点で検討する。
- 通常画面・模試・完成教材数・統計の対象は `verified` のみ。`reviewed` は「技術監修前」と明示した専用領域に分離する。
- 教材の変更・誤り発見時は、`verified` を黙って書き換えず `needs_revision` に戻して再レビューする。

## 10. 進捗と設計判断の記録

- 進捗の正本は `docs/PROGRESS.md`。タスク完了時は、実施内容・検証結果（コマンドと結果）・残件を PM に報告し、PM が反映する。
- `docs/TASKS.md` のチェックは、受け入れ条件を満たし PM が確認したものだけを完了にする。
- 設計判断・採用しなかった案・制約は `docs/DECISIONS.md` に ADR として追記する。実装後に判明した制約も追記する。
- 複数工程にまたがる案件では、T3 Code 共通ルールに従い引き継ぎ記録を残す。秘密情報や生ログは含めない。
- 利用枠切れ・起動失敗・レート制限が起きた場合は、変更済みファイル、実施済み/未実施の検証、次に確認する点を短く返す。

## 11. 迷ったときの判断基準

1. 完全無料・バックエンドレス・外部非依存を守れるか。
2. 全問オリジナルと出典・レビューの透明性を守れるか。
3. 公式仕様とアプリ独自評価を混同させないか。
4. 未検証のものを未検証として扱えているか。
5. 進捗を実際より進んで見せていないか。

判断できない場合は、PM に論点・選択肢・自分の推奨と理由を短く報告し、勝手に仕様を追加しない。
