import React, { useMemo, useState } from 'react';
import { Alert, Form, Input, Radio, Select, message } from 'antd';
import { useIntl } from '@umijs/max';
import ConnectionStatus from '@/components/ConnectionStatus';
import WizardModal from '@/components/WizardModal';
import { useConnectionProbe } from '@/hooks/useConnectionProbe';
import { saveBackup } from '@/services/ant-design-pro/backup';
import {
  formValues,
  matchTables,
  toRequest,
  type BackupJob,
  type FormValues,
  type Selection,
} from './jobs';
import DataSelection from './DataSelection';
import ScheduleInput from './ScheduleInput';

interface Props {
  job?: BackupJob;
  onCancel: () => void;
  onSaved: () => void;
}

const DATA = 1;
const DESTINATION = 2;
const defaultPorts = { mongodb: '27017', mysql: '3306' };
const formats = {
  mongodb: [
    { value: 'json', label: 'JSON' },
    { value: 'bson', label: 'BSON' },
  ],
  mysql: [
    { value: 'csv', label: 'CSV' },
    { value: 'sql', label: 'SQL' },
  ],
};
const required = (text: string) => [{ required: true, whitespace: true, message: text }];

export default function BackupForm({ job, onCancel, onSaved }: Props) {
  const intl = useIntl();
  const [form] = Form.useForm<FormValues>();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const probe = useConnectionProbe();
  const [initial] = useState(() => {
    const values = formValues(job);
    return job ? values : { ...values, port: defaultPorts[values.sourceType] };
  });
  const sourceType = Form.useWatch('sourceType', form) ?? initial.sourceType;
  const [selectedTables, setSelectedTables] = useState(job?.database.tables || []);
  const initialQuery = job ? job.query : {};
  const [selection, setSelection] = useState<Selection>({
    tableSelectionMode: job?.tableSelectionMode || 'fixed',
    regexPattern: job?.regexPattern || '',
    selectedFields: job?.database.fields || {},
    query: initialQuery || {},
  });
  const preview = useMemo(
    () => matchTables(probe.tables, selection.regexPattern),
    [probe.tables, selection.regexPattern],
  );
  // Until the database has been read, a pattern keeps the matches it was saved with.
  const matched = probe.status === 'ok' ? preview.matches : job?.database.tables || [];
  const tables = selection.tableSelectionMode === 'fixed' ? selectedTables : matched;

  const connect = async (force = false) => {
    const values: FormValues = form.getFieldsValue(true);
    const connected = await probe.test(
      {
        dbType: values.sourceType,
        host: values.host,
        port: values.port,
        database: values.database,
        user: values.username || '',
        password: values.password || '',
        backupId: job?.id || '',
      },
      force,
    );
    if (!connected) setStep(0);
    return connected;
  };

  const validate = async (names?: (keyof FormValues)[]) => {
    try {
      await form.validateFields(names);
      return true;
    } catch (error) {
      const field = (error as { errorFields?: { name: React.Key[] }[] }).errorFields?.[0]?.name[0];
      setStep(field === 'gcsPath' || field === 'cronExpression' ? DESTINATION : 0);
      return false;
    }
  };

  const testOne = async () => {
    if (await validate(['host', 'port', 'database'])) connect(true);
  };

  const requireTables = (names = tables) => {
    if (names.length) return true;
    setStep(DATA);
    message.error(intl.formatMessage({ id: 'pages.backup.messages.selectAtLeastOneTable' }));
    return false;
  };

  const goTo = async (next: number) => {
    if (next > step) {
      if (!(await validate(['name', 'sourceType', 'host', 'port', 'database']))) return;
      // Only choosing tables needs the database. The destination can be edited without it.
      if ((!job || next === DATA) && !(await connect())) return;
      if (!job && next === DESTINATION && step === DATA && !requireTables()) return;
    }
    setStep(next);
  };

  const save = async () => {
    if (saving || !initialQuery || !(await validate())) return;
    const values: FormValues = form.getFieldsValue(true);
    const changed =
      !job ||
      (['sourceType', 'host', 'port', 'database', 'username', 'password'] as const).some(
        (key) => values[key] !== initial[key],
      );
    let chosen = tables;
    if (changed) {
      const found = await connect();
      if (!found) return;
      // This render still holds the matches of the previous connection.
      if (selection.tableSelectionMode === 'regex')
        chosen = matchTables(found, selection.regexPattern).matches;
    }
    if (!requireTables(chosen)) return;
    setSaving(true);
    try {
      await saveBackup(toRequest(values, selection, chosen, job), job?.id);
      message.success(
        intl.formatMessage({
          id: job ? 'pages.backup.messages.taskUpdated' : 'pages.backup.messages.taskCreated',
        }),
      );
      onSaved();
    } catch {
      message.error('Could not save the backup workflow.');
    } finally {
      setSaving(false);
    }
  };

  const changeEngine = (engine: FormValues['sourceType']) => {
    const port = form.getFieldValue('port');
    form.setFieldsValue({
      port: !port || Object.values(defaultPorts).includes(port) ? defaultPorts[engine] : port,
      fileType: engine === 'mysql' ? 'csv' : 'json',
    });
  };

  return (
    <WizardModal
      title={intl.formatMessage({
        id: job ? 'pages.backup.modal.editTitle' : 'pages.backup.modal.createTitle',
      })}
      steps={['Source', 'Data', 'Schedule and destination']}
      step={step}
      onStep={goTo}
      editing={!!job}
      createText="Create workflow"
      busy={probe.status === 'testing'}
      saving={saving}
      saveDisabled={!initialQuery}
      onSave={save}
      onCancel={onCancel}
    >
      {!initialQuery && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="The stored query could not be read. Saving is disabled to preserve the original filters."
        />
      )}
      <Form<FormValues>
        form={form}
        layout="vertical"
        autoComplete="off"
        requiredMark={false}
        initialValues={initial}
        disabled={saving}
        hidden={step === DATA}
        onValuesChange={(changed) => {
          if (
            ['sourceType', 'host', 'port', 'database', 'username', 'password'].some(
              (key) => key in changed,
            )
          )
            probe.reset();
        }}
      >
        <div hidden={step !== 0}>
          <div className="field-row">
            <Form.Item name="name" label="Workflow name" rules={required('Enter a workflow name')}>
              <Input autoFocus placeholder="users-daily-backup" />
            </Form.Item>
            <Form.Item name="sourceType" label="Database engine">
              <Select
                onChange={changeEngine}
                options={[
                  { value: 'mongodb', label: 'MongoDB' },
                  { value: 'mysql', label: 'MySQL' },
                ]}
              />
            </Form.Item>
          </div>
          <section className="form-panel">
            <h3>Connection</h3>
            <div className="field-row connection">
              <Form.Item name="host" label="Host" rules={required('Enter a host')}>
                <Input placeholder="db.example.com" />
              </Form.Item>
              <Form.Item name="port" label="Port" rules={required('Enter a port')}>
                <Input />
              </Form.Item>
              <Form.Item name="database" label="Database" rules={required('Enter a database')}>
                <Input />
              </Form.Item>
            </div>
            <div className="field-row">
              <Form.Item name="username" label="Username">
                <Input />
              </Form.Item>
              <Form.Item name="password" label="Password">
                <Input type="password" autoComplete="new-password" />
              </Form.Item>
            </div>
            <ConnectionStatus state={probe} onTest={testOne} />
          </section>
        </div>

        <div hidden={step !== DESTINATION}>
          <Form.Item
            name="cronExpression"
            label="Schedule"
            extra="Runs in the time zone of the Sync server."
            rules={[
              {
                validator: async (_, value?: string) => {
                  if ((value || '').trim().split(/\s+/).length !== 5)
                    throw new Error('Enter a cron expression with five fields');
                },
              },
            ]}
          >
            <ScheduleInput />
          </Form.Item>
          <Form.Item
            name="gcsPath"
            label="Cloud Storage path"
            rules={required('Enter a Cloud Storage path')}
          >
            <Input placeholder="gs://bucket/path" />
          </Form.Item>
          <div className="field-row">
            <Form.Item name="fileType" label="File format">
              <Radio.Group optionType="button" options={formats[sourceType] || formats.mongodb} />
            </Form.Item>
            <Form.Item name="compressionType" label="Compression">
              <Radio.Group
                optionType="button"
                options={[
                  { value: 'zip', label: 'ZIP' },
                  // The exporter writes a ZIP archive for both values. Keep the stored one.
                  ...(initial.compressionType === 'gzip' ? [{ value: 'gzip', label: 'GZIP' }] : []),
                  { value: 'none', label: 'None' },
                ]}
              />
            </Form.Item>
          </div>
        </div>
      </Form>

      {step === DATA && probe.params && (
        <DataSelection
          jobId={job?.id}
          connection={probe.params}
          allTables={probe.tables}
          tables={tables}
          error={preview.error}
          selection={selection}
          setSelection={setSelection}
          setSelectedTables={setSelectedTables}
          readOnlyQuery={!initialQuery}
        />
      )}
    </WizardModal>
  );
}
