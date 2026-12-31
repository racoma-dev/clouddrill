import { Play, RotateCcw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { useLearningData } from '@/app/use-learning-data';
import { codeFor } from '@/app/learning';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioGroup, RadioItem } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { analyzeAnswers } from '@/domain/analytics';
import { questionModes, type QuestionMode } from '@/domain/question-selection';
import { buildReviewQueue } from '@/domain/repetition';
import { difficultySchema } from '@/schemas/content';
import type { Difficulty, Question } from '@/types/content';
import { loadStudyContent, readStudyRecords } from './content';
import {
  createSession,
  DIFFICULTY_LABELS,
  finishSession,
  loadSession,
  MODE_LABELS,
  selectQuestions,
  storeSession,
} from './practice';
import { PreviewNotice } from './preview-notice';

const newSeed = () => Date.now() % 2 ** 31;
const counts = ['5', '10', '20', '30', '50', 'all', 'custom'] as const;

export default function PracticeSetupPage() {
  const { context, data, error, reload } = useLearningData(async (context) => {
    const [content, records] = await Promise.all([
      loadStudyContent(context),
      readStudyRecords(context),
    ]);
    return { content, records, now: Date.now() };
  });
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requested = params.get('mode') as QuestionMode | null;
  const requestedDifficulty = params.get('difficulty');
  const requestedCount = params.get('count');
  const [mode, setMode] = useState<QuestionMode>(
    requested && questionModes.includes(requested) ? requested : 'random',
  );
  const [domainIds, setDomainIds] = useState<string[]>(params.getAll('domain'));
  const [serviceId, setServiceId] = useState(params.get('serviceId') ?? '');
  const [comparisonId, setComparisonId] = useState(params.get('comparisonId') ?? '');
  const [difficulty, setDifficulty] = useState<Difficulty>(
    requestedDifficulty && difficultySchema.options.includes(requestedDifficulty as Difficulty)
      ? (requestedDifficulty as Difficulty)
      : 'standard',
  );
  const [difficultyFilter, setDifficultyFilter] = useState<Difficulty | 'any'>(
    requestedDifficulty && difficultySchema.options.includes(requestedDifficulty as Difficulty)
      ? (requestedDifficulty as Difficulty)
      : 'any',
  );
  const [count, setCount] = useState<(typeof counts)[number]>(() => {
    if (!requestedCount) return '10';
    if ((counts as readonly string[]).includes(requestedCount)) {
      return requestedCount as (typeof counts)[number];
    }
    const parsed = Number(requestedCount);
    return Number.isInteger(parsed) && parsed > 0 ? 'custom' : '10';
  });
  const [custom, setCustom] = useState(() => {
    const parsed = Number(requestedCount);
    return requestedCount && Number.isInteger(parsed) && parsed > 0 ? String(parsed) : '15';
  });
  const [minutes, setMinutes] = useState('10');
  const [instant, setInstant] = useState(true);
  const [previewToggle, setPreviewToggle] = useState(params.get('preview') === '1');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  if (!data) return <LoadState error={error} onRetry={reload} />;
  const { content, records } = data;
  const verifiedCount = content.verified.questions.length;
  const preview = previewToggle;
  const source = preview ? content.preview : content.verified;
  const pool: Question[] = source.questions;
  const unfinished = loadSession(context);

  const { now } = data;
  const progress = new Map(records.progress.map((row) => [row.questionId, row]));
  const due = buildReviewQueue(records.schedules, now).map((row) => row.questionId);
  const weak = analyzeAnswers(
    records.progress.flatMap((row) => {
      const question = content.all.questions.find((item) => item.id === row.questionId);
      return question
        ? [
            {
              id: row.id,
              answeredAt: row.lastAnsweredAt,
              dateKey: '',
              snapshot: {
                questionId: question.id,
                domain: question.domain,
                difficulty: question.difficulty,
                relatedServices: question.relatedServices,
                tags: question.tags,
                correct: row.lastCorrect,
              } as Parameters<typeof analyzeAnswers>[0][number]['snapshot'],
            },
          ]
        : [];
    }),
  );
  const serviceIds = [...new Set(pool.flatMap((question) => question.relatedServices))].sort();
  const serviceName = (id: string) =>
    content.all.services.find((service) => service.id === id)?.shortName ?? id;
  const comparisons = source.comparisons.filter((item) =>
    item.serviceIds.some((id) => serviceIds.includes(id)),
  );
  const effectiveServiceId = serviceId || serviceIds[0] || '';
  const effectiveComparisonId =
    comparisonId || comparisons[0]?.id || '';
  const filtered =
    difficultyFilter === 'any'
      ? pool
      : pool.filter((question) => question.difficulty === difficultyFilter);
  const limit =
    count === 'all' ? filtered.length : Number(count === 'custom' ? custom : count) || 0;
  const matching = selectQuestions(filtered, preview, {
    mode,
    examId: context.examId,
    limit: filtered.length,
    seed: 1,
    domainIds,
    serviceIds:
      mode === 'confusable-services'
        ? (comparisons.find((item) => item.id === effectiveComparisonId)?.serviceIds ?? [])
        : [effectiveServiceId],
    difficulty,
    progress,
    bookmarkedIds: new Set(records.bookmarks.map((row) => row.questionId)),
    weakDomains: new Set(weak.domain.filter((row) => row.weak).map((row) => row.id)),
    weakTags: new Set(weak.tag.filter((row) => row.weak).map((row) => row.id)),
    dueQuestionIds: due,
  });
  const total = Math.min(limit, matching.length);

  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (!total) return;
    setBusy(true);
    try {
      // 未完了の演習は、回答済みの分を保存してから置き換える。
      if (unfinished && !unfinished.finishedAt) await finishSession(context, unfinished);
      const picked =
        mode === 'due-review'
          ? matching.slice(0, total)
          : selectQuestions(matching, preview, {
              mode: 'random',
              examId: context.examId,
              limit: total,
              seed: newSeed(),
            });
      const session = createSession({
        examId: context.examId,
        questions: picked,
        title: MODE_LABELS[mode],
        preview,
        feedback: instant ? 'instant' : 'end',
        minutes: mode === 'timed' ? Math.max(1, Number(minutes) || 10) : null,
        dueIds: preview ? [] : due,
      });
      if (!storeSession(context, session)) throw new Error('storage');
      navigate('/practice/session');
    } catch (cause) {
      console.error(cause);
      setFailure('演習を開始できませんでした。ブラウザの保存容量を確認してください。');
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="問題演習"
        description="出題モードと問題数を選んで始めます。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
      />
      {unfinished && !unfinished.finishedAt && (
        <StatusNotice
          title={`中断した演習があります（${unfinished.title}、${unfinished.index + 1} / ${unfinished.items.length}問目）`}
          action={
            <Button onClick={() => navigate('/practice/session')}>
              <RotateCcw aria-hidden className="size-4" />
              続きから再開
            </Button>
          }
        >
          新しく始めると、回答済みの分を保存して終了します。
        </StatusNotice>
      )}
      {verifiedCount === 0 && (
        <StatusNotice title="監修済みの問題はまだありません">
          問題は現在、AWSの技術監修を進めています。監修が済んだ問題は、この画面の通常の演習に自動で追加されます。それまでは「技術監修前プレビュー」で内容と操作を試せます。
        </StatusNotice>
      )}
      <Switch
        label="技術監修前プレビューで試す"
        description={`監修前の${content.preview.questions.length}問を出題します。回答は記録しません。`}
        checked={previewToggle}
        onCheckedChange={setPreviewToggle}
      />
      {preview && <PreviewNotice />}
      <form onSubmit={start} className="flex flex-col gap-6">
        <Panel title="出題モード">
          <RadioGroup
            aria-label="出題モード"
            value={mode}
            onValueChange={(value) => setMode(value as QuestionMode)}
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
          >
            {questionModes.map((value) => (
              <RadioItem key={value} value={value} label={MODE_LABELS[value]} />
            ))}
          </RadioGroup>
          {mode === 'domain' && (
            <fieldset className="mt-4 flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">分野（複数選択可）</legend>
              {content.exam.domains.map((domain) => (
                <Checkbox
                  key={domain.id}
                  label={`${domain.name}（配分 ${domain.weightPercent}%）`}
                  checked={domainIds.includes(domain.id)}
                  onCheckedChange={(checked) =>
                    setDomainIds((ids) =>
                      checked ? [...ids, domain.id] : ids.filter((id) => id !== domain.id),
                    )
                  }
                />
              ))}
            </fieldset>
          )}
          {mode === 'service' && (
            <Picker
              label="サービス"
              value={effectiveServiceId}
              onChange={setServiceId}
              options={serviceIds.map((id) => [id, serviceName(id)])}
            />
          )}
          {mode === 'confusable-services' && (
            <Picker
              label="比較テーマ"
              value={effectiveComparisonId}
              onChange={setComparisonId}
              options={comparisons.map((item) => [item.id, item.title])}
            />
          )}
          {mode === 'difficulty' && (
            <Picker
              label="難易度"
              value={difficulty}
              onChange={(value) => setDifficulty(value as Difficulty)}
              options={difficultySchema.options.map((id) => [id, DIFFICULTY_LABELS[id]])}
            />
          )}
          {mode === 'timed' && (
            <div className="mt-4 max-w-xs">
              <Field label="制限時間（分）">
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    min={1}
                    max={180}
                    inputMode="numeric"
                    value={minutes}
                    onChange={(event) => setMinutes(event.target.value)}
                  />
                )}
              </Field>
            </div>
          )}
        </Panel>
        <Panel title="問題数と条件">
          <div className="grid gap-4 sm:grid-cols-2">
            <Picker
              label="問題数"
              value={count}
              onChange={(value) => setCount(value as (typeof counts)[number])}
              options={counts.map((value) => [
                value,
                value === 'all' ? '全問' : value === 'custom' ? '任意の数' : `${value}問`,
              ])}
            />
            {count === 'custom' && (
              <Field label="問題数を入力">
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={custom}
                    onChange={(event) => setCustom(event.target.value)}
                  />
                )}
              </Field>
            )}
            {mode !== 'difficulty' && (
              <Picker
                label="難易度で絞り込む"
                value={difficultyFilter}
                onChange={(value) => setDifficultyFilter(value as Difficulty | 'any')}
                options={[
                  ['any', 'すべて'],
                  ...difficultySchema.options.map(
                    (id) => [id, DIFFICULTY_LABELS[id]] as [string, string],
                  ),
                ]}
              />
            )}
          </div>
          <Switch
            className="mt-4"
            label="1問ごとに解説を表示"
            description="オフにすると、終了後にまとめて確認します。"
            checked={instant}
            onCheckedChange={setInstant}
          />
        </Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" variant="primary" size="lg" disabled={!total} loading={busy}>
            <Play aria-hidden className="size-5" />
            演習を始める
          </Button>
          <p role="status" className="tnum text-sm text-muted">
            {total
              ? `${total}問を出題します（条件に合う問題は${matching.length}問）。`
              : '条件に合う問題がありません。モードや絞り込みを変えてください。'}
          </p>
        </div>
        {failure && <StatusNotice tone="error" title={failure} live />}
      </form>
    </>
  );
}

function Picker({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: (readonly [string, string])[] | string[][];
}) {
  return (
    <div className="mt-4 max-w-sm first:mt-0">
      <Field label={label}>
        {(control) => (
          <Select value={value} onValueChange={onChange}>
            <SelectTrigger {...control} className="w-full">
              <SelectValue placeholder="選んでください" />
            </SelectTrigger>
            <SelectContent>
              {options.map(([id, name]) => (
                <SelectItem key={id} value={id!}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
    </div>
  );
}
