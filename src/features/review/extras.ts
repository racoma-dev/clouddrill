import { z } from 'zod';
import { readLocal, writeLocal } from '@/app/learning';
import {
  FLASHCARD_FAVORITES_PREFIX,
  SERVICE_BOOKMARKS_PREFIX,
  flashcardFavoritesKeyFor,
  serviceBookmarksKeyFor,
} from '@/services/auxiliary';
import type { LearningContext } from '@/types/context';

export { FLASHCARD_FAVORITES_PREFIX, SERVICE_BOOKMARKS_PREFIX };

const idListSchema = z.array(z.string().min(1));

export function flashcardFavoritesKey(context: LearningContext) {
  return flashcardFavoritesKeyFor(context);
}

function readIdList(key: string): string[] {
  const value = readLocal<unknown>(key);
  if (value === null) return [];
  const parsed = idListSchema.safeParse(value);
  if (!parsed.success) {
    writeLocal(key, null);
    return [];
  }
  return [...new Set(parsed.data)];
}

export function readFlashcardFavorites(context: LearningContext): string[] {
  return readIdList(flashcardFavoritesKey(context));
}

export function writeFlashcardFavorites(context: LearningContext, ids: readonly string[]) {
  return writeLocal(flashcardFavoritesKey(context), [...new Set(ids)]);
}

export function serviceBookmarksKey(context: LearningContext) {
  return serviceBookmarksKeyFor(context);
}

export function readServiceBookmarks(context: LearningContext): string[] {
  return readIdList(serviceBookmarksKey(context));
}

export function writeServiceBookmarks(context: LearningContext, ids: readonly string[]) {
  return writeLocal(serviceBookmarksKey(context), [...new Set(ids)]);
}
