import { Check, ExternalLink } from 'lucide-react';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { switchExam } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/panel';
import { loadContentCatalog } from '@/services/content/loader';
import { personalDb, demoDb } from '@/repositories/database';
import type { LearningContext } from '@/types/context';

async function load(context: LearningContext) {
  const catalog = await loadContentCatalog();
  const db = context.mode === 'demo' ? demoDb : personalDb;
  // 資格をまたぐ件数の表示だけなので、読み取り専用で数える。
  return Promise.all(
    catalog.exams.map(async (exam) => ({
      exam,
      verified: catalog.questions.filter(
        (question) => question.examId === exam.id && question.reviewStatus === 'verified',
      ).length,
      answered: await db.rows('questionProgress').where('examId').equals(exam.id).count(),
    })),
  );
}

export default function CertificationsPage() {
  const { context, data, error, reload } = useLearningData(load);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="資格を選ぶ" description="切り替えても、それぞれの学習記録は残ります。" />
      {data.map(({ exam, verified, answered }) => (
        <Panel
          key={exam.id}
          title={`${exam.code} ${exam.shortName}`}
          actions={
            exam.id === context.examId ? (
              <Badge tone="accent">
                <Check aria-hidden className="size-4" />
                選択中
              </Badge>
            ) : (
              <Button onClick={() => switchExam(exam.id)}>{exam.code}に切り替える</Button>
            )
          }
        >
          <dl className="tnum grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            {[
              ['出題数', `${exam.questionCount}問（採点${exam.scoredCount}問）`],
              ['試験時間', `${exam.durationMinutes}分`],
              ['合格の換算スコア', `${exam.scoring.passingScore} / ${exam.scoring.scaledMax}`],
              ['解いた監修済み問題', `${answered} / ${verified}問`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-4 text-sm">分野と配分</h3>
          <ul className="text-sm">
            {exam.domains.map((domain) => (
              <li key={domain.id} className="flex justify-between gap-4 border-b py-1">
                <span>{domain.name}</span>
                <span className="tnum font-mono">{domain.weightPercent}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            合格の換算スコアは公式試験の仕様です。CloudDrill の正答率とは異なります。
          </p>
          <a
            href={exam.examGuideUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-accent underline"
          >
            <ExternalLink aria-hidden className="size-4" />
            公式試験ガイド（外部サイト）
          </a>
        </Panel>
      ))}
    </>
  );
}
