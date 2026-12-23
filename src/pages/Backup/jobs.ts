import { readQuery } from './queries';
import type { BackupRequest, BackupRow } from '@/services/ant-design-pro/backup';

export type JobStatus = NonNullable<BackupRow['status']>;

function lastExecution(row: BackupRow) {
  if (!row.lastRunStatus && !row.lastBackupTime) return undefined;
  const status =
    row.lastRunStatus === 'failed'
      ? 'failed'
      : row.lastRunStatus === 'running' || row.lastRunStatus === 'pending'
        ? 'running'
        : row.lastRunStatus === 'completed' || (!row.lastRunStatus && row.lastBackupTime)
          ? 'success'
          : 'unknown';
  return {
    status,
    time: row.lastRunTime || row.lastBackupTime || '',
    message: row.lastRunMessage || '',
  };
}

function normalizeFields(fields: BackupRow['database']) {
  const result: Record<string, string[]> = Object.create(null);
  for (const [table, value] of Object.entries(fields?.fields || {})) {
    const list = typeof value === 'string' ? [value] : value;
    if (Array.isArray(list)) result[table] = list[0] === 'all' ? ['all'] : list;
  }
  return result;
}

// Both exporters treat "all" as a wildcard only in the first position.
// A sampled schema can omit a saved field, so a matching count is insufficient.
export function selectedFieldNames(names: string[], fields: { name: string }[]) {
  const picked = new Set(names);
  if (
    fields.length &&
    fields.length === picked.size &&
    fields.every(({ name }) => picked.has(name))
  )
    return ['all'];
  if (names[0] !== 'all') return names;
  if (names.length === 1) return undefined;
  return [...names.slice(1), 'all'];
}

export function toJob(row: BackupRow) {
  const query = readQuery(row.query);
  return {
    id: String(row.id),
    name: row.name ?? '',
    sourceType: row.sourceType || 'mongodb',
    status: row.status || 'disabled',
    database: {
      ...row.database,
      url: row.database?.url || '',
      username: row.database?.username || '',
      password: row.database?.password || '',
      database: row.database?.database || '',
      tables: row.database?.tables || [],
      fields: normalizeFields(row.database),
    },
    destination: {
      ...row.destination,
      gcsPath: row.destination?.gcsPath || '',
      fileNamePattern: row.destination?.fileNamePattern || '',
    },
    lastExecution: lastExecution(row),
    nextExecution: row.nextBackupTime || '',
    schedule: row.schedule || '',
    fileType: row.format || 'json',
    compressionType: row.compressionType || 'zip',
    backupType: row.backupType || (query && Object.keys(query).length ? 'incremental' : 'full'),
    query,
    tableSelectionMode: row.tableSelectionMode || 'fixed',
    regexPattern: row.regexPattern || '',
  };
}

export type BackupJob = ReturnType<typeof toJob>;

export function filterJobs(jobs: BackupJob[], search: string) {
  const keyword = search.trim().toLowerCase();
  if (!keyword) return jobs;
  return jobs.filter(({ name, database, destination }) =>
    [name, database.database, destination.gcsPath, ...database.tables].some((value) =>
      value.toLowerCase().includes(keyword),
    ),
  );
}

export interface FormValues {
  name: string;
  host: string;
  port: string;
  username: string;
  password: string;
  database: string;
  cronExpression: string;
  sourceType: BackupRequest['sourceType'];
  fileType: BackupRequest['format'];
  compressionType: BackupRequest['compressionType'];
  gcsPath: string;
  fileNamePattern: string;
}

export function formValues(job?: BackupJob): FormValues {
  const url = job?.database.url || '';
  const separator = url.lastIndexOf(':');
  return {
    name: job?.name || '',
    sourceType: job?.sourceType || 'mongodb',
    host: separator === -1 ? url : url.slice(0, separator),
    port: separator === -1 ? '' : url.slice(separator + 1),
    username: job?.database.username || '',
    password: job?.database.password || '',
    database: job?.database.database || '',
    cronExpression: job?.schedule ?? '0 2 * * *',
    fileType: job?.fileType || 'json',
    compressionType: job?.compressionType || 'zip',
    gcsPath: job?.destination.gcsPath || '',
    fileNamePattern: job?.destination.fileNamePattern || '',
  };
}

export interface Selection {
  tableSelectionMode: BackupRequest['tableSelectionMode'];
  regexPattern: string;
  selectedFields: BackupRequest['database']['fields'];
  query: BackupRequest['query'];
}

export function toRequest(
  values: FormValues,
  selection: Selection,
  tables: string[],
  job?: BackupJob,
): BackupRequest {
  const { tableSelectionMode, regexPattern, selectedFields, query } = selection;
  return {
    name: values.name,
    sourceType: values.sourceType,
    // PUT replaces both maps. Keep settings that are not exposed by this editor.
    database: {
      ...job?.database,
      url: `${values.host}:${values.port}`,
      username: values.username || '',
      password: values.password || '',
      database: values.database,
      tables,
      fields: selectedFields,
    },
    destination: {
      ...job?.destination,
      gcsPath: values.gcsPath,
      fileNamePattern: values.fileNamePattern,
    },
    schedule: values.cronExpression,
    format: values.fileType,
    compressionType: values.compressionType,
    // The editor infers the type when filters change. Keep an explicit type on unrelated edits.
    backupType:
      job && job.query === query
        ? job.backupType
        : Object.keys(query).length
          ? 'incremental'
          : 'full',
    query,
    tableSelectionMode,
    regexPattern: tableSelectionMode === 'regex' ? regexPattern : '',
  };
}

export function matchTables(tables: string[], pattern: string) {
  if (!pattern.trim()) return { matches: [], error: '' };
  try {
    const regex = new RegExp(pattern);
    return { matches: tables.filter((name) => regex.test(name)), error: '' };
  } catch (error) {
    return { matches: [], error: error instanceof Error ? error.message : 'Invalid pattern' };
  }
}
