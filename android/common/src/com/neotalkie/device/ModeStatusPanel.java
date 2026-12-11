package com.neotalkie.device;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;

/**
 * Shared 160x128 mode-status screen (Plan A: left 3px status bar + 3 disciplined text tiers).
 * Reused by standalone device mode apps such as Bluetooth Speaker and Voice over Lan.
 */
public final class ModeStatusPanel extends View {
  private static final int C_META = 0xff9aa0a6;
  private static final int BAR_X = 8;
  private static final int BAR_W = 3;
  private static final int TEXT_X = 17;
  private static final int TEXT_MAX_W = 135;

  private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint pixelPaint = new Paint();
  private final StatusStrip statusStrip;
  private final Runnable onLeftAction;
  private final Runnable onRightAction;
  private VolumeStrip volumeStrip;

  private String eyebrow = "";
  private String primary = "";
  private String meta = "";
  private boolean ok = true;
  private String leftHint = "";
  private String rightHint = UiContract.T_STATUS_EXIT_KEY;

  public ModeStatusPanel(Context context, Runnable onLeftAction, Runnable onRightAction) {
    super(context);
    setFocusable(true);
    this.statusStrip = new StatusStrip(context, this, StatusStrip.Mode.COMPACT);
    this.onLeftAction = onLeftAction;
    this.onRightAction = onRightAction;
  }

  public void setVolumeStrip(VolumeStrip volumeStrip) {
    this.volumeStrip = volumeStrip;
  }

  public void startStatus() {
    statusStrip.start();
  }

  public void stopStatus() {
    statusStrip.stop();
  }

  public void setState(
      String eyebrow,
      String primary,
      String meta,
      boolean ok,
      String leftHint,
      String rightHint) {
    this.eyebrow = eyebrow == null ? "" : eyebrow;
    this.primary = primary == null ? "" : primary;
    this.meta = meta == null ? "" : meta;
    this.ok = ok;
    this.leftHint = leftHint == null ? "" : leftHint;
    this.rightHint = rightHint == null ? UiContract.T_STATUS_EXIT_KEY : rightHint;
    invalidate();
  }

  private void drawTextEllipsized(
      Canvas c, String s, float x, float y, int size, int color, int width) {
    if (s == null || s.isEmpty()) return;
    paint.setTextSize(size);
    paint.setColor(color);
    if (paint.measureText(s) > width) {
      int end = paint.breakText(s, true, width - paint.measureText("…"), null);
      s = s.substring(0, end) + "…";
    }
    c.drawText(s, x, y, paint);
  }

  @Override
  protected void onDraw(Canvas c) {
    c.save();
    c.scale(getWidth() / 160f, getHeight() / 128f);
    c.drawColor(UiContract.C_BG);
    statusStrip.draw(c);

    int accent = ok ? UiContract.C_PTT : UiContract.C_SELECTION;
    paint.setTextSize(11);
    String eyebrow1 = eyebrow;
    String eyebrow2 = "";
    if (!eyebrow.isEmpty() && paint.measureText(eyebrow) > TEXT_MAX_W) {
      int split = paint.breakText(eyebrow, true, TEXT_MAX_W, null);
      if (split > 0 && split < eyebrow.length()) {
        eyebrow1 = eyebrow.substring(0, split);
        eyebrow2 = eyebrow.substring(split).trim();
      }
    }
    boolean twoLineEyebrow = !eyebrow2.isEmpty();
    boolean hasMeta = meta != null && !meta.isEmpty();

    int barTop;
    int barBottom;
    int eyebrowY;
    int primaryY;
    int metaY;
    if (hasMeta) {
      barTop = twoLineEyebrow ? 24 : 29;
      barBottom = twoLineEyebrow ? 95 : 90;
      eyebrowY = twoLineEyebrow ? 35 : 40;
      primaryY = twoLineEyebrow ? 73 : 65;
      metaY = twoLineEyebrow ? 92 : 87;
    } else {
      barTop = twoLineEyebrow ? 31 : 38;
      barBottom = twoLineEyebrow ? 88 : 82;
      eyebrowY = twoLineEyebrow ? 42 : 49;
      primaryY = twoLineEyebrow ? 82 : 75;
      metaY = 0;
    }

    pixelPaint.setColor(accent);
    c.drawRect(BAR_X, barTop, BAR_X + BAR_W, barBottom, pixelPaint);

    drawTextEllipsized(c, eyebrow1, TEXT_X, eyebrowY, 11, accent, TEXT_MAX_W);
    if (twoLineEyebrow) {
      drawTextEllipsized(c, eyebrow2, TEXT_X, eyebrowY + 14, 11, accent, TEXT_MAX_W);
    }

    int primarySize = 17;
    paint.setTextSize(primarySize);
    while (primarySize > 13 && paint.measureText(primary) > TEXT_MAX_W) {
      primarySize -= 1;
      paint.setTextSize(primarySize);
    }
    drawTextEllipsized(c, primary, TEXT_X, primaryY, primarySize, UiContract.C_WHITE, TEXT_MAX_W);

    if (hasMeta) {
      drawTextEllipsized(c, meta, TEXT_X, metaY, 11, C_META, TEXT_MAX_W);
    }

    pixelPaint.setColor(UiContract.C_WAIT_BG);
    c.drawRect(0, UiContract.STATUS_FOOTER_TOP, UiContract.WIDTH, UiContract.HEIGHT, pixelPaint);
    pixelPaint.setColor(UiContract.C_WAIT_EDGE);
    c.drawRect(
        0,
        UiContract.STATUS_FOOTER_TOP,
        UiContract.WIDTH,
        UiContract.STATUS_FOOTER_TOP + 1,
        pixelPaint);

    if (!leftHint.isEmpty()) {
      KeyHintBar.drawLeft(
          c,
          paint,
          leftHint,
          UiContract.STATUS_HINT_X,
          UiContract.STATUS_FOOTER_Y,
          UiContract.STATUS_HINT_FONT,
          UiContract.C_INK,
          76);
    }
    if (!rightHint.isEmpty()) {
      KeyHintBar.drawRight(
          c,
          paint,
          rightHint,
          UiContract.RIGHT,
          UiContract.STATUS_FOOTER_Y,
          UiContract.STATUS_HINT_FONT,
          UiContract.C_INK,
          80);
    }
    if (volumeStrip != null) {
      volumeStrip.draw(c);
    }

    c.restore();
  }

  @Override
  public boolean onTouchEvent(MotionEvent event) {
    if (event.getAction() == MotionEvent.ACTION_UP) {
      float x = event.getX() * 160f / getWidth();
      float y = event.getY() * 128f / getHeight();
      if (y >= UiContract.STATUS_FOOTER_TOP) {
        float rightEdge =
            KeyHintBar.rightLeft(paint, rightHint, UiContract.RIGHT, UiContract.STATUS_HINT_FONT);
        if (x >= rightEdge) {
          if (onRightAction != null) onRightAction.run();
        } else if (!leftHint.isEmpty() && onLeftAction != null) {
          onLeftAction.run();
        }
      }
      performClick();
      return true;
    }
    return true;
  }

  @Override
  public boolean performClick() {
    super.performClick();
    return true;
  }
}
