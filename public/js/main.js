import { createAuth } from './auth.js';
import { createControls, createMessage } from './controls.js';
import { createDecor } from './decor.js';
import { createDemo } from './demo.js';
import { createPile } from './pile.js';
import { createPlayback } from './playback.js';
import { createRemote, createSender } from './remote.js';
import { createRoom, loadImage } from './room.js';
import { createScene } from './scene.js';
import { createSound } from './sound.js';
import { createSettings, readJson, writeJson } from './settings.js';

const isDemo = new URLSearchParams(location.search).get('demo') === '1';
const PILE_KEY = isDemo ? 'vinylroom.pile.demo' : 'vinylroom.pile'; // kept apart

const scene = createScene();
const { say, problem } = createMessage(document.getElementById('message'));
const pile = createPile({ saved: readJson(localStorage, PILE_KEY) });
const room = createRoom({
  pile, scene, loadImage,
  save: (covers) => writeJson(localStorage, PILE_KEY, covers),
});

const settings = createSettings(localStorage, apply);
const controls = createControls({ settings, say, onClear: () => room.clear() });
function apply(values) {
  scene.applySettings(values);
  room.setPlainLabel(values.plainLabel);
  controls.refresh();
}
apply(settings.values);

createDecor({ say, problem, onView: scene.setView });

if (isDemo) {
  createDemo({ room, pile, say });
  const leave = document.getElementById('connect');
  leave.textContent = 'Leave demo';
  leave.onclick = () => { location.href = '/'; };
} else {
  startSpotify();
}

async function startSpotify() {
  document.getElementById('spotify-logo').hidden = false;
  const button = document.getElementById('connect');
  const query = location.search;
  const returning = location.pathname === '/callback';
  if (returning) history.replaceState(null, '', '/'); // keep the login code out of the address bar

  let clientId = '';
  try { clientId = (await (await fetch('/app-config')).json()).clientId; } catch { /* handled below */ }
  if (!clientId) {
    problem('Almost ready: paste your Client ID into config.json, then refresh this page. The README shows how.');
    button.onclick = () => say('First paste your Client ID into config.json');
    return;
  }

  const auth = createAuth({
    clientId,
    redirectUri: `${location.origin}/callback`,
    storage: localStorage,
    session: sessionStorage,
  });
  const playback = createPlayback({
    auth,
    onReport: (report) => { room.update(report); remote.follow(report); },
    onProblem: problem,
    onExpired: (kind) => showDisconnected(kind === 'config'
      ? "Spotify doesn't recognize the Client ID. Check config.json, then refresh."
      : 'Your Spotify login has ended. Move the mouse and choose Connect Spotify.'),
    dueIn: () => pile.dueIn(),
    isHidden: () => document.hidden,
  });

  const login = async () => { location.href = await auth.startLogin(); };
  // Spotify takes a moment to act on a button, so look twice.
  const lookSoon = () => [500, 2000].forEach((ms) => setTimeout(() => playback.nudge(), ms));
  const remote = createRemote({ auth, say, login, onChanged: lookSoon });
  const sound = createSound({ auth, say, login, onChanged: lookSoon, send: createSender({ auth }), button: document.getElementById('sound') });

  function showDisconnected(text) {
    remote.refresh();
    sound.refresh();
    button.textContent = 'Connect Spotify';
    room.update({ kind: 'none', playing: false });
    problem(text);
  }
  function showConnected() {
    button.textContent = 'Disconnect Spotify';
    remote.refresh();
    sound.refresh();
    problem(null);
    playback.start();
  }

  button.onclick = async () => {
    if (!auth.connected) { await login(); return; }
    playback.stop();
    auth.disconnect();
    showDisconnected('Spotify is disconnected. Move the mouse to connect again.');
  };
  addEventListener('online', () => playback.nudge());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) playback.nudge(); });
  // Connected or disconnected in another tab.
  addEventListener('storage', (event) => {
    if (event.key !== 'vinylroom.tokens') return;
    if (auth.connected) { showConnected(); return; }
    playback.stop();
    showDisconnected('Spotify is disconnected. Move the mouse to connect again.');
  });

  if (returning) {
    try {
      await auth.finishLogin(query);
      say('Connected to Spotify');
    } catch (err) {
      if (!auth.connected) {
        showDisconnected({
          declined: "Spotify wasn't connected. Choose Connect Spotify whenever you're ready.",
          config: "Spotify doesn't recognize the Client ID. Check config.json, then refresh.",
        }[err.kind] ?? "The Spotify login didn't finish. Please choose Connect Spotify again.");
        return;
      }
    }
  }
  if (auth.connected) showConnected();
  else showDisconnected('Welcome! Move the mouse and choose Connect Spotify.');
}
