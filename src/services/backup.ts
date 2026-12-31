import { learningTransaction, scopedTables, tableNames } from '../repositories/database';
import type { CloudDrillDatabase } from '../repositories/database';
import { backupSchema, DB_VERSION } from '../schemas/database';
import type { LearningContext, LearningMode } from '../types/context';
import type { Backup, BackupTables, TableName } from '../types/learning';
import { readAuxiliarySnapshot, restoreAuxiliarySnapshot } from './auxiliary';

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const textEncoder = new TextEncoder();

export function backupByteLength(serialized: string) {
  return textEncoder.encode(serialized).length;
}

export function assertBackupSize(byteLength: number) {
  if (byteLength > MAX_BACKUP_BYTES) {
    throw new Error(
      `バックアップサイズが上限（${MAX_BACKUP_BYTES / (1024 * 1024)}MB）を超えています。`,
    );
  }
}

export async function readAllTables(db: CloudDrillDatabase<LearningMode>) {
  const entries = await Promise.all(
    tableNames.map(async (name) => [name, await db.rows(name).toArray()] as const),
  );
  return Object.fromEntries(entries) as BackupTables;
}

export async function replaceTables(db: CloudDrillDatabase<LearningMode>, tables: BackupTables) {
  function put<K extends TableName>(name: K) {
    return db.rows(name).bulkAdd(tables[name]);
  }
  // Call from the same rw transaction so any storage error restores the previous data.
  for (const name of tableNames) {
    await db.rows(name).clear();
    await put(name);
  }
}

export function exportBackup(context: LearningContext, now = Date.now()) {
  return learningTransaction(context, 'r', tableNames, async (db) => {
    const backup: Backup = {
      format: 'clouddrill-backup',
      backupVersion: 1,
      dbVersion: DB_VERSION,
      mode: context.mode,
      exportedAt: new Date(now).toISOString(),
      tables: await readAllTables(db),
      ...(context.mode === 'personal'
        ? { auxiliary: readAuxiliarySnapshot('personal') }
        : {}),
    };
    // 非整形JSONで書き出し、大容量データでも上限内に収まりやすくする。
    const serialized = JSON.stringify(backupSchema.parse(backup));
    assertBackupSize(backupByteLength(serialized));
    return serialized;
  });
}

export function importBackup(context: LearningContext, source: string) {
  assertBackupSize(backupByteLength(source));
  const backup = backupSchema.parse(JSON.parse(source));
  if (backup.mode !== context.mode) throw new Error('Backup mode does not match the learning mode');
  if (context.mode === 'demo') throw new Error('Backup import is available in personal mode only');
  return learningTransaction(context, 'rw', tableNames, (db) =>
    replaceTables(db, backup.tables),
  ).then(() =>
    backup.auxiliary
      ? restoreAuxiliarySnapshot('personal', backup.auxiliary)
      : { restoredCount: 0, failedKeys: [] },
  );
}

function csvCell(value: string | number | boolean) {
  let text = String(value);
  // Neutralize spreadsheet formula prefixes (including full-width variants) while retaining quoted field contents.
  if (
    typeof value === 'string' &&
    (/^\s*[=+@\-＝＋－＠]/.test(text) || /^[\t\r\n]/.test(text))
  )
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function exportHistoryCsv(
  context: LearningContext,
  options: { allQualifications?: boolean } = {},
) {
  return learningTransaction(context, 'r', ['answerHistories'], async (db) => {
    const table = db.rows('answerHistories');
    const rows = await (
      options.allQualifications
        ? table.toCollection()
        : table.where('examId').equals(context.examId)
    ).sortBy('answeredAt');
    const headers = [
      'examId',
      'questionId',
      'questionVersion',
      'sessionId',
      'answeredAt',
      'dateKey',
      'domain',
      'difficulty',
      'question',
      'selectedAnswers',
      'correctAnswers',
      'correct',
      'durationMs',
    ];
    return (
      [
        headers.map(csvCell).join(','),
        ...rows.map(
          ({ examId, questionId, sessionId, answeredAt, dateKey, durationMs, snapshot }) =>
            [
              examId,
              questionId,
              snapshot.questionVersion,
              sessionId,
              new Date(answeredAt).toISOString(),
              dateKey,
              snapshot.domain,
              snapshot.difficulty,
              snapshot.question,
              JSON.stringify(snapshot.selectedAnswers),
              JSON.stringify(snapshot.correctAnswers),
              snapshot.correct,
              durationMs,
            ]
              .map(csvCell)
              .join(','),
        ),
      ].join('\r\n') + '\r\n'
    );
  });
}

export function resetLearningData(context: LearningContext, scope: 'qualification' | 'all') {
  return learningTransaction(
    context,
    'rw',
    scope === 'all' ? tableNames : scopedTables,
    async (db) => {
      if (scope === 'all') {
        for (const name of tableNames) await db.rows(name).clear();
      } else {
        for (const name of scopedTables)
          await db.rows(name).where('examId').equals(context.examId).delete();
      }
    },
  );
}

export async function estimateStorage() {
  const storage = globalThis.navigator?.storage;
  if (!storage?.estimate) return null;
  try {
    const { usage, quota } = await storage.estimate();
    return { usage: usage ?? null, quota: quota ?? null };
  } catch {
    return null;
  }
}
