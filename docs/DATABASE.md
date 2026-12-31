# DATABASE.md — IndexedDB（Dexie）設計と保存領域

最終更新: 2026-12-29 / 状態: 実装確認版（`src/repositories/database.ts`、`src/schemas/database.ts`、`src/services/backup.ts` 等の確認に基づく）

本書はブラウザ内に保存する学習データの構造、17 テーブル、インデックス、トランザクション境界、マイグレーション方針、`localStorage` の補助保存を記述する。教材スキーマは `CONTENT_SCHEMA.md`、バックアップ手順は `BACKUP.md`、デモ分離は `DEMO_MODE.md` を参照する。

## 1. 基本方針

- 学習データは **IndexedDB** に保存し、Dexie.js で操作する。
- 物理 DB は 2 つに分離する。
  - 通常利用: `CloudDrillDB`（`new CloudDrillDatabase('personal')`）
  - デモ: `CloudDrillDemoDB`（`new CloudDrillDatabase('demo')`）
- どちらの DB も同じ `stores` 定義を持ち、`DB_VERSION = 1` の `.version(1).stores(stores)` で開く。
- テーブル数は **17**。`tableNames` は `stores` のキー順で、`scopedTables` は `userSettings` を除く 16 テーブル（資格単位スコープ対象）。
- 行は `rowSchemas`（Zod 4）で検証する。書き込み時は各リポジトリが `.parse()` してから `put`/`add` し、バックアップ読み込み時は `backupSchema` が全テーブルを一括検証する。
- 複合主キーの代わりに、文字列の主キー `id` を `recordKey(...parts)`（`JSON.stringify(parts)`）で生成する。一意制約は Dexie の複合ユニークインデックス（`&[examId+...]`）と、スキーマ/バックアップの論理キー検査で守る。

## 2. DB 名と取得

`src/repositories/database.ts`:

```ts
export class CloudDrillDatabase<M extends LearningMode> extends Dexie {
  readonly mode: M;
  constructor(mode: M) {
    super(mode === 'demo' ? 'CloudDrillDemoDB' : 'CloudDrillDB');
    this.mode = mode;
    this.version(DB_VERSION).stores(stores);
  }
  rows<K extends TableName>(table: K) {
    return this.table<DatabaseRows[K], string>(table);
  }
}

export const personalDb = new CloudDrillDatabase('personal');
export const demoDb = new CloudDrillDatabase('demo');
```

- `databaseFor(context)` は `context.mode === 'demo' ? demoDb : personalDb` を返す。
- アプリの通常操作は直接 `personalDb`/`demoDb` を呼ばず、`LearningContext` を渡すリポジトリ関数を使う。

## 3. 17 テーブル一覧

Dexie のインデックス文字列は `src/repositories/database.ts` の `stores` と一致する。`&` はユニークインデックス、`[a+b]` は複合インデックス。

| # | テーブル | Dexie インデックス | 主な内容 |
| ---: | --- | --- | --- |
| 1 | `userSettings` | `id` | アプリ全体の設定 1 行。`id: 'settings'`、`theme`、`reduceMotion`、`activeExamId`、`timeZone`、`dailyReviewLimit`、`updatedAt` |
| 2 | `examProfiles` | `id, &examId` | 資格プロフィール。`id = examId`、`startedAt`、`updatedAt`、`completedStageIds`、`completedLessonIds` |
| 3 | `learningGoals` | `id, examId` | 学習目標。`id = examId`、`examDate`（nullable）、`weekdayMinutes`、`weekendMinutes`、`studyDays`、`updatedAt` |
| 4 | `studySessions` | `id, examId, [examId+startedAt]` | 学習セッション。`kind`（`diagnosis` / `practice` / `review` / `mock` / `flashcard` / `lesson`）、`startedAt`、`endedAt`、`durationMs`、`questionIds` |
| 5 | `answerHistories` | `id, examId, sessionId, [examId+questionId], [examId+answeredAt]` | 1 回の回答履歴。`sessionId`、`questionId`、`answeredAt`、`dateKey`、`durationMs`、`snapshot`（`AnswerSnapshot`） |
| 6 | `questionProgress` | `id, examId, &[examId+questionId]` | 問題ごとの集計。`attempts`、`correctCount`、`firstCorrect`、`lastCorrect`、`lastAnsweredAt`、`lastIncorrectAt`、`correctStreak`、`mastered` |
| 7 | `reviewSchedules` | `id, examId, &[examId+questionId], [examId+dueAt]` | 問題の間隔反復予定。`dueAt`、`intervalDays`、`goodStreak`、`againCount`、`lastReviewDate`、`lastReviewedAt`、`lastIncorrectAt` |
| 8 | `bookmarks` | `id, examId, &[examId+questionId]` | 問題のブックマーク。`createdAt`、任意の `note` |
| 9 | `notes` | `id, examId, [examId+questionId]` | 問題に紐づく学習メモ。`body`、`createdAt`、`updatedAt` |
| 10 | `flashcardProgress` | `id, examId, &[examId+cardId], [examId+dueAt]` | 単語カードの SRS 状態。`cardId`、間隔反復フィールド、`ratings: { id, rating, ratedAt }[]`（1 件以上・評価イベント ID 一意） |
| 11 | `mockExamSessions` | `id, examId, [examId+startedAt]` | 模試セッション。`kind`（`official` / `domain` / `weak`）、`startedAt`、`endsAt`、`lastObservedAt`、`submittedAt`、`shortened`、`items`、`answers`、`flaggedIds`、`studyEvents` |
| 12 | `mockExamResults` | `id, examId, [examId+submittedAt]` | 提出済み模試結果。`startedAt`、`submittedAt`、`durationMs`、`shortened`、`timedOut`、`items`（メモ用の `scored` と `answer` スナップショット）、`summary` |
| 13 | `dailyStats` | `id, examId, &[examId+dateKey]` | 日別集計。`dateKey`、`durationMs`、`answeredCount`、`correctCount`、`reviewCount`、`flashcardCount`、`lessonCount`、`mockCount` |
| 14 | `achievements` | `id, examId, &[examId+badgeId]` | 獲得バッジ。`badgeId`、`earnedAt` |
| 15 | `xpTransactions` | `id, examId, [examId+subjectId], [examId+dateKey]` | XP 台帳。`kind`、`amount`、`eventId`、`subjectId`、`at`、`dateKey` |
| 16 | `learningPlans` | `id, examId` | 保存用の学習計画スキーマ。`generatedAt`、`gapMinutes`、`days[]`（`dateKey`、`capacityMinutes`、`plannedMinutes`、`reviewIds`、`practice`、`lessonIds`、`mockIds`） |
| 17 | `contentVersions` | `id, examId, &[examId+kind+contentId]` | 同梱教材のバージョン台帳。`kind`（`questions` / `flashcards` / `services` / `comparisons` / `architectures` / `lessons`）、`contentId`、`version`、`reviewStatus` |

補足:

- `userSettings.dailyReviewLimit` は正の整数。デモの初期値は 30。設定画面に編集 UI はなく、復習一覧は `settings.dailyReviewLimit ?? 30` を使う。
- `learningGoals.weekdayMinutes` / `weekendMinutes` は 0〜1440。`studyDays` は 0（日）〜6（土）の一意な配列。
- `learningPlans` はスキーマ・テーブル・バックアップ対象として定義済みだが、現在の学習計画画面は `learningGoals` と `clouddrill:plan-target:*` を保存し、計画結果は画面内で生成して表示する（`learningPlans` 行は書き込んでいない）。
- `contentVersions.reviewStatus` は教材状態をそのまま持つ。端末に同梱されなくなった教材は次回同期時に `archived` へ更新される。

## 4. 主キーと一意制約

`recordKey(...parts)` の代表例:

- 問題進捗・復習予定・ブックマーク: `recordKey(examId, questionId)`（ノートは `recordKey(examId, 'note', questionId)`、デモノートは `recordKey(examId, 'demo-note', questionId)`）
- 日別統計: `recordKey(examId, dateKey)`
- 回答履歴: `recordKey(examId, 'answer', eventId)`。模試提出時は `recordKey(examId, 'mock', resultId, questionId)`
- 学習セッション: `recordKey(examId, 'study', sessionId)`。模試の学習時間は `recordKey('mock', resultId)`
- 単語カード進捗: `recordKey(examId, cardId)`
- バッジ: `recordKey(examId, badgeId)`
- XP: `JSON.stringify([examId, eventKind, eventId])`（`awardXp` 内）
- 教材バージョン: `recordKey(examId, kind, contentId)`

`backupSchema` の `superRefine` は、DB エンジンのユニークインデックスに加えて次の論理制約を検証する。

- `questionProgress` / `reviewSchedules` / `bookmarks` の `[examId, questionId]` 一意
- `flashcardProgress` の `[examId, cardId]` 一意
- `dailyStats` の `[examId, dateKey]` 一意
- `achievements` の `[examId, badgeId]` 一意
- `contentVersions` の `[examId, kind, contentId]` 一意
- `xpTransactions` の `[examId, kind（first-correct は correct に正規化）, eventId]` 一意
- 一回限りの報酬（`first-correct` / `mission` / `stage` / `mock`）は `[examId, kind, subjectId]` で一意
- 未提出の模試セッション（`submittedAt === null`）は資格をまたいで最大 1 件
- 提出済み模試セッションと結果の整合（ID、examId、kind、時刻、shortened、timedOut、出題数、各 item の scored / questionId / questionVersion / optionOrder / 選択肢集合）
- 模試セッション内の制約: 問題の `examId` 一致、`reviewStatus === 'verified'`、`official` 以外は全問 `scored`、`optionOrder` が選択肢 ID の完全一致、回答数が `requiredAnswers` 以下、`flaggedIds` が実在問題 ID、`studyEvents` が期間内、開始 < 終了、未提出なら結果なし・提出済みなら結果必須 など
- 模試結果の制約: 分野別集計と item スナップショットの一致、`durationMs = submittedAt - startedAt`、問題 ID 一意、`summary.unscored` と提出数 - 採点数、等

## 5. トランザクション境界

書き込みおよび複数テーブルにまたがる操作は `learningTransaction(context, mode, tables, run)` を通す。画面の読み取りも基本的に `learningTransaction(context, 'r', ...)` を使う（例外として、資格一覧画面の件数表示は読み取り専用で `personalDb` / `demoDb` を直接参照する）。

```text
assertCurrentContext(context)
  ↓
databaseFor(context).transaction(mode, tables, async () => {
  assertCurrentContext(context)
  transaction = Dexie.currentTransaction
  run(db)
  assertCurrentContext(context)
})
  ↓
assertCurrentContext(context)
```

- コンテキスト変更の購読で、処理中のトランザクションがアクティブなら `transaction.abort()` する。
- エラー時も `assertCurrentContext` を通すため、コンテキスト切替による中断は `StaleLearningContextError` になる。
- 主なトランザクション単位は次のとおり。

| 処理 | 関数 | モード | 対象テーブル |
| --- | --- | --- | --- |
| 回答確定 | `finalizeAnswer` | `rw` | `answerHistories`、`questionProgress`、`reviewSchedules`、`dailyStats`、`xpTransactions`、`contentVersions`、`achievements` |
| 単語カード評価 | `rateFlashcard` | `rw` | `flashcardProgress`、`contentVersions`、`dailyStats`、`xpTransactions`、`achievements` |
| 学習セッション完了 | `completeStudySession` | `rw` | `studySessions`、`dailyStats`、`xpTransactions`、`achievements` |
| レッスン読了・ステージ・ミッション | `completeMilestone` | `rw` | `examProfiles`、`dailyStats`、`xpTransactions`、`achievements` |
| 模試開始 | `startMockExam` | `rw` | `mockExamSessions`、`contentVersions` |
| 模試破棄 | `discardMockExam` | `rw` | `mockExamSessions` |
| 模試更新・自動提出・手動提出 | `updateMockExam` / `submitMockExam` | `rw` | `mockExamSessions`、`mockExamResults`、`studySessions`、`achievements`、`answerHistories`、`questionProgress`、`reviewSchedules`、`dailyStats`、`xpTransactions`、`contentVersions` |
| 教材バージョン同期 | `syncContentVersions` | `rw` | `contentVersions` |
| 教材進捗・復習キュー取得 | `getContentProgress` | `r` | `contentVersions`、`questionProgress`、`reviewSchedules`、`flashcardProgress`、`userSettings`、`dailyStats` |
| ブックマーク・メモ保存 | `setBookmark` / `saveNote` | `rw` | `bookmarks` / `notes` |
| 学習目標・設定保存 | 画面から直接 `learningTransaction` | `rw` | `learningGoals` |
| JSON バックアップ書き出し | `exportBackup` | `r` | 全 17 テーブル |
| JSON バックアップ復元 | `importBackup` → `replaceTables` | `rw` | 全 17 テーブル |
| 履歴 CSV | `exportHistoryCsv` | `r` | `answerHistories` |
| 学習データ初期化 | `resetLearningData` | `rw` | 全 17 テーブル（`all`）または `userSettings` 以外の 16 テーブル（`qualification`） |
| デモ初期化・再生成 | `seedDemo` | `rw` | 全 17 テーブル |

冪等性・再送への配慮:

- `finalizeAnswer` は同じ `eventId` の既存 `answerHistories` を返す。既存が別問題・別セッションならエラーにする。
- `rateFlashcard` は同じ `eventId` の評価が既にあれば既存行を返す。
- `addXp` は `awardXp` の判定（イベント ID 重複、同一問題の 30 分クールダウン、1 日 3 回までの正解 XP、模試/ステージ/ミッションの一回限り）に従い、重複付与しない。
- `updateMockExam` は既に結果がある場合は再提出せず既存結果を返す。期限切れ時は自動で提出を確定する。
- `completeStudySession` は既に `endedAt` があるセッションを再完了しない。

## 6. マイグレーション方針

- 現在は `DB_VERSION = 1` のみで、Dexie の `upgrade` コールバックは未定義である。
- スキーマを変更する場合は次を同時に行う。
  1. `src/repositories/database.ts` の `stores` と Dexie のバージョン定義を更新し、必要に応じて `.version(n).upgrade(tx => ...)` を追加する。
  2. `src/schemas/database.ts` の `DB_VERSION`、`rowSchemas`、`backupSchema`（`dbVersion` リテラルを含む）を更新する。
  3. 変更前の行を読み込む移行コードまたは安全な初期化手順を用意し、`docs/DECISIONS.md` に記録する。
- 現行のバックアップ形式は `format: 'clouddrill-backup'`、`backupVersion: 1`、`dbVersion: 1` を厳格に要求する。`dbVersion` が異なるバックアップは `importBackup` / 画面の `backupSchema.safeParse` で拒否される。
- DB を開けない・容量不足・プライベートウィンドウ等の保存エラーは各画面で捕捉し、利用者にエラー表示とバックアップ案内を出す。データを部分的に壊さないよう、複数テーブルにまたがる変更は 1 トランザクションで行う。

## 7. `localStorage` の補助保存

学習データ本体は IndexedDB にあるが、設定・セッション途中状態・補助メタ情報は `localStorage` に保存する。通常モードの JSON バックアップは、下記のうちセッション途中状態（`clouddrill:session:*`）と現在モード（`clouddrill:mode`）を除く補助状態を `auxiliary` として含む。データ管理画面の初期化処理は下記の接頭辞をまとめて削除する。

| キー / 接頭辞 | 保存内容 | 定義箇所 |
| --- | --- | --- |
| `clouddrill:preferences:<mode>` | モード別の設定: `theme`、`certification`、`reduceMotion`、`fontScale`、`gamification`、`onboarded`、`profile`（`mode` は付与） | `src/app/preferences.ts`、`src/services/auxiliary.ts` |
| `clouddrill:preferences` | 個人モードの設定の後方互換ミラー（旧クライアント互換） | `src/app/preferences.ts`、`public/theme-init.js` |
| `clouddrill:mode` | 現在のモード（`personal` / `demo`） | `src/services/auxiliary.ts` |
| `clouddrill:session:<mode>:<kind>:<examId>` | 演習途中セッション（`PracticeSession`）。`kind` は `practice`、模試プレビューは `mock-preview` | `src/app/learning.ts`、`src/features/quiz/practice.ts`、`src/features/mock-exam/store.ts` |
| `clouddrill:favorites:flashcards:<mode>:<examId>` | 単語カードのお気に入り ID 配列 | `src/features/flashcards/page.tsx`、`src/features/review/extras.ts` |
| `clouddrill:note-meta:<mode>:<examId>` | 学習ノートの付加情報（タイトル、タグ、お気に入り、関連サービス ID） | `src/features/notes/note-meta.ts` |
| `clouddrill:bookmarks:services:<mode>:<examId>` | サービス図鑑のブックマーク ID 配列 | `src/features/review/extras.ts` |
| `clouddrill:plan-target:<mode>:<examId>` | 学習計画の目標正答率（`targetAccuracy`） | `src/features/statistics/plan-page.tsx` |

- モード分離: IndexedDB は `CloudDrillDB` / `CloudDrillDemoDB` で物理分離する。`localStorage` の補助状態は `clouddrill:preferences:<mode>` と `clouddrill:*:<mode>:*` でモード別に分離し、`clouddrill:preferences` は個人モード設定の後方互換ミラーに過ぎない。デモ中は DB とモード付き補助キー以外の通常データを読み書きしない。デモ初期化は `clearModeAuxiliary('demo')` でデモ側キーだけを削除する。
- 初期化の範囲:
  - 「この資格のデータを初期化」は、対象資格の `examId` を持つ 16 テーブルの行を削除し、`localStorage` の対象資格向けキー（`session` / `favorites` / `note-meta` / `bookmarks:services` / `plan-target`）を削除する。`userSettings` と他資格のデータは残る。
  - 「すべての学習データを初期化」は 17 テーブルを `clear()` し、上記 5 接頭辞の `localStorage` キーを削除し、`resetPreferences()` で表示・学習設定を既定値へ戻して `/welcome` に遷移する。
- `public/theme-init.js`（`index.html` から同期読み込み、CSP `script-src 'self'` に適合）は初回描画前に現在モードの `clouddrill:preferences:<mode>`（なければ後方互換ミラー）を読み、`theme` と `reduceMotion` だけを `<html>` に反映する。
