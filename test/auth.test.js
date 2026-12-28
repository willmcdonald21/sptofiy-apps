import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createAuth } from '../public/js/auth.js';

const store = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data };
};
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const granted = (n, extra = {}) => json({ access_token: `access${n}`, expires_in: 3600, ...extra });

function setup(replies = []) {
  const storage = store();
  const session = store();
  const sent = [];
  const clock = { now: 1_000_000 };
  let queue = Promise.resolve();
  const auth = createAuth({
    clientId: 'client', redirectUri: 'http://127.0.0.1:8000/callback', storage, session,
    now: () => clock.now,
    lock: (fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; },
    fetch: async (url, { body, headers }) => {
      sent.push({ url, headers, ...Object.fromEntries(new URLSearchParams(body)) });
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return typeof reply === 'function' ? reply() : reply;
    },
  });
  const login = async () => {
    const url = new URL(await auth.startLogin());
    await auth.finishLogin(`?code=thecode&state=${url.searchParams.get('state')}`);
    return url;
  };
  const saved = () => JSON.parse(storage.getItem('vinylroom.tokens'));
  return { auth, storage, session, sent, clock, login, saved };
}

test('login asks only for playback and what the player needs, with PKCE and never a secret', async () => {
  const { auth, sent, login, saved } = setup([granted(1, { refresh_token: 'r1' })]);
  const q = (await login()).searchParams;
  assert.equal(q.get('scope'), 'user-read-playback-state user-modify-playback-state streaming user-read-email user-read-private');
  assert.equal(q.get('redirect_uri'), 'http://127.0.0.1:8000/callback');
  assert.equal(q.get('code_challenge_method'), 'S256');
  const [req] = sent;
  assert.match(req.code_verifier, /^[\w-]{43,128}$/);
  assert.equal(q.get('code_challenge'), createHash('sha256').update(req.code_verifier).digest('base64url'));
  assert.equal(req.grant_type, 'authorization_code');
  assert.equal('client_secret' in req, false);
  assert.equal('Authorization' in req.headers, false);
  assert.equal(auth.connected, true);
  assert.equal(saved().refresh, 'r1');
});

test('an older login stays connected but cannot control playback until renewed', async () => {
  const { auth, storage, clock, login } = setup([granted(1), granted(2, { refresh_token: 'r2' }), granted(3)]);
  storage.setItem('vinylroom.tokens', JSON.stringify({ access: 'a', refresh: 'r', expiresAt: 0 }));
  assert.deepEqual([auth.connected, auth.canControl], [true, false]);
  await auth.getToken(); // renewing the token does not add permissions
  assert.equal(auth.canControl, false);
  await login();
  assert.equal(auth.canControl, true);
  clock.now += 3600_000;
  await auth.getToken();
  assert.equal(auth.canControl, true);
});

test('a login from the normal version works, but must be renewed for sound', async () => {
  const { auth, storage, login } = setup([granted(1, { refresh_token: 'r' })]);
  storage.setItem('vinylroom.tokens', JSON.stringify({ access: 'a', refresh: 'r', expiresAt: 9e12, scope: 'user-read-playback-state user-modify-playback-state' }));
  assert.deepEqual([auth.canControl, auth.canStream], [true, false]);
  await login();
  assert.deepEqual([auth.canControl, auth.canStream], [true, true]);
});

test('a wrong, missing or reused state is refused', async () => {
  const { auth, sent } = setup();
  await assert.rejects(auth.finishLogin('?code=x&state=y'), { kind: 'state' });
  const url = new URL(await auth.startLogin());
  await assert.rejects(auth.finishLogin('?code=x&state=wrong'), { kind: 'state' });
  await assert.rejects(auth.finishLogin(`?code=x&state=${url.searchParams.get('state')}`), { kind: 'state' });
  assert.equal(sent.length, 0);
  assert.equal(auth.connected, false);
});

test('declining on the Spotify page is recognized', async () => {
  const { auth } = setup();
  const state = new URL(await auth.startLogin()).searchParams.get('state');
  await assert.rejects(auth.finishLogin(`?error=access_denied&state=${state}`), { kind: 'declined' });
});

test('refreshes shortly before expiry and saves a new refresh token', async () => {
  const { auth, sent, clock, login, saved } = setup([
    granted(1, { refresh_token: 'r1' }), granted(2, { refresh_token: 'r2' }), granted(3)]);
  await login();
  assert.equal(await auth.getToken(), 'access1');
  assert.equal(sent.length, 1);
  clock.now += 3_550_000;
  assert.equal(await auth.getToken(), 'access2');
  assert.deepEqual([sent[1].grant_type, sent[1].refresh_token], ['refresh_token', 'r1']);
  assert.equal(saved().refresh, 'r2');
  clock.now += 3_600_000;
  assert.equal(await auth.getToken(), 'access3');
  assert.equal(sent[2].refresh_token, 'r2');
  assert.equal(saved().refresh, 'r2', 'kept when Spotify sends no new one');
});

test('two requests at once refresh only once', async () => {
  const { auth, sent, clock, login } = setup([granted(1, { refresh_token: 'r1' }), granted(2, { refresh_token: 'r2' })]);
  await login();
  clock.now += 4_000_000;
  assert.deepEqual(await Promise.all([auth.getToken(), auth.getToken()]), ['access2', 'access2']);
  assert.equal(sent.length, 2);
});

test('a token Spotify rejected is replaced even before it expires', async () => {
  const { auth, login } = setup([granted(1, { refresh_token: 'r1' }), granted(2)]);
  await login();
  assert.equal(await auth.getToken('access1'), 'access2');
});

test('an ended login is forgotten; a temporary failure is not', async () => {
  const { auth, clock, login } = setup([
    granted(1, { refresh_token: 'r1' }),
    new Error('offline'),
    json({}, 503),
    json({}, 429, { 'Retry-After': '9' }),
    json({ error: 'invalid_grant' }, 400)]);
  await login();
  clock.now += 4_000_000;
  await assert.rejects(auth.getToken(), { kind: 'network' });
  await assert.rejects(auth.getToken(), { kind: 'network' });
  await assert.rejects(auth.getToken(), { kind: 'busy', retryAfter: 9 });
  assert.equal(auth.connected, true);
  await assert.rejects(auth.getToken(), { kind: 'expired' });
  assert.equal(auth.connected, false);
});

test('disconnecting during a refresh stays disconnected', async () => {
  let finish;
  const { auth, clock, login, storage } = setup([
    granted(1, { refresh_token: 'r1' }), () => new Promise((r) => { finish = r; })]);
  await login();
  clock.now += 4_000_000;
  const pending = auth.getToken();
  await new Promise((r) => { setImmediate(r); });
  auth.disconnect();
  finish(granted(2, { refresh_token: 'r2' }));
  await assert.rejects(pending, { kind: 'expired' });
  assert.equal(storage.data.size, 0);
});
