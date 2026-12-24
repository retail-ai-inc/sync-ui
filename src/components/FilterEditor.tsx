import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { AutoComplete, Button, Input, Select } from 'antd';
import React from 'react';

interface Props {
  help: React.ReactNode;
  /** Known field names, offered as suggestions. Any other name can be typed. */
  fields: string[];
  field: string;
  onField: (value: string) => void;
  operators: { value: string; label: string }[];
  operator: string;
  onOperator: (value: string) => void;
  onAdd: () => void;
  disabled?: boolean;
  emptyText: string;
  rows: { field: string; operator: string; value: string; onRemove: () => void }[];
  /** The control for the value, which depends on the operator. */
  children: React.ReactNode;
}

/** One line to add a condition, and the conditions already set. */
export default function FilterEditor({
  help,
  fields,
  field,
  onField,
  operators,
  operator,
  onOperator,
  onAdd,
  disabled,
  emptyText,
  rows,
  children,
}: Props) {
  return (
    <div className="filter-editor">
      <p>{help}</p>
      <div className="filter-line">
        <AutoComplete
          value={field}
          onChange={onField}
          options={fields.map((value) => ({ value }))}
          filterOption={(text, option) =>
            String(option?.value).toLowerCase().includes(text.toLowerCase())
          }
        >
          <Input placeholder="Field name" autoComplete="off" />
        </AutoComplete>
        <Select
          aria-label="Operator"
          value={operator}
          options={operators}
          onChange={onOperator}
          popupMatchSelectWidth={false}
        />
        {children}
        <Button
          aria-label="Add condition"
          icon={<PlusOutlined />}
          onClick={onAdd}
          disabled={disabled || !field.trim()}
        >
          Add
        </Button>
      </div>
      {rows.length ? (
        <ul>
          {rows.map((row, index) => (
            <li key={index}>
              <code>{row.field}</code>
              <span>{row.operator}</span>
              <code title={row.value}>{row.value}</code>
              <Button
                type="text"
                size="small"
                aria-label="Remove condition"
                icon={<DeleteOutlined />}
                onClick={row.onRemove}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="filter-none">{emptyText}</div>
      )}
    </div>
  );
}
