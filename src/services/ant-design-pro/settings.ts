import { request } from '@umijs/max';

/**
 * The settings that decide what every task does.
 *
 * They used to be constants in the Go source or environment variables, so
 * turning the consistency check on meant a redeploy. Zero means the built-in
 * default throughout, which is what a deployment that has never set one holds.
 */
export interface ReplicationSettings {
  verifyIntervalSeconds: number;
  verifyRepair: boolean;
  lagAlertSeconds: number;
  batchMaxEvents: number;
  batchMaxBytes: number;
  mongoNoTransaction: boolean;
  queueMaxEvents: number;
  queueMaxBytes: number;
  snapshotQueueMaxEvents: number;
  flushIntervalMs: number;
  copyBatchRows: number;
  mongoStreamAwaitMs: number;
  mongoWholeDocuments: boolean;
  /**
   * On unless it is turned off. Always send it: leaving it out of a PUT means
   * "leave it as it is", which is not the same as sending false.
   */
  recopyOnUnusablePosition: boolean;
  redisBufferMaxBytes: number;
}

export interface ReplicationSettingsResponse {
  success: boolean;
  data: ReplicationSettings;
  /**
   * The environment variables in force over a stored value, keyed by the field
   * they overrule. A page that showed only what is stored would tell somebody
   * their change had taken effect while a variable was overruling it.
   */
  overridden?: Record<string, string>;
  message?: string;
}

/** GET /api/settings */
export async function getReplicationSettings(signal?: AbortSignal) {
  return request<ReplicationSettingsResponse>('/api/settings', {
    method: 'GET',
    signal,
    skipErrorHandler: true,
  });
}

/** PUT /api/settings */
export async function updateReplicationSettings(body: ReplicationSettings) {
  return request<ReplicationSettingsResponse>('/api/settings', {
    method: 'PUT',
    data: body,
    skipErrorHandler: true,
  });
}
