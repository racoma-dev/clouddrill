import { Play } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { loadStudyContent } from '../quiz/content';
import {
  createSession,
  finishSession,
  loadSession,
  selectDiagnosis,
  storeSession,
} from '../quiz/practice';
import { PreviewNotice } from '../quiz/preview-notice';

export default function DiagnosisPage() {
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(loadStudyContent);
  const [preview, setPreview] = useState(false);
  const [seed] = useState(() => Date.now() % 2 ** 31);
  const [failed, setFailed] = useState(false);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const pool = preview ? data.preview.questions : data.verified.questions;
  const picked = selectDiagnosis(pool, data.exam, seed);
  const start = async () => {
    try {
      const unfinished = loadSession(context);
      if (unfinished && !unfinished.finishedAt) await finishSession(context, unfinished);
      const session = createSession({
        examId: context.examId,
        questions: picked,
        title: '初回実力診断',
        preview,
        feedback: 'end',
        kind: 'diagnosis',
      });
      if (!storeSession(context, session)) throw new Error('storage');
      navigate('/practice/session');
    } catch (cause) {
      console.error(cause);
      setFailed(true);
    }
  };
  return (
    <>
      <PageHeader
        title="初回実力診断"
        description="各分野から少しずつ出題します。解説は終了後にまとめて確認します。"
        meta={<span className="tnum font-mono text-sm text-muted">{data.exam.code}</span>}
      />
      <ul className="divide-y rounded-md border bg-surface">
        {data.exam.domains.map((domain) => (
          <li key={domain.id} className="flex justify-between gap-4 px-4 py-3 text-sm">
            <span>{domain.name}</span>
            <span className="tnum font-mono">
              {picked.filter((question) => question.domain === domain.id).length}問
            </span>
          </li>
        ))}
      </ul>
      {data.verified.questions.length === 0 && (
        <StatusNotice title="監修済みの問題はまだありません">
          監修が済むと、通常の診断を受けられます。今は技術監修前プレビューで内容を試せます。
        </StatusNotice>
      )}
      <Switch
        label="技術監修前プレビューで試す"
        description="結果は学習記録に残りません。"
        checked={preview}
        onCheckedChange={setPreview}
      />
      {preview && <PreviewNotice />}
      {picked.length > 0 && picked.length < 12 && (
        <p className="text-sm">出題できる問題が{picked.length}問のため、結果は参考値です。</p>
      )}
      {failed && <StatusNotice tone="error" title="診断を開始できませんでした" live />}
      <Button
        variant="primary"
        size="lg"
        className="self-start"
        disabled={!picked.length}
        onClick={() => void start()}
      >
        <Play aria-hidden className="size-5" />
        {picked.length ? `${picked.length}問の診断を始める` : '出題できる問題がありません'}
      </Button>
    </>
  );
}
