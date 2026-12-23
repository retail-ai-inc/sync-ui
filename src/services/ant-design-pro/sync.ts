import type { SchemaField, SyncItem, SyncRecord } from './syncTypes';
import { request } from '@umijs/max';

/**
 * GET /api/sync
 */
export async function fetchSyncList() {
  return request<{
    success: boolean;
    data: SyncItem[] | null;
  }>('/api/sync', {
    method: 'GET',
  });
}

/**
 * POST /api/sync
 */
export async function addSyncTask(data: SyncRecord) {
  return request<{ success: boolean; data: { msg: string } }>('/api/sync', {
    method: 'POST',
    data,
  });
}

/**
 * PUT /api/sync/{id}/start
 */
export async function startSync(id: number) {
  return request<{ success: boolean; data: { msg: string } }>(`/api/sync/${id}/start`, {
    method: 'PUT',
  });
}

/**
 * PUT /api/sync/{id}/stop
 */
export async function stopSync(id: number) {
  return request<{ success: boolean; data: { msg: string } }>(`/api/sync/${id}/stop`, {
    method: 'PUT',
  });
}

/**
 * PUT /api/sync/{id}
 */
export async function updateSync(params: { id: string; body: SyncRecord }) {
  const { id, body } = params;

  const requestBody = {
    ...body,
    securityOptions: body.securityOptions || {},
  };

  return request<{ success: boolean }>(`/api/sync/${id}`, {
    method: 'PUT',
    data: requestBody,
  });
}

/**
 * DELETE /api/sync/{id}
 */
export async function deleteSyncTask(id: number) {
  return request<{ success: boolean; data: { msg: string } }>(`/api/sync/${id}`, {
    method: 'DELETE',
  });
}

/**
 * POST /api/test-connection
 */
export async function testConnection(
  params: {
    dbType: string;
    host: string;
    port: string;
    user: string;
    password: string;
    database: string;
    // The server uses the saved ID and role to resolve a masked password.
    taskId?: string;
    role?: string;
    backupId?: string;
  },
  signal?: AbortSignal,
) {
  return request<{
    success: boolean;
    data: {
      tables?: string[] | null;
      message?: string;
    };
  }>('/api/test-connection', {
    signal,
    skipErrorHandler: true,
    method: 'POST',
    data: params,
  });
}

/**
 * POST /api/tables/schema
 */
export async function getTableSchema(
  params: {
    sourceType: string;
    connection: {
      host: string;
      port: string;
      user: string;
      password: string;
      database: string;
    };
    tableName: string;
    // The server uses the saved ID and role to resolve a masked password.
    taskId?: string;
    role?: string;
    backupId?: string;
  },
  signal?: AbortSignal,
) {
  return request<{ success: boolean; data: { fields: SchemaField[] | null }; message?: string }>(
    '/api/tables/schema',
    {
      signal,
      skipErrorHandler: true,
      method: 'POST',
      data: params,
    },
  );
}
