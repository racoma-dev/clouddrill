# 教材作成テンプレート

最終更新: 2026-12-29 / 状態: 実装スキーマ確認版（`src/schemas/content.ts` / `src/schemas/primitives.ts` 準拠）
対象: 問題、AWS サービス図鑑、サービス比較、単語カード、ミニレッスン、構成図問題（4 パターン）。

本書は Phase 3 以降の教材作成者が、`docs/CONTENT_GUIDELINES.md` と `docs/CONTENT_REVIEW.md` に従って新しい教材を追加する際に複製して使う記入テンプレート集です。テンプレートは `content/` に置かないため、本番ビルド・教材件数（601 件）・検証対象には混入しません。

## 1. ファイル一覧

| ファイル | 対応スキーマ（`src/schemas/content.ts`） | 内容 |
| --- | --- | --- |
| `question.template.json` | `questionSchema` | 単一選択・複数選択の 2 例を含む配列。各要素が 1 問に対応 |
| `service.template.json` | `serviceEntrySchema` | AWS サービス図鑑 1 件分 |
| `comparison.template.json` | `comparisonEntrySchema` | サービス比較 1 組分（サービス 3 件・観点 4 軸の例） |
| `flashcard.template.json` | `flashcardSchema` | 単語カード 1 枚分 |
| `lesson.template.json` | `miniLessonSchema` | ミニレッスン 1 本分（図・確認問題を含む例） |
| `diagram.template.json` | `diagramProblemSchema` | 構成図問題 4 パターン（`fill-in-blank` / `service-selection` / `data-flow` / `architecture-improvement`）の 4 例を含む配列 |

- `question.template.json` と `diagram.template.json` は複数例を 1 ファイルにまとめた配列です。実際に `content/` へ追加するときは、必要な要素だけを取り出して配置します（`content/` のローダーは配列・単一オブジェクトのどちらも受け付けます）。
- 6 つの JSON はすべて、テンプレートの各要素が対応する Zod スキーマでエラー 0 件でパースできることを確認済みです（検証手順は第 3.1 節）。
- `question.template.json` の 1 要素目は `clf-c02`、2 要素目は `saa-c03` の例です。資格ディレクトリ配下に置く場合は、該当する要素だけをその資格のディレクトリへ配置してください（1 ファイルに異なる資格の問題を混在させると `catalog.ts` の資格一致検査でエラーになります）。`diagram.template.json` は全 4 例とも `saa-c03` の例です。
- すべてのテンプレートは `reviewStatus: "draft"`、`lastVerifiedAt: null`、`version: 1` です。**未レビューの教材を `verified` にしてはいけません。**

## 2. 使い方

1. 追加する教材種別に対応するテンプレートを開き、内容をコピーします。
2. 次のフィールドを実際の値に置き換えます。
   - `id`: 既存教材と重複しない一意 ID（例: 問題 `clf-d01-9001`、図鑑 `svc-...`、比較 `cmp-...`、カード `fc-...`、レッスン `lesson-...`、構成図 `diag-...`）。ID は `/^[a-z0-9][a-z0-9._:-]*$/i` に一致させる。
   - `references`: S1/S2 の公式情報を 1 件以上。`{ "title": "...", "url": "https://..." }` の形式。`http` / `https` のドメイン URL のみ。
   - `examId` / `examIds` / `exam`: 配置先の資格ディレクトリと一致させる（`content/exams/clf-c02/...` なら `clf-c02` / `CLF-C02`）。問題の `exam` は資格設定の `code` と一致させる。
   - `domain`: 資格設定の分野 ID（`clf-d1` 等）または分野コード（`D1` 等）。`catalog.ts` が読み込み時に分野 ID へ正規化します。
   - `stageId`（レッスン）: 資格設定の `roadmap` に存在し、そのステージの `domainIds` に `domain` が含まれること。
   - 教材本文・選択肢・解説・図の座標・関連サービス ID など。プレースホルダーの「テンプレート例」文言はすべて削除する。
3. 配置先は種別ごとに次のとおりです。
   - 問題: `content/exams/<examId>/questions/dNN.json`（または `content/questions/clf/...` / `content/questions/saa/...`）
   - サービス図鑑: `content/services/services.json`（または `content/exams/<examId>/services/...`）
   - サービス比較: `content/comparisons/comparisons.json`
   - 単語カード: `content/exams/<examId>/flashcards/cards.json`
   - ミニレッスン: `content/exams/<examId>/lessons/lessons.json`
   - 構成図問題: `content/diagrams/diagrams.json`（または `content/exams/<examId>/diagrams/...`）
4. 作成後は `draft` のまま検証コマンドを実行し、エラー 0 件を確認します。
5. `docs/CONTENT_REVIEW.md` の 3 者分離フロー（作成 → 一次レビュー → 独立技術監修）を経て初めて `verified` にします。

### 2.1 図鑑・比較・カード・レッスンの配置時の注意

- **図鑑**: `examIds` は 1 件以上。`similarServices` は存在するサービス ID のみ。`clfFocus` / `saaFocus` の両方を記入する。
- **比較**: `serviceIds` は 2 件以上。`matrix` は「行が `axes`、列が `serviceIds`」またはその転置で全セルを埋める。`bestFor` / `notIdealFor` のキーは `serviceIds` と完全一致。`scenarios[].recommendedServiceId` は `serviceIds` に含まれる ID にする。
- **単語カード**: `relatedServices` は存在するサービス ID。`confusableTerms` / `tags` は重複禁止。1 枚 1 概念、裏面は 150 字以内を目安にする。
- **レッスン**: `sections` は 1 件以上。`checkQuestions` の `id` は一意で、`correctAnswer` は `options` の ID のいずれかにする。`diagram` を付ける場合はノード ID 一意・全エッジの `from` / `to` がノードに存在すること（`validGraph`）。
- **構成図（4 パターン）**:
  - `fill-in-blank`（サービス配置）: `slots` / `candidates` は 1 件以上。各 `validSolutions` は全 `slots` の ID をキーに持ち、値が `candidates` の ID であること。
  - `service-selection`（サービス選択）: `targetNodeId` がノードに存在し、`options` は 2 件以上、`validOptionIds` は選択肢 ID の部分集合、`optionExplanations` は全選択肢 ID と完全一致。
  - `data-flow`（処理順序）: `steps` の `nodeId` がノードに存在し、各 `validOrders` は全 `steps` の ID を過不足なく並べた配列。
  - `architecture-improvement`（構成改善）: `options` 2 件以上、`correctOptionIds` は選択肢 ID の部分集合、`optionExplanations` は全選択肢 ID と完全一致、`improvedNodes` / `improvedEdges` が `validGraph` を満たす。
  - 全パターン共通: `nodes` の ID 一意、`edges` の参照整合、`groups` の ID 一意と `group.nodeIds` の存在、`altText` 必須。

### 2.2 問題のシャッフル互換・解説ルール（重要）

CloudDrill は選択肢を問題ごとに決定的にシャッフルして表示します（`src/domain/scoring.ts`、`src/features/questions/detail-page.tsx`）。そのため、解説・選択肢解説・レッスン確認問題の解説では次を守ります。

- **選択肢記号（「正解はA」「選択肢Bです」「AとB」など）を書かない。** 選択肢は表示順が変わるため、記号参照は誤解を生みます。必ず選択肢の本文を引用するか、内容で説明する（例: 「正解は『使った分だけ支払う従量課金の考え方を取り入れられる。』です。」）。
- 選択肢 ID は表示順ではなく正解判定のキーとして使う。`correctAnswers` は選択肢 ID の配列で指定する（一意・1 件以上）。
- `requiredAnswers` と `correctAnswers.length` を一致させる。`single` は 1、`multiple` は 2 以上。問題文に複数選択の選択数を明記する。
- 選択肢の `text` は NFKC 正規化・小文字化で一意にする（同じ内容の選択肢を禁止）。`options` と `optionExplanations` のキー集合を完全一致させる。
- 解説には、正解の理由、すべての誤答理由、試験のポイント、関連知識を含める（`docs/CONTENT_GUIDELINES.md` 4.3）。
- 禁止表現（合格保証・合格率・公式換算スコアとの混同など、`docs/EXAM_SPECS.md` 6.3）を使わない。
- 料金・上限値・クォータを断定しない。料金モデルと公式参照を書く。

`pnpm validate:content` は `question.explanation`、`optionExplanations` の全値、`lesson.checkQuestions[].explanation` に対して、選択肢記号参照をエラーにします（`scripts/validate-content.ts` の `inspectExplanationReferences` / `hasOptionLetterReference`）。「アカウント A」「AZ A」「M&A」「VPC A」等の正当な表記は許可されます。

## 3. 検証コマンド

リポジトリ直下で次を実行します（パッケージマネージャーは pnpm）。

| 目的 | コマンド | 内容 |
| --- | --- | --- |
| 教材スキーマ・参照・状態・禁止表現・重複検査 | `pnpm validate:content`（別名 `pnpm content:validate`） | `scripts/validate-content.ts`。`content/` を再帰走査し、Zod スキーマ、ID 重複、資格・分野・ステージ参照、解説の選択肢記号参照、重複・類似問題、配分・難易度警告を検査する。エラーが 1 件以上なら終了コード 1 |
| 教材件数レポート | `pnpm report:content` | `scripts/report-content.ts`。検証でエラーが 0 件の場合だけ、資格別・種別別・分野別・難易度別の Markdown カバレッジ表を出力する。`verified` のみを完成数として集計する |
| コンテンツテスト | `pnpm test:content` | `tests/content/` の Vitest（スキーマ・カタログ・解説記号参照のテスト） |
| 関連する単体・E2E テスト | `pnpm test:unit` / `pnpm test:e2e` | 教材変更の影響範囲（出題・図解・リンク整合など）を確認する |

- `pnpm build` は `pnpm validate:content && tsc -b && vite build` の順で実行されるため、検証エラーがあるとビルドも失敗します。
- `pnpm report:content` は検証エラーがあると失敗します。まず `pnpm validate:content` を通してください。
- 警告（難易度分布・類似問題など）は失敗にしませんが、教材品質の観点で確認し、必要なら修正します。

### 3.1 テンプレート自体の確認

テンプレートは `content/` に置かないため通常の `pnpm validate:content` の対象外です。テンプレートのスキーマ適合は、プロジェクトの依存（`tsx` と `zod`）を使って次のように確認できます（一時スクリプトは作業領域外に置く）。

```bash
pnpm exec tsx -e "
import { readFileSync } from 'node:fs';
import { comparisonEntrySchema, diagramProblemSchema, flashcardSchema, miniLessonSchema, questionSchema, serviceEntrySchema } from './src/schemas/content.ts';
const read = (name: string) => JSON.parse(readFileSync('docs/templates/' + name, 'utf8'));
const check = (label: string, schema: { parse: (value: unknown) => unknown }, value: unknown) => {
  schema.parse(value);
  console.log('OK', label);
};
for (const item of read('question.template.json')) check('question ' + item.id, questionSchema, item);
check('service', serviceEntrySchema, read('service.template.json'));
check('comparison', comparisonEntrySchema, read('comparison.template.json'));
check('flashcard', flashcardSchema, read('flashcard.template.json'));
check('lesson', miniLessonSchema, read('lesson.template.json'));
for (const item of read('diagram.template.json')) check('diagram ' + item.id, diagramProblemSchema, item);
"
```

- このコマンドは Zod スキーマ適合のみを確認する。選択肢記号参照などの教材検証は、実際に `content/` へ配置したのち `pnpm validate:content` で確認する。

## 4. 3 者分離のレビューフロー

`docs/CONTENT_REVIEW.md` に従い、作成者・一次レビュアー・独立技術監修者を必ず別の担当・別モデルに分けます。同じモデルの別スレッドは独立した担当とみなしません。

1. **作成（作成者）**: 本テンプレートを複製し、`reviewStatus: "draft"`、`lastVerifiedAt: null` で作成する。出典を記録し、自己チェックで明らかな誤りを除く。
2. **一次レビュー（作成者と別モデル）**: ブラインド解答（正解・解説を見ずに問題文と選択肢だけで解答）のうえ、`docs/CONTENT_REVIEW.md` 4 章の 10 観点をすべて確認する。
   - 合格: `CONTENT_REVIEW_LOG.md` に記録し、`reviewStatus` を `reviewed` にする（`lastVerifiedAt` は `null` のまま）。
   - 不合格: 理由を記録し、`reviewStatus` を `needs_revision` にする。
3. **修正（作成者）**: `needs_revision` の指摘に対応し、`version` を 1 増やして `draft` に戻す。修正内容をログに記録する。
4. **独立技術監修（作成者・一次レビュアーと別モデル）**: 技術的正確性、出典の裏付け、選択肢・解説の妥当性、SAA 5 観点、図の整合性を独立に確認する。
   - 合格: `CONTENT_REVIEW_LOG.md` に記録し、`reviewStatus` を `verified`、`lastVerifiedAt` を確認日（`YYYY-MM-DD` またはオフセット付き ISO 日時）にする。`pnpm validate:content` の通過を確認する。
   - 不合格: `needs_revision` に戻し、根拠を記録する。
5. **PM 確認**: 状態・記録・検証結果を確認し、`verified` のみを通常画面・模試・復習・統計・完成数へ反映する。`reviewed` は「技術監修前プレビュー」専用領域に分離し、模試・復習・統計・完成数・デモには含めない。
6. **監査**: リリース前・四半期ごと・公式改訂時に `verified` 教材の 10% 以上（最低 10 件）と全構成図問題を再確認する。

### 4.1 状態遷移早見表

| From | To | 条件・記録 |
| --- | --- | --- |
| `draft` | `reviewed` | 一次レビュー合格。`CONTENT_REVIEW_LOG.md` に記録し `reviewStatus` を更新 |
| `draft` | `needs_revision` | 一次レビュー不合格または修正が必要。理由を記録 |
| `reviewed` | `verified` | 独立技術監修合格。`lastVerifiedAt` を設定し、`validate:content` 通過 |
| `reviewed` | `needs_revision` | 技術監修で不備を発見。重要度・箇所・根拠を記録 |
| `needs_revision` | `draft` | 指摘修正と `version` 増加。修正内容を記録 |
| `verified` | `needs_revision` | 誤り・公式改訂・監査指摘。直ちに対象から除外し記録 |
| `verified` | `archived` | 出題範囲外・置換・廃止。PM が理由を記録 |
| `archived` | `draft` | 再活用。`version` を増やし全フローを再実施 |

禁止遷移: `draft` → `verified`、`reviewed` → `verified` の監修省略、`needs_revision` → `verified` / `reviewed`、`archived` → `verified` / `reviewed`、`verified` の本文を状態変更なしで編集すること、作成者自身による `reviewed` / `verified` への昇格。

### 4.2 レビュー記録の必須項目

`docs/CONTENT_REVIEW_LOG.md` に追記する項目は、日時、教材 ID / バージョン、種別・遷移、作成者・一次レビュアー・技術監修者（役割・モデル名）、ブラインド解答結果、観点 1〜10 の PASS / FAIL / N/A（理由）、確認した出典 URL と参照日、指摘（重要度・箇所・内容・修正案）、判定、備考です。記録のない状態遷移は行いません。

## 5. スキーマ上の注意（実装確認済み）

- 共通フィールド `id` / `references` / `reviewStatus` / `lastVerifiedAt` / `version` は全教材で必須。`lastVerifiedAt` は `null` でもフィールド自体は必須（`undefined` 不可）。
- `reviewStatus` が `verified` のときは `lastVerifiedAt` に日付（`YYYY-MM-DD` またはオフセット付き ISO 日時）が必須。`verified` 以外では `null` を許容する。
- `references` は 1 件以上。`url` は `http` / `https` のドメイン URL。
- 問題は `options` 2 件以上、`optionExplanations` のキーが選択肢 ID と完全一致、`correctAnswers` の全 ID が選択肢に存在すること。
- 構成図は `nodes` の ID 一意、全 `edges` の `from` / `to` がノードに存在、`groups` の `nodeIds` が存在するノードを参照すること。
- 現行スキーマには `author` / `reviewer` / `technicalReviewer` / `reviewedAt` / `verifiedAt` / `reviewLog` / `status` / `sourceRefs` / `saaPerspectives` は存在しません。レビュー担当・日付・観点・出典確認は `CONTENT_REVIEW_LOG.md` に、教材本文のメタ情報は現行フィールドに記録します。詳しくは `docs/CONTENT_SCHEMA.md` と `docs/CONTENT_REVIEW.md` を参照してください。
