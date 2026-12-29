import React, { useMemo, useState } from 'react';
import { Alert, Collapse, Form, Input, Select, message } from 'antd';
import dayjs from 'dayjs';
import { useIntl } from '@umijs/max';
import ConnectionStatus from '@/components/ConnectionStatus';
import TablePicker from '@/components/TablePicker';
import WizardModal from '@/components/WizardModal';
import { useConnectionProbe, type ProbeState } from '@/hooks/useConnectionProbe';
import { addSyncTask, updateSync } from '@/services/ant-design-pro/sync';
import type { SyncConn, SyncRecord } from '@/services/ant-design-pro/syncTypes';
import { defaultPort, engineOf, mysqlToMongoDB, nextPort, taskTypes, type Role } from './engines';
import { readMapping, writeMappings } from './mappings';
import ScopeControl from './ScopeControl';
import TableConfiguration from './TableConfiguration';

function ConnectionFields({
  role,
  engine,
  redis,
  state,
  onTest,
}: {
  role: Role;
  /** Named only when the two sides differ. */
  engine?: string;
  redis: boolean;
  state: ProbeState;
  onTest: () => void;
}) {
  const name = role + 'Conn';
  const required = (text: string) => [{ required: true, whitespace: true, message: text }];
  return (
    <section className="form-panel">
      <h3>
        {role === 'source' ? 'Source' : 'Target'}
        {engine && <small>{engine}</small>}
      </h3>
      <div className="field-row wide-first">
        <Form.Item name={[name, 'host']} label="Host" rules={required('Enter a host')}>
          <Input autoComplete="off" placeholder="db.example.com" />
        </Form.Item>
        <Form.Item name={[name, 'port']} label="Port" rules={required('Enter a port')}>
          <Input autoComplete="off" />
        </Form.Item>
      </div>
      <Form.Item
        name={[name, 'database']}
        label={redis ? 'Database number' : 'Database'}
        rules={required('Enter a database')}
      >
        <Input autoComplete="off" placeholder={redis ? '0' : undefined} />
      </Form.Item>
      <div className="field-row">
        <Form.Item name={[name, 'user']} label="Username">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name={[name, 'password']} label="Password">
          <Input type="password" autoComplete="new-password" />
        </Form.Item>
      </div>
      <ConnectionStatus state={state} onTest={onTest} />
    </section>
  );
}

interface AddSyncProps {
  record?: SyncRecord;
  onSuccess: () => void;
  onCancel: () => void;
}

// Sync keeps this table on a database it replicates. It is never data to copy.
const lockTable = '_sync_direction_lock';

const connectionOf = (conn: SyncConn = {}) => ({
  host: conn.host || '',
  port: String(conn.port ?? ''),
  database: String(conn.database ?? ''),
  user: conn.user || '',
  password: conn.password || '',
});

const AddSync: React.FC<AddSyncProps> = ({ record, onSuccess, onCancel }) => {
  const intl = useIntl();
  const [form] = Form.useForm<SyncRecord>();
  const taskId = record?.id?.toString() ?? '';
  const [initial] = useState(() => {
    const sourceType = record?.sourceType || 'mysql';
    const port = (role: Role) => (record ? undefined : defaultPort(sourceType, role));
    return {
      sourceType,
      taskName: record?.taskName || '',
      pg_replication_slot: record?.pg_replication_slot || 'sync_slot',
      pg_plugin: record?.pg_plugin || 'pgoutput',
      pg_publication_names: record?.pg_publication_names || 'mypub',
      sourceConn: { port: port('source'), ...record?.sourceConn },
      targetConn: { port: port('target'), ...record?.targetConn },
    };
  });
  const sourceType = Form.useWatch('sourceType', form) ?? initial.sourceType;
  const redis = sourceType === 'redis';
  const pair = sourceType === mysqlToMongoDB;
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  // Each dialog owns its credentials. Closing it also discards its schema cache.
  const source = useConnectionProbe();
  const target = useConnectionProbe();
  const probes = { source, target };
  const [mapping, setMapping] = useState(() => readMapping(record?.mappings?.[0]));
  const [allTables, setAllTables] = useState(!!record && !mapping.keys.length);
  // A MySQL to MongoDB task has to name its tables.
  const wholeDatabase = allTables && !pair;
  const [active, setActive] = useState('');
  const current = mapping.keys.includes(active) ? active : mapping.keys[0];
  const changeMapping = (patch: Partial<typeof mapping>) =>
    setMapping((previous) => ({ ...previous, ...patch }));

  const sourceTables = useMemo(
    () => source.tables.filter((name) => name !== lockTable),
    [source.tables],
  );
  const missing = useMemo(() => {
    const names = new Set(source.tables);
    return source.status === 'ok' ? mapping.keys.filter((name) => !names.has(name)) : [];
  }, [source.status, source.tables, mapping.keys]);
  // The backend writes only to collections that exist, so say which ones do not.
  const missingCollections = useMemo(() => {
    if (!pair || target.status !== 'ok') return [];
    const renamed = new Map(
      record?.mappings?.[0]?.tables?.map((item) => [item.sourceTable, item.targetTable]),
    );
    const names = new Set(target.tables);
    return mapping.keys.map((name) => renamed.get(name) || name).filter((name) => !names.has(name));
  }, [pair, target.status, target.tables, mapping.keys, record]);
  const notes = useMemo(() => {
    const filters = new Map<string, number>();
    for (const { table } of mapping.conditions) filters.set(table, (filters.get(table) || 0) + 1);
    return (name: string) => {
      const secured = Object.values(mapping.security[name] || {}).filter(
        (option) => option.encrypt || option.mask,
      ).length;
      const filtered = filters.get(name) || 0;
      return [secured && `${secured} protected`, filtered && 'count filter']
        .filter(Boolean)
        .join(' · ');
    };
  }, [mapping.conditions, mapping.security]);

  const probe = (role: Role, force = false) => {
    const values: SyncRecord = form.getFieldsValue(true);
    const connection = connectionOf(values[`${role}Conn`]);
    return probes[role].test(
      { dbType: engineOf(values.sourceType || '', role), ...connection, taskId, role },
      force,
    );
  };

  const testOne = async (role: Role) => {
    try {
      await form.validateFields(['host', 'port', 'database'].map((key) => [`${role}Conn`, key]));
    } catch {
      return;
    }
    probe(role, true);
  };

  const validate = async () => {
    try {
      await form.validateFields();
      return true;
    } catch {
      setStep(0);
      return false;
    }
  };

  const connect = async () => {
    const results = await Promise.all([probe('source'), probe('target')]);
    if (results.every(Boolean)) return true;
    setStep(0);
    return false;
  };

  const goTo = async (next: number) => {
    if (next > step && !((await validate()) && (await connect()))) return;
    setStep(next);
  };

  // Renaming a task does not need the databases to be reachable.
  const connectionsChanged = (values: SyncRecord) =>
    !record ||
    values.sourceType !== record.sourceType ||
    (['sourceConn', 'targetConn'] as const).some(
      (key) =>
        JSON.stringify(connectionOf(values[key])) !== JSON.stringify(connectionOf(record[key])),
    );

  const save = async () => {
    if (saving || !(await validate())) return;
    const values: SyncRecord = form.getFieldsValue(true);
    if (!redis && !wholeDatabase && !mapping.keys.length) {
      setStep(1);
      message.error(
        pair
          ? 'Select at least one table.'
          : 'Select at least one table, or choose the whole database.',
      );
      return;
    }
    if (connectionsChanged(values) && !(await connect())) return;

    // Redis tasks replicate a whole database. Keep any names an older task stored.
    const keys = redis
      ? record?.sourceType === 'redis'
        ? mapping.keys
        : []
      : wholeDatabase
        ? []
        : mapping.keys;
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
      ...writeMappings(record, keys, mapping.security, mapping.settings, mapping.conditions),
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
    } catch {
      message.error(
        intl.formatMessage({ id: taskId ? 'pages.sync.updateFailed' : 'pages.sync.addFailed' }),
      );
    } finally {
      setSaving(false);
    }
  };

  const changeEngine = (engine: string) => {
    const values: SyncRecord = form.getFieldsValue(true);
    form.setFieldsValue({
      sourceConn: { port: nextPort(values.sourceConn?.port, engine, 'source') },
      targetConn: { port: nextPort(values.targetConn?.port, engine, 'target') },
    });
    source.reset();
    target.reset();
  };

  return (
    <WizardModal
      title={intl.formatMessage({ id: taskId ? 'pages.sync.editConfig' : 'pages.sync.addConfig' })}
      steps={redis ? ['Connections'] : ['Connections', 'Tables']}
      step={step}
      onStep={goTo}
      editing={!!record}
      createText="Create and start"
      busy={source.status === 'testing' || target.status === 'testing'}
      saving={saving}
      onSave={save}
      onCancel={onCancel}
    >
      <Form
        form={form}
        layout="vertical"
        autoComplete="off"
        requiredMark={false}
        initialValues={initial}
        disabled={saving}
        onValuesChange={(changed: Partial<SyncRecord>) => {
          if (changed.sourceConn) source.reset();
          if (changed.targetConn) target.reset();
        }}
        hidden={step !== 0}
      >
        <div className="field-row">
          <Form.Item
            name="taskName"
            label="Task name"
            rules={[{ required: true, whitespace: true, message: 'Enter a task name' }]}
          >
            <Input autoFocus autoComplete="off" placeholder="orders-tokyo-to-osaka" />
          </Form.Item>
          <Form.Item name="sourceType" label="Database engine">
            <Select options={taskTypes} onChange={changeEngine} />
          </Form.Item>
        </div>
        <div className="form-panels">
          {(['source', 'target'] as const).map((role) => (
            <ConnectionFields
              key={role}
              role={role}
              engine={pair ? (role === 'source' ? 'MySQL' : 'MongoDB') : undefined}
              redis={redis}
              state={probes[role]}
              onTest={() => testOne(role)}
            />
          ))}
        </div>
        {redis && (
          <p className="input-note">
            A Redis task copies the whole database, so there are no tables to choose.
          </p>
        )}
        {sourceType === 'postgresql' && (
          <Collapse
            ghost
            size="small"
            className="more-options"
            items={[
              {
                key: 'postgresql',
                label: 'PostgreSQL replication options',
                forceRender: true,
                children: (
                  <div className="field-row thirds">
                    <Form.Item name="pg_replication_slot" label="Replication slot">
                      <Input autoComplete="off" />
                    </Form.Item>
                    <Form.Item name="pg_plugin" label="Output plugin">
                      <Input autoComplete="off" />
                    </Form.Item>
                    <Form.Item name="pg_publication_names" label="Publications">
                      <Input autoComplete="off" />
                    </Form.Item>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Form>

      {step === 1 && (
        <div className="wizard-stack">
          {!pair && <ScopeControl wholeDatabase={wholeDatabase} onChange={setAllTables} />}
          {pair && (
            <Alert
              showIcon
              type="warning"
              message="Do not change the primary key while this task exists"
              description="Data may become inconsistent. To change it, delete the task, change the primary key, clean up the old target data, then create the task again."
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
                  message={`Not found on the source: ${missing.join(', ')}. Still selected until removed.`}
                />
              )}
              {missingCollections.length > 0 && (
                <Alert
                  showIcon
                  type="warning"
                  message={`Not on the target yet: ${missingCollections.join(', ')}`}
                  description="Create each collection, with a unique index on the table's primary key, before saving. The task stops without them."
                />
              )}
              <div className="split-panel">
                <TablePicker
                  tables={sourceTables}
                  selected={mapping.keys}
                  onSelect={(keys) => changeMapping({ keys })}
                  active={current}
                  onActivate={setActive}
                  describe={notes}
                />
                {current && source.params ? (
                  <TableConfiguration
                    table={current}
                    mapping={mapping}
                    onChange={changeMapping}
                    connection={source.params}
                    taskId={taskId}
                    taskType={sourceType}
                  />
                ) : (
                  <div className="split-panel-empty">
                    Select a table to set how its fields are protected.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </WizardModal>
  );
};

export default AddSync;
