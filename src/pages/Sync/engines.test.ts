import { nextPort } from './engines';

it('follows the engine until a port has been typed', () => {
  expect(nextPort('', 'mysql')).toBe('3306');
  expect(nextPort('3306', 'postgresql')).toBe('5432');
  expect(nextPort('5433', 'mysql')).toBe('5433');
});
