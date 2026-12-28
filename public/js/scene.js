// Draws what it is told: the room, the record player and the covers.

import { armArt } from './art.js';
import { createView } from './view.js';

const TURN_MS = 4800;   // one calm turn of the record
const EASE_MS = 1800;   // time to start or stop spinning
const LAYER_PX = 3;     // height of one cover in the pile

export function createScene(doc = document) {
  const $ = (id) => doc.getElementById(id);
  const body = doc.body;
  const stage = $('stage');
  $('arm').innerHTML = armArt();

  const view = createView($('view'), $('firelight'));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const spin = $('record').animate(
    [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
    { duration: TURN_MS, iterations: Infinity },
  );
  spin.pause();

  let playing = false;
  let speed = 0;
  let easing = 0;
  let plain = false;
  const elements = new Map(); // album ID -> cover element

  function resize() {
    const scale = Math.min(innerWidth / 1600, innerHeight / 900);
    stage.style.setProperty('--scale', scale);
    // Spotify's logo must never be shown smaller than 70 pixels wide.
    stage.style.setProperty('--logo', `${Math.max(100, 72 / scale)}px`);
    view.resize(scale);
  }

  function setSpeed(value) {
    speed = value;
    if (value <= 0.01) { speed = 0; spin.pause(); return; }
    spin.playbackRate = value;
    if (spin.playState !== 'running') spin.play();
  }

  function updateMotion() {
    cancelAnimationFrame(easing);
    const awake = !doc.hidden;
    body.classList.toggle('asleep', !awake);
    view.setMoving(awake && !calm.matches);
    const target = playing && !calm.matches ? 1 : 0;
    if (!awake) { spin.pause(); return; }
    if (calm.matches || speed === target) { setSpeed(target); return; }
    const from = speed;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / EASE_MS));
      setSpeed(from + (target - from) * t * (2 - t));
      if (t < 1) easing = requestAnimationFrame(step);
    };
    easing = requestAnimationFrame(step);
  }

  function coverElement(cover) {
    let el = elements.get(cover.id);
    const wanted = cover.url ? 'A' : 'DIV';
    if (el?.tagName !== wanted) {
      el?.remove();
      el = doc.createElement(wanted);
      el.className = 'cover';
      el.dataset.album = cover.id;
      const img = doc.createElement('img');
      img.draggable = false;
      img.onerror = () => { img.hidden = true; };
      el.append(img);
      elements.set(cover.id, el);
    }
    if (cover.url) { el.href = cover.url; el.target = '_blank'; el.rel = 'noopener'; }
    const img = el.firstChild;
    if (!cover.image) img.hidden = true;
    else if (img.getAttribute('src') !== cover.image) { img.hidden = false; img.src = cover.image; }
    img.alt = `${cover.name} by ${cover.artist}`;
    return el;
  }

  resize();
  addEventListener('resize', resize);
  doc.addEventListener('visibilitychange', updateMotion);
  calm.addEventListener('change', updateMotion);
  updateMotion();

  return {
    /**
     * Update the pile and the record's label together. The label always comes
     * from the top cover, so the two cannot show different albums.
     */
    showCovers(covers, { plainRecord = false } = {}) {
      const container = $('pile');
      const keep = new Set(covers.map((c) => c.id));
      for (const [id, el] of elements) {
        if (!keep.has(id)) { el.remove(); elements.delete(id); }
      }
      const spots = sideBySideSpots(covers.length);
      covers.forEach((cover, i) => {
        const el = coverElement(cover);
        const spot = spots[covers.length - 1 - i];
        const isTop = i === covers.length - 1;
        el.style.cssText = `--x:${cover.dx}px;--y:${cover.dy - i * LAYER_PX}px;--rot:${cover.rot}deg;`
          + `--gx:${spot.x}px;--gy:${spot.y}px;--gs:${spot.size}px`;
        el.toggleAttribute('data-top', isTop);
        if (cover.url) el.tabIndex = isTop ? 0 : -1;
        if (container.children[i] !== el) container.insertBefore(el, container.children[i] ?? null);
      });
      const top = covers.at(-1);
      const label = $('label-art');
      plain = plainRecord || !top;
      label.dataset.album = top?.id ?? '';
      if (!top?.image) label.removeAttribute('src');
      else if (label.getAttribute('src') !== top.image) label.src = top.image;
      const topImg = top && elements.get(top.id).firstChild;
      label.hidden = plain || topImg.hidden;
      label.onerror = () => { label.hidden = true; };
    },
    showSong(title, artist, url = '') {
      const song = $('song');
      song.textContent = title;
      if (url) song.href = url; else song.removeAttribute('href');
      $('artist').textContent = artist;
      $('caption').title = [title, artist].filter(Boolean).join(' – ');
    },
    setPlaying(value) {
      if (value === playing) return;
      playing = value;
      body.classList.toggle('playing', value);
      updateMotion();
    },
    setIdle(value) { body.classList.toggle('idle', value); },
    applySettings(s) {
      body.classList.toggle('side-by-side', s.sideBySide);
      body.classList.toggle('no-song', !s.showSong);
      doc.documentElement.style.setProperty('--lamp', s.lamp / 100);
      view.setAmounts({ rain: s.rain / 100, snow: s.snow / 100, fireplace: s.fire / 100 });
    },
    /** 'rain', 'snow' or 'fireplace', matching the painting now shown. */
    setView(value) { body.dataset.view = value; view.show(value); },
  };
}

/** Places for covers that never overlap: the current one large, others small. */
export function sideBySideSpots(count) {
  const left = 930;
  const top = 382; // just clear of the lamp's foot
  const big = 325;
  const gap = 12;
  const columns = count <= 9 ? 2 : 3;
  const size = (big - gap * (columns - 1)) / columns;
  const spots = [{ x: left, y: top, size: big }];
  for (let row = 0; row < columns; row++) {
    for (let col = 0; col < columns; col++) {
      spots.push({ x: left + big + gap + col * (size + gap), y: top + row * (size + gap), size });
    }
  }
  for (let col = 0; col < columns * 2; col++) {
    spots.push({ x: left + col * (size + gap), y: top + big + gap, size });
  }
  return spots.slice(0, Math.max(1, count));
}
