// The tonearm, drawn as SVG because it moves. The rest of the room is painted
// ahead of time by tools/paint-room.mjs.

const TUBE = 'M60 80V262q0 24 -12 44';

const arm = `
  <rect x="52" y="44" width="16" height="30" fill="#2b262b"/>
  <rect x="45" y="18" width="30" height="34" rx="5" fill="url(#arm-weight)"/>
  <path d="M46 26h28M46 32h28" stroke="#000" stroke-opacity=".5" stroke-width="1.4"/>
  <path d="${TUBE}" fill="none" stroke="#3d2c28" stroke-width="10.5" stroke-linecap="round"/>
  <path d="${TUBE}" fill="none" stroke="url(#arm-tube)" stroke-width="8.5" stroke-linecap="round"/>
  <path d="M58 84V262q0 23 -12 42" fill="none" stroke="#fff6e6" stroke-opacity=".85" stroke-width="1.8"/>
  <g transform="rotate(27 46 306)">
    <rect x="39" y="296" width="14" height="11" fill="#b9a89c"/>
    <rect x="34" y="304" width="25" height="44" rx="3.5" fill="url(#arm-head)"/>
    <path d="M57 307v38" stroke="#ffc98a" stroke-opacity=".55" stroke-width="1.3"/>
    <path d="M38 341h17l-3 12h-11z" fill="#8a5a2c"/><path d="M46.500 352v6" stroke="#ffd9a0" stroke-width="1.6"/>
  </g>`;

const shadow = `
  <rect x="45" y="18" width="30" height="34" rx="5"/>
  <path d="${TUBE}" fill="none" stroke="#080204" stroke-width="10" stroke-linecap="round"/>
  <rect x="34" y="304" width="25" height="48" rx="3.500" transform="rotate(27 46 306)"/>`;

/** The tonearm turns around the point (60, 80) in this drawing. */
export function armArt() {
  return `<svg width="120" height="380" viewBox="0 0 120 380" aria-hidden="true">
    <defs>
      <linearGradient id="arm-tube" gradientUnits="userSpaceOnUse" x1="55" y1="0" x2="65" y2="0"><stop offset="0" stop-color="#8d827e"/><stop offset=".4" stop-color="#f3e6d8"/><stop offset="1" stop-color="#6e5a52"/></linearGradient>
      <linearGradient id="arm-weight"><stop offset="0" stop-color="#0e0c10"/><stop offset=".55" stop-color="#4d444a"/><stop offset=".75" stop-color="#8f7a6c"/><stop offset="1" stop-color="#1b161a"/></linearGradient>
      <linearGradient id="arm-head"><stop offset="0" stop-color="#0c0a0e"/><stop offset=".7" stop-color="#3a3238"/><stop offset="1" stop-color="#1a1519"/></linearGradient>
      <radialGradient id="arm-base" cx=".62" cy=".36"><stop offset="0" stop-color="#4f464c"/><stop offset=".7" stop-color="#1d191f"/><stop offset="1" stop-color="#0d0b0f"/></radialGradient>
      <radialGradient id="arm-cap" cx=".64" cy=".32"><stop offset="0" stop-color="#fffaf0"/><stop offset=".35" stop-color="#d9ccc0"/><stop offset=".8" stop-color="#8b7d76"/><stop offset="1" stop-color="#5d504c"/></radialGradient>
      <filter id="arm-blur" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    <ellipse cx="52" cy="92" rx="42" ry="41" fill="#0c0204" opacity=".55" filter="url(#arm-blur)"/>
    <circle cx="60" cy="83" r="38" fill="#6b5a50"/><circle cx="60" cy="80" r="38" fill="#d4c2b2"/><circle cx="60" cy="80" r="35.500" fill="url(#arm-base)"/>
    <g class="cast"><g class="turn" style="transform-origin:60px 80px"><g filter="url(#arm-blur)" fill="#080204">${shadow}</g></g></g>
    <g class="lift"><g class="turn" style="transform-origin:60px 80px">${arm}</g>
      <circle cx="60" cy="82" r="21" fill="#4a3f3d"/><circle cx="60" cy="80" r="20.500" fill="url(#arm-cap)"/>
      <circle cx="60" cy="80" r="8" fill="none" stroke="#5d504c" stroke-opacity=".6"/><circle cx="66" cy="73" r="4" fill="#fff" opacity=".85"/></g>
  </svg>`;
}
