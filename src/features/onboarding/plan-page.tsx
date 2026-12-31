import { Link } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { usePreferences } from '@/app/preferences';
import { useLearningData } from '@/app/use-learning-data';
import { buttonStyles } from '@/components/ui/button-styles';
import { readGoal } from './goals';

export default function StartPlanPage() {
  const dailyQuestions = usePreferences((state) => state.profile.dailyQuestions);
  const { data, error, reload } = useLearningData(async () => ({ goal: await readGoal() }));
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader
        title="1日の進め方"
        description="目安です。達成や合格を保証するものではありません。"
      />
      <MetricList className="grid-cols-1 sm:grid-cols-3">
        <MetricBlock label="1日の学習時間" value={data.goal?.weekdayMinutes ?? 20} unit="分" />
        <MetricBlock label="1日の目標問題数" value={dailyQuestions} unit="問" />
        <MetricBlock label="受験予定日" value={data.goal?.examDate ?? '未定'} />
      </MetricList>
      <ol className="list-decimal pl-6">
        <li>復習の期限が来た問題を解き直す。</li>
        <li>ロードマップの順に、ミニレッスンを読む。</li>
        <li>目標の問題数まで演習する。</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Link to="/diagnosis" className={buttonStyles({ variant: 'primary', size: 'lg' })}>
          実力診断を受ける
        </Link>
        <Link to="/" className={buttonStyles({ size: 'lg' })}>
          ダッシュボードへ
        </Link>
      </div>
    </>
  );
}
