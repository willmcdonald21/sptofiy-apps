import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { makeServer } from '../server.mjs';

const TOKEN = 'secret-token';
let answer;
const asked = [];
const spotify = async (url, options) => {
  asked.push({ url, auth: options.headers.Authorization });
  if (answer instanceof Error) throw answer;
  return answer;
};
const server = makeServer({ spotify, clientId: async () => 'abc123' });
let port;
before(() => new Promise((ok) => {
  server.listen(0, '127.0.0.1', () => { port = server.address().port; ok(); });
}));
after(() => server.close());

// Raw requests, because fetch() tidies up paths such as "/../".
const get = (path, { host = `127.0.0.1:${port}`, method = 'GET', headers = {} } = {}) =>
  new Promise((ok, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { host, ...headers } }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => ok({ status: res.statusCode, body, headers: res.headers }));
    });
    req.on('error', fail);
    req.end();
  });

test('serves the page', async () => {
  const res = await get('/?demo=1');
  assert.equal(res.status, 200);
  assert.match(res.body, /Vinyl Room/);
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
});

test('never serves files outside public', async () => {
  for (const path of ['/config.json', '/server.mjs', '/../package.json', '/../test/server.test.js',
    '/..%2ftest%2fserver.test.js', '/..%5ctest%5cserver.test.js', '/js/../../test/server.test.js',
    '/.git/config', '/%00.js', '/%zz']) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('refuses other host names and methods', async () => {
  assert.equal((await get('/', { host: 'evil.example' })).status, 403);
  assert.equal((await get('/', { method: 'POST' })).status, 405);
});

test('the login return address opens the page, and only the Client ID is shared', async () => {
  assert.match((await get('/callback?code=x&state=y')).body, /Vinyl Room/);
  assert.deepEqual(JSON.parse((await get('/app-config')).body), { clientId: 'abc123' });
});

test('passes on Spotify answers, including Retry-After', async () => {
  const headers = { Authorization: `Bearer ${TOKEN}` };
  answer = new Response('{"error":{}}', { status: 429, headers: { 'Retry-After': '37' } });
  const limited = await get('/api/player', { headers });
  assert.deepEqual([limited.status, limited.headers['retry-after']], [429, '37']);
  assert.equal(asked[0].auth, `Bearer ${TOKEN}`);
  assert.match(asked[0].url, /^https:\/\/api\.spotify\.com\/v1\/me\/player\?/);
  answer = new Response(null, { status: 204 });
  assert.equal((await get('/api/player', { headers })).status, 204);
  answer = new Error('offline');
  assert.equal((await get('/api/player', { headers })).status, 502);
});

test('does not contact Spotify without a login, or for another host', async () => {
  const before = asked.length;
  assert.equal((await get('/api/player')).status, 401);
  assert.equal((await get('/api/player', { host: 'evil.example', headers: { Authorization: 'Bearer x' } })).status, 403);
  assert.equal(asked.length, before);
});
