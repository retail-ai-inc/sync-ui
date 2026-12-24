import React, { useMemo, useState } from 'react';
import { Alert, Button, Input, Radio, Table, Tabs, message } from 'antd';
import TablePicker from '@/components/TablePicker';
import type { ProbeParams } from '@/hooks/useConnectionProbe';
import { useTableFields } from '@/hooks/useTableFields';
import type { BackupRequest } from '@/services/ant-design-pro/backup';
import { brand } from '@/theme';
import { selectedFieldNames, type Selection } from './jobs';
import { queryRows } from './queries';
import QueryBuilder from './QueryBuilder';

interface Props {
  jobId?: string;
  connection: ProbeParams;
  allTables: string[];
  tables: string[];
  error: string;
  selection: Selection;
  setSelection: React.Dispatch<React.SetStateAction<Selection>>;
  setSelectedTables: (tables: string[]) => void;
  readOnlyQuery: boolean;
}

export default function DataSelection({
  jobId,
  connection: params,
  allTables,
  tables,
  error,
  selection,
  setSelection,
  setSelectedTables,
  readOnlyQuery,
}: Props) {
  const { tableSelectionMode: mode, regexPattern, selectedFields, query } = selection;
  const [active, setActive] = useState('');
  const [tab, setTab] = useState('fields');
  const current: string | undefined = tables.includes(active) ? active : tables[0];
  const request = useMemo(() => {
    const { dbType, host, port, database, user, password } = params;
    return {
      sourceType: dbType,
      connection: { host, port, database, user, password },
      backupId: jobId || '',
    };
  }, [params, jobId]);
  // Only the open table needs a probe. A pattern can match hundreds.
  const open = useMemo(() => (current ? [current] : []), [current]);
  const { fields, retry } = useTableFields(request, open, mode === 'regex' ? 300 : 0);
  const currentFields = current ? fields.get(current) : undefined;
  const rows = useMemo(() => queryRows(query), [query]);
  const change = (patch: Partial<Selection>) =>
    setSelection((previous) => ({ ...previous, ...patch }));

  const selectionFor = (table: string) =>
    Object.prototype.hasOwnProperty.call(selectedFields, table) ? selectedFields[table] : ['all'];

  function chooseTables(names: string[]) {
    setSelectedTables(names);
    change({
      selectedFields: Object.fromEntries(names.map((name) => [name, selectionFor(name)])),
    });
  }

  function selectFields(keys: React.Key[]) {
    if (!currentFields || !current) return;
    const names = selectedFieldNames(keys.map(String), currentFields);
    if (!names) {
      message.warning('The exporter reserves "all" and cannot export that field alone.');
      return;
    }
    change({ selectedFields: { ...selectedFields, [current]: names } });
  }

  const describe = (name: string) => {
    const picked = selectionFor(name);
    const filters = rows.filter((row) => row.table === name).length;
    return [
      picked.length &&
        picked[0] !== 'all' &&
        `${picked.length} field${picked.length > 1 ? 's' : ''}`,
      filters && `${filters} filter${filters > 1 ? 's' : ''}`,
    ]
      .filter(Boolean)
      .join(' · ');
  };

  const selectedNames = current ? selectionFor(current) : [];
  const fieldKeys =
    selectedNames[0] === 'all' ? currentFields?.map((field) => field.name) : selectedNames;
  const known = new Set(currentFields?.map(({ name }) => name));
  const missingFields = (fieldKeys || []).filter((name) => !known.has(name));
  const currentRows = rows.filter((row) => row.table === current);
  const missing = mode === 'fixed' && tables.filter((name) => !allTables.includes(name));

  return (
    <div className="wizard-stack">
      <Radio.Group
        className="choice-cards"
        value={mode}
        onChange={(event) => change({ tableSelectionMode: event.target.value })}
      >
        <Radio value="fixed">
          <strong>Selected tables</strong>
          <span>Pick tables from a list.</span>
        </Radio>
        <Radio value="regex">
          <strong>Name pattern</strong>
          <span>Every table whose name matches a regular expression.</span>
        </Radio>
      </Radio.Group>
      {mode === 'regex' && (
        <div>
          <Input
            aria-label="Table name pattern"
            placeholder="PurchaseHistory_\d{6}$"
            value={regexPattern}
            onChange={(event) => change({ regexPattern: event.target.value })}
            status={error ? 'error' : undefined}
          />
          <div className="input-note" style={{ color: error ? brand.danger : undefined }}>
            {error || `${tables.length} of ${allTables.length} tables match`}
          </div>
        </div>
      )}
      {missing && missing.length > 0 && (
        <Alert
          showIcon
          type="warning"
          message={`Not found in this database: ${missing.join(', ')}. Still selected until removed.`}
        />
      )}
      <div className="split-panel">
        <TablePicker
          key={mode}
          tables={mode === 'regex' ? tables : allTables}
          selected={mode === 'regex' ? [] : tables}
          onSelect={mode === 'regex' ? undefined : chooseTables}
          active={current}
          onActivate={setActive}
          describe={describe}
          emptyText={mode === 'regex' ? 'No matching tables' : undefined}
        />
        {current ? (
          <div className="split-panel-detail">
            <h3 title={current}>{current}</h3>
            <Tabs
              size="small"
              animated={false}
              activeKey={tab}
              onChange={setTab}
              items={[
                {
                  key: 'fields',
                  label: 'Fields',
                  children:
                    currentFields === null ? (
                      <Alert
                        type="error"
                        showIcon
                        message="Could not load fields. Saved selections have been kept."
                        action={
                          <Button size="small" onClick={retry}>
                            Retry
                          </Button>
                        }
                      />
                    ) : (
                      <>
                        {!selectedNames.length && (
                          <Alert
                            showIcon
                            type="warning"
                            style={{ marginBottom: 12 }}
                            message="With no field selected, every field is exported."
                          />
                        )}
                        <Table
                          size="small"
                          className="backup-field-table"
                          loading={!currentFields}
                          rowKey="name"
                          pagination={false}
                          rowSelection={{
                            columnWidth: 40,
                            selectedRowKeys: fieldKeys || [],
                            onChange: selectFields,
                          }}
                          dataSource={
                            currentFields && [
                              ...currentFields,
                              ...missingFields.map((name) => ({
                                name,
                                type: 'Absent from this schema',
                              })),
                            ]
                          }
                          columns={[
                            { title: 'Field', dataIndex: 'name' },
                            { title: 'Type', dataIndex: 'type', width: 190 },
                          ]}
                        />
                      </>
                    ),
                },
                {
                  key: 'filters',
                  label: currentRows.length ? `Filters (${currentRows.length})` : 'Filters',
                  disabled: readOnlyQuery,
                  children: (
                    <QueryBuilder
                      key={current}
                      sourceType={params.dbType as BackupRequest['sourceType']}
                      query={query}
                      fields={currentFields?.map(({ name }) => name) || []}
                      applyTo={mode === 'regex' ? tables : [current]}
                      rows={currentRows}
                      onChange={(next) => change({ query: next })}
                    />
                  ),
                },
              ]}
            />
          </div>
        ) : (
          <div className="split-panel-empty">
            {mode === 'regex'
              ? 'Enter a pattern to see the tables it matches.'
              : 'Select a table to choose its fields and filters.'}
          </div>
        )}
      </div>
    </div>
  );
}
