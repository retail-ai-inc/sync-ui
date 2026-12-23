import {
  FilterOutlined,
  SecurityScanOutlined,
  SettingOutlined,
  TableOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Alert, Badge, Button, Select, Space, Spin, Table, Tabs, Typography } from 'antd';
import React, { useMemo, useState } from 'react';
import { useTableFields } from '@/hooks/useTableFields';
import type { SyncConn } from '@/services/ant-design-pro/syncTypes';
import { defaults, type readMapping } from './mappings';
import TableConditions from './TableConditions';
import TableSchema from './TableSchema';
import TableSettings from './TableSettings';

type Mapping = ReturnType<typeof readMapping>;

interface Props {
  mapping: Mapping;
  onChange: (patch: Partial<Mapping>) => void;
  connection: Required<SyncConn>;
  sourceType: string;
  taskId: string;
}

export default function TableConfiguration({
  mapping,
  onChange,
  sourceType,
  taskId,
  connection,
}: Props) {
  const intl = useIntl();
  const t = (key: string) => intl.formatMessage({ id: 'pages.sync.' + key });
  const { keys, security, conditions, settings } = mapping;
  const [selected, setSelected] = useState('');
  const [active, setActive] = useState('overview');
  const current = keys.includes(selected) ? selected : keys[0];
  const repeated = mapping.repeatedSources.filter((name) => keys.includes(name));
  const request = useMemo(
    () => ({ sourceType, connection, taskId, role: 'source' }),
    [sourceType, connection, taskId],
  );
  // Only the visible schema needs a probe, even for a mapping of hundreds of tables.
  const tables = useMemo(
    () => (current && active === 'schema' && sourceType !== 'redis' ? [current] : []),
    [current, active, sourceType],
  );
  const { fields, retry } = useTableFields(request, tables);
  const schema = fields.get(current);
  const overview = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { table } of conditions) counts.set(table, (counts.get(table) || 0) + 1);
    return keys.map((name) => ({
      key: name,
      securityCount: Object.values(security[name] || {}).filter((opt) => opt.encrypt || opt.mask)
        .length,
      queryCount: counts.get(name) || 0,
    }));
  }, [keys, conditions, security]);

  const countBadge = (count: number, color: string) => (
    <Space>
      <Badge count={count} color={color} />
      <Typography.Text type={count ? 'success' : 'secondary'}>
        {t(count ? 'configured' : 'notConfigured')}
      </Typography.Text>
    </Space>
  );

  function panel(description: string, content: React.ReactNode) {
    return (
      <div
        style={{
          maxHeight: 300,
          overflow: 'auto',
          border: '1px solid #d9d9d9',
          borderTop: 0,
          padding: 16,
        }}
      >
        <Typography.Paragraph type="secondary">{t(description)}</Typography.Paragraph>
        {content}
      </div>
    );
  }

  return (
    <div
      className="sync-config-container"
      style={{ marginTop: 16, border: '1px solid #f0f0f0', borderRadius: 4, padding: 16 }}
    >
      {repeated.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Multiple targets for ${repeated.join(', ')}`}
          description="Settings apply to the first target for each source. Removing a source removes all its targets in this mapping."
          style={{ marginBottom: 12 }}
        />
      )}
      <Space wrap>
        <Typography.Text strong>{t('selectTableLabel')}</Typography.Text>
        <Select
          aria-label="Selected table"
          showSearch
          style={{ width: 'min(300px, 65vw)' }}
          placeholder={t('selectTableToConfig')}
          value={current}
          onChange={(name) => {
            setSelected(name);
            setActive('overview');
          }}
          options={keys.map((value) => ({ value, label: value }))}
        />
      </Space>
      <Tabs
        style={{ marginTop: 16 }}
        animated={false}
        tabBarStyle={{ marginBottom: 0 }}
        activeKey={active}
        type="card"
        size="small"
        onChange={setActive}
        tabBarGutter={2}
        items={[
          {
            key: 'overview',
            label: (
              <>
                <TableOutlined />
                {t('tableOverviewTab')}
              </>
            ),
            children: panel(
              'tableOverviewDesc',
              <Table
                dataSource={overview}
                columns={[
                  { title: t('tableName'), dataIndex: 'key' },
                  {
                    title: t('securityFields'),
                    dataIndex: 'securityCount',
                    render: (n) => countBadge(n, 'green'),
                  },
                  {
                    title: t('queryConditions'),
                    dataIndex: 'queryCount',
                    render: (n) => countBadge(n, 'blue'),
                  },
                ]}
                pagination={false}
                size="small"
                rowClassName={(row) => (row.key === current ? 'ant-table-row-selected' : '')}
                onRow={(row) => ({
                  onClick: () => setSelected(row.key),
                  onDoubleClick: () => {
                    setSelected(row.key);
                    setActive(!row.securityCount && row.queryCount ? 'query' : 'schema');
                  },
                  style: { cursor: 'pointer' },
                  title: t('clickToSelectDoubleClickToEdit'),
                })}
              />,
            ),
          },
          {
            key: 'schema',
            label: (
              <>
                <SecurityScanOutlined />
                {t('tableSchemaTab')}
              </>
            ),
            children: panel(
              'tableSchemaDesc',
              schema === null ? (
                <Alert
                  type="error"
                  message={intl.formatMessage({ id: 'pages.syncSettings.fetchFieldsFailed' })}
                  action={<Button onClick={retry}>Retry</Button>}
                />
              ) : !schema && tables.length ? (
                <Spin aria-label={intl.formatMessage({ id: 'pages.syncSettings.loadingFields' })} />
              ) : (
                <TableSchema
                  key={current}
                  fields={schema || []}
                  options={security[current] || {}}
                  onChange={(field, option) =>
                    onChange({
                      security: {
                        ...security,
                        [current]: { ...security[current], [field]: option },
                      },
                    })
                  }
                />
              ),
            ),
          },
          {
            key: 'query',
            label: (
              <>
                <FilterOutlined />
                {t('queryConditionsTab')}
              </>
            ),
            children: panel(
              'queryConditionsDesc',
              <TableConditions
                key={current}
                table={current}
                conditions={conditions.filter((item) => item.table === current)}
                add={(item) => onChange({ conditions: [...conditions, item] })}
                remove={(item) =>
                  onChange({ conditions: conditions.filter((condition) => condition !== item) })
                }
              />,
            ),
          },
          {
            key: 'advanced',
            label: (
              <>
                <SettingOutlined />
                {t('advancedSettingsTab')}
              </>
            ),
            children: panel(
              'advancedSettingsDesc',
              <TableSettings
                values={settings[current] || defaults}
                onChange={(values) => onChange({ settings: { ...settings, [current]: values } })}
              />,
            ),
          },
        ]}
      />
    </div>
  );
}
