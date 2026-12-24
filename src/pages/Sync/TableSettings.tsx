import React from 'react';
import { Alert, Input, Switch } from 'antd';
import type { AdvancedSettings } from '@/services/ant-design-pro/syncTypes';
import { mysqlToMongoDB } from './engines';

interface Props {
  taskType: string;
  values: AdvancedSettings;
  onChange: (value: AdvancedSettings) => void;
}

// The settings each replicator reads. The others ignore all of them.
const supported: Record<string, string[]> = {
  mongodb: ['syncIndexes', 'ignoreDeleteOps'],
  [mysqlToMongoDB]: ['ignoreDeleteOps'],
};

const toggles = [
  { key: 'syncIndexes', label: 'Copy indexes', help: 'Create the source indexes on the target.' },
  {
    key: 'ignoreDeleteOps',
    label: 'Ignore deletes',
    help: 'Keep rows on the target after they are deleted on the source.',
  },
  {
    key: 'uploadToGcs',
    label: 'Upload changes to Cloud Storage',
    help: 'Also write the change stream to a bucket.',
  },
] as const;

export default function TableSettings({ taskType, values, onChange }: Props) {
  const available = supported[taskType] || [];
  return (
    <div className="option-list">
      {!available.length && (
        <Alert
          type="info"
          showIcon
          message="Rows deleted on the source are also deleted on the target."
          description="“Ignore deletes” is available only when the target is MongoDB."
        />
      )}
      {/* Offer a setting that has no effect only when it is on, so that it can be turned off. */}
      {toggles
        .filter(({ key }) => values[key] || available.includes(key))
        .map(({ key, label, help }) => (
          <label key={key}>
            <span>
              <strong>{label}</strong>
              <small>{help}</small>
            </span>
            <Switch
              size="small"
              aria-label={label}
              checked={values[key]}
              onChange={(checked) => onChange({ ...values, [key]: checked })}
            />
          </label>
        ))}
      {values.uploadToGcs && (
        <Input
          aria-label="Cloud Storage path"
          placeholder="gs://bucket/path"
          value={values.gcsAddress}
          onChange={(event) => onChange({ ...values, gcsAddress: event.target.value })}
          autoComplete="off"
        />
      )}
    </div>
  );
}
