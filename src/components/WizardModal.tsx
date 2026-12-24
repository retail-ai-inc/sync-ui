import { Button, Modal, Space, Steps } from 'antd';
import React, { useLayoutEffect, useRef } from 'react';

interface Props {
  title: string;
  steps: string[];
  step: number;
  /** Move to a step. The caller validates and may refuse. */
  onStep: (step: number) => void;
  /** An existing record can be opened at any step and saved from any step. */
  editing: boolean;
  createText: string;
  busy: boolean;
  saving: boolean;
  saveDisabled?: boolean;
  onSave: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}

// Keep the step controls reachable on shorter screens, including at increased browser zoom.
export default function WizardModal({
  title,
  steps,
  step,
  onStep,
  editing,
  createText,
  busy,
  saving,
  saveDisabled,
  onSave,
  onCancel,
  children,
}: Props) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [step]);
  const last = step === steps.length - 1;
  return (
    <Modal
      title={title}
      width={920}
      open
      onCancel={saving ? undefined : onCancel}
      closable={!saving}
      maskClosable={false}
      style={{ top: 'min(6vh, 48px)' }}
      footer={
        <div className="wizard-footer">
          <Button disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
          <Space>
            {step > 0 && (
              <Button disabled={saving} onClick={() => onStep(step - 1)}>
                Back
              </Button>
            )}
            {!last && (
              <Button
                type={editing ? 'default' : 'primary'}
                loading={busy}
                disabled={saving}
                onClick={() => onStep(step + 1)}
              >
                Next
              </Button>
            )}
            {(last || editing) && (
              <Button
                type="primary"
                loading={saving}
                disabled={busy || saveDisabled}
                onClick={onSave}
              >
                {editing ? 'Save changes' : createText}
              </Button>
            )}
          </Space>
        </div>
      }
    >
      {steps.length > 1 && (
        <Steps
          size="small"
          className="wizard-steps"
          current={step}
          onChange={busy || saving ? undefined : onStep}
          items={steps.map((name, index) => ({
            title: name,
            disabled: !editing && index > step,
          }))}
        />
      )}
      <div ref={body} className="wizard-body">
        {children}
      </div>
    </Modal>
  );
}
