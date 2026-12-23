import { Alert, Space, Switch } from 'antd';
import React from 'react';

interface Props {
  checked: boolean;
  label: string;
  description: string;
  onChange: (value: boolean) => void;
  clearSelection: () => void;
}

export default function WholeDatabaseControl({
  checked,
  label,
  description,
  onChange,
  clearSelection,
}: Props) {
  return (
    <Alert
      type="info"
      style={{ marginBottom: 16 }}
      message={
        <Space>
          <Switch
            checked={checked}
            aria-label={label}
            onChange={(value) => {
              onChange(value);
              if (value) clearSelection();
            }}
          />
          <span>{label}</span>
        </Space>
      }
      description={description}
    />
  );
}
