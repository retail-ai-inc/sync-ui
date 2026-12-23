import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Alert, Button, Descriptions, Form, Skeleton, Switch, Upload, message } from 'antd';
import type { UploadFile, UploadProps } from 'antd';
import { UploadOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { useAccess, useIntl } from '@umijs/max';
import { Endpoint, PageHeader, SectionCard } from '@/components/ui';
import { brand } from '@/theme';
import {
  getOAuthConfig,
  updateOAuthSettings,
  type GoogleConfig,
} from '@/services/ant-design-pro/oauth';
import { googleEnabled, parseGoogleFile, toggleGoogleConfig } from '@/utils/googleOAuth';

const AuthSettings: React.FC = () => {
  const intl = useIntl();
  const { canAdmin } = useAccess();
  const [form] = Form.useForm<{ googleOAuthEnabled: boolean }>();
  const [loading, setLoading] = useState(true);
  const [saveLoading, setSaveLoading] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [oauthConfig, setOauthConfig] = useState<GoogleConfig>();
  const request = useRef<AbortController>();

  const fetchSettings = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const config = await getOAuthConfig('google', controller.signal);
      if (controller.signal.aborted) return;
      setOauthConfig(config);
      form.setFieldsValue({ googleOAuthEnabled: googleEnabled(config) });
    } catch {
      if (!controller.signal.aborted) setOauthConfig(undefined);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [form]);

  useEffect(() => {
    fetchSettings();
    return () => request.current?.abort();
  }, [fetchSettings]);

  const handleSubmit = async ({ googleOAuthEnabled }: { googleOAuthEnabled: boolean }) => {
    if (!canAdmin || !oauthConfig || saveLoading) return;
    setSaveLoading(true);
    try {
      let data: GoogleConfig;
      const file = fileList[0]?.originFileObj;
      if (googleOAuthEnabled && file) {
        const content = await file.text().catch(() => {
          throw new Error('fileReadError');
        });
        data = parseGoogleFile(content);
      } else {
        data = toggleGoogleConfig(oauthConfig, googleOAuthEnabled);
      }
      const result = await updateOAuthSettings(data);
      if (request.current?.signal.aborted) return;
      if (!result.success) throw new Error('saveFailed');
      setFileList([]);
      message.success(intl.formatMessage({ id: 'pages.settings.auth.saveSuccess' }));
      await fetchSettings();
    } catch (error) {
      const key =
        error instanceof Error &&
        [
          'jsonParseError',
          'missingClientId',
          'missingClientSecret',
          'missingRedirectUri',
          'fileReadError',
          'fileContentError',
        ].includes(error.message)
          ? error.message
          : 'saveFailed';
      message.error(intl.formatMessage({ id: 'pages.settings.auth.' + key }));
    } finally {
      setSaveLoading(false);
    }
  };

  const uploadProps: UploadProps = {
    beforeUpload(file) {
      if (file.type !== 'application/json' && !file.name.toLowerCase().endsWith('.json')) {
        message.error(intl.formatMessage({ id: 'pages.settings.auth.jsonFileOnly' }));
        return Upload.LIST_IGNORE;
      }
      if (file.size >= 2 * 1024 * 1024) {
        message.error(intl.formatMessage({ id: 'pages.settings.auth.fileSizeLimit' }));
        return Upload.LIST_IGNORE;
      }
      // Keep the file local. Only Save sends the parsed fields.
      return false;
    },
    onChange: ({ fileList: files }) => setFileList(files.slice(-1)),
    fileList,
    accept: '.json,application/json',
    maxCount: 1,
  };

  return (
    <div style={{ padding: '20px 24px 32px', maxWidth: 1180 }}>
      <PageHeader
        title={intl.formatMessage({ id: 'pages.settings.auth.title' })}
        description="How people sign in to this console. The password account always works; Google sign-in is added on top of it."
      />

      {loading ? (
        <div
          style={{
            padding: 24,
            background: brand.surface,
            border: `1px solid ${brand.line}`,
            borderRadius: 12,
          }}
        >
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      ) : !oauthConfig ? (
        <Alert
          type="error"
          showIcon
          message={intl.formatMessage({ id: 'pages.settings.auth.fetchFailed' })}
          action={<Button onClick={fetchSettings}>Retry</Button>}
        />
      ) : (
        <Form
          form={form}
          disabled={!canAdmin || saveLoading}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{ googleOAuthEnabled: googleEnabled(oauthConfig) }}
          requiredMark={false}
        >
          <SectionCard
            title="Google sign-in"
            description={intl.formatMessage({ id: 'pages.settings.auth.configHelp.description' })}
          >
            <div style={{ display: 'grid', gap: 20 }}>
              <Form.Item
                name="googleOAuthEnabled"
                label={intl.formatMessage({ id: 'pages.settings.auth.enableGoogleOAuth' })}
                valuePropName="checked"
                style={{ marginBottom: 0 }}
              >
                <Switch />
              </Form.Item>

              {oauthConfig && oauthConfig.clientId ? (
                <Descriptions
                  size="small"
                  column={1}
                  bordered
                  title={intl.formatMessage({ id: 'pages.settings.auth.currentConfig' })}
                  items={[
                    {
                      key: 'clientId',
                      label: 'Client ID',
                      children: <Endpoint value={oauthConfig.clientId} />,
                    },
                    {
                      key: 'redirect',
                      label: 'Redirect URI',
                      children: <Endpoint value={oauthConfig.redirectUri} />,
                    },
                    {
                      key: 'scopes',
                      label: 'Scopes',
                      children: (
                        <span style={{ fontSize: 12.5, color: brand.body }}>
                          {oauthConfig.scopes?.join(', ') || '—'}
                        </span>
                      ),
                    },
                  ]}
                />
              ) : null}

              <Form.Item
                shouldUpdate={(prevValues, currentValues) =>
                  prevValues.googleOAuthEnabled !== currentValues.googleOAuthEnabled
                }
                style={{ marginBottom: 0 }}
              >
                {({ getFieldValue }) =>
                  getFieldValue('googleOAuthEnabled') ? (
                    <Form.Item
                      label={intl.formatMessage({ id: 'pages.settings.auth.uploadConfig' })}
                      extra={intl.formatMessage({ id: 'pages.settings.auth.configFileHint' })}
                      style={{ marginBottom: 0 }}
                    >
                      <Upload {...uploadProps}>
                        <Button icon={<UploadOutlined />}>
                          {intl.formatMessage({ id: 'pages.settings.auth.selectFile' })}
                        </Button>
                      </Upload>
                    </Form.Item>
                  ) : null
                }
              </Form.Item>

              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  padding: '12px 14px',
                  fontSize: 12.5,
                  lineHeight: 1.65,
                  color: brand.muted,
                  background: brand.raised,
                  border: `1px solid ${brand.lineSoft}`,
                  borderRadius: 10,
                }}
              >
                <InfoCircleOutlined style={{ marginTop: 3, color: brand.faint }} />
                <span>{intl.formatMessage({ id: 'pages.settings.auth.configHelp.hint' })}</span>
              </div>

              <div>
                <Button type="primary" htmlType="submit" loading={saveLoading}>
                  {intl.formatMessage({ id: 'pages.settings.auth.save' })}
                </Button>
              </div>
            </div>
          </SectionCard>
        </Form>
      )}
    </div>
  );
};

export default AuthSettings;
