import React, { useEffect, useState } from 'react';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Form,
  InputNumber,
  Space,
  Spin,
  Switch,
  Typography,
  message,
} from 'antd';
import { useIntl } from '@umijs/max';
import {
  getReplicationSettings,
  updateReplicationSettings,
  type ReplicationSettings as Settings,
} from '@/services/ant-design-pro/settings';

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
  const [overridden, setOverridden] = useState<Record<string, string>>({});

  const t = (id: string, fallback: string) => intl.formatMessage({ id, defaultMessage: fallback });

  const load = async () => {
    setLoading(true);
    try {
      const response = await getReplicationSettings();
      if (response?.success && response.data) {
        form.setFieldsValue(response.data);
        setOverridden(response.overridden ?? {});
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

  return (
    <PageContainer
      header={{
        title: t('pages.settings.replication.title', 'Replication settings'),
        subTitle: t(
          'pages.settings.replication.subTitle',
          'Stored in the control database and read when a task next starts. Zero means the built-in default.',
        ),
      }}
    >
      <Spin spinning={loading}>
        <Form form={form} layout="vertical" onFinish={save} disabled={loading}>
          <Card
            title={t('pages.settings.replication.verify', 'Consistency check')}
            style={{ marginBottom: 16 }}
          >
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={t(
                'pages.settings.replication.verifyNote',
                'A full comparison reads every replicated row twice, on the source and on the target.',
              )}
            />
            <Form.Item
              label={t(
                'pages.settings.replication.verifyInterval',
                'Interval, seconds (0 leaves it off)',
              )}
              name="verifyIntervalSeconds"
              extra={overrideNote('verifyIntervalSeconds')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t('pages.settings.replication.verifyRepair', 'Repair what it finds')}
              name="verifyRepair"
              valuePropName="checked"
              extra={
                overrideNote('verifyRepair') ??
                t(
                  'pages.settings.replication.verifyRepairNote',
                  'A check that repairs is a second writer on the target.',
                )
              }
            >
              <Switch />
            </Form.Item>
          </Card>

          <Card
            title={t('pages.settings.replication.monitoring', 'Monitoring')}
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              label={t(
                'pages.settings.replication.lagAlert',
                'Lag alert, seconds (0 keeps the default)',
              )}
              name="lagAlertSeconds"
              extra={overrideNote('lagAlertSeconds')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.retention',
                'Keep monitoring history, days (0 keeps the default)',
              )}
              name="monitoringRetentionDays"
              extra={overrideNote('monitoringRetentionDays')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
          </Card>

          <Card
            title={t('pages.settings.replication.batches', 'Batches')}
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              label={t(
                'pages.settings.replication.batchEvents',
                'Events per batch (0 keeps the default)',
              )}
              name="batchMaxEvents"
              extra={overrideNote('batchMaxEvents')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.batchBytes',
                'Bytes per batch (0 keeps the default)',
              )}
              name="batchMaxBytes"
              extra={
                overrideNote('batchMaxBytes') ??
                t(
                  'pages.settings.replication.batchBytesNote',
                  'This is what bounds the memory a batch of large rows takes.',
                )
              }
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
          </Card>

          <Card
            title={t('pages.settings.replication.recovery', 'Recovery')}
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              label={t(
                'pages.settings.replication.recopy',
                'Copy the source again when the stored position cannot be used',
              )}
              name="recopyOnUnusablePosition"
              valuePropName="checked"
              extra={
                overrideNote('recopyOnUnusablePosition') ??
                t(
                  'pages.settings.replication.recopyNote',
                  'Redis keeps its replication history in memory, so a restart of the source ends the history every stored position belongs to and the task can no longer resume. On, the task rebuilds the target by copying the source and then removes whatever the source has deleted since. Off, it stops and waits for someone \u2014 which for a standby means standing still until somebody notices.',
                )
              }
            >
              <Switch />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.redisBuffer',
                'Redis buffer per shard, bytes (0 divides the volume between the shards)',
              )}
              name="redisBufferMaxBytes"
              extra={
                overrideNote('redisBufferMaxBytes') ??
                t(
                  'pages.settings.replication.redisBufferNote',
                  'The replication stream is written to local disk so that a stopped task resumes from there instead of taking a full copy \u2014 the source keeps a megabyte, this keeps gigabytes. Left at zero, each shard gets a share of the volume it is written to; a fixed figure per shard can add up to more disk than exists.',
                )
              }
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
          </Card>

          <Card
            title={t('pages.settings.replication.queues', 'Queues and copies')}
            style={{ marginBottom: 16 }}
          >
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={t(
                'pages.settings.replication.queuesNote',
                'The byte bound is what decides how much memory a running task can take. The copy batch is the load a first copy puts on the source.',
              )}
            />
            <Form.Item
              label={t(
                'pages.settings.replication.queueEvents',
                'Events queued between reading and applying (0 keeps the default)',
              )}
              name="queueMaxEvents"
              extra={overrideNote('queueMaxEvents')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.queueBytes',
                'Bytes queued between reading and applying (0 keeps the default)',
              )}
              name="queueMaxBytes"
              extra={overrideNote('queueMaxBytes')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.snapshotQueueEvents',
                'Events queued by a first copy (0 keeps the default)',
              )}
              name="snapshotQueueMaxEvents"
              extra={overrideNote('snapshotQueueMaxEvents')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.flushInterval',
                'How long a batch waits to fill, milliseconds (0 keeps the default)',
              )}
              name="flushIntervalMs"
              extra={overrideNote('flushIntervalMs')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.copyBatchRows',
                'Rows or documents per round trip of a first copy (0 keeps the default)',
              )}
              name="copyBatchRows"
              extra={overrideNote('copyBatchRows')}
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
          </Card>

          <Card
            title={t('pages.settings.replication.mongo', 'MongoDB')}
            style={{ marginBottom: 16 }}
          >
            <Form.Item
              label={t(
                'pages.settings.replication.streamAwait',
                'Change stream await window, milliseconds (0 keeps the default)',
              )}
              name="mongoStreamAwaitMs"
              extra={
                overrideNote('mongoStreamAwaitMs') ??
                t(
                  'pages.settings.replication.streamAwaitNote',
                  'On a sharded source this is a floor under every change\u2019s latency: mongos answers when the window ends rather than when the event arrives. Shorter is less delay and one more poll per interval.',
                )
              }
            >
              <InputNumber min={0} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.wholeDocuments',
                'Replicate updates as whole documents',
              )}
              name="mongoWholeDocuments"
              valuePropName="checked"
              extra={
                overrideNote('mongoWholeDocuments') ??
                t(
                  'pages.settings.replication.wholeDocumentsNote',
                  'Off, an update carries the fields it changed: a one-megabyte document whose status flips costs a few bytes instead of a megabyte each way. On, every update is read back whole on the source and written whole to the target \u2014 the way this worked before, and the way back if a delta is ever wrong for a collection.',
                )
              }
            >
              <Switch />
            </Form.Item>
            <Form.Item
              label={t(
                'pages.settings.replication.noTransaction',
                'Apply batches without a transaction',
              )}
              name="mongoNoTransaction"
              valuePropName="checked"
              extra={
                overrideNote('mongoNoTransaction') ??
                t(
                  'pages.settings.replication.noTransactionNote',
                  'Gives up the atomicity of a batch: a half-applied batch and its position stop being one thing.',
                )
              }
            >
              <Switch />
            </Form.Item>
          </Card>

          <Space>
            <Button type="primary" htmlType="submit" loading={saving}>
              {t('pages.settings.replication.save', 'Save')}
            </Button>
            <Button onClick={load} disabled={saving}>
              {t('pages.settings.replication.reload', 'Reload')}
            </Button>
          </Space>
        </Form>
      </Spin>
    </PageContainer>
  );
};

export default ReplicationSettings;
