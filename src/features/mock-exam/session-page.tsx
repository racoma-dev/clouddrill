import { ChevronLeft, ChevronRight, Flag, Grid3x3, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor, switchExam } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/components/ui/cn';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { loadStudyContent } from '../quiz/content';
import { formatClock } from '../quiz/format';
import { PreviewNotice } from '../quiz/preview-notice';
import { QuestionMeta, QuestionView, toggleSelection } from '../quiz/question-view';
import { useQuizShortcuts } from '../quiz/shortcuts';
import { useNow } from '../quiz/use-now';
import type { ExamConfig } from '@/types/content';
import type { LearningContext } from '@/types/context';
import type { MockExamSession } from '@/types/learning';
import {
  createMockSessionSaver,
  isPreviewSession,
  readMockRecords,
  readPreview,
  updateExam,
  type MockUpdate,
} from './store';

export default function MockSessionPage() {
  const { examId = '' } = useParams();
  const requested = (useLocation().state as { sessionId?: string } | null)?.sessionId;
  const { context, data, error, reload } = useLearningData(
    async (context) => {
      const content = await loadStudyContent(context);
      const preview = readPreview(context);
      let id: string | undefined = requested;
      if (!id) {
        const { unfinished } = await readMockRecords(context);
        if (unfinished?.examId === context.examId) id = unfinished.id;
        else if (preview && !preview.result) id = preview.session.id;
      }
      const known = id && (!isPreviewSession(id) || preview?.session.id === id);
      const state = known ? await updateExam(context, id!, {}) : null;
      return { exam: content.exam, state };
    },
    [requested],
  );

  if (examId !== context.examId) {
    return (
      <EmptyState
        headingLevel="h1"
        title="別の資格を選択中です"
        description={`この画面は ${codeFor(examId)} の模試です。`}
        action={
          <>
            <Button variant="primary" onClick={() => switchExam(examId)}>
              {codeFor(examId)}に切り替える
            </Button>
            <Link to="/exams" className={buttonStyles()}>
              模試一覧へ
            </Link>
          </>
        }
      />
    );
  }
  if (!data) return <LoadState error={error} onRetry={reload} />;
  if (!data.state) {
    return (
      <EmptyState
        headingLevel="h1"
        title="受験中の模試はありません"
        action={
          <Link to="/exams" className={buttonStyles({ variant: 'primary' })}>
            模試一覧へ
          </Link>
        }
      />
    );
  }
  return (
    <Runner
      key={data.state.session.id}
      context={context}
      exam={data.exam}
      initial={data.state.session}
    />
  );
}

function Runner({
  context,
  exam,
  initial,
}: {
  context: LearningContext;
  exam: ExamConfig;
  initial: MockExamSession;
}) {
  const navigate = useNavigate();
  const [session, setSession] = useState(initial);
  const [index, setIndex] = useState(() => {
    const first = initial.items.findIndex(({ question }) => !initial.answers[question.id]?.length);
    return Math.max(0, first);
  });
  const [confirming, setConfirming] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [failure, setFailure] = useState<'save' | 'submit' | null>(null);
  const [retrySubmit, setRetrySubmit] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [saver] = useState(() => createMockSessionSaver(context, initial));
  const submitting = useRef(false);
  const done = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const now = useNow();
  const preview = isPreviewSession(session.id);
  const id = session.id;

  const finishedTo = useCallback(() => {
    done.current = true;
    navigate(`/exams/${context.examId}/result?session=${id}`, { replace: true });
  }, [context.examId, id, navigate]);

  /** 操作は順番に保存する。画面の回答は先に更新する。 */
  const save = useCallback(
    async (change: MockUpdate, applyEdit?: () => void, now = Date.now()) => {
      if (done.current || submitting.current) return;
      const submit = change.submit || !saver.canEdit(now);
      if (submit) {
        submitting.current = true;
        setSubmitBusy(true);
        setConfirming(false);
      } else {
        applyEdit?.();
      }
      const outcome = await saver.save(change, now);
      if (submit) {
        submitting.current = false;
        setSubmitBusy(false);
      }
      if (done.current) return;
      if (outcome.status === 'failed') {
        console.error(outcome.error);
        setFailure(outcome.phase);
        if (outcome.submitting) setRetrySubmit(true);
      } else if (outcome.status === 'submitted') {
        setFailure(null);
        setRetrySubmit(false);
        finishedTo();
      } else {
        setFailure(null);
      }
    },
    [finishedTo, saver],
  );

  useEffect(() => {
    if (initial.submittedAt !== null) finishedTo();
  }, [initial.submittedAt, finishedTo]);

  useEffect(() => {
    const onVisibility = () => void save({ studyEvent: document.hidden ? 'hidden' : 'visible' });
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [save]);

  const remaining = Math.max(0, session.endsAt - Math.max(now, session.lastObservedAt));
  const expired = remaining === 0;
  useEffect(() => {
    if (!expired) return;
    const timeout = window.setTimeout(() => void save({ submit: true }), 0);
    return () => window.clearTimeout(timeout);
  }, [expired, save]);

  const item = session.items[index]!;
  const { question } = item;
  const selected = session.answers[question.id] ?? [];
  const flagged = session.flaggedIds.includes(question.id);
  const isAnswered = (questionId: string) => {
    const entry = session.items.find((value) => value.question.id === questionId)!;
    return session.answers[questionId]?.length === entry.question.requiredAnswers;
  };
  const unanswered = session.items
    .map((entry, at) => ({ entry, at }))
    .filter(({ entry }) => !isAnswered(entry.question.id));
  const answeredCount = session.items.length - unanswered.length;

  const select = (optionIds: string[]) => {
    void save({ answer: { questionId: question.id, optionIds } }, () => {
      setSession((current) => ({
        ...current,
        answers: { ...current.answers, [question.id]: optionIds },
      }));
    });
  };
  const toggleFlag = () => {
    void save({ flag: { questionId: question.id, value: !flagged } }, () => {
      setSession((current) => ({
        ...current,
        flaggedIds: flagged
          ? current.flaggedIds.filter((value) => value !== question.id)
          : [...current.flaggedIds, question.id],
      }));
    });
  };
  const go = (target: number) => {
    if (target < 0 || target >= session.items.length) return;
    setIndex(target);
    setGridOpen(false);
    void save({ studyEvent: 'activity' });
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  };

  useQuizShortcuts({
    choose: (at) => {
      const optionId = item.optionOrder[at];
      if (optionId) select(toggleSelection(question, selected, optionId));
    },
    confirm: () => go(index + 1),
    previous: () => go(index - 1),
    next: () => go(index + 1),
    flag: toggleFlag,
  });

  const navigator = (
    <div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2">
        {session.items.map((entry, at) => {
          const answered = isAnswered(entry.question.id);
          const review = session.flaggedIds.includes(entry.question.id);
          return (
            <li key={entry.question.id}>
              <button
                type="button"
                onClick={() => go(at)}
                aria-current={at === index ? 'step' : undefined}
                aria-label={`問題${at + 1}、${answered ? '回答済み' : '未回答'}${review ? '、見直し' : ''}`}
                className={cn(
                  'transition-press tnum relative flex min-h-11 w-full items-center justify-center rounded-sm border font-mono text-sm',
                  answered
                    ? 'border-solid bg-solid text-on-solid'
                    : 'border-dashed border-line-strong',
                  at === index && 'outline-2 outline-offset-2 outline-accent',
                )}
              >
                {at + 1}
                {review && (
                  <Flag
                    aria-hidden
                    className="absolute -top-1 -right-1 size-4 rounded-full bg-warning-bg fill-current p-px text-warning-text"
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted">塗り: 回答済み。点線: 未回答。旗: 見直し。</p>
    </div>
  );
  const warning =
    remaining <= 60_000
      ? '残り1分を切りました'
      : remaining <= 600_000
        ? '残り10分を切りました'
        : '';

  return (
    <div className="flex flex-col gap-4 pb-20 lg:pb-0">
      <div className="sticky top-(--topbar-height) z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b bg-bg px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <h1 ref={headingRef} tabIndex={-1} className="tnum text-lg outline-none">
          問題 {index + 1} / {session.items.length}
        </h1>
        <p
          className={cn(
            'tnum font-mono text-lg font-semibold',
            remaining <= 600_000 && 'text-error-text',
          )}
        >
          <span className="mr-2 font-sans text-xs font-normal">
            {remaining <= 600_000 ? '残りわずか' : '残り時間'}
          </span>
          {formatClock(remaining)}
        </p>
        <p className="sr-only" role="status">
          {warning}
        </p>
      </div>
      {preview && <PreviewNotice />}
      {session.shortened && (
        <p className="text-sm text-muted">短縮模試（{session.items.length}問）です。</p>
      )}
      {(failure || retrySubmit) && (
        <StatusNotice
          tone="error"
          title={
            failure === 'save'
              ? '回答・見直しフラグを保存できませんでした'
              : '模試を提出できませんでした'
          }
          live
          action={
            <Button
              variant="primary"
              loading={submitBusy}
              onClick={() => void save(retrySubmit ? { submit: true } : {})}
            >
              {retrySubmit ? '提出を再試行' : '保存を再試行'}
            </Button>
          }
        >
          {failure === 'save' ? (
            <p>
              変更はこの画面に残っています。画面を開いたまま再試行してください。
              {retrySubmit && '変更を保存できしだい提出します。'}
            </p>
          ) : (
            <p>回答はこの端末に保存されています。保存容量やブラウザの設定を確認して再試行してください。</p>
          )}
        </StatusNotice>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-4">
          <QuestionMeta question={question} exam={exam} />
          <Button
            className="self-start"
            aria-pressed={flagged}
            aria-keyshortcuts="F"
            onClick={toggleFlag}
          >
            <Flag aria-hidden className={cn('size-4', flagged && 'fill-current text-warning')} />
            {flagged ? '見直しに追加済み' : '見直しに追加'}
          </Button>
          <QuestionView
            key={question.id}
            question={question}
            optionOrder={item.optionOrder}
            selected={selected}
            onSelect={select}
          />
          <div className="fixed inset-x-0 bottom-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t bg-surface px-4 py-2 lg:static lg:border-0 lg:bg-transparent lg:p-0">
            <Button onClick={() => go(index - 1)} disabled={index === 0} aria-label="前の問題">
              <ChevronLeft aria-hidden className="size-4" />
              <span className="hidden sm:inline">前へ</span>
            </Button>
            <Button onClick={() => setGridOpen(true)} className="xl:hidden">
              <Grid3x3 aria-hidden className="size-4" />
              一覧
            </Button>
            {index < session.items.length - 1 ? (
              <Button
                variant="primary"
                className="flex-1 lg:flex-none"
                onClick={() => go(index + 1)}
              >
                次へ
                <ChevronRight aria-hidden className="size-4" />
              </Button>
            ) : (
              <Button
                variant="primary"
                className="flex-1 lg:flex-none"
                onClick={() => setConfirming(true)}
              >
                確認して提出
              </Button>
            )}
          </div>
          <Button className="self-start" onClick={() => setConfirming(true)}>
            <Send aria-hidden className="size-4" />
            提出する
          </Button>
        </div>
        <aside aria-label="問題一覧" className="hidden xl:block">
          <h2 className="mb-2 text-base">
            問題一覧{' '}
            <span className="tnum text-sm font-normal text-muted">{answeredCount}問回答済み</span>
          </h2>
          {navigator}
        </aside>
      </div>
      <Dialog open={gridOpen} onOpenChange={setGridOpen}>
        <DialogContent
          title="問題一覧"
          description={`${answeredCount} / ${session.items.length}問回答済み`}
        >
          {navigator}
        </DialogContent>
      </Dialog>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title="模試を提出しますか"
          description="提出すると回答は変更できません。"
          footer={
            <>
              <DialogClose asChild>
                <Button>試験に戻る</Button>
              </DialogClose>
              <Button variant="primary" onClick={() => void save({ submit: true })}>
                提出する
              </Button>
            </>
          }
        >
          <p className="text-sm">
            未回答 {unanswered.length}問（不正解として採点します）。見直し{' '}
            {session.flaggedIds.length}問。
          </p>
          {unanswered.length > 0 && (
            <ul aria-label="未回答の問題" className="mt-3 flex flex-wrap gap-2">
              {unanswered.map(({ entry, at }) => (
                <li key={entry.question.id}>
                  <Button
                    size="sm"
                    onClick={() => {
                      setConfirming(false);
                      go(at);
                    }}
                  >
                    問{at + 1}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
