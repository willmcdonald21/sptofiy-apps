import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { makeServer } from '../server.mjs';

const server = makeServer();
let port;
before(() => new Promise((ok) => {
  server.listen(0, '127.0.0.1', () => { port = server.address().port; ok(); });
}));
after(() => server.close());

// Raw requests, because fetch() tidies up paths such as "/../".
const get = (path, { host = `127.0.0.1:${port}`, method = 'GET' } = {}) =>
  new Promise((ok, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { host } }, (res) => {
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
