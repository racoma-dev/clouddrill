import { History, Play, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, switchExam } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Panel } from '@/components/ui/panel';
import { Switch } from '@/components/ui/switch';
import { discardMockExam } from '@/repositories/mock-exams';
import { loadStudyContent } from '../quiz/content';
import { formatDateTime, formatPercent } from '../quiz/format';
import { PreviewNotice } from '../quiz/preview-notice';
import { ScoreDisclaimer } from './disclaimer';
import { buildSelection, readMockRecords, readPreview, startExam, updateExam } from './store';

export default function MockListPage() {
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(async (context) => {
    let records = await readMockRecords(context);
    // 制限時間を過ぎた未提出の模試は、ここで提出扱いにする。
    const open = records.unfinished;
    if (open && open.examId === context.examId && Date.now() >= open.endsAt) {
      await updateExam(context, open.id, {});
      records = await readMockRecords(context);
    }
    return { ...records, content: await loadStudyContent(context) };
  });
  const [preview, setPreview] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  if (!data) return <LoadState error={error} onRetry={reload} />;

  const { content, unfinished, results } = data;
  const { exam } = content;
  const verified = content.verified.questions.length;
  const pool = preview ? content.preview.questions : content.verified.questions;
  const available = Math.min(pool.length, exam.questionCount);
  const shortened = available < exam.questionCount;
  const previewState = readPreview(context);
  const openPreview = previewState && !previewState.result ? previewState.session : null;
  const resume = preview ? openPreview : unfinished;

  const start = async () => {
    setBusy(true);
    setFailure('');
    try {
      const selection = buildSelection(pool, exam, preview, Date.now() % 2 ** 31);
      const id = await startExam(context, selection, preview);
      navigate(`/exams/${context.examId}`, { state: { sessionId: id } });
    } catch (cause) {
      console.error(cause);
      setFailure('模試を開始できませんでした。画面を再読み込みして、もう一度お試しください。');
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="模擬試験"
        description="制限時間のある模試です。開始後は一時停止できません。"
        meta={<span className="tnum font-mono text-sm text-muted">{exam.code}</span>}
        actions={
          <Link to="/exams/history" className={buttonStyles()}>
            <History aria-hidden className="size-4" />
            受験履歴
          </Link>
        }
      />
      {resume && (
        <StatusNotice
          tone="warning"
          title={`提出していない模試があります（${codeFor(resume.examId)}、終了予定 ${formatDateTime(resume.endsAt)}）`}
          action={
            <div className="flex flex-wrap gap-2">
              {resume.examId === context.examId ? (
                <Button
                  variant="primary"
                  onClick={() =>
                    navigate(`/exams/${resume.examId}`, { state: { sessionId: resume.id } })
                  }
                >
                  <RotateCcw aria-hidden className="size-4" />
                  受験を再開
                </Button>
              ) : (
                <Button onClick={() => switchExam(resume.examId)}>
                  {codeFor(resume.examId)}に切り替える
                </Button>
              )}
              {!preview && resume.examId === context.examId && (
                <Button variant="danger" onClick={() => setConfirmDiscard(true)}>
                  破棄する
                </Button>
              )}
            </div>
          }
        >
          残り時間は離れている間も進みます。
        </StatusNotice>
      )}
      <Panel title="公式形式の模擬試験">
        <dl className="tnum grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['出題数', `${available} / ${exam.questionCount}問`],
            ['制限時間', `${exam.durationMinutes}分`],
            ['公式の採点対象', `${exam.scoredCount}問`],
            ['公式の非採点', `${exam.unscoredCount}問`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-mono text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4">
          <ScoreDisclaimer code={exam.code} />
        </div>
        <p className="mt-2 max-w-[40em] text-sm text-muted">
          CloudDrill
          の模試も、出題のうち約23%を採点対象外にします。どの問題が対象外かは提出後にわかります。
        </p>
        <Switch
          className="mt-4"
          label="技術監修前プレビューで受験する"
          description="監修前の問題を使います。結果は学習記録と受験履歴に残りません。"
          checked={preview}
          onCheckedChange={setPreview}
        />
        {preview && <PreviewNotice />}
        {!preview && verified === 0 && (
          <p className="mt-2 text-sm">
            監修済みの問題がまだないため、通常の模試は開始できません。監修が済むと自動で受験できるようになります。
          </p>
        )}
        {available > 0 && shortened && (
          <div className="mt-4">
            <StatusNotice tone="warning" title={`短縮模試（${available}問）になります`}>
              {preview ? '監修前の' : '監修済みの'}問題が{exam.questionCount}
              問に足りないため、ある問題だけで出題します。分野の配分は公式と一致しない場合があります。制限時間は
              {exam.durationMinutes}分のままです。
            </StatusNotice>
          </div>
        )}
        <Button
          className="mt-4"
          variant="primary"
          size="lg"
          disabled={!available || !!resume}
          loading={busy}
          onClick={() => void start()}
        >
          <Play aria-hidden className="size-5" />
          {shortened && available ? '短縮模試を始める' : '模試を始める'}
        </Button>
        {failure && <StatusNotice tone="error" title={failure} live />}
      </Panel>
      {results.length > 0 && (
        <Panel title="直近の結果">
          <ul className="divide-y">
            {results.slice(0, 3).map((result) => (
              <li key={result.id}>
                <Link
                  to={`/exams/${result.examId}/result?session=${result.id}`}
                  className="flex min-h-12 flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="text-accent underline">
                    {formatDateTime(result.submittedAt)}
                  </span>
                  <span className="tnum font-mono">
                    独自評価 {formatPercent(result.summary.accuracy)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent
          title="この模試を破棄しますか"
          description="途中の回答は削除され、元に戻せません。"
          footer={
            <>
              <DialogClose asChild>
                <Button>戻る</Button>
              </DialogClose>
              <Button
                variant="danger"
                onClick={async () => {
                  if (unfinished) await discardMockExam(context, unfinished.id);
                  setConfirmDiscard(false);
                  reload();
                }}
              >
                破棄する
              </Button>
            </>
          }
        />
      </Dialog>
    </>
  );
}
