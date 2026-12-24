import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Button, Dropdown, Empty, Input, Modal, Space, Table, Tooltip, message } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  PoweroffOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import AddSync from './AddSync';
import { fetchSyncList, startSync, stopSync, deleteSyncTask } from '@/services/ant-design-pro/sync';
import { useAccess } from '@umijs/max';
import {
  CountFilter,
  EngineTag,
  PageHeader,
  Panel,
  RecordName,
  Route,
  StatusBadge,
  Timestamp,
} from '@/components/ui';
import { brand } from '@/theme';

import type { SyncItem, SyncConn } from '@/services/ant-design-pro/syncTypes';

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
  conn: SyncConn | undefined,
  mapping: SyncItem['mappings'],
  target = false,
): string | undefined {
  const named = mapping?.[0];
  const database =
    conn?.database ||
    (target
      ? named?.targetDatabase || named?.targetSchema
      : named?.sourceDatabase || named?.sourceSchema);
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
  const [statusFilter, setStatusFilter] = useState('All');

  const access = useAccess();
  const isGuest = !access.canAdmin;
  const guestNote = isGuest ? 'A guest account cannot change tasks' : undefined;

  const loadVersion = useRef(0);
  const loadData = async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      const res = await fetchSyncList();
      if (version === loadVersion.current && res.success) {
        setSyncList(res.data || []);
      }
    } catch (error) {
      if (version === loadVersion.current) message.error('Failed to load data');
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      loadVersion.current++;
    };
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
          message.success(res.data?.msg || 'Started successfully');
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
          message.success(res.data?.msg || 'Stopped successfully');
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
      key: 'taskName',
      width: 280,
      render: (_: any, record: SyncItem) => (
        <RecordName
          name={record.taskName || `Task ${record.id}`}
          detail={`#${record.id} · ${scopeOf(record)}`}
          onOpen={isGuest ? undefined : () => handleEdit(record)}
        />
      ),
    },
    {
      title: 'Engine',
      dataIndex: 'sourceType',
      key: 'sourceType',
      width: 170,
      render: (value: string) => <EngineTag engine={value} />,
    },
    {
      title: 'Source and target',
      key: 'route',
      render: (_: any, record: SyncItem) => (
        <Route
          from={record.sourceConn?.host}
          to={record.targetConn?.host}
          fromSub={databaseOf(record.sourceType, record.sourceConn, record.mappings)}
          toSub={databaseOf(record.sourceType, record.targetConn, record.mappings, true)}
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
                aria-label={running ? 'Stop task' : 'Start task'}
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
                aria-label="Edit task"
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
              <Button
                aria-label="Task actions"
                type="text"
                size="small"
                disabled={isGuest}
                icon={<MoreOutlined />}
              />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Sync tasks"
        actions={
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
        }
      />

      <Panel
        toolbar={
          <>
            <CountFilter
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { value: 'All', label: 'All', count: counts.total },
                { value: 'Running', label: 'Running', count: counts.running },
                { value: 'Stopped', label: 'Stopped', count: counts.stopped },
                { value: 'Error', label: 'Error', count: counts.error, danger: true },
              ]}
            />
            <Space>
              <Input
                allowClear
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                prefix={<SearchOutlined style={{ color: brand.faint }} />}
                placeholder="Search name, engine or host"
                style={{ width: 260 }}
              />
              <Tooltip title="Refresh">
                <Button
                  aria-label="Refresh"
                  icon={<ReloadOutlined />}
                  onClick={loadData}
                  loading={loading}
                />
              </Tooltip>
            </Space>
          </>
        }
      >
        <Table
          dataSource={filteredData}
          columns={columns}
          rowKey={(record) => record.id}
          loading={loading}
          pagination={false}
          scroll={{ x: 1120 }}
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
      </Panel>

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
