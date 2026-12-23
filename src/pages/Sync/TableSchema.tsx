import React from 'react';
import { useIntl } from '@umijs/max';
import { Button, Space, Table, Typography } from 'antd';
import { EyeInvisibleOutlined, LockOutlined } from '@ant-design/icons';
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
  const intl = useIntl();
  const data = React.useMemo(() => organizeFields(fields), [fields]);
  return (
    <Table<FieldRow>
      columns={[
        {
          title: intl.formatMessage({ id: 'pages.sync.fieldName' }),
          dataIndex: 'name',
          render: (name, row) =>
            row.children ? <Typography.Text strong>{name}</Typography.Text> : name,
        },
        {
          title: intl.formatMessage({ id: 'pages.sync.fieldType' }),
          dataIndex: 'type',
        },
        {
          title: intl.formatMessage({ id: 'pages.sync.securityOptions' }),
          key: 'securityOptions',
          render: (_, row) => {
            if (row.children) return null;
            const field = row.fullName || row.name;
            const selected = options[field];
            return (
              <Space size="middle">
                <Button
                  size="small"
                  icon={<LockOutlined />}
                  type={selected?.encrypt ? 'primary' : 'default'}
                  aria-pressed={!!selected?.encrypt}
                  onClick={() => onChange(field, { encrypt: !selected?.encrypt, mask: false })}
                >
                  {intl.formatMessage({ id: 'pages.sync.encrypt' })}
                </Button>
                <Button
                  size="small"
                  icon={<EyeInvisibleOutlined />}
                  type={selected?.mask ? 'primary' : 'default'}
                  aria-pressed={!!selected?.mask}
                  onClick={() => onChange(field, { mask: !selected?.mask, encrypt: false })}
                >
                  {intl.formatMessage({ id: 'pages.sync.mask' })}
                </Button>
              </Space>
            );
          },
        },
      ]}
      dataSource={data}
      pagination={false}
      expandable={{ indentSize: 24, defaultExpandAllRows: true }}
    />
  );
}
