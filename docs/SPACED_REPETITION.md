# SPACED_REPETITION.md — 間隔反復学習（SRS）

最終更新: 2026-12-29 / 状態: 実装確認版（`src/domain/repetition.ts`、`src/repositories/learning.ts`、`src/features/review/logic.ts`、`src/features/review/review-page.tsx`、`src/features/flashcards/page.tsx` の確認に基づく）

本書は CloudDrill 独自の間隔反復学習のアルゴリズム、評価、1 日あたりの上限、優先度キュー、説明可能性と限界を示す。学習時間の計測は `LEARNING_PLAN.md`、データ構造は `DATABASE.md` を参照する。

## 1. 基本方針

- 間隔反復は **CloudDrill 独自の簡易ルール**である。記憶の定着率や忘却曲線を科学的に予測・保証するものではないとヘルプ画面で明記している。
- 対象は原則として `verified` の問題・単語カードのみ。通常の演習・模試・復習・統計と同じく、教材バージョンが現行で `verified` のものに限定される。
- 評価は 4 段階。固定の倍率で次回間隔を計算し、上限は 180 日、下限は 0 日（10 分後）。
- 復習予定は `reviewSchedules`（問題）と `flashcardProgress`（単語カード）に保存し、共通の `RepetitionState` を持つ。

## 2. 4 段階評価とデータモデル

### 2.1 評価

`ratings = ['again', 'hard', 'good', 'easy']`（`src/domain/repetition.ts`）。

画面の自己評価ラベル（`SELF_RATINGS` / `FLASHCARD_RATINGS`）:

| UI 値 | ラベル（演習） | 単語カードのラベル | `rating` |
| ---: | --- | --- | --- |
| 1 | もう一度 | まだ覚えていない（もう一度） | `again` |
| 2 | 難しい | 難しい（迷った） | `hard` |
| 3 | できた | 理解できた（説明できる） | `good` |
| 4 | 簡単 | 覚えた（即答できる） | `easy` |

### 2.2 `RepetitionState`

| フィールド | 型 | 内容 |
| --- | --- | --- |
| `dueAt` | `timestamp`（数値） | 次回期限（ミリ秒） |
| `intervalDays` | 整数 `0..180` | 次回間隔（日）。0 は 10 分後（再試行） |
| `goodStreak` | 0 以上の整数 | `good` の連続回数 |
| `againCount` | 整数 `0..2` | 同日に `again` で 10 分後を返した回数 |
| `lastReviewDate` | `dateKey` | 最終評価日（タイムゾーン基準）。`againCount` のリセット判定に使う |
| `lastReviewedAt` | `timestamp` | 最終評価時刻 |

- 問題の `reviewSchedules`: 上記 + `questionId` + `lastIncorrectAt`（問題の最終誤答時刻。未誤答は `null`）。
- 単語カードの `flashcardProgress`: 上記 + `cardId` + `ratings: { id, rating, ratedAt }[]`（1 件以上、評価イベント ID 一意）。
- スキーマ検証: `intervalDays <= 180`、`againCount <= 2`、`lastReviewedAt` は非負整数など（`src/schemas/database.ts`）。

## 3. スケジュール計算（`scheduleReview`）

```ts
scheduleReview(previous, rating, now, timeZone) → RepetitionState
```

### 3.1 入力から求める値

- `lastReviewDate = getDateKey(now, timeZone)`。`getDateKey` は `Intl.DateTimeFormat('en-CA', { timeZone, calendar: 'iso8601', numberingSystem: 'latn', ... })` で `YYYY-MM-DD` を返す。
- `previous` が同じ `lastReviewDate` の評価なら `againCount` を引き継ぎ、日付が変わっていれば 0 にリセットする。
- `interval = previous?.intervalDays ?? 0`
- 期限前評価の判定: `previous` が既にあり `now < previous.dueAt` の場合、`elapsed = now - previous.lastReviewedAt`、`previousIntervalMs = Math.max(600_000, previous.intervalDays * DAY_MS)`、`progress = elapsed / previousIntervalMs` を求める。`rating !== 'again'` かつ `progress < 0.8`（`EARLY_REVIEW_PROGRESS_THRESHOLD`）なら `earlyHold = true` とし、`intervalDays` を前回値のまま据え置く。
- `goodStreak = rating === 'good' ? (earlyHold ? previous?.goodStreak ?? 0 : (previous?.goodStreak ?? 0) + 1) : 0`（`again` / `hard` / `easy` では 0 にリセット。期限前の据え置き中は `good` の連続数を増やさない）

### 3.2 次回間隔の式（固定倍率）

`nextDays` は評価ごとに次の式で求める（ `interval` は前回の `intervalDays`）。ただし `earlyHold` のときは倍率を適用せず `nextDays = interval` とする。`again` は期限前でも通常どおり短縮する。

| rating | `nextDays` | 初回（`interval=0`）の結果 |
| --- | --- | --- |
| `again` | `againCount < 2 && getDateKey(now + 600_000, tz) === lastReviewDate` なら `0`、それ以外は `1` | 同日・日付をまたがないなら `0`（10 分後）、それ以外は 1 日 |
| `hard` | `Math.max(1, interval * 1.2)` | 1 日 |
| `good` | `goodStreak === 1` なら `Math.max(1, interval * 2)`、`goodStreak === 2` なら `Math.max(3, interval * 2)`、それ以外は `interval * 2` | 1 日 → 2 回目 3 日 → 3 回目 6 日（例: 1 → 3 → 6） |
| `easy` | `Math.max(3, interval * 2.5)` | 3 日 |

- `intervalDays = Math.min(180, Math.ceil(nextDays))`
- 期限前に1分おきに「できた」を8回押しても `intervalDays` は 1 日のまま増えない（180日へのインフレを防ぐ）。期限前でも経過率が 0.8 以上あれば通常の倍率を適用する。
- `dueAt = now + (intervalDays ? intervalDays * DAY_MS : 600_000)`（`DAY_MS = 86_400_000`）
- `againCount` の更新: `rating === 'again'` かつ `intervalDays === 0` のときだけ `againCount + 1`。それ以外は引き継ぎ値のまま。
- `goodStreak` は上記のとおり `rating === 'good'` のときだけ加算、それ以外は 0。
- `lastReviewedAt = now`、`lastReviewDate` は上で求めた値。

### 3.3 同日再試行の詳細

- 初回 `again`（`againCount = 0`）で `now + 10 分` が同じローカル日付なら `intervalDays = 0`、`dueAt = now + 10 分`、`againCount = 1`。
- 2 回目の `again`（同じ日、`againCount = 1`）も同条件なら `intervalDays = 0`、`dueAt = now + 10 分`、`againCount = 2`。
- 3 回目以降（同じ日、`againCount = 2`）は条件不成立で `nextDays = 1`、1 日後。
- 翌日（`lastReviewDate` が変わる）になると `againCount` は 0 に戻るため、再び同日 10 分後を最大 2 回使える。
- `now + 10 分` が翌日になる深夜付近では、条件を満たさず最初から 1 日後になる。
- 例（`tests/unit/core.test.ts` の期待値）: `good` を連続すると `1 → 3 → 6` 日、`hard` は間隔 3 日から `4` 日、`easy` は初回 3 日・間隔 170 日から 180 日に頭打ち。

### 3.4 説明文

`explainReview(state)`:

- `intervalDays` が正 → `次の復習は約 ${intervalDays} 日後です。`
- `0` → `次の復習は 10 分後です。`

単語カード評価後に画面へ表示され、復習画面では「間隔 N日」バッジを表示する。

## 4. 復習予定が更新される条件

問題（`recordAnswer` / `finalizeAnswer`）:

- `answerHistories` 追加後、`questionProgress` を更新する。
- 次のいずれかを満たすとき `reviewSchedules` を更新する。
  - `updateReview !== false` かつ（不正解、または自己評価 `rating` がある、または復習完了フラグ `reviewCompleted` が真）
- 未更新のまま正解した「初見の演習（評価なし・復習期限から来た問題ではない）」は復習予定を作らない。
- 既存予定がある場合、`scheduled.lastReviewedAt <= answeredAt` のときだけ更新する（古い回答による上書きを防ぐ）。評価が未指定なら `correct ? 'good' : 'again'` を使う。
- 問題の `lastIncorrectAt` は `questionProgress` から複製する。
- 模試提出時は、`contentVersions` に記録がある場合 `reviewStatus === 'verified'` のときだけ復習予定を更新する（`updateReview: !manifest || manifest.reviewStatus === 'verified'`）。

単語カード（`rateFlashcard`）:

- `flashcardProgress` の既存行を取得し、同じ `eventId` の評価が既にあればその行を返す（冪等）。
- `assertActiveMaterial` で教材が現行 `verified` であることを確認する。
- 既存行の `lastReviewedAt > ratedAt` なら `'Stale flashcard rating'` で拒否する。
- `scheduleReview(previous, rating, ratedAt, timeZone)` の結果で行を更新し、`ratings` に `{ id: eventId, rating, ratedAt }` を追記する。
- 日別統計に `flashcardCount: 1` だけを加算する（`reviewCount` は加算しない）。既存カード（2 回目以降の評価）のときだけ `review` XP（5 XP）を付与する。
- バッジを更新する。

## 5. 1 日 30 件上限と優先度キュー

### 5.1 `buildReviewQueue`

```ts
buildReviewQueue(entries, now, { dailyLimit = 30, reviewedToday = 0, oldestSlots = 1 } = {})
```

`entries` は `{ id, dueAt, intervalDays, lastIncorrectAt? }` を持つ（問題は `id = questionId`、単語カードも同じ構造）。

1. **残り枠**:
   `limit = Math.max(0, Math.floor((dailyLimit ?? 30) - (reviewedToday ?? 0)))`
   - `reviewedToday` は当日の `dailyStats.reviewCount`。**問題の復習完了（`reviewCompleted`）だけ**が加算される（`recordAnswer` の `reviewCount: Number(!!options.reviewCompleted)`）。単語カードの評価は `flashcardCount` に記録し、`reviewCount` には加算しないため、カードを何回評価しても問題の1日30問の復習枠は減らない。
   - `dailyLimit` の既定値は 30。復習画面では `settings.dailyReviewLimit ?? DAILY_REVIEW_LIMIT(30)` を使う。設定画面で編集可能な項目はなく、通常は 30（デモ初期値も 30）。
2. **期限到来の抽出**: `due = entries.filter(entry => entry.dueAt <= now)`。未来の期限は含めない。
3. **最古期限の予約枠**:
   - `byOldest` は `dueAt` の昇順、同値なら `id` の昇順（`a.id < b.id ? -1 : Number(a.id !== b.id)`）。
   - `oldest = due を byOldest で並べ、先頭 min(limit, max(0, oldestSlots)) 件`。`oldestSlots` の既定値は 1。
   - これらは優先度に関係なく必ず先頭に採用し、期限切れの古い学習を飢餓させない「最古期限予約枠」として働く。
4. **優先度ソート**（予約枠を除く `due`）:
   - `overdue(entry) = (now - entry.dueAt) / Math.max(600_000, entry.intervalDays * DAY_MS)`
     - 期限超過時間を「間隔（最低 10 分）」で正規化した比率。長い間隔のカードは少しの遅れでは比率が小さく、短い間隔のカードは遅れの影響が大きく出る。
   - 並び順:
     1. `overdue(b) - overdue(a)`（超過比率が大きい順）
     2. `(b.lastIncorrectAt ?? -1) - (a.lastIncorrectAt ?? -1)`（直近の誤答が新しい順。未誤答は -1）
     3. `byOldest(a, b)`（期限が古い順、ID 順）
5. **結果**: `[...oldest, ...priority.slice(0, limit - oldest.length)]`。
   - 合計は最大 `limit` 件。`limit` が 0 なら空配列。
   - 予約枠と優先枠の重複は `reserved` Set で除外する。

### 5.2 復習画面の表示（`summarizeReviewQueue` / `review-page.tsx`）

- 対象は `activeQuestionIds`（現行カタログの `verified` 問題）に含まれる `reviewSchedules` のみで、単語カードは別画面（単語カード画面）の期限表示になる。`getContentProgress` では問題と単語カードの両方を同じキューに統合できる。
- 画面の指標:
  - 復習待ち: 期限到来した件数（`due`）
  - 今日の復習枠: `min(reviewedToday, dailyLimit) / dailyLimit 問`、残り `remainingSlots = max(0, dailyLimit - reviewedToday)`
  - いま解く問題: `queue.length`（今日の枠に収まる分）
  - 持ち越し残件: `carryover = max(0, due.length - queue.length)`
  - 連続学習: `calculateStreak` の `current` / `longest`
- 「復習を始める」は `queue` の問題で演習セッションを開始し、`dueIds` に対象問題 ID を渡す。演習完了時、`dueIds` に含まれる問題の初回回答は `reviewCompleted: true` として記録され、日別統計の `reviewCount` と `review` XP の対象になる。
- 「追加で復習する」は上限を超えた `due` 全件で開始できる（持ち越しを当日に消化できる）。この場合も `dueIds` が渡るため `reviewCount` は上限を超えて増える（上限はあくまで目安）。
- 単語カードは `dueAt <= now` の枚数を表示し、独立した評価フローで同じ SRS を使う。単語カードの評価は問題の復習キュー（1日30問）の消化件数に含めない。

## 6. その他の関連仕様

- 問題の克服状態（`questionProgress.mastered`）は SRS とは別に、`lastCorrect === true` かつ（`correctStreak >= 2`、または既に克服済みで最終誤答時刻が変わっていない）で真になる。
- 復習対象は `verified` で現行バージョンの教材に限られる。`getContentProgress` は `contentVersions` と照合して対象 ID を絞る（`CONTENT_SCHEMA.md` の Scenario G 参照）。
- 教材が改訂・廃止された場合も `reviewSchedules` の行は保持されるが、現行教材でない問題はキューに出ない。再び同じ ID の教材が `verified` で戻った場合は既存予定が再利用される（ID が同一の場合）。
- 復習予定の更新は回答トランザクションの一部（`finalizeAnswer`）、カード評価は `rateFlashcard` のトランザクションで行い、途中失敗時はロールバックされる。

## 7. 説明可能性と限界

- 各評価の計算式は固定倍率（`hard` 1.2 倍、`good` 2 倍・初回補正、`easy` 2.5 倍）と固定上限（180 日）で、乱数や機械学習を使わない。同じ入力・同じ時刻・同じタイムゾーンなら同じ次回期限になる。
- 復習キューは「最古期限 1 件の予約」と「正規化超過率・最終誤答時刻・期限順」の組み合わせで、なぜその問題が選ばれたかを画面上のバッジ（期限超過日数、間隔、本日期限）と `explainReview` の文言で説明できる。
- 科学的な記憶モデル（SM-2 等）ではなく、試験学習の優先順位付けのための目安である。ヘルプ画面にもその旨と、1 日 30 問はあくまで目安で持ち越し・追加復習が可能であることを明記している。
