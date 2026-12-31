import '../app/zod-config';
import { z } from 'zod';

export const text = z.string().trim().min(1);
export const id = z
  .string()
  .min(1)
  .regex(/^[a-z0-9][a-z0-9._:-]*$/i);
export const dateKey = z.iso.date();
export const isoTimestamp = z.iso.datetime({ offset: true });
export const documentDate = z.union([dateKey, isoTimestamp]);
export const timestamp = z.int().nonnegative().max(8_640_000_000_000_000);
export const count = z.int().nonnegative();
export const positive = z.int().positive();
export const fraction = z.number().min(0).max(1);
export const version = positive;
export const httpUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain });

export function unique<T extends z.ZodType>(schema: T) {
  return z
    .array(schema)
    .refine((values) => new Set(values).size === values.length, 'Duplicate values');
}

export function uniqueIds(values: readonly { id: string }[]) {
  return new Set(values.map(({ id }) => id)).size === values.length;
}

export function sameKeys(actual: readonly string[], expected: readonly string[]) {
  return (
    actual.length === expected.length &&
    new Set(actual).size === actual.length &&
    expected.every((key) => actual.includes(key))
  );
}
