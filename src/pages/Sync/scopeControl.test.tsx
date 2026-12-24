import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import ScopeControl from './ScopeControl';

it('reports an explicit choice between the whole database and a list of tables', () => {
  const onChange = jest.fn();
  const { rerender } = render(<ScopeControl wholeDatabase={false} onChange={onChange} />);
  const whole = screen.getByRole<HTMLInputElement>('radio', { name: /Whole database/ });
  const selected = screen.getByRole<HTMLInputElement>('radio', { name: /Selected tables/ });
  expect(selected.checked).toBe(true);
  fireEvent.click(whole);
  expect(onChange).toHaveBeenLastCalledWith(true);
  rerender(<ScopeControl wholeDatabase onChange={onChange} />);
  expect(whole.checked).toBe(true);
  fireEvent.click(selected);
  expect(onChange).toHaveBeenLastCalledWith(false);
});
