import { authFetch } from '@/utils/authFetch';

export type BackupQuery = Record<string, Record<string, unknown>>;

export interface BackupRequest {
  name: string;
  sourceType: 'mongodb' | 'mysql';
  database: {
    url: string;
    username: string;
    password: string;
    database: string;
    tables: string[];
    fields: Record<string, string[]>;
  };
  destination: {
    gcsPath: string;
    fileNamePattern: string;
  };
  schedule: string;
  format: 'json' | 'bson' | 'csv' | 'sql';
  compressionType: 'zip' | 'gzip' | 'none';
  backupType: 'full' | 'incremental';
  query: BackupQuery;
  tableSelectionMode: 'fixed' | 'regex';
  regexPattern: string;
}

export interface BackupRow
  extends Partial<Omit<BackupRequest, 'database' | 'destination' | 'query'>> {
  id: number | string;
  database?: Partial<Omit<BackupRequest['database'], 'fields'>> & {
    fields?: Record<string, string | string[]>;
  };
  destination?: Partial<BackupRequest['destination']>;
  query?: BackupQuery | string | null;
  status?: 'enabled' | 'paused' | 'error' | 'disabled';
  nextBackupTime?: string;
  lastBackupTime?: string;
  lastRunTime?: string;
  lastRunStatus?: string;
  lastRunMessage?: string;
}

interface BackupResponse {
  success: boolean;
  message?: string;
  data?: BackupRow[] | null;
  taskId?: string;
}

export interface RunStatus {
  status: 'pending' | 'running' | 'completed' | 'failed';
  message?: string;
  error?: string;
}

async function backupRequest(
  path: string,
  method: string,
  body?: BackupRequest,
  signal?: AbortSignal,
) {
  const response = await authFetch('/api/backup' + path, {
    method,
    signal,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error('Backup request failed');
  const result: BackupResponse = await response.json();
  if (!result.success) throw new Error('Backup request rejected');
  return result;
}

export async function fetchBackupList(signal: AbortSignal) {
  const { data } = await backupRequest('', 'GET', undefined, signal);
  return data ?? [];
}

export function saveBackup(data: BackupRequest, id?: string) {
  return id ? backupRequest('/' + id, 'PUT', data) : backupRequest('', 'POST', data);
}

export function deleteBackup(id: string) {
  return backupRequest('/' + id, 'DELETE');
}

export function changeBackupStatus(id: string, action: 'pause' | 'resume') {
  return backupRequest(`/${id}/${action}`, 'PUT');
}

export async function executeBackup(id: string, signal: AbortSignal) {
  const { taskId } = await backupRequest('/execute/' + id, 'POST', undefined, signal);
  if (!taskId) throw new Error('Missing task ID');
  return taskId;
}

export async function getBackupStatus(
  taskId: string,
  signal: AbortSignal,
): Promise<RunStatus | null> {
  // Status responses are bare run objects, without the usual success envelope.
  const response = await authFetch('/api/backup/status/' + encodeURIComponent(taskId), { signal });
  // Another poll cannot restore a deleted status or grant the user access.
  if ([401, 403, 404, 410].includes(response.status)) return null;
  if (!response.ok) throw new Error('Backup status unavailable');
  return response.json();
}
