import { login } from '@/services/ant-design-pro/user';
import { getOAuthConfig } from '@/services/ant-design-pro/oauth';
import { GoogleOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { FormattedMessage, Helmet, history, useIntl, useModel } from '@umijs/max';
import { Alert, Button, Checkbox, Divider, Form, Input, message } from 'antd';
import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import Settings from '../../../../config/defaultSettings';
import { brand, sans } from '@/theme';

/**
 * Signing in.
 *
 * The page is two halves: what this thing is on the left, the form on the
 * right. The old one centred a form on a stock illustration and said nothing
 * about the product, which for a console somebody reaches for during a
 * failover is the wrong half to leave out.
 */

const highlights = [
  'Continuous replication between regions, for MongoDB, MySQL, PostgreSQL and Redis',
  'Positions kept on disk, so a stopped task resumes instead of copying again',
  'Scheduled exports to object storage, with the result of every run',
];

const Login: React.FC = () => {
  const [userLoginState, setUserLoginState] = useState<API.LoginResult>({});
  const [googleConfigLoaded, setGoogleConfigLoaded] = useState<boolean>(false);
  const [googleConfig, setGoogleConfig] = useState<API.OAuthConfigResponse['data'] | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const { initialState, setInitialState } = useModel('@@initialState');
  const intl = useIntl();
  const [oauthEnabled, setOauthEnabled] = useState<boolean>(false);

  useEffect(() => {
    const loadGoogleConfig = async () => {
      try {
        const response = await getOAuthConfig();
        const enabled =
          response.success &&
          (response.data?.enabled !== undefined
            ? response.data.enabled
            : !!response.data?.clientId);
        setOauthEnabled(enabled);

        if (enabled && response.data && 'clientId' in response.data) {
          setGoogleConfig(response.data);
          setGoogleConfigLoaded(true);
        } else {
          setGoogleConfigLoaded(false);
        }
      } catch (error) {
        setGoogleConfigLoaded(false);
      }
    };

    loadGoogleConfig();
  }, []);

  const fetchUserInfo = async () => {
    const userInfo = await initialState?.fetchUserInfo?.();
    if (userInfo) {
      flushSync(() => {
        setInitialState((s) => ({
          ...s,
          currentUser: userInfo,
        }));
      });
    }
  };

  const handleSubmit = async (values: API.LoginParams) => {
    setSubmitting(true);
    try {
      const msg = await login({ ...values, type: 'account' });
      if (msg.status === 'ok') {
        message.success(intl.formatMessage({ id: 'pages.login.success' }));
        await fetchUserInfo();
        const urlParams = new URL(window.location.href).searchParams;
        history.push(urlParams.get('redirect') || '/');
        return;
      }
      setUserLoginState(msg);
    } catch (error) {
      message.error(intl.formatMessage({ id: 'pages.login.failure' }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    try {
      if (!googleConfig) {
        throw new Error('Google configuration is not loaded');
      }
      const authUrl = `${googleConfig.authUri}?client_id=${
        googleConfig.clientId
      }&redirect_uri=${encodeURIComponent(
        googleConfig.redirectUri,
      )}&scope=${googleConfig.scopes.join(' ')}&response_type=code`;
      window.location.href = authUrl;
    } catch (error) {
      message.error('Could not read the Google sign-in configuration');
    }
  };

  const { status } = userLoginState;

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        fontFamily: sans,
        background: brand.surface,
      }}
    >
      <Helmet>
        <title>
          {intl.formatMessage({ id: 'menu.login' })}
          {Settings.title && ` - ${Settings.title}`}
        </title>
      </Helmet>

      {/* The half that says what this is. */}
      <aside
        style={{
          flex: '1 1 0',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '48px 56px',
          color: '#e2e8f5',
          background:
            'radial-gradient(1100px 520px at 8% -10%, #1e3a8a 0%, rgba(30,58,138,0) 55%), linear-gradient(155deg, #0b1220 0%, #101a30 52%, #0b1220 100%)',
        }}
        className="login-brand-panel"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/logo.svg" alt="Sync" style={{ width: 30, height: 30 }} />
          <span style={{ fontSize: 17, fontWeight: 650, color: '#fff', letterSpacing: '-0.01em' }}>
            Sync
          </span>
        </div>

        <div style={{ maxWidth: 520 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 34,
              lineHeight: 1.2,
              fontWeight: 660,
              letterSpacing: '-0.03em',
              color: '#fff',
            }}
          >
            Replication and backups,
            <br />
            in one console.
          </h1>
          <ul style={{ margin: '28px 0 0', padding: 0, display: 'grid', gap: 14 }}>
            {highlights.map((line) => (
              <li key={line} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span
                  style={{
                    marginTop: 7,
                    width: 6,
                    height: 6,
                    flex: '0 0 auto',
                    borderRadius: 999,
                    background: '#60a5fa',
                  }}
                />
                <span style={{ fontSize: 14, lineHeight: 1.65, color: '#b9c4da' }}>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div style={{ fontSize: 12, color: '#7c8aa5' }}>
          Tokyo → Osaka · disaster recovery for regional failover
        </div>
      </aside>

      {/* The half that signs you in. */}
      <main
        style={{
          flex: '0 0 clamp(380px, 42%, 560px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 40px',
        }}
      >
        <div style={{ width: '100%', maxWidth: 340 }}>
          <h2
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 650,
              letterSpacing: '-0.02em',
              color: brand.ink,
            }}
          >
            Sign in
          </h2>
          <p style={{ margin: '6px 0 24px', fontSize: 13.5, color: brand.muted }}>
            {intl.formatMessage({ id: 'pages.layouts.userLayout.title' })}
          </p>

          {status === 'error' ? (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 20 }}
              message={intl.formatMessage({ id: 'pages.login.accountLogin.errorMessage' })}
            />
          ) : null}

          <Form
            layout="vertical"
            size="large"
            initialValues={{ autoLogin: true }}
            onFinish={(values) => handleSubmit(values as API.LoginParams)}
            requiredMark={false}
          >
            <Form.Item
              name="username"
              label="Username"
              rules={[
                {
                  required: true,
                  message: <FormattedMessage id="pages.login.username.required" />,
                },
              ]}
            >
              <Input
                prefix={<UserOutlined style={{ color: brand.faint }} />}
                placeholder={intl.formatMessage({ id: 'pages.login.username.placeholder' })}
                autoComplete="username"
              />
            </Form.Item>

            <Form.Item
              name="password"
              label="Password"
              rules={[
                {
                  required: true,
                  message: <FormattedMessage id="pages.login.password.required" />,
                },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: brand.faint }} />}
                placeholder={intl.formatMessage({ id: 'pages.login.password.placeholder' })}
                autoComplete="current-password"
              />
            </Form.Item>

            <Form.Item name="autoLogin" valuePropName="checked" style={{ marginBottom: 16 }}>
              <Checkbox>
                <FormattedMessage id="pages.login.rememberMe" />
              </Checkbox>
            </Form.Item>

            <Button type="primary" htmlType="submit" block loading={submitting}>
              {intl.formatMessage({ id: 'pages.login.submit' }, { locale: 'en-US' })}
            </Button>
          </Form>

          {googleConfigLoaded && oauthEnabled ? (
            <>
              <Divider style={{ margin: '24px 0 20px', fontSize: 12, color: brand.faint }}>
                or
              </Divider>
              <Button icon={<GoogleOutlined />} block size="large" onClick={handleGoogleLogin}>
                {intl.formatMessage({ id: 'pages.login.googleLogin' })}
              </Button>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default Login;
