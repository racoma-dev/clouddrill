import { Bookmark, ChevronLeft, ChevronRight, Flag, NotebookPen, Pause } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { SelfRating, type SelfRatingValue } from '@/components/shared/self-rating';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ratings } from '@/domain/repetition';
import { calculateStudyTime } from '@/domain/scheduling';
import { timeZone } from '@/app/learning';
import { isCurrentContext } from '@/stores/learning-context';
import type { LearningContext } from '@/types/context';
import { loadStudyContent, readStudyRecords, saveNote, setBookmark } from './content';
import { formatClock } from './format';
import {
  answerItem,
  commitAnswer,
  countUnsavedAnswers,
  finishSession,
  loadSession,
  SessionFinishError,
  storeSession,
  updateItem,
  type PracticeSession,
} from './practice';
import { PreviewNotice } from './preview-notice';
import { Explanation, QuestionMeta, QuestionView, toggleSelection } from './question-view';
import { useQuizShortcuts } from './shortcuts';
import { useNow } from './use-now';

type Loaded = {
  content: Awaited<ReturnType<typeof loadStudyContent>>;
  records: Awaited<ReturnType<typeof readStudyRecords>>;
};

export default function PracticeSessionPage() {
  const { context, data, error, reload } = useLearningData<Loaded>(async (context) => {
    const [content, records] = await Promise.all([
      loadStudyContent(context),
      readStudyRecords(context),
    ]);
    return { content, records };
  });
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const session = loadSession(context);
  if (!session || session.finishedAt) {
    return (
      <EmptyState
        headingLevel="h1"
        title="進行中の演習はありません"
        description="出題条件を選んで始めてください。"
        action={
          <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
            演習を設定する
          </Link>
        }
      />
    );
  }
  return <Runner key={session.id} context={context} data={data} initial={session} />;
}

function Runner({
  context,
  data,
  initial,
}: {
  context: LearningContext;
  data: Loaded;
  initial: PracticeSession;
}) {
  const navigate = useNavigate();
  const [session, setSession] = useState(initial);
  const [bookmarks, setBookmarks] = useState(
    () => new Set(data.records.bookmarks.map((row) => row.questionId)),
  );
  const [notes, setNotes] = useState(
    () => new Map(data.records.notes.map((row) => [row.questionId, row.body])),
  );
  const [noteOpen, setNoteOpen] = useState(false);
  const [failure, setFailure] = useState('');
  const [finishFailure, setFinishFailure] = useState<{ message: string; unsaved: number } | null>(
    null,
  );
  const [finishing, setFinishing] = useState(false);
  const latest = useRef(session);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const now = useNow();

  const index = Math.min(session.index, session.items.length - 1);
  const item = session.items[index]!;
  const { question } = item;
  const revealed = !!item.answer && session.feedback === 'instant';
  const locked = !!item.answer;
  const elapsed = calculateStudyTime(session.events, now, timeZone).durationMs;
  const remaining = session.endsAt === null ? null : session.endsAt - now;
  const last = index === session.items.length - 1;

  const apply = useCallback(
    (change: (current: PracticeSession) => PracticeSession) => {
      const next = change(latest.current);
      latest.current = next;
      setSession(next);
      if (!storeSession(context, next))
        setFailure('途中経過を保存できません。保存容量を確認してください。');
      return next;
    },
    [context],
  );
  const activity = (current: PracticeSession): PracticeSession => ({
    ...current,
    events: [...current.events, { kind: 'activity', at: Date.now() }],
  });

  const save = useCallback(
    async (at: number) => {
      try {
        const saved = await commitAnswer(context, latest.current, at);
        const answer = saved.items[at]?.answer;
        if (answer) apply((current) => updateItem(current, at, { answer }));
      } catch (error) {
        console.error(error);
        if (isCurrentContext(context)) setFailure('回答を学習記録に保存できませんでした。');
      }
    },
    [apply, context],
  );

  useEffect(() => {
    const onVisibility = () =>
      apply((current) => ({
        ...current,
        events: [
          ...current.events,
          { kind: document.hidden ? 'hidden' : 'visible', at: Date.now() },
        ],
      }));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      // 画面を離れる前に、自己評価を付けていない回答も保存する。
      latest.current.items.forEach((_, at) => {
        const answer = latest.current.items[at]?.answer;
        if (answer && !answer.saved && isCurrentContext(context)) void save(at);
      });
    };
  }, [apply, context, save]);

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    setFinishFailure(null);
    try {
      const done = await finishSession(context, latest.current);
      latest.current = done;
      storeSession(context, done);
      navigate(`/practice/result?session=${done.id}`, { replace: true });
    } catch (error) {
      console.error(error);
      const unsaved =
        error instanceof SessionFinishError ? error.unsavedCount : countUnsavedAnswers(latest.current);
      const detail = error instanceof Error ? error.message : 'もう一度お試しください。';
      setFinishFailure({ message: detail, unsaved });
      setFinishing(false);
      // セッションは破棄せず保存したまま、再試行できるようにする。
      storeSession(context, latest.current);
    }
  };

  const expired = remaining !== null && remaining <= 0;
  useEffect(() => {
    if (!expired) return;
    const id = window.setTimeout(() => void finish());
    return () => window.clearTimeout(id);
    // 時間切れになった時点で1回だけ終了する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired]);

  const go = (target: number) => {
    if (target < 0 || target >= session.items.length) return;
    if (item.answer && !item.answer.saved) void save(index);
    apply((current) => activity({ ...current, index: target }));
    setNoteOpen(false);
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  };
  const select = (selected: string[]) => {
    if (locked) return;
    apply((current) => activity(updateItem(current, index, { selected })));
  };
  const answer = () => {
    if (locked || item.selected.length !== question.requiredAnswers) return;
    apply((current) => activity(answerItem(current, index, Date.now())));
    if (session.feedback === 'end') void save(index);
  };
  const confirm = () => {
    if (!locked && item.selected.length === question.requiredAnswers) {
      answer();
      if (session.feedback === 'end' && !last) go(index + 1);
    } else if (locked) {
      if (last) void finish();
      else go(index + 1);
    }
  };
  const rate = (value: SelfRatingValue) => {
    if (!item.answer || item.answer.saved || item.answer.rating) return;
    apply((current) =>
      activity(
        updateItem(current, index, { answer: { ...item.answer!, rating: ratings[value - 1]! } }),
      ),
    );
    void save(index);
  };
  const toggleBookmark = async () => {
    if (session.preview) return;
    const value = !bookmarks.has(question.id);
    try {
      await setBookmark(context, question.id, value);
      setBookmarks((current) => {
        const next = new Set(current);
        if (value) next.add(question.id);
        else next.delete(question.id);
        return next;
      });
    } catch (error) {
      console.error(error);
      setFailure('ブックマークを保存できませんでした。');
    }
  };
  const toggleFlag = () =>
    apply((current) => activity(updateItem(current, index, { flagged: !item.flagged })));
  const openNote = () => {
    if (session.preview) return;
    setNoteOpen(true);
    requestAnimationFrame(() => noteRef.current?.focus());
  };
  const persistNote = async (body: string) => {
    try {
      await saveNote(context, question.id, body);
    } catch (error) {
      console.error(error);
      setFailure('メモを保存できませんでした。');
    }
  };
  const pause = () => {
    apply((current) => ({
      ...current,
      events: [
        ...current.events,
        { kind: 'hidden', at: Date.now() },
        { kind: 'visible', at: Date.now() },
      ],
    }));
    navigate('/practice');
  };

  useQuizShortcuts({
    choose: (at) => {
      const id = item.optionOrder[at];
      if (id) select(toggleSelection(question, item.selected, id));
    },
    confirm,
    previous: () => go(index - 1),
    next: () => go(index + 1),
    bookmark: () => void toggleBookmark(),
    note: openNote,
    flag: toggleFlag,
    escape: () => (noteOpen ? setNoteOpen(false) : pause()),
  });

  const rating = item.answer?.rating;
  const correct = item.answer?.snapshot.correct;
  const answeredCount = session.items.filter((entry) => entry.answer).length;

  return (
    <div className="flex flex-col gap-4 pb-20 lg:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="tnum text-xl outline-none">
          問題 {index + 1} / {session.items.length}
          <span className="ml-2 text-sm font-normal text-muted">{session.title}</span>
        </h1>
        <div className="flex items-center gap-2">
          <span className="tnum font-mono text-sm">
            {remaining === null ? (
              <>
                <span className="sr-only">経過時間</span>
                {formatClock(elapsed)}
              </>
            ) : (
              <span className={cn(remaining < 60_000 && 'font-semibold text-error-text')}>
                残り {formatClock(remaining)}
              </span>
            )}
          </span>
          <Button variant="ghost" onClick={pause}>
            <Pause aria-hidden className="size-4" />
            中断
          </Button>
        </div>
      </div>
      <Progress value={answeredCount} max={session.items.length} label="回答済みの割合" />
      {session.preview && <PreviewNotice />}
      {failure && <StatusNotice tone="error" title={failure} live />}
      {finishFailure && (
        <StatusNotice
          tone="error"
          title={`結果を保存できませんでした（未保存 ${finishFailure.unsaved} 件）`}
          live
          action={
            <Button variant="primary" loading={finishing} onClick={() => void finish()}>
              再試行
            </Button>
          }
        >
          <p className="break-words">{finishFailure.message}</p>
          <p className="mt-1">
            回答とセッションは破棄していません。保存容量や接続を確認してから再試行してください。
          </p>
        </StatusNotice>
      )}
      <QuestionMeta question={question} exam={data.content.exam} />
      <div className="flex flex-wrap gap-2">
        {!session.preview && (
          <>
            <Button
              aria-pressed={bookmarks.has(question.id)}
              aria-keyshortcuts="B"
              onClick={() => void toggleBookmark()}
            >
              <Bookmark
                aria-hidden
                className={cn('size-4', bookmarks.has(question.id) && 'fill-current text-accent')}
              />
              {bookmarks.has(question.id) ? 'ブックマーク済み' : 'ブックマーク'}
            </Button>
            <Button
              aria-expanded={noteOpen}
              aria-keyshortcuts="N"
              onClick={() => (noteOpen ? setNoteOpen(false) : openNote())}
            >
              <NotebookPen aria-hidden className="size-4" />
              {notes.get(question.id) ? 'メモあり' : 'メモ'}
            </Button>
          </>
        )}
        <Button aria-pressed={item.flagged} aria-keyshortcuts="F" onClick={toggleFlag}>
          <Flag aria-hidden className={cn('size-4', item.flagged && 'fill-current text-warning')} />
          {item.flagged ? '後で確認に追加済み' : '後で確認'}
        </Button>
      </div>
      {noteOpen && (
        <div className="anim-page">
          <Field label="この問題のメモ" hint="入力欄を離れると、この端末に保存します。">
            {(control) => (
              <Textarea
                {...control}
                ref={noteRef}
                key={question.id}
                value={notes.get(question.id) ?? ''}
                onChange={(event) =>
                  setNotes((current) => new Map(current).set(question.id, event.target.value))
                }
                onBlur={(event) => void persistNote(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !event.nativeEvent.isComposing) setNoteOpen(false);
                }}
              />
            )}
          </Field>
        </div>
      )}
      <QuestionView
        key={question.id}
        question={question}
        optionOrder={item.optionOrder}
        selected={item.selected}
        revealed={revealed}
        onSelect={locked ? undefined : select}
      />
      <div role="status">
        {revealed && (
          <StatusNotice
            tone={correct ? 'success' : 'error'}
            title={correct ? '正解です' : '不正解です'}
          >
            あなたの回答: {numbers(item.optionOrder, item.selected)}。正解:{' '}
            {numbers(item.optionOrder, question.correctAnswers)}
          </StatusNotice>
        )}
        {locked && !revealed && (
          <p className="text-sm text-muted">回答を記録しました。解説は終了後に確認できます。</p>
        )}
      </div>
      {revealed && (
        <div className="anim-page flex flex-col gap-4">
          {!session.preview && (
            <section className="flex flex-col gap-2">
              <h2 className="text-base">理解度を記録する</h2>
              <SelfRating
                value={rating ? ((ratings.indexOf(rating) + 1) as SelfRatingValue) : undefined}
                onChange={rate}
              />
              <p className="text-xs text-muted">
                {rating
                  ? '次の復習日に反映しました。'
                  : item.answer?.saved
                    ? 'この回答は評価なしで記録済みです。'
                    : '評価すると次の復習日を調整します。評価せず次へ進むこともできます。'}
              </p>
            </section>
          )}
          <Explanation question={question} services={data.content.all.services} />
          {notes.get(question.id) && !noteOpen && (
            <section className="text-sm">
              <h3 className="text-base">自分のメモ</h3>
              <p className="max-w-[40em] whitespace-pre-wrap">{notes.get(question.id)}</p>
            </section>
          )}
        </div>
      )}
      <div className="fixed inset-x-0 bottom-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t bg-surface px-4 py-2 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <Button onClick={() => go(index - 1)} disabled={index === 0} aria-label="前の問題">
          <ChevronLeft aria-hidden className="size-4" />
          <span className="hidden sm:inline">前へ</span>
        </Button>
        {!locked ? (
          <>
            <Button
              variant="primary"
              className="flex-1 lg:flex-none"
              disabled={item.selected.length !== question.requiredAnswers}
              onClick={answer}
            >
              回答を確定
            </Button>
            <Button onClick={() => (last ? void finish() : go(index + 1))} loading={finishing}>
              {last ? '終了' : 'スキップ'}
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            className="flex-1 lg:flex-none"
            loading={finishing}
            onClick={() => (last ? void finish() : go(index + 1))}
          >
            {last ? '結果を見る' : '次の問題'}
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        )}
      </div>
      {!last && (
        <Button variant="ghost" className="self-start" onClick={() => void finish()}>
          ここで演習を終了する
        </Button>
      )}
      <p className="hidden text-xs text-muted lg:block">
        キー操作: <kbd>1</kbd>〜<kbd>6</kbd> 選択、<kbd>Enter</kbd> 確定と次へ、<kbd>←</kbd>
        <kbd>→</kbd> 移動、<kbd>B</kbd> ブックマーク、<kbd>N</kbd> メモ、<kbd>F</kbd> 後で確認、
        <kbd>Esc</kbd> 中断
      </p>
    </div>
  );
}

function numbers(order: readonly string[], ids: readonly string[]) {
  return ids
    .map((id) => order.indexOf(id) + 1)
    .sort()
    .join('、');
}
