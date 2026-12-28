// The control bar: hidden until the mouse nears the top, then fades after 3 seconds.

import { label } from './label.js';

const FADE_MS = 3000;
const NEAR_TOP = .2; // the part of the screen that brings up the bar

/** Should this movement, tap or key show the controls? */
export function wantsControls(event, { height, panelOpen }) {
  if (event.type === 'keydown' || event.pointerType === 'touch' || panelOpen) return true;
  return event.clientY <= height * NEAR_TOP;
}

export function createControls({ settings, panels, onClear, say, doc = document }) {
  const $ = (id) => doc.getElementById(id);
  const top = $('top');
  const areas = [$('controls'), ...top.querySelectorAll('.panel')];
  let fade = 0;
  let rest = 0;
  let over = false;
  let pinned = false; // stay, for example until Spotify is connected
  let still = 0; // times the bar stayed only because of the keyboard focus

  function wake(byHand = true) {
    if (byHand) still = 0;
    doc.body.classList.remove('quiet');
    clearTimeout(fade);
    fade = setTimeout(() => {
      // Don't disappear from under the mouse or a keyboard user.
      // A search box left alone for half a minute doesn't count.
      const focused = top.querySelector(':focus-visible');
      if (over || pinned || (focused && !(focused.type === 'search' && ++still >= 10))) wake(false);
      else doc.body.classList.add('quiet');
    }, FADE_MS);
  }
  // The pointer itself hides after the same time, wherever it is.
  function stir(event) {
    doc.body.classList.remove('still');
    clearTimeout(rest);
    rest = setTimeout(() => doc.body.classList.add('still'), FADE_MS);
    if (!event || wantsControls(event, { height: innerHeight, panelOpen: panels.open })) wake();
  }
  for (const area of areas) {
    area.addEventListener('pointerenter', () => { over = true; });
    area.addEventListener('pointerleave', () => { over = false; });
  }
  doc.documentElement.addEventListener('pointerleave', () => { over = false; });
  for (const type of ['pointermove', 'pointerdown', 'keydown']) doc.addEventListener(type, stir);
  $('handle').onclick = () => wake();
  stir();

  panels.add('settings', $('gear'), $('settings'));
  $('fullscreen').onclick = () => {
    const change = doc.fullscreenElement ? doc.exitFullscreen() : doc.documentElement.requestFullscreen();
    change.catch(() => say('Full screen was blocked. Try pressing F11'));
  };
  doc.addEventListener('fullscreenchange', () => {
    if (doc.fullscreenElement) label($('fullscreen'), 'Exit full screen', { icon: 'shrink' });
    else label($('fullscreen'), 'Full screen', { icon: 'expand' });
  });
  $('clear').onclick = onClear;

  const toggles = [...top.querySelectorAll('[data-toggle]')];
  for (const button of toggles) {
    button.onclick = () => settings.set(button.dataset.toggle, !settings.values[button.dataset.toggle]);
  }
  const sliders = [...top.querySelectorAll('[data-range]')];
  for (const slider of sliders) {
    slider.value = settings.values[slider.dataset.range];
    slider.oninput = () => settings.set(slider.dataset.range, Number(slider.value));
  }

  // Keep the screen awake. Browsers drop this when the page is hidden, so ask again.
  let lock = null;
  let asking = false;
  async function updateWakeLock() {
    if (!settings.values.keepAwake) { lock?.release(); lock = null; return; }
    if (doc.hidden || asking || (lock && !lock.released)) return;
    asking = true;
    try { lock = await navigator.wakeLock.request('screen'); } catch { say("Windows didn't allow keeping the screen awake"); }
    asking = false;
    if (!settings.values.keepAwake) updateWakeLock();
  }
  doc.addEventListener('visibilitychange', updateWakeLock);

  return {
    /** Keep the bar on screen, or let it fade again. */
    pin(value) { pinned = value; if (value) wake(); },
    refresh() {
      for (const s of sliders) s.style.setProperty('--fill', `${s.value}%`);
      for (const b of toggles) b.setAttribute('aria-pressed', settings.values[b.dataset.toggle]);
      updateWakeLock();
    },
  };
}

/**
 * The one small message line. say() shows a note for a few seconds;
 * problem() stays until it is cleared with problem(null).
 */
export function createMessage(el) {
  let timer = 0;
  let lasting = null;
  function show(text) {
    if (text) el.textContent = text;
    el.classList.toggle('show', Boolean(text));
  }
  return {
    say(text) {
      show(text);
      clearTimeout(timer);
      timer = setTimeout(() => { timer = 0; show(lasting); }, 4000);
    },
    problem(text) {
      if (text === lasting) return;
      lasting = text;
      if (!timer) show(lasting);
    },
  };
}
