// A tiny local web server for Vinyl Room.
// It answers only this computer and serves only files inside "public".

import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const JSON_TYPE = 'application/json; charset=utf-8';
const NO_STORE = { 'Cache-Control': 'no-store' };
const HOST = '127.0.0.1';
const PORT = 8000;
const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const API = 'https://api.spotify.com/v1';
const PLAYER_URL = `${API}/me/player?additional_types=track,episode`;

// The only questions and commands that are passed on to Spotify.
const COMMANDS = { play: 'PUT', pause: 'PUT', next: 'POST', previous: 'POST' };
function spotifyRequest(method, path, query) {
  if (method === 'GET' && path === '/api/player') return { url: PLAYER_URL, method };
  if (method === 'GET' && path === '/api/queue') return { url: `${API}/me/player/queue`, method };
  if (method === 'GET' && path === '/api/search') {
    const q = (query.get('q') ?? '').trim().slice(0, 100);
    return q ? { url: `${API}/search?${new URLSearchParams({ q, type: 'track', limit: '6' })}`, method } : null;
  }
  if (method === 'POST' && path === '/api/queue') {
    const uri = query.get('uri') ?? '';
    return /^spotify:(track|episode):[0-9A-Za-z]{10,40}$/.test(uri)
      ? { url: `${API}/me/player/queue?${new URLSearchParams({ uri })}`, method } : null;
  }
  if (method === 'POST' && path === '/api/device') {
    const id = query.get('id') ?? '';
    return /^[0-9A-Za-z]{10,64}$/.test(id) ? { url: `${API}/me/player`, method: 'PUT', body: { device_ids: [id] } } : null;
  }
  const command = path.match(/^\/api\/control\/(\w+)$/)?.[1];
  if (method === 'POST' && Object.hasOwn(COMMANDS, command ?? '')) return { url: `${API}/me/player/${command}`, method: COMMANDS[command] };
  return null;
}

const HEADERS = {
  'X-Vinyl-Room': 'tv-trial', // start.bat uses this to tell the two versions apart
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': [
    "default-src 'self'",
    // Spotify's player, loaded only after you click "Play sound here"
    "script-src 'self' https://sdk.scdn.co",
    "frame-src https://sdk.scdn.co",
    "img-src 'self' data: https://*.scdn.co https://*.spotifycdn.com",
    "connect-src 'self' https://accounts.spotify.com",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
};

// The Client ID from config.json, or '' if it hasn't been filled in yet.
async function readClientId() {
  try {
    const text = await readFile(new URL('./config.json', import.meta.url), 'utf8');
    const id = String(JSON.parse(text.replace(/^\uFEFF/, '')).clientId ?? '').trim();
    return /^[0-9a-z]{20,64}$/i.test(id) ? id : '';
  } catch {
    return '';
  }
}

// Passes one question or command on to Spotify. Web pages may not be allowed to
// read Spotify's Retry-After header, but this server is. Nothing is kept or logged.
async function askSpotify({ url, method, body }, authorization, spotify) {
  const res = await spotify(url, {
    method,
    headers: { Authorization: authorization, ...(body && { 'Content-Type': JSON_TYPE }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: res.status, body: await res.text(), retryAfter: res.headers.get('Retry-After') };
}

export function makeServer({ port = PORT, spotify = fetch, clientId = readClientId } = {}) {
  const server = createServer(async (req, res) => {
    const reply = (status, body, type = 'text/plain; charset=utf-8', extra = {}) => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };

    // Refuse other host names, so a website can't reach this server by trickery.
    const actualPort = server.address()?.port ?? port;
    if (req.headers.host !== `${HOST}:${actualPort}`) return reply(403, 'Forbidden');
    const isApi = req.url.startsWith('/api/');
    if (req.method !== 'GET' && req.method !== 'HEAD' && !(isApi && req.method === 'POST')) return reply(405, 'Not allowed');

    try {
      let path = decodeURIComponent(req.url.split('?')[0]);
      if (path === '/app-config') {
        return reply(200, JSON.stringify({ clientId: await clientId() }), JSON_TYPE, NO_STORE);
      }
      if (isApi) {
        const ask = spotifyRequest(req.method, path, new URL(req.url, `http://${HOST}`).searchParams);
        if (!ask) return reply(404, '{}', JSON_TYPE);
        const { authorization } = req.headers;
        if (!/^Bearer [\w.~+/=-]+$/.test(authorization ?? '')) return reply(401, '{}', JSON_TYPE);
        try {
          const answer = await askSpotify(ask, authorization, spotify);
          const extra = answer.retryAfter ? { ...NO_STORE, 'Retry-After': answer.retryAfter } : NO_STORE;
          return reply(answer.status, answer.body, JSON_TYPE, extra);
        } catch {
          return reply(502, '{}', JSON_TYPE, NO_STORE); // no internet, or Spotify didn't answer
        }
      }
      if (path === '/' || path === '/callback') path = '/index.html';
      const type = TYPES[extname(path).toLowerCase()];
      if (!type || path.includes('\0')) return reply(404, 'Not found');
      const file = await realpath(join(PUBLIC, path));
      if (!file.startsWith((await realpath(PUBLIC)) + sep)) return reply(404, 'Not found');
      return reply(200, await readFile(file), type);
    } catch {
      return reply(404, 'Not found');
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = makeServer();
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE'
      ? `\n  Another program is already using port ${PORT}.\n  Close it, then try again.\n`
      : `\n  Vinyl Room could not start: ${err.message}\n`);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => {
    console.log(`\n  Vinyl Room (TV trial) is running at http://${HOST}:${PORT}`);
    console.log('  Keep this window open. Close it to stop Vinyl Room.\n');
  });
}
