/**
 * Visual Accents Kit (工程白 · 信号橙)
 * - Clean modern vector UI icons
 * - Crisp 3x5 pixel bitmap numerals/tags & echo-wave emblem
 * - Authentic WeChat Mini-Program system capsule button
 */

const PIXEL_GLYPHS = {
  "0": [7, 5, 5, 5, 7],
  "1": [2, 6, 2, 2, 7],
  "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7],
  "7": [7, 1, 2, 2, 2],
  "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  "v": { cols: 3, rows: [0, 5, 5, 5, 2] },
  "A": [2, 5, 7, 5, 5],
  "B": [6, 5, 6, 5, 6],
  "C": [3, 4, 4, 4, 3],
  "D": [6, 5, 5, 5, 6],
  "E": [7, 4, 6, 4, 7],
  "F": [7, 4, 6, 4, 4],
  ":": { cols: 1, rows: [0, 1, 0, 1, 0] },
  "/": { cols: 3, rows: [1, 1, 2, 4, 4] },
  ".": { cols: 1, rows: [0, 0, 0, 0, 1] },
  "-": { cols: 3, rows: [0, 0, 7, 0, 0] },
  "%": { cols: 5, rows: [25, 26, 4, 11, 19] },
  " ": { cols: 2, rows: [0, 0, 0, 0, 0] },
  "#": { cols: 5, rows: [10, 31, 10, 31, 10] },
};

/**
 * Pixel bitmap numerals / short codes SVG (e.g. 78%, v4, A4F2, #042, 1/3)
 */
export function pixelAccentSVG(text, { scale = 3, color = "currentColor", className = "" } = {}) {
  const str = String(text);
  let cursor = 0;
  const rects = [];

  for (const ch of str) {
    const def = PIXEL_GLYPHS[ch] ?? PIXEL_GLYPHS[ch.toUpperCase()] ?? PIXEL_GLYPHS[" "];
    const cols = Array.isArray(def) ? 3 : def.cols;
    const rows = Array.isArray(def) ? def : def.rows;

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < cols; c++) {
        if (rows[r] & (1 << (cols - c - 1))) {
          rects.push(`<rect x="${cursor + c}" y="${r}" width="1" height="1" fill="${color}"/>`);
        }
      }
    }
    cursor += cols + 1;
  }

  const widthUnits = Math.max(1, cursor - 1);
  return `<svg class="px-accent ${className}" width="${widthUnits * scale}" height="${5 * scale}" viewBox="0 0 ${widthUnits} 5" shape-rendering="crispEdges" aria-label="${str}">${rects.join("")}</svg>`;
}

/**
 * Compact pixel echo-wave emblem (Signal Orange + exact Android C_PTT #42b49a)
 */
export function pixelEchoEmblem(color = "var(--accent)", secondary = "var(--ptt)") {
  return `<svg class="px-motif" width="18" height="20" viewBox="0 0 9 10" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="3" width="1" height="1" fill="${color}"/>
    <rect x="1" y="4" width="1" height="2" fill="${color}"/>
    <rect x="0" y="6" width="1" height="1" fill="${color}"/>
    <rect x="3" y="1" width="1" height="1" fill="${color}" opacity="0.72"/>
    <rect x="4" y="2" width="1" height="6" fill="${color}" opacity="0.72"/>
    <rect x="3" y="8" width="1" height="1" fill="${color}" opacity="0.72"/>
    <rect x="6" y="0" width="1" height="1" fill="${secondary}"/>
    <rect x="7" y="1" width="1" height="2" fill="${secondary}"/>
    <rect x="8" y="3" width="1" height="4" fill="${secondary}"/>
    <rect x="7" y="7" width="1" height="2" fill="${secondary}"/>
    <rect x="6" y="9" width="1" height="1" fill="${secondary}"/>
  </svg>`;
}

/**
 * Miniature Android PTT capsule emblem in exact UiContract.C_PTT (#42b49a)
 */
export function pixelPttCapsule(color = "var(--ptt)") {
  return `<svg class="px-motif" width="8" height="16" viewBox="0 0 8 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="1" y="0" width="6" height="1" fill="${color}"/>
    <rect x="0" y="1" width="1" height="14" fill="${color}"/>
    <rect x="7" y="1" width="1" height="14" fill="${color}"/>
    <rect x="1" y="15" width="6" height="1" fill="${color}"/>
    <rect x="3" y="4" width="2" height="8" fill="${color}"/>
  </svg>`;
}

/**
 * Tiny signature 3-dot pixel motif next to section titles
 */
export function pixelDotMotif(color = "var(--accent)") {
  return `<svg class="px-motif" width="14" height="6" viewBox="0 0 14 6" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="2" width="2" height="2" fill="${color}" opacity="0.4"/>
    <rect x="4" y="1" width="4" height="4" fill="${color}"/>
    <rect x="10" y="2" width="2" height="2" fill="${color}" opacity="0.65"/>
  </svg>`;
}

/**
 * Authentic WeChat Mini-Program System Capsule Button (top-right)
 */
export function wechatCapsuleHTML() {
  return `
    <div class="wx-capsule" aria-label="微信小程序系统菜单">
      <span class="wx-cap-half" aria-hidden="true">
        <svg width="19" height="8" viewBox="0 0 19 8" fill="#151618">
          <circle cx="3" cy="4" r="1.6"/>
          <circle cx="9.5" cy="4" r="2.2"/>
          <circle cx="16" cy="4" r="1.6"/>
        </svg>
      </span>
      <span class="wx-cap-sep" aria-hidden="true"></span>
      <span class="wx-cap-half" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 18 18" fill="none">
          <circle cx="9" cy="9" r="6.8" stroke="#151618" stroke-width="1.6"/>
          <circle cx="9" cy="9" r="2.5" fill="#151618"/>
        </svg>
      </span>
    </div>
  `;
}

/**
 * Clean modern stroke-based mobile UI icons
 */
export function uiIcon(name, { size = 18, color = "currentColor", strokeWidth = 1.85 } = {}) {
  const paths = {
    radio: `<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V3"/><rect x="8" y="10" width="8" height="4" rx="1"/><path d="M9 17h.01M15 17h.01"/>`,
    logs: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/>`,
    bluetooth: `<polyline points="6.5 6.5 17.5 17.5 12 22 12 2 17.5 6.5 6.5 17.5"/>`,
    wifi: `<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="${color}"/>`,
    wifiOff: `<line x1="2" y1="2" x2="22" y2="22"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><circle cx="12" cy="20" r="1" fill="${color}"/>`,
    plus: `<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>`,
    chevronDown: `<polyline points="6 9 12 15 18 9"/>`,
    chevronUp: `<polyline points="18 15 12 9 6 15"/>`,
    chevronLeft: `<polyline points="15 18 9 12 15 6"/>`,
    chevronRight: `<polyline points="9 18 15 12 9 6"/>`,
    check: `<polyline points="20 6 9 17 4 12"/>`,
    close: `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`,
    activity: `<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>`,
    mic: `<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="22"/>`,
    volume: `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>`,
    search: `<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>`,
    refresh: `<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>`,
    lock: `<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`,
    spark: `<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>`,
  };
  return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
}
