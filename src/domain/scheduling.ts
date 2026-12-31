export const DAY_MS = 86_400_000;
export const INACTIVITY_MS = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

export function getDateKey(at: number, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      calendar: 'iso8601',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  const fields = formatter.formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    fields.find((field) => field.type === type)!.value;
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
}

export function addDateDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekday(date: string) {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}

export interface StudyEvent {
  at: number;
  kind: 'activity' | 'visible' | 'hidden';
}

// Each interaction opens at most 60 seconds of visible study. Overlapping windows count once.
export function calculateStudyTime(
  events: readonly StudyEvent[],
  endedAt: number,
  timeZone: string,
) {
  const byDate = new Map<string, number>();
  let start: number | undefined;
  let lastActivity = 0;
  let visible = true;

  function close(until: number) {
    if (start === undefined) return;
    let cursor = start;
    start = undefined;
    const end = Math.min(until, lastActivity + INACTIVITY_MS);
    while (cursor < end) {
      const key = getDateKey(cursor, timeZone);
      let boundary = end;
      if (getDateKey(end - 1, timeZone) !== key) {
        let low = cursor + 1;
        while (low < boundary) {
          const mid = low + Math.floor((boundary - low) / 2);
          if (getDateKey(mid, timeZone) === key) low = mid + 1;
          else boundary = mid;
        }
      }
      byDate.set(key, (byDate.get(key) ?? 0) + boundary - cursor);
      cursor = boundary;
    }
  }

  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    if (event.at > endedAt) break;
    if (event.kind === 'hidden') {
      close(event.at);
      visible = false;
    } else if (event.kind === 'visible') {
      visible = true;
    } else if (visible) {
      if (start !== undefined && event.at > lastActivity + INACTIVITY_MS) close(event.at);
      start ??= event.at;
      lastActivity = event.at;
    }
  }
  close(endedAt);
  return {
    durationMs: Array.from(byDate.values()).reduce((total, ms) => total + ms, 0),
    byDate: Object.fromEntries(byDate),
  };
}

export function calculateStreak(dateKeys: Iterable<string>, today: string) {
  const dates = new Set(Array.from(dateKeys).filter((date) => date <= today));
  let current = 0;
  let date = dates.has(today) ? today : addDateDays(today, -1);
  while (dates.has(date)) {
    current++;
    date = addDateDays(date, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const day of [...dates].sort()) {
    run = previous && addDateDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(run, longest);
    previous = day;
  }
  return { current, longest };
}
