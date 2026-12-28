// "Play sound here": makes this page a Spotify device called Vinyl Room, using
// Spotify's own player. Casting the tab then sends the music along with the room.
// Nothing is loaded from Spotify's player until the button is clicked.

import { label } from './label.js';

const PLAYER_SCRIPT = 'https://sdk.scdn.co/spotify-player.js';
const START_MS = 20_000; // give up if Spotify hasn't answered by then
const TRIES = 4;         // a new device can take a moment to be recognized

let loading = null;
/** Load Spotify's player once. A failed load can be tried again. */
export function loadPlayer(doc = document) {
  loading ??= new Promise((ok, fail) => {
    window.onSpotifyWebPlaybackSDKReady = () => ok(window.Spotify.Player);
    const script = doc.createElement('script');
    script.src = PLAYER_SCRIPT;
    script.onerror = () => { script.remove(); loading = null; fail(new Error('not loaded')); };
    doc.head.append(script);
  });
  return loading;
}

const UNREACHABLE = "Spotify's player didn't start. Check your internet, then try again.";

export function createSound({
  auth, send, say, login, onChanged, button,
  load = loadPlayer,
  wait = (ms) => new Promise((done) => { setTimeout(done, ms); }),
}) {
  let state = 'off'; // 'off' | 'starting' | 'on' | 'blocked' (the browser wants another click)
  let player = null;
  let version = 0;   // anything from an earlier start is ignored

  function show(next = state) {
    state = next;
    button.hidden = !auth.connected;
    const text = !auth.canStream ? 'Allow sound here'
      : { off: 'Play sound here', starting: 'Starting sound…', on: 'Stop sound here', blocked: 'Play sound here' }[state];
    label(button, text, { words: state !== 'on' }); // only an icon once it plays
    button.ariaPressed = String(state === 'on');
  }

  function stop(message) {
    version++;
    player?.disconnect();
    player = null;
    show('off');
    if (message) say(message);
  }

  // Move the music from wherever it is playing to this page.
  async function moveHere(id, mine) {
    for (let i = 1; ; i++) {
      const { problem } = await send(`/api/device?${new URLSearchParams({ id })}`, 'POST');
      if (mine !== version) return;
      if (!problem) { say('Sound now plays from Vinyl Room'); onChanged(); return; }
      if (i === TRIES) { say('Almost there: choose Vinyl Room in the device list of your Spotify app.'); return; }
      await wait(1000);
      if (mine !== version) return;
    }
  }

  async function start() {
    const mine = ++version;
    const current = (fn) => (value) => { if (mine === version) fn(value); };
    show('starting');
    wait(START_MS).then(current(() => { if (state === 'starting') stop(UNREACHABLE); }));

    let Player;
    try { Player = await load(); } catch { if (mine === version) stop(UNREACHABLE); return; }
    if (mine !== version) return;

    player = new Player({
      name: 'Vinyl Room',
      volume: 0.8,
      // Asked again about once an hour, when the login needs renewing.
      getOAuthToken: (answer) => { auth.getToken().then(answer, current(() => stop(UNREACHABLE))); },
    });
    const on = (event, fn) => player.addListener(event, current(fn));
    let moved = false;
    let heard = '';
    on('ready', ({ device_id: id }) => {
      if (state === 'starting') show('on');
      // After a lost connection it is ready again; don't take the music back then.
      if (!moved) { moved = true; moveHere(id, mine); }
    });
    on('not_ready', () => say('The sound lost its connection. Trying again…'));
    on('player_state_changed', (now) => {
      const next = now ? `${now.paused}|${now.track_window?.current_track?.uri}` : '';
      if (next !== heard) { heard = next; onChanged(); }
    });
    on('autoplay_failed', () => { show('blocked'); say('Your browser held the sound back. Click Play sound here once more.'); });
    on('initialization_error', () => stop("This browser can't play Spotify. Try Google Chrome."));
    on('authentication_error', () => stop("Spotify didn't accept the login for sound. Disconnect Spotify, then connect again."));
    on('account_error', () => stop('Spotify only allows this with Premium.'));
    on('playback_error', () => say("Spotify couldn't play that here."));
    player.activateElement();

    const connected = await player.connect().catch(() => false);
    if (connected) return;
    await wait(1000); // a clearer reason usually follows
    if (mine === version) stop(UNREACHABLE);
  }

  button.onclick = () => {
    if (!auth.canStream) { login(); return; }
    if (state === 'off') { start(); return; }
    if (state === 'blocked') { show('on'); player.activateElement(); player.resume(); return; }
    stop();
  };

  show();
  return {
    /** Call after connecting or disconnecting Spotify. */
    refresh() { if (!auth.connected && state !== 'off') stop(); else show(); },
  };
}
