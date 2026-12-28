// Paints Vinyl Room's background entirely from code, once with the lamp on and
// once with it off. The app fades between the two with the lamp slider.
// The standard room is painted ahead of time by tools/paint-room.mjs. When you
// decorate, the app paints your version with the same code (paint-worker.js).
// Coordinates are the app's 1600x900 scene; the painting runs past its edges.

// Raise this after changing the painting, so saved rooms are painted again.
export const PAINT_VERSION = 3;

// The choices in the Decorate panel. The first of each is the standard room.
// Walls and wood are multipliers on the standard colours, so every shade and
// reflection follows along; `swatch` is only for the button.
export const CHOICES = {
  wall: {
    plum: { name: 'Plum', swatch: '#5d3a5c', tint: [1, 1, 1] },
    forest: { name: 'Forest', swatch: '#3d5647', tint: [.74, 1.6, .84] },
    midnight: { name: 'Midnight', swatch: '#33476f', tint: [.62, 1.2, 1.36] },
    terracotta: { name: 'Terracotta', swatch: '#8d4f38', tint: [1.85, 1.3, .74] },
    mocha: { name: 'Mocha', swatch: '#6d5340', tint: [1.35, 1.42, .84] },
  },
  curtains: {
    rose: { name: 'Rose', swatch: '#a83e58', low: [56, 18, 42], high: [168, 62, 88], sheen: [255, 150, 140] },
    emerald: { name: 'Emerald', swatch: '#30745a', low: [12, 36, 34], high: [46, 112, 86], sheen: [186, 214, 146] },
    navy: { name: 'Navy', swatch: '#3a5294', low: [18, 22, 50], high: [56, 80, 144], sheen: [186, 188, 214] },
    gold: { name: 'Gold', swatch: '#b87a30', low: [60, 32, 16], high: [182, 118, 48], sheen: [255, 210, 136] },
    linen: { name: 'Linen', swatch: '#c4aa8c', low: [70, 52, 48], high: [192, 164, 136], sheen: [255, 232, 200] },
  },
  wood: {
    walnut: { name: 'Walnut', swatch: '#7d4427', tint: [1, 1, 1] },
    espresso: { name: 'Espresso', swatch: '#432a22', tint: [.58, .58, .68] },
    honey: { name: 'Honey', swatch: '#b97d42', tint: [1.38, 1.5, 1.3] },
    cherry: { name: 'Cherry', swatch: '#8a3324', tint: [1.18, .74, .78] },
    driftwood: { name: 'Driftwood', swatch: '#857264', tint: [1.04, 1.4, 1.85] },
  },
  shade: {
    cream: { name: 'Cream', swatch: '#f0c98e', color: null },
    rose: { name: 'Rose', swatch: '#c9647a', color: [226, 98, 112] },
    sage: { name: 'Sage', swatch: '#84996a', color: [142, 166, 92] },
    dusk: { name: 'Dusk blue', swatch: '#5f7fae', color: [98, 134, 190] },
    rust: { name: 'Rust', swatch: '#b4502c', color: [214, 84, 36] },
  },
  mug: {
    teal: { name: 'Teal', swatch: '#37697a', color: null },
    cream: { name: 'Cream', swatch: '#d8c3a4', color: [252, 208, 152], stripe: [158, 92, 58] },
    terracotta: { name: 'Terracotta', swatch: '#b45a3c', color: [204, 98, 64] },
    sage: { name: 'Sage', swatch: '#84966c', color: [146, 164, 116] },
    plum: { name: 'Plum', swatch: '#84507a', color: [150, 88, 138] },
  },
};
export const RIGHT_WALL = { both: 'Both', pictures: 'Pictures only', bookshelf: 'Bookshelf only' };
export const BACK_WALL = { rain: 'Rainy window', snow: 'Snowy window', fireplace: 'Fireplace' };
export const STANDARD = { view: 'rain', wall: 'plum', curtains: 'rose', wood: 'walnut', shade: 'cream', mug: 'teal', rightWall: 'both' };

export const AREA = { x: -800, y: -150, w: 3200, h: 1200 };
const TABLE = 345;               // where the table meets the wall
const SHELF = 204;               // the bookcase shelf the frames stand on
const LAMP = { x: 1445, y: 190 };
const GLASS = { x: 304, y: 6, w: 672, h: 262 };
// The fireplace opening: a low arch, part of a circle around (x, archY).
const HEARTH = { x: 640, half: 210, top: 80, spring: 118, floor: 240, r: 599.3, archY: 679.3 };

// ---------- helpers ----------
function seeded(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
const perm = new Uint8Array(512);
{ const r = seeded(99); for (let i = 0; i < 256; i++) perm[i] = perm[i + 256] = Math.floor(r() * 256); }
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = xi & 255, b = yi & 255;
  const left = perm[a], right = perm[(a + 1) & 255], under = (b + 1) & 255;
  const top = perm[left + b] + (perm[right + b] - perm[left + b]) * fx;
  const low = perm[left + under] + (perm[right + under] - perm[left + under]) * fx;
  return (top + (low - top) * fy) / 255;
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1 + 5) * .3 + noise(x * 4.3 + 3, y * 4.3 + 8) * .15;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')},${a})`;

/** `photos` holds up to two images for the frames; null keeps the drawn art. */
export function paint({ scale, lit, decor = STANDARD, photos = [null, null] }) {
  const canvas = new OffscreenCanvas(AREA.w * scale, AREA.h * scale);
  const choice = (part) => CHOICES[part][decor[part]] ?? Object.values(CHOICES[part])[0];
  const wallTint = choice('wall').tint;
  const woodTint = choice('wood').tint;
  const snowy = decor.view === 'snow', fireside = decor.view === 'fireplace';
  const cloth = choice('curtains');
  const glaze = choice('mug').color;
  const stripe = choice('mug').stripe ?? [222, 200, 172];
  // Lamplight washes colour out, so a tint counts for less near the lamp.
  const tinted = (c, tint, amount = 1) => c.map((v, i) => v * (1 + (tint[i] - 1) * amount));
  const g = canvas.getContext('2d');
  g.setTransform(scale, 0, 0, scale, -AREA.x * scale, -AREA.y * scale);

  const pick = (on, off) => (lit ? on : off);
  const blur = (px) => { g.filter = px ? `blur(${px * scale}px)` : 'none'; };
  const linear = (x0, y0, x1, y1, stops) => {
    const q = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([t, c]) => q.addColorStop(t, c));
    return q;
  };
  const radial = (x, y, r, stops, x0 = x, y0 = y) => {
    const q = g.createRadialGradient(x0, y0, 0, x, y, r);
    stops.forEach(([t, c]) => q.addColorStop(t, c));
    return q;
  };
  const shape = (d, fill) => { g.fillStyle = fill; g.fill(typeof d === 'string' ? new Path2D(d) : d); };
  const line = (d, stroke, width) => { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(typeof d === 'string' ? new Path2D(d) : d); };
  const ellipse = (x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = fill; g.fill(); };
  const soft = (px, fn) => { g.save(); blur(px); fn(); g.restore(); };
  const inside = (path, fn) => { g.save(); g.clip(typeof path === 'string' ? new Path2D(path) : path); fn(); g.restore(); };
  g.lineCap = 'round'; g.lineJoin = 'round';

  // Colour a rectangle pixel by pixel: fn(x, y) returns [r, g, b].
  function pixels(x, y, w, h, fn) {
    const W = Math.ceil(w * scale), H = Math.ceil(h * scale);
    const c = new OffscreenCanvas(W, H);
    const q = c.getContext('2d');
    const data = q.createImageData(W, H);
    let i = 0;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const v = fn(x + px / scale, y + py / scale);
        data.data[i++] = v[0]; data.data[i++] = v[1]; data.data[i++] = v[2]; data.data[i++] = 255;
      }
    }
    q.putImageData(data, 0, 0);
    g.drawImage(c, x, y, W / scale, H / scale);
  }

  // ---------- wall ----------
  function wall() {
    const near = tinted([44, 29, 56], wallTint), far = tinted([30, 20, 42], wallTint);
    const washes = [tinted([96, 52, 74], wallTint, .75), tinted([196, 104, 68], wallTint, .36), tinted([255, 178, 98], wallTint, .12)];
    const night = tinted([40, 36, 66], wallTint, .8);
    const behind = decor.rightWall === 'pictures' ? Infinity : 1100; // the bookcase hides the rest
    pixels(AREA.x, AREA.y, AREA.w, TABLE - AREA.y, (x, y) => {
      if ((x > behind && x < 1900) || (!fireside && x > GLASS.x + 4 && x < GLASS.x + GLASS.w - 4 && y > GLASS.y + 4 && y < GLASS.y + GLASS.h - 4)) return near;
      const n = (fbm(x * .012, y * .012) - .5) * 9 + (noise(x * .8, y * .8) - .5) * 3;
      const d = Math.hypot((x - LAMP.x) * .8, y - LAMP.y);
      let c = mix(near, far, smooth(300, -700, x));
      if (lit) {
        c = mix(c, washes[0], Math.exp(-d / 620));
        c = mix(c, washes[1], .85 * Math.exp(-((d / 270) ** 1.5)));
        c = mix(c, washes[2], .72 * Math.exp(-((d / 165) ** 2)));
      } else if (!fireside) c = mix(c, night, .5 * bell(x, 640, 520));
      if (fireside) c = mix(c, washes[1], .3 * Math.exp(-Math.hypot(x - HEARTH.x, y - 190) / 330));
      const low = smooth(230, TABLE, y) * .28;
      return c.map((v) => v * (1 - low) + n);
    });
    // skirting along the back of the table
    g.fillStyle = linear(0, 314, 0, TABLE, [[0, css(tinted(pick([59, 32, 39], [31, 24, 36]), woodTint, .8))], [.15, css(tinted(pick([87, 48, 44], [42, 33, 48]), woodTint, .8))], [1, '#170d14']]);
    g.fillRect(AREA.x, 316, AREA.w, TABLE - 316);
    g.save(); g.globalCompositeOperation = 'lighter';
    if (lit) { g.fillStyle = radial(LAMP.x, 322, 420, [[0, 'rgba(210,110,50,.5)'], [1, 'rgba(210,110,50,0)']]); g.fillRect(900, 316, 1100, 26); }
    g.restore();
  }

  // ---------- window ----------
  function snowyView() {
    const { x, y, w, h } = GLASS;
    const r = seeded(47);
    inside(new Path2D(`M${x} ${y}h${w}v${h}h${-w}z`), () => {
      // snow clouds hold the town's light, so the sky is paler than on a rainy night
      g.fillStyle = linear(0, y, 0, y + h, [[0, '#2b3166'], [.45, '#4a4a86'], [.75, '#77699c'], [1, '#8d7ba6']]);
      g.fillRect(x, y, w, h);
      soft(16, () => {
        for (const [cx, cy, rx, ry, c] of [[370, 48, 130, 24, '#565a98'], [640, 84, 170, 20, '#6d6aa6'], [880, 44, 130, 22, '#50548f'], [520, 126, 140, 14, '#8479ae']]) { g.globalAlpha = .55; ellipse(cx, cy, rx, ry, c); }
      });
      // rows of firs, each layer of branches carrying snow
      for (const [base, tall, step, tree, snow, b] of [[214, 92, 27, '#43477c', '#8386b8', 1.8], [238, 124, 58, '#1b2548', '#b9c0e4', .4]]) {
        soft(b, () => {
          for (let tx = x - 20; tx < x + w + 30; tx += step * (.75 + r() * .6)) {
            const high = tall * (.55 + .5 * r()), wide = high * .3;
            const trunk = new Path2D(), white = new Path2D();
            for (let i = 0; i < 6; i++) {
              const top = base - high + i * high * .15, low = top + high * .27, half = wide * (.26 + i * .148);
              trunk.moveTo(tx, top); trunk.quadraticCurveTo(tx + half * .4, low - high * .09, tx + half, low);
              trunk.quadraticCurveTo(tx, low + high * .05, tx - half, low); trunk.quadraticCurveTo(tx - half * .4, low - high * .09, tx, top);
              // a ledge of snow along each layer of branches
              white.moveTo(tx - half, low); white.quadraticCurveTo(tx - half * .5, low - high * .08, tx - half * .2, low - high * .125);
              white.quadraticCurveTo(tx, low - high * .15, tx + half * .25, low - high * .12); white.quadraticCurveTo(tx + half * .5, low - high * .08, tx + half, low);
              white.quadraticCurveTo(tx + half * .4, low - high * .045, tx + half * .1, low - high * .075); white.quadraticCurveTo(tx - half * .4, low - high * .035, tx - half, low);
            }
            shape(trunk, tree); g.globalAlpha = .78; shape(white, snow); g.globalAlpha = 1;
          }
        });
      }
      // deep snow on the ground
      soft(1.2, () => {
        shape(`M${x - 9} 222Q400 200 520 219T760 214T${x + w + 9} 208V290H${x - 9}z`, linear(0, 204, 0, 268, [[0, '#8d8fc0'], [1, '#6d6fa4']]));
        shape(`M${x - 9} 246Q430 226 600 243T${x + w + 9} 234V290H${x - 9}z`, linear(0, 228, 0, 270, [[0, '#b7bade'], [1, '#8c8fc0']]));
      });
      // two cabins with someone home
      for (const [cx, low, s] of [[560, 226, 1], [868, 224, .86]]) {
        soft(12, () => ellipse(cx, low - 9 * s, 52 * s, 24 * s, 'rgba(255,146,66,.42)'));
        soft(4, () => ellipse(cx, low + 5, 44 * s, 6, 'rgba(255,160,84,.6)'));
        soft(.5, () => {
          shape(`M${cx + 11 * s} ${low - 48 * s}h${8 * s}v${20 * s}h${-8 * s}z`, '#2c2038'); shape(`M${cx + 9.5 * s} ${low - 51 * s}h${11 * s}v${4 * s}h${-11 * s}z`, '#d9dbf0');
          shape(`M${cx - 25 * s} ${low + 2}V${low - 21 * s}L${cx} ${low - 42 * s}L${cx + 25 * s} ${low - 21 * s}V${low + 2}z`, '#352337');
          shape(`M${cx - 32 * s} ${low - 17 * s}L${cx} ${low - 46 * s}L${cx + 32 * s} ${low - 17 * s}L${cx + 27 * s} ${low - 14 * s}L${cx} ${low - 38 * s}L${cx - 27 * s} ${low - 14 * s}z`, '#d3d6ee');
          for (const dx of [-16, 5]) { g.fillStyle = '#ffb860'; g.fillRect(cx + dx * s, low - 17 * s, 11 * s, 11 * s); g.fillStyle = '#5a2f2c'; g.fillRect(cx + (dx + 5) * s, low - 17 * s, 1.1, 11 * s); g.fillRect(cx + dx * s, low - 12 * s, 11 * s, 1.1); }
        });
      }
      // lights further off
      for (const [cx, cy, s] of [[404, 190, 3.4], [468, 197, 2.8], [690, 195, 3.2], [768, 199, 2.8], [944, 193, 3.2]]) {
        g.fillStyle = radial(cx, cy, s * 7, [[0, 'rgba(255,150,70,.6)'], [.4, 'rgba(255,140,70,.2)'], [1, 'rgba(255,130,70,0)']]); g.fillRect(cx - 30, cy - 30, 60, 60);
        soft(.7, () => ellipse(cx, cy, s, s, '#ffc27a'));
      }
      // frost creeping in from the corners of each pane, and snow along the bottom
      const third = w / 3;
      for (let i = 0; i < 3; i++) {
        const left = x + i * third + 7, right = x + (i + 1) * third - 7, low = y + h;
        for (const [cx, cy, size] of [[left, low, 86], [right, low, 78], [left, y, 46], [right, y, 52]]) {
          g.fillStyle = radial(cx, cy, size, [[0, 'rgba(222,230,255,.42)'], [.5, 'rgba(214,224,255,.15)'], [1, 'rgba(214,224,255,0)']]);
          g.fillRect(cx - size, cy - size, size * 2, size * 2);
        }
        const drift = (lift) => `M${left - 8} ${low - 17 + lift}Q${left + 34} ${low - 7 + lift} ${left + 82} ${low - 8 + lift}T${right - 34} ${low - 9 + lift}T${right + 8} ${low - 20 + lift}V${low + 5}H${left - 8}z`;
        soft(2, () => shape(drift(-2), 'rgba(50,46,96,.45)'));
        soft(.6, () => shape(drift(0), linear(0, low - 20, 0, low, [[0, '#dfe2f5'], [1, '#a6a9d0']])));
      }
    });
  }

  // ---------- fireplace ----------
  // Light from the fire on something at (x, y): 1 beside the flames, fading out.
  const fireOn = (x, y) => Math.exp(-Math.hypot((x - HEARTH.x) * .8, y - 205) / 170);
  const archTop = (x) => HEARTH.archY - Math.sqrt(Math.max(0, HEARTH.r ** 2 - (x - HEARTH.x) ** 2));
  function fireplace() {
    const { x: cx, half, floor, r: radius, archY, spring } = HEARTH;
    const left = 296, right = 984;
    soft(14, () => { g.fillStyle = 'rgba(8,2,10,.6)'; g.fillRect(left - 14, AREA.y, right - left + 28, TABLE - AREA.y); });

    // One brick: its own tone, a rough face, a lit upper edge and dark mortar.
    const brick = (u, v, bw, bh, x, y) => {
      const row = Math.floor(v / bh), shifted = u + (row % 2 ? bw / 2 : 0), col = Math.floor(shifted / bw);
      const px = shifted - col * bw, py = v - row * bh;
      const edge = Math.min(px, bw - px, py, bh - py) + (noise(x * .5, y * .5) - .5) * 1.1;
      const own = 1.25 * noise(col * 7.31 + 40, row * 5.77 + 90), hue = noise(col * 3.7 + 11, row * 9.1 + 7);
      const face = (.72 + .5 * own) * (.86 + .28 * fbm(x * .16, y * .2)) * (py < 2.4 ? 1.16 : 1) * (py > bh - 2.6 ? .8 : 1);
      const c = mix([118, 60, 50], [104, 76, 68], hue).map((q) => q * face);
      return mix([50, 34, 34], c, smooth(.5, 1.7, edge));
    };
    const lightUp = (c, x, y) => {
      const f = fireOn(x, y), d = Math.hypot((x - LAMP.x) * .8, y - LAMP.y), l = lit ? Math.exp(-d / 560) : 0;
      return [c[0] * (pick(.38, .24) + .8 * l + .85 * f), c[1] * (pick(.35, .22) + .66 * l + .55 * f), c[2] * (pick(.44, .36) + .42 * l + .22 * f)];
    };
    // the chimney breast, with a ring of upright bricks over the arch
    pixels(left, AREA.y, right - left, TABLE - AREA.y, (x, y) => {
      const fromArch = Math.hypot(x - cx, y - archY) - radius;
      const ring = fromArch > 0 && fromArch < 25 && Math.abs(x - cx) < half + 9 && y < spring + 8;
      let c;
      if (ring) {
        const along = Math.atan2(x - cx, archY - y) * radius + 600;
        c = brick(along, fromArch + .01, 15, 25, x, y).map((q) => q * 1.12);
        if (along % 15 < 1.1) c = [44, 30, 30];
      } else c = brick(x + 900, y + 900, 43, 17, x, y);
      const side = 1 - .3 * smooth(left + 26, left, x);
      const under = 1 - .5 * smooth(92, 62, y) * smooth(56, 62, y);
      return lightUp(c, x, y).map((v) => v * side * under);
    });

    // inside the opening: sooty brick, closest to the flames the brightest
    const opening = new Path2D(`M${cx - half} ${floor}V${spring}A${radius} ${radius} 0 0 1 ${cx + half} ${spring}V${floor}z`);
    inside(opening, () => {
      pixels(cx - half, 78, half * 2, floor - 78, (x, y) => {
        const from = Math.abs(x - cx), wallAt = 172 + smooth(90, floor, y) * 4;
        const base = 214;
        let c, shade = 1;
        if (y > base + Math.max(0, from - wallAt) * .7) { c = mix([84, 60, 52], [58, 42, 40], fbm(x * .08, y * .3)); shade = .75; } // floor
        else if (from > wallAt) { c = brick((from - wallAt) * 1.8 + 300, y + 900 + (from - wallAt) * .1, 40, 15, x, y); shade = .5; } // sides
        else c = brick(x + 922, y + 900, 40, 15, x, y);
        const f = Math.exp(-Math.hypot((x - cx) * .75, (y - 200) * 1.05) / 74);
        const soot = 1 - .72 * smooth(150, 84, y);
        const l = shade * soot;
        return [c[0] * l * (.2 + 1.75 * f) + 34 * f, c[1] * l * (.13 + 1.02 * f) + 9 * f, c[2] * l * (.14 + .42 * f)];
      });
      g.fillStyle = linear(0, 80, 0, 126, [[0, 'rgba(6,2,4,.8)'], [1, 'rgba(6,2,4,0)']]); g.fillRect(cx - half, 78, half * 2, 50);
      for (const s of [-1, 1]) { g.fillStyle = linear(cx + s * half, 0, cx + s * (half - 26), 0, [[0, 'rgba(6,2,4,.7)'], [1, 'rgba(6,2,4,0)']]); g.fillRect(s < 0 ? cx - half : cx + half - 26, 78, 26, 170); }
      logs();
    });
    line(`M${cx - half} ${floor}V${spring}A${radius} ${radius} 0 0 1 ${cx + half} ${spring}V${floor}`, 'rgba(12,4,6,.75)', 2.4);

    // stone hearth in front
    soft(5, () => { g.fillStyle = 'rgba(6,2,4,.65)'; g.fillRect(cx - half - 46, floor + 14, half * 2 + 92, 13); });
    pixels(cx - half - 50, floor - 3, half * 2 + 100, 21, (x, y) => {
      const n = .78 + .4 * fbm(x * .07, y * .22), top = y < floor + 6;
      return lightUp([132, 108, 100], x, top ? y - 25 : y + 40).map((v) => v * n * (top ? 1.18 : .62));
    });

    // the mantel: a thick beam on two brackets
    for (const x of [left + 40, right - 62]) { woodBar(x, 60, 22, 34, 1.05); g.fillStyle = 'rgba(8,2,6,.4)'; g.fillRect(x, 60, 22, 9); }
    soft(6, () => { g.fillStyle = 'rgba(8,2,6,.75)'; g.fillRect(left - 16, 60, right - left + 30, 12); });
    woodBar(left - 24, 40, right - left + 48, 5, 1.95); woodBar(left - 20, 45, right - left + 40, 16, 1.3);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = radial(cx, 64, 260, [[0, 'rgba(255,120,44,.3)'], [1, 'rgba(255,110,40,0)']]); g.fillRect(left - 20, 53, right - left + 40, 8);
    g.restore();
    mantelThings();
  }

  function logs() {
    const { x: cx } = HEARTH;
    // ash and embers
    soft(5, () => ellipse(cx, 224, 128, 10, 'rgba(255,92,26,.75)'));
    const r = seeded(71);
    for (let i = 0; i < 190; i++) {
      const a = r() * 7, q = Math.sqrt(r()), hot = r();
      ellipse(cx + Math.cos(a) * 132 * q, 225 + Math.sin(a) * 9 * q, 2 + r() * 4, 1.2 + r() * 2, hot > .55 ? 'rgba(255,140,46,.85)' : hot > .25 ? 'rgba(196,58,20,.85)' : 'rgba(54,34,34,.9)');
    }
    const log = (x0, y0, x1, y1, thick, seed) => {
      const long = Math.hypot(x1 - x0, y1 - y0);
      g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0));
      soft(3, () => { g.fillStyle = 'rgba(10,2,2,.6)'; g.fillRect(0, thick * .3, long, thick * .4); });
      const body = new Path2D(); body.roundRect(0, -thick / 2, long, thick, [thick * .3, thick * .5, thick * .5, thick * .3]);
      shape(body, linear(0, -thick / 2, 0, thick / 2, [[0, '#a4592c'], [.28, '#6a3520'], [.7, '#341a16'], [1, '#7c2c14']]));
      inside(body, () => {
        const q = seeded(seed);
        for (let i = 0; i < 46; i++) { const lx = q() * long, ly = (q() - .5) * thick, len = 8 + q() * 26; line(`M${lx} ${ly}q${len / 2} ${(q() - .5) * 3} ${len} 0`, q() > .45 ? 'rgba(18,8,8,.65)' : 'rgba(206,120,62,.4)', .7 + q()); }
        // glowing cracks
        for (let i = 0; i < 9; i++) { const lx = long * (.2 + q() * .65), ly = thick * (.02 + q() * .4), len = 6 + q() * 16; soft(1.4, () => line(`M${lx} ${ly}l${len} ${(q() - .5) * 4}`, 'rgba(255,96,24,.9)', 2.4)); line(`M${lx} ${ly}l${len} 0`, 'rgba(255,190,90,.85)', .8); }
      });
      // the sawn end
      ellipse(1, 0, thick * .24, thick / 2, '#8a4f2e'); ellipse(1, 0, thick * .17, thick * .37, '#c58350'); ellipse(1, 0, thick * .1, thick * .22, '#99592f');
      g.restore();
    };
    log(cx - 72, 184, cx + 78, 194, 22, 53);
    log(cx - 122, 219, cx + 30, 211, 28, 29);
    log(cx - 8, 212, cx + 126, 221, 27, 37);
    // iron fire-dogs
    for (const s of [-1, 1]) {
      const x = cx + s * 138;
      line(`M${x} 190V229M${x - 8} 233Q${x} 222 ${x + 8} 233`, '#120c10', 5); line(`M${x - s * 1.5} 191V226`, 'rgba(255,140,64,.6)', 1.2);
      ellipse(x, 187, 5, 5, '#1a1116'); ellipse(x - s * 1.6, 186, 1.7, 1.9, 'rgba(255,176,100,.85)');
    }
  }

  function mantelThings() {
    const tone = (c, x) => tinted(c, lit ? [.62 + .4 * smooth(200, 1000, x), .54 + .3 * smooth(200, 1000, x), .56] : [.4, .4, .56]);
    // candles, not lit: the fire is enough
    for (const [x, w, h] of [[352, 15, 27], [372, 17, 19], [392, 13, 12]]) {
      const c = tone([232, 208, 176], x);
      soft(2.5, () => ellipse(x - 2, 40, w * .8, 2.5, 'rgba(6,2,4,.7)'));
      g.fillStyle = linear(x - w / 2, 0, x + w / 2, 0, [[0, css(c.map((v) => v * .55))], [.65, css(c)], [1, css(c.map((v) => v * .8))]]); g.fillRect(x - w / 2, 40 - h, w, h);
      ellipse(x, 40 - h, w / 2, 2, css(c.map((v) => v * 1.12))); line(`M${x} ${40 - h}v-4`, '#2a1a18', 1.2);
    }
    // books lying flat
    [[[126, 52, 48], 62, 9], [[58, 88, 98], 54, 8], [[176, 126, 70], 46, 7]].reduce((y, [c, w, h], i) => {
      const q = tone(c, 850), x = 818 + i * 4;
      g.fillStyle = linear(0, y - h, 0, y, [[0, css(q.map((v) => v * 1.2))], [1, css(q.map((v) => v * .55))]]); g.beginPath(); g.roundRect(x, y - h, w, h, 1.5); g.fill();
      g.fillStyle = css(tone([236, 196, 128], 850), .6); g.fillRect(x + 7, y - h + 2, 1.3, h - 4); g.fillRect(x + w - 9, y - h + 2, 1.3, h - 4);
      return y - h;
    }, 40);
    // a small pot of trailing ivy
    const p = tone([168, 92, 66], 920);
    soft(2.5, () => ellipse(918, 40, 15, 3, 'rgba(6,2,4,.7)'));
    shape('M906 18H934L930 40H910z', linear(906, 0, 934, 0, [[0, css(p.map((v) => v * .55))], [.7, css(p)], [1, css(p.map((v) => v * .7))]]));
    for (const [x, y, s, a, t] of [[908, 8, 17, .9, .4], [932, 6, 18, -.8, .6], [920, 0, 18, .1, .7], [914, 14, 15, .5, .5], [927, 14, 16, -.4, .75], [938, 20, 16, -.5, .6], [943, 34, 15, -.1, .5], [941, 48, 14, .15, .65], [944, 61, 12, -.1, .55]]) leaf(x, y, s, a, t, 2);
  }

  function rainyView() {
    const { x, y, w, h } = GLASS;
    inside(new Path2D(`M${x} ${y}h${w}v${h}h${-w}z`), () => {
      g.fillStyle = linear(0, y, 0, y + h, [[0, '#141a44'], [.45, '#2a2b63'], [.75, '#4a3a70'], [1, '#54406c']]);
      g.fillRect(x, y, w, h);
      soft(14, () => {
        for (const [cx, cy, rx, ry, c] of [[380, 60, 120, 22, '#333a78'], [640, 96, 150, 18, '#4b4684'], [860, 50, 130, 24, '#30366f'], [520, 130, 120, 14, '#5b4c86']]) { g.globalAlpha = .55; ellipse(cx, cy, rx, ry, c); }
      });
      const r = seeded(31);
      // two rows of trees, built from many small leaf clumps
      for (const [base, tall, color, b] of [[196, 88, '#20254f', 2.6], [226, 104, '#10122b', 1]]) {
        // one outline for the whole row, so it is only blurred once
        const row = new Path2D();
        for (let tx = x - 30; tx < x + w + 40; tx += 34) {
          const top = base - tall * (.35 + .65 * noise(tx * .013 + base, 4));
          for (let i = 0; i < 60; i++) {
            const a = r() * 7, q = Math.sqrt(r());
            const cx = tx + Math.cos(a) * 38 * q, cy = top + 20 + Math.sin(a) * 34 * q, rx = 3 + r() * 8;
            row.moveTo(cx + rx, cy);
            row.ellipse(cx, cy, rx, 3 + r() * 6, 0, 0, 7);
          }
          row.rect(tx - 24, top + 26, 50, 200);
        }
        soft(b, () => shape(row, color));
      }
      g.globalCompositeOperation = 'lighter';
      const lights = [[392, 142, 8], [446, 136, 6.5], [455, 188, 7], [612, 190, 8], [650, 193, 9], [682, 136, 8.5], [628, 222, 5], [812, 134, 7], [822, 212, 8], [866, 182, 7.5], [914, 184, 8.5], [940, 214, 6.5], [352, 220, 5.5], [548, 218, 5], [742, 206, 5]];
      for (const [cx, cy, s] of lights) {
        g.fillStyle = radial(cx, cy, s * 5, [[0, 'rgba(255,130,60,.3)'], [.35, 'rgba(255,120,55,.13)'], [1, 'rgba(255,110,50,0)']]);
        g.fillRect(cx - 50, cy - 50, 100, 100);
        soft(.9, () => { ellipse(cx, cy, s, s, 'rgba(205,104,50,.9)'); ellipse(cx, cy, s * .6, s * .6, 'rgba(60,52,40,.8)'); });
      }
      soft(1.2, () => { for (let i = 0; i < 9; i++) ellipse(x + r() * w, 150 + r() * 100, 3 + r() * 4, 3 + r() * 4, 'rgba(120,140,210,.4)'); });
      // drops resting on the glass
      for (let i = 0; i < 170; i++) {
        const cx = x + r() * w, cy = y + r() * h, s = .4 + r() * .8;
        ellipse(cx, cy, s, s * 1.4, `rgba(170,185,240,${.12 + r() * .28})`);
      }
    });
  }

  function woodBar(x, y, w, h, light = 1) {
    const vertical = h > w;
    pixels(x, y, w, h, (px, py) => {
      const [a, b] = vertical ? [py, px] : [px, py];
      const n = fbm(a * .02, b * .5) * .5 + .7;
      const edge = vertical ? (px - x) / w : 1 - (py - y) / h;
      const warm = pick(.55 + .75 * smooth(200, 1100, px), .62);
      return tinted(mix([48, 25, 20], [98, 54, 34], edge), woodTint, .85).map((v, i) => v * n * light * warm * pick(1, [.8, .85, 1.15][i]));
    });
  }

  function windowFrame() {
    const { x, y, w, h } = GLASS;
    const third = w / 3;
    // inner shade, so the glass sits behind the frame
    for (let i = 0; i < 3; i++) {
      const px = x + i * third;
      g.fillStyle = linear(0, y, 0, y + 26, [[0, 'rgba(8,6,20,.75)'], [1, 'rgba(8,6,20,0)']]); g.fillRect(px, y, third, 26);
      g.fillStyle = linear(px, 0, px + 18, 0, [[0, 'rgba(8,6,20,.6)'], [1, 'rgba(8,6,20,0)']]); g.fillRect(px, y, 18, h);
    }
    woodBar(x - 16, y - 22, w + 32, 22);
    woodBar(x - 16, y, 16, h); woodBar(x + w, y, 16, h);
    woodBar(x + third - 7, y, 14, h); woodBar(x + 2 * third - 7, y, 14, h);
    woodBar(x - 16, y + h, w + 32, 14, 1.15);
    // sill
    woodBar(x - 40, y + h + 14, w + 80, 9, 1.5); woodBar(x - 40, y + h + 23, w + 80, 20, .85);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x - 40, y + h + 41, w + 80, 5);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const cx = x + third * (i + .5);
      g.fillStyle = radial(cx, y + h + 18, 105, [[0, snowy ? 'rgba(170,168,230,.5)' : 'rgba(120,110,190,.42)'], [1, 'rgba(110,100,180,0)']]);
      g.save(); g.beginPath(); g.rect(x - 40, y + h + 1, w + 80, 24); g.clip(); g.fillRect(cx - 110, y + h, 220, 26); g.restore();
    }
    for (const px of [x + third - 7, x + 2 * third - 7, x + w]) { g.fillStyle = pick('rgba(255,150,90,.32)', 'rgba(130,140,220,.25)'); g.fillRect(px + 12, y, 1.4, h); }
    g.restore();
  }

  // Satin curtain: thin strips shaded by a repeating fold.
  function curtain(topL, topR, lowL, lowR, bottom, near, seed) {
    const strips = 420;
    for (let i = 0; i < strips; i++) {
      const u = i / strips;
      const wave = u * 5.2 + seed + noise(u * 5 + seed, 3) * .9;
      const fold = .5 + .5 * Math.sin(wave * 2 * Math.PI);
      const sheen = fold ** 5;
      const t0 = topL + (topR - topL) * u, t1 = lowL + (lowR - lowL) * u;
      const end = bottom + Math.sin(wave * 2 * Math.PI) * 5;
      const wide = Math.max(topR - topL, lowR - lowL) / strips + .7;
      const base = mix(pick(cloth.low, tinted(cloth.low, [.6, .9, 1])), pick(cloth.high, tinted(cloth.high, [.5, .71, .95])), fold * .75 + noise(u * 60, seed) * .08);
      const light = lit ? .5 + near * (.45 + .4 * u) : .62;
      const color = mix(base, pick(cloth.sheen, [136, 110, 170]), sheen * pick(.28 + near * .2, .2)).map((v) => v * light);
      g.fillStyle = linear(0, -140, 0, end, [[0, css(color.map((v) => v * .62))], [.45, css(color)], [.85, css(color.map((v) => v * 1.06))], [1, css(color.map((v) => v * .55))]]);
      g.beginPath();
      g.moveTo(t0, -30); g.quadraticCurveTo(t0 + (t1 - t0) * .35, bottom * .5, t1, end);
      g.lineTo(t1 + wide, end); g.quadraticCurveTo(t0 + (t1 - t0) * .35 + wide, bottom * .5, t0 + wide, -30);
      g.fill();
    }
  }
  function curtains() {
    soft(9, () => { shape('M330 -30Q322 150 306 306H222Q242 150 250 -30z', 'rgba(8,4,14,.5)'); shape('M958 -30Q966 150 982 306H1066Q1040 150 1032 -30z', 'rgba(8,4,14,.55)'); });
    woodBar(200, -36, 880, 9, 1.2);
    curtain(236, 332, 214, 306, 296, .3, .15);
    curtain(954, 1048, 974, 1068, 302, .85, .55);
  }

  // ---------- pictures and shelves ----------
  function picture(x, y, w, h, art, photo = null) {
    if (decor.rightWall === 'both' && x > 1000 && x < 1400) {
      // standing on the shelf: shade behind, and a dark line where it touches
      soft(6, () => { g.fillStyle = 'rgba(8,2,8,.75)'; g.fillRect(x - 7, y + 5, w + 4, h - 5); });
      soft(1.5, () => { g.fillStyle = 'rgba(4,0,4,.8)'; g.fillRect(x - 3, y + h - 1, w + 5, 4); });
    } else soft(7, () => { g.fillStyle = 'rgba(12,4,14,.6)'; g.fillRect(x - 9, y + 9, w, h); });
    woodBar(x, y, w, h, 1.5);
    g.fillStyle = 'rgba(20,8,10,.75)'; g.fillRect(x + 7, y + 7, w - 14, h - 14);
    line(`M${x + 1} ${y + h}V${y + 1}H${x + w}`, pick('rgba(255,180,110,.35)', 'rgba(150,150,210,.2)'), 1.2);
    line(`M${x + w - .6} ${y}V${y + h}`, pick('rgba(255,190,110,.6)', 'rgba(150,150,210,.2)'), 1.2);
    g.save(); g.translate(x + 9, y + 9); g.beginPath(); g.rect(0, 0, w - 18, h - 18); g.clip();
    if (photo) {
      // Fill the frame without stretching; whatever doesn't fit is trimmed.
      const k = Math.max((w - 18) / photo.width, (h - 18) / photo.height);
      const pw = photo.width * k, ph = photo.height * k;
      g.imageSmoothingQuality = 'high';
      g.drawImage(photo, (w - 18 - pw) / 2, (h - 18 - ph) / 2, pw, ph);
    } else { g.scale((w - 18) / 100, (h - 18) / 130); art(); }
    g.restore();
    g.save(); g.globalCompositeOperation = 'multiply';
    // photos keep more of their own colour than the drawn pictures
    g.fillStyle = photo ? pick('rgb(255,226,200)', 'rgb(122,116,152)') : pick('rgb(214,164,140)', 'rgb(94,88,130)'); g.fillRect(x + 9, y + 9, w - 18, h - 18); g.restore();
    g.fillStyle = linear(x, y, x + w, y + h, [[0, 'rgba(255,230,210,.1)'], [.4, 'rgba(255,230,210,0)']]); g.fillRect(x + 9, y + 9, w - 18, h - 18);
  }
  // Wide photos get a wide frame. With the bookcase, both frames stand on its
  // shelf at SHELF, in the same places they hang without it.
  function pictures() {
    const [first, second] = photos;
    const wide = (p) => p && p.width > p.height * 1.1;
    const standing = decor.rightWall === 'both';
    const spot = (cx, cy, w, h) => [cx - w / 2, standing ? SHELF - h : cy - h / 2, w, h];
    if (decor.rightWall !== 'bookshelf') picture(...(wide(first) ? (standing ? spot(1158, 0, 118, 92) : spot(1150, 128, 128, 100)) : spot(1154, 131, 108, 138)), () => {
      g.fillStyle = '#e2c8ae'; g.fillRect(0, 0, 100, 130); ellipse(66, 42, 20, 20, '#d8553c');
      shape('M0 88Q26 62 50 82T100 76V130H0z', '#5b7a70'); shape('M0 106Q40 88 100 108V130H0z', '#2c4149');
    }, first);
    if (decor.rightWall !== 'bookshelf') picture(...(wide(second) ? spot(standing ? 1283 : 1272, 152, 96, 76) : spot(1271, 152, 82, 104)), () => {
      g.fillStyle = '#3f4560'; g.fillRect(0, 0, 100, 130);
      shape('M50 78Q20 74 20 42Q50 44 50 78z', '#c9b98c'); shape('M50 66Q52 36 82 32Q82 62 50 66z', '#b4a87e');
      line('M50 112Q51 84 50 60', '#d9c79c', 4);
    }, second);
    picture(-560, 54, 120, 150, () => {
      g.fillStyle = '#31506a'; g.fillRect(0, 0, 100, 130); ellipse(34, 36, 15, 15, '#f0dcb0'); shape('M0 96l30-34 24 22 20-26 26 36v36H0z', '#8f5a5e');
    });
    picture(2090, 54, 120, 150, () => {
      g.fillStyle = '#cfa779'; g.fillRect(0, 0, 100, 130); shape('M50 18c34 26 34 70 0 96c-34-26-34-70 0-96z', '#4f6d5b');
    });
  }
  function shelf(x, y, w, seed) {
    const r = seeded(seed);
    const glow = lit ? .42 + .55 * Math.exp(-Math.abs(x + w / 2 - LAMP.x) / 420) : .42;
    soft(9, () => { g.fillStyle = 'rgba(8,4,12,.55)'; g.fillRect(x - 6, y + 10, w, 26); });
    const colors = [[132, 58, 50], [56, 92, 98], [178, 122, 66], [84, 62, 104], [98, 112, 72], [156, 84, 60], [196, 166, 122]];
    let bx = x + 16;
    while (bx < x + w - 46) {
      const bw = 13 + r() * 15, bh = 62 + r() * 38, c = colors[Math.floor(r() * 7)].map((v) => v * glow);
      g.fillStyle = linear(bx, 0, bx + bw, 0, [[0, css(c.map((v) => v * .5))], [.55, css(c)], [1, css(c.map((v) => v * .62))]]);
      g.fillRect(bx, y - bh, bw, bh);
      g.fillStyle = css([230, 200, 150].map((v) => v * glow), .5); g.fillRect(bx + 2, y - bh + 9, bw - 4, 2); g.fillRect(bx + 2, y - 16, bw - 4, 2);
      bx += bw + 1;
    }
    woodBar(x, y, w, 12, 1.4 * (glow + .3)); 
  }

  // ---------- bookcase behind the lamp ----------
  function bookcase() {
    const left = 1082, right = 1916, boards = [-102, 48, SHELF, TABLE];
    const r = seeded(613);
    const near = (x, y) => (lit ? Math.exp(-Math.hypot(x - LAMP.x, (y - 180) * 1.1) / 235) : 0);
    // colour an object by how much lamplight reaches it
    const lightOn = (c, x, y) => (lit ? tinted(c, [.42 + 1.05 * near(x, y), .36 + .8 * near(x, y), .4 + .42 * near(x, y)]) : tinted(c, [.3, .31, .46]));
    soft(14, () => { g.fillStyle = 'rgba(8,2,10,.6)'; g.fillRect(left - 5, AREA.y, right - left + 24, TABLE - AREA.y); });
    pixels(left, AREA.y, right - left, TABLE - AREA.y, (x, y) => {
      const n = .72 + .4 * fbm(x * .4, y * .012);
      return lightOn(tinted([74, 38, 27], woodTint, .8), x, y).map((v) => v * n * .8);
    });

    const cloths = [[142, 56, 48], [48, 84, 92], [176, 118, 62], [92, 62, 108], [92, 108, 70], [160, 82, 56], [200, 168, 124], [58, 62, 96], [120, 44, 58]];
    const book = (x, base, w, h) => {
      const c = cloths[Math.floor(r() * cloths.length)], y = base - h;
      const l = lightOn(c, x + w / 2, y + h / 2);
      // the side facing the lamp is brighter
      const lampSide = x + w / 2 < LAMP.x;
      g.fillStyle = linear(x, 0, x + w, 0, [[0, css(tinted(l, [1, 1, 1].map(() => (lampSide ? .5 : 1.05))))], [.5, css(l)], [1, css(l.map((v) => v * (lampSide ? 1.1 : .5)))]]);
      g.beginPath(); g.roundRect(x, y, w, h, [2, 2, 0, 0]); g.fill();
      const gilt = css(lightOn([236, 196, 128], x, y + 20), .75);
      const style = r();
      g.fillStyle = gilt;
      if (style < .4) { g.fillRect(x + 2, y + 9, w - 4, 1.3); g.fillRect(x + 2, y + 13, w - 4, .8); g.fillRect(x + 2, base - 12, w - 4, 1.3); }
      else if (style < .75) { g.fillRect(x + w * .3, y + h * .22, w * .4, h * .36); } else { g.fillRect(x + 2, y + h * .18, w - 4, 1.2); g.fillRect(x + 2, y + h * .3, w - 4, 1.2); }
      g.fillStyle = 'rgba(6,2,6,.5)'; g.fillRect(x + w - .4, y + 1, .9, h - 1);
    };
    const row = (from, to, base) => { for (let x = from; x < to - 11;) { const w = Math.min(10 + r() * 13, to - x); book(x, base, w, 74 + r() * 36); x += w + .6; } };
    const stack = (x, base, count) => {
      let y = base;
      for (let i = 0; i < count; i++) {
        const h = 9 + r() * 6, w = 62 - i * 5 - r() * 6, bx = x + r() * 5, l = lightOn(cloths[Math.floor(r() * cloths.length)], x + 30, y);
        y -= h;
        g.fillStyle = linear(0, y, 0, y + h, [[0, css(l.map((v) => v * 1.15))], [1, css(l.map((v) => v * .55))]]); g.beginPath(); g.roundRect(bx, y, w, h, 1.5); g.fill();
        g.fillStyle = css(lightOn([236, 196, 128], x, y), .6); g.fillRect(bx + 8, y + 2, 1.3, h - 4); g.fillRect(bx + w - 10, y + 2, 1.3, h - 4);
      }
      return y;
    };
    const vase = (x, base, c) => {
      const l = lightOn(c, x, base - 25);
      soft(3, () => ellipse(x - 3, base - 1, 19, 4, 'rgba(6,2,6,.7)'));
      shape(`M${x - 6} ${base - 52}Q${x - 5} ${base - 42} ${x - 15} ${base - 30}Q${x - 20} ${base - 12} ${x - 10} ${base}H${x + 10}Q${x + 20} ${base - 12} ${x + 15} ${base - 30}Q${x + 5} ${base - 42} ${x + 6} ${base - 52}z`,
        linear(x - 18, 0, x + 18, 0, [[0, css(l.map((v) => v * .45))], [.6, css(l)], [.82, css(l.map((v) => v * 1.35))], [1, css(l.map((v) => v * .7))]]));
      ellipse(x, base - 52, 6, 1.8, 'rgba(10,4,8,.85)');
    };

    row(left + 16, right - 16, -102);
    row(left + 16, 1240, 48); stack(1246, 48, 4); row(1312, right - 16, 48);
    if (decor.rightWall === 'bookshelf') { row(left + 16, 1176, SHELF); vase(1198, SHELF, [196, 172, 146]); stack(1222, SHELF, 5); row(1290, 1552, SHELF); } else row(1330, 1552, SHELF);
    vase(1582, SHELF, [112, 146, 140]); row(1608, right - 16, SHELF);
    row(left + 16, 1172, TABLE); stack(1180, TABLE, 3); vase(1266, TABLE, [168, 92, 66]); row(1290, 1390, TABLE); row(1496, right - 16, TABLE);

    // boards, uprights, and the shade beneath each board
    for (const y of boards) {
      if (y === TABLE) continue;
      g.fillStyle = linear(0, y + 10, 0, y + 48, [[0, 'rgba(6,2,8,.62)'], [1, 'rgba(6,2,8,0)']]); g.fillRect(left, y + 10, right - left, 38);
      pixels(left, y, right - left, 11, (x, py) => {
        const n = .75 + .45 * fbm(x * .02, py * .6), top = py - y < 1.6 ? 1.7 : 1;
        return lightOn(tinted([128, 70, 42], woodTint, .9), x, y).map((v) => v * n * top);
      });
    }
    for (const x of [left, right - 14]) {
      pixels(x, AREA.y, 14, TABLE - AREA.y, (px, py) => {
        const n = .75 + .45 * fbm(px * .6, py * .02), lip = px - x > 12.4 ? 1.6 : 1;
        return lightOn(tinted([122, 66, 40], woodTint, .9), px, py).map((v) => v * n * lip);
      });
    }
    // a little ivy trailing from an upper shelf
    for (const [x, y, s, a, t] of [[1562, 26, 27, .5, .35], [1584, 28, 26, -.5, .5], [1572, 44, 27, .1, .45], [1556, 60, 25, .4, .6], [1580, 66, 25, -.35, .55], [1568, 86, 24, .15, .7], [1579, 106, 21, -.2, .6], [1570, 124, 19, .2, .7]]) leaf(x, y, s, a, t, 3);
  }

  // ---------- table ----------
  const seams = [TABLE, 388, 446, 520, 612, 724, 860, 1024, 1230];
  function table() {
    pixels(AREA.x, TABLE, AREA.w, AREA.y + AREA.h - TABLE, (x, y) => {
      let k = 0;
      while (seams[k + 1] <= y) k++;
      const near = (y - TABLE) / 555;                      // 0 far, 1 close
      const zoom = 1.5 - near * .85;                       // grain is finer far away
      const v = y * zoom + k * 71;
      const warp = fbm(x * .0022 + k * 7, v * .012) * 34;
      const rings = .5 + .5 * Math.sin((v + warp) * .55);
      const streak = noise(x * .006 + k * 3, v * .55);
      const fine = noise(x * .035, v * 2.1);
      const tone = .74 + .13 * noise(k * 5.3, 1) + .16 * streak + .1 * fine - .11 * rings;
      const c = tinted([112 * tone, 57 * tone, 41 * tone], woodTint);

      const edge = Math.min(y - seams[k], seams[k + 1] - y);
      const lip = y - seams[k];
      const groove = k ? smooth(2.2, .4, edge) : 0;

      let light = [.36, .35, .52];
      let gloss = 0;
      if (lit) {
        const d = Math.hypot((x - LAMP.x) * .75, (y - TABLE) * 1.05);
        const f = Math.exp(-d / 430);
        light = [.5 + 1.1 * f, .47 + .86 * f, .52 + .4 * f];
        // lamplight smeared toward the viewer by the varnish
        const grainy = .3 + .85 * noise(x * .022, y * 1.1) * (.7 + .5 * noise(x * .05, y * .3));
        const reach = (c0, w0, s, fade) => s * bell(x + (noise(3, y * .03) - .5) * 16, c0, w0 + near * w0 * .4) * Math.exp(-near * fade);
        gloss = (reach(LAMP.x + 6, 40, 1.5, 1.35) + reach(LAMP.x, 140, .5, 1.3) + reach(944, 30, .6, .35) * smooth(0, .5, near)
          + reach(204, 24, .62, .8) + reach(1720, 90, .28, 1.2) + reach(-330, 60, .22, .8)) * grainy;
        gloss += .22 * smooth(5, 1.2, lip) * (k ? 1 : .8) * f;
      } else {
        gloss = (fireside ? .34 : .16) * bell(x, 640, fireside ? 420 : 330) * Math.exp(-near * 2.4) * (.4 + .8 * noise(x * .03, y * .9));
      }
      const sheen = lit || fireside ? [255, 138, 58] : [110, 120, 210];
      // ease bright spots toward gold instead of clipping them
      const glow = (v) => 255 * (1 - Math.exp(-v / 215));
      return c.map((q, i) => glow(q * light[i] * 1.12 + sheen[i] * gloss * 1.15) * (1 - .78 * groove) * (1 - .18 * smooth(.55, 1.2, near)));
    });
    g.fillStyle = pick('rgba(255,170,100,.28)', 'rgba(140,140,210,.18)'); g.fillRect(AREA.x, TABLE, AREA.w, 1.4);
  }

  // ---------- plant ----------
  function leaf(x, y, size, angle, tone, bend) {
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(size / 40, size / 40);
    const d = new Path2D(`M0 0C-7 -9 -21 -5 -19 9C-17 22 -7 30 ${bend} 42C8 30 19 21 19 8C20 -5 7 -9 0 0z`);
    const dark = pick([9, 19, 19], [10, 18, 28]), light = pick([70, 88, 44], [36, 56, 64]);
    const a = mix(dark, light, tone * .55), b = mix(dark, light, tone);
    g.fillStyle = linear(-20, 0, 20, 6, [[0, css(a)], [.48, css(mix(a, b, .6))], [.52, css(b)], [1, css(mix(b, light, .25))]]);
    g.shadowColor = 'rgba(4,6,10,.55)'; g.shadowBlur = 7 * scale; g.shadowOffsetX = -3 * scale; g.shadowOffsetY = 4 * scale;
    g.fill(d); g.shadowColor = 'transparent';
    g.globalAlpha = .55;
    line(`M0 0Q${bend * .2} 20 ${bend} 40`, css(mix(b, [190, 200, 120], .45)), 1.1);
    g.globalAlpha = .28;
    for (const v of [6, 13, 20]) line(`M0 ${v}Q-8 ${v} -14 ${v + 5}M0 ${v}Q8 ${v} 14 ${v + 5}`, css(mix(b, [190, 200, 120], .4)), .8);
    g.globalAlpha = pick(.8, .3) * (.12 + tone * tone);
    line(`M4 -5C10 -8 20 -4 19 8C19 21 8 30 ${bend} 42`, pick('#c9a552', '#7f95c0'), 1);
    g.restore();
  }
  function plant() {
    const r = seeded(1207);
    soft(12, () => ellipse(118, 384, 92, 18, 'rgba(6,2,6,.7)'));
    const stems = [];
    // [end x, end y, lift] each stem starts in the pot at (142, 276)
    for (const [ex, ey, lift] of [[14, 60, 60], [66, 8, 40], [118, -8, 20], [176, 30, 30], [214, 92, 50], [236, 190, 110], [30, 150, 90], [92, 90, 40], [160, 110, 30],
      [128, 170, 20], [196, 168, 60], [62, 210, 90], [250, 262, 150], [226, 296, 150], [18, 262, 150], [40, 400, 190], [84, 452, 215], [58, 330, 170]]) {
      stems.push({ ex, ey, lift, bx: 142 + (r() - .5) * 60 });
    }
    const leaves = [];
    for (const s of stems) {
      const cx = (s.bx + s.ex) / 2 + (s.ex - s.bx) * .25, cy = Math.min(276, s.ey) - s.lift * .45;
      const at = (t) => [(1 - t) ** 2 * s.bx + 2 * t * (1 - t) * cx + t * t * s.ex, (1 - t) ** 2 * 276 + 2 * t * (1 - t) * cy + t * t * s.ey];
      line(`M${s.bx} 276Q${cx} ${cy} ${s.ex} ${s.ey}`, pick('#2f3a22', '#1b2932'), 2.2);
      for (let t = .16; t <= 1.001; t += .105) {
        const [x, y] = at(t);
        const out = (x - 142) / 120;
        for (const side of [-1, 1]) {
          if (r() < .24) continue;
          leaves.push({ x: x + side * 7, y: y + r() * 6, size: 27 + r() * 17, angle: -out * .75 - side * (.45 + r() * .6), depth: r(), bend: (r() - .5) * 12 });
        }
      }
      leaves.push({ x: s.ex, y: s.ey, size: 32 + r() * 9, angle: -(s.ex - 142) / 170, depth: .85, bend: (r() - .5) * 8 });
    }
    leaves.sort((a, b) => a.depth - b.depth);
    const draw = (l) => leaf(l.x, l.y, l.size, l.angle, clamp((l.depth ** 1.5) * .72 + (l.x - 130) / 330 + .04, .02, .95), l.bend);
    leaves.filter((l) => l.depth < .55 && l.y < 330).forEach(draw);
    pot();
    leaves.filter((l) => !(l.depth < .55 && l.y < 330) && !(l.y > 262 && l.x > 84 && l.x < 196)).forEach(draw);
  }
  function pot() {
    const body = 'M88 272Q92 330 101 372Q142 388 184 372Q194 330 198 272z';
    shape(body, linear(88, 0, 198, 0, pick([[0, '#33252b'], [.35, '#6d5550'], [.75, '#ac8670'], [.93, '#d0a07b'], [1, '#8a5f47']], [[0, '#2a2636'], [.6, '#5a5470'], [1, '#403b54']])));
    inside(body, () => {
      const r = seeded(8);
      for (let i = 0; i < 420; i++) { const s = .4 + r() * .9; ellipse(88 + r() * 110, 285 + r() * 100, s, s, `rgba(60,32,28,${.1 + r() * .3})`); }
      g.fillStyle = linear(0, 282, 0, 312, [[0, 'rgba(20,8,12,.55)'], [1, 'rgba(20,8,12,0)']]); g.fillRect(80, 282, 130, 32);
      g.globalAlpha = .5; line('M158 362Q160 336 164 316', '#7b5a48', 1.8);
      for (const [lx, ly, a] of [[160, 346, .9], [161, 346, -.9], [162, 332, .8], [163, 332, -.8], [164, 318, 0]]) { g.save(); g.translate(lx, ly); g.rotate(a); ellipse(0, -9, 4.6, 10, '#7d6650'); g.restore(); }
      g.globalAlpha = 1;
    });
    shape('M84 262Q142 278 202 262V280Q142 298 84 280z', linear(84, 0, 202, 0, pick([[0, '#41303a'], [.4, '#836659'], [.8, '#c69c7d'], [1, '#9a6d53']], [[0, '#332e42'], [.6, '#6a6382'], [1, '#4c4663']])));
    ellipse(143, 264, 59, 10, pick('#b98d72', '#575070')); ellipse(143, 265, 53, 7.6, '#1c1114');
  }

  // ---------- lamp ----------
  function lamp() {
    const { x } = LAMP;
    soft(8, () => ellipse(x - 14, 368, 66, 11, 'rgba(10,2,6,.6)'));
    // brass foot and stem
    ellipse(x, 362, 58, 13, pick('#6e3d1a', '#2b2632')); shape(`M${x - 58} 355v7h116v-7z`, linear(x - 58, 0, x + 58, 0, pick([[0, '#7a441c'], [.4, '#e39a4a'], [.6, '#ffd591'], [1, '#8a4f22']], [[0, '#2b2632'], [.55, '#6a6078'], [1, '#332d3c']])));
    ellipse(x, 355, 58, 13, linear(x - 58, 0, x + 58, 0, pick([[0, '#a8662c'], [.45, '#ffc87c'], [.6, '#ffe2b4'], [1, '#c07c38']], [[0, '#40394a'], [.55, '#857a92'], [1, '#4a4354']])));
    ellipse(x, 352, 44, 8.5, pick('rgba(255,226,160,.75)', 'rgba(150,145,180,.3)'));
    shape(`M${x - 8} 236Q${x - 7} 262 ${x - 17} 284Q${x - 32} 310 ${x - 17} 334Q${x - 14} 344 ${x - 18} 352H${x + 18}Q${x + 14} 344 ${x + 17} 334Q${x + 32} 310 ${x + 17} 284Q${x + 7} 262 ${x + 8} 236z`,
      linear(x - 26, 0, x + 26, 0, pick([[0, '#8a4e20'], [.3, '#dc9446'], [.52, '#ffdca6'], [.68, '#eea355'], [1, '#8f5424']], [[0, '#2c2734'], [.5, '#837890'], [1, '#322c3a']])));
    g.fillStyle = linear(0, 236, 0, 276, [[0, pick('rgba(255,244,200,.75)', 'rgba(0,0,0,.3)')], [1, 'rgba(255,220,150,0)']]); g.fillRect(x - 9, 236, 18, 40);

    // Lit from inside, coloured cloth is palest by the bulb and deepest at the rim.
    const cloth = choice('shade').color;
    const deep = (k, on, off, a = 1) => (cloth ? css(tinted(cloth, pick([1, 1, 1], [.55, .56, .68])).map((v) => v * k), a) : pick(on, off));
    const bulb = (t) => css(mix([255, 238, 204], cloth, t));
    const shade = `M${x - 58} 66Q${x} 58 ${x + 58} 66L${x + 109} 232Q${x} 254 ${x - 109} 232z`;
    if (lit) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = radial(x, 170, 330, [[0, 'rgba(255,170,80,.46)'], [.4, 'rgba(255,140,60,.18)'], [1, 'rgba(255,120,50,0)']]); g.fillRect(x - 340, -160, 680, 660);
      g.restore();
    }
    shape(shade, lit
      ? radial(x, 190, 170, cloth ? [[0, bulb(.12)], [.28, bulb(.48)], [.62, bulb(.9)], [1, deep(.7)]] : [[0, '#fff1d2'], [.28, '#ffd993'], [.62, '#f9ab56'], [1, '#cb6c2c']])
      : linear(x - 109, 0, x + 109, 0, [[0, deep(.62, '', '#5c4a48')], [.5, deep(1, '', '#97806f')], [1, deep(.66, '', '#64504c')]]));
    inside(shade, () => {
      for (let i = -9; i <= 9; i++) {
        const top = x + i * 6.4, low = x + i * 12.1;
        line(`M${top} 60Q${(top + low) / 2} 150 ${low} 248`, deep(pick(.5, .3), 'rgba(176,92,30,.3)', 'rgba(30,24,40,.35)', .34), 1.1);
        line(`M${top + 1.5} 60Q${(top + low) / 2 + 2} 150 ${low + 2.4} 248`, pick('rgba(255,250,214,.32)', 'rgba(170,160,190,.14)'), 1);
      }
      const r = seeded(5);
      for (let i = 0; i < 700; i++) { const a = x - 110 + r() * 220, b = 60 + r() * 190; g.globalAlpha = .05 + r() * .09; g.fillStyle = r() > .5 ? deep(.5, '#a05a20', '#a05a20') : '#fff'; g.fillRect(a, b, 3 + r() * 8, .6); }
      g.globalAlpha = 1;
      g.fillStyle = linear(0, 60, 0, 112, [[0, deep(pick(.45, .2), 'rgba(150,70,20,.5)', 'rgba(20,14,30,.4)', .45)], [1, deep(.45, 'rgba(150,70,20,0)', 'rgba(150,70,20,0)', 0)]]); g.fillRect(x - 110, 55, 220, 60);
    });
    line(`M${x - 108} 231Q${x} 253 ${x + 108} 231`, deep(.58, '#b9692c', '#3a3345'), 4.5); line(`M${x - 107} 229Q${x} 251 ${x + 107} 229`, pick('#ffe9b0', '#8a8098'), 1.4);
    ellipse(x, 65, 58, 7.5, deep(.66, '#c97d36', '#40394c')); ellipse(x, 65.5, 53, 5.4, pick('#fff0bd', '#241f2e'));
    line(`M${x + 38} 246V282`, pick('#e2a860', '#6a6078'), 1.3); ellipse(x + 38, 286, 4, 5, pick('#ffd48c', '#7d7390'));
  }

  // ---------- mug ----------
  // One glaze shade: 0 dark to 1 bright. The standard teal keeps its own mix.
  const glazed = (level, on, off) => (glaze ? css(tinted(glaze, pick([1, 1, 1], [.5, .58, .82])).map((v) => v * level)) : pick(on, off));
  function mug() {
    soft(11, () => ellipse(132, 768, 112, 32, 'rgba(6,1,4,.75)'));
    ellipse(148, 757, 91, 35, pick('#4d2a1a', '#241d28')); ellipse(148, 750, 91, 35, pick('#935732', '#4b4252'));
    inside(new Path2D('M57 750a91 35 0 1 0 182 0a91 35 0 1 0 -182 0z'), () => {
      const r = seeded(17);
      for (let i = 0; i < 1500; i++) { const s = .5 + r() * 1.6; ellipse(57 + r() * 182, 715 + r() * 72, s * 1.3, s, r() > .5 ? pick('rgba(80,40,20,.45)', 'rgba(20,16,30,.4)') : pick('rgba(226,160,100,.35)', 'rgba(130,120,150,.25)')); }
      g.fillStyle = linear(60, 0, 240, 0, [[0, 'rgba(10,2,6,.6)'], [.75, 'rgba(10,2,6,0)']]); g.fillRect(50, 700, 200, 100);
    });
    soft(5, () => ellipse(138, 754, 64, 21, 'rgba(8,2,6,.7)'));
    const handle = 'M206 660C258 640 262 718 204 724';
    line(handle, glazed(.2, '#173640', '#18222f'), 17); line(handle, glazed(.55, '#2b5766', '#26394b'), 12);
    line('M212 655C254 642 256 712 210 719', pick('rgba(255,190,120,.6)', 'rgba(140,160,220,.3)'), 2);
    const body = 'M84 634Q86 712 98 746Q148 768 198 746Q211 712 213 634z';
    shape(body, linear(84, 0, 213, 0, [[0, glazed(.17, '#0d1f29', '#131c29')], [.3, glazed(.42, '#22495a', '#273b4d')], [.62, glazed(.64, '#37697a', '#324d61')], [.86, glazed(.88, '#5c8d94', '#2a3f52')], [1, glazed(.5, '#2c5460', '#243748')]]));
    inside(body, () => {
      shape('M80 674Q148 700 218 674V704Q148 731 80 704z', linear(84, 0, 213, 0, glaze ? [[0, .22], [.4, .5], [.85, .88], [1, .52]].map(([t, k]) => [t, css(tinted(stripe, pick([1, 1, 1], [.5, .55, .75])).map((v) => v * k))])
        : pick([[0, '#38383f'], [.5, '#7f7b7c'], [.85, '#c0a994'], [1, '#806e63']], [[0, '#2b2e3c'], [.6, '#6d7086'], [1, '#4a4d62']])));
      const r = seeded(21);
      for (let i = 0; i < 260; i++) { const s = .25 + r() * .45; ellipse(84 + r() * 130, 640 + r() * 120, s, s, r() > .4 ? 'rgba(8,20,28,.35)' : 'rgba(230,240,240,.2)'); }
      g.fillStyle = linear(0, 720, 0, 762, [[0, 'rgba(6,8,14,0)'], [1, 'rgba(6,8,14,.55)']]); g.fillRect(80, 716, 140, 50);
      soft(4, () => line('M192 652Q191 700 184 738', pick('rgba(255,206,150,.55)', 'rgba(150,170,230,.2)'), 7));
      soft(3, () => line('M106 654Q107 700 113 732', glaze ? 'rgba(255,240,225,.13)' : 'rgba(130,170,220,.2)', 6));
    });
    ellipse(148.5, 634, 64.5, 22, linear(84, 0, 213, 0, [[0, glazed(.4, '#234957', '#26384a')], [.6, glazed(.85, '#5a8b95', '#3d566b')], [1, glazed(1.05, '#93aca2', '#4d6a80')]]));
    ellipse(148.5, 635.5, 57, 18, glazed(.24, '#1c2f38', '#141c28')); ellipse(148.5, 640, 53, 14.5, pick('#2a120b', '#120d14'));
    inside(new Path2D('M95.5 640a53 14.5 0 1 0 106 0a53 14.5 0 1 0 -106 0z'), () => {
      g.fillStyle = radial(166, 648, 46, [[0, pick('rgba(150,70,32,.7)', 'rgba(60,60,100,.5)')], [1, 'rgba(120,50,20,0)']]); g.fillRect(90, 620, 120, 40);
      soft(1.5, () => ellipse(172, 640, 13, 3, pick('rgba(255,196,130,.8)', 'rgba(140,150,220,.4)')));
    });
    line('M92 641A64.5 22 0 0 0 205 641', pick('rgba(255,214,160,.5)', 'rgba(150,170,230,.25)'), 1.5);
  }

  // ---------- record player body ----------
  // A low record player: dark top in a thin wood frame, on metal feet, with a
  // clear lid standing open behind it. The record and tonearm are live layers.
  function player() {
    const cx = 560, cy = 575;
    const frame = `M${cx - 238} 366H${cx + 308}Q${cx + 318} 366 ${cx + 319} 375L${cx + 340} 774Q${cx + 340} 784 ${cx + 330} 784H${cx - 258}Q${cx - 268} 784 ${cx - 268} 774L${cx - 249} 375Q${cx - 248} 366 ${cx - 238} 366z`;
    const plate = `M${cx - 235} 370H${cx + 305}Q${cx + 313} 370 ${cx + 314} 378L${cx + 334} 770Q${cx + 334} 777 ${cx + 327} 777H${cx - 255}Q${cx - 262} 777 ${cx - 262} 770L${cx - 244} 378Q${cx - 243} 370 ${cx - 235} 370z`;
    const front = `M${cx - 268} 774Q${cx - 268} 784 ${cx - 258} 784H${cx + 330}Q${cx + 340} 784 ${cx + 340} 774L${cx + 339} 812Q${cx + 338} 821 ${cx + 329} 821H${cx - 257}Q${cx - 266} 821 ${cx - 267} 812z`;
    const edge = (alpha) => pick(`rgba(255,186,106,${alpha})`, `rgba(150,150,210,${alpha * .45})`);
    soft(26, () => shape(`M${cx - 330} 420H${cx + 312}L${cx + 348} 856H${cx - 330}z`, 'rgba(8,1,4,.72)'));
    soft(7, () => shape(`M${cx - 276} 800H${cx + 344}V842H${cx - 276}z`, 'rgba(4,0,2,.9)'));

    // brushed metal, seen from the side
    const steel = (x0, x1, k = 1) => linear(x0, 0, x1, 0, [[0, 50], [.22, 120], [.4, 214], [.55, 150], [.8, 92], [1, 40]]
      .map(([t, v]) => [t, css(pick([v, v * .8, v * .66], [v * .42, v * .42, v * .56]).map((c) => c * k))]));

    // feet
    for (const [x, w] of [[cx - 222, 37], [cx + 294, 37]]) {
      soft(4, () => ellipse(x - 5, 843, w + 5, 8, 'rgba(4,0,2,.8)'));
      ellipse(x, 837, w, 8, steel(x - w, x + w, .5)); g.fillStyle = steel(x - w, x + w, .62); g.fillRect(x - w, 829, w * 2, 8);
      ellipse(x, 829, w, 8, steel(x - w, x + w, .95)); g.fillStyle = steel(x - w + 6, x + w - 6, .4); g.fillRect(x - w + 6, 815, w * 2 - 12, 13);
      line(`M${x - w + 2} 832Q${x} 844 ${x + w - 2} 832`, edge(.5), 1);
    }

    const wood = (x, y, stretch) => {
      const warp = fbm(x * .004, y * .016 * stretch) * 46;
      const ring = .5 + .5 * Math.sin((y * stretch + warp) * .5);
      return .8 + .14 * noise(x * .012, y * .8 * stretch) + .12 * noise(x * .07, y * 2.6 * stretch) - .13 * ring;
    };
    shape(frame, linear(cx - 268, 0, cx + 340, 0, [[0, css(tinted(pick([206, 112, 54], [58, 42, 48]), woodTint))], [.5, css(tinted(pick([122, 60, 32], [44, 30, 36]), woodTint))], [1, css(tinted(pick([232, 132, 64], [54, 40, 50]), woodTint))]]));
    inside(front, () => pixels(cx - 272, 766, 616, 60, (x, y) => {
      const t = wood(x, y + 400, 1.3) * (1 - .5 * smooth(796, 821, y));
      if (!lit) return tinted([80 * t * .46, 45 * t * .48, 34 * t * .8], woodTint);
      const gloss = (.5 * bell(x, 846, 60) + .34 * bell(x, 318, 50)) * (.4 + .8 * noise(x * .05, y));
      return tinted([128 * t * (1 + gloss * 2), 60 * t * (1 + gloss * 2), 33 * t * (1 + gloss)], woodTint);
    }));
    // the dark top: fine brushed grain, warm where it catches the lamp
    inside(plate, () => pixels(cx - 266, 368, 604, 412, (x, y) => {
      const grain = .86 + .2 * noise(x * .03, y * 1.7) + .08 * noise(x * .4, y * 2.4);
      if (!lit) { const l = grain * (.9 + .3 * bell(x, 600, 300) * smooth(700, 370, y)); return [25 * l, 21 * l, 30 * l]; }
      const f = Math.exp(-Math.hypot(x - 1130, (y - 330) * .8) / 460);
      const gloss = (.5 * bell(x + (y - 366) * .12, 356, 40) * smooth(520, 372, y) + .34 * bell(x, 842, 34) * smooth(560, 780, y) + .2 * bell(x, 800, 70) * smooth(460, 372, y)) * (.4 + .8 * noise(x * .05, y * 1.3));
      return [(46 + 46 * f) * grain + 190 * gloss, (32 + 25 * f) * grain + 106 * gloss, (28 + 14 * f) * grain + 48 * gloss];
    }));
    line(plate, 'rgba(8,2,2,.6)', 1.2);
    soft(.6, () => line(`M${cx - 263} 780Q${cx - 261} 785 ${cx - 254} 785H${cx + 326}Q${cx + 334} 785 ${cx + 337} 778`, edge(.85), 1.8));
    line(`M${cx - 249} 378L${cx - 267} 772`, edge(.7), 1.4); line(`M${cx + 319} 378L${cx + 339} 772`, edge(.8), 1.5); line(`M${cx - 236} 367H${cx + 306}`, edge(.7), 1.3);

    // the clear lid, open: a shallow tray standing on its hinges
    const outer = `M${cx - 271} 244L${cx + 349} 244L${cx + 307} 366H${cx - 238}z`;
    inside(outer, () => {
      g.fillStyle = linear(0, 244, 0, 366, [[0, pick('rgba(255,190,130,.13)', 'rgba(150,160,230,.09)')], [.36, pick('rgba(70,30,20,.20)', 'rgba(20,16,40,.2)')], [1, pick('rgba(140,66,34,.26)', 'rgba(40,34,70,.22)')]]);
      g.fillRect(cx - 280, 240, 645, 130);
      g.globalCompositeOperation = 'lighter';
      for (const [x, w, k] of [[cx - 158, 22, .3], [cx - 122, 8, .2], [cx + 168, 15, .4], [cx + 232, 40, .16]]) {
        const c = (alpha) => pick(`rgba(255,160,84,${alpha})`, `rgba(130,140,220,${alpha * .35})`);
        g.fillStyle = linear(x - w, 0, x + w, 0, [[0, c(0)], [.5, c(k)], [1, c(0)]]); g.fillRect(x - w, 244, w * 2, 122);
      }
    });
    // its folded rim and side walls
    line(`M${cx - 268} 286H${cx + 346}M${cx - 271} 244L${cx - 268} 286L${cx - 238} 366M${cx + 349} 244L${cx + 346} 286L${cx + 307} 366`, edge(.62), 1.6);
    line(`M${cx - 247} 289L${cx - 226} 366M${cx + 325} 289L${cx + 295} 366M${cx - 244} 326H${cx + 322}`, edge(.24), 1.1);
    line(`M${cx - 271} 244H${cx + 349}`, edge(.95), 2.6); line(`M${cx - 269} 247.500H${cx + 347}`, 'rgba(30,8,6,.45)', 1.2);
    soft(1.2, () => line(`M${cx - 200} 244H${cx - 110}M${cx + 120} 244H${cx + 250}`, pick('rgba(255,232,190,.9)', 'rgba(180,185,240,.35)'), 2));

    // hinges
    for (const x of [cx - 190, cx + 196]) {
      soft(3, () => { g.fillStyle = 'rgba(4,0,2,.7)'; g.fillRect(x - 24, 358, 46, 20); });
      g.fillStyle = linear(0, 352, 0, 374, [[0, pick('#4a3a36', '#25222e')], [.3, '#1c1518'], [1, '#0b080b']]); g.beginPath(); g.roundRect(x - 21, 352, 42, 21, 3); g.fill();
      line(`M${x - 18} 353.500H${x + 18}`, edge(.6), 1.1); line(`M${x - 20} 363H${x + 20}`, 'rgba(0,0,0,.6)', 1);
    }

    // metal platter, with a visible side
    const rx = 235, ry = 235 * .85;
    soft(9, () => ellipse(cx - 7, cy + 15, rx + 2, ry + 3, 'rgba(6,1,2,.8)'));
    const metal = (y0, dark) => {
      const q = g.createConicGradient(-.6, cx, y0);
      const tones = lit ? [[.0, 236], [.09, 150], [.2, 214], [.3, 120], [.42, 92], [.55, 190], [.63, 246], [.72, 130], [.84, 176], [.93, 110], [1, 236]]
        : [[0, 92], [.2, 70], [.42, 48], [.63, 104], [.84, 70], [1, 92]];
      for (const [t, v] of tones) q.addColorStop(t, css(pick([v, v * .8, v * .64], [v * .9, v * .92, v * 1.2]).map((c) => c * dark)));
      return q;
    };
    for (let i = 9; i > 0; i--) ellipse(cx, cy + i, rx, ry, metal(cy + i, .42 + (i % 3) * .06));
    ellipse(cx, cy, rx, ry, metal(cy, 1)); ellipse(cx, cy, rx - 6, ry - 5, '#120e13');

    // speed knob, its marks and a small light
    const kx = cx - 220, ky = 727;
    soft(5, () => ellipse(kx - 6, ky + 15, 21, 13, 'rgba(2,0,0,.85)'));
    ellipse(kx, ky + 13, 18, 14, steel(kx - 18, kx + 18, .6)); g.fillStyle = steel(kx - 18, kx + 18, .95); g.fillRect(kx - 18, ky, 36, 13);
    for (let i = -16; i <= 16; i += 3) line(`M${kx + i} ${ky + 6}v${8 + Math.sqrt(324 - i * i) * .55}`, 'rgba(20,6,2,.28)', .8);
    ellipse(kx, ky, 18, 14.5, linear(kx - 16, ky - 12, kx + 16, ky + 12, pick([[0, '#a97c58'], [.45, '#ffe6bf'], [.6, '#d9a878'], [1, '#7a5136']], [[0, '#3c3a4c'], [.5, '#7b7990'], [1, '#2d2a38']])));
    line(`M${kx + 5} ${ky - 5}L${kx + 13} ${ky - 10}`, 'rgba(40,14,6,.75)', 1.8);
    g.fillStyle = edge(.8); g.font = '600 10.5px "Segoe UI", sans-serif'; g.textBaseline = 'middle'; g.fillText('33', kx + 38, ky + 24); g.fillText('45', kx + 56, ky + 24);
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = radial(kx + 30, ky + 24, 11, [[0, 'rgba(255,96,30,.7)'], [1, 'rgba(255,80,20,0)']]); g.fillRect(kx + 18, ky + 12, 24, 24); g.restore();
    ellipse(kx + 30, ky + 24, 2.6, 2.2, '#ffb070');
  }

  wall();
  if (fireside) fireplace();
  else { if (snowy) snowyView(); else rainyView(); windowFrame(); curtains(); }
  shelf(-350, 176, 260, 11); shelf(-900, 176, 270, 5); shelf(2280, 176, 280, 31);
  if (decor.rightWall !== 'pictures') bookcase(); else shelf(1720, 176, 280, 23);
  pictures();
  table(); lamp(); plant(); player(); mug();

  // darker corners, to hold the eye in the middle
  g.fillStyle = radial(860, 460, 1500, [[.48, 'rgba(10,3,14,0)'], [1, 'rgba(10,3,14,.55)']]);
  g.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
  return canvas;
}
