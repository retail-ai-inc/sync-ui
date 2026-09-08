import React, { useEffect, useState } from 'react';
import { Alert, Button, Form, InputNumber, Skeleton, Switch, Typography, message } from 'antd';
import { useIntl } from '@umijs/max';
import {
  getReplicationSettings,
  updateReplicationSettings,
  type ReplicationSettings as Settings,
} from '@/services/ant-design-pro/settings';
import { PageHeader, SectionCard } from '@/components/ui';
import { brand, shadow } from '@/theme';

const { Text } = Typography;

/**
 * The settings a task reads when it next starts.
 *
 * Every one of these was a constant in the Go source or an environment
 * variable, so turning the consistency check on meant a redeploy. Zero means
 * the built-in default throughout, and each field says so, because a blank
 * field and a deliberate zero look the same otherwise.
 */
const ReplicationSettings: React.FC = () => {
  const intl = useIntl();
  const [form] = Form.useForm<Settings>();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [overridden, setOverridden] = useState<Record<string, string>>({});

  const t = (id: string, fallback: string) => intl.formatMessage({ id, defaultMessage: fallback });

  const load = async () => {
    setLoading(true);
    try {
      const response = await getReplicationSettings();
      if (response?.success && response.data) {
        form.setFieldsValue(response.data);
        setOverridden(response.overridden ?? {});
        setDirty(false);
      } else {
        message.error(
          response?.message ??
            t('pages.settings.replication.loadFailed', 'Could not read the settings'),
        );
      }
    } catch (error) {
      message.error(t('pages.settings.replication.loadFailed', 'Could not read the settings'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (values: Settings) => {
    setSaving(true);
    try {
      const response = await updateReplicationSettings(values);
      if (response?.success) {
        setOverridden(response.overridden ?? {});
        setDirty(false);
        message.success(
          t('pages.settings.replication.saved', 'Saved. A task reads these when it next starts.'),
        );
      } else {
        message.error(response?.message ?? t('pages.settings.replication.saveFailed', 'Not saved'));
      }
    } catch (error: any) {
      // The server refuses a negative value and says which field; that message
      // is more useful than a generic one.
      const detail = error?.response?.data?.message ?? error?.data?.message;
      message.error(detail ?? t('pages.settings.replication.saveFailed', 'Not saved'));
    } finally {
      setSaving(false);
    }
  };

  /**
   * A field an environment variable is overruling is marked as such. Telling
   * somebody their change took effect when it did not is worse than not
   * offering the field.
   */
  const overrideNote = (field: keyof Settings) =>
    overridden[field] ? (
      <Text type="warning">
        {t('pages.settings.replication.overridden', 'Overruled by the environment')}:{' '}
        {overridden[field]}
      </Text>
    ) : undefined;

  /** A numeric setting. The unit lives in the label, the zero rule in the hint. */
  const Number: React.FC<{
    name: keyof Settings;
    label: string;
    hint?: React.ReactNode;
    suffix?: string;
  }> = ({ name, label, hint, suffix }) => (
    <Form.Item
      label={label}
      name={name as string}
      extra={overrideNote(name) ?? hint}
      style={{ marginBottom: 0 }}
    >
      <InputNumber min={0} style={{ width: '100%' }} addonAfter={suffix} />
    </Form.Item>
  );

  /** A switch, with the consequence of turning it on written beside it. */
  const Toggle: React.FC<{ name: keyof Settings; label: string; hint?: React.ReactNode }> = ({
    name,
    label,
    hint,
  }) => (
    <Form.Item
      label={label}
      name={name as string}
      valuePropName="checked"
      extra={overrideNote(name) ?? hint}
      style={{ marginBottom: 0 }}
    >
      <Switch />
    </Form.Item>
  );

  const grid: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
    gap: '18px 20px',
  };

  return (
    <div style={{ padding: '20px 24px 96px', maxWidth: 1180 }}>
      <PageHeader
        title={t('pages.settings.replication.title', 'Replication settings')}
        description={t(
          'pages.settings.replication.subTitle',
          'Stored in the control database and read when a task next starts. Zero means the built-in default.',
        )}
        actions={
          <Button onClick={load} disabled={saving || loading}>
            {t('pages.settings.replication.reload', 'Reload')}
          </Button>
        }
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
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      ) : (
        <Form
          form={form}
          layout="vertical"
          onFinish={save}
          onValuesChange={() => setDirty(true)}
          requiredMark={false}
        >
          <SectionCard
            title={t('pages.settings.replication.verify', 'Consistency check')}
            description={t(
              'pages.settings.replication.verifyNote',
              'A full comparison reads every replicated row twice, on the source and on the target.',
            )}
          >
            <div style={grid}>
              <Number
                name="verifyIntervalSeconds"
                label={t('pages.settings.replication.verifyInterval', 'Interval')}
                suffix="sec"
                hint="0 leaves the check off."
              />
              <Toggle
                name="verifyRepair"
                label={t('pages.settings.replication.verifyRepair', 'Repair what it finds')}
                hint={t(
                  'pages.settings.replication.verifyRepairNote',
                  'A check that repairs is a second writer on the target.',
                )}
              />
            </div>
          </SectionCard>

          <SectionCard
            title={t('pages.settings.replication.monitoring', 'Monitoring')}
            description="How far behind a task may fall before it is reported."
          >
            <div style={grid}>
              <Number
                name="lagAlertSeconds"
                label={t('pages.settings.replication.lagAlert', 'Lag alert')}
                suffix="sec"
                hint="0 keeps the built-in threshold."
              />
            </div>
          </SectionCard>

          <SectionCard
            title={t('pages.settings.replication.recovery', 'Recovery')}
            description="What a task does when the position it stored can no longer be used — a Redis source that restarted, for instance."
          >
            <div style={{ display: 'grid', gap: 20 }}>
              <Toggle
                name="recopyOnUnusablePosition"
                label={t(
                  'pages.settings.replication.recopy',
                  'Copy the source again when the stored position cannot be used',
                )}
                hint={t(
                  'pages.settings.replication.recopyNote',
                  'Redis keeps its replication history in memory, so a restart of the source ends the history every stored position belongs to and the task can no longer resume. On, the task rebuilds the target by copying the source and then removes whatever the source has deleted since. Off, it stops and waits for someone — which for a standby means standing still until somebody notices.',
                )}
              />
              <div style={grid}>
                <Number
                  name="redisBufferMaxBytes"
                  label={t('pages.settings.replication.redisBuffer', 'Redis buffer per shard')}
                  suffix="bytes"
                  hint={t(
                    'pages.settings.replication.redisBufferNote',
                    'The replication stream is written to local disk so that a stopped task resumes from there instead of taking a full copy — the source keeps a megabyte, this keeps gigabytes. Left at zero, each shard gets a share of the volume it is written to; a fixed figure per shard can add up to more disk than exists.',
                  )}
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={t('pages.settings.replication.queues', 'Queues and copies')}
            description={t(
              'pages.settings.replication.queuesNote',
              'The byte bound is what decides how much memory a running task can take. The copy batch is the load a first copy puts on the source.',
            )}
          >
            <div style={grid}>
              <Number
                name="batchMaxEvents"
                label={t('pages.settings.replication.batchEvents', 'Events per batch')}
              />
              <Number
                name="batchMaxBytes"
                label={t('pages.settings.replication.batchBytes', 'Bytes per batch')}
                suffix="bytes"
              />
              <Number
                name="queueMaxEvents"
                label={t('pages.settings.replication.queueEvents', 'Events queued')}
              />
              <Number
                name="queueMaxBytes"
                label={t('pages.settings.replication.queueBytes', 'Bytes queued')}
                suffix="bytes"
              />
              <Number
                name="snapshotQueueMaxEvents"
                label={t(
                  'pages.settings.replication.snapshotQueueEvents',
                  'Events queued by a first copy',
                )}
              />
              <Number
                name="flushIntervalMs"
                label={t('pages.settings.replication.flushInterval', 'Batch wait')}
                suffix="ms"
              />
              <Number
                name="copyBatchRows"
                label={t('pages.settings.replication.copyBatchRows', 'Rows per copy round trip')}
              />
            </div>
          </SectionCard>

          <SectionCard
            title={t('pages.settings.replication.mongo', 'MongoDB')}
            description="How change streams are read, and how much of a document an update carries."
          >
            <div style={{ display: 'grid', gap: 20 }}>
              <div style={grid}>
                <Number
                  name="mongoStreamAwaitMs"
                  label={t('pages.settings.replication.streamAwait', 'Change stream await window')}
                  suffix="ms"
                  hint={t(
                    'pages.settings.replication.streamAwaitNote',
                    'On a sharded source this is a floor under every change’s latency: mongos answers when the window ends rather than when the event arrives. Shorter is less delay and one more poll per interval.',
                  )}
                />
              </div>
              <Toggle
                name="mongoWholeDocuments"
                label={t(
                  'pages.settings.replication.wholeDocuments',
                  'Replicate updates as whole documents',
                )}
                hint={t(
                  'pages.settings.replication.wholeDocumentsNote',
                  'Off, an update carries the fields it changed: a one-megabyte document whose status flips costs a few bytes instead of a megabyte each way. On, every update is read back whole on the source and written whole to the target — the way this worked before, and the way back if a delta is ever wrong for a collection.',
                )}
              />
              <Alert
                type="warning"
                showIcon
                message={t(
                  'pages.settings.replication.noTransaction',
                  'Apply batches without a transaction',
                )}
                description={
                  <div style={{ display: 'grid', gap: 10 }}>
                    <span>
                      {t(
                        'pages.settings.replication.noTransactionNote',
                        'Gives up the atomicity of a batch: a half-applied batch and its position stop being one thing.',
                      )}
                    </span>
                    <Form.Item
                      name="mongoNoTransaction"
                      valuePropName="checked"
                      noStyle
                      extra={overrideNote('mongoNoTransaction')}
                    >
                      <Switch />
                    </Form.Item>
                  </div>
                }
              />
            </div>
          </SectionCard>

          <div
            style={{
              position: 'fixed',
              right: 0,
              bottom: 0,
              left: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 12,
              padding: '12px 24px',
              background: 'rgba(255,255,255,0.92)',
              backdropFilter: 'blur(6px)',
              borderTop: `1px solid ${brand.line}`,
              boxShadow: shadow.card,
              zIndex: 20,
            }}
          >
            <span style={{ marginRight: 'auto', fontSize: 12.5, color: brand.muted }}>
              {dirty
                ? 'Unsaved changes — a running task picks these up when it next starts.'
                : 'A task reads these when it next starts.'}
            </span>
            <Button onClick={load} disabled={saving}>
              {t('pages.settings.replication.reload', 'Reload')}
            </Button>
            <Button type="primary" htmlType="submit" loading={saving} onClick={() => form.submit()}>
              {t('pages.settings.replication.save', 'Save')}
            </Button>
          </div>
        </Form>
      )}
    </div>
  );
};

export default ReplicationSettings;
