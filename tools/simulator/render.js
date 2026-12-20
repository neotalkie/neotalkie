import { T, L, C, MS, GRAPHICS } from "./generated/ui-contract.js";
import { pagesFor, networkType } from "./pages.js";
import {
  menuItemsFor,
  WIDTH,
  HEIGHT,
  title,
  textWindow,
  ellipsis,
  pttBarHeight,
  processingStage,
  processingWidth,
} from "./model.js";
export const COLORS = {
  bg: C.BG,
  white: C.WHITE,
  ink: C.INK,
  teal: C.PTT,
  orange: "#f04e1a",
  orangeText: "#ff6b3d",
  dim: C.DIM,
};
const DIGITS = GRAPHICS.digits;
let screenFont = "Radio CJK";
export function setScreenFont(name) {
  screenFont = name;
}
export function font(ctx, size) {
  ctx.font = `${size}px "Radio Latin", "${screenFont}", sans-serif`;
  ctx.textBaseline = "alphabetic";
}
export function measureFor(ctx, size = 14) {
  font(ctx, size);
  return (t) => ctx.measureText(t).width;
}
// The handset rasterizes text with FreeType (Source Han Sans for Chinese, Roboto for Latin). Canvas text
// cannot reproduce its stem snapping, so strings fully covered by the pre-rendered glyph atlas
// (scripts/glyph-atlas.py) are drawn from those bitmaps; anything else falls back to Canvas.
let ATLAS = null;
try {
  const raw = await (await fetch(new URL("./assets/glyph-atlas.json", import.meta.url))).json();
  ATLAS = {};
  for (const [size, table] of Object.entries(raw.glyphs)) {
    ATLAS[size] = {};
    for (const [ch, [adv, left, top, w, h, b64]] of Object.entries(table)) {
      const data = b64 ? Uint8Array.from(atob(b64), (v) => v.charCodeAt(0)) : null;
      ATLAS[size][ch] = { adv, left, top, w, h, data };
    }
  }
} catch {
  ATLAS = null;
}
const PATCHED = Symbol("glyphAtlas");
function styleRGBA(style) {
  if (style.startsWith("#")) {
    const h = style.length === 4 ? [...style.slice(1)].map((v) => v + v).join("") : style.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = style.match(/[\d.]+/g).map(Number);
  return [m[0], m[1], m[2], m[3] ?? 1];
}
function patchContext(c) {
  if (!ATLAS || c[PATCHED]) return;
  c[PATCHED] = true;
  const rawFill = c.fillText.bind(c);
  const rawMeasure = c.measureText.bind(c);
  const table = () => ATLAS[String(Number(/(\d+(?:\.\d+)?)px/.exec(c.font)?.[1]))];
  const covered = (s, tb) => !!tb && [...s].every((ch) => tb[ch]);
  c.measureText = (t) => {
    const s = String(t);
    const tb = table();
    if (!covered(s, tb)) return rawMeasure(t);
    let width = 0;
    for (const ch of s) width += tb[ch].adv;
    return { width };
  };
  c.fillText = (t, x, y, maxWidth) => {
    const s = String(t);
    const tb = table();
    if (!covered(s, tb)) return rawFill(t, x, y, maxWidth);
    let total = 0;
    for (const ch of s) total += tb[ch].adv;
    const align = c.textAlign;
    let pen = Math.round(align === "center" ? x - total / 2 : align === "right" ? x - total : x);
    const prev = c.fillStyle;
    const [r, g, b, base] = styleRGBA(String(prev));
    for (const ch of s) {
      const gl = tb[ch];
      if (gl.data) {
        for (let j = 0; j < gl.h; j++) {
          for (let i = 0; i < gl.w; i++) {
            const a = gl.data[j * gl.w + i];
            if (!a) continue;
            c.fillStyle = `rgba(${r},${g},${b},${(a / 255) * base})`;
            c.fillRect(pen + gl.left + i, Math.round(y) - gl.top + j, 1, 1);
          }
        }
      }
      pen += gl.adv;
    }
    c.fillStyle = prev;
  };
}
function rect(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function text(c, s, x, y, size = 14, color = COLORS.ink, width = Infinity) {
  font(c, size);
  c.fillStyle = color;
  c.fillText(
    width === Infinity ? s : ellipsis(s, (t) => c.measureText(t).width, width),
    x,
    y,
  );
}
function round(c, x, y, w, h, r, color, stroke = 0) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = stroke;
  if (stroke) c.stroke();
  else c.fill();
}
export function numbers(c, s, x, y, scale = 2, color = COLORS.white) {
  let cursor = x;
  for (const ch of s) {
    const rows =
      DIGITS[Number(ch)] ?? (ch === ":" ? [0, 1, 0, 1, 0] : [1, 1, 2, 4, 4]);
    const cols = ch === ":" ? 1 : 3;
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < cols; col++)
        if (rows[row] & (1 << (cols - col - 1)))
          rect(c, cursor + col * scale, y + row * scale, scale, scale, color);
    cursor += (cols + 1) * scale;
  }
  return cursor - x - scale;
}
function wifi(c, level) {
  const shapes = [
    [
      [6, 0, 7, 2],
      [3, 2, 3, 2],
      [13, 2, 3, 2],
      [0, 4, 3, 2],
      [16, 4, 3, 2],
    ],
    [
      [7, 5, 5, 2],
      [4, 7, 3, 2],
      [12, 7, 3, 2],
      [3, 9, 2, 1],
      [14, 9, 2, 1],
    ],
    [
      [8, 10, 3, 2],
      [6, 12, 2, 1],
      [11, 12, 2, 1],
    ],
    [[8, 14, 3, 3]],
  ];
  shapes.forEach((sh, i) =>
    sh.forEach(([x, y, w, h]) =>
      rect(c, 103 + x, 4 + y, w, h, level >= 4 - i ? COLORS.white : COLORS.dim),
    ),
  );
}
function wifiCompact(c, level, x, y) {
  const shapes = [
    [
      [3, 0, 7, 1],
      [1, 1, 2, 1],
      [10, 1, 2, 1],
      [0, 2, 1, 1],
      [12, 2, 1, 1],
    ],
    [
      [4, 3, 5, 1],
      [2, 4, 2, 1],
      [9, 4, 2, 1],
    ],
    [
      [5, 6, 3, 1],
      [4, 7, 1, 1],
      [8, 7, 1, 1],
    ],
    [[5, 8, 3, 2]],
  ];
  shapes.forEach((sh, i) =>
    sh.forEach(([dx, dy, w, h]) =>
      rect(c, x + dx, y + dy, w, h, level >= 4 - i ? COLORS.white : COLORS.dim),
    ),
  );
}
function cellular(c, level) {
  const heights = [4, 8, 12, 16];
  heights.forEach((h, i) =>
    rect(c, 103 + 1 + i * 5, 4 + 17 - h, 3, h, level >= i + 1 ? COLORS.white : COLORS.dim),
  );
}
function cellularCompact(c, level, x, y) {
  const heights = [2, 4, 6, 8];
  heights.forEach((h, i) =>
    rect(c, x + 2 + i * 3, y + 9 - h, 2, h, level >= i + 1 ? COLORS.white : COLORS.dim),
  );
}
function headerCompact(c, s) {
  // Compact top bar (16px tall, divider at y=15) for icon/content-dense apps
  numbers(c, s.time, 6, 3, 2, COLORS.white);
  const type = networkType(s);
  const hasNetwork = type !== "offline";
  let rightCursor = L.RIGHT;
  if (type === "wifi") {
    rightCursor -= 13;
    wifiCompact(c, s.wifi, rightCursor, 3);
  } else if (type === "mobile") {
    rightCursor -= 13;
    cellularCompact(c, s.network?.bars ?? s.wifi ?? 3, rightCursor, 3);
  } else if (hasNetwork) {
    const label = T.text_110;
    font(c, 10);
    const w = Math.ceil(c.measureText(label).width);
    rightCursor -= w;
    text(c, label, rightCursor, 12, 10, COLORS.white);
  }
  // Horizontal battery (14x8 + 2x4 nub) to the left of network indicator
  const batX = hasNetwork ? rightCursor - 21 : rightCursor - 16;
  rect(c, batX, 4, 14, 8, COLORS.white);
  rect(c, batX + 1, 5, 12, 6, COLORS.bg);
  rect(c, batX + 14, 6, 2, 4, COLORS.white);
  if (s.battery > 0) {
    const fill = Math.max(1, Math.floor((s.battery * 10) / 100));
    rect(c, batX + 2, 6, fill, 4, s.charging ? C.CHARGING_FILL : COLORS.white);
  }
  if (s.charging) {
    const bx = batX - 9;
    rect(c, bx + 3, 3, 2, 1, C.CHARGING_BOLT);
    rect(c, bx + 2, 4, 2, 1, C.CHARGING_BOLT);
    rect(c, bx + 1, 5, 2, 1, C.CHARGING_BOLT);
    rect(c, bx, 6, 5, 1, C.CHARGING_BOLT);
    rect(c, bx + 1, 7, 5, 1, C.CHARGING_BOLT);
    rect(c, bx + 3, 8, 2, 1, C.CHARGING_BOLT);
    rect(c, bx + 2, 9, 2, 1, C.CHARGING_BOLT);
    rect(c, bx + 1, 10, 2, 1, C.CHARGING_BOLT);
    rect(c, bx + 1, 11, 1, 1, C.CHARGING_BOLT);
  }
  rect(c, 6, 15, 148, 1, C.HEADER_COMPACT_EDGE);
}
function header(c, s, mode = "standard") {
  if (mode === "compact") {
    headerCompact(c, s);
    return;
  }
  numbers(c, s.time, 6, 3, 4);
  rect(c, 87, 3, 4, 2, COLORS.white);
  rect(c, 84, 5, 10, 17, COLORS.white);
  rect(c, 86, 7, 6, 13, COLORS.bg);
  if (s.battery > 0) {
    const fill = Math.max(1, Math.floor((s.battery * 13) / 100));
    rect(c, 86, 20 - fill, 6, fill, s.charging ? C.CHARGING_FILL : COLORS.white);
  }
  if (s.charging) {
    GRAPHICS.bolt.forEach((bits, y) => {
      for (let x = 0; x < 6; x++)
        if (bits & (1 << (5 - x))) rect(c, 96 + x, 7 + y, 1, 1, C.CHARGING_BOLT);
    });
  }
  const type = networkType(s);
  if (type === "wifi") wifi(c, s.wifi);
  else if (type === "mobile") cellular(c, s.network?.bars ?? s.wifi ?? 3);
  else if (type !== "offline")
    text(c, T.text_110, 103, 19, 14, COLORS.white);
  rect(c, 6, 26, 148, 1, COLORS.white);
}
// Android's small icons use a non-antialiased Paint. Rasterize once then threshold alpha.
function icon(draw, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx);
  const pixels = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < pixels.data.length; i += 4)
    pixels.data[i] = pixels.data[i] >= 128 ? 255 : 0;
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
let icons;
function getIcons() {
  return (icons ??= {
    ptt: icon(
      (c) => {
        round(c, 1, 1, 14, 43, 7, COLORS.teal, 2);
        rect(c, 6, 10, 4, 25, COLORS.teal);
      },
      16,
      45,
    ),
    pttDisabled: icon(
      (c) => {
        round(c, 1, 1, 14, 43, 7, C.PTT_DISABLED, 2);
        rect(c, 6, 10, 4, 25, C.PTT_DISABLED);
      },
      16,
      45,
    ),
    frame: icon(
      (c) => {
        round(c, 1, 1, 14, 43, 7, COLORS.teal, 2);
      },
      16,
      45,
    ),
    circle: icon(
      (c) => {
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        for (const radius of [7, 3]) {
          c.beginPath();
          c.arc(8, 8, radius, 0, Math.PI * 2);
          c.stroke();
        }
      },
      16,
      16,
    ),
    line: icon(
      (c) => {
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(8, 8, 7, 0, Math.PI * 2);
        c.stroke();
        rect(c, 7, 4, 2, 8, "#fff");
      },
      16,
      16,
    ),
  });
}
function drawRoundedBox(c, x, y, w, h, fill, border) {
  if (border) {
    rect(c, x + 2, y, w - 4, h, border);
    rect(c, x, y + 2, w, h - 4, border);
    rect(c, x + 1, y + 1, w - 2, h - 2, border);
  }
  rect(c, x + 2, y + 1, w - 4, h - 2, fill);
  rect(c, x + 1, y + 2, w - 2, h - 4, fill);
}
function drawPixelCircle(c, cx, cy, r, color) {
  c.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r + r * 0.35) c.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}
function drawHomeIcon(c, kind, x, y) {
  // 44x44 distinct app icons with independent silhouettes and palettes
  if (kind === "talk") {
    // NeoTalkie Talk: transparent 9x10 pixel echo arcs (4px/cell, 36x40 inside 44x44 tile)
    rect(c, x + 3, y + 14, 4, 4, COLORS.orange);
    rect(c, x + 7, y + 18, 4, 8, COLORS.orange);
    rect(c, x + 3, y + 26, 4, 4, COLORS.orange);
    rect(c, x + 15, y + 6, 4, 4, "#ff7a45");
    rect(c, x + 19, y + 10, 4, 24, "#ff7a45");
    rect(c, x + 15, y + 34, 4, 4, "#ff7a45");
    rect(c, x + 27, y + 2, 4, 4, COLORS.teal);
    rect(c, x + 31, y + 6, 4, 8, COLORS.teal);
    rect(c, x + 35, y + 14, 4, 16, COLORS.teal);
    rect(c, x + 31, y + 30, 4, 8, COLORS.teal);
    rect(c, x + 27, y + 38, 4, 4, COLORS.teal);
  } else if (kind === "device") {
    // Device Settings: freeform walkie-talkie hardware silhouette (charcoal + amber + cyan LCD)
    rect(c, x + 13, y + 1, 4, 10, "#475569");
    rect(c, x + 14, y + 1, 2, 10, "#64748b");
    rect(c, x + 12, y + 9, 6, 3, "#334155");
    rect(c, x + 26, y + 6, 6, 5, "#f59e0b");
    rect(c, x + 27, y + 6, 2, 5, "#fbbf24");
    drawRoundedBox(c, x + 10, y + 11, 24, 31, "#334155", "#64748b");
    rect(c, x + 8, y + 16, 2, 10, "#f59e0b");
    rect(c, x + 13, y + 15, 18, 11, "#0f172a");
    rect(c, x + 14, y + 16, 16, 9, "#38bdf8");
    rect(c, x + 16, y + 18, 6, 2, "#0f172a");
    rect(c, x + 16, y + 21, 10, 2, "#0f172a");
    for (let i = 0; i < 3; i++)
      rect(c, x + 14, y + 29 + i * 3, 16, 1, "#94a3b8");
    rect(c, x + 28, y + 38, 2, 2, "#fbbf24");
  } else if (kind === "android") {
    // Native Android 5.1 Material blue-grey 8-tooth metallic gear (freeform round gear)
    const cx = x + 22;
    const cy = y + 22;
    rect(c, cx - 4, cy - 19, 8, 6, "#90a4ae");
    rect(c, cx - 4, cy + 13, 8, 6, "#607d8b");
    rect(c, cx - 19, cy - 4, 6, 8, "#78909c");
    rect(c, cx + 13, cy - 4, 6, 8, "#78909c");
    rect(c, cx - 14, cy - 14, 6, 6, "#90a4ae");
    rect(c, cx + 8, cy - 14, 6, 6, "#90a4ae");
    rect(c, cx - 14, cy + 8, 6, 6, "#607d8b");
    rect(c, cx + 8, cy + 8, 6, 6, "#607d8b");
    drawPixelCircle(c, cx, cy, 14, "#78909c");
    drawPixelCircle(c, cx, cy - 1, 12, "#90a4ae");
    drawPixelCircle(c, cx, cy, 11, "#607d8b");
    drawPixelCircle(c, cx, cy, 8, "#cfd8dc");
    drawPixelCircle(c, cx, cy, 5, C.BG);
  } else if (kind === "ble") {
    // MiniProgram Connect: bright white smartphone + WeChat-green card + vivid Bluetooth blue badge
    drawRoundedBox(c, x + 6, y + 5, 22, 35, "#f8fafc", "#cbd5e1");
    rect(c, x + 8, y + 9, 18, 25, "#0f172a");
    rect(c, x + 14, y + 7, 6, 1, "#94a3b8");
    rect(c, x + 10, y + 13, 14, 8, "#07c160");
    rect(c, x + 12, y + 16, 10, 2, COLORS.white);
    rect(c, x + 10, y + 24, 10, 2, "#38bdf8");
    rect(c, x + 10, y + 28, 14, 2, "#475569");
    rect(c, x + 14, y + 36, 6, 2, "#94a3b8");
    drawPixelCircle(c, x + 31, y + 13, 9, "#2563eb");
    rect(c, x + 30, y + 7, 2, 12, COLORS.white);
    rect(c, x + 32, y + 8, 2, 2, COLORS.white);
    rect(c, x + 34, y + 10, 1, 2, COLORS.white);
    rect(c, x + 32, y + 12, 2, 2, COLORS.white);
    rect(c, x + 34, y + 14, 1, 2, COLORS.white);
    rect(c, x + 32, y + 16, 2, 2, COLORS.white);
    rect(c, x + 28, y + 10, 2, 1, COLORS.white);
    rect(c, x + 28, y + 15, 2, 1, COLORS.white);
  } else if (kind === "audio") {
    // Bluetooth Speaker: vivid indigo hi-fi speaker cabinet + cyan woofer + acoustic waves
    drawRoundedBox(c, x + 4, y + 4, 26, 36, "#4f46e5", "#818cf8");
    rect(c, x + 7, y + 7, 20, 30, "#1e1b4b");
    drawPixelCircle(c, x + 17, y + 13, 4, "#818cf8");
    drawPixelCircle(c, x + 17, y + 13, 2, "#0f172a");
    rect(c, x + 16, y + 12, 2, 2, "#f8fafc");
    drawPixelCircle(c, x + 17, y + 27, 8, "#38bdf8");
    drawPixelCircle(c, x + 17, y + 27, 6, "#0f172a");
    drawPixelCircle(c, x + 17, y + 27, 3, "#f8fafc");
    rect(c, x + 16, y + 26, 2, 2, "#bae6fd");
    rect(c, x + 33, y + 15, 2, 2, "#38bdf8");
    rect(c, x + 35, y + 17, 2, 10, "#38bdf8");
    rect(c, x + 33, y + 27, 2, 2, "#38bdf8");
    rect(c, x + 37, y + 11, 2, 2, "#a5b4fc");
    rect(c, x + 39, y + 13, 2, 4, "#a5b4fc");
    rect(c, x + 40, y + 17, 2, 10, "#a5b4fc");
    rect(c, x + 39, y + 27, 2, 4, "#a5b4fc");
    rect(c, x + 37, y + 31, 2, 2, "#a5b4fc");
  } else if (kind === "lan") {
    // Voice over Lan: deep cyan-teal badge + broadcast waves + orange node + LAN bus
    drawRoundedBox(c, x + 2, y + 2, 40, 40, "#0d2b38", "#0284c7");
    rect(c, x + 14, y + 8, 16, 3, "#38bdf8");
    rect(c, x + 10, y + 11, 4, 3, "#38bdf8");
    rect(c, x + 30, y + 11, 4, 3, "#38bdf8");
    rect(c, x + 8, y + 14, 3, 5, "#38bdf8");
    rect(c, x + 33, y + 14, 3, 5, "#38bdf8");
    rect(c, x + 17, y + 14, 10, 3, "#42b49a");
    rect(c, x + 14, y + 17, 3, 3, "#42b49a");
    rect(c, x + 27, y + 17, 3, 3, "#42b49a");
    rect(c, x + 19, y + 20, 6, 6, "#f04e1a");
    rect(c, x + 21, y + 26, 2, 5, "#e2e8f0");
    rect(c, x + 10, y + 31, 24, 2, "#e2e8f0");
    rect(c, x + 10, y + 33, 4, 4, "#38bdf8");
    rect(c, x + 20, y + 33, 4, 4, "#f8fafc");
    rect(c, x + 30, y + 33, 4, 4, "#38bdf8");
  } else {
    // Generic 3rd-party app fallback: neutral rounded badge + 2x2 multi-color tiles
    drawRoundedBox(c, x + 4, y + 4, 36, 36, "#1e293b", "#475569");
    rect(c, x + 11, y + 11, 9, 9, "#f59e0b");
    rect(c, x + 24, y + 11, 9, 9, "#38bdf8");
    rect(c, x + 11, y + 24, 9, 9, "#a78bfa");
    rect(c, x + 24, y + 24, 9, 9, "#34d399");
  }
}
function volume(c, s, level = s.volume, maximum = 5) {
  const segments = Math.min(maximum, 15);
  const step = 114 / segments;
  rect(c, 0, L.FOOTER_TOP, L.WIDTH, L.HEIGHT - L.FOOTER_TOP, C.WAIT_BG);
  rect(c, 0, L.FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
  text(c, T.volume, L.LEFT, L.FOOTER_LABEL_Y, L.FOOTER_FONT, COLORS.white);
  for (let i = 0; i < segments; i++)
    rect(
      c,
      Math.round(6 + i * step),
      111,
      Math.round(6 + (i + 1) * step) - 3 - Math.round(6 + i * step),
      12,
      (i + 1) * maximum <= level * segments ? C.WAIT_BAR : C.WAIT_EDGE,
    );
  const value = `${level}/${maximum}`;
  numbers(c, value, 132 - (value.length - 3) * 8, 112, 2, COLORS.white);
}
function modeStatus(
  c,
  s,
  {
    eyebrow,
    primary,
    meta = "",
    ok,
    leftHint = "",
    rightHint = T.status_exit_key,
    drawHeader = true,
    progress = -1,
    indeterminate = false,
    footerNotice = "",
  },
) {
  if (drawHeader) {
    rect(c, 0, 0, WIDTH, HEIGHT, COLORS.bg);
    header(c, s, "compact");
  }
  const accent = ok ? COLORS.teal : COLORS.orange;
  font(c, 12);
  let eyebrow1 = eyebrow || "";
  let eyebrow2 = "";
  if (eyebrow1 && c.measureText(eyebrow1).width > 135) {
    let split = eyebrow1.length;
    while (split > 1 && c.measureText(eyebrow1.slice(0, split)).width > 135) split -= 1;
    if (split > 0 && split < eyebrow1.length) {
      eyebrow2 = eyebrow1.slice(split).trim();
      eyebrow1 = eyebrow1.slice(0, split);
    }
  }
  const hasProgress = progress >= 0 || indeterminate;
  const twoLineEyebrow = !hasProgress && !!eyebrow2;
  const hasMeta = !!meta;
  const barTop = hasProgress
    ? 25
    : hasMeta
      ? twoLineEyebrow
        ? 24
        : 29
      : twoLineEyebrow
        ? 31
        : 38;
  const barBottom = hasProgress
    ? 93
    : hasMeta
      ? twoLineEyebrow
        ? 95
        : 90
      : twoLineEyebrow
        ? 88
        : 82;
  const eyebrowY = hasProgress
    ? 36
    : hasMeta
      ? twoLineEyebrow
        ? 35
        : 40
      : twoLineEyebrow
        ? 42
        : 49;
  const primaryY = hasProgress
    ? 60
    : hasMeta
      ? twoLineEyebrow
        ? 73
        : 65
      : twoLineEyebrow
        ? 82
        : 75;
  const metaY = hasProgress ? 78 : twoLineEyebrow ? 92 : 87;

  rect(c, 8, barTop, 3, barBottom - barTop, accent);
  text(c, eyebrow1, 17, eyebrowY, 12, accent, 135);
  if (twoLineEyebrow) {
    text(c, eyebrow2, 17, eyebrowY + 14, 12, accent, 135);
  }
  let primarySize = 16;
  font(c, primarySize);
  while (primarySize > 14 && c.measureText(primary).width > 135) {
    primarySize -= 2;
    font(c, primarySize);
  }
  text(c, primary, 17, primaryY, primarySize, COLORS.white, 135);
  if (hasMeta) {
    text(c, meta, 17, metaY, 12, "#9aa0a6", 135);
  }
  if (hasProgress) {
    rect(c, 17, 87, 135, 6, C.METER_BG);
    if (indeterminate) {
      rect(c, 17 + 28, 87, 40, 6, accent);
    } else {
      const clamped = Math.max(0, Math.min(100, progress));
      const fill = Math.round((135 * clamped) / 100);
      if (fill > 0) rect(c, 17, 87, fill, 6, accent);
    }
  }
  rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP, C.WAIT_BG);
  rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
  if (footerNotice) {
    text(
      c,
      footerNotice,
      L.STATUS_HINT_X,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.orangeText,
      144,
    );
    return;
  }
  if (leftHint) {
    text(
      c,
      leftHint,
      L.STATUS_HINT_X,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
    );
  }
  if (rightHint) {
    font(c, L.STATUS_HINT_FONT);
    text(
      c,
      rightHint,
      L.RIGHT - c.measureText(rightHint).width,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.WIDTH - L.STATUS_HINT_EXIT_X,
    );
  }
}
function audioLink(c, s) {
  const failed = !!s.linkFailed;
  const statusText = s.linkStatus || "可播放";
  const starting = !failed && statusText.startsWith("正在启用");
  const ready = !failed && !starting;
  const primary = failed ? "启用失败" : s.linkDeviceName || "蓝牙未命名";
  let meta = "连接手机或电脑播放";
  if (s.linkToast) meta = s.linkToast;
  else if (failed) meta = "按 MENU 重新启用";
  else if (starting) meta = "正在切换蓝牙音箱角色";
  const leftHint = failed ? "MENU 重试" : ready ? "MENU 配对" : "";
  modeStatus(c, s, {
    eyebrow: `蓝牙音箱 · ${statusText}`,
    primary,
    meta,
    ok: ready,
    leftHint,
  });
}
function lanVoice(c, s) {
  const status = s.lanStatus || "待连接";
  const ok =
    !status.includes("未启动") &&
    !status.includes("离线") &&
    !status.includes("无 Wi-Fi") &&
    !status.includes("传音中");
  const action = s.lanAction || "刷新确认码";
  const leftHint = action.includes("断开")
    ? "MENU 断开"
    : action.includes("重启")
      ? "MENU 重试"
      : "MENU 换码";
  modeStatus(c, s, {
    eyebrow: `Voice over Lan · ${status}`,
    primary: s.lanCode || "请先连接 Wi-Fi",
    meta: s.lanAddress || "等待 PC 输入确认码",
    ok,
    leftHint,
  });
}
export function renderScreen(canvas, s, now = 0, footerOpacity) {
  if (canvas.width !== WIDTH) canvas.width = WIDTH;
  if (canvas.height !== HEIGHT) canvas.height = HEIGHT;
  const c = canvas.getContext("2d");
  patchContext(c);
  c.imageSmoothingEnabled = false;
  c.globalAlpha = 1;
  c.clearRect(0, 0, WIDTH, HEIGHT);
  rect(
    c,
    0,
    0,
    WIDTH,
    HEIGHT,
    s.view === "sleep" ? "#050506" : COLORS.bg,
  );
  if (s.view === "sleep")
    return { lines: [], maxOffset: 0, total: 0, offset: 0 };
  if (s.view === "audioLink") {
    audioLink(c, s);
    if (s.volumeUntil > now) volume(c, s, s.linkLevel, s.linkMax);
    return { lines: [], maxOffset: 0, total: 0, offset: 0 };
  }
  if (s.view === "lanVoice") {
    lanVoice(c, s);
    if (s.volumeUntil > now) volume(c, s, s.volume, 5);
    return { lines: [], maxOffset: 0, total: 0, offset: 0 };
  }
  const compactHeader =
    s.view === "home" ||
    s.view === "ble" ||
    s.view === "ota" ||
    s.owner === "launcher";
  header(c, s, compactHeader ? "compact" : "standard");
  let layout = { lines: [], maxOffset: 0, total: 0, offset: 0 };
  if (s.view === "main") {
    const i = getIcons();
    layout = textWindow(s, measureFor(c, L.FONT_BODY));
    const alpha = s.footerOpacity ?? footerOpacity ?? (layout.expanded ? 0 : 1);
    const isUnconfigured = s.phase === "unconfigured";
    if (!isUnconfigured) {
      if (s.hasContext) c.drawImage(i.circle, 6, 88);
      c.drawImage(i.line, 6, 110);
      c.globalAlpha = alpha;
      if (s.hasContext) text(c, T.new_conversation, 28, 102, 16, COLORS.white);
      text(c, s.channelNames?.[s.channelIndex] ?? T.default_channel, L.CONTENT_X, 124, 16, COLORS.white, L.CONTENT_WIDTH);
      c.globalAlpha = 1;
    }
    const isRecording = ["listening", "recordCheck"].includes(s.phase);
    const isPttDisabled =
      !isRecording &&
      (s.phase === "unconfigured" || s.title === T.offline || networkType(s) === "offline");
    c.drawImage(
      isRecording ? i.frame : isPttDisabled ? i.pttDisabled : i.ptt,
      L.LEFT,
      L.PTT_Y,
    );
    if (["listening", "recordCheck"].includes(s.phase)) {
      rect(c, L.METER_X, L.METER_Y, L.METER_WIDTH, L.METER_HEIGHT, C.METER_BG);
      const height = pttBarHeight(s);
      rect(
        c,
        L.METER_X,
        L.METER_Y + L.METER_HEIGHT - height,
        L.METER_WIDTH,
        height,
        C.METER,
      );
    }
    c.save();
    c.beginPath();
    c.rect(
      L.CONTENT_X,
      L.CONTENT_TOP,
      L.CONTENT_WIDTH,
      (layout.expanded ? L.HEIGHT : L.COMPACT_BOTTOM) - L.CONTENT_TOP,
    );
    c.clip();
    layout.lines
      .slice(0, layout.expanded ? L.EXPANDED_ROWS : L.COMPACT_ROWS)
      .forEach((line, row) => {
        c.globalAlpha = row >= 2 ? 1 - alpha : 1;
        text(
          c,
          line,
          L.CONTENT_X,
          L.TEXT_BASELINE + row * L.LINE_HEIGHT,
          L.FONT_BODY,
          row === 0 && layout.offset === 0 && title(s) === T.phase_listening
            ? COLORS.teal
            : COLORS.ink,
        );
      });
    c.restore();
    if (processingStage(s) > 1) {
      rect(c, 0, L.FOOTER_TOP, L.WIDTH, L.HEIGHT - L.FOOTER_TOP, C.WAIT_BG);
      rect(c, 0, L.FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
      text(
        c,
        T.phase_thinking,
        L.LEFT,
        L.FOOTER_LABEL_Y,
        L.FOOTER_FONT,
        COLORS.white,
      );
      rect(
        c,
        L.LEFT,
        L.BAR_Y,
        processingWidth(s.processingElapsed),
        L.BAR_HEIGHT,
        C.WAIT_BAR,
      );
    } else if (isUnconfigured) {
      rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP, C.WAIT_BG);
      rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
      text(
        c,
        T.talk_setup_key,
        L.STATUS_HINT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
      );
      font(c, L.STATUS_HINT_FONT);
      const exitW = c.measureText(T.status_exit_key).width;
      text(
        c,
        T.status_exit_key,
        L.RIGHT - exitW,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.WIDTH - L.STATUS_HINT_EXIT_X,
      );
    }
  } else if (s.view === "home") {
    const apps = s.homeApps?.length
      ? s.homeApps
      : s.homeLabels.map((label) => ({ label, desc: "", icon: "app" }));
    const selected = Math.min(s.selected, apps.length - 1);
    const active = apps[selected];
    const centerX = 78;
    const tileSize = L.HOME_TILE_SIZE;
    const tileX = centerX - tileSize / 2;
    const tileY = L.HOME_TILE_Y;

    // Independent 44x44 app icon
    drawHomeIcon(c, active.icon, tileX, tileY);

    // Top-right pixel index counter (e.g. 1/4)
    if (apps.length > 1) {
      const counter = `${selected + 1}/${apps.length}`;
      const counterW = counter.length * 8 - 2;
      numbers(c, counter, L.RIGHT - counterW, 21, 2, COLORS.orangeText);
    }

    // Right-edge vertical dot rail
    if (apps.length > 1) {
      const activeH = 9;
      const dotH = 3;
      const gap = 3;
      const totalH = (apps.length - 1) * (dotH + gap) + activeH;
      let dotY = Math.round(66 - totalH / 2);
      if (dotY < 37) dotY = 37;
      for (let idx = 0; idx < apps.length; idx++) {
        const h = idx === selected ? activeH : dotH;
        rect(c, 152, dotY, 3, h, idx === selected ? COLORS.orange : C.HOME_DOT_IDLE);
        dotY += h + gap;
      }
    }

    // Centered app title (16px) & description (12px)
    c.textAlign = "center";
    text(c, active.label, centerX, L.HOME_TITLE_Y, L.HOME_TITLE_FONT, COLORS.white, 140);
    if (active.desc) {
      let descSize = L.HOME_DESC_FONT;
      font(c, descSize);
      while (descSize > 12 && c.measureText(active.desc).width > 148) {
        descSize -= 2;
        font(c, descSize);
      }
      text(c, active.desc, centerX, L.HOME_DESC_Y, descSize, C.HOME_DESC, 148);
    }
    c.textAlign = "left";

    rect(
      c,
      0,
      L.STATUS_FOOTER_TOP,
      L.WIDTH,
      L.HEIGHT - L.STATUS_FOOTER_TOP,
      C.WAIT_BG,
    );
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
    text(
      c,
      T.menu_enter,
      L.STATUS_HINT_X,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
    );
    font(c, L.STATUS_HINT_FONT);
    const switchTextX = L.RIGHT - c.measureText(T.switch_feature).width;
    const arrowGap =
      L.STATUS_HINT_TEXT_X - L.STATUS_HINT_X - L.STATUS_ARROW_WIDTH;
    const switchArrowX = Math.round(
      switchTextX - arrowGap - L.STATUS_ARROW_WIDTH,
    );
    for (const [x, y, w, h] of GRAPHICS.pageArrows)
      rect(c, switchArrowX + x, L.STATUS_ARROW_Y + y, w, h, COLORS.orangeText);
    text(
      c,
      T.switch_feature,
      switchTextX,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
    );
  } else if (s.view === "ble") {
    const details = {
      starting: T.ble_test_only,
      ready: T.ble_scan,
      connected: T.ble_send_test,
      passed: T.ble_utf8_ok,
      failed: T.ble_failed_hint,
      unavailable: T.ble_unavailable_hint,
      expired: T.ble_expired_hint,
      pair: T.wifi_confirm,
      approved: T.wifi_phone,
      connecting: T.wifi_wait,
      success: T.wifi_local,
      auth: T.wifi_failure_hint,
      timeout: T.wifi_failure_hint,
      cancelled: T.wifi_failure_hint,
      wifiFailed: T.wifi_failure_hint,
    };
    const states = {
      pair: T.wifi_pair,
      approved: T.wifi_approved,
      connecting: T.wifi_connecting,
      success: T.wifi_success,
      auth: T.wifi_auth,
      timeout: T.wifi_timeout,
      cancelled: T.wifi_cancelled,
      wifiFailed: T.wifi_failed,
    };
    const action =
      s.policyAction === 2
        ? T.manager_revoke
        : s.background
          ? T.manager_disable
          : T.manager_enable;
    const isReady = !s.policyAction && s.bleStatus === "ready";
    const isCode = !s.policyAction && s.bleStatus === "pair";
    const isSuccess =
      !s.policyAction &&
      (s.bleStatus === "success" || s.bleStatus === "passed");
    const isWifiFlow =
      !s.policyAction &&
      ["approved", "connecting", "auth", "timeout", "cancelled", "wifiFailed"].includes(
        s.bleStatus,
      );
    let eyebrow;
    let primary;
    let meta;
    let ok;
    if (s.policyAction) {
      eyebrow = s.bleName;
      primary = action;
      meta = T.manager_switch_hint;
      ok = false;
    } else if (isReady) {
      eyebrow = T.ble_scan;
      primary = s.bleName;
      meta = s.lastSyncText ? T.ble_last_sync + s.lastSyncText : T.ble_search_hint;
      ok = true;
    } else if (isCode) {
      eyebrow = T.wifi_pair;
      primary = s.pairingCode;
      meta = T.wifi_confirm;
      ok = true;
    } else if (s.bleStatus === "success") {
      eyebrow = T.wifi_success;
      primary = s.ip || T.wifi_local;
      meta = s.ip ? T.wifi_local : "";
      ok = true;
    } else if (isWifiFlow) {
      eyebrow = states[s.bleStatus] || T["ble_" + s.bleStatus];
      primary = details[s.bleStatus];
      meta = s.bleName;
      ok = s.bleStatus === "approved" || s.bleStatus === "connecting";
    } else {
      eyebrow = states[s.bleStatus] || T["ble_" + s.bleStatus];
      primary = s.bleName;
      meta = details[s.bleStatus];
      ok = isSuccess || s.bleStatus === "starting" || s.bleStatus === "connected";
    }

    const retryable = ["expired", "failed", "unavailable"].includes(s.bleStatus);
    const leftHint = s.policyAction
      ? T.ble_confirm_key
      : s.bleStatus === "pair"
        ? T.ble_approve_key
        : retryable
          ? T.ble_retry_key
          : "";
    modeStatus(c, s, {
      eyebrow,
      primary,
      meta,
      ok,
      leftHint,
      rightHint: "",
      drawHeader: false,
    });
    if (!leftHint && s.hasBinding) {
      for (const [x, y, w, h] of GRAPHICS.pageArrows)
        rect(c, L.STATUS_HINT_X + x, L.STATUS_ARROW_Y + y, w, h, COLORS.orangeText);
      text(
        c,
        T.ble_options_key,
        L.STATUS_HINT_TEXT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_TEXT_X,
      );
    }
    const rightHint = s.policyAction ? T.ble_cancel_key : T.status_exit_key;
    font(c, L.STATUS_HINT_FONT);
    text(
      c,
      rightHint,
      L.RIGHT - c.measureText(rightHint).width,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.WIDTH - L.STATUS_HINT_EXIT_X,
    );
  } else if (s.view === "ota") {
    let eyebrow = T.ota_update;
    let primary = "";
    let meta = "";
    let ok = false;
    let progress = -1;
    let indeterminate = false;
    let leftHint = "";
    let rightHint = T.status_exit_key;
    let footerNotice = "";
    if (s.otaStatus === "available") {
      eyebrow = T.ota_found_title;
      primary = s.otaVersion;
      meta = `${T.ota_apps_prefix}${s.otaCount}${T.ota_apps_suffix} · ${s.otaSize}`;
      ok = false;
      leftHint = T.ota_update_key;
    } else if (s.otaStatus === "updating") {
      eyebrow = T.ota_updating_title;
      primary = s.otaStage || T.ota_downloading;
      meta = `${s.otaProgress}% · ${s.otaDetail || s.otaSize}`;
      ok = !!s.otaInstalling;
      progress = s.otaProgress;
      if (s.otaInstalling) {
        rightHint = "";
        footerNotice = T.ota_keep_power;
      } else {
        rightHint = T.ble_cancel_key;
      }
    } else if (s.otaStatus === "completed") {
      eyebrow = T.ota_completed_title;
      primary = T.ota_completed_body;
      meta = T.ota_current_prefix + s.otaVersion;
      ok = true;
    } else if (s.otaStatus === "upToDate") {
      eyebrow = T.ota_update;
      primary = T.ota_up_to_date;
      meta = T.ota_current_prefix + s.otaVersion;
      ok = true;
      leftHint = T.ota_recheck_key;
    } else if (s.otaStatus === "checking") {
      eyebrow = T.ota_update;
      primary = T.ota_checking;
      meta = T.ota_github_hint;
      ok = false;
      indeterminate = true;
    } else {
      eyebrow = T.ota_failed_title;
      primary = s.otaStage || T.ota_install_failed;
      meta = s.otaDetail || T.text_129;
      ok = false;
      leftHint = T.ble_retry_key;
    }
    modeStatus(c, s, {
      eyebrow,
      primary,
      meta,
      ok,
      leftHint,
      rightHint,
      drawHeader: false,
      progress,
      indeterminate,
      footerNotice,
    });
  } else if (s.view === "external") {
    text(c, "系统应用", 8, 49, 18, COLORS.white);
    text(c, "不模拟厂家系统界面", 8, 73, 14, COLORS.ink);
    text(c, "返回查看 NeoTalkie 桌面", 8, 100, 14, COLORS.ink);
  } else {
    let heading = "",
      rows = [],
      counter = "";
    if (s.view === "menu") {
      const items = menuItemsFor(s);
      const launcher = s.owner === "launcher";
      const dense = launcher && items.length > L.MENU_VISIBLE_ROWS;
      const height = dense ? L.DEVICE_MENU_DENSE_HEIGHT : L.MENU_ROW_HEIGHT;
      const top = launcher
        ? Math.floor((L.HEADER_COMPACT_HEIGHT + L.STATUS_FOOTER_TOP - items.length * height) / 2)
        : L.MENU_TOP;
      const baseline = dense ? L.DEVICE_MENU_DENSE_BASELINE : L.MENU_BASELINE - L.MENU_TOP;
      rect(c, L.LEFT, top + s.selected * height, L.RIGHT - L.LEFT, height, COLORS.orange);
      items.forEach((item, row) =>
        text(
          c,
          item.title,
          L.MENU_TEXT_X,
          top + baseline + row * height,
          dense ? L.DEVICE_MENU_DENSE_FONT : L.MENU_FONT,
          row === s.selected ? COLORS.white : COLORS.ink,
          L.RIGHT - L.MENU_TEXT_X,
        ),
      );
    } else if (s.view === "checks") {
      heading = T.text_143;
      rows = [s.checking, T.text_083, T.text_012];
    } else {
      const pages = pagesFor(s),
        page = Math.min(s.page, pages.length - 1);
      [heading, ...rows] = pages[page] || [""];
      if (pages.length > 1) counter = `${page + 1}/${pages.length}`;
    }
    text(
      c,
      heading,
      L.STATUS_TITLE_X,
      L.STATUS_TITLE_Y,
      L.STATUS_TITLE_FONT,
      C.PAGE_TITLE,
      s.view === "checks" ? 144 : 116,
    );
    rows.forEach((r, i) =>
      text(
        c,
        r,
        L.STATUS_TITLE_X,
        L.STATUS_ROW_Y + i * L.STATUS_ROW_HEIGHT,
        s.view === "checks" && i < 2 ? 16 : L.STATUS_ROW_FONT,
        s.view === "checks" && i === 0 ? COLORS.orangeText : COLORS.ink,
        144,
      ),
    );
    if (counter) numbers(c, counter, 132, 34, 2, COLORS.orangeText);
    rect(
      c,
      0,
      L.STATUS_FOOTER_TOP,
      L.WIDTH,
      L.HEIGHT - L.STATUS_FOOTER_TOP,
      C.WAIT_BG,
    );
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
    if (s.view === "menu") {
      text(
        c,
        T.menu_enter,
        L.STATUS_HINT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
      );
    } else if (s.view !== "checks") {
      for (const [x, y, w, h] of GRAPHICS.pageArrows)
        rect(c, L.STATUS_HINT_X + x, L.STATUS_ARROW_Y + y, w, h, COLORS.orangeText);
      text(
        c,
        T.status_page_keys,
        L.STATUS_HINT_TEXT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_TEXT_X,
      );
    }
    font(c, L.STATUS_HINT_FONT);
    text(
      c,
      T.status_exit_key,
      L.RIGHT - c.measureText(T.status_exit_key).width,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.WIDTH - L.STATUS_HINT_EXIT_X,
    );
  }
  if (s.volumeUntil > now && s.view !== "external")
    volume(c, s);
  return layout;
}
export function scaledScreen(source, scale = 4, grid = false) {
  const c = document.createElement("canvas");
  c.width = WIDTH * scale;
  c.height = HEIGHT * scale;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(source, 0, 0, c.width, c.height);
  if (grid && scale >= 3) {
    x.fillStyle = "#00000036";
    for (let i = 0; i < c.width; i += scale)
      x.fillRect(i + scale - 1, 0, 1, c.height);
    for (let i = 0; i < c.height; i += scale)
      x.fillRect(0, i + scale - 1, c.width, 1);
  }
  return c;
}
export function deviceSVG(screenURL, volume = 1) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="420" height="680" viewBox="0 0 420 680">
<defs><linearGradient id="case" x2="1" y2="1"><stop stop-color="#353b3b"/><stop offset=".45" stop-color="#232929"/><stop offset="1" stop-color="#141b1b"/></linearGradient><linearGradient id="rubber"><stop stop-color="#0e1515"/><stop offset=".5" stop-color="#272e2e"/><stop offset="1" stop-color="#0b1010"/></linearGradient><linearGradient id="edge"><stop stop-color="#69716e"/><stop offset=".15" stop-color="#313a37"/><stop offset="1" stop-color="#111817"/></linearGradient><pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#ffffff" opacity=".04"/><circle cx="3" cy="4" r=".5" fill="#000" opacity=".3"/></pattern></defs>
<ellipse cx="234" cy="655" rx="155" ry="15" fill="#102c2720"/>
<rect x="112" y="6" width="41" height="144" rx="20" fill="url(#rubber)" stroke="#101817" stroke-width="3"/>
<rect x="294" y="78" width="74" height="54" rx="10" fill="url(#rubber)" stroke="#151b1b" stroke-width="3"/>
${Array.from({ length: 10 }, (_, i) => `<path d="M${299 + i * 7} 86v39" stroke="#535b55" opacity=".4"/>`).join("")}
<path d="M331 85v18" stroke="#54c8b0" stroke-width="3" transform="rotate(${(volume - 2.5) * 12} 331 106)"/>
<path d="M60 154Q38 164 34 192L27 567Q30 613 67 633L97 626V141Z" fill="url(#edge)" stroke="#101716" stroke-width="3"/>
<rect x="61" y="119" width="349" height="530" rx="48" fill="url(#case)" stroke="#111918" stroke-width="5"/>
<rect x="66" y="124" width="339" height="520" rx="43" fill="url(#grain)"/>
<text x="230" y="151" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" letter-spacing="3" fill="#aeb9ae">NEOTALKIE · TALK</text>
${[0, 1, 2].map((i) => `<rect x="96" y="${165 + i * 22}" width="278" height="15" rx="7.5" fill="#080e0d" stroke="#3e4943" stroke-width="2"/><path d="M111 ${168 + i * 22}h247" stroke="#5d685c" opacity=".28"/>`).join("")}
<rect x="71" y="236" width="338" height="275" rx="17" fill="#090f0e" stroke="#58615a" stroke-width="2"/>
<image x="80" y="245" width="320" height="256" href="${screenURL}" style="image-rendering:pixelated"/>
<rect x="20" y="229" width="34" height="142" rx="17" fill="#101a18" stroke="#42b49a" stroke-width="4"/><rect x="34" y="259" width="6" height="81" rx="3" fill="#42b49a"/>
<circle cx="37" cy="405" r="19" fill="#18211f" stroke="#050c0a" stroke-width="3"/><circle cx="37" cy="405" r="6" fill="none" stroke="#97a39b" stroke-width="3"/>
<circle cx="37" cy="457" r="19" fill="#18211f" stroke="#050c0a" stroke-width="3"/><path d="M37 450v14" stroke="#97a39b" stroke-width="3"/>
${[
  [91, 526, 94, 42, "MENU"],
  [298, 526, 94, 42, "EXIT"],
  [91, 575, 94, 42, "⌁"],
  [298, 575, 94, 42, "⏻"],
]
  .map(
    ([x, y, w, h, t]) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="url(#rubber)" stroke="#0b1110" stroke-width="3"/><text x="${x + w / 2}" y="${y + 27}" text-anchor="middle" font-family="sans-serif" font-size="${t.length > 1 ? 13 : 23}" fill="${t === "⏻" ? "#d46c6c" : t === "⌁" ? "#63be92" : "#bdc9bd"}">${t}</text>`,
  )
  .join("")}
<rect x="200" y="523" width="82" height="96" rx="9" fill="url(#rubber)" stroke="#0b1110" stroke-width="3"/>
<path d="M227 550l14-12 14 12Z M227 593l14 12 14-12Z" fill="#bec9b4"/><path d="M210 571h62" stroke="#0b1110" stroke-width="3"/>
</svg>`;
}
