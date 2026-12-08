const bounds = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]] as const;
const kst = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul', hourCycle: 'h23', hour: 'numeric', minute: 'numeric',
  day: 'numeric', month: 'numeric', weekday: 'short',
});
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface CronField {
  values: Set<number>;
  wildcard: boolean;
}

function parseField(field: string, min: number, max: number): CronField | null {
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const match = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(part);
    if (!match) return null;
    const [, start, end, interval] = match;
    if (start === '*' ? end !== undefined : interval !== undefined && end === undefined) return null;
    const from = start === '*' ? min : Number(start);
    const through = start === '*' ? max : Number(end ?? start);
    const step = Number(interval ?? 1);
    if (from < min || through > max || from > through || step < 1) return null;
    for (let value = from; value <= through; value += step) values.add(value);
  }
  return { values, wildcard: field.startsWith('*') };
}

export function parseCron(expression: string): CronField[] | null {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== bounds.length || expression.length > 256) return null;
  const fields = bounds.map(([min, max], index) => parseField(parts[index], min, max));
  if (fields.some((field) => field === null)) return null;
  return fields as CronField[];
}

export function matchesCron(cron: CronField[], date: Date): boolean {
  const local = Object.fromEntries(kst.formatToParts(date).map(({ type, value }) => [type, value]));
  const [minute, hour, day, month, weekday] = cron;
  if (!minute.values.has(Number(local.minute)) || !hour.values.has(Number(local.hour)) ||
      !month.values.has(Number(local.month))) return false;
  const dayMatches = day.values.has(Number(local.day));
  const weekdayNumber = weekdays.indexOf(local.weekday);
  const weekdayMatches = weekday.values.has(weekdayNumber) || (weekdayNumber === 0 && weekday.values.has(7));
  return day.wildcard || weekday.wildcard ? dayMatches && weekdayMatches : dayMatches || weekdayMatches;
}
