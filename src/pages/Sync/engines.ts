export type Role = 'source' | 'target';

/** The one task type whose sides are different engines. The backend names it. */
export const mysqlToMongoDB = 'mysql-mongodb';

export const engines = [
  { value: 'mysql', label: 'MySQL', port: '3306' },
  { value: 'mariadb', label: 'MariaDB', port: '3306' },
  { value: 'mongodb', label: 'MongoDB', port: '27017' },
  { value: 'postgresql', label: 'PostgreSQL', port: '5432' },
  { value: 'redis', label: 'Redis', port: '6379' },
];

export const taskTypes = [
  ...engines.map(({ value, label }) => ({ value, label })),
  { value: mysqlToMongoDB, label: 'MySQL → MongoDB' },
];

/** The engine on one side of a task. */
export function engineOf(taskType: string, role: Role) {
  if (taskType !== mysqlToMongoDB) return taskType;
  return role === 'source' ? 'mysql' : 'mongodb';
}

export function defaultPort(taskType: string, role: Role) {
  const engine = engineOf(taskType, role);
  return engines.find(({ value }) => value === engine)?.port ?? '';
}

/** The port to show after changing engine. A port somebody typed is never replaced. */
export function nextPort(current: string | undefined, taskType: string, role: Role) {
  return !current || engines.some(({ port }) => port === current)
    ? defaultPort(taskType, role)
    : current;
}
