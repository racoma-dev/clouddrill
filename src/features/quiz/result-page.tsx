import { Check, CircleX, Flag, Minus, RotateCcw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { StatusNotice } from '@/components/shared/status-notice';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { useLearningData } from '@/app/use-learning-data';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { Progress } from '@/components/ui/progress';
import { aggregateResults, createAnswerSnapshot, evaluationLabel } from '@/domain/scoring';
import { learningTransaction } from '@/repositories/database';
import { loadStudyContent } from './content';
import { formatDuration, formatPercent } from './format';
import { createSession, loadSession, storeSession } from './practice';
import { PreviewNotice } from './preview-notice';
import { Explanation, QuestionView } from './question-view';
import { calculateStudyTime } from '@/domain/scheduling';
import { timeZone } from '@/app/learning';

export default function PracticeResultPage() {
  const navigate = useNavigate();
  const { context, data, error, reload } = useLearningData(async (context) => {
    const session = loadSession(context);
    const content = await loadStudyContent(context);
    const ids = new Set(session?.items.map((item) => item.question.id));
    const xp = session
      ? await learningTransaction(context, 'r', ['xpTransactions'], async (db) => {
          const rows = await db
            .rows('xpTransactions')
            .where('examId')
            .equals(context.examId)
            .toArray();
          return rows
            .filter(
              (row) =>
                ids.has(row.subjectId) &&
                row.at >= session.startedAt &&
                row.at <= (session.finishedAt ?? 0),
            )
            .reduce((sum, row) => sum + row.amount, 0);
        })
      : 0;
    return { session, content, xp };
  });
  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { session, content, xp } = data;
  if (!session?.finishedAt) {
    return (
      <EmptyState
        headingLevel="h1"
        title="表示できる演習結果はありません"
        action={
          <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
            演習を始める
          </Link>
        }
      />
    );
  }
  const answers = session.items.map(
    (item) => item.answer?.snapshot ?? createAnswerSnapshot(item.question, [], item.optionOrder),
  );
  const summary = aggregateResults(
    session.kind,
    answers.map((answer) => ({ answer })),
  );
  const missed = session.items.filter((item) => !item.answer?.snapshot.correct);
  const unsavedCount = session.preview
    ? 0
    : session.items.filter((item) => item.answer && !item.answer.saved).length;
  const diagnosis = session.kind === 'diagnosis';
  const answered = summary.total - summary.unanswered;
  const reference = diagnosis && (answered < 12 || summary.unanswered > 0);
  const retry = () => {
    storeSession(
      context,
      createSession({
        examId: context.examId,
        questions: missed.map((item) => item.question),
        title: '間違えた問題の復習',
        preview: session.preview,
        feedback: 'instant',
      }),
    );
    navigate('/practice/session');
  };
  return (
    <>
      <PageHeader
        title={diagnosis ? '初回実力診断の結果' : '演習結果'}
        description={`${session.title}。${evaluationLabel}の参考値です。公式試験の合否とは関係ありません。`}
      />
      {session.preview && <PreviewNotice />}
      {unsavedCount > 0 && (
        <StatusNotice tone="warning" title={`未保存の回答が ${unsavedCount} 件あります`}>
          教材の更新・廃止などにより、一部の回答を学習記録に保存できませんでした。保存済みの回答と学習時間は記録されています。
        </StatusNotice>
      )}
      {reference && (
        <p className="text-sm font-semibold">
          回答数が少ないため参考値です（{answered}
          問回答）。得意・苦手は、演習を重ねてから判断してください。
        </p>
      )}
      <MetricList>
        <MetricBlock
          label={reference ? '正答率（参考値）' : '正答率'}
          value={formatPercent(summary.accuracy)}
          note={`${summary.correct} / ${summary.total}問正解`}
        />
        <MetricBlock label="未回答" value={summary.unanswered} unit="問" />
        <MetricBlock
          label="学習時間"
          value={formatDuration(
            calculateStudyTime(session.events, session.finishedAt, timeZone).durationMs,
          )}
        />
        <MetricBlock label="獲得XP" value={session.preview ? 'なし' : xp} />
      </MetricList>
      <Panel title="分野別の内訳">
        <ul className="flex flex-col gap-4">
          {content.exam.domains
            .filter((domain) => summary.domains[domain.id])
            .map((domain) => {
              const row = summary.domains[domain.id]!;
              return (
                <li key={domain.id}>
                  <p className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>{domain.name}</span>
                    <span className="tnum font-mono">
                      {row.correct} / {row.total}問{row.total < 5 && '（参考値）'}
                    </span>
                  </p>
                  <Progress
                    value={row.correct}
                    max={row.total}
                    label={`${domain.name}の正答率`}
                    showValue
                  />
                </li>
              );
            })}
        </ul>
      </Panel>
      <div className="flex flex-wrap gap-2">
        {missed.length > 0 && (
          <Button variant="primary" onClick={retry}>
            <RotateCcw aria-hidden className="size-4" />
            間違えた{missed.length}問を解き直す
          </Button>
        )}
        {diagnosis && (
          <Link
            to="/roadmap"
            className={buttonStyles({ variant: missed.length ? 'secondary' : 'primary' })}
          >
            学習ロードマップを見る
          </Link>
        )}
        <Link to="/practice" className={buttonStyles()}>
          別の演習を始める
        </Link>
        <Link to="/" className={buttonStyles()}>
          ダッシュボード
        </Link>
      </div>
      <Panel title="解答一覧" bodyClassName="p-0 sm:p-0">
        <ol className="divide-y">
          {session.items.map((item, index) => {
            const snapshot = item.answer?.snapshot;
            const Icon = !snapshot ? Minus : snapshot.correct ? Check : CircleX;
            return (
              <li key={item.question.id}>
                <details>
                  <summary className="flex min-h-12 items-start gap-3 px-4 py-2 text-sm sm:px-6">
                    <Icon
                      aria-hidden
                      className={`mt-1 size-4 shrink-0 ${!snapshot ? 'text-muted' : snapshot.correct ? 'text-success' : 'text-error'}`}
                    />
                    <span className="shrink-0 font-semibold">
                      {!snapshot ? '未回答' : snapshot.correct ? '正解' : '不正解'}
                    </span>
                    <span className="min-w-0 flex-1">
                      {index + 1}. {item.question.question}
                    </span>
                    {item.flagged && (
                      <span className="inline-flex items-center gap-1 text-xs">
                        <Flag aria-hidden className="size-4" />
                        後で確認
                      </span>
                    )}
                  </summary>
                  <div className="flex flex-col gap-4 border-t p-4 sm:p-6">
                    <QuestionView
                      question={item.question}
                      optionOrder={item.optionOrder}
                      selected={snapshot?.selectedAnswers ?? []}
                      revealed
                    />
                    <Explanation question={item.question} services={content.all.services} />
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
