import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronRight,
  ExternalLink,
  NotebookPen,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { toast } from '@/components/ui/toast-store';
import { learningTransaction } from '@/repositories/database';
import { shuffleOptions } from '@/domain/scoring';
import type { LearningContext } from '@/types/context';
import type { Question } from '@/types/content';
import { formatDateTime, formatPercent } from '@/features/quiz/format';
import { loadStudyContent, readStudyRecords, saveNote, setBookmark } from '@/features/quiz/content';
import { createSession, DIFFICULTY_LABELS, storeSession } from '@/features/quiz/practice';
import { Explanation, QuestionView } from '@/features/quiz/question-view';
import { startPracticeNow } from '@/features/review/session';

export function questionSeed(questionId: string) {
  let hash = 0;
  for (const char of questionId) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash || 1;
}

export function optionOrderForQuestion(question: Question) {
  return shuffleOptions(question, questionSeed(question.id)).map((option) => option.id);
}

function loadQuestionDetail(context: LearningContext, questionId: string) {
  return Promise.all([
    loadStudyContent(context),
    readStudyRecords(context),
    learningTransaction(context, 'r', ['answerHistories'], (db) =>
      db.rows('answerHistories').where('[examId+questionId]').equals([context.examId, questionId]).toArray(),
    ),
  ]).then(([content, records, history]) => ({ content, records, history }));
}

export default function QuestionDetailPage() {
  const { questionId = '' } = useParams();
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(
    (ctx) => loadQuestionDetail(ctx, questionId),
    [questionId],
  );
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const verified = data.content.verified.questions.find((item) => item.id === questionId);
  const preview = data.content.preview.questions.find((item) => item.id === questionId);
  const question = verified ?? preview;
  if (!question) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={BookOpen}
        title="問題が見つかりません"
        description="指定された問題は現在利用できません（アーカイブまたは準備中）。問題一覧から選び直してください。"
        action={
          <Link to="/questions" className={buttonStyles({ variant: 'primary' })}>
            問題一覧へ戻る
          </Link>
        }
      />
    );
  }
  return (
    <QuestionDetailView
      key={`${context.mode}:${context.examId}:${question.id}`}
      context={context}
      data={data}
      questionId={question.id}
      isPreview={!verified}
      onBack={() => navigate('/questions')}
    />
  );
}

function QuestionDetailView({
  context,
  data,
  questionId,
  isPreview,
  onBack,
}: {
  context: LearningContext;
  data: Awaited<ReturnType<typeof loadQuestionDetail>>;
  questionId: string;
  isPreview: boolean;
  onBack: () => void;
}) {
  const navigate = useNavigate();
  const { content, records, history } = data;
  const question = content.verified.questions.find((item) => item.id === questionId) ??
    content.preview.questions.find((item) => item.id === questionId)!;
  const domain = content.exam.domains.find((item) => item.id === question.domain);
  const progress = records.progress.find((row) => row.questionId === questionId);
  const [selected, setSelected] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [bookmarked, setBookmarked] = useState(() =>
    records.bookmarks.some((row) => row.questionId === questionId),
  );
  const [noteDraft, setNoteDraft] = useState(
    () => records.notes.find((row) => row.questionId === questionId)?.body ?? '',
  );
  const [noteBusy, setNoteBusy] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [startBusy, setStartBusy] = useState(false);

  const relatedServices = question.relatedServices
    .map((id) => content.all.services.find((service) => service.id === id))
    .filter((service): service is NonNullable<typeof service> => !!service);
  const relatedLessons = content.all.lessons
    .filter(
      (lesson) =>
        lesson.reviewStatus !== 'archived' &&
        lesson.reviewStatus !== 'needs_revision' &&
        (lesson.relatedServices.some((id) => question.relatedServices.includes(id)) ||
          (lesson.domain === question.domain && lesson.relatedServices.length === 0)),
    )
    .slice(0, 6);
  const sortedHistory = [...history].sort((a, b) => b.answeredAt - a.answeredAt);
  const optionOrder = optionOrderForQuestion(question);
  const correctOptionNumbers = question.correctAnswers
    .map((id) => optionOrder.indexOf(id) + 1)
    .filter((position) => position > 0)
    .sort((a, b) => a - b);
  const selectedCorrect =
    selected.length === question.correctAnswers.length &&
    question.correctAnswers.every((id) => selected.includes(id));

  const startQuestion = async () => {
    setStartBusy(true);
    try {
      if (isPreview) {
        const session = createSession({
          examId: context.examId,
          questions: [question],
          title: '問題の確認（技術監修前）',
          preview: true,
          feedback: 'instant',
        });
        if (!storeSession(context, session)) throw new Error('storage');
      } else {
        await startPracticeNow(context, [question], { title: '問題の解き直し' });
      }
      navigate('/practice/session');
    } catch (error) {
      console.error(error);
      toast({ title: '問題を開始できませんでした', tone: 'error' });
      setStartBusy(false);
    }
  };

  const toggleBookmark = async () => {
    if (isPreview || bookmarkBusy) return;
    const next = !bookmarked;
    setBookmarkBusy(true);
    try {
      await setBookmark(context, questionId, next);
      setBookmarked(next);
      toast({ title: next ? 'ブックマークしました' : 'ブックマークを解除しました' });
    } catch (error) {
      console.error(error);
      toast({ title: 'ブックマークを保存できませんでした', tone: 'error' });
    } finally {
      setBookmarkBusy(false);
    }
  };

  const persistNote = async () => {
    if (isPreview) return;
    setNoteBusy(true);
    try {
      await saveNote(context, questionId, noteDraft);
      toast({ title: noteDraft.trim() ? 'メモを保存しました' : 'メモを削除しました' });
    } catch (error) {
      console.error(error);
      toast({ title: 'メモを保存できませんでした', tone: 'error' });
    } finally {
      setNoteBusy(false);
    }
  };

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to="/questions" className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
          問題一覧
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0 font-mono">
          {question.id}
        </span>
      </nav>

      <PageHeader
        title="問題の詳細"
        description="選択して「解答を表示」を押すと、正誤と選択肢ごとの解説を確認できます。ここでの操作は学習記録に保存されません。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">{domain?.name ?? question.domain}</Badge>
            <Badge tone="neutral">難易度: {DIFFICULTY_LABELS[question.difficulty]}</Badge>
            <Badge tone="neutral">
              {question.type === 'single' ? '単一選択' : `複数選択（${question.requiredAnswers}つ）`}
            </Badge>
            {isPreview ? (
              <Badge tone="warning">技術監修前</Badge>
            ) : (
              <Badge tone="success">監修済み</Badge>
            )}
          </>
        }
        actions={
          <>
            <Button variant="primary" loading={startBusy} onClick={() => void startQuestion()}>
              <Play aria-hidden className="size-4" />
              この問題を解き直す
            </Button>
            <Button onClick={() => void toggleBookmark()} disabled={isPreview || bookmarkBusy} aria-pressed={bookmarked}>
              <Bookmark aria-hidden className={`size-4 ${bookmarked ? 'fill-current text-accent' : ''}`} />
              {bookmarked ? 'ブックマーク済み' : 'ブックマーク'}
            </Button>
            <Button onClick={onBack}>
              <ArrowLeft aria-hidden className="size-4" />
              一覧へ戻る
            </Button>
          </>
        }
      />

      {isPreview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいない問題です。ブックマークとメモの保存、および回答の記録はできません。
        </StatusNotice>
      )}

      <Panel title="問題">
        <QuestionView
          question={question}
          optionOrder={optionOrder}
          selected={selected}
          revealed={revealed}
          onSelect={revealed ? undefined : (next) => setSelected(next)}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!revealed ? (
            <Button variant="primary" onClick={() => setRevealed(true)}>
              解答を表示
            </Button>
          ) : (
            <Button
              onClick={() => {
                setSelected([]);
                setRevealed(false);
              }}
            >
              <RotateCcw aria-hidden className="size-4" />
              選択をやり直す
            </Button>
          )}
          {!revealed && selected.length > 0 && (
            <span className="text-xs text-muted">
              {selected.length}つ選択中。選択を変えてから解答を表示できます。
            </span>
          )}
        </div>
        {revealed && (
          <div className="mt-4 flex flex-col gap-4">
            {selected.length > 0 && (
              <StatusNotice
                tone={selectedCorrect ? 'success' : 'error'}
                title={selectedCorrect ? '正解です' : '不正解です'}
              >
                正解の選択肢は {correctOptionNumbers.join('、')} です。
              </StatusNotice>
            )}
            <Explanation question={question} services={content.all.services} />
          </div>
        )}
        {!revealed && (
          <p className="mt-4 text-xs text-muted">
            「解答を表示」を押すまで、正解と解説は表示されません。選択肢の順序は問題ごとに固定です。
          </p>
        )}
      </Panel>

      <Panel title="出典と教材情報">
        <div className="flex flex-col gap-4 text-sm">
          <p className="max-w-[40em]">
            {question.scenario && <span className="mb-2 block text-muted">{question.scenario}</span>}
            {question.question}
          </p>
          <p>
            この問題は CloudDrill
            が独自に作成したもので、AWS公式試験の問題・過去問ではありません。出典と更新日を確認してください。
          </p>
          <ul className="flex flex-col gap-2">
            {question.references.map((reference) => (
              <li key={reference.url}>
                <a
                  href={reference.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 text-accent underline underline-offset-2 hover:text-accent-hover"
                >
                  <ExternalLink aria-hidden className="size-4 shrink-0" />
                  <span className="min-w-0 break-all">{reference.title}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            外部サイトへのリンクです。オフラインでは開けません。
          </p>
          <div className="flex flex-wrap gap-2">
            {question.tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
          <p className="tnum font-mono text-xs text-muted">
            更新日: {question.lastVerifiedAt ?? '技術監修前'} / バージョン {question.version}
          </p>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="自分の回答履歴">
          {!progress && sortedHistory.length === 0 ? (
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted">この問題にはまだ回答していません。</p>
              <Link to="/practice" className={buttonStyles({ className: 'self-start' })}>
                問題演習へ
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              {progress && (
                <dl className="tnum grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
                  <div>
                    <dt className="font-sans text-muted">回答回数</dt>
                    <dd>{progress.attempts}回</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-muted">正解回数</dt>
                    <dd>{progress.correctCount}回</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-muted">正答率</dt>
                    <dd>{formatPercent(progress.correctCount / progress.attempts)}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-muted">直近の結果</dt>
                    <dd>{progress.lastCorrect ? '正解' : '不正解'}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-muted">直近の回答</dt>
                    <dd>{formatDateTime(progress.lastAnsweredAt)}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-muted">克服状況</dt>
                    <dd>{progress.mastered ? '克服' : '未克服'}</dd>
                  </div>
                </dl>
              )}
              {sortedHistory.length > 0 && (
                <details>
                  <summary className="min-h-11 py-2 text-accent">
                    回答履歴をすべて見る（{sortedHistory.length}件）
                  </summary>
                  <ul className="divide-y rounded-sm border">
                    {sortedHistory.slice(0, 30).map((row) => (
                      <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-2 text-xs">
                        <span className="tnum font-mono">{formatDateTime(row.answeredAt)}</span>
                        <Badge tone={row.snapshot.correct ? 'success' : 'error'}>
                          {row.snapshot.correct ? '正解' : '不正解'}
                        </Badge>
                        <span className="tnum font-mono text-muted">
                          回答 {row.snapshot.selectedAnswers.length} / 正解 {row.snapshot.correctAnswers.length}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/review/wrong?domain=${encodeURIComponent(question.domain)}`}
                  className={buttonStyles()}
                >
                  間違えた問題の復習へ
                </Link>
                <Link to="/review" className={buttonStyles()}>
                  復習キュー
                </Link>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="ブックマークとメモ">
          {isPreview ? (
            <p className="text-sm text-muted">
              技術監修前の問題はブックマークとメモを保存できません。監修後に利用できます。
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm">
                ブックマーク: <strong>{bookmarked ? '保存済み' : '未保存'}</strong>
              </p>
              <Field label="この問題のメモ" hint="保存すると、学習ノートや復習画面からも確認できます。">
                {(control) => (
                  <Textarea
                    {...control}
                    value={noteDraft}
                    onChange={(event) => setNoteDraft(event.target.value)}
                    placeholder="間違えた理由、覚え方、次に確認することを書けます。"
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" loading={noteBusy} onClick={() => void persistNote()}>
                  <NotebookPen aria-hidden className="size-4" />
                  メモを保存
                </Button>
                <Link
                  to={`/notes?question=${encodeURIComponent(question.id)}`}
                  className={buttonStyles()}
                >
                  学習ノートで編集
                </Link>
              </div>
            </div>
          )}
        </Panel>
      </div>

      {(relatedServices.length > 0 || relatedLessons.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="関連サービス">
            {relatedServices.length === 0 ? (
              <p className="text-sm text-muted">関連サービスは登録されていません。</p>
            ) : (
              <ul className="divide-y">
                {relatedServices.map((service) => (
                  <li key={service.id}>
                    <Link
                      to={`/services/${service.id}`}
                      className="transition-press flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-accent"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{service.shortName}</span>
                        <span className="block text-xs text-muted">{service.oneLiner}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="関連レッスン">
            {relatedLessons.length === 0 ? (
              <p className="text-sm text-muted">関連レッスンはまだありません。</p>
            ) : (
              <ul className="divide-y">
                {relatedLessons.map((lesson) => (
                  <li key={lesson.id}>
                    <Link
                      to={`/lessons/${lesson.id}`}
                      className="transition-press flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-accent"
                    >
                      <span className="min-w-0">{lesson.title}</span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
