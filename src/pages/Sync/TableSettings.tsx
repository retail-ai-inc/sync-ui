import React from 'react';
import { Alert, Input, Switch } from 'antd';
import type { AdvancedSettings } from '@/services/ant-design-pro/syncTypes';

interface Props {
  /** The other replicators do not read these settings. */
  mongodb: boolean;
  values: AdvancedSettings;
  onChange: (value: AdvancedSettings) => void;
}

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

export default function TableSettings({ mongodb, values, onChange }: Props) {
  return (
    <div className="option-list">
      {!mongodb && (
        <Alert
          type="info"
          showIcon
          message="Rows deleted on the source are also deleted on the target."
          description="“Ignore deletes” and “Copy indexes” only work for MongoDB tasks."
        />
      )}
      {/* Offer a setting that has no effect only when it is on, so that it can be turned off. */}
      {toggles
        .filter(({ key }) => values[key] || (mongodb && key !== 'uploadToGcs'))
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
