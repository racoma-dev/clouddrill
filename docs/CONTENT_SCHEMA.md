# CONTENT_SCHEMA.md — 教材スキーマ仕様（Zod v4）

最終更新: 2026-12-29 / 状態: 実装確認版（`src/schemas/content.ts`、`src/schemas/primitives.ts`、`src/services/content/`、`scripts/validate-content.ts` の確認に基づく）

本書は `content/` に置く教材 JSON の型、必須項目、相互参照の検証、バージョン管理、改訂・廃止時の履歴保全、自動検証ルールを定義する。教材の執筆基準は `CONTENT_GUIDELINES.md`、レビュー状態遷移は `CONTENT_REVIEW.md` を正本とする。

## 1. スキーマの所在と基本型

- 実行時スキーマ: `src/schemas/content.ts`（`contentSchemas`）
- 基本型: `src/schemas/primitives.ts`
- 型エイリアス: `src/types/content.ts`（`ExamConfig`、`Question`、`ServiceEntry`、`ComparisonEntry`、`Flashcard`、`MiniLesson`、`DiagramProblem`、`ReviewStatus`、`Difficulty`、`ContentKind`、`ContentCatalog`、`MaterialKind`）
- 教材ファイル読込: `src/services/content/loader.ts`
- ファイル判定・カタログ構築: `src/services/content/catalog.ts`
- 検証コマンド: `pnpm content:validate`（`scripts/validate-content.ts`）、レポート: `pnpm report:content`（`scripts/report-content.ts`）

### 1.1 基本型（`primitives.ts`）

| 名前 | 定義 |
| --- | --- |
| `text` | `z.string().trim().min(1)`（前後空白除去後 1 文字以上） |
| `id` | 1 文字以上、`/^[a-z0-9][a-z0-9._:-]*$/i` |
| `dateKey` | `z.iso.date()`（`YYYY-MM-DD`） |
| `isoTimestamp` | `z.iso.datetime({ offset: true })` |
| `documentDate` | `dateKey` または `isoTimestamp` の union |
| `timestamp` | 0 以上の安全な整数（最大 `8_640_000_000_000_000`） |
| `count` | 0 以上の整数 |
| `positive` | 1 以上の整数 |
| `fraction` | 0〜1 の数値 |
| `version` | 正の整数 |
| `httpUrl` | `z.url({ protocol: /^https?$/, hostname: z.regexes.domain })` |
| `unique(schema)` | 配列要素の重複を禁止 |
| `uniqueIds` | `{ id }` の配列で ID 重複を禁止 |
| `sameKeys(actual, expected)` | 重複のない同じキー集合であること（順不同） |

### 1.2 列挙型

- `difficultySchema`: `beginner` / `standard` / `applied` / `practical`
- `reviewStatusSchema`: `draft` / `reviewed` / `verified` / `needs_revision` / `archived`

### 1.3 全教材共通の `material`

問題・サービス・比較・単語カード・ミニレッスン・構成図問題は、次のフィールドを共通に持つ。

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `id` | `id` | 同一種別内で一意 |
| `references` | `{ title, url }[]`（1 件以上） | `url` は `httpUrl` |
| `reviewStatus` | `reviewStatusSchema` | 教材状態 |
| `lastVerifiedAt` | `documentDate \| null` | `verified` の場合は null 不可（`hasVerifiedDate` 検証） |
| `version` | `version`（正の整数） | 改訂のたびに増やす |

`verified` 以外は `lastVerifiedAt: null` を許容するが、スキーマ上はフィールド自体が必須（`undefined` 不可）。

## 2. `ExamConfig`（`examConfigSchema`）

ファイル: `content/exams/<examId>/exam-config.json`（単一オブジェクト）。

| フィールド | 型 | 説明・制約 |
| --- | --- | --- |
| `id` | `id` | 資格 ID。ディレクトリ名と一致させる |
| `code` | `^[A-Z][A-Z0-9]*-[A-Z][0-9]+$` | 例: `CLF-C02`、`SAA-C03` |
| `name` / `shortName` / `level` | `text` | 正式名、略称、レベル |
| `version` | `version` | 設定バージョン |
| `durationMinutes` | `positive` | 試験時間（分） |
| `questionCount` | `positive` | 総出題数 |
| `scoredCount` | `positive` | 採点対象数 |
| `unscoredCount` | `count` | 非採点数 |
| `domains` | 1 件以上の配列 | `{ id, code, name, shortName, weightPercent(1..100), description }` |
| `scoring` | オブジェクト | `{ scaledMin, scaledMax, passingScore, disclaimer }` |
| `roadmap` | 1 件以上の配列 | `{ id, order(positive), title, description, domainIds(非空・一意), tags(一意), lessonIds(一意), targetQuestions(count) }` |
| `officialUrl` / `examGuideUrl` | `httpUrl` | 公式リンク |
| `lastCheckedAt` | `documentDate` | 公式確認日 |

検証:

- `questionCount === scoredCount + unscoredCount`
- `domains` の `id` と `code` がそれぞれ一意、`weightPercent` の合計が 100
- `scaledMin < scaledMax` かつ `scaledMin <= passingScore <= scaledMax`
- `roadmap` の `id` と `order` が一意、各 `domainIds` が `domains` に存在

## 3. `Question`（`questionSchema`）

| フィールド | 型 | 説明・制約 |
| --- | --- | --- |
| 共通 `material` | — | 上記参照 |
| `examId` | `id` | 資格 ID |
| `exam` | `examCode` | 試験コード（ディレクトリの資格の `code` と一致） |
| `domain` | `id` | 分野 ID（または分野コード。カタログ構築時に分野 ID へ正規化） |
| `category` | `text` | トピック分類 |
| `difficulty` | `difficultySchema` | 難易度 |
| `type` | `'single' \| 'multiple'` | 単一選択・複数選択 |
| `question` | `text` | 問題文 |
| `scenario` | `text \| null` | 前後空白を除去。不要なら `null` |
| `requiredAnswers` | `positive` | 正解数・選択数 |
| `options` | `{ id, text }[]`（2 件以上） | 選択肢 |
| `correctAnswers` | `unique(id)`（1 件以上） | 正解選択肢 ID |
| `explanation` | `text` | 問題全体の解説 |
| `optionExplanations` | `Record<optionId, text>` | 全選択肢の解説（キーが選択肢 ID と完全一致） |
| `keyPoints` | `text[]` | 要点 |
| `relatedServices` | `unique(id)` | 関連サービス ID |
| `tags` | `unique(text)` | タグ |
| `deprecatedAt` | `documentDate \| null`（任意） | 任意フィールド |

検証:

- `verified` なら `lastVerifiedAt !== null`
- 選択肢 ID が一意、かつ選択肢テキストが NFKC 正規化・小文字化で一意
- `requiredAnswers === correctAnswers.length`
- `single` は `requiredAnswers === 1`、`multiple` は `requiredAnswers >= 2`
- `correctAnswers` の全 ID が選択肢に存在
- `optionExplanations` のキー集合が選択肢 ID 集合と一致し、各値は空でない `text`
- 検証スクリプト（後述）が解説中の選択肢記号参照（「正解はA」等）をエラーにする

## 4. `ServiceEntry`（`serviceEntrySchema`）

| フィールド | 型 |
| --- | --- |
| 共通 `material` | — |
| `officialName` / `shortName` | `text` |
| `abbreviation` | `text \| null`（前後空白除去） |
| `category` | `text` |
| `oneLiner` / `description` | `text` |
| `keyFeatures` / `useCases` | `text[]` |
| `typicalArchitecture` / `pricingModel` | `text` |
| `similarServices` | `unique(id)` |
| `confusionPoints` | `text[]` |
| `clfFocus` / `saaFocus` | `text` |
| `relatedTerms` | `unique(text)` |
| `examIds` | 1 件以上の一意な `id` 配列 |

## 5. `ComparisonEntry`（`comparisonEntrySchema`）

| フィールド | 型 |
| --- | --- |
| 共通 `material` | — |
| `title` / `category` | `text` |
| `examIds` | 1 件以上の一意な `id` 配列 |
| `serviceIds` | 2 件以上の一意な `id` 配列 |
| `summary` | `text` |
| `axes` | `{ id, label }[]`（1 件以上、ID 一意） |
| `matrix` | `Record<id, Record<id, text>>` |
| `bestFor` / `notIdealFor` | `Record<serviceId, text[]>` |
| `examTips` | `text[]` |
| `scenarios` | `{ requirement, recommendedServiceId, reason }[]` |
| `relatedTags` | `unique(text)` |

検証:

- `matrix` は「行が `axes` の ID、列が `serviceIds`」またはその転置のどちらでもよく、全セルが揃っていること
- `bestFor` / `notIdealFor` のキー集合が `serviceIds` と一致
- `scenarios[].recommendedServiceId` が `serviceIds` に含まれる

## 6. `Flashcard`（`flashcardSchema`）

| フィールド | 型 |
| --- | --- |
| 共通 `material` | — |
| `examId` / `domain` / `category` | `id` / `id` / `text` |
| `serviceId` | `id`（任意） |
| `abbreviation` | `text`（任意） |
| `front` / `questionPrompt` / `back` / `primaryUseCase` | `text` |
| `keyPoints` | `text[]` |
| `relatedServices` | `unique(id)` |
| `confusableTerms` | `unique(text)` |
| `tags` | `unique(text)` |

## 7. `MiniLesson`（`miniLessonSchema`）

| フィールド | 型 |
| --- | --- |
| 共通 `material` | — |
| `examId` / `domain` / `stageId` | `id` |
| `title` | `text` |
| `estimatedMinutes` | `positive` |
| `difficulty` | `difficultySchema` |
| `objectives` | `text[]` |
| `sections` | `{ heading, body, glossary? }[]`（1 件以上、`glossary` は `{ term, meaning }[]`） |
| `diagram`（任意） | `{ title, altText, nodes, edges }`。`validGraph` でノード ID 一意・エッジ両端が存在 |
| `useCases` / `similarServiceNotes` / `examTips` | `text[]` |
| `checkQuestions` | `{ id, question, options, correctAnswer, explanation }[]` |
| `summary` | `text[]` |
| `relatedServices` | `unique(id)` |

検証:

- `checkQuestions` の ID が一意
- 各確認問題の `options`（2 件以上）の ID が一意で、`correctAnswer` が存在する選択肢 ID
- `diagram` を付ける場合はノード ID 一意・エッジ参照整合

### 7.1 図の共通部品（`diagramNode` / `diagramEdge` / `diagramGroup`）

- `diagramNode`: `id`, `label`, `sublabel?`, `x`, `y`, `kind`, `slotId?`, `highlight?`
- `diagramEdge`: `id?`, `from`, `to`, `label?`, `dashed?`
- `diagramGroup`: `id`, `label`, `nodeIds?`, `x?`, `y?`, `width?(positive)`, `height?(positive)`, `tone?`

`validGraph` はノード ID の一意性と、全エッジの `from` / `to` がノードに存在することを検査する。

## 8. `DiagramProblem`（`diagramProblemSchema`）— 4 パターン

`diagramFields`（全パターン共通）:

| フィールド | 型 |
| --- | --- |
| 共通 `material` | — |
| `examIds` | 1 件以上の一意な `id` 配列 |
| `domain` / `title` | `id` / `text` |
| `difficulty` | `difficultySchema` |
| `scenario` / `prompt` | `text` |
| `altText` | `text` |
| `nodes` / `edges` / `groups` | 節 7.1 の部品配列 |
| `hints` | `text[]` |
| `explanation` | `text` |
| `keyPoints` | `text[]` |
| `relatedServices` | `unique(id)` |

`pattern` による判別 union（`discriminatedUnion('pattern', [...])`）。

| `pattern` | 追加フィールドと検証 |
| --- | --- |
| `fill-in-blank`（サービス配置） | `slots`（1 件以上、ID 一意、`{ id, label, x, y }`）、`candidates`（1 件以上、ID 一意、`{ id, label, category }`）、`validSolutions`（1 件以上、`Record<slotId, candidateId>`）。各解は全スロットのキーを持ち、値が候補 ID に存在すること |
| `service-selection`（サービス選択） | `targetNodeId`、`options`（2 件以上、ID 一意、`{ id, label, description }`）、`validOptionIds`（1 件以上）、`optionExplanations`（全選択肢キーと一致）。`targetNodeId` がノードに存在すること |
| `data-flow`（処理順序） | `steps`（1 件以上、ID 一意、`{ id, nodeId, label }`）、`validOrders`（1 件以上、各順序が全ステップ ID の完全一致配列）。各 `step.nodeId` がノードに存在すること |
| `architecture-improvement`（構成改善） | `goal`、`options`（2 件以上、ID 一意）、`correctOptionIds`（1 件以上）、`optionExplanations`（全選択肢キーと一致）、`improvedNodes`、`improvedEdges`（`validGraph` を満たす）。`correctOptionIds` が選択肢に存在すること |

全パターン共通の追加検証:

- `validGraph(value)`（ノード ID 一意・エッジ参照整合）
- `groups` の ID 一意、`group.nodeIds` が存在するノードのみ
- `verified` なら `lastVerifiedAt` が必須

画面では `PATTERN_LABELS` により `fill-in-blank` = サービス配置、`service-selection` = サービス選択、`data-flow` = 処理順序、`architecture-improvement` = 構成改善 と表示する（`src/features/architecture/catalog.ts`）。

## 9. 教材ファイル配置とカタログ構築

`loadContentCatalog` は `import.meta.glob('../../../content/**/*.json')` で全 JSON を読み込み、`parseContentFiles` に渡す。`identifyContentFile(file)` の判定は次のとおり。

| パスパターン | 種別 | 期待する `examId` |
| --- | --- | --- |
| `content/exams/<examId>/exam-config.json` | `exams` | `<examId>` |
| `content/exams/<examId>/diagrams/...` | `architectures` | `<examId>` |
| `content/exams/<examId>/<questions\|services\|comparisons\|flashcards\|lessons\|architectures>/...` | 対応する種別 | `<examId>` |
| `content/questions/clf/...` | `questions` | `clf-c02` |
| `content/questions/saa/...` | `questions` | `saa-c03` |
| `content/diagrams/...` | `architectures` | なし |
| `content/<questions\|services\|comparisons\|flashcards\|lessons\|architectures>/...` | 対応する種別 | なし |

- `exams` 以外は、JSON が配列なら各要素を、オブジェクトなら 1 件として解釈する。`exams` は常に単一オブジェクトとして扱う。
- 同一種別内で `id` が重複するとエラー（先に読まれたファイルパスもメッセージに含める）。ファイルはパス昇順で処理する。
- 資格ディレクトリ配下の教材は、`examId` または `examIds` にディレクトリの資格が含まれること。
- `parseContentFiles` の追加整合検査:
  - 資格の `code` 重複はエラー
  - 教材が参照する `examId` / `examIds` が存在する `exams` にない場合はエラー
  - `question.exam` が資格の `code` と一致しない場合はエラー
  - `domain` が分野 ID または分野コードで `exam.domains` に見つからない場合はエラー。見つかった場合は `domain` を分野 ID に正規化する（`examIds` を持つ教材を除く）
  - `stageId` がロードマップに存在し、そのステージの `domainIds` に分野が含まれること
- `scopeCatalog(catalog, examId)` は `exam` と、その資格の教材だけを抽出する。構成図問題は `domain` の分野コードを分野 ID に変換する。
- 読み込み時にエラーが 1 件でもあれば `createContentLoader` が例外を投げる。成功したカタログは Promise をキャッシュし、失敗時はキャッシュを破棄する。

## 10. バージョン管理・改訂/廃止時の履歴保全（Scenario G）

### 10.1 端末内の教材バージョン台帳（`contentVersions`）

学習開始時に `loadContentForLearning(context)` が `scopeCatalog` の全教材を対象に `syncContentVersions(context, fullCatalog)` を実行する。`contentVersions` の行は `id = recordKey(examId, kind, contentId)`、`kind`、`contentId`、`version`、`reviewStatus` を持つ。

`syncContentVersions` の差分判定:

1. 同梱カタログにあり、端末に記録がない → `added`（追加）。
2. 既存があり `entry.version >= previous.version` かつバージョンか状態が異なる → 更新（`archived` へ変わった場合のみ `retired`、それ以外は `updated`）。ID は既存のものを維持する。
3. 既存があり `entry.version < previous.version` → 何もしない（ダウングレードしない）。
4. 端末にあり、同梱カタログに存在しない → 既に `archived` なら何もしない。そうでなければ `reviewStatus: 'archived'` に更新し `retired`。
5. 状態・バージョンとも同じ → 何もしない。

関数は `{ added, updated, retired }` の件数を返す。同じカタログを再同期すると `{ added: 0, updated: 0, retired: 0 }` になる。

### 10.2 改訂・廃止時に保持されるもの

- **解答履歴** (`answerHistories`): 回答時の `AnswerSnapshot` を保存しており、`questionVersion`、問題文、選択肢、正解、選択回答、解説、タグ等を凍結保持する。教材本体が改訂・廃止されても過去の履歴は変わらない。
- **模試結果** (`mockExamResults`): 各 item に `answer: AnswerSnapshot` を保持し、出題時の問題内容と採点結果をそのまま残す。`mockExamSessions` は `items[].question` に問題全体を埋め込む。
- **ノート・ブックマーク**: `notes` / `bookmarks` は `questionId` で保持し、教材が改訂・廃止されても行を削除しない（画面は現行教材と突き合わせて表示する）。
- **進捗・復習予定**: `questionProgress` / `reviewSchedules` の行は削除しない。ただし `getContentProgress` は「現行カタログで `verified`、かつ `contentVersions` の状態が `verified` でバージョン一致（または記録なし）」の教材だけを進捗・復習キューに含める。廃止・改訂中の問題は復習キューに出ない。改訂後の新バージョンは進行中データがあっても新しい問題として扱われる。
- **XP・バッジ・日別統計**: 履歴として保持する。

### 10.3 改訂・廃止後の操作制限

- `assertActiveMaterial(db, examId, kind, material)` は、対象教材が `verified` で `examId` が一致すること、および `contentVersions` に記録がある場合に `reviewStatus === 'verified'` かつ `version === material.version` であることを検査する。
- これに違反する新規回答 (`finalizeAnswer`) や単語カード評価 (`rateFlashcard`) は `'Content was updated. Open the current version to continue'` 等のエラーになる。
- 模試開始 (`startMockExam`) は出題する全問題について同じ検査を行う。進行中の模試セッションに教材改訂が起きても、セッションは出題時の問題スナップショットを保持するため提出・結果保存は可能。`persistSubmission` は `contentVersions` が未記録または `verified` の場合のみ、その回答で復習予定を更新する。
- 通常画面・通常演習・模試・復習・統計・デモは `verified` のみを使う。`reviewed` 等は「技術監修前プレビュー」として別読み込みし、記録を保存しない（`PreviewNotice` 表示）。`needs_revision` / `archived` はプレビュー対象からも除外する。

### 10.4 運用上の改訂・廃止手順（要約）

1. 誤り・公式改訂を発見したら `verified` を直接編集せず、`reviewStatus: 'needs_revision'` に戻す。必要に応じて `version` を上げる。
2. 修正版を `draft` で用意し、`CONTENT_REVIEW.md` の一次レビュー・独立技術監修を経て `verified` に戻す。
3. 廃止・置換する場合は `reviewStatus: 'archived'` にするか、同梱カタログから外す（次回同期で `archived` になる）。
4. `pnpm content:validate` を通し、`tests/unit/database.test.ts` 等で履歴保持・改訂後の取得対象を確認する。

## 11. 自動検証ルール

### 11.1 実行時・カタログ検証（`services/content/catalog.ts`）

- Zod スキーマ検証（全種別）
- 同一種別内 ID の一意性
- 資格ディレクトリと `examId` / `examIds` の一致
- 資格コード重複、存在しない資格 ID 参照
- `question.exam` の一致、`domain` の存在、`stageId` と分野の整合
- いずれかを満たさない場合は `severity: 'error'` として読み込み失敗

### 11.2 検証スクリプト（`scripts/validate-content.ts`）

`pnpm content:validate` は `content` ディレクトリを再帰的に読み込み、`identifyContentFile` が対象とする JSON を解析し、次を検査する。

- ファイル読み込み・JSON パースエラー（error）
- 上記カタログ検証（error）
- 必須資格 `clf-c02` / `saa-c03` の設定ファイル有無（error）
- **解説の選択肢記号参照**（error）: `inspectExplanationReferences` が次を検査する。
  - `question.explanation`
  - `question.optionExplanations` の各値
  - `lesson.checkQuestions[].explanation`
  - 「正解はA」「選択肢Bです」「AとB」等の記号参照を検出する（`hasOptionLetterReference`）。「アカウント A」「AZ A」「M&A」「VPC A」等の正当な表記は許可する。
- **カバレッジ・重複・配分**（`inspectCoverage`）:
  - `archived` を除く問題文（`scenario + question`）を NFKC 正規化・小文字化・記号除去し、完全一致重複は error
  - 3 文字グラムの Jaccard 類似度と文字数比を使い、類似度 0.72 以上かつサイズ比 0.72 以上は warning（`Similar question ...`）
  - 資格ごとの `verified` 問題数が `exam.questionCount` 未満なら warning
  - `verified` 問題数が 10 以上の場合、分野配分を `allocateByRemainder` で比例配分した目標と比較し、0 問または乖離 10% 超は warning
  - 難易度（4 種）が 0 問、または 1 難易度が 70% 超は warning
  - 出題形式（単一/複数）が 1 種だけなら warning
- 終了コード: error が 1 件以上なら 1、それ以外は 0。warning だけでは失敗しない。
- コンソールには `severity: file: message` の形式で出力する。

### 11.3 レポート（`scripts/report-content.ts`）

`pnpm report:content` は検証で error が 0 の場合だけ Markdown のカバレッジ表を標準出力する。資格ごとに教材種別の「作成済み / 検証済み / 未検証 / 下書き / 一次レビュー済み / 修正待ち / アーカイブ」の件数、分野別問題数（公式配分併記）、難易度別・単一選択/複数選択別の件数を出力する。
