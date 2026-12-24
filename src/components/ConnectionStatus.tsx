import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { Button } from 'antd';
import React from 'react';
import type { ProbeState } from '@/hooks/useConnectionProbe';
import { brand } from '@/theme';

interface Props {
  state: Pick<ProbeState, 'status' | 'tables'>;
  onTest: () => void;
}

/** The test button and its outcome, kept beside the fields they are about. */
export default function ConnectionStatus({ state: { status, tables }, onTest }: Props) {
  return (
    <div className="connection-status" aria-live="polite">
      <Button size="small" loading={status === 'testing'} onClick={onTest}>
        Test connection
      </Button>
      {status === 'ok' && (
        <span style={{ color: brand.success }}>
          <CheckCircleFilled /> Connected
          {tables.length ? ` · ${tables.length} table${tables.length === 1 ? '' : 's'}` : ''}
        </span>
      )}
      {status === 'failed' && (
        <span style={{ color: brand.danger }}>
          <CloseCircleFilled /> Connection failed. Check the host, port and credentials.
        </span>
      )}
    </div>
  );
}
