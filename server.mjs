// A tiny local web server for Vinyl Room.
// It answers only this computer and serves only files inside "public".

import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const PORT = 8000;
const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const HEADERS = {
  'X-Vinyl-Room': '1',
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: https://*.scdn.co https://*.spotifycdn.com",
    "connect-src 'self' https://api.spotify.com https://accounts.spotify.com",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
};

export function makeServer(port = PORT) {
  const server = createServer(async (req, res) => {
    const reply = (status, body, type = 'text/plain; charset=utf-8') => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type });
      res.end(req.method === 'HEAD' ? undefined : body);
    };

    // Refuse other host names, so a website can't reach this server by trickery.
    const actualPort = server.address()?.port ?? port;
    if (req.headers.host !== `${HOST}:${actualPort}`) return reply(403, 'Forbidden');
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'Not allowed');

    try {
      let path = decodeURIComponent(req.url.split('?')[0]);
      if (path === '/') path = '/index.html';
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
    console.log(`\n  Vinyl Room is running at http://${HOST}:${PORT}`);
    console.log('  Keep this window open. Close it to stop Vinyl Room.\n');
  });
}
