export type LearningMode = 'personal' | 'demo';

export interface LearningContext<M extends LearningMode = LearningMode> {
  readonly mode: M;
  readonly examId: string;
  readonly generation: number;
}
