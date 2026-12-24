import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, Input, Skeleton, Switch, TimePicker, message } from 'antd';
import dayjs from 'dayjs';
import { useAccess } from '@umijs/max';
import {
  getNotificationSettings,
  storedWebhook,
  updateNotificationSettings,
  type NotificationSettings as Settings,
} from '@/services/ant-design-pro/notifications';
import { PageHeader, SectionCard } from '@/components/ui';
import { apiErrorMessage } from '@/utils/apiError';

const Toggle = ({
  name,
  label,
  hint,
  disabled,
}: {
  name: keyof Settings;
  label: string;
  hint: string;
  disabled?: boolean;
}) => (
  <div className="toggle-field">
    <label htmlFor={name}>
      <strong>{label}</strong>
      <small>{hint}</small>
    </label>
    <Form.Item name={name} valuePropName="checked" noStyle>
      <Switch disabled={disabled} />
    </Form.Item>
  </div>
);

const TimeOfDay = ({ name, disabled }: { name: keyof Settings; disabled: boolean }) => (
  <Form.Item
    label="Send at (Japan time)"
    name={name}
    getValueProps={(value?: string) => ({
      value: value ? dayjs(`2000-01-01T${value}`) : undefined,
    })}
    normalize={(time?: dayjs.Dayjs) => time?.format('HH:mm')}
    style={{ marginBottom: 0 }}
  >
    <TimePicker
      allowClear={false}
      needConfirm={false}
      showNow={false}
      format="HH:mm"
      disabled={disabled}
      // Enter confirms the time. It must not also submit the form.
      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
    />
  </Form.Item>
);

const isWebhook = (value: string) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const NotificationSettings: React.FC = () => {
  const { canAdmin } = useAccess();
  const [form] = Form.useForm<Settings>();
  const [loaded, setLoaded] = useState<Settings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const request = useRef<AbortController>();
  const locked = !canAdmin || saving;

  const counting = Form.useWatch('rowCountMonitoring', form);
  const reporting = Form.useWatch('dailyReport', form);
  const backups = Form.useWatch('backupReport', form);
  const webhook = Form.useWatch('slackWebhookUrl', form);

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setLoaded(undefined);
    try {
      const response = await getNotificationSettings(controller.signal);
      if (controller.signal.aborted || !response?.success) return;
      form.setFieldsValue(response.data);
      setLoaded(response.data);
      setDirty(false);
    } catch {
      // The page shows that nothing was loaded, with a way to try again.
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [form]);

  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, [load]);

  const save = async (values: Settings) => {
    if (!loaded || locked) return;
    setSaving(true);
    try {
      const response = await updateNotificationSettings({
        ...values,
        slackWebhookUrl: values.slackWebhookUrl?.trim() ?? '',
        slackChannel: values.slackChannel?.trim() ?? '',
      });
      if (!response?.success) throw new Error(response?.message);
      form.setFieldsValue(response.data);
      setDirty(false);
      message.success('Saved. The new settings apply within a few seconds.');
    } catch (error) {
      message.error(apiErrorMessage(error) || 'Not saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page settings-page">
      <PageHeader
        title="Notifications"
        description="What is sent to Slack, when, and to which channel."
      />

      {loading ? (
        <div className="panel" style={{ padding: 24 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      ) : !loaded ? (
        <Alert
          type="error"
          showIcon
          message="Could not read the notification settings"
          action={<Button onClick={load}>Reload</Button>}
        />
      ) : (
        <Form
          form={form}
          clearOnDestroy
          initialValues={loaded}
          disabled={locked}
          layout="vertical"
          onFinish={save}
          onValuesChange={() => setDirty(true)}
          requiredMark={false}
        >
          <SectionCard
            title="Daily summary"
            description="One message a day comparing yesterday's rows in the source and the target."
          >
            <div className="settings-stack">
              <Toggle
                name="rowCountMonitoring"
                label="Count rows"
                hint="Counts every replicated table on both databases, at regular intervals and for the daily summary."
              />
              <Toggle
                name="dailyReport"
                label="Send the daily summary to Slack"
                hint="Covers MongoDB tables whose count filter has a daily date condition. Differences and failed counts come first."
                disabled={locked || !counting}
              />
              <TimeOfDay name="dailyReportTime" disabled={locked || !counting || !reporting} />
            </div>
          </SectionCard>

          {loaded.backupReport !== undefined && (
            <SectionCard
              title="Backup report"
              description="One message a day on the backups of the last 24 hours."
            >
              <div className="settings-stack">
                <Toggle
                  name="backupReport"
                  label="Send the backup report to Slack"
                  hint="Lists the backups that failed or did not run, then the rows and size of each one that completed."
                />
                <TimeOfDay name="backupReportTime" disabled={locked || !backups} />
              </div>
            </SectionCard>
          )}

          <SectionCard
            title="Slack"
            description="Also used by the alerts about delays and differences."
          >
            <div className="settings-stack">
              {((counting && reporting) || backups) && !webhook?.trim() && (
                <Alert type="warning" showIcon message="Without a webhook, nothing is sent." />
              )}
              <Form.Item
                label="Webhook URL"
                name="slackWebhookUrl"
                extra="The stored URL is never shown. Type over it to replace it, or clear it to stop all Slack messages."
                rules={[
                  {
                    validator: async (_, value?: string) => {
                      const url = value?.trim();
                      if (url && url !== storedWebhook && !isWebhook(url))
                        throw new Error('Enter a URL that starts with https://');
                    },
                  },
                ]}
                style={{ marginBottom: 0 }}
              >
                <Input.Password
                  allowClear
                  visibilityToggle={webhook !== storedWebhook}
                  autoComplete="new-password"
                  placeholder="https://hooks.slack.com/services/…"
                  onFocus={(event) => event.target.select()}
                />
              </Form.Item>
              <Form.Item
                label="Channel"
                name="slackChannel"
                extra="Leave it empty to use the webhook's own channel."
                style={{ marginBottom: 0 }}
              >
                <Input allowClear placeholder="#sync-alerts" />
              </Form.Item>
            </div>
          </SectionCard>

          <div className="save-bar">
            <span>{dirty ? 'Unsaved changes.' : 'No unsaved changes.'}</span>
            <Button onClick={load} disabled={saving}>
              Reload
            </Button>
            <Button type="primary" htmlType="submit" loading={saving}>
              Save
            </Button>
          </div>
        </Form>
      )}
    </div>
  );
};

export default NotificationSettings;
