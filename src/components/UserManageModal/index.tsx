import { Table, Modal, message, Select, Button, Space, Switch, Popconfirm } from 'antd';
import React, { useState, useEffect } from 'react';
import { useIntl, useAccess } from '@umijs/max';
import { apiErrorMessage } from '@/utils/apiError';
import { getAllUsers, updateUserAccess, deleteUser } from '@/services/ant-design-pro/user';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined } from '@ant-design/icons';

interface UserManageModalProps {
  visible: boolean;
  onCancel: () => void;
  onSuccess: () => void;
}

interface UserTableItem extends API.CurrentUser {
  key: string;
}

const UserManageModal: React.FC<UserManageModalProps> = ({ visible, onCancel, onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userList, setUserList] = useState<UserTableItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [changes, setChanges] = useState<Map<string, string>>(new Map());
  const intl = useIntl();
  const { canAdmin } = useAccess();
  const disabled = !canAdmin || loading || loadingUsers;
  const pageSize = 5;

  useEffect(() => {
    if (!visible) {
      setSelectedKeys([]);
      setChanges(new Map());
      setPage(1);
      setUserList([]);
      return;
    }
    if (!canAdmin) return;
    let active = true;
    setLoadingUsers(true);
    getAllUsers({ params: { current: page, pageSize } })
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error();
        const users = result.data || [];
        setTotal(result.total ?? users.length);
        setUserList(
          users.map((user, index) => ({
            ...user,
            key: user.userId || `missing-${page}-${index}`,
          })),
        );
      })
      .catch(() => {
        if (!active) return;
        setUserList([]);
        message.error(intl.formatMessage({ id: 'pages.userManage.loadFailed' }));
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [visible, page, canAdmin, intl]);

  const changeUser = async (
    operation: 'update' | 'delete',
    run: () => Promise<{ success: boolean }>,
  ) => {
    if (disabled) return;
    setLoading(true);
    try {
      const result = await run();
      if (!result.success) throw new Error();
      message.success(intl.formatMessage({ id: `pages.userManage.${operation}Success` }));
      onSuccess();
    } catch (error) {
      message.error(
        apiErrorMessage(error) || intl.formatMessage({ id: `pages.userManage.${operation}Failed` }),
      );
    } finally {
      setLoading(false);
    }
  };

  // Keep IDs, not snapshots of the rows taken before the select was changed.
  const pending = [...changes].filter(([id]) => selectedKeys.includes(id));
  const applyChanges = async () => {
    if (disabled || !pending.length) return;
    setLoading(true);
    const failed = new Map<string, string>();
    let detail: string | undefined;
    for (const [id, access] of pending) {
      try {
        if (!(await updateUserAccess(id, { access })).success) failed.set(id, access);
      } catch (error) {
        detail = apiErrorMessage(error);
        failed.set(id, access);
      }
    }
    setLoading(false);
    if (failed.size) {
      setUserList((users) =>
        users.map((user) =>
          changes.has(user.key) && selectedKeys.includes(user.key) && !failed.has(user.key)
            ? { ...user, access: changes.get(user.key) }
            : user,
        ),
      );
      setChanges(
        (prev) => new Map([...prev].filter(([id]) => !selectedKeys.includes(id) || failed.has(id))),
      );
      setSelectedKeys([...failed.keys()]);
      const summary =
        failed.size === 1 && detail
          ? detail
          : intl.formatMessage({ id: 'pages.userManage.updateFailed' });
      message.error(`${summary} (${failed.size}/${pending.length})`);
      return;
    }
    message.success(intl.formatMessage({ id: 'pages.userManage.updateSuccess' }));
    onSuccess();
  };

  const columns: ColumnsType<UserTableItem> = [
    {
      title: intl.formatMessage({ id: 'pages.userManage.username' }),
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.email' }),
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.currentAccess' }),
      dataIndex: 'access',
      key: 'access',
      render: (access) => <span>{access === 'admin' ? 'admin' : 'guest'}</span>,
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.newAccess' }),
      key: 'newAccess',
      render: (_, record) => (
        <Select
          value={changes.get(record.key) ?? record.access}
          disabled={disabled || !record.userId}
          style={{ width: 120 }}
          onChange={(value) => {
            const next = new Map(changes);
            if (value === record.access) next.delete(record.key);
            else next.set(record.key, value);
            setChanges(next);
          }}
          options={[
            { value: 'admin', label: 'admin' },
            { value: 'guest', label: 'guest' },
          ]}
        />
      ),
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.status' }),
      dataIndex: 'status',
      key: 'status',
      render: (status) => (
        <span style={{ color: status === 'active' ? 'green' : 'red' }}>
          {status === 'active'
            ? intl.formatMessage({ id: 'pages.userManage.active' })
            : intl.formatMessage({ id: 'pages.userManage.inactive' })}
        </span>
      ),
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.changeStatus' }),
      key: 'changeStatus',
      render: (_, record) => (
        <Switch
          checked={record.status === 'active'}
          onChange={(checked) => {
            const newStatus = checked ? 'active' : 'inactive';
            changeUser('update', () => updateUserAccess(record.key, { status: newStatus }));
          }}
          disabled={disabled || !record.userId}
        />
      ),
    },
    {
      title: intl.formatMessage({ id: 'pages.userManage.actions' }),
      key: 'actions',
      render: (_, record) => (
        <Popconfirm
          title={intl.formatMessage({ id: 'pages.userManage.deleteConfirm' })}
          onConfirm={() => changeUser('delete', () => deleteUser(record.key))}
          okText={intl.formatMessage({ id: 'pages.userManage.yes' })}
          cancelText={intl.formatMessage({ id: 'pages.userManage.no' })}
          disabled={disabled || !record.userId}
        >
          <Button
            danger
            type="default"
            icon={<DeleteOutlined />}
            style={{
              borderColor: '#ff4d4f',
              display: 'flex',
              alignItems: 'center',
              padding: '0 8px',
            }}
            disabled={disabled || !record.userId}
          >
            {intl.formatMessage({ id: 'pages.userManage.delete' })}
          </Button>
        </Popconfirm>
      ),
    },
  ];

  const renderFooter = () => (
    <Space>
      <Button disabled={loading} onClick={onCancel}>
        {intl.formatMessage({ id: 'pages.userManage.cancel' })}
      </Button>
      <Button
        type="primary"
        loading={loading}
        disabled={disabled || pending.length === 0}
        onClick={applyChanges}
      >
        {intl.formatMessage({ id: 'pages.userManage.apply' })}
      </Button>
    </Space>
  );

  return (
    <Modal
      title={intl.formatMessage({ id: 'pages.userManage.title' })}
      open={visible}
      onCancel={loading ? undefined : onCancel}
      closable={!loading}
      footer={renderFooter()}
      width={1000}
      maskClosable={false}
    >
      <Table
        rowSelection={{
          type: 'checkbox',
          selectedRowKeys: selectedKeys,
          preserveSelectedRowKeys: true,
          getCheckboxProps: (user) => ({ disabled: disabled || !user.userId }),
          onChange: (keys) => setSelectedKeys(keys),
        }}
        columns={columns}
        dataSource={userList}
        loading={loadingUsers}
        pagination={{
          pageSize,
          total,
          current: page,
          onChange: setPage,
          showSizeChanger: false,
          disabled: loading,
        }}
      />
    </Modal>
  );
};

export default UserManageModal;
