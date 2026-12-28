// Paints one version of the room in the background, so the record never stutters.

import { paint } from './paint.js';

onmessage = async ({ data }) => {
  const blob = await paint(data).convertToBlob({ type: 'image/webp', quality: .9 });
  const reader = new FileReader();
  reader.onload = () => postMessage(reader.result);
  reader.readAsDataURL(blob);
};
