/**
 * Map pin language.
 *
 * Every asset type gets its own glyph and colour so a pole is distinguishable
 * from a toilet at a glance, and each pin states how precise its fix was. The
 * accuracy ring makes an approximate tag *look* approximate instead of
 * pretending to be exact.
 */

export const ASSET_TYPE_META = {
  ELECTRICAL_POLE: { glyph: '⚡', color: '#f59e0b', label: 'Electrical pole' },
  STREET_LIGHT:    { glyph: '💡', color: '#eab308', label: 'Street light' },
  TRANSFORMER:     { glyph: '🔌', color: '#dc2626', label: 'Transformer' },
  WATER_TANK:      { glyph: '🚰', color: '#0891b2', label: 'Water tank' },
  WATER_PUMP:      { glyph: '⛽', color: '#0ea5e9', label: 'Water pump' },
  TOILET:          { glyph: '🚻', color: '#7c3aed', label: 'Toilet' },
  WASHROOM:        { glyph: '🚿', color: '#8b5cf6', label: 'Washroom' },
  SIGN_BOARD:      { glyph: '🪧', color: '#65a30d', label: 'Sign board' },
  GATE:            { glyph: '🚪', color: '#78716c', label: 'Gate' },
  TOWER:           { glyph: '📡', color: '#475569', label: 'Tower' },
  MEDICAL_CENTRE:  { glyph: '⚕️', color: '#e11d48', label: 'Medical centre' },
  HOSPITAL:        { glyph: '🏥', color: '#dc2626', label: 'Hospital' },
  POLICE_STATION:  { glyph: '👮', color: '#1d4ed8', label: 'Police station' },
  PARKING:         { glyph: '🅿️', color: '#0284c7', label: 'Parking' },
  GHAT:            { glyph: '🛕', color: '#b45309', label: 'Ghat' },
  SHELTER:         { glyph: '🏠', color: '#16a34a', label: 'Shelter' },
  FIRE_STATION:    { glyph: '🚒', color: '#b91c1c', label: 'Fire station' },
  DRINKING_WATER:  { glyph: '💧', color: '#06b6d4', label: 'Drinking water' },
  HELP_CENTRE:     { glyph: '❓', color: '#9333ea', label: 'Help centre' },
  CONTROL_ROOM:    { glyph: '📡', color: '#334155', label: 'Control room' },
};

const FALLBACK = { glyph: '📍', color: '#003799', label: 'Asset' };

export const typeMeta = (type) => ASSET_TYPE_META[type] || FALLBACK;

/** Pretty, human accuracy band. */
export function accuracyBand(metres) {
  if (metres == null || Number.isNaN(Number(metres))) return { label: 'unknown', tone: 'slate' };
  const m = Number(metres);
  if (m <= 8) return { label: `${Math.round(m)} m · precise`, tone: 'emerald' };
  if (m <= 25) return { label: `${Math.round(m)} m · good`, tone: 'sky' };
  if (m <= 60) return { label: `${Math.round(m)} m · fair`, tone: 'amber' };
  return { label: `${Math.round(m)} m · rough`, tone: 'rose' };
}

/**
 * Build the SVG used as a Marker icon.
 *
 * Draws a teardrop with the type glyph, plus a translucent halo sized to the
 * reported accuracy so a rough fix visibly spreads further than a precise one.
 */
export function pinSvg({ type, selected = false, accuracy }) {
  const meta = typeMeta(type);
  const size = selected ? 46 : 38;
  const halo = accuracy == null ? 0 : Math.min(Math.max(Number(accuracy) * 1.6, 0), 74);
  const w = size + halo * 2 + 8;
  const h = size + halo * 2 + 8;
  const cx = w / 2;
  const cy = h / 2;
  const head = size * 0.62;

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${halo > 2 ? `
  <circle cx="${cx}" cy="${cy}" r="${size / 2 + halo}" fill="${meta.color}" fill-opacity="0.13" stroke="${meta.color}" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="3 3"/>
  ` : ''}
  <g filter="url(#s)">
    <path d="M ${cx} ${cy + size / 2} C ${cx} ${cy + size / 2}, ${cx - head} ${cy + head * 0.35}, ${cx - head} ${cy - head * 0.25}
             A ${head} ${head} 0 1 1 ${cx + head} ${cy - head * 0.25}
             C ${cx + head} ${cy + head * 0.35}, ${cx} ${cy + size / 2}, ${cx} ${cy + size / 2} Z"
          fill="${meta.color}" stroke="#ffffff" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy - head * 0.25}" r="${head * 0.62}" fill="#ffffff" fill-opacity="0.94"/>
  </g>
  <text x="${cx}" y="${cy - head * 0.25}" text-anchor="middle" dominant-baseline="central"
        font-size="${head * 0.9}" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">
    ${meta.glyph}
  </text>
  <defs>
    <filter id="s" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-color="#101828" flood-opacity="0.28"/>
    </filter>
  </defs>
</svg>`.trim();
}

/** Ready-to-use google.maps.Icon objects, memoised per type/selection/accuracy. */
export function markerIcon(google, { type, selected, accuracy }) {
  if (!google?.maps) return undefined;
  const key = `${type}|${selected ? 1 : 0}|${Math.round(accuracy ?? -1)}`;
  window.__pinIconCache = window.__pinIconCache || {};
  if (window.__pinIconCache[key]) return window.__pinIconCache[key];
  const url = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(pinSvg({ type, selected, accuracy }))}`;
  const size = selected ? 46 : 38;
  const icon = {
    url,
    scaledSize: new google.maps.Size(
      size + Math.min(Math.max((Number(accuracy) || 0) * 1.6, 0), 74) * 2 + 8,
      size + Math.min(Math.max((Number(accuracy) || 0) * 1.6, 0), 74) * 2 + 8,
    ),
    anchor: new google.maps.Point(
      (size + Math.min(Math.max((Number(accuracy) || 0) * 1.6, 0), 74) * 2 + 8) / 2,
      size / 2 + (size / 2) + 4 + Math.min(Math.max((Number(accuracy) || 0) * 1.6, 0), 74),
    ),
  };
  window.__pinIconCache[key] = icon;
  return icon;
}
