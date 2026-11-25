// Relying-party side of passwordless email-link sign-in at auth.sent-tech.ca:
// authorization_code + PKCE (S256), EdDSA id_token verified against IdP JWKS.
// Public client (token_endpoint_auth_method "none"): PKCE is the proof; no WebAuthn/2FA required.
import crypto from 'node:crypto';
import { createRemoteJWKSet, customFetch, jwtVerify } from 'jose';

export type OidcConfig = {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scopes?: string[];
};

export type Identity = {
  sub: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
};

type Discovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
};

const b64url = (b: Buffer) => b.toString('base64url');
export const randomToken = (bytes = 32) => b64url(crypto.randomBytes(bytes));
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const hmacSha256 = (secret: string, value: string) =>
  crypto.createHmac('sha256', secret).update(value).digest('hex');
export const pkceChallenge = (verifier: string) =>
  b64url(crypto.createHash('sha256').update(verifier).digest());

export function createOidc(cfg: OidcConfig, fetchImpl: typeof fetch = fetch) {
  let discovery: Promise<Discovery> | null = null;
  let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  const discover = () => {
    if (!discovery) {
      discovery = (async () => {
        const r = await fetchImpl(cfg.issuer + '/.well-known/openid-configuration', {
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) throw new Error('discovery: HTTP ' + r.status);
        const d = (await r.json()) as Discovery;
        if (d.issuer !== cfg.issuer) throw new Error('discovery: issuer mismatch');
        for (const k of ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const) {
          if (typeof d[k] !== 'string') throw new Error('discovery: missing ' + k);
        }
        return d;
      })();
      discovery.catch(() => {
        discovery = null;
      });
    }
    return discovery;
  };

  return {
    issuer: cfg.issuer,
    async start(opts?: { loginHint?: string }) {
      const d = await discover();
      const state = randomToken();
      const nonce = randomToken();
      const codeVerifier = randomToken(48);
      const u = new URL(d.authorization_endpoint);
      const params: Record<string, string> = {
        response_type: 'code',
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        scope: (cfg.scopes || ['openid', 'email']).join(' '),
        state,
        nonce,
        code_challenge: pkceChallenge(codeVerifier),
        code_challenge_method: 'S256',
      };
      if (opts?.loginHint) params.login_hint = opts.loginHint;
      for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
      return { url: u.toString(), state, nonce, codeVerifier };
    },

    async finish(code: string, codeVerifier: string, nonce: string): Promise<Identity> {
      const d = await discover();
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.redirectUri,
        code_verifier: codeVerifier,
      });
      const headers: Record<string, string> = {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      };
      if (cfg.clientSecret) {
        headers.authorization =
          'Basic ' +
          Buffer.from(
            encodeURIComponent(cfg.clientId) + ':' + encodeURIComponent(cfg.clientSecret)
          ).toString('base64');
      } else {
        body.set('client_id', cfg.clientId);
      }
      const r = await fetchImpl(d.token_endpoint, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      });
      const tokens = (await r.json().catch(() => ({}))) as { id_token?: string; error?: string };
      if (!r.ok) throw new Error('token: ' + (tokens.error || 'HTTP ' + r.status));
      if (!tokens.id_token) throw new Error('missing_id_token');
      if (!jwks) jwks = createRemoteJWKSet(new URL(d.jwks_uri), { [customFetch]: fetchImpl });
      const { payload } = await jwtVerify(tokens.id_token, jwks, {
        issuer: cfg.issuer,
        audience: cfg.clientId,
        algorithms: ['EdDSA'],
      });
      if (typeof payload.nonce !== 'string' || payload.nonce !== nonce) throw new Error('nonce_mismatch');
      if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('missing_sub');
      return {
        sub: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        emailVerified: payload.email_verified === true,
        name: typeof payload.name === 'string' ? payload.name : undefined,
      };
    },

    async endSessionUrl(postLogoutRedirectUri: string): Promise<string | null> {
      const d = await discover().catch(() => null);
      if (!d || !d.end_session_endpoint) return null;
      const u = new URL(d.end_session_endpoint);
      u.searchParams.set('client_id', cfg.clientId);
      u.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri);
      return u.toString();
    },
  };
}

export type Oidc = ReturnType<typeof createOidc>;
