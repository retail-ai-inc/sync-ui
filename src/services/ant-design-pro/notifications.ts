import { request } from '@umijs/max';

/** What the server answers instead of a stored webhook. Sent back, it keeps that webhook. */
export const storedWebhook = '********';

export interface NotificationSettings {
  /** Turns on the periodic row counts, which the daily summary is one of. */
  rowCountMonitoring: boolean;
  dailyReport: boolean;
  /** A time of day in Japan, as "HH:mm". */
  dailyReportTime: string;
  /** Sends how the backups of the last 24 hours went. A server before this report omits both. */
  backupReport?: boolean;
  /** A time of day in Japan, as "HH:mm". */
  backupReportTime?: string;
  /** An empty string removes the stored webhook. */
  slackWebhookUrl: string;
  slackChannel: string;
}

interface NotificationSettingsResponse {
  success: boolean;
  data: NotificationSettings;
  message?: string;
}

/** GET /api/settings/notifications */
export async function getNotificationSettings(signal?: AbortSignal) {
  return request<NotificationSettingsResponse>('/api/settings/notifications', {
    method: 'GET',
    signal,
    skipErrorHandler: true,
  });
}

/**
 * POST /api/settings/notifications/test. Sends one message with these values, saved or not.
 * The mask stands for the stored webhook.
 */
export async function sendTestNotification(
  body: Pick<NotificationSettings, 'slackWebhookUrl' | 'slackChannel'>,
) {
  return request<{ success: boolean; message?: string }>('/api/settings/notifications/test', {
    method: 'POST',
    data: body,
    skipErrorHandler: true,
  });
}

/** PUT /api/settings/notifications. Every field is replaced, so send them all. */
export async function updateNotificationSettings(body: NotificationSettings) {
  return request<NotificationSettingsResponse>('/api/settings/notifications', {
    method: 'PUT',
    data: body,
    skipErrorHandler: true,
  });
}
