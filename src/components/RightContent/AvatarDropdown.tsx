import { logout } from '@/services/ant-design-pro/user';
import {
  LogoutOutlined,
  SettingOutlined,
  UserOutlined,
  LockOutlined,
  TeamOutlined,
  SafetyOutlined,
  ControlOutlined,
  BellOutlined,
} from '@ant-design/icons';
import { history, useModel, useIntl } from '@umijs/max';
import { Spin } from 'antd';
import type { MenuProps } from 'antd';
import { createStyles } from 'antd-style';
import { loginURL } from '@/utils/auth';
import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import HeaderDropdown from '../HeaderDropdown';
import PasswordModal from '@/components/PasswordModal';
import UserManageModal from '@/components/UserManageModal';

export type GlobalHeaderRightProps = {
  menu?: boolean;
  children?: React.ReactNode;
};

export const AvatarName = () => {
  const { initialState } = useModel('@@initialState');
  const { currentUser } = initialState || {};
  return <span>{currentUser?.name}</span>;
};

const useStyles = createStyles(({ token }) => {
  return {
    action: {
      display: 'flex',
      height: '48px',
      marginLeft: 'auto',
      overflow: 'hidden',
      alignItems: 'center',
      padding: '0 8px',
      cursor: 'pointer',
      borderRadius: token.borderRadius,
      '&:hover': {
        backgroundColor: token.colorBgTextHover,
      },
    },
  };
});

export const AvatarDropdown: React.FC<GlobalHeaderRightProps> = ({ menu, children }) => {
  const { initialState, setInitialState } = useModel('@@initialState');
  const loginOut = async () => {
    const path = loginURL();
    try {
      await logout({ timeout: 10000 });
    } catch {
      // The request handler reports the error. Always finish signing out locally.
    } finally {
      flushSync(() => {
        setInitialState((s) => ({ ...s, currentUser: undefined }));
      });
      history.replace(path);
    }
  };

  const [passwordModalVisible, setPasswordModalVisible] = useState(false);

  const [userManageModalVisible, setUserManageModalVisible] = useState(false);

  const { styles } = useStyles();
  const intl = useIntl();

  const onMenuClick: MenuProps['onClick'] = (event) => {
    const { key } = event;
    if (key === 'logout') {
      loginOut();
      return;
    }
    if (key === 'password') {
      setPasswordModalVisible(true);
      return;
    }
    if (key === 'userManage') {
      setUserManageModalVisible(true);
      return;
    }
    if (key === 'authSettings') {
      history.push('/settings/auth');
      return;
    }
    if (key === 'replicationSettings') {
      history.push('/settings/replication');
      return;
    }
    if (key === 'notificationSettings') {
      history.push('/settings/notifications');
      return;
    }
    history.push(`/account/${key}`);
  };

  const loading = (
    <span className={styles.action}>
      <Spin
        size="small"
        style={{
          marginLeft: 8,
          marginRight: 8,
        }}
      />
    </span>
  );

  if (!initialState) {
    return loading;
  }

  const { currentUser } = initialState;

  if (!currentUser || !currentUser.name) {
    return loading;
  }

  const isAdmin = currentUser && currentUser.access === 'admin';

  const menuItems: MenuProps['items'] = [
    ...(menu
      ? [
          {
            key: 'center',
            icon: <UserOutlined />,
            label: intl.formatMessage({ id: 'menu.account.center' }),
          },
          {
            key: 'settings',
            icon: <SettingOutlined />,
            label: intl.formatMessage({ id: 'menu.account.settings' }),
          },
          {
            type: 'divider' as const,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            key: 'password',
            icon: <LockOutlined />,
            label: intl.formatMessage({ id: 'menu.account.password' }),
          },
          {
            key: 'userManage',
            icon: <TeamOutlined />,
            label: intl.formatMessage({ id: 'menu.account.userManage' }),
          },
          {
            key: 'authSettings',
            icon: <SafetyOutlined />,
            label: intl.formatMessage({ id: 'menu.account.authSettings' }),
          },
          {
            key: 'replicationSettings',
            icon: <ControlOutlined />,
            label: intl.formatMessage({ id: 'menu.account.replicationSettings' }),
          },
          {
            key: 'notificationSettings',
            icon: <BellOutlined />,
            label: intl.formatMessage({ id: 'menu.account.notificationSettings' }),
          },
        ]
      : []),
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: intl.formatMessage({ id: 'menu.account.logout' }),
    },
  ];

  return (
    <>
      <HeaderDropdown
        menu={{
          selectedKeys: [],
          onClick: onMenuClick,
          items: menuItems,
        }}
      >
        {children}
      </HeaderDropdown>

      <PasswordModal
        visible={passwordModalVisible}
        onCancel={() => setPasswordModalVisible(false)}
        onSuccess={() => setPasswordModalVisible(false)}
      />

      <UserManageModal
        visible={userManageModalVisible}
        onCancel={() => setUserManageModalVisible(false)}
        onSuccess={() => setUserManageModalVisible(false)}
      />
    </>
  );
};
