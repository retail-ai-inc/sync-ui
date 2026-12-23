import { request } from '@umijs/max';

export type GoogleConfig = API.OAuthConfigResponse['data'];

export async function getOAuthConfig(
  provider = 'google',
  signal?: AbortSignal,
): Promise<GoogleConfig> {
  let result: API.OAuthConfigResponse;
  try {
    result = await request<API.OAuthConfigResponse>(`/api/oauth/${provider}/config`, {
      method: 'GET',
      params: { provider },
      signal,
      skipErrorHandler: true,
    });
  } catch (error) {
    // An unconfigured provider is a normal state on a fresh installation.
    if (
      error instanceof Error &&
      error.name === 'BizError' &&
      error.message === 'No specified OAuth configuration found'
    ) {
      return { enabled: false };
    }
    throw error;
  }
  if (!result.success || !result.data) throw new Error('Could not read OAuth configuration');
  return result.data;
}

export async function updateOAuthSettings(data: GoogleConfig, provider = 'google') {
  return request<{ success: boolean; errorMessage?: string }>(`/api/oauth/${provider}/config`, {
    method: 'PUT',
    params: { provider },
    data,
    skipErrorHandler: true,
  });
}
