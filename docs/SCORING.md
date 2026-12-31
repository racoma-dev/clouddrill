# SCORING.md — 出題・採点・模試タイマー

最終更新: 2026-12-29 / 状態: 実装確認版（`src/domain/scoring.ts`、`src/domain/random.ts`、`src/domain/question-selection.ts`、`src/domain/mock-exam.ts`、`src/features/quiz/practice.ts`、`src/repositories/mock-exams.ts` の確認に基づく）

本書は問題の並び替え、単一・複数選択の採点、回答スナップショット、模試の出題配分、制限時間の扱い、結果集計、公式換算スコアとの関係を記述する。模試の保存フローは `DATABASE.md`、間隔反復は `SPACED_REPETITION.md` を参照する。

## 1. 公式評価とアプリ独自評価の非同一性

- 公式試験は CLF-C02 / SAA-C03 とも 65 問中 50 問を採点・15 問を非採点とし、100〜1000 の換算スコアで合否を判定する（合格に必要な換算スコアは CLF-C02 が 700、SAA-C03 が 720。`scoring` 設定と `EXAM_SPECS.md` 参照）。
- CloudDrill は正答率ベースの **「CloudDrill 独自評価」**（定数 `evaluationLabel = 'CloudDrill 独自評価'`）のみを表示する。換算スコアへの変換、合否判定、合格確率・合格見込みの算出は行わない。
- `ExamConfig.scoring`（`scaledMin` / `scaledMax` / `passingScore` / `disclaimer`）は公式仕様の表示・免責のために保持する値であり、採点計算には使わない。
- 模試結果画面・一覧・履歴・ヘルプでは `ScoreDisclaimer` 等で「非公式」「独自評価であり公式の換算スコアではない」「合否を予測・保証しない」を明記する。
- 演習・診断の結果も同じ `aggregateResults` と `evaluationLabel` を使うが、公式形式の採点対象数とは無関係な参考値である。

## 2. 乱数とシャッフル

`src/domain/random.ts`:

- `seededRandom(seed)` は 32 ビット状態の疑似乱数生成器。`state = seed >>> 0` から始め、`0x6d2b79f5` 加算と `Math.imul` ベースの混合で `[0, 1)` の値を返す。
- `shuffle(values, seed)` は配列のコピーを Fisher–Yates（降順ループ `index = length - 1 .. 1`、`swap = Math.floor(next() * (index + 1))`）で並べ替える。元配列は変更しない。同じ seed と同じ入力順で常に同じ結果になる。
- `shuffleOptions(question, seed)` は `shuffle(question.options, seed)` を返す（選択肢オブジェクトの配列）。
- 出題 seed は画面から渡される。演習セッション作成時は既定で `now % 2 ** 31`、演習設定画面では `Date.now() % 2 ** 31`、模試開始時は `Date.now() % 2 ** 31` など。選択肢順も seed から決まる。

決定論は「互換検証」のためにも使われる。`tests/unit/core.test.ts` に、同じ seed で選択肢順が再現すること、ID 集合が保たれること、複数選択の順序無視の採点などを確認するテストがある。

## 3. 単一選択・複数選択の採点

`src/domain/scoring.ts` の `isExactAnswer(correct, selected)`:

```ts
return (
  correct.length > 0 &&
  selected.length === correct.length &&
  new Set(selected).size === selected.length &&
  selected.every((id) => correct.includes(id))
);
```

- 正解集合と選択集合が **完全一致（順序不同）** のときだけ正解。
- 部分点はない。複数選択で一部だけ選んでも、余分に選んでも不正解。
- 選択に重複がある場合、空選択、正解が空の場合は不正解。
- 未回答（`selectedAnswers = []`）は不正解として集計され、`unanswered` に計上される。
- 回答確定時は `selected.length === question.requiredAnswers` を要求する（`finalizeAnswer` と演習画面の `answerItem`）。`requiredAnswers` は単一選択なら 1、複数選択なら 2 以上（`CONTENT_SCHEMA.md`）。

## 4. `AnswerSnapshot`（回答時点の凍結スナップショット）

`createAnswerSnapshot(question, selected, optionOrder?)` が生成し、`answerSnapshotSchema` が検証する。

### 4.1 フィールド

| フィールド | 内容 |
| --- | --- |
| `questionId` / `questionVersion` | 問題 ID と教材バージョン |
| `domain` / `difficulty` / `type` | 分野、難易度、`single` / `multiple` |
| `requiredAnswers` | 必要選択数 |
| `question` / `scenario` | 問題文、シナリオ（nullable） |
| `options` | 出題順の選択肢 `{ id, text }[]`（`optionOrder` 順） |
| `correctAnswers` | 正解選択肢 ID 配列 |
| `selectedAnswers` | 選択した ID 配列（順序は選択順） |
| `explanation` | 解説 |
| `optionExplanations` | 選択肢 ID → 解説 |
| `relatedServices` / `tags` | 関連サービス、タグ |
| `correct` | `isExactAnswer(correctAnswers, selectedAnswers)` の結果 |

### 4.2 生成時の検査

- `optionOrder` は省略時は `question.options` の ID 順。渡す場合は選択肢集合の完全な並び替え（長さ・一意性・全 ID 存在）でなければ `Error('Invalid option order')`。
- `selected` は存在する選択肢 ID のみ、重複なし、`selected.length <= requiredAnswers` でなければ `Error('Invalid selection')`。
- `AnswerSnapshot` の Zod 検証はさらに次を確認する。
  - 選択肢 ID 一意、`optionExplanations` のキーが選択肢 ID と完全一致
  - `correctAnswers` と `selectedAnswers` が選択肢に存在
  - `requiredAnswers === correctAnswers.length`
  - 単一選択なら `requiredAnswers === 1`、複数選択なら `requiredAnswers >= 2`
  - `selectedAnswers.length <= requiredAnswers`
  - `correct === isExactAnswer(correctAnswers, selectedAnswers)`
- スナップショットは選択肢テキスト等をコピーして保存するため、後から教材 JSON が改訂されても過去の解答履歴・模試結果の表示内容は変わらない。

### 4.3 選択肢の並び

- 演習: `createSession` が `shuffle(question.options, seed + index)` で問題ごとの `optionOrder` を作る。出題順は `seed` に問題 index を足す。
- 模試: `selectMockQuestions` が各 item に `optionOrder: shuffle(question.options, Math.floor(next() * 2 ** 32)).map(({ id }) => id)` を保存する。
- 回答・結果・履歴は `optionOrder` に沿って表示する（`createAnswerSnapshot` の `options` 配列順）。選択肢記号に依存しないよう、解説文では選択肢の内容で説明する運用（`CONTENT_SCHEMA.md` の検証ルール）。

## 5. 結果集計（`aggregateResults`）

```ts
aggregateResults(
  kind: 'diagnosis' | 'practice' | 'mock',
  items: readonly { answer: Pick<AnswerSnapshot, 'correct' | 'domain' | 'selectedAnswers'>; scored?: boolean }[],
)
```

- `scored === false` の item は集計から除外する。
- 全体と分野別に `total`（採点対象数）、`correct`、`unanswered`（`selectedAnswers.length === 0`）、`accuracy`（`total ? correct / total : null`）を計算する。
- `unscored = items.length - total`（採点対象外の件数）。
- 戻り値は `{ kind, label: 'CloudDrill 独自評価', total, correct, unanswered, accuracy, unscored, domains }`。
- 分野別は、採点対象 item が存在する分野だけをキーに持つ。
- 空配列の場合、`accuracy` は `null`、`total` 0、`unscored` 0。

### 5.1 モード別の扱い

- **演習 (`practice`) / 診断 (`diagnosis`)**: 全問が採点対象。未回答は `unanswered` かつ不正解扱い。診断結果画面では、回答数（`total - unanswered`）が 12 未満または未回答がある場合に「参考値」と表示する。
- **模試 (`mock`)**: `scored` フラグ付きで集計し、`unscored` を採点対象外として表示する。

## 6. 出題選定と模試の最大剰余法配分

### 6.1 演習問題の選定（`selectPracticeQuestions`）

- 対象は `examId` が一致し `reviewStatus === 'verified'` の問題のみ。`excludedIds` を除外し、`id` 昇順に並べてから処理する。重複 ID は最初の 1 件だけ。
- モード（`questionModes`）:
  `random`、`domain`、`service`、`difficulty`、`unanswered`、`wrong`、`bookmarked`、`weak`、`due-review`、`confusable-services`、`timed`
- フィルタ条件:
  - `random` / `timed`: 全件
  - `domain`: `domainIds` に一致
  - `service` / `confusable-services`: `relatedServices` が `serviceIds` のいずれかを含む
  - `difficulty`: `difficulty` 一致
  - `unanswered`: `progress?.attempts` が未設定または 0
  - `wrong`: `progress?.lastCorrect === false`
  - `bookmarked`: `bookmarkedIds` に含まれる
  - `weak`: `weakDomains` に分野が含まれる、または `tags` が `weakTags` に含まれる
  - `due-review`: `dueQuestionIds` に含まれる。順序は `dueQuestionIds` の順を維持
- `due-review` 以外はフィルタ後の配列を `shuffle(eligible, seed)` して先頭 `limit` 件（0 未満は 0）。`due-review` は期限順の先頭 `limit` 件。
- `weakDomains` / `weakTags` は `features/review/performance.ts` の `analyzePerformance` の判定（分野・サービス・タグごとに、異なる問題数が `MINIMUM_ANSWERS_FOR_JUDGEMENT = 5` 以上、かつ最新正答率が `WEAK_ACCURACY_THRESHOLD = 0.65` 未満）に基づく。演習設定画面では問題ごとの最新結果から簡易的に判定している。

### 6.2 最大剰余法（`allocateByRemainder`）

```ts
allocateByRemainder(total, domains)
```

- `domains` は `{ id, weightPercent }[]`。`weights` は `weightPercent` の合計が 1 以上（正）であること、`total` は 0 以上の安全な整数であること。それ以外は `RangeError('Invalid allocation')`。
- 各分野の配分:
  - `numerator = total * weightPercent`
  - `base = floor(numerator / weights)`
  - `remainder = numerator % weights`
  - `index` は入力順
- `remaining = total - Σbase` を、剰余の大きい順、同率なら入力順（`index` 昇順）で 1 ずつ配る。
- 戻り値は `Map<domainId, 配分数>`。
- 合計は常に `total` になる。

例: `total = 65`、CLF の配分 24/30/34/12（合計 100）では、各分野の配分は最大剰余法により整数へ配分される（`allocateByRemainder(65, clf.domains)`）。採点対象 50 問も同様に `allocateByRemainder(50, exam.domains)` で配分する。

### 6.3 模試問題の選定（`selectMockQuestions`）

入力: `questions`、`exam`、`input = { progress?, excludedIds?, weakDomains?, weakTags?, seed, kind?, domainId? }`。

1. `kind` の既定は `'official'`。`expected = official ? exam.questionCount : 20`。
2. `verifiedPool(questions, exam.id, input.excludedIds)` で対象資格・`verified`・除外なし・ID 一意を保証し、`shuffle(pool, input.seed)` で並べる。
3. 現在の `exam.domains` に存在する分野だけを対象にし、`kind === 'domain'` の場合は `domainId` 一致に絞る。
4. 優先度付け（`priority`）:
   - `kind === 'weak'` かつ（弱点分野/タグ または `lastCorrect === false` の履歴）なら `-2`
   - `history?.attempts` があれば `+1`
   - 優先度の小さい順、同点なら `lastAnsweredAt` の昇順（古い履歴を優先）
   - この並びは `shuffle` 後の配列に対する安定ソート（JavaScript の `Array.prototype.sort` は安定）。
5. 公式形式（`official`）はまず `allocateByRemainder(expected, exam.domains)` の分野別 quota で各分野から `slice(0, quota)` を選び、不足分があれば残りのプールから `expected - selected.length` 件を補充する。全分野が quota を満たせない短縮時は、この補充で埋める。
6. 非公式形式（`domain` / `weak`）は `pool.slice(0, expected)`。
7. 出題形式の偏り補正: 選定結果が 1 問超で全問同じ `type` の場合、出題形式の異なる問題を探して 1 問差し替える。まず選定問題に含まれる分野の代替を優先し、なければ全体から探す。同分野内では `findLastIndex` で最後の 1 件を置換する。
8. 出題順 `order = shuffle(selected, input.seed ^ 0x1b873593)`。
9. 採点対象数:
   - `official`: `max(order.length ? 1 : 0, round(order.length * exam.scoredCount / exam.questionCount))`。65 問なら 50、短縮時は比例した件数（最低 1）。
   - 非公式: `order.length`（全問採点）。
10. 採点対象問題の選定: `seededRandom(input.seed ^ 0x6d2b79f5)` から得た seed で `scoringOrder = shuffle(order, ...)` を作り、`official` は `allocateByRemainder(scoredCount, exam.domains)` の分野別 quota で選んで、不足分を追加する。非公式は全問を `scored` にする。
11. 制限時間（分）:
    - `official`: `exam.durationMinutes`（CLF 90 分 / SAA 130 分）
    - 非公式: `ceil(exam.durationMinutes * expected / (exam.questionCount * 10)) * 10`
      - 例: CLF の 20 問は `ceil(90 * 20 / 650) * 10 = 30` 分、SAA の 20 問は `ceil(130 * 20 / 650) * 10 = 40` 分。
12. 戻り値: `{ kind, expected, shortened: order.length < expected, durationMs: minutes * 60_000, items: { question, scored, optionOrder }[] }`。問題の重複はない。問題が 0 件でも `shortened: true` で返る（開始 UI 側で無効化）。

実装上の対象範囲: `selectMockQuestions` は `official` / `domain` / `weak` を扱える。現在の模試一覧画面（`src/features/mock-exam/list-page.tsx`）は公式形式の開始 UI を主に提供しており、ドメイン別・弱点別ミニ模試の専用 UI は用意されていない（ドメインロジックと単体テストには存在する）。

補足: 模試は `progress` に既習歴があっても公式形式では分野配分を維持する。`weak` では弱点・誤答を優先し、既定の 20 問を上限に選ぶ。利用可能な `verified` 問題が `expected` 未満なら短縮模試（`shortened: true`）になり、時間は公式形式なら `exam.durationMinutes` のまま、非公式なら計算値を維持する。

## 7. 模試タイマー（`getMockTime` / `submitMock`）

`src/domain/mock-exam.ts` と `src/repositories/mock-exams.ts` が扱う。時刻はミリ秒の Unix タイムスタンプ。

### 7.1 残り時間と時計の巻き戻し

```ts
getMockTime(session, now)
```

- `clockRollback = now < session.lastObservedAt`
- `observedAt = Math.max(now, session.lastObservedAt)`（時計が戻っても経過時間を戻さない）
- `remainingMs = session.submittedAt === null ? Math.max(0, session.endsAt - observedAt) : 0`
- `expired = observedAt >= session.endsAt`

`lastObservedAt` は模試操作のたびに `updateMockExam` で `observedAt` に更新される。画面では `useNow` で 1 秒ごとに再描画し、`remaining = max(0, endsAt - max(now, lastObservedAt))` を表示する。

### 7.2 セッションの状態遷移

- `startMockExam(context, sessionId, selection, now)`:
  - 同じ `sessionId` が存在する場合は、同じ資格なら既存セッションを返す。別資格なら `'Mock session ID already in use'`。
  - 未提出セッション（`submittedAt === null`）が既に 1 件あれば `'An unfinished mock session already exists'`。
  - `endsAt = now + selection.durationMs`、`lastObservedAt = now`、`submittedAt = null`、`studyEvents: [{ at: now, kind: 'activity' }]`。
  - 全出題問題を `assertActiveMaterial` で確認してから保存する。
- `updateMockExam(context, { sessionId, now, timeZone, submit?, studyEvent?, answer?, flag? })`:
  - 既に結果がある場合は保存済みのセッション・結果を返す（再提出しない）。
  - 期限切れ（`clock.expired`）なら、その場で `persistSubmission` を実行して自動提出する。
  - 期限内なら `lastObservedAt` を更新し、`studyEvent` または回答/フラグ操作に伴う `'activity'` を `studyEvents` に追記する。回答は `session.answers[questionId] = optionIds`、フラグは重複を除いて追加/削除。Zod 検証して保存する。
  - `submit: true` の場合は検証後に `persistSubmission` を実行する。
- `submitMock(session, now)`:
  - 既に `submittedAt !== null` なら `null`。
  - `submittedAt = Math.min(observedAt, endsAt)`（期限内提出なら observedAt、期限切れなら endsAt）。
  - `durationMs = submittedAt - startedAt`。
  - 各 item を `createAnswerSnapshot(question, 未回答なら [], optionOrder)` でスナップショット化する。
  - `timedOut = clock.expired`（`submittedAt === endsAt` と同値になる。結果スキーマもこの整合を検証）。
  - `summary = aggregateResults('mock', items)`、`shortened` はセッションの値。
- `persistSubmission(db, session, now, timeZone)`:
  - `mockExamResults` に保存し、`mockExamSessions` の `submittedAt` と `lastObservedAt = max(lastObservedAt, now)` を更新する。
  - `studySessions` に `kind: 'mock'`、`startedAt`、`endedAt: submittedAt`、`durationMs`（`calculateStudyTime(session.studyEvents, submittedAt, timeZone)`）、出題した全問題 ID を保存する。
  - 回答が空でない item は `recordAnswer` で `answerHistories` に保存する。`answeredAt = submittedAt`、`sessionId = result.id`、`durationMs = 0`、`eventId = recordKey(examId, 'mock', result.id, questionId)`。未回答は `answerHistories` に追加しない。`contentVersions` が未記録または `verified` のときだけ復習予定を更新する。
  - 日別統計に学習時間を日付別に加算し、`mockCount: 1`、XP（`kind: 'mock'`, 100 XP、1 回限り）、バッジ更新を同じトランザクションで行う。
- `discardMockExam` は対象資格の未提出セッションだけを削除する。

### 7.3 学習イベントと学習時間

模試では `studyEvents` に `{ at, kind }` を記録する。

- 開始時に `activity`
- 回答・フラグ操作、問題移動時に `activity`
- `visibilitychange` で `hidden` / `visible`
- 提出後に `calculateStudyTime(events, submittedAt, timeZone)` で可視・操作中の時間だけを算出する（詳細は `LEARNING_PLAN.md`）。

### 7.4 プレビュー模試

`src/features/mock-exam/store.ts` の `preview-` 接頭辞のセッションは DB に入れず、`localStorage`（`clouddrill:session:<mode>:mock-preview:<examId>`）にだけ保存する。

- `buildSelection(..., preview=true)` は監修前問題を一時的に `verified` 相当として選定し、返却時に元の問題へ戻す。
- `startExam` / `updateExam` は DB トランザクションを使わず、`getMockTime` と `submitMock` だけで結果を算出する。XP・復習・統計・履歴には反映しない。
- 結果画面はプレビューである旨を `PreviewNotice` で表示する。

## 8. 採点・履歴に関わる不変条件

- 模試結果の `items` は出題順で、`questionId` が重複しない。
- `summary.total === scored items の数`、`summary.correct` / `unanswered` / `unscored` は各 item と一致する。
- 公式形式（`kind === 'official'`）は全問が `scored` でなくてもよいが、`scored` が 1 件以上必要。非公式は全 item が `scored` である必要がある（`mockExamSessions` / `mockExamResults` の Zod 検証）。
- 未提出セッションは 1 件だけ。提出済みセッションには 1 対 1 で結果が存在し、両者の ID・資格・種別・時刻・`shortened`・出題内容・回答が一致する（`backupSchema` の整合検査）。
- 同一回答イベントの再送、同一模試の二重提出は、既存レコードを返す・スキップすることで重複を防ぐ。
