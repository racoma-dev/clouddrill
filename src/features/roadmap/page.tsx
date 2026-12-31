import { BookOpen, Check, Circle, CircleDot, Play, RotateCcw } from 'lucide-react';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { Link } from 'react-router-dom';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { loadStudyContent, readStudyRecords } from '../quiz/content';
import { STATUS_LABELS, stageQuestions, stageStatus } from './status';

const statusView = {
  new: { icon: Circle, tone: 'neutral' },
  learning: { icon: CircleDot, tone: 'accent' },
  review: { icon: RotateCcw, tone: 'warning' },
  mastered: { icon: Check, tone: 'success' },
} as const;

export default function RoadmapPage() {
  const { data, error, reload } = useLearningData(async (context) => {
    const [content, records] = await Promise.all([
      loadStudyContent(context),
      readStudyRecords(context),
    ]);
    return { content, records, now: Date.now() };
  });
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, records } = data;
  const { exam } = content;
  const progress = new Map(records.progress.map((row) => [row.questionId, row]));
  const { now } = data;
  const dueIds = new Set(
    records.schedules.filter((row) => row.dueAt <= now).map((row) => row.questionId),
  );
  const stages = [...exam.roadmap].sort((a, b) => a.order - b.order);
  return (
    <>
      <PageHeader
        title="学習ロードマップ"
        description={`${stages.length}のステージです。順番どおりでなく、どこからでも始められます。`}
        meta={<span className="tnum font-mono text-sm text-muted">{exam.code}</span>}
      />
      <ol className="flex flex-col">
        {stages.map((stage) => {
          const questions = stageQuestions(stage, content.verified.questions);
          const lessons = content.all.lessons.filter(
            (lesson) => lesson.stageId === stage.id || stage.lessonIds.includes(lesson.id),
          );
          const verifiedLessons = lessons.filter((lesson) => lesson.reviewStatus === 'verified');
          const status = stageStatus({
            questions,
            target: stage.targetQuestions,
            progress,
            dueIds,
            completed: !!records.profile?.completedStageIds.includes(stage.id),
            lessonDone: lessons.some((lesson) =>
              records.profile?.completedLessonIds.includes(lesson.id),
            ),
          });
          const view = statusView[status];
          const domainQuery = stage.domainIds.map((id) => `domain=${id}`).join('&');
          return (
            <li key={stage.id} className="flex gap-3">
              <div aria-hidden className="flex flex-col items-center">
                <span className="tnum flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface font-mono text-sm">
                  {stage.order}
                </span>
                <span className="w-px flex-1 bg-line" />
              </div>
              <div className="min-w-0 flex-1 pb-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg">{stage.title}</h2>
                  <Badge tone={view.tone}>
                    <view.icon aria-hidden className="size-4" />
                    {STATUS_LABELS[status]}
                  </Badge>
                </div>
                <p className="max-w-[40em] text-sm text-pretty text-muted">{stage.description}</p>
                <p className="tnum text-xs text-muted">
                  監修済みの問題 {questions.length}問（目標{stage.targetQuestions}問）
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {verifiedLessons.map((lesson) => (
                    <Link
                      key={lesson.id}
                      to={`/lessons/${lesson.id}`}
                      className={buttonStyles({ className: 'whitespace-normal' })}
                    >
                      <BookOpen aria-hidden className="size-4 shrink-0" />
                      {lesson.title}
                    </Link>
                  ))}
                  <Link to={`/practice?mode=domain&${domainQuery}`} className={buttonStyles()}>
                    <Play aria-hidden className="size-4" />
                    分野の演習
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
