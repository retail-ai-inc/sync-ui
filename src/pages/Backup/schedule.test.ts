import { describeSchedule, formatSchedule, parseSchedule } from './schedule';

it.each([
  ['5 * * * *', 'Hourly at :05'],
  ['0 2 * * *', 'Daily at 02:00'],
  ['30 14 * * 0', 'Sundays at 14:30'],
  ['0 1 31 * *', 'Monthly on day 31 at 01:00'],
])('reads and writes %s', (expression, text) => {
  expect(describeSchedule(expression)).toBe(text);
  const schedule = parseSchedule(expression);
  expect(schedule && formatSchedule(schedule)).toBe(expression);
});

it.each([
  '',
  '*/7 * * * *',
  '0 2 * 1 *',
  '0 2 1 * 1',
  '0 2 * * 7',
  '0 2 * * 1-5',
  '60 2 * * *',
  '0 24 * * *',
  '0 2 0 * *',
  '0 0 2 * * *',
])('leaves "%s" as an expression', (expression) => {
  expect(parseSchedule(expression)).toBeUndefined();
  expect(describeSchedule(expression)).toBe(expression);
});

it('describes a steady interval but edits it as an expression', () => {
  expect(describeSchedule('*/15 * * * *')).toBe('Every 15 minutes');
  expect(parseSchedule('*/15 * * * *')).toBeUndefined();
});
