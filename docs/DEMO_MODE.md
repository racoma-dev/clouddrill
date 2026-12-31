# DEMO_MODE.md — ポートフォリオデモモード設計

最終更新: 2026-12-29 / 状態: 実装確認版（`src/stores/learning-context.ts`、`src/repositories/database.ts`、`src/services/demo/seed-demo.ts`、`src/app/learning.ts`、`src/components/layout/demo-mode.tsx`、`src/features/onboarding/demo-page.tsx` の確認に基づく）

本書は、実際の学習データを汚さずに CloudDrill の画面・統計・復習・実績を確認できるデモモードの分離設計、初期化処理、決定論的サンプル生成、画面表示、安全性を記述する。

## 1. 目的と設計原則

- ポートフォリオ閲覧者や初回利用者が、学習履歴を一切登録しなくても、ダッシュボード・統計・復習・模試履歴・単語カード・ノート・実績などの画面を確認できる。
- デモの成績・履歴は **架空のサンプルデータ** であり、通常モードの学習データと物理的に分離する。
- デモ中は全画面で常時バナーを表示し、サンプルであることと通常データに影響しないことを明示する。
- デモデータの生成は決定論的で、同じ日時・同じ教材カタログから同じ内容が再現できる。実在の人物情報は含まない。
- 教材は `verified` のみを使う。教材が 0 件でも学習時間・目標などのサンプルが生成できる範囲で動作し、クラッシュしない。

## 2. 物理 DB の分離

`src/repositories/database.ts`:

```ts
export class CloudDrillDatabase<M extends LearningMode> extends Dexie {
  readonly mode: M;
  constructor(mode: M) {
    super(mode === 'demo' ? 'CloudDrillDemoDB' : 'CloudDrillDB');
    this.mode = mode;
    this.version(DB_VERSION).stores(stores);
  }
}

export const personalDb = new CloudDrillDatabase('personal');
export const demoDb = new CloudDrillDatabase('demo');
```

| モード | IndexedDB 名 | 接続オブジェクト | 用途 |
| --- | --- | --- | --- |
| `personal` | `CloudDrillDB` | `personalDb` | 通常の学習データ |
| `demo` | `CloudDrillDemoDB` | `demoDb` | デモ用サンプルデータ |

- 両 DB は同じ 17 テーブル定義（`stores`、`DB_VERSION = 1`）を持つが、IndexedDB のデータベース名が異なるため、行データは物理的に混ざらない。
- `databaseFor(context)` が `context.mode` に応じて `personalDb` / `demoDb` を返す。リポジトリの操作は必ずこの関数を経由する。
- `tableNames` 17 テーブルすべてがデモ DB にも存在し、デモ初期化時は全テーブルを対象に初期化・再生成する。
- 補助的な `localStorage` はすべてキーに `<mode>` を含めて分離する。
  - `clouddrill:session:<mode>:<kind>:<examId>`
  - `clouddrill:favorites:flashcards:<mode>:<examId>`
  - `clouddrill:note-meta:<mode>:<examId>`
  - `clouddrill:bookmarks:services:<mode>:<examId>`
  - `clouddrill:plan-target:<mode>:<examId>`
  - `clouddrill:preferences:<mode>`（表示設定、オンボーディング、学習プロフィール、対象資格）
- 現在モードは `clouddrill:mode` に保存する。`clouddrill:preferences` は個人モード設定の後方互換ミラーで、実体はモード別キーにある。デモへの切り替えは `setMode` でモード別設定を読み替える。デモ用の学習データ・セッション・お気に入り・表示設定は DB 名とモード付きキーで分離される。
- デモ初期化（`initDemo(true)`）では `clearModeAuxiliary('demo')` によりデモ側の補助キーだけを一括削除する。通常モードの補助キーには触れない。

## 3. `LearningContext` と `generation` ガード

`src/types/context.ts` / `src/stores/learning-context.ts`:

```ts
export type LearningMode = 'personal' | 'demo';
export interface LearningContext<M extends LearningMode = LearningMode> {
  readonly mode: M;
  readonly examId: string;
  readonly generation: number;
}
```

- 初期値は `Object.freeze({ mode: 'personal', examId: 'clf-c02', generation: 0 })`。
- `selectExam(examId)` / `setMode(mode)` は `switchContext` を通り、`mode` と `examId` が現在と同じなら現在のオブジェクトを返す。変わった場合は `generation: current.generation + 1` の新しい凍結オブジェクトを作り、Zustand に設定する。
- これにより、モードや資格を切り替えた瞬間に世代が進み、次の 3 層で古い処理を遮断する。
  1. **`assertCurrentContext(context)`**: `generation` / `mode` / `examId` が現在と一致しなければ `StaleLearningContextError`（メッセージ: `Learning context changed while the operation was running`）を投げる。
  2. **`learningTransaction(context, ...)`**: 開始前・トランザクション内・終了後・エラー時に `assertCurrentContext` を実行する。さらに `useLearningContext.subscribe` で変更を監視し、途中でコンテキストが変わるとアクティブな Dexie トランザクションを `abort()` する。これにより、モードを切り替えた瞬間に古い DB への書き込みが完了しない。
  3. **`useLearningData`**: `key = JSON.stringify([context.generation, ...deps])` で読み込み結果を管理し、`isCurrentContext(context)` を満たさない古い Promise の結果を捨てる。
- `inCurrentContext(context, action)` は処理の前後でコンテキストを検証するラッパーで、コンテンツ読み込み（`loadContentForLearning`）などに使う。
- `LearningContext` は `Object.freeze` されたオブジェクトで、画面は `useLearningContext` から取得する。`app/learning.ts` は `usePreferences` の `certification` と `mode` を `useLearningContext` に同期する。

## 4. モード切替と初期化（`app/learning.ts`）

```ts
export async function switchMode(mode: LearningMode) {
  usePreferences.getState().setMode(mode);
  if (mode === 'demo') await initDemo(false);
}

export async function initDemo(reset: boolean) {
  const context = useLearningContext.getState().context;
  if (context.mode !== 'demo') return;
  await seedDemo(context as LearningContext<'demo'>, await loadContentCatalog(), { reset });
  if (reset) clearLocalSessions('demo');
  useDataRevision.getState().bump();
}
```

- `setMode('demo')` は Zod ではなく Zustand の同期更新で、`usePreferences.subscribe(apply)` を通じて `useLearningContext.setMode('demo')` を実行し、`generation` を進める。その直後に `initDemo(false)` が呼ばれる。
- `initDemo` は現在のコンテキストが `demo` でなければ何もしない（通常モードのデータを絶対に触らない）。
- `loadContentCatalog()` は全資格のカタログを読み込み、`seedDemo` に渡す。
- `seedDemo(..., { reset })` は、`reset === false` かつデモ DB の `userSettings` に `id: 'settings'` が既にある場合は何もせず `false` を返す（既存のデモデータを保持）。新規作成時・`reset === true` のときは全 17 テーブルを `clear()` してから再生成し、`true` を返す。
- `reset === true` のときは `clearModeAuxiliary('demo')` でデモ側の補助キー（セッション、ノート付加情報、お気に入り、ブックマーク、目標正答率、モード別表示設定）を削除する。最後に `useDataRevision.bump()` で表示中の画面を再読み込みさせる。
- デモ中に通常モードへ戻る `switchMode('personal')` は `mode` を `'personal'` にするだけで、デモ DB の内容はそのまま残る（再度デモに入ると前回の状態から続けられる。初期化したい場合は「初期化」を選ぶ）。

### 4.1 デモ初期化の安全チェック（`seedDemo`）

- 引数 `context.mode` が `'demo'` でなければ `Error('Demo initialization requires the demo learning mode')`。
- トランザクション開始後、`db.mode === 'demo'` かつ `db.name === 'CloudDrillDemoDB'` でなければ `Error('Invalid demo database')`。通常 DB が渡された場合は書き込み前に拒否する。
- `context` は `LearningContext<'demo'>` 型で、`learningTransaction` の世代ガードも有効になる。
- `generateDemoData` が空配列（対象資格の設定がない等）の場合は `false` を返し、既存データを変更しない。ただし `options.reset` で `clear()` するのは `demo.length > 0` の確認後である。

## 5. 決定論的デモデータ生成（`generateDemoData`）

`src/services/demo/seed-demo.ts` の `generateDemoData(catalog, now)` は、`demoExamIds = ['clf-c02', 'saa-c03']` の順に、対象資格の設定があるものだけデータを作る。

### 5.1 固定条件

- 端末のタイムゾーン基準（`Intl.DateTimeFormat().resolvedOptions().timeZone`、テストでは `timeZone` オプションで指定可能）。日付キー `today = getDateKey(now, timeZone)`、各日の開始・正午は `zonedDateTimeToUtc(dateKey, ...)` で求める。日本時間の 0:00〜9:00 でも今日の学習が生成される。
- 資格ごとに `seededRandom(6103 + index * 17)`（`index`: 0=CLF、1=SAA）の乱数列を 1 本作り、`nextSeed = () => Math.floor(random() * 2 ** 32)` で各シャッフル・模試に seed を渡す。
- 問題・単語カードは `catalog` から `examId` 一致かつ `reviewStatus === 'verified'` を抽出し、`id` 昇順に並べる。verified が 0 件でもエラーにせず、学習時間・目標・ノート等のサンプルだけを作る。
- 同じ `now` と同じカタログに対して、生成結果は完全に同じになる（`tests/unit/database.test.ts` に `generateDemoData(data, at)` の同値性と、リセット後のバックアップ一致を確認するテストコードがある）。

### 5.2 60 日分の学習履歴

各資格について 60 日（`day = 0..59`）を生成する。

- `dateKey = addDateDays(today, day - 59)`（`day=59` が今日）。
- `start = min(Date.parse(dateKey + 'T12:00:00Z'), now)`（未来にならないよう現在時刻でクリップ）。
- 学習日かどうか: `active = day === 59 || day % 9 !== 2`（59 日目は必ず学習、それ以外は 9 日ごとに休養日。ただし `day % 9 === 2` の日を除く）。
- 学習時間: `active` なら `6 + floor(random() * 20)` 分（6〜25 分）、休養日は 0 分。`endedAt = min(start + requestedMinutes * 60_000, now)`。
- `studyEvents`: `endedAt - start` を 50 秒ごとに刻む `{ kind: 'activity', at: start + tick * 50_000 }` の配列を作り、`calculateStudyTime(events, endedAt, timeZone).durationMs` で実際の学習時間を算出する（60 秒上限より短い間隔なので、ほぼ指定時間が計上される。最後の端数は 60 秒上限の範囲で切り上げられる）。
- 演習回答: `active && endedAt > start` の日は、横断シャッフルした問題から `3 + floor(random() * 4)` 問（3〜6 問）を選び、各問について
  - 正解確率のしきい値 `0.52 + (day / 59) * 0.26 - (domains.get(question.domain) === index + 1 ? 0.26 : 0)`（学習が進むほど正答率が上がり、特定分野は低めに調整）
  - `correct = random() < threshold`
  - 選択肢は `answerOptions(question, correct)` で、正解なら正解選択肢すべて、不正解なら誤答選択肢 1 つ + 正解の残り（`requiredAnswers - 1` 個）。
  - `answeredAt = start + floor((endedAt - start) * (offset + 1) / 8)`、`durationMs = floor((endedAt - start) / 8)`、`snapshot = createAnswerSnapshot(question, ...)`、`sessionId = recordKey('demo-practice', examId, dateKey)`。
- 学習セッション: `durationMs > 0` の日は `studySessions` を 1 件（`kind: 'practice'`、`startedAt: start`、`endedAt`、`durationMs`、回答した問題 ID 配列）作る。

### 5.3 模試

- 対象日 `[13, 32, 53]`（60 日中の 3 日）かつ verified 問題が 1 問以上ある場合、公式形式模試 `selectMockQuestions(questions, exam, { seed: nextSeed() })` を生成する。
- `startedAt = start + 3_600_000`（その日の学習セッション開始の 1 時間後）、`endsAt = startedAt + selection.durationMs`、`lastObservedAt = startedAt`、出題問題に対する回答をランダムに設定（正解確率は `0.57 + day / 160` のしきい値）。
- 提出時刻は `startedAt + min(selection.durationMs, (8 + selection.items.length) * 42_000)`。`persistSubmission` で結果・学習セッション・回答履歴・復習予定・XP 等を通常の模試提出と同じ経路で保存する。3 日 × 2 資格で最大 6 件の模試結果ができる。

### 5.4 ブックマーク・ノート・目標・単語カード

- ブックマーク: verified 問題の先頭 6 問、`createdAt = days[40 + offset].start`。
- ノート: verified 問題の先頭 4 問、`createdAt/updatedAt = days[45 + offset].start`、固定のサンプル文 4 種（「条件を一つずつ読み分ける。」等）。ID は `recordKey(examId, 'demo-note', question.id)`。
- 学習目標: `examDate = today + 28 日`、`weekdayMinutes: 20`、`weekendMinutes: 35`、`studyDays: [0,1,2,3,4,5,6]`、`updatedAt: now`。`id = examId`。
- 単語カード: verified カードの先頭 12 枚について、`days[39 + index]` の日付・時刻に `'good'` 評価で `scheduleReview(undefined, 'good', ratedAt, timeZone)` を 1 件保存し、`ratings` に `{ id: recordKey('demo-card', card.id), rating: 'good', ratedAt }` を入れる。日別統計の `flashcardCount` を 1 加算する。
- 各資格の学習後、`refreshBadges(db, examId, now, getDateKey(now, timeZone))` でバッジを付与する。
- 最後に `userSettings` に `{ id: 'settings', theme: 'system', activeExamId: context.examId, reduceMotion: false, dailyReviewLimit: 30, timeZone: 'UTC', updatedAt: now }` を 1 件追加する。既に settings がある場合は事前の未 reset 判定で `false` を返しているため重複しない。

## 6. 常時バナーと操作 UI

### 6.1 常時バナー（`DemoBanner`）

`src/components/layout/demo-mode.tsx` の `DemoBanner` は `usePreferences(s => s.mode === 'demo')` が真のとき、`Topbar` 内に常時次の帯を表示する。

- 文言: **「デモモード: 架空のサンプルデータです」**（警告トーンの背景・文字色、フラスコアイコン）。
- 操作ボタン:
  - **初期化**: `initDemo(true)` を実行し、トースト「デモデータを初期化しました」を表示。
  - **通常モードへ**: `switchMode('personal')` を実行。

`Topbar` は `DemoBanner` を `UpdateBanner` より上に配置し、モバイル・デスクトップを問わず表示する。

### 6.2 モード切替ダイアログ（`DemoModeControl`）

Topbar のフラスコアイコンボタン（デモ中は「デモ中」、通常時は「デモモード」）を押すと、`Dialog` が次を表示する。

- 通常時: タイトル「デモモードを始めますか」、説明「架空の学習データで画面を試せます。通常の学習記録とは別に保存し、混ざることはありません。」、主ボタン「デモを始める」→ `switchMode('demo')`。
- デモ中: タイトル「デモモードで表示しています」、説明「表示している成績と履歴は架空のサンプルです。通常の学習記録には触れません。」、主ボタン「通常モードに戻る」→ `switchMode('personal')`。
- 操作失敗時はトースト「操作できませんでした」を表示する。

### 6.3 デモ説明画面（`/demo`）

- 通常時は「デモを始める」、デモ中は「ダッシュボードを見る」「デモデータを初期化」「通常モードに戻る」を提供する。
- 「表示する成績と履歴は、すべてサンプルです。」「デモ用の保存領域は、通常の記録と別にあります。」「監修済みの教材がない間は、サンプルは学習時間などに限られます。」と説明する。

### 6.4 データ管理画面での扱い

`/settings/data`（`src/features/settings/data-page.tsx`）では、デモ中に次のように制限する。

- 画面上部に「デモモードで表示しています」の注意（別 DB・別キー、通常の統計・エクスポートに混ざらない、デモの JSON は `mode: 'demo'`、通常モードへのインポート拒否）。
- インポート欄は「デモモードではインポートできません」と表示し、ファイル選択・復元を無効化する。
- 資格別・全体の学習データ初期化パネルは非表示（デモでは通常データを消せない）。
- デモの初期化・通常モードへ戻るボタンは利用可能。デモの JSON エクスポートは「デモモード用のバックアップ」として書き出せるが、インポート時に拒否される。
- 保存データの内訳はデモ DB の内容を表示する（通常 DB の行は読まない）。

## 7. デモの制約と注意

- デモの画面から教材プレビュー（`draft` / `reviewed`）を使うことはできるが、教材本体は通常と同じ `loadStudyContent` を使い、デモ用の特別な教材は持たない。
- デモのサンプルは「今日」から遡る 60 日分で生成される。日付が変わっても同じデータを自動更新するわけではなく、初期化した時点の「今日」で再生成される。
- デモの `dailyStats.dateKey` と `studySessions` は端末のタイムゾーン（テストでは `timeZone` オプション）基準で作る。ダッシュボードの「今日」表示も同じ端末 `timeZone` を使うため、日本時間の 0:00〜9:00 でも今日の学習が生成される。
- デモの履歴はサンプルであり、実在の学習実績ではない。ポートフォリオ等でスクリーンショットを撮る場合も、必ずデモモードの常時バナーが表示された状態で撮る。
