// What moves on the back wall: the rainy city, the snow, or the fire.
// One small canvas over the painting, drawn about 30 times a second.

import { ART } from './paint.js';

const LEFT = 304; // the canvas in the scene, as in styles.css
const TOP = 6;
const WIDTH = 672;
const HEIGHT = 262;
const FRAME_MS = 33;
const rand = (from, to) => from + Math.random() * (to - from);
const many = (count, make) => Array.from({ length: count }, make);
const share = (list, amount) => list.slice(0, Math.round(list.length * amount));

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);

// Draw in the pixels of a picture (2000 wide), wherever paint.js has put it.
function onPicture(ctx, { x, y, w }, draw) {
  ctx.save();
  ctx.translate(x - LEFT, y - TOP);
  ctx.scale(w / 2000, w / 2000);
  draw();
  ctx.restore();
}

async function loadLights() {
  const answer = await fetch('/scenes/city-lights.json');
  if (!answer.ok) throw new Error('city-lights.json is missing');
  return answer.json();
}

// The city: rain, windows that go on and off, and slow red lights on the roofs.
async function createCity() {
  const W = 2000, H = 760;
  const { windows, beacons } = await loadLights();
  const warm = [[255, 196, 112], [255, 178, 88], [255, 212, 146], [255, 164, 74], [255, 226, 180], [196, 212, 240]];
  const lights = windows.map(([q, on, color]) => {
    const [r, g, b] = on ? color : warm[Math.floor(Math.random() * Math.random() * warm.length)];
    const shape = new Path2D(`M${q[0]} ${q[1]}L${q[2]} ${q[3]}L${q[4]} ${q[5]}L${q[6]} ${q[7]}z`);
    return { shape, on: Boolean(on), lit: on ? 1 : 0, to: on ? 1 : 0, from: on ? 1 : 0, start: 0, takes: 1, next: rand(.5, 70),
      color: `rgb(${r},${g},${b})`, alpha: rand(.55, .95), x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2, r: Math.max(q[2] - q[0], q[5] - q[1]) * 2.1 };
  });
  const halo = new OffscreenCanvas(64, 64);
  const h = halo.getContext('2d');
  const glow = h.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [t, c] of [[0, 'rgba(255,176,92,.55)'], [.4, 'rgba(255,160,76,.16)'], [1, 'rgba(255,150,70,0)']]) glow.addColorStop(t, c);
  h.fillStyle = glow; h.fillRect(0, 0, 64, 64);

  // Rain in three depths, each drawn in one go.
  const depths = [.2, .5, .85].map((z) => ({ z, drops: many(130, () => ({ x: rand(0, W * 1.08), y: rand(0, H), len: 16 + z * 44 + rand(-8, 8), speed: (420 + z * 460) * rand(.9, 1.1) })) }));
  const beads = many(9, () => ({ x: rand(0, W), y: rand(-H, H), r: rand(1.8, 3.2), speed: rand(14, 46), hold: rand(0, 6) }));

  // The windows change slowly, so their own layer is redrawn only 10 times a second.
  const layer = new OffscreenCanvas(1, 1);
  const l = layer.getContext('2d');
  let time = 0;
  let drawn = -1;
  function drawWindows(ctx) {
    if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) { layer.width = ctx.canvas.width; layer.height = ctx.canvas.height; drawn = -1; }
    if (drawn >= 0 && time - drawn < .1) return;
    drawn = time;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, layer.width, layer.height);
    l.scale(layer.width / WIDTH, layer.height / HEIGHT);
    l.lineWidth = 1.4;
    onPicture(l, ART.rain, () => {
      for (const w of lights) { // every window keeps its own timetable
        if (time > w.next) { w.from = w.lit; w.to = w.to ? 0 : 1; w.start = time; w.takes = rand(1, 2.4); w.next = time + rand(9, 75); }
        w.lit = w.from + (w.to - w.from) * smooth(clamp((time - w.start) / w.takes));
        if (w.on && w.lit < .99) { // painted lit: cover it as it goes dark
          l.globalAlpha = (1 - w.lit) * .92;
          l.fillStyle = l.strokeStyle = '#2c2027';
          l.fill(w.shape); l.stroke(w.shape);
        } else if (!w.on && w.lit > .01) { // painted dark: light it
          l.globalAlpha = w.lit * w.alpha;
          l.fillStyle = w.color;
          l.fill(w.shape);
          l.globalAlpha *= .5;
          l.drawImage(halo, w.x - w.r, w.y - w.r, w.r * 2, w.r * 2);
        }
      }
    });
  }

  function draw(ctx, dt, amount) {
    time += dt;
    drawWindows(ctx);
    ctx.drawImage(layer, 0, 0, WIDTH, HEIGHT);
    onPicture(ctx, ART.rain, () => {
      ctx.fillStyle = '#ff3a26';
      beacons.forEach(([x, y], i) => {
        const a = (.5 + .5 * Math.sin(time * 1.2 + i * 1.9)) ** 2;
        for (const [r, strength] of [[10, .2], [3, .85]]) { ctx.globalAlpha = a * strength; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
      });
      if (!amount) return;
      ctx.strokeStyle = '#d9d2ea';
      for (const { z, drops } of depths) {
        ctx.globalAlpha = .12 + .22 * z;
        ctx.lineWidth = 1.2 + z * 1.6;
        ctx.beginPath();
        for (const d of share(drops, amount)) {
          d.y += d.speed * dt; d.x -= d.speed * .1 * dt;
          if (d.y > H + 60) { d.y = rand(-90, -20); d.x = rand(0, W * 1.08); }
          ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * .1, d.y - d.len);
        }
        ctx.stroke();
      }
      for (const b of share(beads, Math.min(1, amount * 1.6))) { // water sliding down the glass, in fits and starts
        b.hold -= dt;
        if (b.hold < 0) { b.y += b.speed * dt; if (Math.random() < dt * .35) b.hold = rand(.4, 4); }
        if (b.y > H + 10) { b.y = -10; b.x = rand(0, W); b.hold = 0; }
        ctx.globalAlpha = .1; ctx.fillStyle = '#e8def2'; ctx.fillRect(b.x - b.r * .3, b.y - 70, b.r * .6, 70);
        ctx.globalAlpha = .45; ctx.fillStyle = '#4a3b52'; ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r, b.r * 1.35, 0, 0, 7); ctx.fill();
        ctx.globalAlpha = .75; ctx.fillStyle = '#ffe6c4'; ctx.beginPath(); ctx.arc(b.x - b.r * .25, b.y + b.r * .55, b.r * .34, 0, 7); ctx.fill();
      }
    });
  }
  return { draw, always: true }; // the city stays awake without rain
}

async function createSnow() {
  const W = 2000, H = 760;
  const dot = new OffscreenCanvas(32, 32);
  const d = dot.getContext('2d');
  const soft = d.createRadialGradient(16, 16, 0, 16, 16, 16);
  for (const [t, c] of [[0, 'rgba(255,246,240,1)'], [.35, 'rgba(248,240,244,.75)'], [1, 'rgba(235,232,250,0)']]) soft.addColorStop(t, c);
  d.fillStyle = soft; d.fillRect(0, 0, 32, 32);
  // Mostly distant flakes, small and slow; a few near ones, larger and fainter.
  const flakes = many(700, (_, i) => {
    const near = i % 12 === 0 ? rand(.75, 1) : i % 3 === 0 ? rand(.4, .7) : rand(.12, .38);
    return { x: rand(0, W), y: rand(-20, H), near, r: 1.8 + near * near * 7.5, speed: 16 + near * 62, phase: rand(0, 6.3), pace: rand(.25, .7), alpha: near > .7 ? .42 : .35 + near * .7 };
  });
  let time = 0;
  function draw(ctx, dt, amount) {
    time += dt;
    const wind = 9 + 8 * Math.sin(time * .11);
    onPicture(ctx, ART.snow, () => {
      for (const f of share(flakes, amount)) {
        f.y += f.speed * dt;
        f.x += (wind * (.4 + f.near) + Math.sin(time * f.pace + f.phase) * 13 * f.near) * dt;
        if (f.y > H + 12) { f.y = -12; f.x = rand(-40, W); }
        if (f.x > W + 12) f.x = -12; else if (f.x < -12) f.x = W + 12;
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(dot, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }
    });
  }
  return { draw };
}

// The hearth in paint.js puts the logs here, measured on this canvas.
const FIRE = { x: 336, y: 206 };
function createFire() {
  // Layers from the back: [tongues, spread, height, half width, colour, strength]
  const layers = [
    [9, 112, 122, .24, '222,74,24', .62],
    [8, 92, 98, .22, '255,128,34', .72],
    [6, 68, 70, .22, '255,186,70', .8],
    [4, 42, 40, .24, '255,236,172', .85],
  ].map(([count, spread, height, width, color, strength]) => ({ color, strength, stops: null,
    tongues: many(count, (_, i) => {
      const at = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
      return { x: at * spread + rand(-6, 6), height: height * (1 - .5 * at * at) * rand(.82, 1.12), width: width * rand(.85, 1.2),
        pace: rand(1.5, 2.6), phase: rand(0, 7), lean: -at * .13 };
    }) }));
  const sparks = many(9, () => ({ life: rand(0, 1), x: rand(-70, 70), pace: rand(.16, .3), phase: rand(0, 7) }));
  let time = 0;
  return (ctx, dt, amount) => {
    time += dt;
    const size = .42 + .68 * amount;
    ctx.save();
    ctx.translate(FIRE.x, FIRE.y);
    for (const layer of layers) {
      if (!layer.stops) {
        layer.stops = ctx.createLinearGradient(0, 0, 0, -1);
        for (const [t, a] of [[0, 0], [.1, .3], [.34, .95], [.6, 1], [1, .2]]) layer.stops.addColorStop(t, `rgba(${layer.color},${a})`);
      }
      ctx.fillStyle = layer.stops;
      ctx.globalAlpha = layer.strength;
      for (const f of layer.tongues) {
        const a = time * f.pace + f.phase;
        const h = f.height * size * (1 + .13 * Math.sin(a) + .07 * Math.sin(a * 1.7 + 2));
        const tip = f.lean + .11 * Math.sin(a * .8 + 1) + .05 * Math.sin(a * 1.9);
        const mid = .07 * Math.sin(a * .8 + 2.4);
        const w = f.width;
        ctx.save();
        ctx.translate(f.x * (.55 + .45 * size), 0);
        ctx.scale(h, h);
        ctx.beginPath();
        ctx.moveTo(-w * .6, 0);
        ctx.bezierCurveTo(-w * 1.5, -.34, -w * .35 + mid, -.58, tip, -1);
        ctx.bezierCurveTo(w * .3 + mid, -.66, w * 1.6, -.36, w * .6, 0);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = '#ffc36b';
    for (const s of share(sparks, amount)) {
      s.life += s.pace * dt;
      if (s.life > 1) { s.life = 0; s.x = rand(-70, 70); }
      ctx.globalAlpha = .8 * Math.sin(s.life * Math.PI);
      ctx.beginPath();
      ctx.arc(s.x + Math.sin(s.life * 6 + s.phase) * 8, -20 - s.life * 125, 1.1, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  };
}

/** `light` is the glow the fire throws on the room around it. */
export function createView(canvas, light) {
  const ctx = canvas.getContext('2d');
  // Made, with the files it needs, only when it is chosen.
  const effects = { rain: createCity, snow: createSnow, fireplace: async () => ({ draw: createFire() }) };
  let effect = null;
  let view = null; // nothing moves until the painting is there
  let amounts = {};
  let moving = false;
  let timer = 0;
  let last = 0;
  let clock = 0;

  const amount = () => amounts[view] ?? 0;
  const runs = () => Boolean(effect) && (amount() > 0 || effect.always);

  function draw(dt) {
    clock += dt;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (view === 'fireplace') {
      // A slow swell, never a flash. The embers glow a little even without flames.
      light.style.opacity = ((.22 + .78 * amount()) * (.93 + .045 * Math.sin(clock * 1.7) + .025 * Math.sin(clock * 2.9 + 1))).toFixed(3);
    }
    if (runs()) effect.draw(ctx, dt, amount());
    ctx.globalAlpha = 1;
  }

  function tick() {
    const now = performance.now();
    draw(Math.min(.1, (now - last) / 1000));
    last = now;
    timer = setTimeout(tick, FRAME_MS);
  }

  function restart() {
    clearTimeout(timer);
    last = performance.now();
    if (moving && runs()) tick(); else draw(0);
  }

  return {
    async show(value) {
      if (value === view) return;
      view = value;
      effect = null;
      restart();
      try {
        const made = await effects[value]();
        if (view !== value) return;
        effect = made;
        restart();
      } catch { if (view === value) view = null; } // the painting stays, just without movement
    },
    setAmounts(values) { amounts = values; restart(); },
    setMoving(value) { if (value !== moving) { moving = value; restart(); } },
    resize(scale) {
      const s = Math.min(2, Math.max(1, scale * devicePixelRatio));
      canvas.width = Math.round(WIDTH * s);
      canvas.height = Math.round(HEIGHT * s);
      ctx.setTransform(s, 0, 0, s, 0, 0);
      draw(0);
    },
  };
}
