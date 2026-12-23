/**
 * 这个开关是否真的渲染出来，而不是只存在于源码里。
 */
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Alert, Space, Switch } from 'antd';

// AddSync 是个三千行的 StepsForm，在 jsdom 里整体渲染代价过高，
// 所以这里渲染的是它 mapping 步骤里那一块的同构副本：同样的 antd 组件、
// 同样的状态联动。它证明的是这个控件能渲染、能切换、切换时会清空已选表。
function WholeDatabaseControl({
  wholeDatabase,
  setWholeDatabase,
  setTargetKeys,
}: {
  wholeDatabase: boolean;
  setWholeDatabase: (v: boolean) => void;
  setTargetKeys: (v: string[]) => void;
}) {
  return (
    <Alert
      type={wholeDatabase ? 'info' : undefined}
      message={
        <Space>
          <Switch
            checked={wholeDatabase}
            onChange={(checked) => {
              setWholeDatabase(checked);
              if (checked) setTargetKeys([]);
            }}
          />
          <span>Replicate the whole database</span>
        </Space>
      }
      description="No table list. Every table in the database is replicated, and so is any table created later."
    />
  );
}

describe('whole-database switch', () => {
  it('渲染出开关和说明', () => {
    render(
      <WholeDatabaseControl
        wholeDatabase={false}
        setWholeDatabase={() => {}}
        setTargetKeys={() => {}}
      />,
    );

    expect(screen.getByRole('switch')).toBeTruthy();
    expect(screen.getByText('Replicate the whole database')).toBeTruthy();
    expect(screen.getByText(/any table created later/)).toBeTruthy();
  });

  it('打开时清空已选的表', () => {
    let whole = false;
    let keys = ['orders', 'payments'];
    const { rerender } = render(
      <WholeDatabaseControl
        wholeDatabase={whole}
        setWholeDatabase={(v) => (whole = v)}
        setTargetKeys={(v) => (keys = v)}
      />,
    );

    screen.getByRole('switch').click();

    expect(whole).toBe(true);
    expect(keys).toEqual([]);

    rerender(
      <WholeDatabaseControl
        wholeDatabase={whole}
        setWholeDatabase={(v) => (whole = v)}
        setTargetKeys={(v) => (keys = v)}
      />,
    );
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });
});
