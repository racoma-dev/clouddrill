import { ExternalLink, HelpCircle, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { buttonStyles } from '@/components/ui/button-styles';
import { Panel } from '@/components/ui/panel';

type Reference = {
  title: string;
  url: string;
  description: string;
};

const examReferences: Reference[] = [
  {
    title: 'AWS Certified Cloud Practitioner（認定資格ページ）',
    url: 'https://aws.amazon.com/certification/certified-cloud-practitioner/',
    description: 'CLF-C02 の認定情報、受験案内、公式リンクの入口です。',
  },
  {
    title: 'AWS Certified Cloud Practitioner Exam Guide（PDF）',
    url: 'https://d1.awsstatic.com/training-and-certification/docs-cloud-practitioner/AWS-Certified-Cloud-Practitioner_Exam-Guide.pdf',
    description: 'CLF-C02 の出題分野・配分・試験時間・問題数の公式試験ガイドです。',
  },
  {
    title: 'AWS Certified Solutions Architect - Associate（認定資格ページ）',
    url: 'https://aws.amazon.com/certification/certified-solutions-architect-associate/',
    description: 'SAA-C03 の認定情報、受験案内、公式リンクの入口です。',
  },
  {
    title: 'AWS Certified Solutions Architect - Associate Exam Guide（PDF）',
    url: 'https://d1.awsstatic.com/training-and-certification/docs-solutions-architect-associate/AWS-Certified-Solutions-Architect-Associate_Exam-Guide.pdf',
    description: 'SAA-C03 の出題分野・配分・試験時間・問題数の公式試験ガイドです。',
  },
];

const awsReferences: Reference[] = [
  {
    title: 'AWS Documentation',
    url: 'https://docs.aws.amazon.com/',
    description: '各 AWS サービスの公式ドキュメントの入口です。料金・仕様・制限値は最新のページを確認してください。',
  },
  {
    title: 'AWS Well-Architected Framework',
    url: 'https://aws.amazon.com/architecture/well-architected/',
    description: '設計の原則と柱（運用上の優秀性・セキュリティ・信頼性・パフォーマンス効率・コスト最適化・持続可能性）の公式資料です。',
  },
  {
    title: 'AWS Well-Architected Tool',
    url: 'https://aws.amazon.com/well-architected-tool/',
    description: 'Well-Architected Framework に基づくレビューを支援する公式ツールのページです。',
  },
  {
    title: 'AWS Pricing',
    url: 'https://aws.amazon.com/pricing/',
    description: 'AWS の料金体系と料金計算ツールの入口です。具体的な金額は変更されるため公式ページで確認してください。',
  },
  {
    title: 'AWS Certification',
    url: 'https://aws.amazon.com/certification/',
    description: 'AWS 認定資格の一覧、学習パス、試験スケジュールの公式ページです。',
  },
  {
    title: 'AWS Skill Builder',
    url: 'https://skillbuilder.aws/',
    description: 'AWS が提供する学習コンテンツの公式ページです（一部有料コースを含みます）。',
  },
];

function ReferenceList({ items }: { items: Reference[] }) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.url} className="py-3 first:pt-0 last:pb-0">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent underline-offset-2 hover:text-accent-hover hover:underline"
          >
            <ExternalLink aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 break-all">{item.title}</span>
          </a>
          <p className="max-w-[40em] text-xs text-muted">{item.description}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ReferencesPage() {
  return (
    <>
      <PageHeader
        title="参考資料"
        description="CloudDrill の教材作成・学習で参照する AWS 公式のページへのリンク集です。AWS 公式サイトではありません。"
        meta={
          <span className="inline-flex items-center gap-1 text-sm text-muted">
            公式試験ガイドの確認日: 2026-12-29
          </span>
        }
        actions={
          <Link to="/help" className={buttonStyles()}>
            <HelpCircle aria-hidden className="size-4" />
            ヘルプ・免責
          </Link>
        }
      />

      <StatusNotice tone="warning" title="外部リンクです（インターネット接続が必要）">
        この画面のリンクを選んだときだけ外部サイトへ接続します。CloudDrill は実行時に外部へ通信せず、リンク先の内容を取得・表示しません。オフライン環境では開けません。リンク先の内容やURLは変更されることがあります。
      </StatusNotice>

      <Panel title="公式試験ガイド・認定資格（CLF-C02 / SAA-C03）">
        <ReferenceList items={examReferences} />
      </Panel>

      <Panel title="AWS 公式ドキュメント・設計の指針">
        <ReferenceList items={awsReferences} />
      </Panel>

      <Panel title="参照時の注意">
        <ul className="flex max-w-[40em] list-disc flex-col gap-2 pl-6 text-sm">
          <li>
            AWS の料金・仕様・制限値・試験制度は変更されることがあります。学習時は必ず公式ページの最新情報を確認してください。
          </li>
          <li>
            CloudDrill の問題・解説はすべて独自作成です。AWS 公式の問題・過去問・図表・ロゴを転載していません。
          </li>
          <li className="max-w-[32em]">
            CloudDrill は非公式の学習ツールであり、Amazon Web Services, Inc. またはその関連会社と提携、後援、承認されていません。AWS、Amazon Web Services、AWS Certified および関連する名称・ロゴは Amazon.com, Inc. またはその関連会社の商標です。
          </li>
          <li>
            正答率・独自評価は学習の参考値であり、公式試験の換算スコアや合否を予測・保証するものではありません。
          </li>
        </ul>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          試験仕様（問題数・時間・分野配分・合格基準）は 2026-12-29 時点で公式試験ガイドを確認したものです。改訂が疑われる場合は、AWS 公式の認定資格ページおよび Exam Guide を優先してください。
        </p>
      </Panel>
    </>
  );
}
