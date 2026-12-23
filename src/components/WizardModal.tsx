import { Modal } from 'antd';
import React, { useLayoutEffect, useRef } from 'react';

interface Props {
  title: string;
  width: number;
  step: number;
  footer: React.ReactNode;
  children: React.ReactNode;
  saving: boolean;
  onCancel: () => void;
}

// Keep the step controls reachable on shorter screens, including at increased browser zoom.
export default function WizardModal({ step, saving, onCancel, children, ...props }: Props) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [step]);
  return (
    <Modal
      {...props}
      open
      onCancel={saving ? undefined : onCancel}
      closable={!saving}
      maskClosable={false}
      style={{ top: 'min(6vh, 48px)' }}
    >
      <div ref={body} style={{ maxHeight: 'calc(100vh - 180px)', overflow: 'auto', padding: 4 }}>
        {children}
      </div>
    </Modal>
  );
}
