import { Check, CircleX, Minus, RotateCcw } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { evaluationLabel } from '@/domain/scoring';
import type { Question } from '@/types/content';
import { loadStudyContent } from '../quiz/content';
import { formatDuration, formatPercent } from '../quiz/format';
import { createSession, finishSession, loadSession, storeSession } from '../quiz/practice';
import { PreviewNotice } from '../quiz/preview-notice';
import { Explanation, QuestionView } from '../quiz/question-view';
import { ScoreDisclaimer } from './disclaimer';
import { isPreviewSession, readMockRecords, readPreview } from './store';

export default function MockResultPage() {
  const navigate = useNavigate();
  const { examId } = useParams();
  const sessionId = useSearchParams()[0].get('session') ?? '';
  const { context, data, error, reload } = useLearningData(
    async (context) => {
      const content = await loadStudyContent(context);
      const { results } = await readMockRecords(context);
      const preview = readPreview(context);
      const result = isPreviewSession(sessionId)
        ? preview?.session.id === sessionId
          ? preview.result
          : null
        : (results.find((row) => row.id === sessionId) ?? null);
      const previous = isPreviewSession(sessionId)
        ? null
        : results.find((row) => result && row.submittedAt < result.submittedAt);
      return { content, result, previous };
    },
    [sessionId],
  );
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, result, previous } = data;
  if (!result || result.examId !== examId) {
    return (
      <EmptyState
        headingLevel="h1"
        title="この結果は表示できません"
        description="資格やモードを切り替えた場合は、受験したときの状態に戻してください。"
        action={
          <Link to="/exams/history" className={buttonStyles({ variant: 'primary' })}>
            受験履歴へ
          </Link>
        }
      />
    );
  }
  const { exam } = content;
  const { summary } = result;
  const preview = isPreviewSession(result.id);
  const missed = result.items.filter(({ answer }) => !answer.correct);
  const unanswered = result.items.filter(({ answer }) => !answer.selectedAnswers.length).length;
  const incorrect = missed.length - unanswered;
  const correct = result.items.length - missed.length;
  const weak = exam.domains
    .filter((domain) => (summary.domains[domain.id]?.accuracy ?? 1) < 0.65)
    .map((domain) => domain.name);
  const diff =
    previous?.summary.accuracy != null && summary.accuracy != null
      ? Math.round((summary.accuracy - previous.summary.accuracy) * 100)
      : null;
  const current = new Map([...content.all.questions].map((question) => [question.id, question]));
  const review = async () => {
    const questions = missed.flatMap(({ answer }): Question[] => {
      const question = current.get(answer.questionId);
      if (!question) return [];
      return preview || question.reviewStatus === 'verified' ? [question] : [];
    });
    if (!questions.length) return;
    const unfinished = loadSession(context);
    if (unfinished && !unfinished.finishedAt) await finishSession(context, unfinished);
    storeSession(
      context,
      createSession({
        examId: context.examId,
        questions,
        title: '模試で間違えた問題',
        preview,
        feedback: 'instant',
      }),
    );
    navigate('/practice/session');
  };

  return (
    <>
      <PageHeader
        title="模擬試験の結果"
        description={`${evaluationLabel}（採点対象${summary.total}問）`}
        meta={<span className="tnum font-mono text-sm text-muted">{exam.code}</span>}
      />
      {preview && <PreviewNotice />}
      {result.timedOut && (
        <p className="text-sm font-semibold">制限時間になったため自動で提出しました。</p>
      )}
      {result.shortened && (
        <p className="text-sm">
          短縮模試（{result.items.length}問）の参考値です。公式の出題数とは異なります。
        </p>
      )}
      <MetricList className="sm:grid-cols-4">
        <MetricBlock
          label={`独自評価（採点対象${summary.total}問）`}
          value={formatPercent(summary.accuracy)}
          note={`${summary.correct} / ${summary.total}問正解`}
        />
        <MetricBlock label="正解（全問）" value={correct} unit="問" />
        <MetricBlock label="不正解" value={incorrect} unit="問" />
        <MetricBlock label="未回答" value={unanswered} unit="問" />
        <MetricBlock label="使用時間" value={formatDuration(result.durationMs)} />
        <MetricBlock
          label="1問あたりの平均"
          value={Math.round(result.durationMs / result.items.length / 1000)}
          unit="秒"
          note="使用時間を出題数で割った値"
        />
        <MetricBlock
          label="前回との差"
          value={diff === null ? '比較なし' : `${diff > 0 ? '+' : ''}${diff}`}
          unit={diff === null ? undefined : 'ポイント'}
        />
        <MetricBlock label="採点対象外" value={summary.unscored} unit="問" note="参考" />
      </MetricList>
      <ScoreDisclaimer code={exam.code} />
      <Panel title="分野別の正答率">
        <ul className="flex flex-col gap-4">
          {exam.domains.map((domain) => {
            const row = summary.domains[domain.id];
            return (
              <li key={domain.id}>
                <p className="flex flex-wrap justify-between gap-2 text-sm">
                  <span>{domain.name}</span>
                  <span className="tnum font-mono">
                    {row ? `${row.correct} / ${row.total}問` : '出題なし'}
                    {row && row.total < 5 && '（参考値）'}
                  </span>
                </p>
                {row && (
                  <Progress
                    value={row.correct}
                    max={row.total}
                    label={`${domain.name}の正答率`}
                    showValue
                  />
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-sm">
          {weak.length
            ? `正答率が65%未満の分野: ${weak.join('、')}`
            : '正答率が65%未満の分野はありません。'}
        </p>
      </Panel>
      <div className="flex flex-wrap gap-2">
        {missed.length > 0 && (
          <Button variant="primary" onClick={() => void review()}>
            <RotateCcw aria-hidden className="size-4" />
            間違えた問題を復習する
          </Button>
        )}
        <Link to="/exams" className={buttonStyles()}>
          もう一度受験する
        </Link>
        <Link to="/exams/history" className={buttonStyles()}>
          受験履歴
        </Link>
        <Link to="/" className={buttonStyles()}>
          ダッシュボード
        </Link>
      </div>
      <Panel title="全問の確認" bodyClassName="p-0 sm:p-0">
        <ol className="divide-y">
          {result.items.map(({ answer, scored }, index) => {
            const blank = !answer.selectedAnswers.length;
            const Icon = blank ? Minus : answer.correct ? Check : CircleX;
            const question = current.get(answer.questionId);
            // 解答当時の内容を表示し、出典など記録にない項目だけ現在の教材から補う。
            const shown = {
              ...question,
              ...answer,
              id: answer.questionId,
              keyPoints: question?.version === answer.questionVersion ? question.keyPoints : [],
              references: question?.references ?? [],
              reviewStatus: question?.reviewStatus ?? 'archived',
            } as Question;
            return (
              <li key={answer.questionId}>
                <details>
                  <summary className="flex min-h-12 items-start gap-3 px-4 py-2 text-sm sm:px-6">
                    <Icon
                      aria-hidden
                      className={`mt-1 size-4 shrink-0 ${blank ? 'text-muted' : answer.correct ? 'text-success' : 'text-error'}`}
                    />
                    <span className="shrink-0 font-semibold">
                      {blank ? '未回答' : answer.correct ? '正解' : '不正解'}
                    </span>
                    <span className="min-w-0 flex-1">
                      {index + 1}. {answer.question}
                      {!scored && <span className="text-muted">（参考: 採点対象外）</span>}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-4 border-t p-4 sm:p-6">
                    <QuestionView
                      question={shown}
                      optionOrder={answer.options.map((option) => option.id)}
                      selected={answer.selectedAnswers}
                      revealed
                    />
                    <Explanation question={shown} services={content.all.services} />
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </Panel>
    </>
  );
}
