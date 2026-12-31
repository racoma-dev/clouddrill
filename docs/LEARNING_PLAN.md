# LEARNING_PLAN.md — 学習計画生成と学習時間計測

最終更新: 2026-12-29 / 状態: 実装確認版（`src/domain/learning-plan.ts`、`src/domain/scheduling.ts`、`src/features/statistics/plan-page.tsx`、`src/features/statistics/plan-input.ts`、`src/features/quiz/practice.ts`、`src/repositories/study.ts` の確認に基づく）

本書は学習計画の自動生成アルゴリズムと、学習時間・連続学習日数の計測ルールを記述する。データ構造は `DATABASE.md`、SRS は `SPACED_REPETITION.md` を参照する。

## 1. 学習計画の基本方針

- 学習計画は端末内で **決定論的** に計算する。乱数や外部 API を使わない。同じ入力（今日、受験予定日、確保時間、学習曜日、分野の進捗、復習予定、未読レッスン等）から常に同じ計画が得られる。
- 計画は「目安」であり、達成や合格を保証しない（画面の説明文にも明記）。
- 計画は `src/domain/learning-plan.ts` の純粋関数 `generateLearningPlan` / `recalculateLearningPlan` が生成し、画面が `buildPlanInput` で入力を組み立てる。
- 保存について: 現在の画面は条件（受験予定日、平日・休日時間、学習曜日）を `learningGoals` テーブルに保存し、目標正答率を `localStorage` の `clouddrill:plan-target:<mode>:<examId>` に保存する。計画結果そのものは画面内で生成し、`learningPlans` テーブルへの書き込みは未実施である。

## 2. 入力（`PlanInput`）

```ts
export interface PlanInput {
  today: string;                 // YYYY-MM-DD（端末タイムゾーン基準）
  examDate: string | null;       // YYYY-MM-DD または未設定
  weekdayMinutes: number;        // 平日の確保時間（分）
  weekendMinutes: number;        // 休日の確保時間（分）
  studyDays?: readonly number[]; // 0=日 .. 6=土。未指定なら全曜日
  domains: readonly { id: string; mastery: number | null; remainingQuestions: number }[];
  reviews: readonly { id: string; dueDate: string }[];
  lessons?: readonly { id: string; estimatedMinutes: number }[];
  mocks?: readonly { id: string; estimatedMinutes: number }[];
}
```

### 2.1 画面が入力を組み立てる方法（`buildPlanInput`）

- `today` は `getDateKey(Date.now(), timeZone)`（`timeZone` は `Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'`）。
- `activeIds` は現在のカタログで `verified` の問題 ID。`records.progress`（`questionProgress`）をこの ID で絞る。
- `domains`: `exam.domains` ごとに
  - `mastery`: その分野の `verified` 問題のうち回答済み（`questionProgress` がある）問題の `lastCorrect === true` の割合。未回答が 0 件の分野は `null`。
  - `remainingQuestions`: その分野の `verified` 問題のうち未回答（`questionProgress` がない）問題数。
- `reviews`: `reviewSchedules` のうち `activeIds` に含まれるものを `{ id: questionId, dueDate: getDateKey(dueAt, timeZone) }` に変換する。
- `lessons`: `verified` レッスンのうち `examProfiles.completedLessonIds` に含まれない未読レッスンの `{ id, estimatedMinutes }`。
- `mocks`: 現在の画面では渡していない（`PlanInput` と計画アルゴリズムは任意の `mocks` タスクに対応している）。
- `settings`: `examDate` / `weekdayMinutes` / `weekendMinutes` / `studyDays` / `targetAccuracy`。
  - 既定値は `examDate: null`、`weekdayMinutes: 20`、`weekendMinutes: 20`、`studyDays: [0,1,2,3,4,5,6]`、`targetAccuracy: 70`。
  - 目標正答率は `clouddrill:plan-target:...` に保存された 0〜100 の値を使う。苦手分野の表示（`mastery < targetAccuracy / 100`）に使う。

## 3. 学習計画生成アルゴリズム（`generateLearningPlan`）

### 3.1 計画期間

- `examDate` がある場合: `plannedThrough = addDateDays(examDate, -1)`（受験日前日まで）。
- `examDate` がない場合: `plannedThrough = addDateDays(today, 6)`（今日から 1 週間分）。
- 日付は `YYYY-MM-DD` のまま扱い、`addDateDays` は UTC 正午相当の `Date.parse(date + 'T00:00:00Z')` に日数を足して ISO 文字列の先頭 10 文字を返す。`weekday(date)` は `new Date(date + 'T00:00:00Z').getUTCDay()`（0=日曜、6=土曜）。タイムゾーン補正は行わない（日付キー上の暦日計算）。
- `today > plannedThrough`（受験予定日が今日以前）の場合は `days` が空配列になる。画面は「計画を作成できる学習日がありません」と表示する。

### 3.2 入力の正規化と順序

- **分野キュー**: `domains` を `(mastery ?? 0.5)` の昇順、同値なら `id` の昇順で並べる。未着手（`mastery === null`）は 0.5 として扱われ、習熟度の低い分野から優先される。
- **復習**: `reviews` を `id` で重複排除（`Map` で最後の 1 件）し、`dueDate` の昇順で並べる。
- **タスク**: `lessons` と `mocks` を `kind: 'lesson' | 'mock'` 付きで連結。順序はレッスン → 模試の入力順。
- `reviewLimit = reviews.findIndex(r => r.dueDate > plannedThrough)`、見つからなければ `reviews.length`。`dueByEnd` は計画期間内に期限が来る復習件数（インデックス）。
- **必要時間** `requiredMinutes`:
  `dueByEnd + Σ(domain.remainingQuestions * 2) + Σ(task.estimatedMinutes)`
  - 復習 1 問 = 1 分、新規演習 1 問 = 2 分として換算する固定見積もり。
  - 複数分野の `remainingQuestions` は 2 分/問で合算。

### 3.3 日次配分ループ

`date` を `today` から `plannedThrough` まで 1 日ずつ進めながら、次の順で配分する。

1. **確保時間** `minutes`:
   - `studyDays` が未指定、または `studyDays` に `weekday(date)` が含まれる場合: `max(0, floor(day === 0 || day === 6 ? weekendMinutes : weekdayMinutes))`
   - 含まれない場合: 0
   - `capacity += minutes`、`remaining = minutes`
2. **復習の配分**: `remaining > 0` かつ未配分の復習があり、`reviews[reviewIndex].dueDate <= date` の間、復習 ID をその日の `reviewIds` に追加し、`reviewIndex++`、`remaining--`（1 問 1 分）。
3. **レッスン・模試タスク**: `tasks` を先頭から走査し、`task.estimatedMinutes <= remaining` なら `remaining` から差し引き、その日の `scheduledTasks` に採用して `tasks` から削除する。長い連続タスクを 2 分の演習枠より先に確保する設計。
4. **新規演習**: `domainQueue` の順に、`questions = min(domain.remainingQuestions, floor(remaining / 2))` を割り当て、`domain.remainingQuestions -= questions`、`remaining -= questions * 2`。`questions > 0` なら `practice` に `{ domainId, questions }` を追加。分野は 1 日で複数使われ得る。
5. その日の結果を `days` に追加:
   - `dateKey`、`capacityMinutes: minutes`、`plannedMinutes: minutes - remaining`
   - `reviewIds`、`practice`、`lessonIds`（`scheduledTasks` の lesson ID）、`mockIds`（mock ID）
   - スキーマ制約 `plannedMinutes <= capacityMinutes` を満たす。

### 3.4 ギャップ警告

ループ後に残った未配分を次で計算する。

```text
gapMinutes =
  (dueByEnd - reviewIndex)                        // 期間内に終わらなかった復習
  + Σ(domain.remainingQuestions * 2)              // 残った新規演習（2分/問）
  + Σ(task.estimatedMinutes)                      // 残ったレッスン・模試
```

- `gapMinutes > 0` のとき `warning = \`予定期間内に約 ${gapMinutes} 分の学習が残ります。\``、0 以下なら `null`。
- 戻り値: `{ days, requiredMinutes, capacityMinutes, gapMinutes, warning }`。
- 画面は `gapMinutes > 0` のとき「確保時間だけでは計画が終わりません」と必要時間・確保可能時間・不足時間を表示し、確保時間を増やすか学習曜日を見直すよう案内する。

### 3.5 計算例（既存テストの入力例・期待値より）

入力: `today = 2024-12-30`、`examDate = 2025-01-02`（期間は 12/30〜1/1 の 3 日）、`weekdayMinutes = 4`、`weekendMinutes = 8`、復習 1 件が 12/30 期限、分野 `weak`（mastery 0.4、残り 4 問）と `strong`（mastery 0.9、残り 3 問）。

- 12/30（月）は 4 分。復習 1 分、残り 3 分で `weak` に 1 問（2 分）、残り 1 分は 2 分未満なので演習を追加できない。`days[0] = { reviewIds: ['review'], practice: [{ domainId: 'weak', questions: 1 }] }`。
- 期間内に終わらない分が `gapMinutes > 0` となる。
- 翌日以降の実績で再計算すると、過去日の計画は維持したまま残りの日だけ更新できる。

## 4. 遅延時の再計算（`recalculateLearningPlan`）

```ts
recalculateLearningPlan(previous, input) → { ...next, days: [...previous.days.filter(d => d.dateKey < input.today), ...next.days] }
```

- 新しい `today` と現在の入力で `generateLearningPlan(input)` を再実行する。
- `previous.days` のうち `dateKey < input.today` の過去日はそのまま残し、今日以降を新しい計画で置き換える。過去の計画を遡って書き換えない。
- 画面の「実績で再計算」ボタンは、現在の進捗・復習期限・未読レッスンでこの関数を呼び、今日以降を作り直す。フォームの条件を変更して「計画を保存して更新」を押した場合は、条件を `learningGoals` に保存したうえで `generateLearningPlan` を再実行する。

### 4.1 模試推奨日（`recommendedMockDates`）

計画画面は受験予定日から模試の目安日を別途計算する（`src/features/statistics/plan-input.ts`）。

- 受験予定日がない、または受験予定日が今日以前: `today + 6 日`（ただし受験予定日を超える場合は今日）を「1週間の学習の区切りに現在地を確認」として提示。
- 残り日数 `days <= 1`: 受験前日を「受験前日の最終確認（新しい問題は解かない）」として提示。
- それ以外: `max(1, min(days-1, floor(days/2)))`、`max(1, min(days-1, days-7))`、`max(1, min(days-1, days-1))` の重複を除いた 3 つを候補にし、`studyDays` に含まれない曜日なら次の学習日にずらす。理由は「学習の中間地点で実力を確認」「問題形式と時間配分に慣れる」「受験直前の総仕上げ」。
- 重複日は除去し、受験予定日を超えないようにする。

## 5. 学習時間の計測

### 5.1 計測モデル（`calculateStudyTime`）

```ts
calculateStudyTime(events: readonly StudyEvent[], endedAt: number, timeZone: string)
// → { durationMs: number; byDate: Record<string, number> }
```

- `INACTIVITY_MS = 60_000`（60 秒）。イベント種別は `activity` / `visible` / `hidden`。
- イベントは `at` の昇順に並べ替え、`at > endedAt` のイベントは無視する。
- `visible = true` から開始（初期状態）。1 つの `activity` は「その時刻から最大 60 秒間の可視学習」を開く。次の `activity` が `lastActivity + 60 秒` 以内なら同じ区間を延長し、超えたらその時点で区間を閉じて新しい区間を開始する。重複する 60 秒ウィンドウは二重に数えない。
- `hidden` が来たら、その時刻で現在の区間を閉じ、`visible = false`。非表示の間の `activity` は無視される。`visible` が来たら `visible = true`（区間はまだ開始しない。次の `activity` か既存区間の延長で再開）。
- `endedAt` で処理を打ち切り、開いている区間を `min(endedAt, lastActivity + 60 秒)` で閉じる。
- 区間 `[start, end)` は端末タイムゾーン `timeZone` のローカル日付ごとに分割する。日付キーは `getDateKey(cursor, timeZone)`。境界は二分探索で local day の切り替わりを求めるため、日付をまたぐ学習は `byDate` の各日に正しく分割される。
- 戻り値は `{ durationMs: ΣbyDate, byDate }`。

テスト例（`tests/unit/core.test.ts`）: `Asia/Tokyo` で日付をまたぐイベント列が `{ durationMs: 80_000, byDate: { '2024-02-28': 10_000, '2024-02-29': 70_000 } }` になること、非表示中の activity が除外されることを確認する。

### 5.2 演習セッションでのイベント収集

`src/features/quiz/practice.ts` の `PracticeSession.events` に `StudyEvent` を記録する。

- セッション作成時に `{ at: now, kind: 'activity' }` を 1 件入れる。
- 選択・回答・移動などの操作時に `activity` を追加する（`session-page.tsx` の `activity` ヘルパー）。
- `document.addEventListener('visibilitychange', ...)` で `document.hidden ? 'hidden' : 'visible'` を追加する。
- 中断（「中断」ボタン）時は `hidden` と `visible` を同じ時刻で追加して区間を閉じ、画面を離れる。
- 終了時に `finishSession` が `completeStudySession` を呼び、`calculateStudyTime(session.events, now, timeZone)` の結果を `studySessions.durationMs` と `dailyStats.durationMs` に保存する。日付をまたぐ場合は `byDate` ごとに `dailyStats` を加算する。
- 同じセッション ID の再完了は既存結果を返す（二重加算しない）。

なお、`PracticeSession.answerItem` は回答間隔を `previousAt`（前の回答時刻またはセッション開始）との差で計算し、`600_000` ミリ秒（10 分）を上限にクリップして `answerHistories.durationMs` に保存する。これは問題ごとの回答時間の記録であり、学習時間（`studySessions` / `dailyStats.durationMs`）は上記の可視・操作セッションロガーを使う。コメントにも「Study durations use the visibility-aware session logger. Answer timing remains available in history.」と明記されている。

### 5.3 模試でのイベント収集

- `startMockExam` で `studyEvents: [{ at: now, kind: 'activity' }]`。
- `updateMockExam` は回答・フラグ操作時に `activity` を追加し、`visibilitychange` で `hidden` / `visible`、問題移動時に `activity` を保存する。
- 提出時に `calculateStudyTime(session.studyEvents, submittedAt, timeZone)` で `studySessions`（`kind: 'mock'`）と `dailyStats.durationMs` を記録する。

### 5.4 タイムゾーン基準の日付キーとストリーク

- 日付キーは `getDateKey(at, timeZone)` で、タイムゾーン付き `Intl.DateTimeFormat` を使い `YYYY-MM-DD` を生成する。端末の `timeZone` は `Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'`。デモデータは `'UTC'` 固定で生成する。
- `dailyStats` は `[examId+dateKey]` で一意。回答時の `dateKey` は `getDateKey(answeredAt, timeZone)`、学習時間は区間分割後の各日付に加算される。
- `calculateStreak(dateKeys, today)`（`src/domain/scheduling.ts`）:
  - `dates = dateKeys` のうち `date <= today` の集合。
  - **現在の連続日数** `current`: 今日に学習があれば `today` から、なければ `today - 1 日` から遡り、連続して存在する日数を数える（今日がまだ未学習でも昨日までの継続を表示する）。
  - **最長連続日数** `longest`: 日付を昇順に並べ、前日 +1 日なら連続、そうでなければ 1 から数え直して最大値を取る。
  - 日付操作は `addDateDays`（UTC 正午相当で日付キーを加減算）を使う。
- 連続学習日数の対象日（「学習した日」）は、画面ごとに次の集計値のいずれかが 0 より大きい `dailyStats` の日である。
  - ダッシュボード: `durationMs` / `answeredCount` / `flashcardCount` / `lessonCount`
  - 復習画面・バッジ計算: `durationMs` / `answeredCount` / `reviewCount` / `flashcardCount` / `lessonCount` / `mockCount`
  - 統計画面: `durationMs` / `answeredCount` / `reviewCount` / `flashcardCount` / `lessonCount` / `mockCount`
- 学習時間・連続日の集計は、回答時刻や端末の時計が変わった場合でも保存済みの `dateKey` と `dailyStats` を基準に計算する。時計の巻き戻しは模試タイマー（`SCORING.md`）で別途 `lastObservedAt` により保護される。

## 6. 計画・計測の制約と注意

- 必要時間の見積もり（復習 1 分、演習 2 分、レッスンは `estimatedMinutes`）は固定の目安であり、実際の所要時間を保証しない。
- 学習時間は「画面が表示されていて操作がある間だけ最大 60 秒単位」で、放置時間・非表示タブ・スリープ中の時間は含まれない。ただしブラウザが閉じられた場合、`visibilitychange` が発火せず最後の activity から最大 60 秒が学習時間として残り得る。
- 計画画面の「目標回答数」等の設定はオンボーディングの `profile.dailyQuestions` と `learningGoals` に保存され、ダッシュボードの目標問題数に使われる。学習計画の配分は分野の未回答数・確保時間・復習期限・未読レッスンから計算される。
