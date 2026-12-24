import { engineOf, mysqlToMongoDB, nextPort } from './engines';

it('follows the engine until a port has been typed', () => {
  expect(nextPort('', 'mysql', 'source')).toBe('3306');
  expect(nextPort('3306', 'postgresql', 'target')).toBe('5432');
  expect(nextPort('5433', 'mysql', 'source')).toBe('5433');
});

it('gives each side of a MySQL to MongoDB task its own engine', () => {
  expect(engineOf(mysqlToMongoDB, 'source')).toBe('mysql');
  expect(engineOf(mysqlToMongoDB, 'target')).toBe('mongodb');
  expect(engineOf('mariadb', 'target')).toBe('mariadb');
  expect(nextPort('3306', mysqlToMongoDB, 'source')).toBe('3306');
  expect(nextPort('3306', mysqlToMongoDB, 'target')).toBe('27017');
});
