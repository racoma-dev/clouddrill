import type { z } from 'zod';
import type { answerSnapshotSchema, backupSchema, rowSchemas } from '../schemas/database';

export type AnswerSnapshot = z.infer<typeof answerSnapshotSchema>;
export type TableName = keyof typeof rowSchemas;
export type DatabaseRows = { [K in TableName]: z.infer<(typeof rowSchemas)[K]> };
export type Backup = z.infer<typeof backupSchema>;
export type BackupTables = { [K in TableName]: DatabaseRows[K][] };
export type MockExamSession = DatabaseRows['mockExamSessions'];
export type MockExamResult = DatabaseRows['mockExamResults'];
export type XpTransaction = DatabaseRows['xpTransactions'];
