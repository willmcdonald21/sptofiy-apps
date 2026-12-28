// The playback buttons and the "Up next" list.

import { AuthError, seconds } from './auth.js';

const SHOWN = 8; // songs listed under "Up next"

/** What to tell the user when Spotify refuses. Null means it worked. */
export function explain(status, body) {
  if (status >= 200 && status < 300) return null;
  const { reason = '', message = '' } = body?.error ?? {};
  if (status === 404) return 'Spotify is asleep. Press play once in the Spotify app, then try again.';
  if (status === 403 && /scope/i.test(message)) return 'Vinyl Room needs your permission first. Choose Allow playback controls.';
  if (status === 403 && (reason === 'PREMIUM_REQUIRED' || /premium/i.test(message))) return 'Spotify only allows this with Premium.';
  if (status === 403) return "Spotify can't do that right now.";
  if (status === 401) return 'Your Spotify login has ended. Choose Connect Spotify.';
  if (status === 429) return 'Spotify asked for a short break. Try again in a little while.';
  return "Can't reach Spotify right now. Please try again.";
}

/** Only what the list needs, from a Spotify song or podcast episode. */
export function readSong(item) {
  if (!item?.name) return null;
  const link = item.external_urls?.spotify ?? '';
  const images = (item.album?.images ?? item.images ?? item.show?.images ?? []).filter((i) => i?.url?.startsWith('https://'));
  return {
    title: item.name,
    artist: (item.artists ?? []).map((a) => a.name).filter(Boolean).join(', ') || (item.show?.name ?? ''),
    uri: item.uri ?? '',
    url: link.startsWith('https://open.spotify.com/') ? link : '',
    image: images.toSorted((a, b) => (a.width ?? 0) - (b.width ?? 0)).find((i) => (i.width ?? 0) >= 64)?.url ?? images[0]?.url ?? '',
  };
}

/** Sends one question or command at a time to Spotify, through the local server. */
export function createSender({ auth, fetch = globalThis.fetch.bind(globalThis), now = () => Date.now() }) {
  let blockedUntil = 0;
  return async function send(path, method = 'GET') {
    if (now() < blockedUntil) return { problem: explain(429) };
    const call = (token) => fetch(path, { method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
    try {
      const token = await auth.getToken();
      let res = await call(token);
      if (res.status === 401) res = await call(await auth.getToken(token));
      const body = await res.json().catch(() => null);
      if (res.status === 429) blockedUntil = now() + (seconds(res.headers.get('Retry-After')) ?? 30) * 1000;
      return { body, problem: explain(res.status, body) };
    } catch (err) {
      return { problem: explain(err instanceof AuthError && err.kind === 'expired' ? 401 : 0) };
    }
  };
}

export function createRemote({ auth, say, onChanged, login, doc = document }) {
  const $ = (id) => doc.getElementById(id);
  const send = createSender({ auth });
  const buttons = ['previous', 'play', 'next', 'upnext'].map($);
  const panel = $('queue');
  let playing = false;
  let busy = false;
  let current = '';
  let version = 0;    // only the newest list or search may appear
  let searches = 0;

  function refresh() {
    const { connected, canControl } = auth;
    $('remote').hidden = !connected;
    $('allow').hidden = canControl;
    for (const b of buttons) b.hidden = !canControl;
    $('play').textContent = playing ? 'Pause' : 'Play';
    if (!connected || !canControl) close();
  }

  async function command(name) {
    if (busy) return;
    busy = true;
    const { problem } = await send(`/api/control/${name}`, 'POST');
    busy = false;
    if (problem) { say(problem); return; }
    if (name === 'play' || name === 'pause') { playing = name === 'play'; refresh(); }
    onChanged(); // look at once, so the room follows
  }

  // ---------- Up next ----------
  function songLine(song, add) {
    const line = doc.createElement('li');
    const art = doc.createElement('img');
    art.alt = '';
    if (song.image) art.src = song.image; else art.style.visibility = 'hidden';
    const title = doc.createElement(song.url ? 'a' : 'span');
    if (song.url) { title.href = song.url; title.target = '_blank'; title.rel = 'noopener'; }
    title.textContent = song.title;
    const artist = doc.createElement('small');
    artist.textContent = song.artist;
    const words = doc.createElement('div');
    words.append(title, artist);
    line.append(art, words);
    if (add) {
      const button = doc.createElement('button');
      button.textContent = 'Add';
      button.ariaLabel = `Add ${song.title} to the queue`;
      button.onclick = async () => {
        button.disabled = true;
        const { problem } = await send(`/api/queue?${new URLSearchParams({ uri: song.uri })}`, 'POST');
        if (problem) { button.disabled = false; say(problem); return; }
        button.textContent = 'Added';
        setTimeout(showQueue, 900); // Spotify needs a moment to update its list
      };
      line.append(button);
    }
    return line;
  }
  function fill(list, songs, empty, add = false) {
    list.replaceChildren(...songs.map((s) => songLine(s, add)));
    if (!songs.length) list.append(Object.assign(doc.createElement('li'), { className: 'note', textContent: empty }));
  }

  async function showQueue() {
    if (panel.hidden) return;
    const mine = ++version;
    const { body, problem } = await send('/api/queue');
    if (mine !== version || panel.hidden) return;
    const songs = (body?.queue ?? []).map(readSong).filter(Boolean).slice(0, SHOWN);
    fill($('queue-list'), problem ? [] : songs, problem ?? 'Nothing is waiting to play.');
  }

  function close() {
    panel.hidden = true;
    $('upnext').ariaExpanded = $('upnext').ariaPressed = 'false';
  }

  for (const name of ['previous', 'next']) $(name).onclick = () => command(name);
  $('play').onclick = () => command(playing ? 'pause' : 'play');
  $('allow').onclick = login;
  $('upnext').onclick = () => {
    if (!panel.hidden) { close(); return; }
    if (!$('decor').hidden) $('decorate').click(); // one panel at a time
    panel.hidden = false;
    $('upnext').ariaExpanded = $('upnext').ariaPressed = 'true';
    showQueue();
  };
  $('decorate').addEventListener('click', () => { if (!$('decor').hidden) close(); });
  $('search').onsubmit = async (event) => {
    event.preventDefault();
    const q = $('search-text').value.trim();
    const mine = ++searches;
    if (!q) { $('results').replaceChildren(); return; }
    const { body, problem } = await send(`/api/search?${new URLSearchParams({ q })}`);
    if (mine !== searches) return;
    const songs = (body?.tracks?.items ?? []).map(readSong).filter((s) => s?.uri);
    fill($('results'), problem ? [] : songs, problem ?? 'No songs found.', true);
  };

  refresh();
  return {
    refresh,
    /** Keep the button and the list in step with what Spotify reports. */
    follow(report) {
      if (playing !== report.playing) { playing = report.playing; refresh(); }
      const song = `${report.title ?? ''}|${report.url ?? ''}`;
      if (song !== current) { current = song; showQueue(); }
    },
  };
}
