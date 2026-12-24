import { Radio } from 'antd';
import React from 'react';

interface Props {
  wholeDatabase: boolean;
  onChange: (wholeDatabase: boolean) => void;
}

/** What the task copies. The choice is explicit, so an empty list never means everything. */
export default function ScopeControl({ wholeDatabase, onChange }: Props) {
  return (
    <Radio.Group
      className="choice-cards"
      value={wholeDatabase}
      onChange={(event) => onChange(event.target.value)}
    >
      <Radio value={false}>
        <strong>Selected tables</strong>
        <span>Choose tables, and mask or encrypt their fields.</span>
      </Radio>
      <Radio value={true}>
        <strong>Whole database</strong>
        <span>Every table, including tables created later.</span>
      </Radio>
    </Radio.Group>
  );
}
