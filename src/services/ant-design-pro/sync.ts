/**
 * service/ant-design-pro/sync.ts
 * (No major changes, just referencing that monitor includes "status" field.)
 */
import { request } from '@umijs/max';

/**
 * GET /api/sync
 */
export async function fetchSyncList() {
  return request<{
    success: boolean;
    data: any[];
  }>('/api/sync', {
    method: 'GET',
  });
}

/**
 * POST /api/sync
 */
export async function addSyncTask(data: any) {
  return request<{ success: boolean; data: any }>('/api/sync', {
    method: 'POST',
    data,
  });
}

/**
 * PUT /api/sync/{id}/start
 */
export async function startSync(id: number) {
  return request<{ success: boolean; data: any }>(`/api/sync/${id}/start`, {
    method: 'PUT',
  });
}

/**
 * PUT /api/sync/{id}/stop
 */
export async function stopSync(id: number) {
  return request<{ success: boolean; data: any }>(`/api/sync/${id}/stop`, {
    method: 'PUT',
  });
}

/**
 * GET /api/sync/{id}/monitor
 * now returns "status" in data
 */
export async function fetchMonitorData(id: number) {
  return request<{
    success: boolean;
    data: {
      progress: number;
      tps: number;
      delay: number;
      status: string;
    };
  }>(`/api/sync/${id}/monitor`, {
    method: 'GET',
  });
}

/**
 * GET /api/sync/{id}/metrics
 */
export async function fetchSyncMetrics(id: number, params: any) {
  return request<{
    success: boolean;
    data: {
      rowCountTrend: any[];
      syncEventStats: any[];
    };
  }>(`/api/sync/${id}/metrics`, {
    method: 'GET',
    params,
  });
}

/**
 * GET /api/sync/{id}/logs
 */
export async function fetchSyncLogs(id: number, params: any) {
  return request<{
    success: boolean;
    data: any[];
  }>(`/api/sync/${id}/logs`, {
    method: 'GET',
    params,
  });
}

/**
 * PUT /api/sync/{id}
 */
export async function updateSync(params: { id: string; body: API.SyncListItem }) {
  const { id, body } = params;

  // 确保安全选项的字段设置也被传递到后端
  const requestBody = {
    ...body,
    // 如果存在字段安全设置，确保它们被包含
    securityOptions: body.securityOptions || {},
  };

  return request(`/api/sync/${id}`, {
    method: 'PUT',
    data: requestBody,
  });
}

/**
 * DELETE /api/sync/{id}
 */
export async function deleteSyncTask(id: number) {
  return request<{ success: boolean; data: any }>(`/api/sync/${id}`, {
    method: 'DELETE',
  });
}

/**
 * POST /api/test-connection
 * 测试数据库连接并返回所有表
 */
export async function testConnection(params: {
  dbType: string;
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}) {
  return request<{
    success: boolean;
    data: {
      tables?: string[];
      message?: string;
    };
  }>('/api/test-connection', {
    method: 'POST',
    data: params,
  });
}

/**
 * POST /api/tables/schema
 */
export async function getTableSchema(params: {
  sourceType: string;
  connection: {
    host: string;
    port: string;
    user: string;
    password: string;
    database: string;
  };
  tableName: string;
  // 编辑既有任务时带上，让后端把表单里的掩码解析成该任务存的密码
  taskId?: string;
  role?: string;
}) {
  return request('/api/tables/schema', {
    method: 'POST',
    data: params,
  });
}

/**
 * GET /api/sync/{id}/tables
 * 获取同步任务的表详情及同步数据量
 */
export interface SyncTableItem {
  tableName: string;
  syncedToday: number;
  totalRows: number;
  lastSyncTime: string;
}

export interface SyncTablesResponse {
  success: boolean;
  data: {
    syncDate: string;
    tableCount: number;
    tables: SyncTableItem[];
    taskId: string;
  };
}

export async function fetchSyncTables(id: number) {
  return request<SyncTablesResponse>(`/api/sync/${id}/tables`, {
    method: 'GET',
  });
}

/**
 * GET /api/changestreams/status
 * 获取 ChangeStreams 状态信息
 */
export interface ChangeStreamItem {
  errors: number;
  executed: number;
  name: string;
  pending: number;
  received: number;
  task_id: string;
  operations?: {
    deleted: number;
    inserted: number;
    updated: number;
  };
}

export interface ChangeStreamsSummary {
  active_streams: number;
  processing_rate: string;
  total_executed: number;
  total_pending: number;
  total_received: number;
}

export interface ChangeStreamsResponse {
  success: boolean;
  data: {
    changestreams: ChangeStreamItem[];
    last_updated: string;
    summary: ChangeStreamsSummary;
    tasks_count: number;
  };
}

export async function fetchChangeStreamsStatus() {
  return request<ChangeStreamsResponse>('/api/changestreams/status', {
    method: 'GET',
  });
}
