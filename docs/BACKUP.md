# BACKUP.md — バックアップ・復元・CSV・初期化・ストレージ

最終更新: 2026-12-29 / 状態: 実装確認版（`src/services/backup.ts`、`src/services/auxiliary.ts`、`src/schemas/database.ts`、`src/schemas/auxiliary.ts`、`src/features/settings/data-page.tsx`、`src/repositories/database.ts` の確認に基づく）

本書は学習データの JSON バックアップ／復元、履歴 CSV 出力、ストレージ使用量の表示、初期化の範囲、データ消失の注意点を記述する。データ構造は `DATABASE.md`、デモの分離は `DEMO_MODE.md` を参照する。

## 1. 基本方針

- 学習データはこの端末・このブラウザの中だけに保存される。クラウド同期・自動バックアップは存在しない。
- 利用者が JSON バックアップを書き出し、別端末・別ブラウザへの移行や誤削除への備えに使う。
- インポートは **全テーブルの置き換え**（マージ非対応）。検証に通った場合だけ確認画面を出し、確定後に 1 トランザクションで原子的に置き換える。失敗時は既存データを変更しない。
- デモモードのバックアップは `mode: 'demo'` として書き出され、通常モードへのインポートは拒否される。デモモードへのインポートも禁止されている。
- 通常モードの JSON バックアップは IndexedDB の 17 テーブルに加え、`localStorage` の補助状態（モード別の表示設定、ノート付加情報、お気に入り、ブックマーク、学習計画の目標正答率）を含む。ただし演習・模試の途中セッションなど、引き継ぎ対象外の一時状態は含まない。

## 2. JSON バックアップ形式（`backupSchema`）

`src/schemas/database.ts` の `backupSchema` は `z.strictObject`（未知のトップレベルキーを拒否）で、次の形を要求する。

```json
{
  "format": "clouddrill-backup",
  "backupVersion": 1,
  "dbVersion": 1,
  "mode": "personal",
  "exportedAt": "2026-12-29T00:00:00.000Z",
  "tables": {
    "userSettings": [],
    "examProfiles": [],
    "learningGoals": [],
    "studySessions": [],
    "answerHistories": [],
    "questionProgress": [],
    "reviewSchedules": [],
    "bookmarks": [],
    "notes": [],
    "flashcardProgress": [],
    "mockExamSessions": [],
    "mockExamResults": [],
    "dailyStats": [],
    "achievements": [],
    "xpTransactions": [],
    "learningPlans": [],
    "contentVersions": []
  },
  "auxiliary": {
    "preferences": {
      "theme": "system",
      "certification": "CLF-C02",
      "reduceMotion": false,
      "fontScale": "normal",
      "gamification": true,
      "onboarded": false,
      "profile": { "experience": null, "purpose": null, "dailyQuestions": 10 }
    },
    "exams": {
      "clf-c02": {
        "noteMeta": {},
        "flashcardFavorites": [],
        "serviceBookmarks": [],
        "planTarget": null
      }
    }
  }
}
```

| フィールド | 制約 |
| --- | --- |
| `format` | リテラル `'clouddrill-backup'` |
| `backupVersion` | リテラル `1` |
| `dbVersion` | リテラル `DB_VERSION`（現在 `1`） |
| `mode` | `'personal'` または `'demo'` |
| `exportedAt` | ISO 8601 日時（`z.iso.datetime()`） |
| `tables` | 17 テーブルをすべて持ち、各テーブルは行スキーマの配列。主キー重複不可 |
| `auxiliary` | 任意（後方互換のため optional）。通常モードのエクスポート時のみ付与。表示設定、ノート付加情報、単語カードお気に入り、サービスブックマーク、学習計画の目標正答率を含む。`auxiliarySnapshotSchema` で検証 |

### 2.1 行とテーブル横断の検証

`tables` は `backupTables` として 17 テーブルすべてを `rowSchemas` で検証したうえで、`superRefine` で次を検証する。

- 各テーブルの主キー `id` の一意性
- `questionProgress` / `reviewSchedules` / `bookmarks` の `[examId, questionId]`、`flashcardProgress` の `[examId, cardId]`、`dailyStats` の `[examId, dateKey]`、`achievements` の `[examId, badgeId]`、`contentVersions` の `[examId, kind, contentId]` の一意性
- `xpTransactions` の論理キー `[examId, kind（first-correct は correct として扱う）, eventId]` の一意性、および一回限りの報酬（`first-correct` / `mission` / `stage` / `mock`）の `[examId, kind, subjectId]` 一意性
- 未提出の模試セッションが最大 1 件であること
- 模試セッションと結果の 1 対 1 整合（ID、資格、種別、開始・提出時刻、`shortened`、`timedOut`、出題数、各 item の `scored` / `questionId` / `questionVersion` / `optionOrder` / `selectedAnswers`）
- 回答スナップショットの整合（`AnswerSnapshot` の refine: 選択肢 ID 一意、解説キー一致、正解数と選択数、`correct` の再計算一致）
- 模試結果の集計整合（`summary` の `total` / `correct` / `unanswered` / `unscored` / `domains` が item から再計算した値と一致）

`format` / `backupVersion` / `dbVersion` が異なるファイル、壊れた JSON、必須フィールド欠落、列挙値違反、参照不整合はすべて拒否される。`auxiliary` は旧バージョンのバックアップ（フィールドなし）も受け付ける。

## 3. エクスポート（`exportBackup`）

`src/services/backup.ts`:

```ts
export function exportBackup(context: LearningContext, now = Date.now()) {
  return learningTransaction(context, 'r', tableNames, async (db) => {
    const backup: Backup = {
      format: 'clouddrill-backup',
      backupVersion: 1,
      dbVersion: DB_VERSION,
      mode: context.mode,
      exportedAt: new Date(now).toISOString(),
      tables: await readAllTables(db),
      ...(context.mode === 'personal'
        ? { auxiliary: readAuxiliarySnapshot('personal') }
        : {}),
    };
    const serialized = JSON.stringify(backupSchema.parse(backup));
    assertBackupSize(backupByteLength(serialized));
    return serialized;
  });
}
```

- `MAX_BACKUP_BYTES = 50 * 1024 * 1024`（50MB）。
- 17 テーブルすべてを読み取り専用トランザクションで取得し、`backupSchema.parse` で検証してから **非整形（インデントなし）の JSON 文字列** を返す。大容量でも上限内に収まりやすい。
- 書き出し時に UTF-8 バイト数が 50MB を超える場合は、`assertBackupSize` が上限超過の明確なエラーを投げ、画面はその内容を表示する。
- 通常モードでは `auxiliary` にモード別 `localStorage` 補助状態（後述）を含める。デモモードのバックアップには `auxiliary` を付けない。
- 学習データ画面は `clouddrill-backup-YYYYMMDD-HHmm.json`（端末ローカル時刻）としてダウンロードする。
- 画面のメッセージはデモ時に「デモデータを source: demo として書き出しました」と表示するが、ファイルのフィールドは `mode` である。

### 3.1 バックアップに含まれるもの・含まれないもの

通常モードの JSON バックアップに含まれるもの:

- IndexedDB の 17 テーブルすべて（`tables`）
- `localStorage` の個人モード補助状態（`auxiliary`）
  - 表示・学習設定（テーマ、文字サイズ、動きの軽減、ゲーミフィケーション、オンボーディング完了、学習プロフィール、対象資格）
  - 資格ごとのノート付加情報（タイトル、タグ、お気に入り、関連サービス）、単語カードのお気に入り、サービスのブックマーク、学習計画の目標正答率

次の `localStorage` データは **含まれない**:

- 演習途中・プレビュー模試のセッション（`clouddrill:session:*`）
- 現在モードを示す `clouddrill:mode`（通常モードの復元先は通常モードのまま）
- デモモード側の補助状態（`clouddrill:preferences:demo`、`clouddrill:*:demo:*`）

復元時は個人モードの補助状態をバックアップ内容で置き換え、演習・プレビュー模試の途中セッションは破棄する。`auxiliary` を含まない旧形式のバックアップを復元した場合は、現在の補助状態を変更しない。デモモード側の補助状態には触れない。

## 4. インポート（復元）

### 4.1 画面の入力チェック（`/settings/data`）

1. 通常モードでのみ実行可能。デモモードではファイル選択を表示せず、選択されても「デモモードではインポートできません」とエラー表示する。
2. ファイルサイズが **50MB（`MAX_BACKUP_BYTES = 50 * 1024 * 1024` バイト）を超える場合は拒否**する。`importBackup` 自身も文字列の UTF-8 バイト数で同じ上限を検査する。
3. `file.text()` で読み込み、`JSON.parse` する。パース失敗時は「JSONファイルとして読み込めませんでした」と表示する。
4. `backupSchema.safeParse` で検証する。失敗時は先頭 5 件までの issue（パスとメッセージ）を添えてエラー表示する。
5. `mode` のチェック:
   - `result.data.mode !== 'personal'` の場合（デモ用バックアップ）は「デモモード用のバックアップは通常モードへ読み込めません」と拒否する。
   - `result.data.mode !== context.mode` の場合もモード不一致として拒否する。
6. 検証に通った場合だけ確認ダイアログを開く。ダイアログにはファイル名、エクスポート日時、対象資格（`learningGoals` から）、解答履歴・模試結果・ブックマーク・ノート・復習予定・資格プロフィールの件数、現在のデータが置き換わる注意を表示する。補助状態を含むバックアップでは、ノート付加情報・お気に入り・学習計画の目標正答率・表示設定も復元され、途中のセッションは破棄されることを画面の説明に明記している。
7. 「置き換えて復元する」を押すと `importBackup(context, source)` を実行する。成功時はトースト「バックアップから学習データを復元しました」、`useDataRevision.bump()`、ダッシュボードへ遷移する。
8. 失敗時は確認ダイアログを閉じ、「復元できませんでした。ファイルの内容または保存容量を確認してください。既存のデータは変更していません。」と表示する。

### 4.2 原子的置換（`importBackup` / `replaceTables`）

```ts
export function importBackup(context: LearningContext, source: string) {
  assertBackupSize(backupByteLength(source));
  const backup = backupSchema.parse(JSON.parse(source));
  if (backup.mode !== context.mode) throw new Error('Backup mode does not match the learning mode');
  if (context.mode === 'demo') throw new Error('Backup import is available in personal mode only');
  return learningTransaction(context, 'rw', tableNames, (db) =>
    replaceTables(db, backup.tables),
  ).then(() => {
    if (backup.auxiliary && context.mode === 'personal') {
      restoreAuxiliarySnapshot('personal', backup.auxiliary);
    }
  });
}

export async function replaceTables(db, tables) {
  function put<K extends TableName>(name: K) {
    return db.rows(name).bulkAdd(tables[name]);
  }
  for (const name of tableNames) {
    await db.rows(name).clear();
    await put(name);
  }
}
```

- 関数自身もサイズ上限・`backupSchema.parse` で再検証し、モード一致を確認する。デモモードのコンテキストでは例外を投げる。検証エラーは同期例外として投げる。
- テーブル置換が成功した後に `auxiliary` を検証・復元する。`auxiliary` がなければ補助状態は変更しない。
- `replaceTables` は全 17 テーブルを `tableNames` の順に `clear()` → `bulkAdd()` する。1 つの `rw` トランザクション内で実行されるため、途中のストレージエラー等で例外が起きた場合は Dexie がトランザクション全体をロールバックし、置換前のデータが残る。
- トランザクション終了時にも `assertCurrentContext(context)` が走るため、復元中に資格・モードを切り替えた場合は中断される。
- マージ機能はない。復元は常に全テーブルの置換である。

## 5. 履歴 CSV 出力（`exportHistoryCsv`）

- 対象は `answerHistories` のみ。`options.allQualifications` が真なら全資格、偽なら現在の `context.examId` の行だけを取得する（画面のスイッチ「すべての資格の履歴を含める」は既定でオン）。
- `answeredAt` の昇順で並べる。
- ヘッダー（カンマ区切り、CRLF）:

```text
examId,questionId,questionVersion,sessionId,answeredAt,dateKey,domain,difficulty,question,selectedAnswers,correctAnswers,correct,durationMs
```

- 各行は `examId`、`questionId`、スナップショットの `questionVersion`、`sessionId`、ISO 形式の `answeredAt`、`dateKey`、`domain`、`difficulty`、`question`、JSON 配列文字列の `selectedAnswers` と `correctAnswers`、`correct`、`durationMs`。
- すべてのセルを `csvCell` でダブルクォートし、内部の `"` を `""` にエスケープする。
- **数式インジェクション対策**: 文字列セルの先頭が `/^\s*[=+@\-＝＋－＠]/` または `/^[\t\r\n]/` に一致する場合は、先頭に `'` を付けて表計算ソフトの数式解釈を無害化する（例: `=SUM(...)` → `'=SUM(...)`、全角の `＝` `＋` `－` `＠` も対象）。数値・真偽値には付けない。
- ファイル名は `clouddrill-history-YYYYMMDD-HHmm.csv`。画面からダウンロードする際は先頭に UTF-8 BOM（`\uFEFF`）を付ける。
- CSV は履歴の閲覧・分析用であり、復元には使えない（復元は JSON バックアップのみ）。

## 6. ストレージ使用量の表示

`/settings/data` では次の 4 指標と内訳テーブルを表示する。

- 保存データ（記録中）: 全 17 テーブルを `readAllTables` で読み、`TextEncoder` で JSON 化した合計バイト数。
- ブラウザ保存量: `navigator.storage.estimate()`（`estimateStorage()`）の `usage` と `quota`。API がない・失敗した場合は `null` を返し、画面は「取得できません」と表示する。
- 解答履歴の件数、学習ノートの件数。
- 「保存データの内訳」テーブル: 17 テーブルそれぞれの行数と JSON 換算のおおよそのバイト数。

注意: ブラウザ保存量は同じサイトの他のデータも含む。API が使えない環境では IndexedDB 内の学習データ概算だけを表示する。

## 7. 初期化の範囲

`resetLearningData(context, scope)`（`src/services/backup.ts`）と画面の処理:

| 操作 | DB の処理 | `localStorage` の処理 | 画面・設定 |
| --- | --- | --- | --- |
| この資格のデータを初期化（`scope: 'qualification'`） | `userSettings` 以外の 16 テーブルについて、`where('examId').equals(context.examId).delete()` | `clearExamAuxiliary(mode, examId)` で対象資格のキーを削除: `clouddrill:session:<mode>:*:<examId>`、`clouddrill:favorites:flashcards:<mode>:<examId>`、`clouddrill:note-meta:<mode>:<examId>`、`clouddrill:bookmarks:services:<mode>:<examId>`、`clouddrill:plan-target:<mode>:<examId>` | 他資格のデータ、`userSettings`、モード別の表示設定は残す。確認ダイアログあり。 |
| すべての学習データを初期化（`scope: 'all'`） | 17 テーブルすべてを `clear()` | `clearAllAuxiliaryData()` で接頭辞 `clouddrill:session:`、`clouddrill:note-meta:`、`clouddrill:favorites:`、`clouddrill:bookmarks:services:`、`clouddrill:plan-target:`、`clouddrill:preferences:` と `clouddrill:mode`・後方互換ミラーを削除。`resetPreferences()` で個人モードの既定値（`theme: 'system'`、`certification: 'CLF-C02'`、`mode: 'personal'`、`reduceMotion: false`、`fontScale: 'normal'`、`gamification: true`、`onboarded: false`、既定プロフィール）を書き出す | 両方の資格のデータを削除し、`/welcome` へ遷移。確認ダイアログあり。 |

- どちらも `rw` トランザクションで実行する。失敗時はエラーを表示し、完了扱いにしない。
- 画面の「学習データの初期化」はデモモードでは表示しない（デモは「デモデータを初期化」でデモ DB を再生成し、`clearModeAuxiliary('demo')` によりデモ側の補助キー（`clouddrill:session:demo:*`、`clouddrill:note-meta:demo:*`、`clouddrill:favorites:flashcards:demo:*`、`clouddrill:bookmarks:services:demo:*`、`clouddrill:plan-target:demo:*`、`clouddrill:preferences:demo`）だけを一括削除する。個人モードのキーには触れない）。
- 初期化は元に戻せない。実行前に確認ダイアログと「必要なら先に JSON バックアップを書き出す」案内を表示する。

## 8. データ消失の注意と運用

- 学習データはこの端末のブラウザ内（IndexedDB / `localStorage`）にのみ保存される。次の操作・状況で失われる。
  - ブラウザの閲覧データ・サイトデータの削除（履歴削除にサイトデータが含まれる場合を含む）
  - プライベート／シークレットウィンドウの終了
  - 端末の変更、故障、初期化、OS の再インストール
  - ブラウザのストレージ容量超過や、保存領域の消去
- サーバー側にコピーは存在しない。データ管理画面の警告（「ブラウザのデータ削除や端末変更で学習履歴は消えます」）と、ヘルプの FAQ で定期的な JSON バックアップを案内している。
- バックアップファイルは利用者が管理するローカルファイルである。アップロードやクラウド保存は行わない。ファイルの保管場所・バックアップ頻度は利用者が決める。
- バックアップの復元は全置換なので、復元前に現在のデータもエクスポートして控えておくことが望ましい（確認ダイアログにも同旨の注意を表示する）。
- 保存容量エラー時は、保存を中断してエラーを表示し、エクスポートまたは履歴の初期化を案内する。既存データを部分的に壊さないよう、関連する書き込みはトランザクションでまとめている。
