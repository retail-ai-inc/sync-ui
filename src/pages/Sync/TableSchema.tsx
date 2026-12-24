import React from 'react';
import { Segmented, Table } from 'antd';
import type { SchemaField } from '@/services/ant-design-pro/syncTypes';
import type { FieldOption } from './mappings';

interface FieldRow extends SchemaField {
  key: string;
  fullName?: string;
  children?: FieldRow[];
}

export function organizeFields(fields: SchemaField[]) {
  const result: FieldRow[] = [];
  const parents = new Map<string, FieldRow[]>();
  for (const { name, type } of fields) {
    const dot = name.indexOf('.');
    if (dot < 0) {
      result.push({ name, type, key: name });
      continue;
    }
    const parent = name.slice(0, dot);
    let children = parents.get(parent);
    if (!children) {
      children = [];
      parents.set(parent, children);
      result.push({ key: `group:${parent}`, name: parent, type, children });
    }
    children.push({ key: name, name: name.slice(dot + 1), fullName: name, type });
  }
  return result;
}

interface Props {
  fields: SchemaField[];
  options: Record<string, FieldOption>;
  onChange: (field: string, value: FieldOption) => void;
}

export default function TableSchema({ fields, options, onChange }: Props) {
  const data = React.useMemo(() => organizeFields(fields), [fields]);
  return (
    <Table<FieldRow>
      size="small"
      columns={[
        {
          title: 'Field',
          dataIndex: 'name',
          render: (name, row) => (
            <>
              <span style={{ fontWeight: row.children ? 600 : undefined }}>{name}</span>
              <span className="field-type">{row.type}</span>
            </>
          ),
        },
        {
          title: 'Protection',
          key: 'protection',
          width: 210,
          render: (_, row) => {
            if (row.children) return null;
            const field = row.fullName || row.name;
            const selected = options[field];
            return (
              <Segmented
                size="small"
                aria-label={`Protection for ${field}`}
                value={selected?.encrypt ? 'encrypt' : selected?.mask ? 'mask' : 'none'}
                options={[
                  { label: 'None', value: 'none' },
                  { label: 'Mask', value: 'mask' },
                  { label: 'Encrypt', value: 'encrypt' },
                ]}
                onChange={(value) =>
                  onChange(field, { encrypt: value === 'encrypt', mask: value === 'mask' })
                }
              />
            );
          },
        },
      ]}
      dataSource={data}
      pagination={false}
      expandable={{ indentSize: 20, defaultExpandAllRows: true }}
    />
  );
}
