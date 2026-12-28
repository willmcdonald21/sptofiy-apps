// Asks Spotify what is playing, and turns the answer into a room report.

import { AuthError, seconds } from './auth.js';

export const PLAYING_MS = 5_000;
export const PAUSED_MS = 15_000;
export const IDLE_MS = 30_000;
const MAX_TIMER_MS = 2 ** 31 - 1;

const NOTHING = { kind: 'none', playing: false };

/** Translate Spotify's answer. See room.js for the report format. */
export function readPlayback(body) {
  if (!body) return NOTHING;
  const playing = body.is_playing === true;
  const item = body.item;
  // Ads, and the brief gaps between songs, arrive without an item.
  if (body.currently_playing_type === 'ad' || !item) {
    if (playing) return { kind: 'ad', playing };
    return { ...NOTHING, isPrivate: body.device?.is_private_session === true };
  }
  const endsIn = playing && item.duration_ms > 0 && Number.isFinite(body.progress_ms)
    ? Math.max(0, item.duration_ms - body.progress_ms) : null;
  const base = { title: item.name ?? '', url: spotifyLink(item), playing, endsIn };
  if (item.type === 'episode') {
    return { ...base, kind: 'plain', artist: item.show?.name ?? '' };
  }
  const artist = (item.artists ?? []).map((a) => a.name).filter(Boolean).join(', ');
  if (item.is_local || !item.album?.id) return { ...base, kind: 'plain', artist };
  const { album } = item;
  return {
    ...base,
    kind: 'track',
    artist,
    album: {
      id: album.id,
      name: album.name ?? '',
      artist: (album.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || artist,
      image: largestImage(album.images),
      url: spotifyLink(album),
    },
  };
}

function largestImage(images) {
  const usable = (images ?? []).filter((i) => i?.url?.startsWith('https://'));
  return usable.reduce((a, b) => ((b.width ?? 0) > (a?.width ?? -1) ? b : a), null)?.url ?? '';
}

function spotifyLink(thing) {
  const url = thing.external_urls?.spotify ?? '';
  return url.startsWith('https://open.spotify.com/') ? url : '';
}

/**
 * Checks playback again and again. The next check is only scheduled once the
 * last has finished, so two can never run together.
 */
export function createPlayback({
  auth, onReport, onProblem, onExpired,
  dueIn = () => null,
  isHidden = () => false,
  fetch = globalThis.fetch.bind(globalThis),
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  let running = false;
  let busy = false;
  let timer = null;
  let failures = 0;
  let blockedUntil = 0; // set when Spotify tells us to wait

  async function ask() {
    const call = (token) => fetch('/api/player', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    const token = await auth.getToken();
    const res = await call(token);
    return res.status === 401 ? call(await auth.getToken(token)) : res;
  }

  function waitFor(secs) {
    blockedUntil = now() + secs * 1000;
    return secs * 1000;
  }

  function retrySoon() {
    onProblem("Can't reach Spotify right now. I'll keep trying.");
    return Math.min(60_000, 5_000 * 2 ** Math.min(failures++, 5));
  }

  // One check. Returns the wait before the next one, or null to stop.
  async function check() {
    let res;
    let body = null;
    try {
      res = await ask();
      if (res.status !== 204) body = await res.json().catch(() => null);
    } catch (err) {
      if (!running) return null;
      if (!(err instanceof AuthError)) return retrySoon();
      if (err.kind === 'busy') {
        onProblem('Spotify asked for a short break. The room will catch up by itself.');
        return waitFor(err.retryAfter ?? 60);
      }
      if (err.kind === 'network') return retrySoon();
      running = false;
      onExpired(err.kind);
      return null;
    }
    if (!running) return null;

    if (res.status === 200 || res.status === 204) {
      if (res.status === 200 && !body) return retrySoon();
      failures = 0;
      const report = readPlayback(body);
      onReport(report);
      onProblem(report.isPrivate ? "Private session: Spotify isn't sharing what's playing." : null);
      return nextDelay(report);
    }
    if (res.status === 401) {
      running = false;
      auth.disconnect();
      onExpired('expired');
      return null;
    }
    if (res.status === 403) {
      onProblem('Spotify refused access. Check that you connected the account that owns your Spotify app.');
      return 60_000;
    }
    if (res.status === 429) {
      const quota = body?.error?.reason === 'QUOTA_EXCEEDED';
      const secs = seconds(res.headers.get('Retry-After')) ?? (quota ? 3600 : 60);
      onProblem(`Spotify asked for a break. Trying again in ${friendlyTime(secs)}.`);
      return waitFor(Math.max(1, secs));
    }
    return retrySoon();
  }

  function nextDelay(report) {
    if (!report.playing) return report.kind === 'none' ? IDLE_MS : PAUSED_MS;
    // Check early if an album is about to earn its place, or the song is ending.
    const times = [isHidden() ? PAUSED_MS : PLAYING_MS];
    if (dueIn() !== null) times.push(dueIn() + 50);
    if (report.endsIn != null) times.push(report.endsIn + 500);
    return Math.max(500, Math.min(...times));
  }

  async function run() {
    if (busy || !running) return;
    timer = null;
    busy = true;
    let delay = null;
    try { delay = await check(); } finally { busy = false; }
    // Stopped and started again during the check: begin afresh.
    if (running) schedule(delay ?? 0);
  }

  function schedule(ms) {
    clearTimer(timer);
    timer = setTimer(() => {
      if (now() < blockedUntil) schedule(blockedUntil - now());
      else run();
    }, Math.min(ms, MAX_TIMER_MS));
  }

  return {
    start() {
      if (running) return;
      running = true;
      failures = 0;
      if (!busy) schedule(Math.max(0, blockedUntil - now()));
    },
    stop() {
      running = false;
      clearTimer(timer);
      timer = null;
    },
    /** Check now, for example when the internet returns. Never skips a break. */
    nudge() {
      if (running && !busy) schedule(Math.max(0, blockedUntil - now()));
    },
  };
}

function friendlyTime(secs) {
  if (secs < 90) return `${Math.max(1, secs)} seconds`;
  if (secs < 5400) return `${Math.round(secs / 60)} minutes`;
  return `${Math.round(secs / 3600)} hours`;
}
