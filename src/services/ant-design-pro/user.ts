import { removeToken, saveAuthToken } from '@/utils/auth';
import type { RequestOptions } from '@@/plugin-request/request';
import { request } from '@umijs/max';

/** GET /api/currentUser */
export async function currentUser(options?: RequestOptions) {
  return request<{
    data: API.CurrentUser;
  }>('/api/currentUser', {
    method: 'GET',
    ...options,
  });
}

/** POST /api/logout */
export async function logout(options?: RequestOptions) {
  try {
    return await request('/api/logout', { method: 'POST', ...options });
  } finally {
    removeToken();
  }
}

/** POST /api/login */
export async function login(body: API.LoginParams, options?: RequestOptions) {
  const response = await request<API.LoginResult>('/api/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    data: body,
    ...options,
  });

  if (response.accessToken) {
    saveAuthToken(response.accessToken, body.autoLogin !== false);
  }

  return response;
}

export async function handleGoogleCallback(code: string, options?: RequestOptions) {
  const response = await request<API.LoginResult>('/api/login/google/callback', {
    method: 'POST',
    data: { code },
    ...options,
  });
  if (response.accessToken) saveAuthToken(response.accessToken);
  return response;
}

/** PUT /api/updateAdminPassword */
export async function updateAdminPassword(
  params: { oldPassword: string; newPassword: string },
  options?: RequestOptions,
) {
  return request<API.UpdatePasswordResult>('/api/updateAdminPassword', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    data: params,
    ...options,
  });
}

/** GET /api/users */
export async function getAllUsers(options?: RequestOptions) {
  return request<{
    data: API.CurrentUser[];
    success: boolean;
    total?: number;
  }>('/api/users', {
    method: 'GET',
    skipErrorHandler: true,
    ...options,
  });
}

/** DELETE /api/users */
export async function deleteUser(userId: string, options?: RequestOptions) {
  return request<{
    success: boolean;
    message?: string;
  }>('/api/users', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
    },
    data: { userId },
    skipErrorHandler: true,
    ...options,
  });
}

/** PUT /api/users/access */
export async function updateUserAccess(
  userId: string,
  params: { access?: string; status?: string },
  options?: RequestOptions,
) {
  return request<{
    success: boolean;
    data?: API.CurrentUser;
    errorMessage?: string;
  }>('/api/users/access', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    data: { ...params, userId },
    skipErrorHandler: true,
    ...options,
  });
}
