import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { makeServer } from '../server.mjs';

const TOKEN = 'secret-token';
let answer;
const asked = [];
const spotify = async (url, options) => {
  asked.push({ url, method: options.method, body: options.body, auth: options.headers.Authorization });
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
  const rules = res.headers['content-security-policy'];
  assert.match(rules, /default-src 'self'/);
  assert.match(rules, /script-src 'self' https:\/\/sdk\.scdn\.co;/); // only Spotify's player
});

test('serves the back wall pictures and the city lights', async () => {
  for (const [file, type] of [['city.webp', /^image\/webp/], ['city-lights.json', /^application\/json/]]) {
    const res = await get(`/scenes/${file}`);
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], type);
  }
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

test('passes on only the known playback commands', async () => {
  const headers = { Authorization: `Bearer ${TOKEN}` };
  const root = 'https://api.spotify.com/v1';
  const uri = 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh';
  for (const [method, path, sent, url] of [
    ['POST', '/api/control/play', 'PUT', '/me/player/play'], ['POST', '/api/control/pause', 'PUT', '/me/player/pause'],
    ['POST', '/api/control/next', 'POST', '/me/player/next'], ['POST', '/api/control/previous', 'POST', '/me/player/previous'],
    ['GET', '/api/queue', 'GET', '/me/player/queue'], ['POST', `/api/queue?uri=${uri}`, 'POST', `/me/player/queue?uri=${encodeURIComponent(uri)}`],
    ['GET', '/api/search?q=a%26type%3Dalbum', 'GET', '/search?q=a%26type%3Dalbum&type=track&limit=6'],
  ]) {
    answer = new Response(null, { status: 204 });
    assert.equal((await get(path, { method, headers })).status, 204, path);
    assert.deepEqual([asked.at(-1).method, asked.at(-1).url], [sent, root + url]);
  }
  answer = new Response(null, { status: 204 });
  assert.equal((await get('/api/device?id=c349add90ccf047f4e73', { method: 'POST', headers })).status, 204);
  assert.deepEqual([asked.at(-1).method, asked.at(-1).url, asked.at(-1).body], ['PUT', `${root}/me/player`, '{"device_ids":["c349add90ccf047f4e73"]}']);
  const before = asked.length;
  for (const [method, path] of [['POST', '/api/device?id=short'], ['POST', '/api/device?id=c349add90ccf%22%5D047f4e73'], ['GET', '/api/device?id=c349add90ccf047f4e73'], ['GET', '/api/control/next'], ['POST', '/api/control/volume'], ['POST', '/api/control/constructor'],
    ['POST', '/api/queue?uri=https://evil.example'], ['POST', '/api/player'], ['GET', '/api/search?q='], ['GET', '/api/me']]) {
    assert.equal((await get(path, { method, headers })).status, 404, path);
  }
  assert.equal((await get('/api/control/next', { method: 'POST' })).status, 401);
  assert.equal((await get('/api/control/next', { method: 'OPTIONS', headers })).status, 405);
  assert.equal(asked.length, before);
});

test('does not contact Spotify without a login, or for another host', async () => {
  const before = asked.length;
  assert.equal((await get('/api/player')).status, 401);
  assert.equal((await get('/api/player', { host: 'evil.example', headers: { Authorization: 'Bearer x' } })).status, 403);
  assert.equal(asked.length, before);
});
