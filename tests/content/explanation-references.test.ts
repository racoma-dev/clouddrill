import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasOptionLetterReference, validateContent } from '../../scripts/validate-content';
import type { MiniLesson } from '../../src/types/content';
import { clf, question, reference, saa } from '../unit/fixtures';

describe('option letter references in explanations', () => {
  it.each([
    '正解はAです。',
    '要件を満たすのは選択肢Bです。',
    '前提を踏まえると正解は、（ Ｃ ）です。',
    'Ａは可用性の要件を満たします。',
    '一方、Bでは要件を満たしません。',
    'AとBを組み合わせます。',
    '正答は「b」です。',
    'Ｃ、Ｄが適切です。',
    'This is why option D.',
  ])('detects %s', (explanation) => {
    expect(hasOptionLetterReference(explanation)).toBe(true);
  });

  it.each([
    '正解は、アカウント A がアカウント B の IAM ロールを引き受ける構成です。',
    'アカウントAはアカウントBのバケットにアクセスします。',
    'M&Aは事業再編に関係します。',
    'AZ AとAZ Bに配置します。',
    'VPC AはVPC Bから分離します。',
    '正解は S3 と EC2 と IAM を使う構成です。',
    'A/B テストを実施します。',
    '選択肢は AWS サービスを比較する内容です。',
    '選択肢は C++ での実装です。',
    'デフォルトの DNS オプションは AmazonProvidedDNS です。',
  ])('allows %s', (explanation) => {
    expect(hasOptionLetterReference(explanation)).toBe(false);
  });

  it('reports the three explanation fields through the validator', async () => {
    const root = await mkdtemp(join(tmpdir(), 'clouddrill-content-'));
    const check = question();
    const lesson: MiniLesson = {
      id: 'sample-lesson',
      examId: clf.id,
      domain: clf.domains[0]!.id,
      stageId: clf.roadmap[0]!.id,
      title: 'Sample lesson',
      estimatedMinutes: 5,
      difficulty: 'standard',
      objectives: [],
      sections: [{ heading: 'Sample', body: 'Lesson text' }],
      useCases: [],
      similarServiceNotes: [],
      examTips: [],
      checkQuestions: [
        {
          id: 'sample-check',
          question: 'Which option is correct?',
          options: check.options,
          correctAnswer: 'a',
          explanation: '選択肢Aが適切です。',
        },
      ],
      summary: [],
      relatedServices: [],
      references: [reference],
      reviewStatus: 'draft',
      lastVerifiedAt: null,
      version: 1,
    };
    const files = {
      'exams/clf-c02/exam-config.json': clf,
      'exams/saa-c03/exam-config.json': saa,
      'exams/clf-c02/questions/sample.json': [
        question('sample-question', {
          explanation: '正解はaです。',
          optionExplanations: { a: '正解です。', b: 'Bは不適切です。', c: 'IAM が必要です。' },
        }),
      ],
      'exams/clf-c02/lessons/sample.json': [lesson],
    };
    try {
      for (const [path, data] of Object.entries(files)) {
        const directory = path.slice(0, path.lastIndexOf('/'));
        await mkdir(join(root, directory), { recursive: true });
        await writeFile(join(root, path), JSON.stringify(data));
      }
      const { issues } = await validateContent(root);
      expect(
        issues.filter(({ severity }) => severity === 'error').map(({ file, message }) => [
          file,
          message.split(':')[0],
        ]),
      ).toEqual([
        ['sample-question', 'explanation'],
        ['sample-question', 'optionExplanations.b'],
        ['sample-lesson', 'checkQuestions.sample-check.explanation'],
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
