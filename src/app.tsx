import { AvatarDropdown, AvatarName, Footer } from '@/components';
import { currentUser as queryCurrentUser } from '@/services/ant-design-pro/user';
import type { Settings as LayoutSettings } from '@ant-design/pro-components';
import type { RunTimeLayoutConfig } from '@umijs/max';
import { history, setLocale } from '@umijs/max';
import React from 'react';
import defaultSettings from '../config/defaultSettings';
import { errorConfig } from './requestErrorConfig';
import { ConfigProvider, App } from 'antd';
import theme from './theme';
import { isLoginPage, loginURL } from './utils/auth';

/**
 * @see  https://umijs.org/zh-CN/plugins/plugin-initial-state
 * */
export async function getInitialState(): Promise<{
  settings?: Partial<LayoutSettings>;
  currentUser?: API.CurrentUser;
  loading?: boolean;
  fetchUserInfo?: () => Promise<API.CurrentUser | undefined>;
}> {
  const fetchUserInfo = async () => {
    try {
      const msg = await queryCurrentUser({
        skipErrorHandler: true,
      });
      return msg.data;
    } catch (error) {
      return undefined;
    }
  };

  // Both sign-in routes fetch the profile after the token exchange.
  const { location } = history;
  if (!isLoginPage(location.pathname)) {
    const currentUser = await fetchUserInfo();
    return {
      fetchUserInfo,
      currentUser,
      settings: defaultSettings as Partial<LayoutSettings>,
    };
  }
  return {
    fetchUserInfo,
    settings: defaultSettings as Partial<LayoutSettings>,
  };
}

export const layout: RunTimeLayoutConfig = ({ initialState }) => {
  return {
    actionsRender: undefined,
    avatarProps: {
      src: initialState?.currentUser?.avatar,
      title: <AvatarName />,
      render: (_, avatarChildren) => {
        return <AvatarDropdown>{avatarChildren}</AvatarDropdown>;
      },
    },
    footerRender: () => <Footer />,
    onPageChange: () => {
      const { location } = history;
      if (!initialState?.currentUser && !isLoginPage(location.pathname)) {
        history.replace(loginURL());
      }
    },
    links: [],
    ...initialState?.settings,
  };
};

export const request = errorConfig;

export function rootContainer(container: React.ReactNode) {
  return (
    <ConfigProvider theme={theme}>
      <App message={{ maxCount: 3 }} notification={{ maxCount: 3 }}>
        {container}
      </App>
    </ConfigProvider>
  );
}

export function render(oldRender: () => void) {
  setLocale('en-US', false);
  oldRender();
}
