import React, { useState } from 'react';
import { Input, Select } from 'antd';
import { useIntl } from '@umijs/max';
import FilterEditor from '@/components/FilterEditor';
import type { Condition } from '@/services/ant-design-pro/syncTypes';

interface Props {
  table: string;
  fields: string[];
  conditions: Condition[];
  add: (condition: Condition) => void;
  remove: (condition: Condition) => void;
}

export default function TableConditions({ table, fields, conditions, add, remove }: Props) {
  const intl = useIntl();
  const [field, setField] = useState('');
  const [operator, setOperator] = useState('=');
  const [value, setValue] = useState('');
  const date = operator === 'dateRange';
  const period = (name: string) =>
    intl.formatMessage({ id: 'pages.sync.' + name.toLowerCase(), defaultMessage: name });
  const submit = () => {
    if (!field.trim()) return;
    add({ table, field, operator, value });
    setField('');
    setValue(date ? 'daily' : '');
  };

  return (
    <FilterEditor
      help="Limits the rows counted by monitoring. It does not limit what is replicated."
      fields={fields}
      field={field}
      onField={setField}
      operators={[
        ...['=', '!=', '>', '>=', '<', '<='].map((op) => ({ value: op, label: op })),
        { value: 'dateRange', label: 'date range' },
      ]}
      operator={operator}
      onOperator={(op) => {
        setOperator(op);
        setValue(op === 'dateRange' ? 'daily' : '');
      }}
      onAdd={submit}
      emptyText="No conditions. Monitoring counts every row."
      rows={conditions.map((condition) => ({
        field: condition.field,
        operator: condition.operator === 'dateRange' ? 'date range' : condition.operator,
        value: condition.operator === 'dateRange' ? period(condition.value) : condition.value,
        onRemove: () => remove(condition),
      }))}
    >
      {date ? (
        <Select
          aria-label="Date range"
          value={value}
          onChange={setValue}
          options={['Yesterday', 'daily', 'weekly', 'monthly'].map((name) => ({
            value: name,
            label: period(name),
          }))}
        />
      ) : (
        <Input
          placeholder="Value"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onPressEnter={submit}
          autoComplete="off"
        />
      )}
    </FilterEditor>
  );
}
