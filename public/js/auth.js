// Spotify login using Authorization Code with PKCE. No client secret is used.
// Tokens stay in this browser's storage and are never written to a log.

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
// See what is playing and what is next; press play, pause and skip, and add to the queue.
const CONTROL = 'user-modify-playback-state';
// Play music in this page. Spotify's player also insists on the email and account
// permissions; Vinyl Room never asks for that information.
const STREAM = 'streaming';
const SCOPE = `user-read-playback-state ${CONTROL} ${STREAM} user-read-email user-read-private`;
const TOKENS_KEY = 'vinylroom.tokens';
const LOGIN_KEY = 'vinylroom.login';
const EARLY_MS = 60_000; // refresh a minute before the token runs out

/** kind: 'expired' | 'config' | 'network' | 'busy' | 'declined' | 'state' */
export class AuthError extends Error {
  constructor(kind, retryAfter = null) {
    super(kind);
    this.kind = kind;
    this.retryAfter = retryAfter;
  }
}

export function createAuth({
  clientId, redirectUri, storage, session,
  fetch = globalThis.fetch.bind(globalThis),
  now = () => Date.now(),
  // Only one tab may refresh at a time: Spotify can replace the refresh token.
  lock = (fn) => navigator.locks.request('vinylroom.refresh', fn),
}) {
  const read = (store, key) => {
    try { return JSON.parse(store.getItem(key)); } catch { return null; }
  };
  const tokens = () => {
    const t = read(storage, TOKENS_KEY);
    return t?.refresh && t?.access ? t : null;
  };
  const allowed = (permission) => (tokens()?.scope ?? '').split(' ').includes(permission);
  const forget = () => storage.removeItem(TOKENS_KEY);

  function save(data, old) {
    const t = {
      access: data.access_token,
      refresh: data.refresh_token || old?.refresh,
      // Spotify may leave the permissions out when they haven't changed.
      scope: data.scope ?? (old ? old.scope : SCOPE),
      expiresAt: now() + data.expires_in * 1000,
    };
    storage.setItem(TOKENS_KEY, JSON.stringify(t));
    return t.access;
  }

  async function requestToken(fields) {
    let res;
    let data;
    try {
      res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ ...fields, client_id: clientId }).toString(),
        signal: AbortSignal.timeout(15_000),
      });
      data = await res.json().catch(() => null);
    } catch {
      throw new AuthError('network');
    }
    if (res.ok && data?.access_token && data.expires_in > 0) return data;
    if (data?.error === 'invalid_grant') throw new AuthError('expired');
    if (data?.error === 'invalid_client') throw new AuthError('config');
    if (res.status === 429) throw new AuthError('busy', seconds(res.headers.get('Retry-After')));
    throw new AuthError('network');
  }

  const refresh = (rejected) => lock(async () => {
    // Another tab may have refreshed while this one waited.
    const t = tokens();
    if (!t) throw new AuthError('expired');
    if (t.access !== rejected && t.expiresAt - now() > EARLY_MS) return t.access;
    try {
      const data = await requestToken({ grant_type: 'refresh_token', refresh_token: t.refresh });
      // Disconnected in the meantime? Then don't bring the login back.
      if (tokens()?.refresh !== t.refresh) throw new AuthError('expired');
      return save(data, t);
    } catch (err) {
      if (err.kind === 'expired' && tokens()?.refresh === t.refresh) forget();
      throw err;
    }
  });

  return {
    get connected() { return tokens() !== null; },
    /** False for a login made before Vinyl Room had playback buttons. */
    get canControl() { return allowed(CONTROL); },
    /** False until the permission to play sound in this page is given. */
    get canStream() { return allowed(STREAM); },

    /** Prepare a login and return the Spotify address to open. */
    async startLogin() {
      const verifier = randomText(64);
      const state = randomText(24);
      session.setItem(LOGIN_KEY, JSON.stringify({ verifier, state }));
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      return `${AUTHORIZE_URL}?${new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        scope: SCOPE,
        state,
        code_challenge_method: 'S256',
        code_challenge: base64url(new Uint8Array(hash)),
      })}`;
    },

    /** Finish the login when Spotify sends the browser back. */
    async finishLogin(query) {
      const params = new URLSearchParams(query);
      const login = read(session, LOGIN_KEY);
      session.removeItem(LOGIN_KEY); // each login attempt can be used once
      if (!login?.state || params.get('state') !== login.state) throw new AuthError('state');
      if (params.get('error') === 'access_denied') throw new AuthError('declined');
      if (!params.get('code')) throw new AuthError('network');
      const data = await requestToken({
        grant_type: 'authorization_code',
        code: params.get('code'),
        redirect_uri: redirectUri,
        code_verifier: login.verifier,
      });
      if (!data.refresh_token) throw new AuthError('network');
      save(data);
    },

    /** A working access token. Pass one Spotify rejected to force a new one. */
    async getToken(rejected = null) {
      const t = tokens();
      if (!t) throw new AuthError('expired');
      if (t.access !== rejected && t.expiresAt - now() > EARLY_MS) return t.access;
      return refresh(rejected);
    },

    disconnect: forget,
  };
}

/** Retry-After in seconds, or null if it is missing or unreadable. */
export function seconds(header) {
  const value = Number.parseInt(header, 10);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function randomText(bytes) {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
