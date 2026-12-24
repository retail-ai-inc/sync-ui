import { useIntl } from '@umijs/max';
import { Input, Select, message } from 'antd';
import React, { useState } from 'react';
import FilterEditor from '@/components/FilterEditor';
import type { BackupQuery, BackupRequest } from '@/services/ant-design-pro/backup';
import { addFilter, removeFilter, type QueryField } from './queries';

interface Props {
  sourceType: BackupRequest['sourceType'];
  query: BackupQuery;
  rows: QueryField[];
  fields: string[];
  applyTo: string[];
  onChange: (query: BackupQuery) => void;
}

const operators = [
  ['eq', '='],
  ['gt', '>'],
  ['gte', '>='],
  ['lt', '<'],
  ['lte', '<='],
  ['ne', '!='],
  ['in', 'in'],
  ['nin', 'not in'],
  ['dateRange', 'date range'],
].map(([value, label]) => ({ value, label }));

// Sync's MySQL exporter accepts scalar equality and daily date windows.
const mysqlOperators = operators.filter(({ value }) => value === 'eq' || value === 'dateRange');

export default function QueryBuilder({
  sourceType,
  query,
  rows,
  fields,
  applyTo,
  onChange,
}: Props) {
  const mysql = sourceType === 'mysql';
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id: 'pages.backup.' + id });
  const [field, setField] = useState('');
  const [operator, setOperator] = useState('eq');
  const [value, setValue] = useState('');

  function add() {
    if (!field.trim()) return;
    if (mysql && !/^[A-Za-z_][A-Za-z0-9_$]*$/.test(field)) {
      message.error(
        'Enter a single MySQL column name using letters, digits, underscores or dollar signs. Start with a letter or underscore.',
      );
      return;
    }
    try {
      onChange(addFilter(query, applyTo, field, operator, value));
    } catch (error) {
      message.error(
        error instanceof SyntaxError
          ? 'Enter a JSON array or a comma-separated list.'
          : error instanceof Error
            ? error.message
            : 'Could not add condition.',
      );
      return;
    }
    setField('');
    setOperator('eq');
    setValue('');
  }

  const describe = (row: QueryField) => {
    const known = operators.find((item) => item.value === row.operator);
    return known?.label ?? row.operator;
  };

  // A stored window reads better as words than as its offsets.
  const valueText = ({ operator: op, value: text }: QueryField) => {
    if (op !== 'dateRange') return text;
    const { type, startOffset, endOffset } = JSON.parse(text);
    if (type !== 'daily' || endOffset !== 0 || !(startOffset < 0)) return text;
    return startOffset === -1 ? 'yesterday' : `last ${-startOffset} days`;
  };

  return (
    <FilterEditor
      help={
        applyTo.length > 1
          ? `New conditions apply to all ${applyTo.length} matching tables.`
          : mysql
            ? 'Only matching rows are exported. MySQL supports equality and date ranges.'
            : 'Only matching rows are exported.'
      }
      fields={fields}
      field={field}
      onField={setField}
      operators={mysql ? mysqlOperators : operators}
      operator={operator}
      onOperator={(op) => {
        setOperator(op);
        setValue(op === 'dateRange' ? '1' : '');
      }}
      onAdd={add}
      disabled={!applyTo.length}
      emptyText="No conditions. Every row is exported."
      rows={rows.map((row) => ({
        field: row.field,
        operator: describe(row),
        value: valueText(row),
        onRemove: () => onChange(removeFilter(query, row)),
      }))}
    >
      {operator === 'dateRange' ? (
        <Select
          value={value}
          aria-label="Date range"
          onChange={setValue}
          options={[
            { value: '1', label: t('dateRange.yesterday') },
            { value: '7', label: t('dateRange.last7days') },
            { value: '30', label: t('dateRange.last30days') },
          ]}
        />
      ) : (
        <Input
          placeholder={
            operator === 'in' || operator === 'nin' ? 'Values separated by commas' : 'Value'
          }
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onPressEnter={add}
        />
      )}
    </FilterEditor>
  );
}
