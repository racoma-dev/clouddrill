import type { z } from 'zod';
import type {
  contentSchemas,
  comparisonEntrySchema,
  diagramProblemSchema,
  difficultySchema,
  examConfigSchema,
  flashcardSchema,
  miniLessonSchema,
  questionSchema,
  reviewStatusSchema,
  serviceEntrySchema,
} from '../schemas/content';

export type ExamConfig = z.infer<typeof examConfigSchema>;
export type Question = z.infer<typeof questionSchema>;
export type ServiceEntry = z.infer<typeof serviceEntrySchema>;
export type ComparisonEntry = z.infer<typeof comparisonEntrySchema>;
export type Flashcard = z.infer<typeof flashcardSchema>;
export type MiniLesson = z.infer<typeof miniLessonSchema>;
export type DiagramProblem = z.infer<typeof diagramProblemSchema>;
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;
export type Difficulty = z.infer<typeof difficultySchema>;

export type ContentKind = keyof typeof contentSchemas;
export type ContentCatalog = { [K in ContentKind]: z.infer<(typeof contentSchemas)[K]>[] };
export type MaterialKind = Exclude<ContentKind, 'exams'>;
