// Rain on the window: a small canvas, drawn about 30 times a second.

const WIDTH = 672;
const HEIGHT = 262;
const FRAME_MS = 33;

export function createRain(canvas) {
  const ctx = canvas.getContext('2d');
  const drops = Array.from({ length: 150 }, () => ({
    x: Math.random() * (WIDTH + 60),
    y: Math.random() * HEIGHT,
    len: 9 + Math.random() * 17,
    speed: 120 + Math.random() * 130,
    alpha: .14 + Math.random() * .28,
  }));
  const beads = Array.from({ length: 46 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    r: .8 + Math.random() * 1.9,
    speed: Math.random() < .3 ? 3 + Math.random() * 7 : 0,
  }));
  let amount = .6;
  let moving = false;
  let timer = 0;
  let last = 0;

  function draw(dt) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (amount === 0) return;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#cfdcff';
    for (const d of drops.slice(0, Math.round(drops.length * amount))) {
      d.y += d.speed * dt;
      d.x -= d.speed * dt * .13;
      if (d.y > HEIGHT) { d.y = -d.len; d.x = Math.random() * (WIDTH + 60); }
      ctx.globalAlpha = d.alpha;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * .13, d.y + d.len);
      ctx.stroke();
    }
    ctx.fillStyle = '#e4ecff';
    ctx.globalAlpha = .34;
    for (const b of beads.slice(0, Math.round(beads.length * amount))) {
      b.y += b.speed * dt;
      if (b.y > HEIGHT) { b.y = -3; b.x = Math.random() * WIDTH; }
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r, b.r * 1.35, 0, 0, 7);
      ctx.fill();
    }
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
    if (moving && amount > 0) tick(); else draw(0);
  }

  return {
    setAmount(value) { amount = value; restart(); },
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
