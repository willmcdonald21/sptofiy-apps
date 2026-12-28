// Paints Vinyl Room's background entirely from code, once with the lamp on and
// once with it off. The app fades between the two with the lamp slider.
// The standard room is painted ahead of time by tools/paint-room.mjs. When you
// decorate, the app paints your version with the same code (paint-worker.js).
// Coordinates are the app's 1600x900 scene; the painting runs past its edges.

// Raise this after changing the painting, so saved rooms are painted again.
export const PAINT_VERSION = 2;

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
export const STANDARD = { wall: 'plum', curtains: 'rose', wood: 'walnut', shade: 'cream', mug: 'teal', rightWall: 'both' };

export const AREA = { x: -800, y: -150, w: 3200, h: 1200 };
const TABLE = 345;               // where the table meets the wall
const SHELF = 204;               // the bookcase shelf the frames stand on
const LAMP = { x: 1445, y: 190 };
const GLASS = { x: 304, y: 6, w: 672, h: 262 };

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
      if ((x > behind && x < 1900) || (x > GLASS.x + 4 && x < GLASS.x + GLASS.w - 4 && y > GLASS.y + 4 && y < GLASS.y + GLASS.h - 4)) return near;
      const n = (fbm(x * .012, y * .012) - .5) * 9 + (noise(x * .8, y * .8) - .5) * 3;
      const d = Math.hypot((x - LAMP.x) * .8, y - LAMP.y);
      let c = mix(near, far, smooth(300, -700, x));
      if (lit) {
        c = mix(c, washes[0], Math.exp(-d / 620));
        c = mix(c, washes[1], .85 * Math.exp(-((d / 270) ** 1.5)));
        c = mix(c, washes[2], .72 * Math.exp(-((d / 165) ** 2)));
      } else c = mix(c, night, .5 * bell(x, 640, 520));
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
  function view() {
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
      g.fillStyle = radial(cx, y + h + 18, 105, [[0, 'rgba(120,110,190,.42)'], [1, 'rgba(110,100,180,0)']]);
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
        gloss = .16 * bell(x, 640, 330) * Math.exp(-near * 2.4) * (.4 + .8 * noise(x * .03, y * .9));
      }
      const sheen = lit ? [255, 138, 58] : [110, 120, 210];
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
  function player() {
    const cx = 560, cy = 575;
    const top = `M${cx - 236} 366H${cx + 284}Q${cx + 298} 366 ${cx + 299} 378L${cx + 318} 768Q${cx + 319} 783 ${cx + 304} 783H${cx - 254}Q${cx - 269} 783 ${cx - 268} 768L${cx - 250} 378Q${cx - 249} 366 ${cx - 236} 366z`;
    const front = `M${cx - 269} 764Q${cx - 268} 783 ${cx - 254} 783H${cx + 304}Q${cx + 319} 783 ${cx + 319} 764L${cx + 317} 820Q${cx + 316} 834 ${cx + 302} 834H${cx - 252}Q${cx - 266} 834 ${cx - 267} 820z`;
    soft(26, () => shape(`M${cx - 330} 420H${cx + 290}L${cx + 326} 862H${cx - 330}z`, 'rgba(8,1,4,.72)'));
    soft(7, () => shape(`M${cx - 276} 800H${cx + 322}V846H${cx - 276}z`, 'rgba(4,0,2,.9)'));

    const wood = (x, y, stretch) => {
      const warp = fbm(x * .004, y * .016 * stretch) * 46;
      const ring = .5 + .5 * Math.sin((y * stretch + warp) * .5);
      return .8 + .14 * noise(x * .012, y * .8 * stretch) + .12 * noise(x * .07, y * 2.6 * stretch) - .13 * ring;
    };
    inside(top, () => pixels(cx - 272, 364, 594, 422, (x, y) => {
      const t = wood(x, y, 1);
      if (!lit) return tinted([118 * t * .4, 66 * t * .42, 44 * t * .72], woodTint);
      const f = Math.exp(-Math.hypot(x - 1130, (y - 330) * .8) / 520);
      const grain = .45 + .75 * noise(x * .05, y * 1.3);
      const gloss = (.62 * bell(x + (y - 366) * .12, 356, 46) * smooth(560, 372, y) + .6 * bell(x, 846, 40) * smooth(600, 790, y) + .22 * bell(x, 740, 60) * smooth(660, 790, y)) * grain;
      const l = .72 + .75 * f;
      const w = tinted([166 * t * l, 84 * t * l, 38 * t * l], woodTint);
      return [w[0] + 250 * gloss * .72, w[1] + 158 * gloss * .72, w[2] + 74 * gloss * .72];
    }));
    inside(front, () => pixels(cx - 272, 760, 594, 78, (x, y) => {
      const t = wood(x, y + 400, 1.3) * (1 - .55 * smooth(790, 834, y));
      if (!lit) return tinted([74 * t * .42, 42 * t * .44, 32 * t * .75], woodTint);
      const gloss = .4 * bell(x, 846, 60) * (.4 + .8 * noise(x * .05, y));
      return tinted([112 * t * (1 + gloss * 2), 52 * t * (1 + gloss * 2), 29 * t * (1 + gloss)], woodTint);
    }));
    soft(.7, () => line(`M${cx - 262} 779Q${cx - 260} 784 ${cx - 252} 784H${cx + 302}Q${cx + 312} 784 ${cx + 315} 777`, pick('rgba(255,190,110,.75)', 'rgba(150,150,210,.3)'), 1.8));
    line(`M${cx - 238} 367H${cx + 284}`, pick('rgba(255,206,136,.65)', 'rgba(150,150,210,.3)'), 1.4);
    line(`M${cx + 299} 380L${cx + 318} 766`, pick('rgba(255,196,116,.6)', 'rgba(150,150,210,.2)'), 1.5);

    // metal platter, with a visible side
    const rx = 235, ry = 235 * .85;
    soft(9, () => ellipse(cx - 7, cy + 17, rx + 2, ry + 3, 'rgba(18,4,2,.72)'));
    const metal = (y0, dark) => {
      const q = g.createConicGradient(-.6, cx, y0);
      const tones = lit ? [[.0, 236], [.09, 150], [.2, 214], [.3, 120], [.42, 92], [.55, 190], [.63, 246], [.72, 130], [.84, 176], [.93, 110], [1, 236]]
        : [[0, 92], [.2, 70], [.42, 48], [.63, 104], [.84, 70], [1, 92]];
      for (const [t, v] of tones) q.addColorStop(t, css(pick([v, v * .86, v * .74], [v * .9, v * .92, v * 1.2]).map((c) => c * dark)));
      return q;
    };
    for (let i = 9; i > 0; i--) ellipse(cx, cy + i, rx, ry, metal(cy + i, .42 + (i % 3) * .06));
    ellipse(cx, cy, rx, ry, metal(cy, 1)); ellipse(cx, cy, rx - 6, ry - 5, '#120e13');

    // start button
    soft(3, () => { g.fillStyle = 'rgba(20,4,2,.7)'; g.fillRect(cx + 283, 574, 21, 24); });
    g.fillStyle = '#0d0a0e'; g.beginPath(); g.roundRect(cx + 284, 570, 20, 23, 3); g.fill();
    g.fillStyle = linear(cx + 284, 570, cx + 304, 590, [[0, '#2e272e'], [1, '#17131a']]); g.beginPath(); g.roundRect(cx + 286, 571, 16, 17, 2.5); g.fill();
    line(`M${cx + 287} 571.5h14v15`, pick('rgba(255,190,120,.55)', 'rgba(150,150,210,.25)'), .9);
  }

  wall(); view(); windowFrame(); curtains();
  shelf(-350, 176, 260, 11); shelf(-900, 176, 270, 5); shelf(2280, 176, 280, 31);
  if (decor.rightWall !== 'pictures') bookcase(); else shelf(1720, 176, 280, 23);
  pictures();
  table(); lamp(); plant(); player(); mug();

  // darker corners, to hold the eye in the middle
  g.fillStyle = radial(860, 460, 1500, [[.48, 'rgba(10,3,14,0)'], [1, 'rgba(10,3,14,.55)']]);
  g.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
  return canvas;
}
