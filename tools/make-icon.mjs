// Developer tool: makes vinyl-room.ico, the picture for the desktop shortcut,
// from tools/art/icon.svg.

import { readFileSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';

const SIZES = [256, 128, 64, 48, 32, 24, 16];
const svg = readFileSync(new URL('./art/icon.svg', import.meta.url)).toString('base64');
const browser = await openBrowser({ width: 400, height: 300 });
let pictures;
try {
  pictures = await browser.js(`(async () => {
    const image = new Image();
    image.src = 'data:image/svg+xml;base64,${svg}';
    await image.decode();
    return ${JSON.stringify(SIZES)}.map((size) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      canvas.getContext('2d').drawImage(image, 0, 0, size, size);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  })()`);
} finally { await browser.close(); }

const pngs = pictures.map((data) => Buffer.from(data, 'base64'));
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(pngs.length, 4);
let offset = head.length;
pngs.forEach((png, i) => {
  const at = 6 + 16 * i;
  head[at] = head[at + 1] = SIZES[i] % 256; // 0 means 256
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(png.length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
writeFileSync(new URL('../vinyl-room.ico', import.meta.url), Buffer.concat([head, ...pngs]));
console.log(`vinyl-room.ico: ${(offset / 1000).toFixed(0)} KB`);
