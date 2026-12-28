// The tonearm, drawn as SVG because it moves. The rest of the room is painted
// ahead of time by tools/paint-room.mjs.

const TUBE = 'M60 80V262q0 24 -12 44';

const arm = `
  <rect x="54" y="30" width="12" height="46" fill="url(#arm-tube)"/>
  <rect x="43" y="6" width="34" height="33" rx="4" fill="url(#arm-weight)"/>
  <path d="M43.500 13h33M43.500 17h33M43.500 21h33" stroke="#000" stroke-opacity=".5" stroke-width="1.5"/>
  <rect x="47" y="40" width="26" height="10" rx="2" fill="url(#arm-weight)"/>
  <path d="M52 45h16" stroke="#ffd9a0" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="1.500 2.5"/>
  <path d="${TUBE}" fill="none" stroke="#3d2c28" stroke-width="11" stroke-linecap="round"/>
  <path d="${TUBE}" fill="none" stroke="url(#arm-tube)" stroke-width="9" stroke-linecap="round"/>
  <path d="M58 104V262q0 23 -12 42" fill="none" stroke="#fff6e6" stroke-opacity=".85" stroke-width="1.8"/>
  <g transform="rotate(27 46 306)">
    <rect x="38" y="292" width="16" height="8" rx="1.5" fill="#4b4044"/><rect x="39.5" y="299" width="13" height="8" fill="#b9a89c"/>
    <path d="M34 306h25l1 30-4 10H37l-4-10z" fill="url(#arm-head)"/>
    <path d="M59 312l10 3 1 9" fill="none" stroke="#8b7d76" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M38 312h16M38 317h16" stroke="#ffd9a0" stroke-opacity=".28" stroke-width="1.2"/><path d="M57.500 309v25" stroke="#ffc98a" stroke-opacity=".55" stroke-width="1.3"/>
    <path d="M37 344h19l-2.500 11h-14z" fill="#a33c22"/><path d="M39 346h15" stroke="#ff9a62" stroke-opacity=".7" stroke-width="1.2"/><path d="M46.500 354v6" stroke="#ffd9a0" stroke-width="1.6"/>
  </g>`;

// The bearing block on top of the arm turns with it.
const bearing = `
  <rect x="42" y="62" width="36" height="38" rx="5" fill="#1a1417"/><rect x="42" y="60" width="36" height="36" rx="5" fill="url(#arm-block)"/>
  <path d="M46 62h28" stroke="#ffe2b4" stroke-opacity=".6" stroke-width="1.3"/>
  <circle cx="60" cy="78" r="9" fill="url(#arm-cap)"/><path d="M55.500 81.500l9-7" stroke="#4a3a34" stroke-width="1.8"/>
  <circle cx="46.5" cy="91" r="1.7" fill="#0d0a0c"/><circle cx="73.5" cy="91" r="1.7" fill="#0d0a0c"/>`;

const shadow = `
  <rect x="43" y="6" width="34" height="44" rx="4"/><rect x="42" y="60" width="36" height="38" rx="5"/>
  <path d="${TUBE}" fill="none" stroke="#080204" stroke-width="10" stroke-linecap="round"/>
  <rect x="34" y="304" width="25" height="50" rx="3.5" transform="rotate(27 46 306)"/>`;

/** The tonearm turns around the point (60, 80) in this drawing. */
export function armArt() {
  return `<svg width="120" height="380" viewBox="0 0 120 380" aria-hidden="true">
    <defs>
      <linearGradient id="arm-tube" gradientUnits="userSpaceOnUse" x1="55" y1="0" x2="65" y2="0"><stop offset="0" stop-color="#8d827e"/><stop offset=".4" stop-color="#f3e6d8"/><stop offset="1" stop-color="#6e5a52"/></linearGradient>
      <linearGradient id="arm-weight"><stop offset="0" stop-color="#0e0c10"/><stop offset=".55" stop-color="#4d444a"/><stop offset=".75" stop-color="#8f7a6c"/><stop offset="1" stop-color="#1b161a"/></linearGradient>
      <linearGradient id="arm-head"><stop offset="0" stop-color="#0c0a0e"/><stop offset=".7" stop-color="#3a3238"/><stop offset="1" stop-color="#1a1519"/></linearGradient>
      <linearGradient id="arm-block" x2=".9" y2="1"><stop offset="0" stop-color="#57484a"/><stop offset=".45" stop-color="#8f7868"/><stop offset=".6" stop-color="#4a3c3d"/><stop offset="1" stop-color="#1f181b"/></linearGradient>
      <radialGradient id="arm-base" cx=".62" cy=".36"><stop offset="0" stop-color="#4f464c"/><stop offset=".7" stop-color="#1d191f"/><stop offset="1" stop-color="#0d0b0f"/></radialGradient>
      <radialGradient id="arm-cap" cx=".64" cy=".32"><stop offset="0" stop-color="#fffaf0"/><stop offset=".35" stop-color="#d9ccc0"/><stop offset=".8" stop-color="#8b7d76"/><stop offset="1" stop-color="#5d504c"/></radialGradient>
      <filter id="arm-blur" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    <ellipse cx="52" cy="92" rx="42" ry="41" fill="#0c0204" opacity=".55" filter="url(#arm-blur)"/>
<rect x="85" y="112" width="7" height="34" rx="3.5" fill="#0c0808" opacity=".6"/><rect x="87" y="106" width="7" height="35" rx="3.5" fill="url(#arm-tube)"/><path d="M78 100h22v14q0 6 -6 6h-10q-6 0 -6 -6z" fill="#2c2427"/>
    <circle cx="60" cy="85" r="39" fill="#0e0a0d"/><circle cx="60" cy="80" r="39" fill="#6f5a4e"/><circle cx="60" cy="80" r="37.5" fill="url(#arm-base)"/><circle cx="60" cy="80" r="29" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="2"/><path d="M34 62a31 31 0 0 1 44 -8" fill="none" stroke="#ffcf96" stroke-opacity=".35" stroke-width="1.4"/>
    <g class="cast"><g class="turn" style="transform-origin:60px 80px"><g filter="url(#arm-blur)" fill="#080204">${shadow}</g></g></g>
    <g class="lift"><g class="turn" style="transform-origin:60px 80px">${arm}${bearing}</g></g>
  </svg>`;
}
