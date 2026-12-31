import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { timeZone } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { completeMilestone } from '@/repositories/study';
import type { LearningContext } from '@/types/context';
import type { MiniLesson } from '@/types/content';
import {
  DIFFICULTY_LABELS,
  domainNameFor,
  loadLessonContent,
  type LessonContent,
} from './catalog';
import { LessonDiagram } from './lesson-diagram';

export default function LessonDetailPage() {
  const params = useParams();
  const lessonId = params.lessonId ?? '';
  const { context, data, error, reload } = useLearningData(loadLessonContent, [lessonId]);

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const verified = data.verified.find((item) => item.id === lessonId);
  const preview = data.preview.find((item) => item.id === lessonId);
  const lesson = verified ?? preview;
  const isPreview = !verified && !!preview;

  if (!lesson) {
    return (
      <EmptyState
        headingLevel="h1"
        icon={GraduationCap}
        title="ミニレッスンが見つかりません"
        description="指定されたレッスンは現在利用できません。一覧から選び直してください。"
        action={
          <Link to="/lessons" className={buttonStyles({ variant: 'primary' })}>
            ミニレッスン一覧へ戻る
          </Link>
        }
      />
    );
  }

  return (
    <LessonDetail
      key={lesson.id}
      lesson={lesson}
      content={data}
      context={context}
      isPreview={isPreview}
    />
  );
}

function LessonDetail({
  lesson,
  content,
  context,
  isPreview,
}: {
  lesson: MiniLesson;
  content: LessonContent;
  context: LearningContext;
  isPreview: boolean;
}) {
  const [completed, setCompleted] = useState(() =>
    content.completedLessonIds.includes(lesson.id),
  );
  const [completing, setCompleting] = useState(false);
  const [failure, setFailure] = useState('');
  const serviceMap = new Map(content.services.map((service) => [service.id, service]));

  const markCompleted = async () => {
    if (completed || completing || isPreview) return;
    setCompleting(true);
    setFailure('');
    try {
      await completeMilestone(context, {
        id: lesson.id,
        kind: 'lesson',
        now: Date.now(),
        timeZone,
      });
      setCompleted(true);
    } catch (cause) {
      console.error(cause);
      setFailure('読了状態を保存できませんでした。時間をおいてもう一度お試しください。');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <>
      <nav aria-label="パンくず" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link
          to="/lessons"
          className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
        >
          ミニレッスン
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
        <span aria-current="page" className="min-w-0">
          {lesson.title}
        </span>
      </nav>

      <PageHeader
        title={lesson.title}
        description={lesson.summary[0]}
        meta={
          <>
            <Badge tone="neutral">{domainNameFor(content.exam, lesson.domain)}</Badge>
            <Badge tone="neutral">
              {DIFFICULTY_LABELS[lesson.difficulty] ?? lesson.difficulty}
            </Badge>
            <span className="tnum font-mono text-sm text-muted">
              約 {lesson.estimatedMinutes} 分
            </span>
            {completed && (
              <Badge tone="success">
                <Check aria-hidden className="size-4" />
                読了済み
              </Badge>
            )}
            {isPreview && <Badge tone="warning">技術監修前</Badge>}
          </>
        }
        actions={
          <>
            <Button
              variant="primary"
              loading={completing}
              disabled={completed || isPreview}
              onClick={() => void markCompleted()}
            >
              <Check aria-hidden className="size-4" />
              {completed ? '読了済み' : '読了にする'}
            </Button>
            <Link to="/lessons" className={buttonStyles()}>
              <ArrowLeft aria-hidden className="size-4" />
              一覧へ戻る
            </Link>
          </>
        }
      />

      {isPreview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいないレッスンです。読了状態は記録されません。
        </StatusNotice>
      )}
      {failure && (
        <StatusNotice tone="error" title="保存できませんでした" live>
          {failure}
        </StatusNotice>
      )}

      <Panel title="学習目標">
        <ul className="list-disc space-y-1 pl-6 text-sm">
          {lesson.objectives.map((objective) => (
            <li key={objective} className="max-w-[40em]">
              {objective}
            </li>
          ))}
        </ul>
      </Panel>

      {lesson.diagram && (
        <Panel title={lesson.diagram.title}>
          <figure className="flex flex-col gap-3">
            <LessonDiagram diagram={lesson.diagram} />
            <figcaption className="text-xs text-muted">{lesson.diagram.title}</figcaption>
            <details className="rounded-sm border bg-surface">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold">
                図のテキスト説明を読む
              </summary>
              <p className="border-t px-3 py-2 text-sm text-muted">{lesson.diagram.altText}</p>
            </details>
          </figure>
        </Panel>
      )}

      <div className="flex flex-col gap-6">
        {lesson.sections.map((section, index) => (
          <section key={`${section.heading}-${index}`} className="flex flex-col gap-3">
            <h2 className="text-xl">{section.heading}</h2>
            <p className="max-w-[40em] whitespace-pre-line text-base">{section.body}</p>
            {section.glossary && section.glossary.length > 0 && (
              <aside className="rounded-sm border bg-subtle p-3">
                <h3 className="text-sm font-semibold">用語の補足</h3>
                <dl className="mt-2 flex flex-col gap-2 text-sm">
                  {section.glossary.map((entry) => (
                    <div key={entry.term}>
                      <dt className="font-semibold">{entry.term}</dt>
                      <dd className="max-w-[40em] text-muted">{entry.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </aside>
            )}
          </section>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="利用シーン">
          <ul className="list-disc space-y-1 pl-6 text-sm">
            {lesson.useCases.map((useCase) => (
              <li key={useCase} className="max-w-[40em]">
                {useCase}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="類似サービスとの違い">
          <ul className="flex flex-col gap-2 text-sm">
            {lesson.similarServiceNotes.map((note) => (
              <li key={note} className="max-w-[40em]">
                {note}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="試験での着眼点">
        <ul className="list-disc space-y-1 pl-6 text-sm">
          {lesson.examTips.map((tip) => (
            <li key={tip} className="max-w-[40em]">
              {tip}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="理解度チェック">
        <LessonCheck questions={lesson.checkQuestions} />
      </Panel>

      <Panel title="まとめ">
        <ul className="list-disc space-y-1 pl-6 text-sm">
          {lesson.summary.map((item) => (
            <li key={item} className="max-w-[40em]">
              {item}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="関連するサービス">
          {lesson.relatedServices.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {lesson.relatedServices.map((id) => {
                const service = serviceMap.get(id);
                return (
                  <li key={id}>
                    <Link
                      to={`/services/${id}`}
                      className="transition-press flex min-h-11 items-center justify-between gap-2 text-sm hover:text-accent"
                    >
                      <span className="min-w-0">{service ? service.shortName : id}</span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">関連するサービスは登録されていません。</p>
          )}
          <Link to="/services" className={buttonStyles({ className: 'mt-4' })}>
            <BookOpen aria-hidden className="size-4" />
            サービス図鑑を見る
          </Link>
        </Panel>

        <Panel title="公式ドキュメント">
          <ul className="flex flex-col gap-2">
            {lesson.references.map((reference) => (
              <li key={reference.url}>
                <a
                  href={reference.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 text-sm text-accent underline-offset-2 hover:text-accent-hover hover:underline"
                >
                  <ExternalLink aria-hidden className="size-4 shrink-0" />
                  <span className="min-w-0">{reference.title}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            外部サイトへのリンクです。新しいタブで開きます。オフライン環境では開けません。
          </p>
          <p className="tnum mt-2 font-mono text-xs text-muted">
            更新日: {lesson.lastVerifiedAt ?? '技術監修前'} / バージョン {lesson.version}
          </p>
        </Panel>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link to="/lessons" className={buttonStyles()}>
          ほかのレッスンを見る
        </Link>
        <Link to="/roadmap" className={buttonStyles()}>
          学習ロードマップで確認する
        </Link>
        <Link to="/diagrams" className={buttonStyles()}>
          構成図問題に挑戦する
        </Link>
      </div>
    </>
  );
}

function LessonCheck({ questions }: { questions: MiniLesson['checkQuestions'] }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);

  if (questions.length === 0) {
    return <p className="text-sm text-muted">確認問題はありません。</p>;
  }

  if (finished) {
    const correctCount = results.filter(Boolean).length;
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="tnum text-base font-semibold">
          {questions.length} 問中 {correctCount} 問正解
        </p>
        <p className="text-sm text-muted">
          間違えた問題は、上の本文と用語の補足に戻って確認してください。
        </p>
        <div>
          <Button
            onClick={() => {
              setIndex(0);
              setSelected(null);
              setResults([]);
              setFinished(false);
            }}
          >
            <RotateCcw aria-hidden className="size-4" />
            もう一度挑戦する
          </Button>
        </div>
      </div>
    );
  }

  const question = questions[index];
  if (!question) return null;
  const answered = selected !== null;
  const correct = selected === question.correctAnswer;
  const correctOption = question.options.find((option) => option.id === question.correctAnswer);
  const choose = (id: string) => {
    if (answered) return;
    setSelected(id);
    setResults((current) => {
      const next = [...current];
      next[index] = id === question.correctAnswer;
      return next;
    });
  };
  const next = () => {
    if (index < questions.length - 1) {
      setIndex(index + 1);
      setSelected(null);
    } else {
      setFinished(true);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="tnum font-mono text-sm text-muted">
        理解度チェック {index + 1} / {questions.length}
      </p>
      <p className="max-w-[40em] text-base font-semibold">{question.question}</p>
      <div role="group" aria-label="選択肢" className="flex flex-col gap-2">
        {question.options.map((option) => {
          const isCorrectOption = answered && option.id === question.correctAnswer;
          const isWrongSelection =
            answered && option.id === selected && option.id !== question.correctAnswer;
          return (
            <button
              key={option.id}
              type="button"
              disabled={answered}
              aria-pressed={option.id === selected}
              onClick={() => choose(option.id)}
              className={cn(
                'transition-press flex min-h-11 w-full items-start gap-3 rounded-sm border px-3 py-2 text-left text-sm',
                !answered && 'border-line-strong bg-surface hover:bg-subtle active:translate-y-px',
                isCorrectOption && 'border-success bg-success-bg text-success-text',
                isWrongSelection && 'border-error bg-error-bg text-error-text',
                answered &&
                  !isCorrectOption &&
                  !isWrongSelection &&
                  'border-line bg-surface opacity-70',
              )}
            >
              <span className="tnum mt-0.5 font-mono text-xs text-muted">
                {option.id.toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">{option.text}</span>
              {isCorrectOption && (
                <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-success-text">
                  <CheckCircle2 aria-hidden className="size-4" />
                  正解
                </span>
              )}
              {isWrongSelection && (
                <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-error-text">
                  <XCircle aria-hidden className="size-4" />
                  不正解
                </span>
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div role="status" className="flex flex-col gap-3">
          <StatusNotice tone={correct ? 'success' : 'error'} title={correct ? '正解です' : '不正解です'}>
            {!correct && correctOption && <p>正解: {correctOption.text}</p>}
            <p>{question.explanation}</p>
          </StatusNotice>
          <div>
            <Button variant="primary" onClick={next}>
              {index < questions.length - 1 ? '次の問題へ' : '結果を見る'}
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
