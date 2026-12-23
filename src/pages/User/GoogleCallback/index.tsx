import { Spin, message } from 'antd';
import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { history, useModel } from '@umijs/max';
import { handleGoogleCallback } from '@/services/ant-design-pro/user';
import { loginPath } from '@/utils/auth';

const GoogleCallbackPage: React.FC = () => {
  const { initialState, setInitialState } = useModel('@@initialState');
  const exchange = useRef<Promise<API.LoginResult>>();

  useEffect(() => {
    let active = true;
    const processCode = async () => {
      const code = new URLSearchParams(window.location.search).get('code');
      try {
        if (!code) throw new Error('Missing authorization code');
        // Authorization codes are single use, including under StrictMode.
        exchange.current ??= handleGoogleCallback(code);
        const response = await exchange.current;
        if (!active) return;
        if (!response.accessToken) throw new Error('Sign-in failed');
        const user = await initialState?.fetchUserInfo?.();
        if (!active) return;
        if (!user) throw new Error('Could not load account');
        flushSync(() => {
          setInitialState((s) => ({ ...s, currentUser: user }));
        });
        history.replace('/');
      } catch {
        if (!active) return;
        message.error('Google sign-in failed. Please sign in again.');
        history.replace(loginPath);
      }
    };
    processCode();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}
    >
      <Spin size="large" aria-label="Signing in" />
    </div>
  );
};

export default GoogleCallbackPage;
