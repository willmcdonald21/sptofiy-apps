// Developer tool: takes the small pictures of the back walls shown in Decorate
// (public/scenes/small-*.webp) from the room itself. Run it after changing a scene.

import { writeFileSync } from 'node:fs';
import { makeServer } from '../server.mjs';
import { BACK_WALL } from '../public/js/paint.js';
import { openBrowser, sleep } from './browser.mjs';

const server = makeServer({ clientId: async () => '' });
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const url = `http://127.0.0.1:${server.address().port}/?demo=1`;

async function picture(view) {
  const { js, send, close } = await openBrowser({ width: 1600, height: 900 });
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    await sleep(2500);
    await js(`document.querySelector('[data-choice=view-${view}]').click()`);
    for (let i = 0; i < 400 && await js('document.body.dataset.view') !== view; i++) await sleep(100);
    await js(`document.body.classList.add('quiet', 'still')`);
    await sleep(3000);
    if (await js('document.body.dataset.view') !== view) throw new Error(`${view} did not appear`);
    // the wall above the record player's lid
    const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 86, clip: { x: 336, y: 8, width: 608, height: 232, scale: .5 } });
    writeFileSync(new URL(`../public/scenes/small-${view}.webp`, import.meta.url), Buffer.from(result.data, 'base64'));
    console.log(`small-${view}.webp`);
  } finally { await close(); }
}
try { await Promise.all(Object.keys(BACK_WALL).map(picture)); } finally { server.closeAllConnections(); server.close(); }
