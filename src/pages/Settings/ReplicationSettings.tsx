import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Collapse,
  Form,
  InputNumber,
  Skeleton,
  Switch,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useAccess, useIntl } from '@umijs/max';
import {
  getReplicationSettings,
  updateReplicationSettings,
  type ReplicationSettings as Settings,
} from '@/services/ant-design-pro/settings';
import { PageHeader, SectionCard } from '@/components/ui';
import { apiErrorMessage } from '@/utils/apiError';
import { brand } from '@/theme';

const { Text } = Typography;

/** A label whose longer explanation is one hover away, so the form stays scannable. */
const Label = ({ text, help }: { text: string; help?: string }) => (
  <span>
    {text}
    {help ? (
      <Tooltip title={help} styles={{ root: { maxWidth: 380 } }}>
        <QuestionCircleOutlined
          tabIndex={0}
          aria-label={`About ${text}`}
          style={{ marginLeft: 6, color: brand.faint }}
        />
      </Tooltip>
    ) : null}
  </span>
);

/** A numeric setting. The unit sits beside the value, the zero rule in the hint. */
const NumberField = ({
  name,
  label,
  hint,
  help,
  suffix,
  override,
}: {
  name: keyof Settings;
  override?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  help?: string;
  suffix?: string;
}) => (
  <Form.Item
    label={<Label text={label} help={help} />}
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

/** A switch at the end of its row, with the consequence of turning it on under the label. */
const ToggleField = ({
  name,
  label,
  hint,
  help,
  override,
}: {
  name: keyof Settings;
  override?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  help?: string;
}) => (
  <div className="toggle-field">
    <label htmlFor={name}>
      <strong>
        <Label text={label} help={help} />
      </strong>
      <small>{override ?? hint}</small>
    </label>
    <Form.Item name={name} valuePropName="checked" noStyle>
      <Switch />
    </Form.Item>
  </div>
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
  const [openGroups, setOpenGroups] = useState<string[]>([]);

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
      <Text type="warning" style={{ fontSize: 12.5 }}>
        {t('pages.settings.replication.overridden', 'Overruled by the environment')}:{' '}
        {overridden[field]}
      </Text>
    ) : undefined;

  const grid: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
    gap: '18px 20px',
  };

  const advanced: (keyof Settings)[][] = [
    [
      'batchMaxEvents',
      'batchMaxBytes',
      'queueMaxEvents',
      'queueMaxBytes',
      'snapshotQueueMaxEvents',
      'flushIntervalMs',
      'copyBatchRows',
      'redisBufferMaxBytes',
    ],
    ['mongoStreamAwaitMs', 'mongoWholeDocuments', 'mongoNoTransaction'],
  ];
  const overruled = (group: number) => {
    const count = advanced[group].filter((name) => overridden[name]).length;
    return count ? <Text type="warning">{count} set by the environment</Text> : null;
  };

  return (
    <div className="page settings-page">
      <PageHeader
        title={t('pages.settings.replication.title', 'Replication settings')}
        description="Read when a task next starts. 0 means the built-in default."
      />

      {loading ? (
        <div className="panel" style={{ padding: 24 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      ) : !loaded ? (
        <Alert
          type="error"
          showIcon
          message={t('pages.settings.replication.loadFailed', 'Could not read the settings')}
          action={<Button onClick={load}>Reload</Button>}
        />
      ) : (
        <Form
          form={form}
          clearOnDestroy
          initialValues={loaded}
          disabled={!canAdmin || saving}
          layout="vertical"
          onFinish={save}
          onFinishFailed={({ errorFields }) => {
            const failed = errorFields.map(({ name }) => name[0]);
            const groups = ['performance', 'mongodb'].filter((_, i) =>
              advanced[i].some((name) => failed.includes(name)),
            );
            setOpenGroups((current) => [...new Set([...current, ...groups])]);
          }}
          onValuesChange={() => setDirty(true)}
          requiredMark={false}
        >
          <SectionCard
            title="Monitoring"
            description="How delays and differences between source and target are found."
          >
            <div className="settings-stack">
              <div style={grid}>
                <NumberField
                  name="lagAlertSeconds"
                  override={overrideNote('lagAlertSeconds')}
                  label="Alert when a task falls behind by"
                  suffix="sec"
                />
                <NumberField
                  name="verifyIntervalSeconds"
                  override={overrideNote('verifyIntervalSeconds')}
                  label="Compare source and target every"
                  suffix="sec"
                  hint="0 turns the comparison off."
                  help="A full comparison reads every replicated row twice, on the source and on the target."
                />
              </div>
              <ToggleField
                name="verifyRepair"
                override={overrideNote('verifyRepair')}
                label="Repair differences"
                hint="Write to the target when a comparison finds a difference."
                help="A comparison that repairs is a second writer on the target."
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Recovery"
            description="What a task does when it cannot resume from its saved position."
          >
            <ToggleField
              name="recopyOnUnusablePosition"
              override={overrideNote('recopyOnUnusablePosition')}
              label="Copy the source again"
              hint="Off, the task stops and waits for someone to act."
              help="Redis keeps its replication history in memory, so restarting the source makes every saved position unusable. When on, the task copies the source again and then removes whatever the source has deleted since."
            />
          </SectionCard>

          <Collapse
            className="settings-advanced"
            activeKey={openGroups}
            onChange={(keys) => setOpenGroups(([] as string[]).concat(keys))}
            items={[
              {
                key: 'performance',
                label: 'Performance tuning',
                extra: overruled(0),
                forceRender: true,
                children: (
                  <div style={grid}>
                    <NumberField
                      name="batchMaxEvents"
                      override={overrideNote('batchMaxEvents')}
                      label="Events per batch"
                    />
                    <NumberField
                      name="batchMaxBytes"
                      override={overrideNote('batchMaxBytes')}
                      label="Bytes per batch"
                      suffix="bytes"
                    />
                    <NumberField
                      name="flushIntervalMs"
                      override={overrideNote('flushIntervalMs')}
                      label="Batch wait"
                      suffix="ms"
                    />
                    <NumberField
                      name="queueMaxEvents"
                      override={overrideNote('queueMaxEvents')}
                      label="Events queued"
                    />
                    <NumberField
                      name="queueMaxBytes"
                      override={overrideNote('queueMaxBytes')}
                      label="Bytes queued"
                      suffix="bytes"
                      help="This decides how much memory a running task can take."
                    />
                    <NumberField
                      name="snapshotQueueMaxEvents"
                      override={overrideNote('snapshotQueueMaxEvents')}
                      label="Events queued by a first copy"
                    />
                    <NumberField
                      name="copyBatchRows"
                      override={overrideNote('copyBatchRows')}
                      label="Rows per copy round trip"
                      help="The load a first copy puts on the source."
                    />
                    <NumberField
                      name="redisBufferMaxBytes"
                      override={overrideNote('redisBufferMaxBytes')}
                      label="Redis buffer per shard"
                      suffix="bytes"
                      help="Changes are kept on local disk so that a stopped task can resume without a full copy. At 0, each shard gets a share of the volume. A fixed figure per shard can add up to more disk than exists."
                    />
                  </div>
                ),
              },
              {
                key: 'mongodb',
                label: 'MongoDB',
                extra: overruled(1),
                forceRender: true,
                children: (
                  <div className="settings-stack">
                    <div style={grid}>
                      <NumberField
                        name="mongoStreamAwaitMs"
                        override={overrideNote('mongoStreamAwaitMs')}
                        label="Change stream wait"
                        suffix="ms"
                        help="On a sharded source, every change is delayed by at least this long. A shorter wait means less delay and more polling."
                      />
                    </div>
                    <ToggleField
                      name="mongoWholeDocuments"
                      override={overrideNote('mongoWholeDocuments')}
                      label="Replicate whole documents"
                      hint="Off, an update sends only the fields it changed."
                      help="When on, every update is read back whole from the source and written whole to the target. Use it if changed fields are ever applied wrongly for a collection."
                    />
                    <ToggleField
                      name="mongoNoTransaction"
                      override={overrideNote('mongoNoTransaction')}
                      label="Apply batches without a transaction"
                      hint={
                        <Text type="warning" style={{ fontSize: 12 }}>
                          A batch can be left half applied if the task stops.
                        </Text>
                      }
                    />
                  </div>
                ),
              },
            ]}
          />

          <div className="save-bar">
            <span>
              {dirty
                ? 'Unsaved changes. A running task picks them up when it next starts.'
                : 'No unsaved changes.'}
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
