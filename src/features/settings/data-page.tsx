import {
  ArrowLeft,
  CircleAlert,
  Database,
  Download,
  FileText,
  FlaskConical,
  RefreshCw,
  RotateCcw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, initDemo, switchMode } from '@/app/learning';
import { resetPreferences } from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import {
  Dialog,
  DialogClose,
  DialogContent,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast-store';
import { useDataRevision } from '@/app/data-revision';
import { learningTransaction, tableNames } from '@/repositories/database';
import { backupSchema } from '@/schemas/database';
import {
  clearAllAuxiliaryData,
  clearExamAuxiliary,
  EXAM_IDS,
  FLASHCARD_FAVORITES_PREFIX,
  LEGACY_PREFERENCES_KEY,
  NOTE_META_PREFIX,
  PLAN_TARGET_PREFIX,
  preferencesKey,
  SERVICE_BOOKMARKS_PREFIX,
  SESSION_PREFIX,
} from '@/services/auxiliary';
import {
  estimateStorage,
  exportBackup,
  exportHistoryCsv,
  importBackup,
  MAX_BACKUP_BYTES,
  readAllTables,
  resetLearningData,
} from '@/services/backup';
import type { LearningContext } from '@/types/context';
import type { Backup, TableName } from '@/types/learning';
import { formatDateTime } from '@/features/quiz/format';

const TABLE_LABELS: Record<TableName, string> = {
  userSettings: '表示・学習設定（DB）',
  examProfiles: '資格プロフィール・読了レッスン',
  learningGoals: '学習目標（受験日・目標時間）',
  studySessions: '学習セッション',
  answerHistories: '解答履歴',
  questionProgress: '問題の進捗・克服状況',
  reviewSchedules: '復習予定',
  bookmarks: '問題のブックマーク',
  notes: '学習ノート（問題メモ）',
  flashcardProgress: '単語カードの履歴',
  mockExamSessions: '模試セッション',
  mockExamResults: '模試結果',
  dailyStats: '日別統計（学習時間・回数）',
  achievements: '獲得バッジ',
  xpTransactions: 'XP履歴',
  learningPlans: '保存した学習計画',
  contentVersions: '教材バージョン情報',
};

const AUXILIARY_LABELS = {
  [NOTE_META_PREFIX]: '学習ノートのタイトル・タグ・お気に入り・関連サービス',
  [FLASHCARD_FAVORITES_PREFIX]: '単語カードのお気に入り',
  [SERVICE_BOOKMARKS_PREFIX]: 'サービスのブックマーク',
  [PLAN_TARGET_PREFIX]: '学習計画の目標正答率',
};

function auxiliaryLabel(key: string) {
  if (key === preferencesKey('personal')) return '表示・学習設定';
  if (key === LEGACY_PREFERENCES_KEY) return '表示・学習設定（互換用）';
  if (key.startsWith(SESSION_PREFIX)) return `途中セッションの消去（${key}）`;
  for (const [prefix, label] of Object.entries(AUXILIARY_LABELS)) {
    if (!key.startsWith(`${prefix}personal:`)) continue;
    const examId = key.slice(prefix.length + 'personal:'.length);
    const exam = EXAM_IDS.find((id) => id === examId);
    return `${exam ? codeFor(exam) : examId} の${label}`;
  }
  return key;
}

function timestampForFile(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number | null | undefined) {
  if (bytes === null || bytes === undefined) return '取得できません';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadDataPageData(context: LearningContext) {
  return Promise.all([
    learningTransaction(context, 'r', tableNames, async (db) => {
      const tables = await readAllTables(db);
      const encoder = new TextEncoder();
      const counts = {} as Record<TableName, number>;
      const sizes = {} as Record<TableName, number>;
      for (const name of tableNames) {
        counts[name] = tables[name].length;
        sizes[name] = encoder.encode(JSON.stringify(tables[name])).length;
      }
      const totalBytes = encoder.encode(JSON.stringify(tables)).length;
      const goalExams = tables.learningGoals.map((row) => row.examId);
      return { counts, sizes, totalBytes, goalExams };
    }),
    estimateStorage(),
  ]).then(([summary, storage]) => ({ summary, storage }));
}

export default function DataPage() {
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(loadDataPageData);
  const bump = useDataRevision((state) => state.bump);
  const [allExamsCsv, setAllExamsCsv] = useState(true);
  const [message, setMessage] = useState('');
  const [pageError, setPageError] = useState('');
  const [failedAuxiliaryKeys, setFailedAuxiliaryKeys] = useState<string[]>([]);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    source: string;
    backup: Backup;
    fileName: string;
  } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [qualificationOpen, setQualificationOpen] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { summary, storage } = data;
  const demo = context.mode === 'demo';

  const exportJson = async () => {
    setPageError('');
    setMessage('');
    setFailedAuxiliaryKeys([]);
    setExporting('json');
    try {
      const text = await exportBackup(context);
      downloadText(`clouddrill-backup-${timestampForFile()}.json`, text, 'application/json');
      setMessage(
        demo
          ? 'デモデータを source: demo として書き出しました。通常モードへのインポートはできません。'
          : '学習データのバックアップ（JSON）を書き出しました。',
      );
      toast({ title: 'バックアップを書き出しました' });
    } catch (cause) {
      console.error(cause);
      setPageError(
        cause instanceof Error
          ? `エクスポートできませんでした。${cause.message}`
          : 'エクスポートできませんでした。ブラウザの保存状態を確認してください。',
      );
    } finally {
      setExporting(null);
    }
  };

  const exportCsv = async () => {
    setPageError('');
    setMessage('');
    setFailedAuxiliaryKeys([]);
    setExporting('csv');
    try {
      const csv = await exportHistoryCsv(context, { allQualifications: allExamsCsv });
      downloadText(
        `clouddrill-history-${timestampForFile()}.csv`,
        `\uFEFF${csv}`,
        'text/csv;charset=utf-8',
      );
      setMessage('解答履歴をCSVで書き出しました。表計算ソフトで確認できます。');
      toast({ title: '履歴CSVを書き出しました' });
    } catch (cause) {
      console.error(cause);
      setPageError('CSVを書き出せませんでした。');
    } finally {
      setExporting(null);
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPageError('');
    setMessage('');
    setFailedAuxiliaryKeys([]);
    if (demo) {
      setPageError('デモモードではインポートできません。通常モードに戻ってから実行してください。');
      return;
    }
    if (file.size > MAX_BACKUP_BYTES) {
      setPageError('バックアップファイルが50MBを超えています。読み込めません。');
      return;
    }
    const loaded = await (async () => {
      try {
        const fileText = await file.text();
        return { text: fileText, parsed: JSON.parse(fileText) as unknown };
      } catch {
        return null;
      }
    })();
    if (!loaded) {
      setPageError('JSONファイルとして読み込めませんでした。ファイルが破損していないか確認してください。');
      return;
    }
    const { text, parsed } = loaded;
    const result = backupSchema.safeParse(parsed);
    if (!result.success) {
      const details = result.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || 'ルート'}: ${issue.message}`)
        .join(' / ');
      setPageError(`バックアップ形式に合いません。ファイルを確認してください。（${details}）`);
      return;
    }
    if (result.data.mode !== 'personal') {
      setPageError('デモモード用のバックアップは通常モードへ読み込めません。通常モードで書き出したファイルを選んでください。');
      return;
    }
    if (result.data.mode !== context.mode) {
      setPageError('バックアップのモードが現在のモードと一致しません。');
      return;
    }
    setPendingImport({ source: text, backup: result.data, fileName: file.name });
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setImportBusy(true);
    setPageError('');
    setFailedAuxiliaryKeys([]);
    try {
      const { failedKeys } = await importBackup(context, pendingImport.source);
      setPendingImport(null);
      bump();
      if (failedKeys.length) {
        setFailedAuxiliaryKeys(failedKeys);
      } else {
        toast({ title: 'バックアップから学習データを復元しました' });
        navigate('/');
      }
    } catch (cause) {
      console.error(cause);
      setPendingImport(null);
      setPageError(
        '復元できませんでした。ファイルの内容または保存容量を確認してください。既存のデータは変更していません。',
      );
    } finally {
      setImportBusy(false);
    }
  };

  const resetQualification = async () => {
    setResetBusy(true);
    setPageError('');
    setFailedAuxiliaryKeys([]);
    try {
      await resetLearningData(context, 'qualification');
      clearExamAuxiliary(context.mode, context.examId);
      setQualificationOpen(false);
      bump();
      toast({ title: `${codeFor(context.examId)} の学習データを初期化しました` });
    } catch (cause) {
      console.error(cause);
      setQualificationOpen(false);
      setPageError('初期化できませんでした。ブラウザの保存状態を確認してください。');
    } finally {
      setResetBusy(false);
    }
  };

  const resetAll = async () => {
    setResetBusy(true);
    setPageError('');
    setFailedAuxiliaryKeys([]);
    try {
      await resetLearningData(context, 'all');
      clearAllAuxiliaryData();
      resetPreferences();
      setAllOpen(false);
      bump();
      toast({ title: 'すべての学習データを初期化しました' });
      navigate('/welcome', { replace: true });
    } catch (cause) {
      console.error(cause);
      setAllOpen(false);
      setPageError('初期化できませんでした。ブラウザの保存状態を確認してください。');
    } finally {
      setResetBusy(false);
    }
  };

  const demoSwitch = async (action: () => Promise<void>) => {
    setDemoBusy(true);
    setPageError('');
    setFailedAuxiliaryKeys([]);
    try {
      await action();
    } catch (cause) {
      console.error(cause);
      setPageError('モードを切り替えられませんでした。');
    } finally {
      setDemoBusy(false);
    }
  };

  const importBackupPreview = pendingImport?.backup;
  const importCounts = importBackupPreview?.tables;

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link
          to="/settings"
          className="inline-flex min-h-11 items-center gap-1 underline-offset-2 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          設定
        </Link>
      </nav>
      <PageHeader
        title="データ管理"
        description="学習データはこのブラウザ・この端末だけに保存されています。クラウド同期はないため、端末変更やブラウザのデータ削除に備えて定期的にバックアップしてください。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            {demo && <span className="text-warning-text">デモモード</span>}
          </>
        }
        actions={
          <Button
            onClick={() => {
              setFailedAuxiliaryKeys([]);
              reload();
            }}
          >
            <RefreshCw aria-hidden className="size-4" />
            再読み込み
          </Button>
        }
      />

      <StatusNotice tone="warning" title="ブラウザのデータ削除や端末変更で学習履歴は消えます">
        この端末のブラウザに保存しているデータを消去すると、学習履歴・ノート・実績・設定も失われます。別の端末やブラウザには自動で引き継がれません。大切な記録は「JSONバックアップを書き出す」で定期的に控えてください。
      </StatusNotice>

      {message && (
        <StatusNotice tone="success" title={message} live />
      )}
      {failedAuxiliaryKeys.length > 0 && (
        <StatusNotice
          tone="warning"
          title="学習データは復元されましたが、一部の補助データを反映できませんでした"
          live
        >
          <ul className="list-disc break-words pl-5">
            {failedAuxiliaryKeys.map((key) => (
              <li key={key}>{auxiliaryLabel(key)}</li>
            ))}
          </ul>
          <p className="mt-2">ブラウザの空き容量を確保して再度復元してください。</p>
        </StatusNotice>
      )}
      {pageError && (
        <StatusNotice tone="error" title="操作を完了できませんでした" live>
          {pageError}
        </StatusNotice>
      )}
      {demo && (
        <StatusNotice tone="info" title="デモモードで表示しています">
          デモ用の設定と学習データは、通常の学習データとは別の保存領域（別DB・別キー）に保存されます。通常の統計・エクスポートには混ざりません。デモ中のJSONエクスポートは mode: demo として保存され、通常モードへのインポートは拒否されます。
        </StatusNotice>
      )}

      <MetricList className="sm:grid-cols-2 lg:grid-cols-4">
        <MetricBlock label="保存データ（記録中）" value={summary.totalBytes ? formatBytes(summary.totalBytes) : '0 B'} note="IndexedDB内の学習データ概算" />
        <MetricBlock
          label="ブラウザ保存量"
          value={storage?.usage != null ? formatBytes(storage.usage) : '取得できません'}
          note={storage?.quota != null ? `上限の目安 ${formatBytes(storage.quota)}` : 'この環境では取得できません'}
        />
        <MetricBlock label="解答履歴" value={summary.counts.answerHistories} unit="件" />
        <MetricBlock label="学習ノート" value={summary.counts.notes} unit="件" />
      </MetricList>
      <p className="text-xs text-muted">
        ブラウザ保存量は同じサイトの他のデータも含みます。環境によっては取得できない場合があり、その場合は IndexedDB 内の学習データ概算だけを表示しています。
      </p>

      <Panel title="エクスポート">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-base">JSONバックアップ</h3>
            <p className="max-w-[40em] text-sm text-muted">
              通常モードでは、プロフィール、設定、解答履歴、模試結果、復習予定、ブックマーク、ノート、実績に加え、ノートのタイトル・タグ・お気に入り・関連サービス、単語カードのお気に入り、サービスのブックマーク、学習計画の目標正答率、表示設定などの補助状態も含めて書き出します（50MBまで）。演習・模試の途中セッションやプレビュー模試の一時保存は含みません。復元時は現在の学習データと補助状態を置き換え、途中のセッションは破棄します。
            </p>
            <div>
              <Button
                variant="primary"
                loading={exporting === 'json'}
                className="whitespace-normal text-left"
                onClick={() => void exportJson()}
              >
                <Download aria-hidden className="size-4 shrink-0" />
                JSONバックアップを書き出す
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t pt-4">
            <h3 className="text-base">学習履歴CSV</h3>
            <p className="max-w-[40em] text-sm text-muted">
              解答履歴を1行1回答のCSVで書き出します。問題文・正誤・回答時刻・回答時間などを含みます。表計算ソフトの数式として解釈されないよう、先頭の記号を無害化しています。
            </p>
            <Switch
              label="すべての資格の履歴を含める"
              description="オフにすると、表示中の資格の履歴だけを書き出します。"
              checked={allExamsCsv}
              onCheckedChange={setAllExamsCsv}
            />
            <div>
              <Button loading={exporting === 'csv'} onClick={() => void exportCsv()}>
                <FileText aria-hidden className="size-4" />
                CSVを書き出す
              </Button>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="インポート（JSONバックアップ）">
        {demo ? (
          <StatusNotice tone="info" title="デモモードではインポートできません">
            インポートは通常モードでのみ利用できます。デモデータを初期状態に戻す場合は、下の「デモデータを初期化」を使ってください。
          </StatusNotice>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="max-w-[40em] text-sm text-muted">
              このアプリで書き出したJSONバックアップ（50MBまで・通常モードのもの）を読み込み、形式と内容を検証します。検証に通った場合だけ確認画面を表示し、確定すると現在の学習データを原子的に置き換えます。壊れたファイルやモード不一致のファイルでは既存データを変更しません。補助状態（ノートの付加情報・お気に入り・表示設定など）を含むバックアップはそれらも復元し、途中のセッションは破棄します。補助状態を含まない旧形式のバックアップでは現在の補助状態を残します。
            </p>
            <div className="max-w-md">
              <Field
                label="バックアップファイル（JSON）"
                hint="clouddrill-backup-YYYYMMDD-HHmm.json を選んでください。"
              >
                {(control) => (
                  <Input
                    {...control}
                    type="file"
                    accept=".json,application/json"
                    onChange={(event) => void handleImportFile(event)}
                  />
                )}
              </Field>
            </div>
          </div>
        )}
      </Panel>

      <Panel title="保存データの内訳" bodyClassName="p-0 sm:p-0">
        <div role="region" aria-label="保存データの内訳（横にスクロールできます）" tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <caption className="sr-only">保存データの内訳</caption>
            <thead>
              <tr className="border-b bg-subtle text-left">
                <th scope="col" className="p-3 font-semibold">データ</th>
                <th scope="col" className="p-3 font-semibold">件数</th>
                <th scope="col" className="p-3 font-semibold">概算サイズ</th>
              </tr>
            </thead>
            <tbody>
              {tableNames.map((name) => (
                <tr key={name} className="border-b last:border-b-0">
                  <th scope="row" className="p-3 text-left align-top font-semibold">
                    {TABLE_LABELS[name]}
                  </th>
                  <td className="tnum p-3 align-top font-mono">{summary.counts[name]}件</td>
                  <td className="tnum p-3 align-top font-mono">{formatBytes(summary.sizes[name])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {!demo && (
        <Panel title="学習データの初期化">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-base">この資格（{codeFor(context.examId)}）の学習データを初期化</h3>
              <p className="max-w-[40em] text-sm text-muted">
                表示中の資格の、解答履歴・模試結果・復習予定・ブックマーク・ノート・レッスン読了・単語カード履歴・実績・XP・学習目標・学習計画を削除します。もう一方の資格のデータと全体の表示設定は残ります。
              </p>
              <div>
                <Button
                  variant="danger"
                  className="whitespace-normal text-left"
                  onClick={() => setQualificationOpen(true)}
                >
                  <RotateCcw aria-hidden className="size-4 shrink-0" />
                  この資格のデータを初期化
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-2 border-t pt-4">
              <h3 className="text-base">すべての学習データを初期化</h3>
              <p className="max-w-[40em] text-sm text-muted">
                両方の資格の学習データ、学習ノート、設定、XP・実績をすべて削除し、オンボーディング前の状態に戻します。途中の演習・模試の一時保存（clouddrill:session:*）、ノートの付加情報、お気に入り、ブックマーク、学習計画の目標正答率、モード別の表示設定も削除します。この操作は元に戻せません。
              </p>
              <div>
                <Button
                  variant="danger"
                  className="whitespace-normal text-left"
                  onClick={() => setAllOpen(true)}
                >
                  <Trash2 aria-hidden className="size-4 shrink-0" />
                  すべての学習データを初期化
                </Button>
              </div>
            </div>
          </div>
        </Panel>
      )}

      <Panel title="デモモード">
        <p className="max-w-[40em] text-sm text-muted">
          デモモードでは、架空のサンプルデータで画面や機能を試せます。通常モードの学習記録には触れず、統計・エクスポートにも混ざりません。デモを終了すると通常モードに戻ります。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {demo ? (
            <>
              <Button variant="primary" loading={demoBusy} onClick={() => void demoSwitch(() => initDemo(true).then(() => undefined))}>
                <FlaskConical aria-hidden className="size-4" />
                デモデータを初期化
              </Button>
              <Button loading={demoBusy} onClick={() => void demoSwitch(() => switchMode('personal'))}>
                通常モードに戻る
              </Button>
            </>
          ) : (
            <Button variant="primary" loading={demoBusy} onClick={() => void demoSwitch(() => switchMode('demo'))}>
              <FlaskConical aria-hidden className="size-4" />
              デモモードを始める
            </Button>
          )}
        </div>
      </Panel>

      <p className="flex items-start gap-2 text-xs text-muted">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        CloudDrill は非公式の学習ツールです。学習データはこの端末のブラウザ内にだけ保存され、外部への送信やクラウド同期は行いません。データを消す前に必要なバックアップを書き出してください。
      </p>

      <Dialog open={qualificationOpen} onOpenChange={setQualificationOpen}>
        <DialogContent
          title={`${codeFor(context.examId)} の学習データを初期化しますか`}
          description="この資格の解答履歴・模試結果・復習・ブックマーク・ノート・実績・XP・目標が削除されます。この操作は元に戻せません。"
          footer={
            <>
              <DialogClose asChild>
                <Button>キャンセル</Button>
              </DialogClose>
              <Button variant="danger" loading={resetBusy} onClick={() => void resetQualification()}>
                初期化する
              </Button>
            </>
          }
        >
          <p className="flex items-start gap-2 text-sm">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            必要なら先に「JSONバックアップを書き出す」で控えを保存してください。もう一方の資格のデータは削除されません。
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={allOpen} onOpenChange={setAllOpen}>
        <DialogContent
          title="すべての学習データを初期化しますか"
          description="両方の資格の学習データ・ノート・実績・XP・設定・一時保存中の演習がすべて削除され、最初の画面に戻ります。この操作は元に戻せません。"
          footer={
            <>
              <DialogClose asChild>
                <Button>キャンセル</Button>
              </DialogClose>
              <Button variant="danger" loading={resetBusy} onClick={() => void resetAll()}>
                <Trash2 aria-hidden className="size-4 shrink-0" />
                すべて初期化する
              </Button>
            </>
          }
        >
          <p className="flex items-start gap-2 text-sm">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            バックアップをまだ書き出していない場合は、先にエクスポートしてください。ブラウザの一時データ（clouddrill:session:*）もすべて削除します。
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={pendingImport !== null} onOpenChange={(open) => !open && !importBusy && setPendingImport(null)}>
        <DialogContent
          title="バックアップから復元しますか"
          description="検証に成功しました。確定すると、現在の通常の学習データはすべて置き換わります。"
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={importBusy}>キャンセル</Button>
              </DialogClose>
              <Button variant="primary" loading={importBusy} onClick={() => void confirmImport()}>
                置き換えて復元する
              </Button>
            </>
          }
        >
          {importBackupPreview && importCounts ? (
            <div className="flex flex-col gap-3 text-sm">
              <p className="font-semibold">{pendingImport?.fileName}</p>
              <dl className="grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-xs text-muted">エクスポート日時</dt>
                  <dd className="tnum font-mono">{formatDateTime(Date.parse(importBackupPreview.exportedAt))}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">対象資格</dt>
                  <dd>
                    {importCounts.learningGoals.length
                      ? importCounts.learningGoals.map((row) => codeFor(row.examId)).join('、')
                      : '学習目標の記録なし'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">解答履歴</dt>
                  <dd className="tnum font-mono">{importCounts.answerHistories.length}件</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">模試結果</dt>
                  <dd className="tnum font-mono">{importCounts.mockExamResults.length}件</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">ブックマーク</dt>
                  <dd className="tnum font-mono">{importCounts.bookmarks.length}件</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">ノート</dt>
                  <dd className="tnum font-mono">{importCounts.notes.length}件</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">復習予定</dt>
                  <dd className="tnum font-mono">{importCounts.reviewSchedules.length}件</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">資格プロフィール</dt>
                  <dd className="tnum font-mono">{importCounts.examProfiles.length}件</dd>
                </div>
              </dl>
              <StatusNotice tone="warning" title="現在の学習データは置き換わります">
                必要なら先に現在のデータをJSONエクスポートしてください。復元に失敗した場合は既存のデータを変更しません。
              </StatusNotice>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap gap-2">
        <Link to="/settings" className={buttonStyles()}>
          <Database aria-hidden className="size-4" />
          設定に戻る
        </Link>
        <Link to="/demo" className={buttonStyles()}>
          <FlaskConical aria-hidden className="size-4" />
          デモモードの説明
        </Link>
      </div>
    </>
  );
}
