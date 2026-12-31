import { create } from 'zustand';
import type { LearningContext, LearningMode } from '../types/context';

interface LearningContextState {
  context: LearningContext;
  selectExam: (examId: string) => LearningContext;
  setMode: <M extends LearningMode>(mode: M) => LearningContext<M>;
}

export const useLearningContext = create<LearningContextState>()((set, get) => {
  const switchContext = <M extends LearningMode>(mode: M, examId: string): LearningContext<M> => {
    const current = get().context;
    if (current.mode === mode && current.examId === examId) return current as LearningContext<M>;
    const context = Object.freeze({ mode, examId, generation: current.generation + 1 });
    set({ context });
    return context;
  };
  return {
    context: Object.freeze({ mode: 'personal', examId: 'clf-c02', generation: 0 }),
    selectExam: (examId) => switchContext(get().context.mode, examId),
    setMode: (mode) => switchContext(mode, get().context.examId),
  };
});

export class StaleLearningContextError extends Error {
  constructor() {
    super('Learning context changed while the operation was running');
    this.name = 'StaleLearningContextError';
  }
}

export function isCurrentContext(context: LearningContext) {
  const current = useLearningContext.getState().context;
  return (
    context.generation === current.generation &&
    context.mode === current.mode &&
    context.examId === current.examId
  );
}

export function assertCurrentContext(context: LearningContext) {
  if (!isCurrentContext(context)) throw new StaleLearningContextError();
}

export async function inCurrentContext<T>(context: LearningContext, action: () => Promise<T>) {
  assertCurrentContext(context);
  const result = await action();
  assertCurrentContext(context);
  return result;
}
