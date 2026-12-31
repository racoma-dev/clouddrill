import {
  DndContext,
  DragOverlay,
  PointerSensor,
  getClientRect,
  pointerWithin,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, IconButton } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Panel } from '@/components/ui/panel';
import { Switch } from '@/components/ui/switch';
import { shuffle } from '@/domain/random';
import { serviceCategoryLabel } from '@/features/dictionary/catalog';
import type { DiagramProblem } from '@/types/content';
import { ArchitectureDiagram, type SlotAssignment } from './diagram';

type FillProblem = Extract<DiagramProblem, { pattern: 'fill-in-blank' }>;
type SelectionProblem = Extract<DiagramProblem, { pattern: 'service-selection' }>;
type FlowProblem = Extract<DiagramProblem, { pattern: 'data-flow' }>;
type ImprovementProblem = Extract<DiagramProblem, { pattern: 'architecture-improvement' }>;

function sameOrder(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameSet(a: ReadonlySet<string>, b: readonly string[]) {
  return a.size === b.length && b.every((value) => a.has(value));
}

function seedFor(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash || 1;
}

function shuffledFlowOrder(problem: FlowProblem) {
  const ids = problem.steps.map((step) => step.id);
  for (let attempt = 0; attempt < 20; attempt++) {
    const order = shuffle(ids, seedFor(problem.id) + attempt);
    if (!problem.validOrders.some((solution) => sameOrder(order, solution))) return order;
  }
  return [...ids].reverse();
}

function DiagramTextDetails({ altText }: { altText: string }) {
  return (
    <details className="rounded-sm border bg-surface">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold">
        図のテキスト説明を読む
      </summary>
      <p className="border-t px-3 py-2 text-sm text-muted">{altText}</p>
    </details>
  );
}

function HintSection({
  hints,
  shown,
  onShow,
}: {
  hints: readonly string[];
  shown: number;
  onShow: () => void;
}) {
  if (hints.length === 0) return null;
  return (
    <section aria-label="ヒント" className="flex flex-col gap-2">
      <div>
        <Button size="sm" onClick={onShow} disabled={shown >= hints.length}>
          <Lightbulb aria-hidden className="size-4" />
          ヒントを見る（{shown} / {hints.length}）
        </Button>
      </div>
      {shown > 0 && (
        <ol className="list-decimal space-y-1 pl-6 text-sm text-muted">
          {hints.slice(0, shown).map((hint) => (
            <li key={hint} className="max-w-[40em]">
              {hint}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ResultBanner({ result, children }: { result: boolean; children?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-start gap-3 rounded-sm border p-3 text-sm',
          result
            ? 'border-success bg-success-bg text-success-text'
            : 'border-error bg-error-bg text-error-text',
        )}
      >
        {result ? (
          <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-success-text" />
        ) : (
          <XCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-error-text" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{result ? '正解です' : '不正解です'}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function ExplanationPanel({ problem }: { problem: DiagramProblem }) {
  return (
    <Panel title="解説">
      <p className="max-w-[40em] whitespace-pre-line text-sm">{problem.explanation}</p>
      <h3 className="mt-4 text-base">押さえるポイント</h3>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {problem.keyPoints.map((point) => (
          <li key={point} className="flex items-start gap-2">
            <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" />
            <span className="min-w-0">{point}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ActionBar({
  canCheck,
  result,
  onCheck,
  onReset,
  onShowSolution,
  showSolution,
}: {
  canCheck: boolean;
  result: boolean | null;
  onCheck: () => void;
  onReset: () => void;
  onShowSolution: () => void;
  showSolution: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="primary"
        disabled={!canCheck || result !== null}
        onClick={onCheck}
      >
        解答を確認
      </Button>
      <Button onClick={onReset}>
        <RotateCcw aria-hidden className="size-4" />
        リセット
      </Button>
      {result !== null && (
        <Button aria-pressed={showSolution} onClick={onShowSolution}>
          {showSolution ? '完成例を隠す' : '完成例を表示'}
        </Button>
      )}
    </div>
  );
}

export function FillBlankPattern({ problem }: { problem: FillProblem }) {
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectedCandidate, setSelectedCandidate] = useState<string | null>(null);
  const [activeCandidate, setActiveCandidate] = useState<string | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const candidateMap = useMemo(
    () => new Map(problem.candidates.map((candidate) => [candidate.id, candidate])),
    [problem.candidates],
  );
  const usedCandidateIds = new Set(Object.values(assignments));
  const diagramAssignments: Record<string, SlotAssignment | undefined> = {};
  for (const slot of problem.slots) {
    const candidateId = assignments[slot.id];
    const candidate = candidateId ? candidateMap.get(candidateId) : undefined;
    if (candidate) diagramAssignments[slot.id] = { candidateId: candidate.id, label: candidate.label };
  }

  const clearResult = () => {
    setResult(null);
    setShowSolution(false);
  };

  const place = (candidateId: string, slotId: string) => {
    if (!problem.slots.some((slot) => slot.id === slotId)) return;
    if (!candidateMap.has(candidateId)) return;
    setAssignments((current) => {
      const next = { ...current };
      for (const [key, value] of Object.entries(next)) {
        if (value === candidateId && key !== slotId) delete next[key];
      }
      next[slotId] = candidateId;
      return next;
    });
    setSelectedCandidate(null);
    clearResult();
  };

  const activateSlot = (slotId: string) => {
    if (selectedCandidate) {
      place(selectedCandidate, slotId);
      return;
    }
    if (assignments[slotId]) {
      setAssignments((current) => {
        const next = { ...current };
        delete next[slotId];
        return next;
      });
      clearResult();
    }
  };

  const onDragStart = (event: DragStartEvent) => {
    setActiveCandidate(String(event.active.id));
  };
  const onDragEnd = (event: DragEndEvent) => {
    const candidateId = String(event.active.id);
    setActiveCandidate(null);
    if (!event.over) return;
    const slotId = String(event.over.id).replace(/^slot:/, '');
    place(candidateId, slotId);
  };

  const complete = problem.slots.every((slot) => !!assignments[slot.id]);
  const missing = problem.slots.filter((slot) => !assignments[slot.id]).length;
  const check = () => {
    if (!complete) return;
    const correct = problem.validSolutions.some((solution) =>
      problem.slots.every((slot) => solution[slot.id] === assignments[slot.id]),
    );
    setResult(correct);
  };
  const reset = () => {
    setAssignments({});
    setSelectedCandidate(null);
    setActiveCandidate(null);
    setResult(null);
    setShowSolution(false);
    setHintCount(0);
  };

  const firstSolution = problem.validSolutions[0];
  const solutionAssignments: Record<string, SlotAssignment | undefined> = {};
  if (firstSolution) {
    for (const slot of problem.slots) {
      const candidateId = firstSolution[slot.id];
      const candidate = candidateId ? candidateMap.get(candidateId) : undefined;
      if (candidate) solutionAssignments[slot.id] = { candidateId: candidate.id, label: candidate.label };
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      measuring={{ droppable: { measure: getClientRect } }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveCandidate(null)}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          候補をタップして選び、スロットをタップして配置します。ドラッグ＆ドロップでも配置できます。
        </p>
        <section aria-labelledby="candidates-heading" className="flex flex-col gap-2">
          <h2 id="candidates-heading" className="text-base">
            候補サービス
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {problem.candidates.map((candidate) => (
              <CandidateButton
                key={candidate.id}
                candidateId={candidate.id}
                label={candidate.label}
                category={candidate.category}
                selected={selectedCandidate === candidate.id}
                used={usedCandidateIds.has(candidate.id)}
                onSelect={() =>
                  setSelectedCandidate((current) => (current === candidate.id ? null : candidate.id))
                }
              />
            ))}
          </div>
        </section>

        <ArchitectureDiagram
          altText={problem.altText}
          nodes={problem.nodes}
          edges={problem.edges}
          groups={problem.groups}
          assignments={diagramAssignments}
          onSlotActivate={activateSlot}
          droppableSlots
        />
        <DiagramTextDetails altText={problem.altText} />

        <section aria-labelledby="slots-heading" className="flex flex-col gap-2">
          <h2 id="slots-heading" className="text-base">
            配置スロット
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {problem.slots.map((slot) => {
              const assignedId = assignments[slot.id];
              const assigned = assignedId ? candidateMap.get(assignedId) : undefined;
              const selected = selectedCandidate ? candidateMap.get(selectedCandidate) : undefined;
              return (
                <li key={slot.id} className="flex flex-col gap-2 rounded-sm border p-3">
                  <p className="text-sm font-semibold">
                    {slot.label}
                  </p>
                  <p className="text-xs text-muted">
                    現在: {assigned ? assigned.label : '未配置'}
                  </p>
                  <div>
                    <Button
                      size="sm"
                      disabled={!selected && !assigned}
                      onClick={() => activateSlot(slot.id)}
                    >
                      {selected
                        ? `選択中の「${selected.label}」を配置`
                        : assigned
                          ? '配置を外す'
                          : '候補を選んでから配置'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {!complete && (
            <p className="text-xs text-muted">あと {missing} 個のスロットに候補を配置すると確認できます。</p>
          )}
        </section>

        <HintSection
          hints={problem.hints}
          shown={hintCount}
          onShow={() => setHintCount((count) => Math.min(problem.hints.length, count + 1))}
        />

        <ActionBar
          canCheck={complete}
          result={result}
          onCheck={check}
          onReset={reset}
          showSolution={showSolution}
          onShowSolution={() => setShowSolution((value) => !value)}
        />

        {result !== null && (
          <div className="anim-page flex flex-col gap-4">
            <ResultBanner result={result}>
              {result
                ? 'すべてのスロットに正しいサービスを配置できました。'
                : '配置を見直すか、ヒントを確認してもう一度確認してください。'}
            </ResultBanner>
            {showSolution && firstSolution && (
              <section aria-labelledby="solution-heading" className="flex flex-col gap-2 rounded-md border bg-surface p-4">
                <h3 id="solution-heading" className="text-base">
                  完成例（正解の配置）
                </h3>
                <ul className="list-disc space-y-1 pl-6 text-sm">
                  {problem.slots.map((slot) => {
                    const candidateId = firstSolution[slot.id];
                    return (
                      <li key={slot.id}>
                        {slot.label}: {candidateId ? candidateMap.get(candidateId)?.label : ''}
                      </li>
                    );
                  })}
                </ul>
                <ArchitectureDiagram
                  altText={`完成例。${problem.altText}`}
                  nodes={problem.nodes}
                  edges={problem.edges}
                  groups={problem.groups}
                  assignments={solutionAssignments}
                />
              </section>
            )}
            <ExplanationPanel problem={problem} />
          </div>
        )}
      </div>
      <DragOverlay>
        {activeCandidate ? (
          <div className="rounded-sm border border-accent bg-surface px-3 py-2 text-sm font-semibold shadow-overlay">
            {candidateMap.get(activeCandidate)?.label}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function CandidateButton({
  candidateId,
  label,
  category,
  selected,
  used,
  onSelect,
}: {
  candidateId: string;
  label: string;
  category: string;
  selected: boolean;
  used: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: candidateId,
    data: { candidateId },
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'transition-press flex min-h-11 touch-none items-center justify-between gap-2 rounded-sm border border-line-strong bg-surface px-3 py-2 text-left text-sm hover:bg-subtle active:translate-y-px',
        selected && 'border-accent bg-subtle',
        used && 'border-solid opacity-70',
        isDragging && 'opacity-50',
      )}
    >
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        <span className="block text-xs text-muted">{serviceCategoryLabel(category)}</span>
      </span>
      {used && (
        <Badge tone="neutral" className="shrink-0">
          使用中
        </Badge>
      )}
    </button>
  );
}

function OptionChoices({
  options,
  selected,
  onToggle,
  multiple,
  disabled,
}: {
  options: readonly { id: string; label: string; description: string }[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  multiple: boolean;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label={multiple ? '選択肢（複数選択可）' : '選択肢'} className="flex flex-col gap-2">
      {options.map((option) => {
        const checked = selected.has(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={checked}
            disabled={disabled}
            onClick={() => onToggle(option.id)}
            className={cn(
              'transition-press flex min-h-11 w-full items-start gap-3 rounded-sm border border-line-strong bg-surface p-3 text-left hover:bg-subtle active:translate-y-px disabled:pointer-events-none disabled:opacity-60',
              checked && 'border-accent bg-subtle',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'mt-1 flex size-5 shrink-0 items-center justify-center border border-line-strong bg-surface',
                multiple ? 'rounded-sm' : 'rounded-full',
              )}
            >
              {checked && <Check aria-hidden className="size-4 text-accent" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{option.label}</span>
              <span className="block text-xs text-muted">{option.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function OptionExplanations({
  problem,
  correctIds,
  selectedIds,
}: {
  problem: SelectionProblem | ImprovementProblem;
  correctIds: readonly string[];
  selectedIds: ReadonlySet<string>;
}) {
  return (
    <Panel title="選択肢ごとの解説">
      <ul className="flex flex-col gap-3">
        {problem.options.map((option) => {
          const correct = correctIds.includes(option.id);
          const selected = selectedIds.has(option.id);
          return (
            <li key={option.id} className="rounded-sm border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">{option.label}</h3>
                <Badge tone={correct ? 'success' : 'neutral'}>{correct ? '正解' : '不正解'}</Badge>
                {selected && <Badge tone="accent">あなたの選択</Badge>}
              </div>
              <p className="mt-1 max-w-[40em] text-sm text-muted">
                {problem.optionExplanations[option.id]}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function ServiceSelectionPattern({ problem }: { problem: SelectionProblem }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<boolean | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const multiple = problem.validOptionIds.length > 1;
  const correctOptions = problem.options.filter((option) => problem.validOptionIds.includes(option.id));

  const clearResult = () => {
    setResult(null);
    setShowSolution(false);
  };
  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else {
        if (!multiple) next.clear();
        next.add(id);
      }
      return next;
    });
    clearResult();
  };
  const check = () => {
    if (selected.size === 0) return;
    setResult(sameSet(selected, problem.validOptionIds));
  };
  const reset = () => {
    setSelected(new Set());
    setResult(null);
    setShowSolution(false);
    setHintCount(0);
  };

  return (
    <div className="flex flex-col gap-4">
      <ArchitectureDiagram
        altText={problem.altText}
        nodes={problem.nodes}
        edges={problem.edges}
        groups={problem.groups}
      />
      <DiagramTextDetails altText={problem.altText} />

      <section aria-labelledby="selection-options" className="flex flex-col gap-2">
        <h2 id="selection-options" className="text-base">
          対象サービスに導入するサービスを選ぶ
        </h2>
        <p className="text-xs text-muted">
          {multiple ? '正しいものをすべて選んでください。' : '最も適したものを1つ選んでください。'}
        </p>
        <OptionChoices
          options={problem.options}
          selected={selected}
          onToggle={toggle}
          multiple={multiple}
          disabled={result === true}
        />
      </section>

      <HintSection
        hints={problem.hints}
        shown={hintCount}
        onShow={() => setHintCount((count) => Math.min(problem.hints.length, count + 1))}
      />

      <ActionBar
        canCheck={selected.size > 0}
        result={result}
        onCheck={check}
        onReset={reset}
        showSolution={showSolution}
        onShowSolution={() => setShowSolution((value) => !value)}
      />

      {result !== null && (
        <div className="anim-page flex flex-col gap-4">
          <ResultBanner result={result}>
            {result
              ? '要件を満たすサービスを正しく選べました。'
              : '選択肢ごとの解説を確認して、要件との対応を見直してください。'}
          </ResultBanner>
          {showSolution && (
            <section aria-labelledby="selection-solution" className="flex flex-col gap-2 rounded-md border bg-surface p-4">
              <h3 id="selection-solution" className="text-base">
                完成例（正解のサービスを配置した構成）
              </h3>
              <p className="text-sm">
                正解: {correctOptions.map((option) => option.label).join(' / ')}
              </p>
              <ArchitectureDiagram
                altText={`完成例。${problem.altText}`}
                nodes={problem.nodes}
                edges={problem.edges}
                groups={problem.groups}
                labelOverrides={{
                  [problem.targetNodeId]: correctOptions.map((option) => option.label).join(' / '),
                }}
              />
            </section>
          )}
          <OptionExplanations
            problem={problem}
            correctIds={problem.validOptionIds}
            selectedIds={selected}
          />
          <ExplanationPanel problem={problem} />
        </div>
      )}
    </div>
  );
}

export function DataFlowPattern({ problem }: { problem: FlowProblem }) {
  const [order, setOrder] = useState<string[]>(() => shuffledFlowOrder(problem));
  const [result, setResult] = useState<boolean | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const stepMap = useMemo(
    () => new Map(problem.steps.map((step) => [step.id, step])),
    [problem.steps],
  );
  const correctOrder = problem.validOrders[0] ?? [];

  const clearResult = () => {
    setResult(null);
    setShowSolution(false);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    setOrder((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      if (item) next.splice(to, 0, item);
      return next;
    });
    clearResult();
  };
  const check = () => {
    setResult(problem.validOrders.some((solution) => sameOrder(order, solution)));
  };
  const reset = () => {
    setOrder(shuffledFlowOrder(problem));
    setResult(null);
    setShowSolution(false);
    setHintCount(0);
  };

  return (
    <div className="flex flex-col gap-4">
      <ArchitectureDiagram
        altText={problem.altText}
        nodes={problem.nodes}
        edges={problem.edges}
        groups={problem.groups}
      />
      <DiagramTextDetails altText={problem.altText} />

      <section aria-labelledby="flow-steps" className="flex flex-col gap-2">
        <h2 id="flow-steps" className="text-base">
          処理の順序
        </h2>
        <p className="text-xs text-muted">
          上下ボタンで、処理される順番に並べ替えてください。
        </p>
        <ol className="flex flex-col gap-2">
          {order.map((id, position) => {
            const step = stepMap.get(id);
            if (!step) return null;
            return (
              <li
                key={id}
                className="flex items-start gap-3 rounded-sm border bg-surface p-3"
              >
                <span className="tnum mt-1 flex size-7 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-sm">
                  {position + 1}
                </span>
                <p className="min-w-0 flex-1 text-sm">{step.label}</p>
                <div className="flex shrink-0 gap-1">
                  <IconButton
                    label={`${step.label}を上に移動`}
                    disabled={position === 0}
                    onClick={() => move(position, position - 1)}
                  >
                    <ArrowUp aria-hidden className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`${step.label}を下に移動`}
                    disabled={position === order.length - 1}
                    onClick={() => move(position, position + 1)}
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <HintSection
        hints={problem.hints}
        shown={hintCount}
        onShow={() => setHintCount((count) => Math.min(problem.hints.length, count + 1))}
      />

      <ActionBar
        canCheck={order.length > 0}
        result={result}
        onCheck={check}
        onReset={reset}
        showSolution={showSolution}
        onShowSolution={() => setShowSolution((value) => !value)}
      />

      {result !== null && (
        <div className="anim-page flex flex-col gap-4">
          <ResultBanner result={result}>
            {result
              ? '処理の順序を正しく並べ替えられました。'
              : '図の矢印と各サービスの役割を確認して、順序を見直してください。'}
          </ResultBanner>
          {showSolution && (
            <section aria-labelledby="flow-solution" className="flex flex-col gap-2 rounded-md border bg-surface p-4">
              <h3 id="flow-solution" className="text-base">
                完成例（正しい処理順）
              </h3>
              <ol className="list-decimal space-y-1 pl-6 text-sm">
                {correctOrder.map((id) => (
                  <li key={id}>{stepMap.get(id)?.label}</li>
                ))}
              </ol>
            </section>
          )}
          <ExplanationPanel problem={problem} />
        </div>
      )}
    </div>
  );
}

export function ImprovementPattern({ problem }: { problem: ImprovementProblem }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<boolean | null>(null);
  const [showImproved, setShowImproved] = useState(false);
  const [hintCount, setHintCount] = useState(0);
  const multiple = problem.correctOptionIds.length > 1;

  const clearResult = () => {
    setResult(null);
  };
  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else {
        if (!multiple) next.clear();
        next.add(id);
      }
      return next;
    });
    clearResult();
  };
  const check = () => {
    if (selected.size === 0) return;
    setResult(sameSet(selected, problem.correctOptionIds));
  };
  const reset = () => {
    setSelected(new Set());
    setResult(null);
    setShowImproved(false);
    setHintCount(0);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <Badge tone={showImproved ? 'success' : 'neutral'}>
            {showImproved ? '改善後' : '現状'}
          </Badge>
          {showImproved ? '改善後の構成図を表示しています。' : '課題のある現在の構成図です。'}
        </p>
        <Switch
          label="改善後の構成図を表示"
          description="改善後のノードと接続線に切り替えます。"
          checked={showImproved}
          onCheckedChange={setShowImproved}
        />
      </div>
      <ArchitectureDiagram
        altText={
          showImproved ? `改善後の構成。${problem.altText}` : `現状の構成。${problem.altText}`
        }
        nodes={showImproved ? problem.improvedNodes : problem.nodes}
        edges={showImproved ? problem.improvedEdges : problem.edges}
        groups={problem.groups}
      />
      <DiagramTextDetails altText={problem.altText} />

      <section aria-labelledby="improvement-options" className="flex flex-col gap-2">
        <h2 id="improvement-options" className="text-base">
          改善策を選ぶ
        </h2>
        <p className="text-xs text-muted">
          {multiple ? '正しい改善策をすべて選んでください。' : '最も適した改善策を1つ選んでください。'}
        </p>
        <OptionChoices
          options={problem.options}
          selected={selected}
          onToggle={toggle}
          multiple={multiple}
          disabled={result === true}
        />
      </section>

      <HintSection
        hints={problem.hints}
        shown={hintCount}
        onShow={() => setHintCount((count) => Math.min(problem.hints.length, count + 1))}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={selected.size === 0 || result !== null} onClick={check}>
          解答を確認
        </Button>
        <Button onClick={reset}>
          <RotateCcw aria-hidden className="size-4" />
          リセット
        </Button>
        {result !== null && (
          <Button
            aria-pressed={showImproved}
            onClick={() => setShowImproved((value) => !value)}
          >
            {showImproved ? '現状の構成図を見る' : '完成例（改善後の構成図）を表示'}
          </Button>
        )}
      </div>

      {result !== null && (
        <div className="anim-page flex flex-col gap-4">
          <ResultBanner result={result}>
            {result
              ? '要件に合う改善策を選べました。「改善後の構成図」で変更内容を確認できます。'
              : '各選択肢の解説と要件の優先事項を確認して、選び直してみてください。'}
          </ResultBanner>
          {result === true && !showImproved && (
            <p className="text-sm">完成例は「改善後の構成図を表示」、または上のボタンから確認できます。</p>
          )}
          <OptionExplanations
            problem={problem}
            correctIds={problem.correctOptionIds}
            selectedIds={selected}
          />
          <ExplanationPanel problem={problem} />
        </div>
      )}
    </div>
  );
}
