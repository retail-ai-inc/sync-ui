import React, { useMemo, useState } from 'react';
import {
  CloudServerOutlined,
  DatabaseOutlined,
  FilterOutlined,
  TableOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  Badge,
  Button,
  Card,
  Form,
  Input,
  Radio,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Transfer,
  Typography,
  message,
} from 'antd';
import { selectedFieldNames, type FormValues, type Selection } from './jobs';
import { queryRows } from './queries';
import QueryBuilder from './QueryBuilder';
import { useTableFields } from '@/hooks/useTableFields';

interface Props {
  jobId?: string;
  connection: FormValues;
  allTables: string[];
  tables: string[];
  preview: { matches: string[]; error: string };
  selection: Selection;
  setSelection: React.Dispatch<React.SetStateAction<Selection>>;
  setSelectedTables: (tables: string[]) => void;
  invalidQuery: boolean;
  tab: string;
  setTab: (tab: string) => void;
}

export default function DataSelection({
  jobId,
  connection,
  allTables,
  tables,
  preview,
  selection,
  setSelection,
  setSelectedTables,
  invalidQuery,
  tab,
  setTab,
}: Props) {
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id: 'pages.backup.' + id });
  const { tableSelectionMode: mode, regexPattern, selectedFields, query } = selection;
  const [selected, setSelected] = useState('');
  const current = tables.includes(selected) ? selected : tables[0];
  const request = useMemo(() => {
    const { host, port, database, username, password, sourceType } = connection;
    return {
      sourceType,
      connection: { host, port, database, user: username || '', password: password || '' },
      backupId: jobId || '',
    };
  }, [connection, jobId]);
  const { fields, retry } = useTableFields(request, tables, mode === 'regex' ? 300 : 0);
  const currentFields = fields.get(current);
  const queryFields = useMemo(() => queryRows(query), [query]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const { table } of queryFields) result.set(table, (result.get(table) || 0) + 1);
    return result;
  }, [queryFields]);
  const available = useMemo(() => new Set(allTables), [allTables]);
  const missing = tables.filter((name) => !available.has(name));
  const tableItems = [...allTables, ...missing].map((key) => ({ key, title: key }));
  const change = (patch: Partial<Selection>) =>
    setSelection((previous) => ({ ...previous, ...patch }));

  const selectionFor = (table: string) =>
    Object.prototype.hasOwnProperty.call(selectedFields, table) ? selectedFields[table] : ['all'];

  function chooseTables(keys: React.Key[]) {
    const next = keys.map(String);
    setSelectedTables(next);
    const picked = Object.fromEntries(next.map((name) => [name, selectionFor(name)]));
    change({ selectedFields: picked });
    if (!next.includes(current)) setTab('collections');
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

  const selectedNames = selectionFor(current);
  const fieldKeys =
    selectedNames[0] === 'all' ? currentFields?.map((field) => field.name) : selectedNames;
  const known = new Set(currentFields?.map(({ name }) => name));
  const missingFields = (fieldKeys || []).filter((name) => !known.has(name));
  return (
    <div>
      {invalidQuery && (
        <Alert
          type="error"
          showIcon
          message="The stored query could not be read. Saving is disabled to preserve the original filters."
        />
      )}
      <Card size="small" title="Table Selection Mode" style={{ marginBottom: 16 }}>
        <Radio.Group
          value={mode}
          onChange={(e) => {
            change({ tableSelectionMode: e.target.value });
            setTab('collections');
          }}
        >
          <Radio value="fixed">Select by table name</Radio>
          <Radio value="regex">Match by regular expression</Radio>
        </Radio.Group>
        <div style={{ marginTop: 8, fontSize: 12, color: '#666' }}>
          {mode === 'fixed'
            ? 'Select tables individually and configure their fields and conditions.'
            : 'New query conditions apply to all current matches. Field selections are per table.'}
        </div>
      </Card>
      {mode === 'fixed' ? (
        <>
          {missing.length > 0 && (
            <Alert
              showIcon
              type="warning"
              message={`Not returned by this connection: ${missing.join(', ')}. Still selected until removed.`}
            />
          )}
          <Transfer
            dataSource={tableItems}
            titles={[t('dataSelection.transfer.available'), t('dataSelection.transfer.selected')]}
            targetKeys={tables}
            onChange={chooseTables}
            filterOption={(search, item) => item.title.toLowerCase().includes(search.toLowerCase())}
            showSearch
            oneWay
            render={(item) => item.title}
            listStyle={{ width: 300, height: 300 }}
            operations={[
              t('dataSelection.transfer.selectAdd'),
              t('dataSelection.transfer.selectRemove'),
            ]}
          />
        </>
      ) : (
        <Card size="small" title="Regular Expression Match">
          <Input
            aria-label="Table name pattern"
            placeholder="e.g., PurchaseHistory_\d{6}$"
            value={regexPattern}
            onChange={(e) => change({ regexPattern: e.target.value })}
            status={preview.error ? 'error' : undefined}
          />
          {preview.error && <Typography.Text type="danger">{preview.error}</Typography.Text>}
          <div style={{ margin: '8px 0', fontSize: 12 }}>
            Examples: <code>users\d+$</code>, <code>PurchaseHistory_\d{'{6}'}$</code>,{' '}
            <code>.*History.*</code>
          </div>
          <strong>Matched Tables ({tables.length})</strong>
          <div style={{ maxHeight: 120, overflow: 'auto' }}>
            {tables.length
              ? tables.map((table) => (
                  <Tag key={table} color="blue">
                    {table}
                  </Tag>
                ))
              : 'No matching tables found'}
          </div>
        </Card>
      )}
      {!!tables.length && (
        <div
          className="backup-config-container"
          style={{ marginTop: 16, border: '1px solid #f0f0f0', borderRadius: 4, padding: 16 }}
        >
          <Space wrap>
            <Typography.Text strong>{t('dataSelection.selectCollection')}</Typography.Text>
            <Select
              style={{ width: 'min(300px, 65vw)' }}
              aria-label="Selected table"
              showSearch
              value={current}
              onChange={setSelected}
              options={tables.map((value) => ({ value, label: value }))}
            />
          </Space>
          <Tabs
            className="backup-tab-container"
            type="card"
            size="small"
            tabBarGutter={2}
            animated={false}
            style={{ marginTop: 16, height: 350 }}
            activeKey={tab}
            onChange={setTab}
            items={[
              {
                key: 'collections',
                label: (
                  <>
                    <DatabaseOutlined />
                    {t('dataSelection.collections')}
                  </>
                ),
                children: (
                  <div className="tab-content-wrapper">
                    <Table
                      dataSource={tables.map((name) => ({
                        key: name,
                        name,
                        total: fields.get(name)?.length,
                        selected: selectionFor(name),
                        count: counts.get(name) ?? 0,
                      }))}
                      columns={[
                        { title: t('dataSelection.collections.name'), dataIndex: 'name' },
                        {
                          title: t('dataSelection.collections.fields'),
                          dataIndex: 'total',
                          render: (total, record) => {
                            if (fields.get(record.name) === null) return 'Unavailable';
                            const num =
                              !record.selected.length || record.selected[0] === 'all'
                                ? total
                                : record.selected.length;
                            return (
                              <Space>
                                <Badge color="green" count={num ?? '…'} showZero /> / {total ?? '…'}
                              </Space>
                            );
                          },
                        },
                        {
                          title: t('dataSelection.collections.queries'),
                          dataIndex: 'count',
                          render: (count) => <Badge color="blue" count={count} />,
                        },
                      ]}
                      pagination={false}
                      size="small"
                      rowClassName={(row) => (row.name === current ? 'ant-table-row-selected' : '')}
                      onRow={(row) => ({
                        onClick: () => setSelected(row.name),
                        style: { cursor: 'pointer' },
                      })}
                    />
                  </div>
                ),
              },
              {
                key: 'query',
                label: (
                  <>
                    <FilterOutlined />
                    {t('dataSelection.queryBuilder')}
                  </>
                ),
                disabled: invalidQuery,
                children: (
                  <QueryBuilder
                    key={current}
                    sourceType={connection.sourceType}
                    query={query}
                    applyTo={mode === 'regex' ? tables : [current]}
                    rows={queryFields.filter((row) => row.table === current)}
                    onChange={(next) => change({ query: next })}
                  />
                ),
              },
              {
                key: 'fields',
                label: (
                  <>
                    <TableOutlined />
                    {t('dataSelection.fields')}
                  </>
                ),
                children: (
                  <div className="tab-content-wrapper">
                    {currentFields === null ? (
                      <Alert
                        type="error"
                        showIcon
                        message="Could not load fields. Saved selections have been kept."
                        action={<Button onClick={retry}>Retry</Button>}
                      />
                    ) : (
                      <>
                        <Typography.Text type="secondary">
                          {t('dataSelection.fields.help')}
                        </Typography.Text>
                        <div className="table-actions">
                          <Button
                            type="link"
                            size="small"
                            disabled={!currentFields?.length}
                            onClick={() =>
                              selectFields(currentFields?.map((item) => item.name) || [])
                            }
                          >
                            {t('dataSelection.actions.selectAll')}
                          </Button>
                          <Button
                            type="link"
                            size="small"
                            disabled={!currentFields?.length}
                            onClick={() => selectFields([])}
                          >
                            {t('dataSelection.actions.clear')}
                          </Button>
                        </div>
                        {!selectedNames.length && (
                          <Alert type="warning" message="An empty field list exports all fields." />
                        )}
                        <Table
                          loading={!currentFields}
                          rowSelection={{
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
                            { title: t('dataSelection.fields.name'), dataIndex: 'name' },
                            { title: t('dataSelection.fields.type'), dataIndex: 'type' },
                          ]}
                          rowKey="name"
                          size="small"
                          pagination={false}
                          className="backup-field-table"
                        />
                      </>
                    )}
                  </div>
                ),
              },
              {
                key: 'destination',
                label: (
                  <>
                    <CloudServerOutlined />
                    {t('tabs.destination')}
                  </>
                ),
                forceRender: true,
                children: (
                  <div className="tab-content-wrapper">
                    <Typography.Paragraph type="secondary">
                      {t('destination.help')}
                    </Typography.Paragraph>
                    <Form.Item
                      name="gcsPath"
                      label={t('form.gcsPath')}
                      tooltip={t('form.gcsPath.tooltip')}
                      rules={[
                        { required: true, whitespace: true, message: t('form.gcsPath.required') },
                      ]}
                    >
                      <Input placeholder={t('form.gcsPath.placeholder')} />
                    </Form.Item>
                    <Form.Item
                      name="fileNamePattern"
                      label={t('form.fileNamePattern')}
                      tooltip={t('form.fileNamePattern.tooltip')}
                      rules={[
                        {
                          required: true,
                          whitespace: true,
                          message: t('form.fileNamePattern.required'),
                        },
                        {
                          validator: async (_, value) => {
                            try {
                              new RegExp(value);
                            } catch {
                              throw new Error(t('form.fileNamePattern.invalid'));
                            }
                          },
                        },
                      ]}
                    >
                      <Input placeholder={t('form.fileNamePattern.placeholder')} />
                    </Form.Item>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
