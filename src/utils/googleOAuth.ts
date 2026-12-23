import type { GoogleConfig } from '@/services/ant-design-pro/oauth';

const googleAuthUri = 'https://accounts.google.com/o/oauth2/auth';
const defaultScopes = ['email', 'profile'];

export function googleEnabled(config: GoogleConfig) {
  return config.enabled ?? !!config.clientId;
}

// The public API only returns the client ID and redirect URI on newer servers.
export function googleSignInURL(config: GoogleConfig) {
  if (!config.clientId || !config.redirectUri) throw new Error('Incomplete Google configuration');
  const url = new URL(config.authUri || googleAuthUri);
  if (url.origin !== 'https://accounts.google.com') throw new Error('Invalid Google endpoint');
  const scopes =
    Array.isArray(config.scopes) && config.scopes.length ? config.scopes : defaultScopes;
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', scopes.join(' '));
  url.searchParams.set('response_type', 'code');
  return url.href;
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

export function parseGoogleFile(text: string): GoogleConfig {
  let root;
  try {
    root = asObject(JSON.parse(text));
  } catch {
    throw new Error('jsonParseError');
  }
  const data = asObject(root.web ?? root);
  const clientId = data.client_id || data.clientId;
  const clientSecret = data.client_secret || data.clientSecret;
  const redirectUri = Array.isArray(data.redirect_uris)
    ? data.redirect_uris[0]
    : data.redirect_uris || data.redirect_uri || data.redirectUri;
  if (typeof clientId !== 'string' || !clientId.trim()) throw new Error('missingClientId');
  if (typeof clientSecret !== 'string' || !clientSecret.trim())
    throw new Error('missingClientSecret');
  if (typeof redirectUri !== 'string' || !redirectUri.trim()) throw new Error('missingRedirectUri');
  return {
    enabled: true,
    clientId,
    clientSecret,
    redirectUri,
    authUri: googleAuthUri,
    scopes: defaultScopes,
  };
}

// PUT replaces the whole document. The server resolves its own password mask.
export function toggleGoogleConfig(config: GoogleConfig, enabled: boolean): GoogleConfig {
  const { clientId, clientSecret, redirectUri, authUri, scopes } = config;
  const configured = clientId || clientSecret || redirectUri;
  if ((enabled || configured) && (!clientId || !clientSecret || !redirectUri)) {
    throw new Error('fileContentError');
  }
  return { enabled, clientId, clientSecret, redirectUri, authUri, scopes };
}
