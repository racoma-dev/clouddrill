import { calculateStudyTime, getDateKey } from '../domain/scheduling';
import type { StudyEvent } from '../domain/scheduling';
import { rowSchemas } from '../schemas/database';
import type { LearningContext } from '../types/context';
import type { DatabaseRows } from '../types/learning';
import { learningTransaction, recordKey } from './database';
import { addDailyStat, addXp, refreshBadges } from './learning';

export function completeStudySession(
  context: LearningContext,
  input: {
    sessionId: string;
    kind: Exclude<DatabaseRows['studySessions']['kind'], 'mock'>;
    startedAt: number;
    endedAt: number;
    events: readonly StudyEvent[];
    timeZone: string;
    questionIds?: readonly string[];
  },
) {
  return learningTransaction(
    context,
    'rw',
    ['studySessions', 'dailyStats', 'xpTransactions', 'achievements'],
    async (db) => {
      const table = db.rows('studySessions');
      const id = recordKey(context.examId, 'study', input.sessionId);
      const previous = await table.get(id);
      if (previous?.endedAt != null) return previous;
      const timing = calculateStudyTime(
        input.events.filter((event) => event.at >= input.startedAt),
        input.endedAt,
        input.timeZone,
      );
      const row = rowSchemas.studySessions.parse({
        id,
        examId: context.examId,
        kind: input.kind,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationMs: timing.durationMs,
        questionIds: [...new Set(input.questionIds)],
      });
      await table.put(row);
      for (const [dateKey, durationMs] of Object.entries(timing.byDate)) {
        await addDailyStat(db, context.examId, dateKey, { durationMs });
      }
      await refreshBadges(
        db,
        context.examId,
        input.endedAt,
        getDateKey(input.endedAt, input.timeZone),
      );
      return row;
    },
  );
}

export function completeMilestone(
  context: LearningContext,
  input: {
    id: string;
    kind: 'stage' | 'lesson' | 'mission';
    now: number;
    timeZone: string;
  },
) {
  return learningTransaction(
    context,
    'rw',
    ['examProfiles', 'dailyStats', 'xpTransactions', 'achievements'],
    async (db) => {
      const { examId } = context;
      const dateKey = getDateKey(input.now, input.timeZone);
      if (input.kind !== 'mission') {
        const profiles = db.rows('examProfiles');
        const profile = (await profiles.get(examId)) ?? {
          id: examId,
          examId,
          startedAt: input.now,
          updatedAt: input.now,
          completedStageIds: [],
          completedLessonIds: [],
        };
        const list =
          input.kind === 'stage' ? profile.completedStageIds : profile.completedLessonIds;
        if (list.includes(input.id)) return;
        list.push(input.id);
        profile.updatedAt = Math.max(profile.updatedAt, input.now);
        await profiles.put(rowSchemas.examProfiles.parse(profile));
      }
      if (input.kind === 'lesson') {
        await addDailyStat(db, examId, dateKey, { lessonCount: 1 });
      } else {
        await addXp(db, {
          kind: input.kind,
          eventId: input.id,
          subjectId: input.id,
          examId,
          at: input.now,
          dateKey,
        });
      }
      await refreshBadges(db, examId, input.now, dateKey);
    },
  );
}
