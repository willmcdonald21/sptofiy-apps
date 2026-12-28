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

// ---------- the fire ----------

const FIRE = { x: 570, y: 222.3, w: 860, h: 402 }; // where the flames are, in the picture
const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;varying vec2 v;uniform float t,k;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<4;i++){r+=a*n(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return r;}
// eleven separate tongues that sway, stretch and overlap; edges are eroded by rising noise
void main(){
 vec2 p=vec2((v.x-.5)*2.,(v.y-.17)/.83);
 float up=smoothstep(0.,.55,p.y);
 vec2 w=p;
 w.x+=(fbm(vec2(p.x*2.6,p.y*2.6-t*1.25))-.47)*.26*up;
 w.x+=(n(vec2(p.x*9.,p.y*8.-t*3.1))-.5)*.045*up;
 float heat=0.,core=0.;
 for(int i=0;i<11;i++){
  float s=float(i),u=(s-5.)/5.,mid=1.-u*u*.80;
  float beat=n(vec2(t*(.85+.13*mod(s,4.))+s*7.3,s*3.1));
  float H=(.30+.62*mid)*(.62+.66*beat)*(.46+.86*k);
  H*=mod(s,2.)<.5?1.:.74;
  float cx=u*.55+(n(vec2(t*.45,s*5.7))-.5)*.10;
  float y=w.y/H; if(y>1.)continue;
  float lean=(n(vec2(t*.8+s*2.9,w.y*2.2-t*.9))-.5)*.30*y*y-u*.10*y;
  float wd=(.076+.060*mid)*(.70+.95*sqrt(max(y,0.)))*pow(max(1.-y,0.),.72)*1.55;
  float d=1.-abs(w.x-cx-lean)/max(wd,.0015);
  float bite=fbm(vec2(w.x*8.+s*4.,w.y*5.-t*2.3));
  float f=d-(bite-.36)*1.05*smoothstep(.10,.95,y);
  heat+=smoothstep(0.,.75,f)*(1.-.42*y);
  core+=smoothstep(.12,.80,f)*smoothstep(.95,.10,y);
 }
 heat=1.-exp(-heat*1.05); core=1.-exp(-core*1.15);
 float foot=smoothstep(-.02,.10,p.y);
 vec3 col=mix(vec3(.62,.10,.012),vec3(1.,.40,.055),smoothstep(.10,.80,heat));
 col=mix(col,vec3(1.,.70,.23),smoothstep(.12,.72,core));
 col=mix(col,vec3(1.,.90,.62),smoothstep(.62,.98,core)*.8);
 float a=(smoothstep(.02,.80,heat)*.70+.25*core)*foot*smoothstep(0.,.1,k)*smoothstep(.93,.80,p.y);
 gl_FragColor=vec4(col*a,a);}`;

function createFlames() {
  const canvas = document.createElement('canvas');
  canvas.width = 420; canvas.height = 196;
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const time = gl.getUniformLocation(program, 't'), strength = gl.getUniformLocation(program, 'k');
  return {
    canvas,
    lost: () => gl.isContextLost(),
    draw(t, k) { gl.uniform1f(time, t % 3600); gl.uniform1f(strength, k); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

async function loadPicture(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// `light` holds pictures of the firelight on the bricks, which only change in strength.
async function createFire(light) {
  const parts = [...light.querySelectorAll('img')];
  const [front] = await Promise.all([loadPicture('/scenes/fireplace-front.webp'), ...parts.map((img) => { img.src = img.dataset.src; return img.decode(); })]);
  const [left, right, embers] = parts;
  const spill = light.querySelector('i');
  let flames = createFlames();
  let retry = 0;
  const layer = new OffscreenCanvas(860, 402);
  const l = layer.getContext('2d');
  const sparks = many(9, () => ({ life: rand(0, 1), x: rand(820, 1180), pace: rand(.16, .3), phase: rand(0, 7) }));
  let time = rand(5, 50);
  // A slow, layered swell: firelight breathes, it never flashes.
  const swell = (t, s) => .5 + .5 * (.6 * Math.sin(t * 1.3 + s) + .4 * Math.sin(t * 2.7 + s * 2.3));
  const strength = (el, value) => { el.style.opacity = clamp(value).toFixed(3); };

  function draw(ctx, dt, amount) {
    time += dt;
    const lit = amount ? .12 + .95 * amount ** .7 : .05;
    strength(left, lit * (.8 + .2 * swell(time, 0)));
    strength(right, lit * (.8 + .2 * swell(time, 2.6)));
    strength(embers, .45 + .4 * amount + .15 * swell(time * .5, 5));
    strength(spill, amount * (.85 + .15 * swell(time, 1.2)));
    if (!amount) return;
    // The graphics card can drop the flames, for example after sleep. Light them again.
    if (flames?.lost() && time > retry) { retry = time + 5; flames = createFlames() ?? flames; }
    onPicture(ctx, ART.fireplace, () => {
      if (flames && !flames.lost()) {
        flames.draw(time, amount);
        l.globalCompositeOperation = 'copy';
        l.drawImage(flames.canvas, 0, 0, FIRE.w, FIRE.h);
        l.globalCompositeOperation = 'destination-out'; // the front log and fire-dogs stand before the flames
        l.globalAlpha = .93; l.drawImage(front, FIRE.x, FIRE.y, FIRE.w, FIRE.h, 0, 0, FIRE.w, FIRE.h); l.globalAlpha = 1;
        ctx.globalAlpha = .9;
        ctx.drawImage(layer, FIRE.x, FIRE.y);
      }
      ctx.fillStyle = '#ff9a3c';
      for (const s of share(sparks, amount)) {
        s.life += s.pace * dt;
        if (s.life > 1) { s.life = 0; s.x = rand(820, 1180); }
        ctx.globalAlpha = .9 * Math.sin(s.life * Math.PI);
        ctx.beginPath();
        ctx.arc(s.x + Math.sin(s.life * 6 + s.phase) * 22, 520 - s.life * 230, 2.6, 0, 7);
        ctx.fill();
      }
    });
  }
  return { draw, end: () => flames?.end() };
}

/** `light` holds the light the fire throws on the bricks and the room. */
export function createView(canvas, light) {
  const ctx = canvas.getContext('2d');
  // Made, with the files it needs, only when it is chosen.
  const effects = { rain: createCity, snow: createSnow, fireplace: () => createFire(light) };
  let effect = null;
  let view = null; // nothing moves until the painting is there
  let amounts = {};
  let moving = false;
  let timer = 0;
  let last = 0;

  const amount = () => amounts[view] ?? 0;
  const runs = () => Boolean(effect) && (amount() > 0 || effect.always);

  function draw(dt) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    effect?.draw(ctx, dt, amount());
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
      effect?.end?.();
      effect = null;
      restart();
      try {
        const made = await effects[value]();
        if (view !== value) { made.end?.(); return; }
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
