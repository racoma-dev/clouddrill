import { describe, expect, it } from 'vitest';
import { loadContentCatalog } from '../../src/services/content/loader';
import {
  comparisonMatchesService,
  comparisonServiceLabel,
} from '../../src/features/comparison/list-page';
import { relatedComparisonsForService } from '../../src/features/dictionary/detail-page';
import {
  optionOrderForQuestion,
  questionSeed,
} from '../../src/features/questions/detail-page';
import { shuffleOptions } from '../../src/domain/scoring';
import { question } from './fixtures';

describe('comparison service links', () => {
  it('labels non-catalog subtype IDs and resolves related catalog services', async () => {
    const catalog = await loadContentCatalog();
    const serviceMap = new Map(catalog.services.map((service) => [service.id, service]));
    const comparisonById = new Map(catalog.comparisons.map((item) => [item.id, item]));
    const serviceById = new Map(catalog.services.map((service) => [service.id, service]));

    for (const comparison of catalog.comparisons) {
      for (const id of comparison.serviceIds) {
        if (!serviceMap.has(id)) {
          expect(comparisonServiceLabel(id, serviceMap)).not.toBe(id);
        }
      }
    }
    expect(comparisonServiceLabel('alb', serviceMap)).toContain('ALB');
    expect(comparisonServiceLabel('rds-multi-az', serviceMap)).toBe('RDS Multi-AZ');

    const pairs: [string, string][] = [
      ['amazon-rds', 'cmp-rds-multiaz-readreplica'],
      ['elastic-load-balancing', 'cmp-alb-nlb-gwlb'],
      ['amazon-s3', 'cmp-s3-storage-classes'],
      ['amazon-route-53', 'cmp-route53-routing'],
    ];
    for (const [serviceId, comparisonId] of pairs) {
      const service = serviceById.get(serviceId)!;
      const comparison = comparisonById.get(comparisonId)!;
      expect(comparisonMatchesService(comparison, service), `${serviceId} -> ${comparisonId}`).toBe(
        true,
      );
      expect(
        relatedComparisonsForService(catalog.comparisons, service).map((item) => item.id),
      ).toContain(comparisonId);
    }
  });
});

describe('question detail option order', () => {
  it('shuffles deterministically from the question ID and keeps every option', async () => {
    const q = question('detail-question', {
      type: 'multiple',
      requiredAnswers: 2,
      correctAnswers: ['a', 'c'],
    });
    const order = optionOrderForQuestion(q);
    expect(order).toEqual(optionOrderForQuestion(q));
    expect([...order].sort()).toEqual(['a', 'b', 'c']);
    expect(order).toEqual(shuffleOptions(q, questionSeed(q.id)).map((option) => option.id));

    const catalog = await loadContentCatalog();
    const changed = catalog.questions.filter(
      (item) =>
        optionOrderForQuestion(item).join(',') !== item.options.map((option) => option.id).join(','),
    );
    expect(changed.length).toBeGreaterThan(0);
  });
});

describe('revised content fixes', () => {
  const validStatuses = ['draft', 'reviewed', 'verified', 'needs_revision', 'archived'];

  type ReviewedItem = {
    reviewStatus: string;
    lastVerifiedAt: string | null;
    version: number;
  };

  function expectValidRevisionStatus(item: ReviewedItem | undefined, minVersion: number) {
    expect(item).toBeDefined();
    expect(validStatuses).toContain(item?.reviewStatus);
    expect(item?.version).toBeGreaterThanOrEqual(minVersion);
    if (item?.reviewStatus === 'verified') {
      expect(item.lastVerifiedAt).not.toBeNull();
    }
  }

  it('keeps the AWS Support plan correction with incremented version and valid status', async () => {
    const catalog = await loadContentCatalog();
    const questionItem = catalog.questions.find((item) => item.id === 'clf-d04-014');
    expectValidRevisionStatus(questionItem, 2);
    expect(questionItem?.question).toContain('2027年1月以降も継続提供され、新規契約可能な現行の');
    expect(questionItem?.correctAnswers).toEqual(['A', 'E']);
    expect(questionItem?.options.map((option) => option.text)).toEqual(
      expect.arrayContaining(['Business Support+', 'Enterprise Support']),
    );
    expect(questionItem?.explanation).toContain('Business Support+');
    expect(questionItem?.explanation).toContain('Enterprise Support');
    expect(questionItem?.explanation).toContain('2027 年 1 月 1 日');
  });

  it('keeps the S3 bucket naming and S3 Files corrections', async () => {
    const catalog = await loadContentCatalog();
    const serviceItem = catalog.services.find((item) => item.id === 'amazon-s3');
    expectValidRevisionStatus(serviceItem, 2);
    expect(serviceItem?.confusionPoints[1]).toContain(
      'パーティション内の全アカウント・全リージョンでグローバルに一意',
    );
    expect(serviceItem?.confusionPoints[1]).toContain(
      'プレフィックス-アカウントID-リージョンコード-an',
    );
    expect(serviceItem?.confusionPoints[0]).toContain('Amazon S3 Files');
    expect(serviceItem?.confusionPoints[0]).toContain('NFS');
  });

  it('keeps the S3 lesson naming corrections and quiz answer', async () => {
    const catalog = await loadContentCatalog();
    const lesson = catalog.lessons.find((item) => item.id === 'lesson-clf-06');
    expectValidRevisionStatus(lesson, 2);
    expect(lesson?.sections[0].body).toContain('AWS パーティション全体でグローバルに一意である必要があり');
    expect(lesson?.sections[0].body).toContain('アカウントリージョナル名前空間');
    expect(lesson?.sections[0].glossary?.find((entry) => entry.term === 'バケット')?.meaning).toContain(
      'AWS パーティション全体でグローバルに一意',
    );
    expect(lesson?.sections.at(-1)?.body).toContain('Amazon S3 Files');
    expect(lesson?.checkQuestions.find((item) => item.id === 'lesson-clf-06-q3')?.correctAnswer).toBe(
      'd',
    );
  });

  it('keeps the corrected diagram topology and answers after promotion', async () => {
    const catalog = await loadContentCatalog();
    const diagrams = new Map(catalog.architectures.map((item) => [item.id, item]));
    for (const id of ['diag-001', 'diag-002', 'diag-006', 'diag-008', 'diag-009', 'diag-010']) {
      expectValidRevisionStatus(diagrams.get(id), 2);
    }

    const diag001 = diagrams.get('diag-001');
    expect(diag001?.validSolutions).toEqual([{ 'slot-1': 'cand-alb', 'slot-2': 'cand-rds' }]);

    const diag002 = diagrams.get('diag-002');
    expect(diag002?.validSolutions).toEqual([
      { 'slot-1': 'cand-cloudfront', 'slot-2': 'cand-s3' },
    ]);
    expect(diag002?.edges.map((edge) => `${edge.from}->${edge.to}`)).toEqual([
      'user->route53',
      'user->slot-1',
      'slot-1->slot-2',
    ]);

    const diag006 = diagrams.get('diag-006');
    expectValidRevisionStatus(diag006, 3);
    expect(diag006?.validOptionIds).toEqual(['opt-elasticache']);
    expect(diag006?.explanation).toContain('ElastiCacheをRDSの前段に置き');
    expect(diag006?.edges.map((edge) => `${edge.from}->${edge.to}`)).toEqual([
      'user->alb',
      'alb->app',
      'app->target-cache',
      'app->rds',
    ]);

    const diag008 = diagrams.get('diag-008');
    expect(diag008?.edges.some((edge) => edge.from === 'route53' && edge.to === 'cloudfront')).toBe(
      false,
    );
    expect(diag008?.edges).toContainEqual(
      expect.objectContaining({ from: 'user', to: 'cloudfront' }),
    );
    expect(diag008?.validOrders).toEqual([
      ['step-1', 'step-2', 'step-3', 'step-4', 'step-5'],
    ]);

    const diag009 = diagrams.get('diag-009');
    expect(diag009?.edges.map((edge) => `${edge.from}->${edge.to}`)).toEqual([
      's3->eventbridge',
      'eventbridge->sqs',
      'sqs->lambda',
    ]);
    expect(diag009?.validOrders).toEqual([['step-1', 'step-2', 'step-3', 'step-4']]);

    const diag010 = diagrams.get('diag-010');
    expect(diag010?.correctOptionIds).toEqual(['opt-ha-private']);
    expect(diag010?.improvedEdges).toContainEqual(
      expect.objectContaining({ from: 'ec2', to: 'rds-primary' }),
    );
    expect(diag010?.improvedNodes.find((node) => node.id === 'rds-primary')?.sublabel).toContain(
      'プライベート',
    );
    expect(diag010?.improvedNodes.find((node) => node.id === 'rds-standby')?.sublabel).toContain(
      'プライベート',
    );
  });
});
