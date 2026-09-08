import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Dropdown,
  Empty,
  Input,
  Modal,
  Segmented,
  Space,
  Table,
  Tooltip,
  message,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  PoweroffOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import AddSync from './AddSync';
import { fetchSyncList, startSync, stopSync, deleteSyncTask } from '@/services/ant-design-pro/sync';
import { useAccess } from '@umijs/max';
import { EngineTag, PageHeader, Route, StatRow, StatusBadge, Timestamp } from '@/components/ui';
import { brand, shadow } from '@/theme';

interface SyncConn {
  host?: string;
  port?: string;
  user?: string;
  password?: string;
  database?: string;
}

interface MappingItem {
  sourceTable: string;
  targetTable: string;
}

interface SyncItem {
  id: number;
  taskName?: string;
  sourceType: string;
  status: string;
  lastUpdateTime?: string;
  lastRunTime?: string;

  sourceConn?: SyncConn;
  targetConn?: SyncConn;
  mappings?: {
    sourceDatabase?: string;
    sourceSchema?: string;
    tables: MappingItem[];
    targetDatabase?: string;
    targetSchema?: string;
  }[];
}

const optionalColumns = [
  { key: 'lastRunTime', label: 'Last run' },
  { key: 'objects', label: 'Objects' },
];

/** What the task replicates: the tables it names, or the whole database. */
function scopeOf(record: SyncItem): string {
  const named = (record.mappings || []).reduce(
    (total, mapping) => total + (mapping.tables?.length || 0),
    0,
  );
  if (named > 0) return `${named} table${named > 1 ? 's' : ''}`;
  return 'Whole database';
}

function databaseOf(
  engine: string,
  conn?: SyncConn,
  mapping?: SyncItem['mappings'],
): string | undefined {
  const named = mapping?.[0];
  const database = conn?.database || named?.sourceDatabase || named?.sourceSchema;
  if (!database) return undefined;
  // A Redis database is a number, and a bare "0" under a host reads as nothing.
  return (engine || '').toLowerCase() === 'redis' ? `db${database}` : database;
}

const SyncList: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [syncList, setSyncList] = useState<SyncItem[]>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SyncItem | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [extraColumns, setExtraColumns] = useState<string[]>(['lastRunTime']);

  const access = useAccess();
  const isGuest = !access.canAdmin;
  const guestNote = isGuest ? 'A guest account cannot change tasks' : undefined;

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchSyncList();
      if (res.success) {
        setSyncList(res.data || []);
      }
    } catch (error) {
      message.error('Failed to load data');
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const confirm = (
    title: string,
    record: SyncItem,
    okText: string,
    danger: boolean,
    run: () => Promise<void>,
  ) => {
    Modal.confirm({
      title,
      content: record.taskName ? (
        <span style={{ color: brand.muted }}>
          Task <strong style={{ color: brand.ink }}>{record.taskName}</strong> (#{record.id})
        </span>
      ) : undefined,
      okText,
      okButtonProps: { danger },
      cancelText: 'Cancel',
      onOk: run,
    });
  };

  const handleStart = (record: SyncItem) =>
    confirm('Start this sync task?', record, 'Start', false, async () => {
      try {
        const res = await startSync(record.id);
        if (res.success) {
          message.success(res.data.msg);
          loadData();
        } else {
          message.error('Start failed');
        }
      } catch (err) {
        message.error('Start failed');
      }
    });

  const handleStop = (record: SyncItem) =>
    confirm('Stop this sync task?', record, 'Stop', true, async () => {
      try {
        const res = await stopSync(record.id);
        if (res.success) {
          message.success(res.data.msg);
          loadData();
        } else {
          message.error('Stop failed');
        }
      } catch (err) {
        message.error('Stop failed');
      }
    });

  const handleDelete = (record: SyncItem) =>
    confirm('Delete this sync task?', record, 'Delete', true, async () => {
      try {
        const res = await deleteSyncTask(record.id);
        if (res.success) {
          message.success('Deleted successfully');
          loadData();
        } else {
          message.error('Deletion failed');
        }
      } catch (err) {
        message.error('Deletion failed');
      }
    });

  const handleEdit = (record: SyncItem) => {
    setEditingRecord(record);
    setAddModalOpen(true);
  };

  const counts = useMemo(() => {
    const by = (name: string) =>
      syncList.filter((item) => (item.status || '').toLowerCase() === name).length;
    return {
      total: syncList.length,
      running: by('running'),
      stopped: by('stopped'),
      error: by('error'),
    };
  }, [syncList]);

  const filteredData = useMemo(() => {
    const kw = searchValue.trim().toLowerCase();
    return (syncList || []).filter((item) => {
      const matchesStatus =
        statusFilter === 'All' || (item.status || '').toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (!kw) return true;
      return (
        (item.taskName || '').toLowerCase().includes(kw) ||
        (item.sourceType || '').toLowerCase().includes(kw) ||
        (item.sourceConn?.host || '').toLowerCase().includes(kw) ||
        (item.targetConn?.host || '').toLowerCase().includes(kw) ||
        String(item.id) === kw
      );
    });
  }, [syncList, searchValue, statusFilter]);

  const columns = [
    {
      title: 'Task',
      dataIndex: 'taskName',
      key: 'taskName',
      width: 260,
      render: (_: any, record: SyncItem) => (
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: 570,
              color: brand.ink,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {record.taskName || `Task ${record.id}`}
          </div>
          <div style={{ marginTop: 2, fontSize: 12, color: brand.faint }}>
            #{record.id} · {scopeOf(record)}
          </div>
        </div>
      ),
    },
    {
      title: 'Engine',
      dataIndex: 'sourceType',
      key: 'sourceType',
      width: 130,
      render: (value: string) => <EngineTag engine={value} />,
    },
    {
      title: 'Replicating',
      key: 'route',
      render: (_: any, record: SyncItem) => (
        <Route
          from={record.sourceConn?.host}
          to={record.targetConn?.host}
          fromSub={databaseOf(record.sourceType, record.sourceConn, record.mappings)}
          toSub={databaseOf(record.sourceType, record.targetConn, record.mappings)}
        />
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (value: string) => (
        <StatusBadge status={value} pulse={(value || '').toLowerCase() === 'running'} />
      ),
    },
    {
      title: 'Updated',
      dataIndex: 'lastUpdateTime',
      key: 'lastUpdateTime',
      width: 170,
      render: (value: string) => <Timestamp value={value} empty="—" />,
    },
    {
      title: 'Last run',
      dataIndex: 'lastRunTime',
      key: 'lastRunTime',
      width: 170,
      render: (value: string) => <Timestamp value={value} />,
    },
    {
      title: 'Objects',
      key: 'objects',
      width: 140,
      render: (_: any, record: SyncItem) => (
        <span style={{ fontSize: 13, color: brand.body }}>{scopeOf(record)}</span>
      ),
    },
    {
      title: '',
      key: 'action',
      fixed: 'right' as const,
      width: 108,
      render: (_: any, record: SyncItem) => {
        const running = (record.status || '').toLowerCase() === 'running';
        return (
          <Space size={2}>
            <Tooltip title={guestNote ?? (running ? 'Stop' : 'Start')}>
              <Button
                type="text"
                size="small"
                danger={running}
                disabled={isGuest}
                icon={running ? <PoweroffOutlined /> : <PlayCircleOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  (running ? handleStop : handleStart)(record);
                }}
              />
            </Tooltip>
            <Tooltip title={guestNote ?? 'Edit'}>
              <Button
                type="text"
                size="small"
                disabled={isGuest}
                icon={<EditOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEdit(record);
                }}
              />
            </Tooltip>
            <Dropdown
              trigger={['click']}
              disabled={isGuest}
              menu={{
                items: [
                  {
                    key: 'delete',
                    danger: true,
                    icon: <DeleteOutlined />,
                    label: 'Delete task',
                    onClick: () => handleDelete(record),
                  },
                ],
              }}
            >
              <Button type="text" size="small" disabled={isGuest} icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const visibleColumns = columns.filter((col) => {
    const key = col.key as string;
    if (optionalColumns.some((c) => c.key === key)) return extraColumns.includes(key);
    return true;
  });

  return (
    <div style={{ padding: '20px 24px 32px' }}>
      <PageHeader
        title="Sync tasks"
        description="Every replication task this deployment runs, the pair of endpoints it copies between, and whether it is running right now."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={loadData} loading={loading}>
              Refresh
            </Button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: optionalColumns.map((col) => ({
                  key: col.key,
                  label: col.label,
                })),
                selectable: true,
                multiple: true,
                selectedKeys: extraColumns,
                onSelect: ({ key }) => setExtraColumns((prev) => [...prev, key]),
                onDeselect: ({ key }) => setExtraColumns((prev) => prev.filter((k) => k !== key)),
              }}
            >
              <Button icon={<SettingOutlined />}>Columns</Button>
            </Dropdown>
            <Tooltip title={guestNote}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={isGuest}
                onClick={() => {
                  setEditingRecord(null);
                  setAddModalOpen(true);
                }}
              >
                New task
              </Button>
            </Tooltip>
          </>
        }
      />

      <StatRow
        items={[
          { label: 'Tasks', value: counts.total },
          { label: 'Running', value: counts.running, tone: 'success' },
          { label: 'Stopped', value: counts.stopped, tone: counts.stopped ? 'warning' : 'neutral' },
          { label: 'In error', value: counts.error, tone: counts.error ? 'danger' : 'neutral' },
        ]}
      />

      <div
        style={{
          background: brand.surface,
          border: `1px solid ${brand.line}`,
          borderRadius: 12,
          boxShadow: shadow.card,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            borderBottom: `1px solid ${brand.lineSoft}`,
            flexWrap: 'wrap',
          }}
        >
          <Segmented
            value={statusFilter}
            onChange={(value) => setStatusFilter(String(value))}
            options={[
              { label: `All (${counts.total})`, value: 'All' },
              { label: `Running (${counts.running})`, value: 'Running' },
              { label: `Stopped (${counts.stopped})`, value: 'Stopped' },
              { label: `Error (${counts.error})`, value: 'Error' },
            ]}
          />
          <Input
            allowClear
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            prefix={<SearchOutlined style={{ color: brand.faint }} />}
            placeholder="Search by name, engine or host"
            style={{ width: 300 }}
          />
        </div>

        <Table
          dataSource={filteredData}
          columns={visibleColumns}
          rowKey={(record) => record.id}
          loading={loading}
          pagination={false}
          scroll={{ x: 1080 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  syncList.length === 0
                    ? 'No sync task has been created yet'
                    : 'No task matches this filter'
                }
                style={{ padding: '36px 0' }}
              />
            ),
          }}
        />
      </div>

      {/* AddSync brings its own dialog, so wrapping it in another one stacked
          two dialogs on top of each other — the outer title showed behind the
          inner one. */}
      {addModalOpen ? (
        <AddSync
          record={editingRecord || undefined}
          onSuccess={() => {
            setAddModalOpen(false);
            setEditingRecord(null);
            loadData();
          }}
          onCancel={() => {
            setAddModalOpen(false);
            setEditingRecord(null);
          }}
        />
      ) : null}
    </div>
  );
};

export default SyncList;
