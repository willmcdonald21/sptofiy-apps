// Developer tool: repaints the standard room, public/room/lamp-on.webp and
// lamp-off.webp, from public/js/paint.js. Run it after changing the painting,
// and raise PAINT_VERSION there.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.mjs';
import { ART, STANDARD } from '../public/js/paint.js';

const SCALE = 1.6; // one painted pixel per screen pixel at 2560x1440
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
mkdirSync(here('../public/room/'), { recursive: true });
const source = Buffer.from(readFileSync(here('../public/js/paint.js'))).toString('base64');
const art = readFileSync(here(`../public${ART[STANDARD.view].src}`)).toString('base64');

async function save(name, lit) {
  const problems = [];
  const browser = await openBrowser({ width: 800, height: 600, onError: (e) => problems.push(e) });
  try {
    const data = await browser.js(`(async () => {
      try {
        const { paint } = await import('data:text/javascript;base64,${source}');
        const art = await createImageBitmap(await (await fetch('data:image/webp;base64,${art}')).blob());
        const canvas = paint({ scale: ${SCALE}, lit: ${lit}, art });
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality: .9 });
        return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
      } catch (e) { return 'error ' + e.stack; }
    })()`);
    if (!data?.startsWith('data:image/webp')) throw new Error(`${name}: ${data} ${problems}`);
    const bytes = Buffer.from(data.split(',')[1], 'base64');
    writeFileSync(here(`../public/room/${name}.webp`), bytes);
    console.log(`${name}: ${(bytes.length / 1e6).toFixed(2)} MB`);
  } finally { await browser.close(); }
}
await Promise.all([save('lamp-on', true), save('lamp-off', false)]);
