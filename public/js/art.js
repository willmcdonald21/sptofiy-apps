// The room's original artwork, as SVG text. Drawn on a 1600x900 canvas; shapes
// run from -1700 to 3300 so ultrawide screens never reach an edge.

// Repeatable "random" numbers, so the wood grain is the same every time.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const WINDOW = { x: 300, y: 26, w: 680, h: 246 };

function city() {
  const r = seeded(77);
  const colors = ['#ffc47d', '#ff9a6b', '#ffe0ac', '#8fc3d8', '#e58aa0', '#b9a6e8'];
  let buildings = '';
  for (let x = 290; x < 990;) {
    const w = 38 + r() * 62;
    const h = 60 + r() * 120;
    buildings += `<rect x="${x}" y="${274 - h}" width="${w}" height="${h}" fill="${r() > .5 ? '#1d2445' : '#262b52'}"/>`;
    x += w - 2;
  }
  let lights = '';
  for (let i = 0; i < 64; i++) {
    const y = 120 + r() * 150;
    lights += `<circle cx="${300 + r() * 680}" cy="${y}" r="${3 + r() * 10}" fill="${colors[Math.floor(r() * 6)]}" opacity="${.2 + r() * .45}"/>`;
  }
  return `<g filter="url(#soft4)">${buildings}</g><g filter="url(#soft2)">${lights}</g>`;
}

function fairyLights() {
  let out = '';
  for (let x = -1700; x < 3300; x += 250) {
    out += `<path d="M${x} -4q125 44 250 0" fill="none" stroke="#1c1424" stroke-width="2"/>`;
    for (const [t, drop] of [[.18, 9], [.5, 18], [.82, 9]]) {
      const cx = x + 250 * t;
      out += `<circle cx="${cx}" cy="${drop + 5}" r="13" fill="url(#bulb)"/><circle cx="${cx}" cy="${drop + 5}" r="3.4" fill="#ffe3b0"/>`;
    }
  }
  return out;
}

function books(x, y, seed, count) {
  const r = seeded(seed);
  const colors = ['#8d4a44', '#3f5f66', '#c08a4e', '#5d4a72', '#6f7d55', '#a8624a', '#d0b48a'];
  let out = '';
  for (let i = 0; i < count; i++) {
    const w = 14 + r() * 14;
    const h = 62 + r() * 34;
    const c = colors[Math.floor(r() * colors.length)];
    out += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="2" fill="${c}"/><rect x="${x + 3}" y="${y - h + 10}" width="${w - 6}" height="4" fill="#f0dcb8" opacity=".5"/>`;
    x += w + 1.5;
  }
  return out;
}

const shelf = (x, y, w) => `
  <rect x="${x}" y="${y + 12}" width="${w}" height="16" fill="#120b1a" opacity=".4"/>
  <rect x="${x}" y="${y}" width="${w}" height="13" rx="2" fill="#7a4a34"/>
  <rect x="${x}" y="${y}" width="${w}" height="3" fill="#a96f4c"/>`;

const picture = (x, y, w, h, art) => `
  <rect x="${x - 6}" y="${y + 8}" width="${w}" height="${h}" fill="#120b1a" opacity=".4"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#8b5a3c"/>
  <svg x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" viewBox="0 0 100 130" preserveAspectRatio="xMidYMid slice">${art}</svg>`;

export function backArt() {
  const { x, y, w, h } = WINDOW;
  return `<svg viewBox="0 0 1600 900" aria-hidden="true">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2c49"/><stop offset="1" stop-color="#5b4056"/></linearGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141a38"/><stop offset=".6" stop-color="#2f3563"/><stop offset="1" stop-color="#6b4f78"/></linearGradient>
    <radialGradient id="bulb"><stop offset="0" stop-color="#ffcf87" stop-opacity=".7"/><stop offset="1" stop-color="#ffcf87" stop-opacity="0"/></radialGradient>
    <filter id="soft4"><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="soft2" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <clipPath id="pane"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>
  </defs>
  <rect x="-1700" y="-1000" width="5000" height="1400" fill="url(#wall)"/>
  <g clip-path="url(#pane)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sky)"/>
    <circle cx="850" cy="82" r="24" fill="#f1e2c4" opacity=".55" filter="url(#soft4)"/>
    ${city()}
  </g></svg>`;
}

function table() {
  const r = seeded(4242);
  let grain = '';
  for (let i = 0; i < 90; i++) {
    const y = 345 + Math.pow(r(), .8) * 1050;
    const x = -1700 + r() * 4600;
    const len = 200 + r() * 700;
    const bend = (r() - .5) * 16;
    grain += `<path d="M${x} ${y}q${len / 2} ${bend} ${len} 0" stroke="${r() > .4 ? '#4b2618' : '#c98a5c'}" opacity="${.12 + r() * .2}" stroke-width="${1 + r() * 2.2}"/>`;
  }
  let seams = '';
  for (const y of [418, 530, 672, 846, 1060, 1320]) {
    seams += `<path d="M-1700 ${y}H3300" stroke="#3a1c12" opacity=".55" stroke-width="3"/><path d="M-1700 ${y + 3}H3300" stroke="#d29a6c" opacity=".2" stroke-width="1.5"/>`;
  }
  return `<rect x="-1700" y="318" width="5000" height="14" fill="#150c18" opacity=".5"/>
    <rect x="-1700" y="330" width="5000" height="1600" fill="url(#wood)"/>
    <rect x="-1700" y="330" width="5000" height="5" fill="#cf946a" opacity=".6"/>
    <g fill="none" stroke-linecap="round">${grain}${seams}</g>`;
}

function windowFrame() {
  const { x, y, w, h } = WINDOW;
  const third = w / 3;
  return `<g fill="none" stroke="#6e4635" stroke-width="16"><rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="3"/></g>
    <g fill="#6e4635"><rect x="${x + third - 5}" y="${y}" width="10" height="${h}"/><rect x="${x + 2 * third - 5}" y="${y}" width="10" height="${h}"/></g>
    <g fill="#a87251" opacity=".65"><rect x="${x + third + 3}" y="${y}" width="2" height="${h}"/><rect x="${x + 2 * third + 3}" y="${y}" width="2" height="${h}"/><rect x="${x}" y="${y + h}" width="${w}" height="2"/></g>
    <rect x="${x - 34}" y="${y + h + 8}" width="${w + 68}" height="15" rx="3" fill="#8b5a42"/>
    <rect x="${x - 34}" y="${y + h + 8}" width="${w + 68}" height="3" fill="#c08a64"/>
    <path d="M250 8h${w + 100}" stroke="#2a1b26" stroke-width="7" stroke-linecap="round"/>
    <path d="M254 8q-6 150-20 290q36 10 62 0q22-130 34-290z" fill="#7d4a55"/><path d="M272 10q-4 150-16 290M298 10q-4 150-18 290" stroke="#5c3444" stroke-width="5" fill="none"/>
    <path d="M1026 8q6 150 20 290q-36 10-62 0q-22-130-34-290z" fill="#7d4a55"/><path d="M1008 10q4 150 16 290M982 10q4 150 18 290" stroke="#5c3444" stroke-width="5" fill="none"/>`;
}

function plant() {
  // [tip x, tip y, bend x, bend y, width, colour]
  const leaves = [
    [20, 170, 70, 210, 24, '#2f5a4b'], [252, 178, 200, 200, 24, '#2f5a4b'], [66, 84, 100, 170, 27, '#3a6b55'],
    [214, 74, 178, 160, 27, '#3a6b55'], [140, 40, 132, 150, 28, '#2f5a4b'], [30, 254, 80, 250, 21, '#4c8264'],
    [240, 258, 196, 250, 21, '#4c8264'], [100, 130, 122, 200, 25, '#5a9270'], [184, 138, 160, 200, 25, '#5a9270'],
  ];
  const drawn = leaves.map(([tx, ty, bx, by, w, c]) => `
    <path d="M140 312Q${bx - w} ${by} ${tx} ${ty}Q${bx + w} ${by} 140 312z" fill="${c}"/>
    <path d="M140 312Q${bx} ${by} ${tx} ${ty}" stroke="#9cc49b" stroke-width="1.6" opacity=".45" fill="none"/>`).join('');
  return `<ellipse cx="124" cy="404" rx="78" ry="17" fill="#1a0a0c" opacity=".5"/>${drawn}
    <path d="M88 312h104l-13 84q-39 15-78 0z" fill="url(#clay)"/><ellipse cx="140" cy="312" rx="56" ry="11" fill="#d98a62"/><ellipse cx="140" cy="312" rx="46" ry="7.5" fill="#3a2320"/>`;
}

function mug() {
  return `<ellipse cx="146" cy="775" rx="96" ry="36" fill="#1a0a0c" opacity=".42"/>
    <ellipse cx="156" cy="766" rx="86" ry="38" fill="#9a6a4a"/><ellipse cx="156" cy="763" rx="86" ry="38" fill="#c29468"/><ellipse cx="156" cy="763" rx="70" ry="30" fill="none" stroke="#a67850" stroke-width="3"/>
    <path d="M208 686q46-4 40 32t-50 32" fill="none" stroke="#5f8a8d" stroke-width="13"/>
    <path d="M100 666q0 72 14 96q42 20 84 0q14-24 14-96z" fill="url(#mugg)"/>
    <path d="M103 706q53 26 106 0l-1 13q-52 26-104 0z" fill="#f0dcb8" opacity=".8"/>
    <ellipse cx="156" cy="666" rx="56" ry="22" fill="#94bcb9"/><ellipse cx="156" cy="667" rx="48" ry="17.5" fill="#3b1f18"/><ellipse cx="166" cy="670" rx="30" ry="8" fill="#6b3d2a"/>`;
}

function lamp() {
  return `<ellipse cx="1424" cy="350" rx="66" ry="10" fill="#1a0a0c" opacity=".45"/>
    <ellipse cx="1440" cy="345" rx="50" ry="10" fill="#6d4630"/><ellipse cx="1440" cy="342" rx="50" ry="10" fill="#c98d52"/>
    <path d="M1432 342q-26-32-4-62q8-12 6-52h12q-2 40 6 52q22 30-4 62z" fill="url(#brass)"/>
    <path d="M1378 90h124l46 140q-108 26-216 0z" fill="url(#lampshade)"/><path d="M1332 230q108 26 216 0" stroke="#fff0c8" stroke-width="4" fill="none" opacity=".8"/>
    <ellipse cx="1440" cy="90" rx="62" ry="9" fill="#ffe2a6"/>
    <g stroke="#d88b45" opacity=".3" stroke-width="2"><path d="M1409 98l-28 141M1440 99v147M1471 98l28 141"/></g>`;
}

export function frontArt() {
  return `<svg viewBox="0 0 1600 900" aria-hidden="true">
  <defs>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4830"/><stop offset=".35" stop-color="#8d5538"/><stop offset="1" stop-color="#5d3322"/></linearGradient>
    <linearGradient id="clay"><stop offset="0" stop-color="#8f4c38"/><stop offset="1" stop-color="#d07e58"/></linearGradient>
    <linearGradient id="mugg"><stop offset="0" stop-color="#3f6469"/><stop offset="1" stop-color="#7fb0ae"/></linearGradient>
    <linearGradient id="brass"><stop offset="0" stop-color="#8a5a34"/><stop offset=".6" stop-color="#e8b46c"/><stop offset="1" stop-color="#a86f3e"/></linearGradient>
    <linearGradient id="lampshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3b566"/><stop offset=".65" stop-color="#ffd994"/><stop offset="1" stop-color="#fff0c4"/></linearGradient>
    <radialGradient id="bulb2"><stop offset="0" stop-color="#ffcf87" stop-opacity=".7"/><stop offset="1" stop-color="#ffcf87" stop-opacity="0"/></radialGradient>
  </defs>
  ${table()}
  ${windowFrame()}
  ${fairyLights().replaceAll('#bulb', '#bulb2')}
  ${picture(1100, 72, 104, 134, '<rect width="100" height="130" fill="#e6c99c"/><circle cx="62" cy="42" r="20" fill="#d9714e"/><path d="M0 90q28-30 52-6t48-10v56H0z" fill="#54706a"/><path d="M0 108q40-20 100 4v18H0z" fill="#33484f"/>')}
  ${picture(1224, 118, 74, 92, '<rect width="100" height="130" fill="#3c4a68"/><path d="M50 112V50M50 84q-26-4-28-28q26 2 28 28M50 70q22-6 24-30q-24 6-24 30" stroke="#d9c79c" stroke-width="5" fill="#8fae8d"/>')}
  ${shelf(-330, 190, 260)}${books(-318, 190, 11, 8)}${shelf(-900, 190, 300)}${books(-870, 190, 5, 10)}
  ${shelf(1690, 190, 280)}${books(1750, 190, 23, 9)}${shelf(2250, 190, 300)}${books(2270, 190, 31, 10)}
  ${picture(-520, 70, 120, 150, '<rect width="100" height="130" fill="#294457"/><circle cx="34" cy="36" r="15" fill="#f0dcb0"/><path d="M0 96l30-34 24 22 20-26 26 36v36H0z" fill="#8f5a5e"/>')}
  ${picture(2060, 70, 120, 150, '<rect width="100" height="130" fill="#cfa779"/><path d="M50 18c34 26 34 70 0 96c-34-26-34-70 0-96z" fill="#4f6d5b"/>')}
  ${plant()}
  ${lamp()}
  ${mug()}
  </svg>`;
}

const armShape = `
  <path d="M60 80V282q0 22-9 40" fill="none" stroke-width="8" stroke-linecap="round" stroke="var(--c, #d9d0c8)"/>
  <path d="M42 316l19 7-10 33q-10 4-19-3z" fill="var(--h, #2b2530)"/>
  <rect x="48" y="28" width="24" height="34" rx="5" fill="var(--h, #4b424d)"/>
  <path d="M60 60v20" stroke-width="8" stroke="var(--c, #d9d0c8)"/>`;

/** The tonearm turns around the point (60, 80) in this drawing. */
export function armArt() {
  return `<svg width="120" height="380" viewBox="0 0 120 380" aria-hidden="true">
    <circle cx="54" cy="88" r="35" fill="#1c0a08" opacity=".4"/>
    <circle cx="60" cy="80" r="33" fill="#5d545c"/><circle cx="60" cy="80" r="33" fill="none" stroke="#a89c98" stroke-width="2"/>
    <rect x="70" y="250" width="16" height="22" rx="4" fill="#3a323b"/>
    <g class="cast"><g class="turn" style="transform-origin:60px 80px;--c:#120608;--h:#120608">${armShape}</g></g>
    <g class="lift"><g class="turn" style="transform-origin:60px 80px">${armShape}
      <path d="M58 82V280" stroke="#fff" stroke-width="1.8" opacity=".65"/></g>
      <circle cx="60" cy="80" r="17" fill="#cbbfb6"/><circle cx="64" cy="75" r="7" fill="#fff4e2" opacity=".75"/></g>
  </svg>`;
}
