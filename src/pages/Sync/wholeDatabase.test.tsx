import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import WholeDatabaseControl from './WholeDatabaseControl';

it('clears the selection only when whole-database replication is turned on', () => {
  const props = {
    onChange: jest.fn(),
    clearSelection: jest.fn(),
    label: 'Replicate the whole database',
    description: 'Includes any table created later.',
  };
  const { rerender } = render(<WholeDatabaseControl {...props} checked={false} />);
  const control = screen.getByRole('switch', { name: props.label });
  expect(screen.getByText(props.description)).toBeTruthy();
  fireEvent.click(control);
  expect(props.onChange).toHaveBeenCalledWith(true);
  expect(props.clearSelection).toHaveBeenCalledTimes(1);
  rerender(<WholeDatabaseControl {...props} checked />);
  expect(control.getAttribute('aria-checked')).toBe('true');
  fireEvent.click(control);
  expect(props.onChange).toHaveBeenLastCalledWith(false);
  expect(props.clearSelection).toHaveBeenCalledTimes(1);
});
