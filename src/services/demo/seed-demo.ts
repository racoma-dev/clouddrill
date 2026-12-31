import { scheduleReview } from '../../domain/repetition';
import { selectMockQuestions } from '../../domain/question-selection';
import { seededRandom, shuffle } from '../../domain/random';
import { addDateDays, calculateStudyTime, getDateKey } from '../../domain/scheduling';
import { createAnswerSnapshot } from '../../domain/scoring';
import { recordKey, learningTransaction, tableNames } from '../../repositories/database';
import { addDailyStat, recordAnswer, refreshBadges } from '../../repositories/learning';
import { persistSubmission } from '../../repositories/mock-exams';
import { rowSchemas } from '../../schemas/database';
import type { ContentCatalog, Question } from '../../types/content';
import type { LearningContext } from '../../types/context';
import type { DatabaseRows } from '../../types/learning';

const demoExamIds = ['clf-c02', 'saa-c03'] as const;

function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** dateKey の現地時刻（時:分）に対応する UTC ミリ秒を返す。 */
export function zonedDateTimeToUtc(dateKey: string, hour: number, timeZone: string) {
  const [year, month, day] = dateKey.split('-').map(Number) as [number, number, number];
  const wallTime = Date.UTC(year, month - 1, day, hour, 0, 0);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const offsetAt = (timestamp: number) => {
    const parts = formatter.formatToParts(new Date(timestamp));
    const value = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    const asUtc = Date.UTC(
      value('year'),
      value('month') - 1,
      value('day'),
      value('hour'),
      value('minute'),
      value('second'),
    );
    return asUtc - Math.floor(timestamp / 1000) * 1000;
  };
  let timestamp = wallTime;
  for (let attempt = 0; attempt < 2; attempt += 1) timestamp = wallTime - offsetAt(timestamp);
  return timestamp;
}

function answerOptions(question: Question, correct: boolean) {
  if (correct) return [...question.correctAnswers];
  const incorrect = question.options.find((option) => !question.correctAnswers.includes(option.id));
  return incorrect
    ? [incorrect.id, ...question.correctAnswers.slice(0, question.requiredAnswers - 1)]
    : [];
}

export function generateDemoData(
  catalog: ContentCatalog,
  now: number,
  timeZone = localTimeZone(),
) {
  const today = getDateKey(now, timeZone);
  return demoExamIds.flatMap((examId, index) => {
    const exam = catalog.exams.find((exam) => exam.id === examId);
    if (!exam) return [];
    const questions = catalog.questions
      .filter((question) => question.examId === examId && question.reviewStatus === 'verified')
      .sort((a, b) => (a.id < b.id ? -1 : Number(a.id !== b.id)));
    const cards = catalog.flashcards
      .filter((card) => card.examId === examId && card.reviewStatus === 'verified')
      .sort((a, b) => (a.id < b.id ? -1 : Number(a.id !== b.id)));
    const domains = new Map(exam.domains.map((domain, rank) => [domain.id, rank]));
    const random = seededRandom(6103 + index * 17);
    const nextSeed = () => Math.floor(random() * 2 ** 32);
    const days = Array.from({ length: 60 }, (_, day) => {
      const dateKey = addDateDays(today, day - 59);
      const dayStart = zonedDateTimeToUtc(dateKey, 0, timeZone);
      const scheduledStart = zonedDateTimeToUtc(dateKey, 12, timeZone);
      const active = day === 59 || day % 9 !== 2;
      const requestedMinutes = active ? 6 + Math.floor(random() * 20) : 0;
      const scheduledEnd = scheduledStart + requestedMinutes * 60_000;
      // Today's session must end at or before "now" even when the demo starts
      // before local noon, while still keeping as much study duration as possible
      // inside today's local calendar day.
      const endedAt = Math.min(scheduledEnd, now);
      const start = Math.max(
        dayStart,
        Math.min(scheduledStart, endedAt - requestedMinutes * 60_000),
      );
      const events = Array.from({ length: Math.ceil((endedAt - start) / 50_000) }, (_, tick) => ({
        kind: 'activity' as const,
        at: start + tick * 50_000,
      }));
      const durationMs = calculateStudyTime(events, endedAt, timeZone).durationMs;
      const sessionId = recordKey('demo-practice', examId, dateKey);
      const answers: DatabaseRows['answerHistories'][] =
        active && endedAt > start
          ? shuffle(questions, nextSeed())
              .slice(0, 3 + Math.floor(random() * 4))
              .map((question, offset) => {
                const threshold =
                  0.52 +
                  (day / 59) * 0.26 -
                  (domains.get(question.domain) === index + 1 ? 0.26 : 0);
                const correct = random() < threshold;
                return {
                  id: recordKey(sessionId, question.id),
                  examId,
                  sessionId,
                  questionId: question.id,
                  answeredAt: start + Math.floor(((endedAt - start) * (offset + 1)) / 8),
                  dateKey,
                  durationMs: Math.floor((endedAt - start) / 8),
                  snapshot: createAnswerSnapshot(question, answerOptions(question, correct)),
                };
              })
          : [];
      let mock: { session: DatabaseRows['mockExamSessions']; submittedAt: number } | undefined;
      if ([13, 32, 53].includes(day) && questions.length) {
        const selection = selectMockQuestions(questions, exam, { seed: nextSeed() });
        const startedAt = start + 3_600_000;
        const session = rowSchemas.mockExamSessions.parse({
          id: recordKey('demo-mock', examId, dateKey),
          examId,
          kind: selection.kind,
          startedAt,
          endsAt: startedAt + selection.durationMs,
          lastObservedAt: startedAt,
          submittedAt: null,
          shortened: selection.shortened,
          items: selection.items,
          flaggedIds: [],
          answers: Object.fromEntries(
            selection.items.map(({ question }) => [
              question.id,
              answerOptions(question, random() < 0.57 + day / 160),
            ]),
          ),
        });
        mock = {
          session,
          submittedAt:
            startedAt + Math.min(selection.durationMs, (8 + selection.items.length) * 42_000),
        };
      }
      return { dateKey, start, endedAt, durationMs, answers, sessionId, mock };
    });
    const bookmarks = questions.slice(0, 6).map((question, offset) => ({
      id: recordKey(examId, question.id),
      examId,
      questionId: question.id,
      createdAt: days[40 + offset]!.start,
    }));
    const notes = questions.slice(0, 4).map((question, offset) => {
      const at = days[45 + offset]!.start;
      const sampleNotes = [
        '条件を一つずつ読み分ける。',
        '選択肢で前提条件が変わる箇所を復習する。',
        '似たサービスと比較し、使い分けの理由を説明する。',
        '解説を読んだあと、用語を確認して解き直す。',
      ];
      return {
        id: recordKey(examId, 'demo-note', question.id),
        examId,
        questionId: question.id,
        body: sampleNotes[offset]!,
        createdAt: at,
        updatedAt: at,
      };
    });
    const goal = {
      id: examId,
      examId,
      examDate: addDateDays(today, 28),
      weekdayMinutes: 20,
      weekendMinutes: 35,
      studyDays: [0, 1, 2, 3, 4, 5, 6],
      updatedAt: now,
    };
    return [{ examId, days, bookmarks, notes, goal, cards }];
  });
}

export function seedDemo(
  context: LearningContext<'demo'>,
  catalog: ContentCatalog,
  options: { now?: number; reset?: boolean; timeZone?: string } = {},
) {
  if (context.mode !== 'demo')
    throw new Error('Demo initialization requires the demo learning mode');
  const now = options.now ?? Date.now();
  const timeZone = options.timeZone ?? localTimeZone();
  return learningTransaction(context, 'rw', tableNames, async (db) => {
    if (db.mode !== 'demo' || db.name !== 'CloudDrillDemoDB')
      throw new Error('Invalid demo database');
    const settings = db.rows('userSettings');
    if (!options.reset && (await settings.get('settings'))) return false;
    const demo = generateDemoData(catalog, now, timeZone);
    if (!demo.length) return false;
    for (const table of tableNames) await db.rows(table).clear();
    for (const { examId, days, bookmarks, notes, goal, cards } of demo) {
      await db.rows('examProfiles').add({
        id: examId,
        examId,
        startedAt: days[0]!.start,
        updatedAt: now,
        completedStageIds: [],
        completedLessonIds: [],
      });
      await db.rows('learningGoals').add(goal);
      await db.rows('bookmarks').bulkAdd(bookmarks);
      await db.rows('notes').bulkAdd(notes);
      for (const day of days) {
        const { answers, dateKey, start, endedAt, sessionId, durationMs, mock } = day;
        await addDailyStat(db, examId, dateKey, { durationMs });
        if (durationMs) {
          await db.rows('studySessions').add({
            id: sessionId,
            examId,
            kind: 'practice',
            startedAt: start,
            endedAt,
            durationMs,
            questionIds: answers.map((answer) => answer.questionId),
          });
        }
        for (const answer of answers) await recordAnswer(db, answer, { timeZone });
        if (mock) await persistSubmission(db, mock.session, mock.submittedAt, timeZone);
      }
      for (const [index, card] of cards.slice(0, 12).entries()) {
        const dateKey = days[39 + index]!.dateKey;
        const ratedAt = days[39 + index]!.start;
        await db.rows('flashcardProgress').add({
          id: recordKey(examId, card.id),
          examId,
          cardId: card.id,
          ...scheduleReview(undefined, 'good', ratedAt, timeZone),
          ratings: [{ id: recordKey('demo-card', card.id), rating: 'good', ratedAt }],
        });
        await addDailyStat(db, examId, dateKey, { flashcardCount: 1 });
      }
      await refreshBadges(db, examId, now, getDateKey(now, timeZone));
    }
    await settings.add({
      id: 'settings',
      theme: 'system',
      activeExamId: context.examId,
      reduceMotion: false,
      dailyReviewLimit: 30,
      timeZone,
      updatedAt: now,
    });
    return true;
  });
}
