import React, { useEffect, useState, useRef } from 'react';
import {
  Card,
  Button,
  Table,
  Space,
  message,
  Modal,
  Tag,
  Input,
  Dropdown,
  Menu,
  Checkbox,
  Tooltip,
} from 'antd';
import {
  PlusOutlined,
  RedoOutlined,
  SettingOutlined,
  PoweroffOutlined,
  PlayCircleOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import AddSync from './AddSync';
import { fetchSyncList, startSync, stopSync, deleteSyncTask } from '@/services/ant-design-pro/sync';
import { useAccess } from '@umijs/max';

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

const statusColorMap: Record<string, string> = {
  Running: 'green',
  Stopped: 'default',
  Error: 'red',
};

const SyncList: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [syncList, setSyncList] = useState<SyncItem[]>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SyncItem | null>(null);

  // Query
  const [searchValue, setSearchValue] = useState('');

  // Controlling displayed columns
  const [displayColumns, setDisplayColumns] = useState<string[]>([
    'id',
    'taskName',
    'sourceType',
    'source',
    'target',
    'status',
    'lastUpdateTime',
    'lastRunTime',
    'action',
  ]);

  const searchInputRef = useRef<any>(null);
  const access = useAccess();
  const isGuest = !access.canAdmin;

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchSyncList();
      if (res.success) {
        console.log('res.data =>', res.data);
        setSyncList(res.data || []);
      }
    } catch (error) {
      message.error('Failed to load data');
    }
    setLoading(false);
    if (searchInputRef.current) {
      searchInputRef.current.blur();
    }
  };

  useEffect(() => {
    loadData();

    // Focus the search input after the component mounts
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, []);

  // Start task
  const handleStart = async (record: SyncItem) => {
    Modal.confirm({
      title: 'Confirm to start this sync task?',
      content: record.taskName ? `Task Name: ${record.taskName}` : undefined,
      onOk: async () => {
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
      },
    });
  };

  // Stop task
  const handleStop = async (record: SyncItem) => {
    Modal.confirm({
      title: 'Confirm to stop this sync task?',
      content: record.taskName ? `Task Name: ${record.taskName}` : undefined,
      onOk: async () => {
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
      },
    });
  };

  // Edit
  const handleEdit = (record: SyncItem) => {
    setEditingRecord(record);
    setAddModalOpen(true);
  };

  // Delete
  const handleDelete = async (record: SyncItem) => {
    Modal.confirm({
      title: 'Confirm to delete this sync task?',
      content: record.taskName ? `Task Name: ${record.taskName}` : undefined,
      onOk: async () => {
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
      },
    });
  };

  // Search
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchValue(e.target.value);
  };

  const handleSearch = () => {
    message.info(`Search keyword: ${searchValue}`);
  };

  const handleReset = () => {
    setSearchValue('');
  };

  // Toggle column
  const handleToggleColumn = (key: string, checked: boolean) => {
    setDisplayColumns((prev) => {
      if (checked) {
        return [...prev, key];
      }
      return prev.filter((colKey) => colKey !== key);
    });
  };

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 60,
    },
    {
      title: 'Task Name',
      dataIndex: 'taskName',
      key: 'taskName',
      ellipsis: true,
      width: 150,
      render: (text: string) => (
        <Tooltip title={text}>
          <span>{text}</span>
        </Tooltip>
      ),
    },
    {
      title: 'Source Type',
      dataIndex: 'sourceType',
      key: 'sourceType',
      width: 150,
    },
    {
      title: 'Source',
      dataIndex: 'source',
      key: 'source',
      ellipsis: true,
      width: 150,
      render: (_: any, record: SyncItem) => {
        const text = record.sourceConn?.host || '';
        return (
          <Tooltip title={text}>
            <span>{text}</span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Target',
      dataIndex: 'target',
      key: 'target',
      ellipsis: true,
      width: 150,
      render: (_: any, record: SyncItem) => {
        const text = record.targetConn?.host || '';
        return (
          <Tooltip title={text}>
            <span>{text}</span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (_: any, record: SyncItem) => {
        return <Tag color={statusColorMap[record.status] || 'default'}>{record.status}</Tag>;
      },
    },
    {
      title: 'Last Update Time',
      dataIndex: 'lastUpdateTime',
      key: 'lastUpdateTime',
      width: 200,
    },
    {
      title: 'Last Run Time',
      dataIndex: 'lastRunTime',
      key: 'lastRunTime',
      width: 150,
    },
    {
      title: 'Action',
      key: 'action',
      fixed: 'right' as const,
      width: 150,
      render: (_: any, record: SyncItem) => (
        <Space>
          {record.status === 'Running' ? (
            <Tooltip title="Stop">
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  handleStop(record);
                }}
                danger
                size="small"
                type="text"
                icon={<PoweroffOutlined />}
                disabled={isGuest}
                title={isGuest ? 'Guest用户无权操作' : ''}
              />
            </Tooltip>
          ) : (
            <Tooltip title="Start">
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  handleStart(record);
                }}
                type="text"
                size="small"
                icon={<PlayCircleOutlined />}
                disabled={isGuest}
                title={isGuest ? 'Guest用户无权操作' : ''}
              />
            </Tooltip>
          )}
          <Tooltip title="Edit">
            <Button
              onClick={(e) => {
                e.stopPropagation();
                handleEdit(record);
              }}
              type="text"
              size="small"
              icon={<EditOutlined />}
              disabled={isGuest}
              title={isGuest ? 'Guest用户无权操作' : ''}
            />
          </Tooltip>
          <Tooltip title="Delete">
            <Button
              type="text"
              danger
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(record);
              }}
              size="small"
              icon={<DeleteOutlined />}
              disabled={isGuest}
              title={isGuest ? 'Guest用户无权操作' : ''}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  // Only show chosen columns
  const displayedColumns = columns.filter((col) => displayColumns.includes(col.key as string));

  // Simple front-end filter
  const filteredData = (syncList || []).filter((item) => {
    const kw = searchValue.toLowerCase();
    return (
      (item.taskName || '').toLowerCase().includes(kw) ||
      (item.sourceType || '').toLowerCase().includes(kw) ||
      (item.sourceConn?.host || '').toLowerCase().includes(kw) ||
      (item.targetConn?.host || '').toLowerCase().includes(kw)
    );
  });

  return (
    <>
      <Card
        title="Data Sync Tasks"
        extra={
          <Space>
            <Input
              ref={searchInputRef}
              placeholder="Search keyword"
              value={searchValue}
              onChange={handleSearchChange}
              style={{ width: 150 }}
            />
            <Button onClick={handleSearch}>Search</Button>
            <Button onClick={handleReset}>Reset</Button>

            <Button icon={<RedoOutlined />} onClick={() => loadData()}>
              Refresh
            </Button>

            <Dropdown
              overlay={
                <Menu>
                  {columns.map((col) => (
                    <Menu.Item key={col.key}>
                      <Checkbox
                        checked={displayColumns.includes(col.key as string)}
                        onChange={(e) => handleToggleColumn(col.key as string, e.target.checked)}
                      >
                        {col.title}
                      </Checkbox>
                    </Menu.Item>
                  ))}
                </Menu>
              }
              placement="bottomLeft"
            >
              <Button icon={<SettingOutlined />}>Columns</Button>
            </Dropdown>

            <Button
              icon={<PlusOutlined />}
              type="primary"
              onClick={() => {
                setEditingRecord(null);
                setAddModalOpen(true);
              }}
              disabled={isGuest}
              title={isGuest ? 'Guest用户无权操作' : ''}
            >
              Add new sync task
            </Button>
          </Space>
        }
      >
        <Table
          dataSource={filteredData}
          columns={displayedColumns}
          rowKey={(record) => record.id}
          loading={loading}
          pagination={false}
          scroll={{ x: 1200, y: 500 }}
        />

        <Modal
          title={editingRecord ? 'Edit Data Sync Configuration' : 'Add Data Sync Configuration'}
          open={addModalOpen}
          footer={null}
          onCancel={() => setAddModalOpen(false)}
          destroyOnClose
          width={800}
        >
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
        </Modal>
      </Card>
    </>
  );
};

export default SyncList;
