import Dexie from 'dexie';
import { DB_VERSION } from '../schemas/database';
import {
  assertCurrentContext,
  isCurrentContext,
  useLearningContext,
} from '../stores/learning-context';
import type { LearningContext, LearningMode } from '../types/context';
import type { DatabaseRows, TableName } from '../types/learning';

const stores = {
  userSettings: 'id',
  examProfiles: 'id, &examId',
  learningGoals: 'id, examId',
  studySessions: 'id, examId, [examId+startedAt]',
  answerHistories: 'id, examId, sessionId, [examId+questionId], [examId+answeredAt]',
  questionProgress: 'id, examId, &[examId+questionId]',
  reviewSchedules: 'id, examId, &[examId+questionId], [examId+dueAt]',
  bookmarks: 'id, examId, &[examId+questionId]',
  notes: 'id, examId, [examId+questionId]',
  flashcardProgress: 'id, examId, &[examId+cardId], [examId+dueAt]',
  mockExamSessions: 'id, examId, [examId+startedAt]',
  mockExamResults: 'id, examId, [examId+submittedAt]',
  dailyStats: 'id, examId, &[examId+dateKey]',
  achievements: 'id, examId, &[examId+badgeId]',
  xpTransactions: 'id, examId, [examId+subjectId], [examId+dateKey]',
  learningPlans: 'id, examId',
  contentVersions: 'id, examId, &[examId+kind+contentId]',
} satisfies Record<TableName, string>;

export const tableNames = Object.keys(stores) as TableName[];
export const scopedTables = tableNames.filter((table) => table !== 'userSettings');

export function recordKey(...parts: string[]) {
  return JSON.stringify(parts);
}

export class CloudDrillDatabase<M extends LearningMode> extends Dexie {
  readonly mode: M;
  constructor(mode: M) {
    super(mode === 'demo' ? 'CloudDrillDemoDB' : 'CloudDrillDB');
    this.mode = mode;
    this.version(DB_VERSION).stores(stores);
  }

  rows<K extends TableName>(table: K) {
    return this.table<DatabaseRows[K], string>(table);
  }
}

export const personalDb = new CloudDrillDatabase('personal');
export const demoDb = new CloudDrillDatabase('demo');

export function databaseFor(context: LearningContext) {
  return context.mode === 'demo' ? demoDb : personalDb;
}

export async function learningTransaction<T>(
  context: LearningContext,
  mode: 'r' | 'rw',
  tables: readonly TableName[],
  run: (db: CloudDrillDatabase<LearningMode>) => Promise<T>,
) {
  assertCurrentContext(context);
  const db = databaseFor(context);
  let transaction: typeof Dexie.currentTransaction;
  const unsubscribe = useLearningContext.subscribe(() => {
    if (!isCurrentContext(context) && transaction?.active) transaction.abort();
  });
  try {
    const result = await db.transaction(
      mode,
      tables.map((name) => db.rows(name)),
      async () => {
        assertCurrentContext(context);
        transaction = Dexie.currentTransaction;
        const value = await run(db);
        assertCurrentContext(context);
        return value;
      },
    );
    assertCurrentContext(context);
    return result;
  } catch (error) {
    assertCurrentContext(context);
    throw error;
  } finally {
    unsubscribe();
  }
}
