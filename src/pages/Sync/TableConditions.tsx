import React, { useState } from 'react';
import { Input, Select } from 'antd';
import { useIntl } from '@umijs/max';
import FilterEditor from '@/components/FilterEditor';
import type { Condition } from '@/services/ant-design-pro/syncTypes';

const blank = { field: '', operator: '=', value: '' };

interface Props {
  table: string;
  fields: string[];
  conditions: Condition[];
  add: (condition: Condition) => void;
  replace: (old: Condition, condition: Condition) => void;
  remove: (condition: Condition) => void;
}

export default function TableConditions({
  table,
  fields,
  conditions,
  add,
  replace,
  remove,
}: Props) {
  const intl = useIntl();
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<Condition>();
  const { field, operator, value } = draft;
  const date = operator === 'dateRange';
  const period = (name: string) =>
    intl.formatMessage({ id: 'pages.sync.' + name.toLowerCase(), defaultMessage: name });
  const load = (condition?: Condition) => {
    setEditing(condition);
    setDraft(condition ?? blank);
  };
  // An edit applies at once, so saving the task cannot leave it behind.
  const change = (patch: Partial<Condition>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (!editing || !next.field.trim()) return;
    const condition = { ...editing, ...next };
    replace(editing, condition);
    setEditing(condition);
  };
  const submit = () => {
    if (editing) return load();
    if (!field.trim()) return;
    add({ table, field, operator, value });
    setDraft({ field: '', operator, value: date ? 'daily' : '' });
  };

  return (
    <FilterEditor
      help="Limits the rows counted by monitoring. It does not limit what is replicated."
      fields={fields}
      field={field}
      onField={(name) => change({ field: name })}
      operators={[
        ...['=', '!=', '>', '>=', '<', '<='].map((op) => ({ value: op, label: op })),
        { value: 'dateRange', label: 'date range' },
      ]}
      operator={operator}
      onOperator={(op) => {
        // The comparisons share a text value. A date range has its own list.
        const same = !date && op !== 'dateRange';
        change({ operator: op, value: same ? value : op === 'dateRange' ? 'daily' : '' });
      }}
      onAdd={submit}
      emptyText="No conditions. Monitoring counts every row."
      rows={conditions.map((condition) => ({
        field: condition.field,
        operator: condition.operator === 'dateRange' ? 'date range' : condition.operator,
        value: condition.operator === 'dateRange' ? period(condition.value) : condition.value,
        onEdit: () => load(condition),
        onRemove: () => {
          if (condition === editing) load();
          remove(condition);
        },
      }))}
      editing={editing && conditions.indexOf(editing)}
      onDone={() => load()}
    >
      {date ? (
        <Select
          aria-label="Date range"
          value={value}
          onChange={(name) => change({ value: name })}
          options={['Yesterday', 'daily', 'weekly', 'monthly'].map((name) => ({
            value: name,
            label: period(name),
          }))}
        />
      ) : (
        <Input
          placeholder="Value"
          value={value}
          onChange={(event) => change({ value: event.target.value })}
          onPressEnter={submit}
          autoComplete="off"
        />
      )}
    </FilterEditor>
  );
}
