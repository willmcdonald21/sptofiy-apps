import { createAuth } from './auth.js';
import { createControls, createMessage } from './controls.js';
import { createDecor } from './decor.js';
import { createDemo } from './demo.js';
import { createPanels } from './panels.js';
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
const panels = createPanels();
const controls = createControls({ settings, panels, say, onClear: () => room.clear() });
function apply(values) {
  scene.applySettings(values);
  room.setPlainLabel(values.plainLabel);
  controls.refresh();
}
apply(settings.values);

createDecor({ say, problem, panels, onView: scene.setView });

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
  const leave = document.getElementById('disconnect');
  const query = location.search;
  const returning = location.pathname === '/callback';
  if (returning) history.replaceState(null, '', '/'); // keep the login code out of the address bar

  let clientId = '';
  try { clientId = (await (await fetch('/app-config')).json()).clientId; } catch { /* handled below */ }
  if (!clientId) {
    problem('Almost ready: paste your Client ID into config.json, then refresh this page. The README shows how.');
    controls.pin(true);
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
      : 'Your Spotify login has ended. Choose Connect Spotify.'),
    dueIn: () => pile.dueIn(),
    isHidden: () => document.hidden,
  });

  const login = async () => { location.href = await auth.startLogin(); };
  // Spotify takes a moment to act on a button, so look twice.
  const lookSoon = () => [500, 2000].forEach((ms) => setTimeout(() => playback.nudge(), ms));
  const remote = createRemote({ auth, say, login, panels, onChanged: lookSoon });
  const sound = createSound({ auth, say, login, onChanged: lookSoon, send: createSender({ auth }), button: document.getElementById('sound') });

  function showDisconnected(text) {
    remote.refresh();
    sound.refresh();
    button.hidden = false;
    leave.hidden = true;
    controls.pin(true);
    room.update({ kind: 'none', playing: false });
    problem(text);
  }
  function showConnected() {
    button.hidden = true;
    leave.hidden = false;
    controls.pin(false);
    remote.refresh();
    sound.refresh();
    problem(null);
    playback.start();
  }

  button.onclick = login;
  leave.onclick = () => {
    playback.stop();
    auth.disconnect();
    panels.close('settings');
    showDisconnected('Spotify is disconnected. Choose Connect Spotify to connect again.');
  };
  addEventListener('online', () => playback.nudge());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) playback.nudge(); });
  // Connected or disconnected in another tab.
  addEventListener('storage', (event) => {
    if (event.key !== 'vinylroom.tokens') return;
    if (auth.connected) { showConnected(); return; }
    playback.stop();
    showDisconnected('Spotify is disconnected. Choose Connect Spotify to connect again.');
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
  else showDisconnected('Welcome! Choose Connect Spotify to begin.');
}
