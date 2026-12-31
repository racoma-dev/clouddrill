import '../app/zod-config';
import { z } from 'zod';

const uniqueValues = (values: readonly string[]) => new Set(values).size === values.length;

export const learningModeSchema = z.enum(['personal', 'demo']);
export const themePreferenceSchema = z.enum(['system', 'light', 'dark']);
export const fontScaleSchema = z.enum(['normal', 'large', 'xlarge']);
export const certificationCodeSchema = z.enum(['CLF-C02', 'SAA-C03']);

export const learnerProfileSchema = z.strictObject({
  experience: z.number().int().nonnegative().nullable(),
  purpose: z.string().nullable(),
  dailyQuestions: z.number().int().positive(),
});

export const preferencesSnapshotSchema = z.strictObject({
  theme: themePreferenceSchema,
  certification: certificationCodeSchema,
  reduceMotion: z.boolean(),
  fontScale: fontScaleSchema,
  gamification: z.boolean(),
  onboarded: z.boolean(),
  profile: learnerProfileSchema,
});

export type PreferencesSnapshot = z.infer<typeof preferencesSnapshotSchema>;

export const defaultPreferencesSnapshot: PreferencesSnapshot = {
  theme: 'system',
  certification: 'CLF-C02',
  reduceMotion: false,
  fontScale: 'normal',
  gamification: true,
  onboarded: false,
  profile: { experience: null, purpose: null, dailyQuestions: 10 },
};

export const storedPreferencesSchema = z.object({
  state: preferencesSnapshotSchema
    .partial()
    .extend({ mode: learningModeSchema.optional() })
    .optional(),
  version: z.number().optional(),
});

export const noteMetaSchema = z.strictObject({
  title: z.string(),
  tags: z.array(z.string()).refine(uniqueValues, 'Duplicate tags'),
  favorite: z.boolean(),
  serviceId: z.string().min(1).nullable(),
});

export const noteMetaMapSchema = z.record(z.string().min(1), noteMetaSchema);

export type NoteMeta = z.infer<typeof noteMetaSchema>;
export type NoteMetaMap = Record<string, NoteMeta>;

export const planTargetSchema = z.strictObject({
  targetAccuracy: z.number().min(0).max(100),
});

const uniqueStrings = z.array(z.string().min(1)).refine(uniqueValues, 'Duplicate values');

export const examAuxiliarySchema = z.strictObject({
  noteMeta: noteMetaMapSchema,
  flashcardFavorites: uniqueStrings,
  serviceBookmarks: uniqueStrings,
  planTarget: planTargetSchema.nullable(),
});

export const auxiliarySnapshotSchema = z.strictObject({
  preferences: preferencesSnapshotSchema,
  exams: z.record(z.string().min(1), examAuxiliarySchema),
});

export type NoteMetaAuxiliary = z.infer<typeof noteMetaSchema>;
export type ExamAuxiliary = z.infer<typeof examAuxiliarySchema>;
export type AuxiliarySnapshot = z.infer<typeof auxiliarySnapshotSchema>;
