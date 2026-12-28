// What moves outside the window: rain or snow.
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

export function createView(canvas) {
  const ctx = canvas.getContext('2d');
  const effects = { rain: createRain(), snow: createSnow() };
  let view = null; // nothing moves until the painting is there
  let amounts = {};
  let moving = false;
  let timer = 0;
  let last = 0;

  const amount = () => amounts[view] ?? 0;

  function draw(dt) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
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
