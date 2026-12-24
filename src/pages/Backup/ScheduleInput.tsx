import { Input, Select, TimePicker } from 'antd';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { formatSchedule, parseSchedule, weekdays, type Schedule } from './schedule';

type Kind = Schedule['kind'] | 'custom';

interface Props {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
}

const kinds: { value: Kind; label: string }[] = [
  { value: 'hourly', label: 'Every hour' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'custom', label: 'Custom (cron)' },
];

/** Edits a cron expression as a frequency and a time. Untouched expressions are left alone. */
export default function ScheduleInput({ id, value = '', onChange }: Props) {
  const parsed = parseSchedule(value);
  const [custom, setCustom] = useState(!parsed);
  const schedule = parsed ?? { kind: 'daily' as const, minute: 0, hour: 2, day: 1 };
  const kind: Kind = custom || !parsed ? 'custom' : parsed.kind;
  const change = (patch: Partial<Schedule>) =>
    onChange?.(formatSchedule({ ...schedule, ...patch }));

  return (
    <div className="schedule-input">
      <Select
        id={id}
        aria-label="Frequency"
        value={kind}
        options={kinds}
        onChange={(next: Kind) => {
          setCustom(next === 'custom');
          if (next !== 'custom') change({ kind: next, day: 1 });
        }}
      />
      {kind === 'custom' && (
        <Input
          aria-label="Cron expression"
          placeholder="0 2 * * *"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
        />
      )}
      {kind === 'weekly' && (
        <Select
          aria-label="Day of the week"
          value={schedule.day}
          options={weekdays.map((label, day) => ({ value: day, label }))}
          onChange={(day) => change({ day })}
        />
      )}
      {kind === 'monthly' && (
        <Select
          aria-label="Day of the month"
          value={schedule.day}
          options={Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `Day ${i + 1}` }))}
          onChange={(day) => change({ day })}
        />
      )}
      {kind !== 'custom' && (
        <TimePicker
          aria-label="Time"
          allowClear={false}
          needConfirm={false}
          showNow={false}
          format={kind === 'hourly' ? '[minute] mm' : 'HH:mm'}
          value={dayjs().hour(schedule.hour).minute(schedule.minute)}
          onChange={(time) => time && change({ hour: time.hour(), minute: time.minute() })}
        />
      )}
    </div>
  );
}
