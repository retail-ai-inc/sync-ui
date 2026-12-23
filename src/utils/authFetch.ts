import { authorizationHeader, expireSession, isLocalRequest } from './auth';

/** Native fetch does not pass through Umi's request interceptors. */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const request = typeof Request !== 'undefined' && input instanceof Request ? input : undefined;
  const headers = new Headers(init.headers ?? request?.headers);
  const local = isLocalRequest(request?.url ?? String(input));
  const authorization = local && authorizationHeader();
  if (authorization && !headers.has('Authorization')) {
    headers.set('Authorization', authorization);
  }
  const response = await fetch(input, { ...init, headers });
  if (local && response.status === 401) {
    expireSession(headers.get('Authorization') ?? undefined);
  }
  return response;
}
