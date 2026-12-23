import React, { useState, useEffect, useRef } from 'react';
import {
  StepsForm,
  ProFormText,
  ProFormSelect,
  ProFormDependency,
} from '@ant-design/pro-components';
import { Alert, message, Button, Transfer } from 'antd';
import type { FormInstance } from 'antd';
import { addSyncTask, updateSync, testConnection } from '@/services/ant-design-pro/sync';
import { useIntl } from '@umijs/max';
import type { SyncConn, SyncRecord } from '@/services/ant-design-pro/syncTypes';
import WizardModal from '@/components/WizardModal';
import { readMapping, writeMappings } from './mappings';
import WholeDatabaseControl from './WholeDatabaseControl';
import TableConfiguration from './TableConfiguration';
import dayjs from 'dayjs';

type Role = 'source' | 'target';

function ConnectionFields({
  role,
  testing,
  onTest,
}: {
  role: Role;
  testing: boolean;
  onTest: (role: Role) => void;
}) {
  const intl = useIntl();
  const name = role + 'Conn';
  const prefix = role === 'source' ? 'Source' : 'Target';
  const fields = [
    { key: 'host', label: 'host', prompt: 'Host', required: true },
    { key: 'port', label: 'port', prompt: 'Port', required: true },
    { key: 'user', label: 'username', prompt: 'Username' },
    { key: 'password', label: 'password', prompt: 'Password' },
    { key: 'database', label: 'databaseName', prompt: 'DB', required: true },
  ];
  return (
    <>
      {fields.map(({ key, label, prompt, required }) => {
        const placeholder = intl.formatMessage({ id: 'pages.sync.pleaseEnter' + prefix + prompt });
        return (
          <ProFormText
            key={key}
            name={[name, key]}
            label={intl.formatMessage({ id: 'pages.sync.' + label })}
            placeholder={placeholder}
            fieldProps={
              key === 'password'
                ? { type: 'password', autoComplete: 'new-password' }
                : { autoComplete: 'off' }
            }
            rules={required ? [{ required: true, message: placeholder }] : undefined}
          />
        );
      })}
      <Button loading={testing} onClick={() => onTest(role)}>
        Test Connection
      </Button>
    </>
  );
}

interface AddSyncProps {
  record?: SyncRecord;
  onSuccess: () => void;
  onCancel: () => void;
}

const AddSync: React.FC<AddSyncProps> = ({ record, onSuccess, onCancel }) => {
  const intl = useIntl();
  const formRef = useRef<FormInstance>();
  // Each dialog owns its credentials. Closing it also discards its schema cache.
  const [sourceType, setSourceType] = useState(record?.sourceType || 'mysql');
  const [sourceConn, setSourceConn] = useState<Required<SyncConn>>();
  const [currentStep, setCurrentStep] = useState(0);
  const [testing, setTesting] = useState(false);
  const testRequest = useRef<AbortController>();
  useEffect(() => () => testRequest.current?.abort(), []);
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState<string[]>([]);
  const [mapping, setMapping] = useState(() => readMapping(record?.mappings?.[0]));
  const [wholeDatabase, setWholeDatabase] = useState(!!record && !mapping.keys.length);
  const taskId = record?.id?.toString() ?? '';
  const changeMapping = (patch: Partial<typeof mapping>) =>
    setMapping((previous) => ({ ...previous, ...patch }));
  const missing = React.useMemo(() => {
    const names = new Set(available);
    return mapping.keys.filter((name) => !names.has(name));
  }, [available, mapping.keys]);
  const tableData = React.useMemo(
    () => [...available, ...missing].map((key) => ({ key, title: key })),
    [available, missing],
  );

  const handleSubmit = async (values: SyncRecord) => {
    if (saving) return false;
    const postgres = values.sourceType === 'postgresql';
    const payload: SyncRecord = {
      ...record,
      taskName: values.taskName,
      sourceType: values.sourceType,
      sourceConn: { ...record?.sourceConn, ...values.sourceConn },
      targetConn: { ...record?.targetConn, ...values.targetConn },
      pg_replication_slot: postgres ? values.pg_replication_slot : undefined,
      pg_plugin: postgres ? values.pg_plugin : undefined,
      pg_publication_names: postgres ? values.pg_publication_names : undefined,
      ...writeMappings(
        record,
        wholeDatabase ? [] : mapping.keys,
        mapping.security,
        mapping.settings,
        mapping.conditions,
      ),
      lastUpdateTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    };

    setSaving(true);
    try {
      const result = taskId
        ? await updateSync({ id: taskId, body: payload })
        : await addSyncTask({ ...payload, status: 'Running', enable: true });
      if (!result.success) throw new Error();
      message.success(
        intl.formatMessage({ id: taskId ? 'pages.sync.updateSucesss' : 'pages.sync.addSucesss' }),
      );
      onSuccess();
      return true;
    } catch {
      message.error(
        intl.formatMessage({ id: taskId ? 'pages.sync.updateFailed' : 'pages.sync.addFailed' }),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const probe = async (role: Role, advance = false) => {
    if (testRequest.current) return false;
    const conn: SyncConn = formRef.current?.getFieldValue(`${role}Conn`) || {};
    if (!conn.host || !conn.port || !conn.database) {
      message.error(
        intl.formatMessage({
          id: role === 'source' ? 'pages.sync.completeSourceConn' : 'pages.sync.completeTargetConn',
        }),
      );
      return false;
    }
    const connection = {
      host: conn.host,
      port: conn.port,
      database: conn.database,
      user: conn.user || '',
      password: conn.password || '',
    };
    const prefix = `pages.sync.${role}Conn${advance ? 'Auto' : ''}`;
    const controller = new AbortController();
    testRequest.current = controller;
    setTesting(true);
    try {
      const result = await testConnection(
        { dbType: sourceType, ...connection, taskId, role },
        controller.signal,
      );
      if (controller.signal.aborted) return false;
      if (!result.success) throw new Error();
      if (role === 'source') {
        setSourceConn(connection);
        setAvailable(result.data.tables ?? []);
      }
      message.success(intl.formatMessage({ id: prefix + 'Success' }));
      return true;
    } catch {
      if (controller.signal.aborted) return false;
      message.error(intl.formatMessage({ id: prefix + 'Failed' }));
      return false;
    } finally {
      testRequest.current = undefined;
      if (!controller.signal.aborted) setTesting(false);
    }
  };

  return (
    <StepsForm
      formRef={formRef}
      onFinish={handleSubmit}
      formProps={{
        preserve: true,
        validateTrigger: [],
        autoComplete: 'off',
      }}
      current={currentStep}
      onCurrentChange={setCurrentStep}
      stepsProps={{ size: 'small' }}
      stepsFormRender={(dom, submitter) => (
        <WizardModal
          title={
            taskId
              ? intl.formatMessage({ id: 'pages.sync.editConfig' })
              : intl.formatMessage({ id: 'pages.sync.addConfig' })
          }
          step={currentStep}
          footer={submitter}
          saving={saving}
          onCancel={onCancel}
          width={860}
        >
          {dom}
        </WizardModal>
      )}
    >
      <StepsForm.StepForm
        name="dataSourceTypeStep"
        title={intl.formatMessage({ id: 'pages.sync.sourceTypeStep' })}
        initialValues={{
          sourceType: record?.sourceType || 'mysql',
          taskName: record?.taskName || '',
          pg_replication_slot: record?.pg_replication_slot || 'sync_slot',
          pg_plugin: record?.pg_plugin || 'pgoutput',
          pg_publication_names: record?.pg_publication_names || 'mypub',
        }}
        onFinish={async (values) => {
          setSourceType(values.sourceType);
          return true;
        }}
      >
        <ProFormText
          name="taskName"
          label={intl.formatMessage({ id: 'pages.sync.taskName' })}
          placeholder={intl.formatMessage({ id: 'pages.sync.pleaseEnterTaskName' })}
          fieldProps={{ autoComplete: 'off' }}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.sync.pleaseEnterTaskName' }),
            },
          ]}
        />
        <ProFormSelect
          name="sourceType"
          label={intl.formatMessage({ id: 'pages.sync.sourceType' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'pages.sync.pleaseSelectSourceType' }),
            },
          ]}
          options={[
            { label: 'mongodb', value: 'mongodb' },
            { label: 'mysql', value: 'mysql' },
            { label: 'mariadb', value: 'mariadb' },
            { label: 'postgresql', value: 'postgresql' },
            { label: 'redis', value: 'redis' },
          ]}
        />

        <ProFormDependency name={['sourceType']}>
          {({ sourceType }) => {
            switch (sourceType) {
              case 'postgresql':
                return (
                  <>
                    <ProFormText
                      name="pg_replication_slot"
                      label="PostgreSQL Replication Slot"
                      fieldProps={{ autoComplete: 'off' }}
                    />
                    <ProFormText
                      name="pg_plugin"
                      label="PostgreSQL Plugin"
                      fieldProps={{ autoComplete: 'off' }}
                    />
                    <ProFormText
                      name="pg_publication_names"
                      label="PostgreSQL Publication Names"
                      fieldProps={{ autoComplete: 'off' }}
                    />
                  </>
                );
              default:
                return null;
            }
          }}
        </ProFormDependency>
      </StepsForm.StepForm>

      <StepsForm.StepForm
        name="sourceConnStep"
        title={intl.formatMessage({ id: 'pages.sync.sourceDBConnStep' })}
        initialValues={{ sourceConn: record?.sourceConn || {} }}
        onFinish={() => probe('source', true)}
      >
        <ConnectionFields role="source" testing={testing} onTest={probe} />
      </StepsForm.StepForm>

      <StepsForm.StepForm
        name="targetConnStep"
        title={intl.formatMessage({ id: 'pages.sync.targetDBConnStep' })}
        initialValues={{ targetConn: record?.targetConn || {} }}
        onFinish={() => probe('target', true)}
      >
        <ConnectionFields role="target" testing={testing} onTest={probe} />
      </StepsForm.StepForm>

      <StepsForm.StepForm
        name="mappingStep"
        title={intl.formatMessage({ id: 'pages.sync.tableMappingStep' })}
      >
        <WholeDatabaseControl
          checked={wholeDatabase}
          label={intl.formatMessage({ id: 'pages.sync.wholeDatabaseLabel' })}
          description={intl.formatMessage({ id: 'pages.sync.wholeDatabaseHelp' })}
          onChange={setWholeDatabase}
          clearSelection={() => changeMapping({ keys: [] })}
        />
        {!wholeDatabase && !mapping.keys.length && (
          <Alert
            showIcon
            type="warning"
            message="Saving with no tables selected will replicate the whole database."
          />
        )}
        {(record?.mappings?.length ?? 0) > 1 && (
          <Alert
            showIcon
            type="info"
            message="Only the first mapping is shown. Other mappings will be preserved."
          />
        )}
        {!wholeDatabase && (
          <>
            {missing.length > 0 && (
              <Alert
                showIcon
                type="warning"
                message={`Not returned by this connection: ${missing.join(', ')}. Still selected until removed.`}
              />
            )}
            <Transfer
              dataSource={tableData}
              titles={[
                intl.formatMessage({ id: 'pages.sync.availableTables' }),
                intl.formatMessage({ id: 'pages.sync.selectedTables' }),
              ]}
              targetKeys={mapping.keys}
              onChange={(keys) => changeMapping({ keys: keys.map(String) })}
              render={(item) => item.title}
              listStyle={{ width: 300, height: 300 }}
              showSearch
              filterOption={(query, option) =>
                option.title.toLowerCase().includes(query.toLowerCase())
              }
            />
            {currentStep === 3 && mapping.keys.length > 0 && sourceConn && (
              <TableConfiguration
                mapping={mapping}
                onChange={changeMapping}
                sourceType={sourceType}
                taskId={taskId}
                connection={sourceConn}
              />
            )}
          </>
        )}
      </StepsForm.StepForm>
    </StepsForm>
  );
};

export default AddSync;
