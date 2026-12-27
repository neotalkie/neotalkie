// Minimal 160x128 pixel screen renderer powered directly by tokens/radio.json & tokens/bitmaps.json.

const FONT_STACK = '"Radio Latin", "Radio CJK", sans-serif';

export function drawBitmap(ctx, rows, width, x, y, color, scale = 1) {
  ctx.fillStyle = color;
  for (let r = 0; r < rows.length; r++) {
    const mask = rows[r];
    for (let c = 0; c < width; c++) {
      if ((mask >> (width - 1 - c)) & 1) {
        ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }
}

export function drawClock(ctx, bitmaps, text, x, y, color, scale = 2) {
  const { width, glyphs } = bitmaps.digits;
  let cursor = x;
  for (const ch of text) {
    if (ch === ":") {
      ctx.fillStyle = color;
      ctx.fillRect(cursor, y + scale, scale, scale);
      ctx.fillRect(cursor, y + scale * 3, scale, scale);
      cursor += scale * 2;
    } else if (ch >= "0" && ch <= "9") {
      drawBitmap(ctx, glyphs[Number(ch)], width, cursor, y, color, scale);
      cursor += (width + 1) * scale;
    }
  }
}

function drawStatusBar(ctx, tokens, bitmaps, { clock, compact = true }) {
  const C = tokens.colors;
  const L = tokens.layout;
  const h = compact ? L.HEADER_COMPACT_HEIGHT : L.HEADER_STANDARD_HEIGHT;

  if (compact) {
    drawClock(ctx, bitmaps, clock, 6, 4, C.WHITE, 1);
    // Compact battery icon (14x7)
    ctx.strokeStyle = C.INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(126.5, 4.5, 13, 6);
    ctx.fillStyle = C.INK;
    ctx.fillRect(140, 6, 1, 3);
    ctx.fillRect(128, 6, 9, 3);
    // Compact Wi-Fi arcs
    ctx.fillRect(150, 9, 2, 2);
    ctx.strokeRect(148.5, 6.5, 5, 1);
    ctx.strokeRect(146.5, 4.5, 9, 1);
    ctx.fillStyle = C.HEADER_COMPACT_EDGE;
    ctx.fillRect(0, h - 1, L.WIDTH, 1);
  } else {
    drawClock(ctx, bitmaps, clock, 6, 5, C.WHITE, 2);
    // Standard vertical battery + charging bolt
    ctx.strokeStyle = C.WHITE;
    ctx.lineWidth = 1;
    ctx.strokeRect(102.5, 6.5, 9, 14);
    ctx.fillStyle = C.WHITE;
    ctx.fillRect(105, 4, 4, 2);
    ctx.fillStyle = C.CHARGING_FILL;
    ctx.fillRect(104, 10, 6, 9);
    // Wi-Fi dot + 2 bars
    ctx.fillStyle = C.WHITE;
    ctx.fillRect(124, 17, 3, 3);
    ctx.fillRect(121, 13, 9, 2);
    ctx.fillRect(118, 9, 15, 2);
    ctx.fillStyle = C.WHITE;
    ctx.fillRect(6, h - 1, L.WIDTH - 12, 1);
  }
}

function drawFooter(ctx, tokens, leftText, rightText) {
  const C = tokens.colors;
  const L = tokens.layout;
  ctx.fillStyle = C.WAIT_BG;
  ctx.fillRect(0, L.STATUS_FOOTER_TOP, L.WIDTH, L.HEIGHT - L.STATUS_FOOTER_TOP);
  ctx.fillStyle = C.HEADER_COMPACT_EDGE;
  ctx.fillRect(0, L.STATUS_FOOTER_TOP, L.WIDTH, 1);

  ctx.font = `${L.STATUS_HINT_FONT}px ${FONT_STACK}`;
  ctx.fillStyle = C.INK;
  if (leftText) ctx.fillText(leftText, L.STATUS_HINT_X, L.STATUS_FOOTER_Y);
  if (rightText) {
    const w = ctx.measureText(rightText).width;
    ctx.fillText(rightText, L.WIDTH - 8 - w, L.STATUS_FOOTER_Y);
  }
}

export function renderScreen(ctx, tokens, bitmaps, state) {
  const C = tokens.colors;
  const L = tokens.layout;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.BG;
  ctx.fillRect(0, 0, L.WIDTH, L.HEIGHT);

  if (state.template === "home") {
    drawStatusBar(ctx, tokens, bitmaps, { clock: state.clock, compact: true });
    // Centered pixel tile
    const tileX = Math.floor((L.WIDTH - L.HOME_TILE_SIZE) / 2);
    ctx.fillStyle = C.HOME_ICON;
    ctx.fillRect(tileX, L.HOME_TILE_Y, L.HOME_TILE_SIZE, L.HOME_TILE_SIZE);
    ctx.strokeStyle = C.PTT;
    ctx.lineWidth = 2;
    ctx.strokeRect(tileX + 1, L.HOME_TILE_Y + 1, L.HOME_TILE_SIZE - 2, L.HOME_TILE_SIZE - 2);
    // Simple pixel echo mark inside tile
    ctx.fillStyle = C.SELECTION;
    ctx.fillRect(tileX + 14, L.HOME_TILE_Y + 17, 3, 10);
    ctx.fillStyle = C.PTT;
    ctx.fillRect(tileX + 21, L.HOME_TILE_Y + 13, 3, 18);
    ctx.fillRect(tileX + 28, L.HOME_TILE_Y + 10, 3, 24);
    // Centered title & description
    ctx.textAlign = "center";
    ctx.font = `${L.HOME_TITLE_FONT}px ${FONT_STACK}`;
    ctx.fillStyle = C.WHITE;
    ctx.fillText(state.title, L.WIDTH / 2, L.HOME_TITLE_Y);
    ctx.font = `${L.HOME_DESC_FONT}px ${FONT_STACK}`;
    ctx.fillStyle = C.HOME_DESC;
    ctx.fillText(state.body, L.WIDTH / 2, L.HOME_DESC_Y);
    ctx.textAlign = "left";
    // Page index dots on right
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === state.selected ? C.SELECTION : C.HOME_DOT_IDLE;
      ctx.fillRect(152, 40 + i * 10, 3, i === state.selected ? 7 : 4);
    }
    drawFooter(ctx, tokens, "MENU 进入", "上下切换");
  } else if (state.template === "menu") {
    drawStatusBar(ctx, tokens, bitmaps, { clock: state.clock, compact: true });
    const items = state.body
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, L.MENU_VISIBLE_ROWS);
    items.forEach((label, idx) => {
      const top = L.MENU_TOP + idx * L.MENU_ROW_HEIGHT - 8;
      const active = idx === state.selected;
      if (active) {
        ctx.fillStyle = C.SELECTION;
        ctx.fillRect(4, top, L.WIDTH - 8, L.MENU_ROW_HEIGHT - 2);
      }
      ctx.font = `${L.MENU_FONT}px ${FONT_STACK}`;
      ctx.fillStyle = active ? C.WHITE : C.INK;
      ctx.fillText(label, L.MENU_TEXT_X, top + 17);
    });
    drawFooter(ctx, tokens, "MENU 确认", "EXIT 返回");
  } else if (state.template === "status") {
    drawStatusBar(ctx, tokens, bitmaps, { clock: state.clock, compact: true });
    // Left PTT teal accent bar
    ctx.fillStyle = C.PTT;
    ctx.fillRect(L.STATUS_TITLE_X, 28, 3, 62);
    ctx.font = `${L.STATUS_ROW_FONT}px ${FONT_STACK}`;
    ctx.fillStyle = C.PTT;
    ctx.fillText(state.title, L.STATUS_TITLE_X + 8, 41);
    const lines = state.body.split("\n");
    ctx.font = `${L.STATUS_TITLE_FONT}px ${FONT_STACK}`;
    ctx.fillStyle = C.WHITE;
    ctx.fillText(lines[0] || "", L.STATUS_TITLE_X + 8, 66);
    ctx.font = `${L.STATUS_ROW_FONT}px ${FONT_STACK}`;
    ctx.fillStyle = C.HOME_DESC;
    ctx.fillText(lines[1] || "", L.STATUS_TITLE_X + 8, 86);
    drawFooter(ctx, tokens, "", "EXIT 返回");
  } else {
    // Talk / large-type screen
    drawStatusBar(ctx, tokens, bitmaps, { clock: state.clock, compact: false });
    // PTT vertical capsule on left
    ctx.strokeStyle = C.PTT;
    ctx.lineWidth = 2;
    ctx.strokeRect(9, L.PTT_Y + 1, 10, 42);
    ctx.fillStyle = C.METER;
    ctx.fillRect(L.METER_X, L.METER_Y + 4, L.METER_WIDTH, L.METER_HEIGHT - 4);
    // 20px two-line body text
    const lines = state.body.split("\n");
    ctx.font = `${L.FONT_BODY}px ${FONT_STACK}`;
    ctx.fillStyle = C.PTT;
    ctx.fillText(state.title, L.CONTENT_X, L.TEXT_BASELINE);
    ctx.fillStyle = C.WHITE;
    ctx.fillText(lines[0] || "", L.CONTENT_X, L.TEXT_BASELINE + L.LINE_HEIGHT);
    // Channel footer
    ctx.fillStyle = C.WHITE;
    ctx.font = `${L.FOOTER_FONT}px ${FONT_STACK}`;
    ctx.fillText("① 默认频道", 10, L.STATUS_FOOTER_Y - 2);
  }
}
