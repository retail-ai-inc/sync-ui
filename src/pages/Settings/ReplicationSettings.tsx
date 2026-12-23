import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, InputNumber, Skeleton, Switch, Typography, message } from 'antd';
import { useAccess, useIntl } from '@umijs/max';
import {
  getReplicationSettings,
  updateReplicationSettings,
  type ReplicationSettings as Settings,
} from '@/services/ant-design-pro/settings';
import { PageHeader, SectionCard } from '@/components/ui';
import { apiErrorMessage } from '@/utils/apiError';
import { brand, shadow } from '@/theme';

const { Text } = Typography;

/** A numeric setting. The unit lives in the label, the zero rule in the hint. */
const NumberField = ({
  name,
  label,
  hint,
  suffix,
  override,
}: {
  name: keyof Settings;
  override?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  suffix?: string;
}) => (
  <Form.Item
    label={label}
    name={name}
    rules={[
      {
        type: name === 'lagAlertSeconds' ? 'number' : 'integer',
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        message:
          name === 'lagAlertSeconds'
            ? 'Enter a non-negative number'
            : 'Enter a non-negative whole number',
      },
    ]}
    extra={override ?? hint}
    style={{ marginBottom: 0 }}
  >
    <InputNumber min={0} style={{ width: '100%' }} addonAfter={suffix} />
  </Form.Item>
);

/** A switch, with the consequence of turning it on written beside it. */
const ToggleField = ({
  name,
  label,
  hint,
  override,
}: {
  name: keyof Settings;
  override?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
}) => (
  <Form.Item
    label={label}
    name={name}
    valuePropName="checked"
    extra={override ?? hint}
    style={{ marginBottom: 0 }}
  >
    <Switch />
  </Form.Item>
);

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
  const { canAdmin } = useAccess();
  const [loaded, setLoaded] = useState<Settings>();
  const [form] = Form.useForm<Settings>();
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [overridden, setOverridden] = useState<Record<string, string>>({});

  const t = useCallback(
    (id: string, fallback: string) => intl.formatMessage({ id, defaultMessage: fallback }),
    [intl],
  );
  const request = useRef<AbortController>();

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setLoaded(undefined);
    try {
      const response = await getReplicationSettings(controller.signal);
      if (controller.signal.aborted) return;
      if (response?.success && response.data) {
        form.setFieldsValue(response.data);
        setLoaded(response.data);
        setOverridden(response.overridden ?? {});
        setDirty(false);
      } else {
        message.error(
          response?.message ??
            t('pages.settings.replication.loadFailed', 'Could not read the settings'),
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        message.error(t('pages.settings.replication.loadFailed', 'Could not read the settings'));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [form, t]);

  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, [load]);

  const save = async (values: Settings) => {
    if (!loaded || !canAdmin || saving) return;
    setSaving(true);
    try {
      const response = await updateReplicationSettings(values);
      if (response?.success) {
        if (response.data) form.setFieldsValue(response.data);
        setOverridden(response.overridden ?? {});
        setDirty(false);
        message.success(
          t('pages.settings.replication.saved', 'Saved. A task reads these when it next starts.'),
        );
      } else {
        message.error(response?.message ?? t('pages.settings.replication.saveFailed', 'Not saved'));
      }
    } catch (error) {
      message.error(
        apiErrorMessage(error) || t('pages.settings.replication.saveFailed', 'Not saved'),
      );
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
      ) : !loaded ? (
        <Alert
          type="error"
          showIcon
          message={t('pages.settings.replication.loadFailed', 'Could not read the settings')}
        />
      ) : (
        <Form
          form={form}
          clearOnDestroy
          initialValues={loaded}
          disabled={!canAdmin || saving}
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
              <NumberField
                name="verifyIntervalSeconds"
                override={overrideNote('verifyIntervalSeconds')}
                label={t('pages.settings.replication.verifyInterval', 'Interval')}
                suffix="sec"
                hint="0 leaves the check off."
              />
              <ToggleField
                name="verifyRepair"
                override={overrideNote('verifyRepair')}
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
              <NumberField
                name="lagAlertSeconds"
                override={overrideNote('lagAlertSeconds')}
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
              <ToggleField
                name="recopyOnUnusablePosition"
                override={overrideNote('recopyOnUnusablePosition')}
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
                <NumberField
                  name="redisBufferMaxBytes"
                  override={overrideNote('redisBufferMaxBytes')}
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
              <NumberField
                name="batchMaxEvents"
                override={overrideNote('batchMaxEvents')}
                label={t('pages.settings.replication.batchEvents', 'Events per batch')}
              />
              <NumberField
                name="batchMaxBytes"
                override={overrideNote('batchMaxBytes')}
                label={t('pages.settings.replication.batchBytes', 'Bytes per batch')}
                suffix="bytes"
              />
              <NumberField
                name="queueMaxEvents"
                override={overrideNote('queueMaxEvents')}
                label={t('pages.settings.replication.queueEvents', 'Events queued')}
              />
              <NumberField
                name="queueMaxBytes"
                override={overrideNote('queueMaxBytes')}
                label={t('pages.settings.replication.queueBytes', 'Bytes queued')}
                suffix="bytes"
              />
              <NumberField
                name="snapshotQueueMaxEvents"
                override={overrideNote('snapshotQueueMaxEvents')}
                label={t(
                  'pages.settings.replication.snapshotQueueEvents',
                  'Events queued by a first copy',
                )}
              />
              <NumberField
                name="flushIntervalMs"
                override={overrideNote('flushIntervalMs')}
                label={t('pages.settings.replication.flushInterval', 'Batch wait')}
                suffix="ms"
              />
              <NumberField
                name="copyBatchRows"
                override={overrideNote('copyBatchRows')}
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
                <NumberField
                  name="mongoStreamAwaitMs"
                  override={overrideNote('mongoStreamAwaitMs')}
                  label={t('pages.settings.replication.streamAwait', 'Change stream await window')}
                  suffix="ms"
                  hint={t(
                    'pages.settings.replication.streamAwaitNote',
                    'On a sharded source this is a floor under every change’s latency: mongos answers when the window ends rather than when the event arrives. Shorter is less delay and one more poll per interval.',
                  )}
                />
              </div>
              <ToggleField
                name="mongoWholeDocuments"
                override={overrideNote('mongoWholeDocuments')}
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
                      style={{ marginBottom: 0 }}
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
            <Button type="primary" htmlType="submit" loading={saving}>
              {t('pages.settings.replication.save', 'Save')}
            </Button>
          </div>
        </Form>
      )}
    </div>
  );
};

export default ReplicationSettings;
