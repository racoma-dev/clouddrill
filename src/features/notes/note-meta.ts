import type { LearningContext } from '@/types/context';
import type { NoteMeta, NoteMetaMap } from '@/schemas/auxiliary';
import {
  NOTE_META_PREFIX,
  noteMetaKey as auxiliaryNoteMetaKey,
  readNoteMetaMap,
  writeNoteMetaMap,
} from '@/services/auxiliary';

export { NOTE_META_PREFIX };
export type { NoteMeta, NoteMetaMap };

export function emptyNoteMeta(): NoteMeta {
  return { title: '', tags: [], favorite: false, serviceId: null };
}

export function noteMetaKey(context: LearningContext) {
  return auxiliaryNoteMetaKey(context.mode, context.examId);
}

export function readNoteMeta(context: LearningContext): NoteMetaMap {
  return readNoteMetaMap(context.mode, context.examId);
}

export function writeNoteMeta(context: LearningContext, meta: NoteMetaMap) {
  return writeNoteMetaMap(context.mode, context.examId, meta);
}

export function parseTags(value: string) {
  return [
    ...new Set(
      value
        .split(/[,、\n]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}
