export const engines = [
  { value: 'mysql', label: 'MySQL', port: '3306' },
  { value: 'mariadb', label: 'MariaDB', port: '3306' },
  { value: 'mongodb', label: 'MongoDB', port: '27017' },
  { value: 'postgresql', label: 'PostgreSQL', port: '5432' },
  { value: 'redis', label: 'Redis', port: '6379' },
];

export function defaultPort(engine: string) {
  return engines.find(({ value }) => value === engine)?.port ?? '';
}

/** The port to show after changing engine. A port somebody typed is never replaced. */
export function nextPort(current: string | undefined, engine: string) {
  return !current || engines.some(({ port }) => port === current) ? defaultPort(engine) : current;
}
