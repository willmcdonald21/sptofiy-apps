// What moves on the back wall: rain or snow outside the window, or the fire.
// One small canvas over the painting, drawn about 30 times a second.

const WIDTH = 672;
const HEIGHT = 262;
const FRAME_MS = 33;
const rand = (from, to) => from + Math.random() * (to - from);
const many = (count, make) => Array.from({ length: count }, make);
const share = (list, amount) => list.slice(0, Math.round(list.length * amount));

function createRain() {
  const drops = many(150, () => ({ x: rand(0, WIDTH + 60), y: rand(0, HEIGHT), len: rand(9, 26), speed: rand(120, 250), alpha: rand(.14, .42) }));
  const beads = many(46, () => ({ x: rand(0, WIDTH), y: rand(0, HEIGHT), r: rand(.8, 2.7), speed: Math.random() < .3 ? rand(3, 10) : 0 }));
  return (ctx, dt, amount) => {
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#cfdcff';
    for (const d of share(drops, amount)) {
      d.y += d.speed * dt;
      d.x -= d.speed * dt * .13;
      if (d.y > HEIGHT) { d.y = -d.len; d.x = rand(0, WIDTH + 60); }
      ctx.globalAlpha = d.alpha;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * .13, d.y + d.len);
      ctx.stroke();
    }
    ctx.fillStyle = '#e4ecff';
    ctx.globalAlpha = .34;
    for (const b of share(beads, amount)) {
      b.y += b.speed * dt;
      if (b.y > HEIGHT) { b.y = -3; b.x = rand(0, WIDTH); }
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r, b.r * 1.35, 0, 0, 7);
      ctx.fill();
    }
  };
}

function createSnow() {
  // Far flakes are small, faint and slow; near ones larger, softer and quicker.
  const flakes = many(230, () => {
    const near = Math.random() ** 2.6;
    return { x: rand(0, WIDTH), y: rand(0, HEIGHT), r: .7 + near * 2.5, speed: 11 + near * 27, alpha: rand(.4, .85) - near * .2,
      sway: rand(3, 10), pace: rand(.25, .7), phase: rand(0, 7) };
  });
  let time = 0;
  return (ctx, dt, amount) => {
    time += dt;
    ctx.fillStyle = '#f1f3ff';
    for (const f of share(flakes, amount)) {
      f.y += f.speed * dt;
      f.x -= f.speed * dt * .16;
      if (f.y > HEIGHT + 4) { f.y = -4; f.x = rand(0, WIDTH + 40); }
      if (f.x < -14) f.x += WIDTH + 28;
      const x = f.x + Math.sin(time * f.pace + f.phase) * f.sway;
      const soft = f.r > 1.7;
      if (soft) { ctx.globalAlpha = f.alpha * .3; ctx.beginPath(); ctx.arc(x, f.y, f.r * 1.6, 0, 7); ctx.fill(); }
      ctx.globalAlpha = f.alpha * (soft ? .75 : 1);
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, 7);
      ctx.fill();
    }
  };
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
  const effects = { rain: createRain(), snow: createSnow(), fireplace: createFire() };
  let view = null; // nothing moves until the painting is there
  let amounts = {};
  let moving = false;
  let timer = 0;
  let last = 0;
  let clock = 0;

  const amount = () => amounts[view] ?? 0;

  function draw(dt) {
    clock += dt;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (view === 'fireplace') {
      // A slow swell, never a flash. The embers glow a little even without flames.
      light.style.opacity = ((.22 + .78 * amount()) * (.93 + .045 * Math.sin(clock * 1.7) + .025 * Math.sin(clock * 2.9 + 1))).toFixed(3);
    }
    if (amount() > 0) effects[view](ctx, dt, amount());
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
    if (moving && amount() > 0) tick(); else draw(0);
  }

  return {
    show(value) { if (value !== view) { view = value; restart(); } },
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
