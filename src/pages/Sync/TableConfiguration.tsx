import { Alert, Button, Spin, Tabs } from 'antd';
import React, { useMemo, useState } from 'react';
import type { ProbeParams } from '@/hooks/useConnectionProbe';
import { useTableFields } from '@/hooks/useTableFields';
import { defaults, type readMapping } from './mappings';
import TableConditions from './TableConditions';
import TableSchema from './TableSchema';
import TableSettings from './TableSettings';

type Mapping = ReturnType<typeof readMapping>;

interface Props {
  table: string;
  mapping: Mapping;
  onChange: (patch: Partial<Mapping>) => void;
  connection: ProbeParams;
  taskId: string;
  taskType: string;
}

/** The options of the table open in the picker. */
export default function TableConfiguration({
  table,
  mapping,
  onChange,
  connection: params,
  taskId,
  taskType,
}: Props) {
  const { security, conditions, settings } = mapping;
  const [active, setActive] = useState('fields');
  const request = useMemo(() => {
    const { dbType, host, port, user, password, database } = params;
    return {
      sourceType: dbType,
      connection: { host, port, user, password, database },
      taskId,
      role: 'source',
    };
  }, [params, taskId]);
  // Only the open table needs a probe, even for a mapping of hundreds of tables.
  const tables = useMemo(() => [table], [table]);
  const { fields, retry } = useTableFields(request, tables);
  const schema = fields.get(table);
  const filters = conditions.filter((item) => item.table === table);
  const values = settings[table] || defaults;

  return (
    <div className="split-panel-detail">
      <h3 title={table}>{table}</h3>
      {mapping.repeatedSources.includes(table) && (
        <Alert
          type="warning"
          showIcon
          message={`Multiple targets for ${table}`}
          description="Settings apply to its first target. Removing the table removes all its targets in this mapping."
        />
      )}
      <Tabs
        size="small"
        animated={false}
        activeKey={active}
        onChange={setActive}
        items={[
          {
            key: 'fields',
            label: 'Fields',
            children:
              schema === null ? (
                <Alert
                  type="error"
                  showIcon
                  message="Could not load the fields of this table."
                  action={
                    <Button size="small" onClick={retry}>
                      Retry
                    </Button>
                  }
                />
              ) : !schema ? (
                <Spin aria-label="Loading fields" />
              ) : (
                <TableSchema
                  key={table}
                  fields={schema}
                  options={security[table] || {}}
                  onChange={(field, option) =>
                    onChange({
                      security: { ...security, [table]: { ...security[table], [field]: option } },
                    })
                  }
                />
              ),
          },
          {
            key: 'filters',
            label: filters.length ? `Count filter (${filters.length})` : 'Count filter',
            children: (
              <TableConditions
                key={table}
                table={table}
                fields={schema?.map(({ name }) => name) || []}
                conditions={filters}
                add={(item) => onChange({ conditions: [...conditions, item] })}
                replace={(old, item) =>
                  onChange({
                    conditions: conditions.map((condition) =>
                      condition === old ? item : condition,
                    ),
                  })
                }
                remove={(item) =>
                  onChange({ conditions: conditions.filter((condition) => condition !== item) })
                }
              />
            ),
          },
          {
            key: 'options',
            label: 'Options',
            children: (
              <TableSettings
                taskType={taskType}
                values={values}
                onChange={(next) => onChange({ settings: { ...settings, [table]: next } })}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
