import { T, L, C, MS, GRAPHICS, MENU, DEVICE_MENU } from "./generated/ui-contract.js";
import { pagesFor, networkType } from "./pages.js";
import {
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
function headerCompact(c, s) {
  // Compact top bar (16px tall, divider at y=15) for icon/content-dense apps
  numbers(c, s.time, 6, 3, 2, COLORS.white);
  const type = networkType(s);
  let rightCursor = L.RIGHT;
  if (type === "wifi") {
    rightCursor -= 13;
    wifiCompact(c, s.wifi, rightCursor, 3);
  } else {
    const label =
      type === "offline"
        ? T.text_095
        : type === "mobile"
          ? T.text_096
          : T.text_110;
    font(c, 10);
    const w = Math.ceil(c.measureText(label).width);
    rightCursor -= w;
    text(c, label, rightCursor, 12, 10, COLORS.white);
  }
  // Horizontal battery (14x8 + 2x4 nub) to the left of network indicator
  const batX = rightCursor - 21;
  rect(c, batX, 4, 14, 8, COLORS.white);
  rect(c, batX + 1, 5, 12, 6, COLORS.bg);
  rect(c, batX + 14, 6, 2, 4, COLORS.white);
  if (s.battery > 0) {
    const fill = Math.max(1, Math.floor((s.battery * 10) / 100));
    rect(c, batX + 2, 6, fill, 4, COLORS.white);
  }
  if (s.charging) {
    const bx = batX - 6;
    rect(c, bx + 2, 4, 2, 2, COLORS.white);
    rect(c, bx + 1, 6, 3, 1, COLORS.white);
    rect(c, bx, 7, 4, 1, COLORS.white);
    rect(c, bx + 2, 8, 2, 2, COLORS.white);
    rect(c, bx + 1, 10, 2, 2, COLORS.white);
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
    rect(c, 86, 20 - fill, 6, fill, COLORS.white);
  }
  if (s.charging) {
    GRAPHICS.bolt.forEach((bits, y) => {
      for (let x = 0; x < 6; x++)
        if (bits & (1 << (5 - x))) rect(c, 96 + x, 7 + y, 1, 1, COLORS.white);
    });
  }
  const type = networkType(s);
  if (type === "wifi") wifi(c, s.wifi);
  else
    text(
      c,
      type === "offline"
        ? T.text_095
        : type === "mobile"
          ? T.text_096
          : T.text_110,
      103,
      19,
      14,
      COLORS.white,
    );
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
    // Audio Link: vivid indigo circle + white studio headphones + pink-red mic
    drawPixelCircle(c, x + 22, y + 22, 19, "#4f46e5");
    rect(c, x + 14, y + 10, 16, 3, "#f8fafc");
    rect(c, x + 11, y + 13, 3, 4, "#f8fafc");
    rect(c, x + 30, y + 13, 3, 4, "#f8fafc");
    rect(c, x + 10, y + 17, 3, 9, "#f8fafc");
    rect(c, x + 31, y + 17, 3, 9, "#f8fafc");
    rect(c, x + 9, y + 21, 6, 10, "#e2e8f0");
    rect(c, x + 29, y + 21, 6, 10, "#e2e8f0");
    rect(c, x + 13, y + 22, 2, 8, "#38bdf8");
    rect(c, x + 29, y + 22, 2, 8, "#38bdf8");
    rect(c, x + 22, y + 31, 9, 2, "#cbd5e1");
    rect(c, x + 18, y + 30, 5, 4, "#fb7185");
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
function audioLink(c, s) {
  rect(c, 0, 0, WIDTH, HEIGHT, COLORS.bg);
  header(c, s, "standard");
  text(c, "蓝牙耳机模式", L.STATUS_TITLE_X, L.STATUS_TITLE_Y, L.STATUS_TITLE_FONT, C.PAGE_TITLE, 144);
  const failed = !!s.linkFailed;
  const statusText = s.linkStatus || "等待 PTT";
  const starting = !failed && statusText.startsWith("正在启用");
  const ready = !failed && !starting;
  const talking = ready && statusText === "正在传音";
  const waitingHost = ready && statusText === "等待电脑收音";
  const statusColor = ready && !waitingHost ? COLORS.teal : COLORS.orangeText;
  if (talking) {
    rect(c, 8, 56, 6, 6, COLORS.teal);
    text(c, statusText, 18, 65, 14, statusColor, 134);
  } else {
    text(c, statusText, 8, 65, 14, statusColor, 144);
  }
  const deviceLine = s.linkDeviceName ? `设备 ${s.linkDeviceName}` : "蓝牙未命名";
  text(c, deviceLine, 8, 83, 13, COLORS.ink, 144);
  let hintText = "按住 PTT 传音 · 松开静音";
  let hintColor = "#9eb0aa";
  if (s.linkToast) {
    hintText = s.linkToast;
    hintColor = COLORS.orangeText;
  } else if (failed) {
    hintText = "按 MENU 重新启用";
  } else if (starting) {
    hintText = "正在切换蓝牙音频角色";
  } else if (talking) {
    hintText = "松开 PTT 结束传音";
  } else if (waitingHost) {
    hintText = "请在电脑选择手台麦克风";
  }
  text(c, hintText, 8, 99, 12, hintColor, 144);
  rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP, C.WAIT_BG);
  rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
  const leftHint = failed ? "MENU 重试" : ready ? "MENU 配对" : "";
  if (leftHint) {
    text(c, leftHint, L.STATUS_HINT_X, L.STATUS_FOOTER_Y, L.STATUS_HINT_FONT, COLORS.ink, L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X);
  }
  const rightHint = T.status_exit_key;
  font(c, L.STATUS_HINT_FONT);
  text(c, rightHint, L.RIGHT - c.measureText(rightHint).width, L.STATUS_FOOTER_Y, L.STATUS_HINT_FONT, COLORS.ink, L.WIDTH - L.STATUS_HINT_EXIT_X);
}
function lanVoice(c, s) {
  rect(c, 0, 0, WIDTH, HEIGHT, "#101417");
  c.textAlign = "center";
  text(c, s.lanAddress, 80, 15, 12, "#9fb6c0", 156);
  text(c, s.lanCode, 80, 42, 20, "#fff", 156);
  text(c, s.lanStatus, 80, 62, 12, "#42b49a", 156);
  rect(c, 0, 74, WIDTH, 36, COLORS.orange);
  text(c, s.lanAction, 80, 97, 15, "#fff", 156);
  c.textAlign = "left";
}
export function renderScreen(canvas, s, now = 0, footerOpacity) {
  if (canvas.width !== WIDTH) canvas.width = WIDTH;
  if (canvas.height !== HEIGHT) canvas.height = HEIGHT;
  const c = canvas.getContext("2d");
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
  header(c, s, s.view === "home" ? "compact" : "standard");
  let layout = { lines: [], maxOffset: 0, total: 0, offset: 0 };
  if (s.view === "main") {
    const i = getIcons();
    layout = textWindow(s, measureFor(c, L.FONT_BODY));
    const alpha = s.footerOpacity ?? footerOpacity ?? (layout.expanded ? 0 : 1);
    if (s.hasContext) c.drawImage(i.circle, 6, 88);
    c.drawImage(i.line, 6, 110);
    c.globalAlpha = alpha;
    if (s.hasContext) text(c, T.new_conversation, 28, 102, 16, COLORS.white);
    text(c, s.channelNames?.[s.channelIndex] ?? T.default_channel, L.CONTENT_X, 124, 16, COLORS.white, L.CONTENT_WIDTH);
    c.globalAlpha = 1;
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

    // Centered app title (17px) & description (13px)
    c.textAlign = "center";
    text(c, active.label, centerX, L.HOME_TITLE_Y, L.HOME_TITLE_FONT, COLORS.white, 140);
    if (active.desc) {
      let descSize = L.HOME_DESC_FONT;
      font(c, descSize);
      while (descSize > 9 && c.measureText(active.desc).width > 148) {
        descSize -= 1;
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
    const headline = s.policyAction
      ? action
      : states[s.bleStatus] || T["ble_" + s.bleStatus];
    const isCode = !s.policyAction && s.bleStatus === "pair";
    const isSuccess =
      !s.policyAction &&
      (s.bleStatus === "success" || s.bleStatus === "passed");
    const isWifiFlow =
      !s.policyAction &&
      ["approved", "connecting", "auth", "timeout", "cancelled", "wifiFailed"].includes(
        s.bleStatus,
      );
    const subline = isCode
      ? s.pairingCode
      : s.bleStatus === "success" && !s.policyAction
        ? s.ip
          ? "IP " + s.ip
          : T.wifi_local
        : isWifiFlow
          ? details[s.bleStatus]
          : s.bleName;
    const subColor = isCode
      ? COLORS.orangeText
      : isSuccess
        ? COLORS.teal
        : isWifiFlow
          ? COLORS.ink
          : COLORS.orangeText;
    const note = s.policyAction
      ? T.manager_switch_hint
      : isWifiFlow
        ? s.bleName
        : s.bleStatus === "success" && !s.ip
          ? s.bleName
          : details[s.bleStatus];

    text(c, headline, L.STATUS_TITLE_X, 47, 18, C.PAGE_TITLE, 144);
    text(c, subline, L.STATUS_TITLE_X, 71, isCode ? 15 : 14, subColor, 144);
    let noteSize = 13;
    font(c, noteSize);
    while (noteSize > 10 && c.measureText(note).width > 146) {
      noteSize -= 1;
      font(c, noteSize);
    }
    text(c, note, L.STATUS_TITLE_X, 93, noteSize, "#9eb0aa", 146);

    rect(
      c,
      0,
      L.STATUS_FOOTER_TOP,
      L.WIDTH,
      L.HEIGHT - L.STATUS_FOOTER_TOP,
      C.WAIT_BG,
    );
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);

    const retryable = ["expired", "failed", "unavailable"].includes(s.bleStatus);
    if (s.policyAction) {
      text(
        c,
        T.ble_confirm_key,
        L.STATUS_HINT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
      );
    } else if (s.bleStatus === "pair") {
      text(
        c,
        T.ble_approve_key,
        L.STATUS_HINT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
      );
    } else if (retryable) {
      text(
        c,
        T.ble_retry_key,
        L.STATUS_HINT_X,
        L.STATUS_FOOTER_Y,
        L.STATUS_HINT_FONT,
        COLORS.ink,
        L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
      );
    } else if (s.hasBinding) {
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
    const heading =
      s.otaStatus === "available"
        ? T.ota_found_title
        : s.otaStatus === "updating"
          ? T.ota_updating_title
          : s.otaStatus === "completed"
            ? T.ota_completed_title
            : s.otaStatus === "error"
              ? T.ota_failed_title
              : T.ota_update;
    text(c, heading, L.STATUS_TITLE_X, L.STATUS_TITLE_Y, L.STATUS_TITLE_FONT, C.PAGE_TITLE, 144);
    if (s.otaStatus === "updating") {
      const stageText = s.otaStage || T.ota_downloading;
      const detailText = `${s.otaProgress}% · ${s.otaDetail || s.otaSize}`;
      text(c, stageText, L.STATUS_TITLE_X, 64, 14, s.otaInstalling ? COLORS.teal : COLORS.orangeText, 144);
      text(c, detailText, L.STATUS_TITLE_X, 80, 12, COLORS.ink, 144);
      rect(c, 8, 87, 144, 10, C.METER_BG);
      const fill = Math.round((144 * s.otaProgress) / 100);
      if (fill > 0) rect(c, 8, 87, fill, 10, s.otaInstalling ? COLORS.teal : COLORS.orange);
    } else if (s.otaStatus === "checking") {
      text(c, T.ota_checking, L.STATUS_TITLE_X, 65, 14, COLORS.orangeText, 144);
      text(c, T.ota_github_hint, L.STATUS_TITLE_X, 83, 13, COLORS.ink, 144);
      rect(c, 8, 90, 144, 6, C.METER_BG);
      rect(c, 36, 90, 42, 6, COLORS.orangeText);
    } else {
      let line1 = "";
      let line2 = "";
      let line3 = "";
      let color1 = COLORS.orangeText;
      if (s.otaStatus === "upToDate") {
        line1 = T.ota_up_to_date;
        line2 = T.ota_current_prefix + s.otaVersion;
        line3 = `${s.otaCount}${T.ota_all_latest_suffix}`;
        color1 = COLORS.teal;
      } else if (s.otaStatus === "available") {
        line1 = s.otaVersion;
        line2 = `${T.ota_apps_prefix}${s.otaCount}${T.ota_apps_suffix} · ${s.otaSize}`;
        line3 = T.ota_confirm_hint;
      } else if (s.otaStatus === "completed") {
        line1 = T.ota_completed_body;
        line2 = T.ota_current_prefix + s.otaVersion;
        line3 = T.ota_completed_hint;
        color1 = COLORS.teal;
      } else {
        line1 = s.otaStage || T.ota_install_failed;
        line2 = s.otaDetail || T.text_129;
      }
      text(c, line1, L.STATUS_TITLE_X, 65, 14, color1, 144);
      text(c, line2, L.STATUS_TITLE_X, 83, 14, COLORS.ink, 144);
      if (line3) text(c, line3, L.STATUS_TITLE_X, 99, 12, "#9eb0aa", 144);
    }
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP, C.WAIT_BG);
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
    if (s.otaStatus === "updating" && s.otaInstalling) {
      text(c, T.ota_keep_power, L.STATUS_HINT_X, L.STATUS_FOOTER_Y, L.STATUS_HINT_FONT, COLORS.orangeText, 144);
    } else {
      const leftHint =
        s.otaStatus === "available"
          ? T.ota_update_key
          : s.otaStatus === "upToDate"
            ? T.ota_recheck_key
            : s.otaStatus === "error"
              ? T.ble_retry_key
              : "";
      if (leftHint)
        text(c, leftHint, L.STATUS_HINT_X, L.STATUS_FOOTER_Y, L.STATUS_HINT_FONT, COLORS.ink, L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X);
      const rightHint = s.otaStatus === "updating" ? T.ble_cancel_key : T.status_exit_key;
      font(c, L.STATUS_HINT_FONT);
      text(c, rightHint, L.RIGHT - c.measureText(rightHint).width, L.STATUS_FOOTER_Y, L.STATUS_HINT_FONT, COLORS.ink, L.WIDTH - L.STATUS_HINT_EXIT_X);
    }
  } else if (s.view === "usbDebug") {
    text(c, T.usb_debug, L.STATUS_TITLE_X, L.STATUS_TITLE_Y, L.STATUS_TITLE_FONT, C.PAGE_TITLE, 144);
    text(
      c,
      s.usbDebugEnabled ? T.usb_debug_on : T.usb_debug_off,
      L.STATUS_TITLE_X,
      68,
      18,
      s.usbDebugEnabled ? COLORS.ptt : COLORS.accent,
      144,
    );
    text(
      c,
      s.usbDebugPermError
        ? T.usb_debug_no_perm
        : s.usbDebugEnabled
          ? T.usb_debug_on_hint
          : T.usb_debug_off_hint,
      L.STATUS_TITLE_X,
      92,
      13,
      s.usbDebugPermError ? COLORS.accent : COLORS.ink,
      144,
    );
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP, C.WAIT_BG);
    rect(c, 0, L.STATUS_FOOTER_TOP, L.WIDTH, 1, C.WAIT_EDGE);
    text(
      c,
      T.usb_debug_toggle_key,
      L.STATUS_HINT_X,
      L.STATUS_FOOTER_Y,
      L.STATUS_HINT_FONT,
      COLORS.ink,
      L.STATUS_HINT_EXIT_X - L.STATUS_HINT_X,
    );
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
  } else if (s.view === "external") {
    text(c, "系统应用", 8, 49, 18, COLORS.white);
    text(c, "不模拟厂家系统界面", 8, 73, 14, COLORS.ink);
    text(c, "返回查看 NeoTalkie 桌面", 8, 100, 14, COLORS.ink);
  } else {
    let heading = "",
      rows = [],
      counter = "";
    if (s.view === "menu") {
      const first =
        Math.floor(s.selected / L.MENU_VISIBLE_ROWS) * L.MENU_VISIBLE_ROWS;
      rect(
        c,
        L.LEFT,
        L.MENU_TOP + (s.selected % L.MENU_VISIBLE_ROWS) * L.MENU_ROW_HEIGHT,
        L.RIGHT - L.LEFT,
        L.MENU_ROW_HEIGHT,
        COLORS.orange,
      );
      const menuItems = s.owner === "launcher" ? DEVICE_MENU : MENU;
      menuItems.slice(first, first + L.MENU_VISIBLE_ROWS).forEach((item, row) =>
        text(
          c,
          item.title,
          L.MENU_TEXT_X,
          L.MENU_BASELINE + row * L.MENU_ROW_HEIGHT,
          L.MENU_FONT,
          row === s.selected % L.MENU_VISIBLE_ROWS ? COLORS.white : COLORS.ink,
          L.RIGHT - L.MENU_TEXT_X,
        ),
      );
      if (menuItems.length > L.MENU_VISIBLE_ROWS)
        counter = `${Math.floor(s.selected / L.MENU_VISIBLE_ROWS) + 1}/${Math.ceil(menuItems.length / L.MENU_VISIBLE_ROWS)}`;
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
