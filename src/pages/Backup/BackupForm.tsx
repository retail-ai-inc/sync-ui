import React, { useState, useRef, useMemo } from 'react';
import { Button, Form, Input, Select, Space, message, Row, Col } from 'antd';
import type { FormInstance } from 'antd';
import WizardModal from '@/components/WizardModal';
import { StepsForm } from '@ant-design/pro-components';
import { useIntl } from '@umijs/max';
import { testConnection } from '@/services/ant-design-pro/sync';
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

const { Option } = Select;

interface Props {
  job?: BackupJob;
  onCancel: () => void;
  onSaved: () => void;
}

export default function BackupForm({ job, onCancel, onSaved }: Props) {
  const intl = useIntl();
  const formRef = useRef<FormInstance>();
  const basicRef = useRef<FormInstance>();
  const [step, setStep] = useState(0);
  const testRequest = useRef<AbortController>();
  React.useEffect(() => () => testRequest.current?.abort(), []);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [initial] = useState(() => formValues(job));
  const [connection, setConnection] = useState(initial);
  const [allTables, setAllTables] = useState<string[]>([]);
  const [selectedTables, setSelectedTables] = useState(job?.database.tables || []);
  const initialQuery = job ? job.query : {};
  const [selection, setSelection] = useState<Selection>({
    tableSelectionMode: job?.tableSelectionMode || 'fixed',
    regexPattern: job?.regexPattern || '',
    selectedFields: job?.database.fields || {},
    query: initialQuery || {},
  });
  const [tab, setTab] = useState('collections');
  const preview = useMemo(
    () => matchTables(allTables, selection.regexPattern),
    [allTables, selection.regexPattern],
  );
  const tables = selection.tableSelectionMode === 'regex' ? preview.matches : selectedTables;

  const testDatabaseConnection = async (values: Partial<FormValues>) => {
    if (testRequest.current) return false;
    const data = { ...connection, ...values };
    if (!data.host || !data.port || !data.database) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.pleaseCompleteDBInfo' }));
      return false;
    }
    const controller = new AbortController();
    testRequest.current = controller;
    setTesting(true);
    try {
      const result = await testConnection(
        {
          dbType: data.sourceType,
          host: data.host,
          port: data.port,
          database: data.database,
          user: data.username || '',
          password: data.password || '',
          backupId: job?.id || '',
        },
        controller.signal,
      );
      if (controller.signal.aborted) return false;
      if (!result.success) throw new Error();
      setConnection(data);
      setAllTables(result.data.tables || []);
      message.success(intl.formatMessage({ id: 'pages.backup.messages.connectionSuccess' }));
      return true;
    } catch {
      if (controller.signal.aborted) return false;
      message.error(intl.formatMessage({ id: 'pages.backup.messages.connectionFailed' }));
      return false;
    } finally {
      testRequest.current = undefined;
      if (!controller.signal.aborted) setTesting(false);
    }
  };

  const handleSubmit = async (values: FormValues) => {
    if (saving || !initialQuery) return false;
    if (!tables.length) {
      message.error(intl.formatMessage({ id: 'pages.backup.messages.selectAtLeastOneTable' }));
      return false;
    }
    if (!values.gcsPath || !values.fileNamePattern) {
      setTab('destination');
      message.error('Complete the destination settings before saving.');
      return false;
    }
    setSaving(true);
    try {
      await saveBackup(toRequest(values, selection, tables, job), job?.id);
      message.success(
        intl.formatMessage({
          id: job ? 'pages.backup.messages.taskUpdated' : 'pages.backup.messages.taskCreated',
        }),
      );
      onSaved();
      return true;
    } catch {
      message.error('Could not save the backup workflow.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepsForm<FormValues>
      formRef={formRef}
      onFinish={handleSubmit}
      current={step}
      onCurrentChange={setStep}
      formProps={{ preserve: true, autoComplete: 'off' }}
      stepsProps={{ size: 'small' }}
      stepsFormRender={(dom, submitter) => (
        <WizardModal
          title={intl.formatMessage({
            id: job ? 'pages.backup.modal.editTitle' : 'pages.backup.modal.createTitle',
          })}
          step={step}
          onCancel={onCancel}
          saving={saving}
          width={800}
          footer={submitter}
        >
          {dom}
        </WizardModal>
      )}
    >
      <StepsForm.StepForm
        name="sourceType"
        title={intl.formatMessage({ id: 'pages.backup.tabs.sourceType' })}
        initialValues={{ name: initial.name, sourceType: initial.sourceType }}
        onFinish={async ({ name, sourceType }) => {
          if (sourceType !== connection.sourceType) {
            const port = basicRef.current?.getFieldValue('port');
            const defaults = {
              port:
                !port || ['3306', '27017'].includes(port)
                  ? sourceType === 'mysql'
                    ? '3306'
                    : '27017'
                  : port,
              fileType: sourceType === 'mysql' ? 'csv' : 'json',
            };
            basicRef.current?.setFieldsValue(defaults);
          }
          setConnection((current) => ({ ...current, name, sourceType }));
          return true;
        }}
      >
        <Form.Item
          name="name"
          label={intl.formatMessage({ id: 'pages.backup.form.name' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.name.required' }),
            },
          ]}
        >
          <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.name.placeholder' })} />
        </Form.Item>
        <Form.Item
          name="sourceType"
          label={intl.formatMessage({ id: 'pages.backup.form.sourceType' }) || 'Source Type'}
          rules={[
            {
              required: true,
              message:
                intl.formatMessage({ id: 'pages.backup.form.sourceType.required' }) ||
                'Please select source type',
            },
          ]}
        >
          <Select
            placeholder={
              intl.formatMessage({ id: 'pages.backup.form.sourceType.placeholder' }) ||
              'Select database type'
            }
          >
            <Option value="mongodb">MongoDB</Option>
            <Option value="mysql">MySQL</Option>
          </Select>
        </Form.Item>
      </StepsForm.StepForm>
      <StepsForm.StepForm
        name="basic"
        title={intl.formatMessage({ id: 'pages.backup.tabs.basic' })}
        formRef={basicRef}
        initialValues={{
          host: initial.host,
          port: initial.port,
          database: initial.database,
          username: initial.username,
          password: initial.password,
          fileType: initial.fileType,
          compressionType: initial.compressionType,
          cronExpression: initial.cronExpression,
        }}
        onFinish={testDatabaseConnection}
      >
        <Form.Item
          name="host"
          label={intl.formatMessage({ id: 'pages.backup.form.host' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.host.required' }),
            },
          ]}
        >
          <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.host.placeholder' })} />
        </Form.Item>
        <Form.Item
          name="port"
          label={intl.formatMessage({ id: 'pages.backup.form.port' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.port.required' }),
            },
          ]}
        >
          <Input placeholder={intl.formatMessage({ id: 'pages.backup.form.port.placeholder' })} />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="username"
              label={intl.formatMessage({ id: 'pages.backup.form.username' })}
            >
              <Input
                placeholder={intl.formatMessage({ id: 'pages.backup.form.username.placeholder' })}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="password"
              label={intl.formatMessage({ id: 'pages.backup.form.password' })}
            >
              <Input.Password
                placeholder={intl.formatMessage({ id: 'pages.backup.form.password.placeholder' })}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="database"
          label={intl.formatMessage({ id: 'pages.backup.form.database' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.database.required' }),
            },
          ]}
        >
          <Input
            placeholder={intl.formatMessage({ id: 'pages.backup.form.database.placeholder' })}
          />
        </Form.Item>
        <Form.Item
          name="cronExpression"
          label={intl.formatMessage({ id: 'pages.backup.form.cronExpression' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.cronExpression.required' }),
            },
          ]}
          tooltip={intl.formatMessage({ id: 'pages.backup.form.cronExpression.tooltip' })}
        >
          <Input
            placeholder={intl.formatMessage({
              id: 'pages.backup.form.cronExpression.placeholder',
            })}
          />
        </Form.Item>
        <Form.Item
          name="fileType"
          label={intl.formatMessage({ id: 'pages.backup.form.fileType' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.backup.form.fileType.required' }),
            },
          ]}
        >
          <Select placeholder={intl.formatMessage({ id: 'pages.backup.form.fileType.required' })}>
            {connection.sourceType === 'mysql' ? (
              <>
                <Option value="csv">CSV</Option>
                <Option value="sql">SQL</Option>
              </>
            ) : (
              <>
                <Option value="json">JSON</Option>
                <Option value="bson">BSON</Option>
              </>
            )}
          </Select>
        </Form.Item>
        <Form.Item
          name="compressionType"
          label="Compression Type"
          rules={[
            {
              required: true,
              message: 'Please select compression type',
            },
          ]}
        >
          <Select placeholder="Select compression type">
            <Option value="zip">ZIP</Option>
            <Option value="gzip">GZIP</Option>
            <Option value="none">None (uncompressed)</Option>
          </Select>
        </Form.Item>
        <Space>
          <Button
            type="primary"
            loading={testing}
            onClick={() => testDatabaseConnection(formRef.current?.getFieldsValue() || {})}
          >
            {intl.formatMessage({ id: 'pages.backup.form.testConnection' })}
          </Button>
        </Space>
      </StepsForm.StepForm>
      <StepsForm.StepForm
        name="dataSelectionAndDestination"
        title={
          (intl.formatMessage({ id: 'pages.backup.tabs.dataSelectionAndDestination' }) ||
            'Data Selection & Target Location') as string
        }
        initialValues={{ gcsPath: initial.gcsPath, fileNamePattern: initial.fileNamePattern }}
        onFinishFailed={() => setTab('destination')}
      >
        {step === 2 && (
          <DataSelection
            jobId={job?.id}
            connection={connection}
            allTables={allTables}
            tables={tables}
            preview={preview}
            selection={selection}
            setSelection={setSelection}
            setSelectedTables={setSelectedTables}
            invalidQuery={!initialQuery}
            tab={tab}
            setTab={setTab}
          />
        )}
      </StepsForm.StepForm>
    </StepsForm>
  );
}
