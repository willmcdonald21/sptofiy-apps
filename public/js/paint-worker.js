// Paints one version of the room in the background, so the record never stutters.

import { ART, paint } from './paint.js';

async function picture(view) {
  if (!ART[view]) return null;
  const answer = await fetch(ART[view].src);
  if (!answer.ok) throw new Error(`${ART[view].src} is missing`);
  return createImageBitmap(await answer.blob());
}

onmessage = async ({ data }) => {
  try {
    const canvas = paint({ ...data, art: await picture(data.decor.view) });
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: .9 });
    const reader = new FileReader();
    reader.onload = () => postMessage(reader.result);
    reader.readAsDataURL(blob);
  } catch (error) {
    // Thrown again outside the promise, so the page's onerror hears about it.
    setTimeout(() => { throw error; });
  }
};
