export interface Schedule {
  kind: 'hourly' | 'daily' | 'weekly' | 'monthly';
  minute: number;
  hour: number;
  /** A weekday from 0 (Sunday) for a weekly schedule, a day of the month for a monthly one. */
  day: number;
}

export const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const number = (text: string, min: number, max: number) => {
  if (!/^\d{1,2}$/.test(text)) return undefined;
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
};

/** Read the schedules the form can offer. Any other expression stays as text. */
export function parseSchedule(expression: string): Schedule | undefined {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return undefined;
  const minute = number(fields[0], 0, 59);
  if (minute === undefined || fields[3] !== '*') return undefined;
  const [, , date, , weekday] = fields;
  if (fields[1] === '*') {
    return date === '*' && weekday === '*'
      ? { kind: 'hourly', minute, hour: 0, day: 1 }
      : undefined;
  }
  const hour = number(fields[1], 0, 23);
  if (hour === undefined) return undefined;
  if (date === '*' && weekday === '*') return { kind: 'daily', minute, hour, day: 1 };
  if (date === '*') {
    const day = number(weekday, 0, 6);
    return day === undefined ? undefined : { kind: 'weekly', minute, hour, day };
  }
  const day = weekday === '*' ? number(date, 1, 31) : undefined;
  return day === undefined ? undefined : { kind: 'monthly', minute, hour, day };
}

export function formatSchedule({ kind, minute, hour, day }: Schedule) {
  switch (kind) {
    case 'hourly':
      return `${minute} * * * *`;
    case 'weekly':
      return `${minute} ${hour} * * ${day}`;
    case 'monthly':
      return `${minute} ${hour} ${day} * *`;
    default:
      return `${minute} ${hour} * * *`;
  }
}

/** A cron expression as a sentence, falling back to the expression itself. */
export function describeSchedule(expression: string) {
  const schedule = parseSchedule(expression);
  if (!schedule) {
    const every = /^\*\/([1-9]\d?) \* \* \* \*$/.exec(expression.trim())?.[1];
    // Cron restarts the count each hour, so only a divisor of 60 is a steady interval.
    return every && 60 % Number(every) === 0 ? `Every ${every} minutes` : expression;
  }
  const { kind, minute, hour, day } = schedule;
  const pad = (value: number) => String(value).padStart(2, '0');
  const time = `${pad(hour)}:${pad(minute)}`;
  if (kind === 'hourly') return `Hourly at :${pad(minute)}`;
  if (kind === 'weekly') return `${weekdays[day]}s at ${time}`;
  if (kind === 'monthly') return `Monthly on day ${day} at ${time}`;
  return `Daily at ${time}`;
}
