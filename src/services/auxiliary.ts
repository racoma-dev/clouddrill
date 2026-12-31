import {
  auxiliarySnapshotSchema,
  defaultPreferencesSnapshot,
  examAuxiliarySchema,
  noteMetaMapSchema,
  planTargetSchema,
  preferencesSnapshotSchema,
  storedPreferencesSchema,
  type AuxiliarySnapshot,
  type ExamAuxiliary,
  type NoteMeta,
  type NoteMetaMap,
  type PreferencesSnapshot,
} from '../schemas/auxiliary';
import type { LearningContext, LearningMode } from '../types/context';

export const LEGACY_PREFERENCES_KEY = 'clouddrill:preferences';
export const PREFERENCES_PREFIX = 'clouddrill:preferences:';
export const ACTIVE_MODE_KEY = 'clouddrill:mode';
export const SESSION_PREFIX = 'clouddrill:session:';
export const NOTE_META_PREFIX = 'clouddrill:note-meta:';
export const FLASHCARD_FAVORITES_PREFIX = 'clouddrill:favorites:flashcards:';
export const SERVICE_BOOKMARKS_PREFIX = 'clouddrill:bookmarks:services:';
export const PLAN_TARGET_PREFIX = 'clouddrill:plan-target:';

export const EXAM_IDS = ['clf-c02', 'saa-c03'] as const;
export const EXAM_AUXILIARY_PREFIXES = [
  NOTE_META_PREFIX,
  FLASHCARD_FAVORITES_PREFIX,
  SERVICE_BOOKMARKS_PREFIX,
  PLAN_TARGET_PREFIX,
] as const;
export const ALL_AUXILIARY_PREFIXES = [
  SESSION_PREFIX,
  ...EXAM_AUXILIARY_PREFIXES,
  PREFERENCES_PREFIX,
] as const;

const AUXILIARY_EVENTS = {
  restored: 'clouddrill:auxiliary-restored',
  cleared: 'clouddrill:auxiliary-cleared',
} as const;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function safeGet(key: string) {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    const target = storage();
    if (!target) return false;
    target.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(key: string) {
  try {
    const target = storage();
    if (!target) return false;
    target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function snapshotFromRaw(raw: string | null) {
  if (!raw) return null;
  const parsed = parseJson(raw);
  if (parsed === undefined) return null;
  const result = storedPreferencesSchema.safeParse(parsed);
  if (!result.success || !result.data.state) return null;
  const { mode, ...values } = result.data.state;
  const snapshot = preferencesSnapshotSchema.safeParse({
    ...defaultPreferencesSnapshot,
    ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)),
  });
  if (!snapshot.success) return null;
  return { snapshot: snapshot.data, mode };
}

export function preferencesKey(mode: LearningMode) {
  return `${PREFERENCES_PREFIX}${mode}`;
}

export function noteMetaKey(mode: LearningMode, examId: string) {
  return `${NOTE_META_PREFIX}${mode}:${examId}`;
}

export function flashcardFavoritesKey(mode: LearningMode, examId: string) {
  return `${FLASHCARD_FAVORITES_PREFIX}${mode}:${examId}`;
}

export function serviceBookmarksKey(mode: LearningMode, examId: string) {
  return `${SERVICE_BOOKMARKS_PREFIX}${mode}:${examId}`;
}

export function planTargetKey(mode: LearningMode, examId: string) {
  return `${PLAN_TARGET_PREFIX}${mode}:${examId}`;
}

export function noteMetaKeyFor(context: LearningContext) {
  return noteMetaKey(context.mode, context.examId);
}

export function flashcardFavoritesKeyFor(context: LearningContext) {
  return flashcardFavoritesKey(context.mode, context.examId);
}

export function serviceBookmarksKeyFor(context: LearningContext) {
  return serviceBookmarksKey(context.mode, context.examId);
}

export function planTargetKeyFor(context: LearningContext) {
  return planTargetKey(context.mode, context.examId);
}

export function readActiveMode(): LearningMode {
  const stored = safeGet(ACTIVE_MODE_KEY);
  if (stored === 'personal' || stored === 'demo') return stored;
  const legacy = fingerprintLegacyMode();
  return legacy ?? 'personal';
}

function fingerprintLegacyMode(): LearningMode | null {
  const parsed = snapshotFromRaw(safeGet(LEGACY_PREFERENCES_KEY));
  return parsed?.mode ?? null;
}

export function writeActiveMode(mode: LearningMode) {
  safeSet(ACTIVE_MODE_KEY, mode);
}

export function readStoredPreferences(mode: LearningMode): PreferencesSnapshot | null {
  const raw = safeGet(preferencesKey(mode));
  if (raw !== null) {
    const parsed = snapshotFromRaw(raw);
    if (parsed) return parsed.snapshot;
    safeRemove(preferencesKey(mode));
    return null;
  }
  const legacy = snapshotFromRaw(safeGet(LEGACY_PREFERENCES_KEY));
  if (legacy && (legacy.mode === mode || (!legacy.mode && mode === 'personal'))) {
    writeStoredPreferences(mode, legacy.snapshot, false);
    return legacy.snapshot;
  }
  return null;
}

export function writeStoredPreferences(
  mode: LearningMode,
  snapshot: PreferencesSnapshot,
  mirror: boolean,
) {
  const serialized = serializePreferences(mode, snapshot);
  safeSet(preferencesKey(mode), serialized);
  if (mirror) safeSet(LEGACY_PREFERENCES_KEY, serialized);
}

export function writePreferencesMirror(mode: LearningMode, snapshot: PreferencesSnapshot) {
  safeSet(LEGACY_PREFERENCES_KEY, serializePreferences(mode, snapshot));
}

function serializePreferences(mode: LearningMode, snapshot: PreferencesSnapshot) {
  const state = { ...preferencesSnapshotSchema.parse(snapshot), mode };
  return JSON.stringify({ state, version: 0 });
}

export function removeStoredPreferences(mode: LearningMode) {
  safeRemove(preferencesKey(mode));
}

export function readExamAuxiliary(mode: LearningMode, examId: string): ExamAuxiliary {
  let noteMeta: NoteMetaMap = {};
  const noteRaw = safeGet(noteMetaKey(mode, examId));
  if (noteRaw !== null) {
    const parsed = parseJson(noteRaw);
    const result = noteMetaMapSchema.safeParse(parsed);
    if (result.success) noteMeta = result.data as NoteMetaMap;
    else safeRemove(noteMetaKey(mode, examId));
  }

  const readIds = (key: string) => {
    const raw = safeGet(key);
    if (raw === null) return [];
    const parsed = parseJson(raw);
    const result = examAuxiliarySchema.shape.flashcardFavorites.safeParse(parsed);
    if (result.success) return result.data;
    safeRemove(key);
    return [];
  };
  const readPlanTarget = () => {
    const key = planTargetKey(mode, examId);
    const raw = safeGet(key);
    if (raw === null) return null;
    const parsed = parseJson(raw);
    const result = planTargetSchema.safeParse(parsed);
    if (result.success) return result.data;
    safeRemove(key);
    return null;
  };
  return {
    noteMeta,
    flashcardFavorites: readIds(flashcardFavoritesKey(mode, examId)),
    serviceBookmarks: readIds(serviceBookmarksKey(mode, examId)),
    planTarget: readPlanTarget(),
  };
}

export function readNoteMetaMap(mode: LearningMode, examId: string): NoteMetaMap {
  return readExamAuxiliary(mode, examId).noteMeta;
}

export function writeNoteMetaMap(mode: LearningMode, examId: string, meta: NoteMetaMap) {
  const parsed = noteMetaMapSchema.safeParse(meta);
  if (!parsed.success) return false;
  return safeSet(noteMetaKey(mode, examId), JSON.stringify(parsed.data));
}

export function noteMetaForWrite(value: NoteMeta): NoteMeta {
  return {
    title: value.title,
    tags: [...new Set(value.tags)],
    favorite: value.favorite,
    serviceId: value.serviceId || null,
  };
}

function keysForMode(mode: LearningMode, includePreferences: boolean) {
  const target = storage();
  if (!target) return [];
  const keys: string[] = [];
  for (const key of Object.keys(target)) {
    if (
      key.startsWith(`${SESSION_PREFIX}${mode}:`) ||
      EXAM_AUXILIARY_PREFIXES.some((prefix) => key.startsWith(`${prefix}${mode}:`)) ||
      (includePreferences && key === preferencesKey(mode))
    ) {
      keys.push(key);
    }
  }
  return keys;
}

export function modeExamIds(mode: LearningMode) {
  const ids = new Set<string>(EXAM_IDS);
  const target = storage();
  if (!target) return [...ids].sort();
  for (const key of Object.keys(target)) {
    for (const prefix of EXAM_AUXILIARY_PREFIXES) {
      const marker = `${prefix}${mode}:`;
      if (key.startsWith(marker) && key.length > marker.length) {
        ids.add(key.slice(marker.length));
      }
    }
  }
  return [...ids].sort();
}

export function readAuxiliarySnapshot(mode: LearningMode): AuxiliarySnapshot {
  const preferences = readStoredPreferences(mode) ?? defaultPreferencesSnapshot;
  const exams = Object.fromEntries(
    modeExamIds(mode).map((examId) => [examId, readExamAuxiliary(mode, examId)]),
  );
  return auxiliarySnapshotSchema.parse({ preferences, exams });
}

export function restoreAuxiliarySnapshot(mode: LearningMode, snapshot: AuxiliarySnapshot) {
  const parsed = auxiliarySnapshotSchema.parse(snapshot);
  const preferences = serializePreferences(mode, parsed.preferences);
  const writes = new Map([[preferencesKey(mode), preferences]]);
  for (const [examId, auxiliary] of Object.entries(parsed.exams)) {
    const { noteMeta, flashcardFavorites, serviceBookmarks, planTarget } = auxiliary;
    if (Object.keys(noteMeta).length) {
      writes.set(noteMetaKey(mode, examId), JSON.stringify(noteMeta));
    }
    if (flashcardFavorites.length) {
      writes.set(flashcardFavoritesKey(mode, examId), JSON.stringify(flashcardFavorites));
    }
    if (serviceBookmarks.length) {
      writes.set(serviceBookmarksKey(mode, examId), JSON.stringify(serviceBookmarks));
    }
    if (planTarget) writes.set(planTargetKey(mode, examId), JSON.stringify(planTarget));
  }
  if (mode === 'personal' && readActiveMode() === mode) {
    writes.set(LEGACY_PREFERENCES_KEY, preferences);
  }

  let restoredCount = 0;
  const failedKeys: string[] = [];
  for (const key of keysForMode(mode, false)) {
    if (!writes.has(key) && !safeRemove(key)) failedKeys.push(key);
  }
  for (const [key, value] of writes) {
    if (safeSet(key, value)) restoredCount++;
    else failedKeys.push(key);
  }
  dispatchAuxiliaryEvent(AUXILIARY_EVENTS.restored, { mode });
  return { restoredCount, failedKeys };
}

function dispatchAuxiliaryEvent(
  name: string,
  detail: { mode: LearningMode; resetPreferences?: boolean },
) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** デモ初期化など、モード単位で補助状態を破棄する。別モードのキーには触れない。 */
export function clearModeAuxiliary(mode: LearningMode, { resetPreferences = true } = {}) {
  for (const key of keysForMode(mode, resetPreferences)) safeRemove(key);
  if (resetPreferences && readActiveMode() === mode) {
    if (mode === 'personal') writePreferencesMirror(mode, defaultPreferencesSnapshot);
    dispatchAuxiliaryEvent(AUXILIARY_EVENTS.cleared, { mode, resetPreferences: true });
  }
}

export function clearExamAuxiliary(mode: LearningMode, examId: string) {
  const target = storage();
  if (!target) return;
  for (const key of Object.keys(target)) {
    const sessionForExam =
      key.startsWith(`${SESSION_PREFIX}${mode}:`) && key.endsWith(`:${examId}`);
    const exact =
      key === noteMetaKey(mode, examId) ||
      key === flashcardFavoritesKey(mode, examId) ||
      key === serviceBookmarksKey(mode, examId) ||
      key === planTargetKey(mode, examId);
    if (sessionForExam || exact) safeRemove(key);
  }
}

export function clearAllAuxiliaryData() {
  const target = storage();
  if (!target) return;
  for (const key of Object.keys(target)) {
    if (
      ALL_AUXILIARY_PREFIXES.some((prefix) => key.startsWith(prefix)) ||
      key === ACTIVE_MODE_KEY ||
      key === LEGACY_PREFERENCES_KEY
    ) {
      safeRemove(key);
    }
  }
}

export const auxiliaryEvents = AUXILIARY_EVENTS;
