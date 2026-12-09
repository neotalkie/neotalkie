package com.neotalkie.device;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;

/**
 * Shared footer key-hint renderer.
 *
 * <p>On M1 ({@code mx_b5}), renders the original {@code MENU ...} / {@code EXIT ...} text labels
 * verbatim. On S1 ({@code ym_258}), replaces the leading {@code MENU} / {@code EXIT} token with
 * crisp pixel icons matching the green call key (left) and red hangup key (right).
 */
public final class KeyHintBar {
  public static final int ICON_WIDTH = 14;
  public static final int ICON_HEIGHT = 8;
  public static final int ICON_GAP = 4;

  private static final int C_CALL_GREEN = 0xFF2BD96B;
  private static final int C_HANGUP_RED = 0xFFFF4D4F;

  private static final Bitmap CALL_ICON = handsetIcon(C_CALL_GREEN, false);
  private static final Bitmap HANGUP_ICON = handsetIcon(C_HANGUP_RED, true);

  private KeyHintBar() {}

  private static Bitmap handsetIcon(int color, boolean powerMark) {
    Bitmap bitmap = Bitmap.createBitmap(ICON_WIDTH, ICON_HEIGHT, Bitmap.Config.ARGB_8888);
    bitmap.setDensity(Bitmap.DENSITY_NONE);
    Canvas c = new Canvas(bitmap);
    Paint p = new Paint();
    p.setColor(color);
    // Horizontal handset silhouette matching S1 green call / red hangup physical keys.
    c.drawRect(2, 0, 12, 1, p);
    c.drawRect(1, 1, 13, 2, p);
    c.drawRect(0, 2, 3, 7, p);
    c.drawRect(11, 2, 14, 7, p);
    c.drawRect(0, 5, 4, 7, p);
    c.drawRect(10, 5, 14, 7, p);
    c.drawRect(1, 7, 4, 8, p);
    c.drawRect(10, 7, 13, 8, p);
    if (powerMark) {
      c.drawRect(6, 4, 8, 6, p);
    }
    return bitmap;
  }

  public static String adaptPrompt(String text) {
    return DeviceKeys.profile().adaptKeyPrompt(text);
  }

  private static Bitmap iconFor(String hint) {
    if (hint == null || !DeviceKeys.profile().usesCallKeyHints()) return null;
    if (hint.startsWith("MENU")) return CALL_ICON;
    if (hint.startsWith("EXIT")) return HANGUP_ICON;
    return null;
  }

  private static String labelFor(String hint, Bitmap icon) {
    if (hint == null) return "";
    if (icon == CALL_ICON) return DeviceProfile.stripHintPrefix(hint, "MENU");
    if (icon == HANGUP_ICON) return DeviceProfile.stripHintPrefix(hint, "EXIT");
    return hint;
  }

  public static float measure(Paint paint, String hint, int textSize) {
    paint.setTextSize(textSize);
    Bitmap icon = iconFor(hint);
    String label = labelFor(hint, icon);
    float textW = label.isEmpty() ? 0f : paint.measureText(label);
    if (icon == null) return textW;
    return label.isEmpty() ? ICON_WIDTH : ICON_WIDTH + ICON_GAP + textW;
  }

  public static float rightLeft(Paint paint, String hint, float rightEdge, int textSize) {
    return rightEdge - measure(paint, hint, textSize);
  }

  public static void drawLeft(
      Canvas c,
      Paint paint,
      String hint,
      float x,
      float baselineY,
      int textSize,
      int textColor,
      int maxWidth) {
    if (hint == null || hint.isEmpty()) return;
    Bitmap icon = iconFor(hint);
    String label = labelFor(hint, icon);
    float textX = x;
    int textMaxWidth = maxWidth;
    if (icon != null) {
      int iconTop = Math.round(baselineY) - ICON_HEIGHT - 1;
      c.drawBitmap(icon, Math.round(x), iconTop, null);
      textX = x + ICON_WIDTH + ICON_GAP;
      textMaxWidth = Math.max(0, maxWidth - ICON_WIDTH - ICON_GAP);
    }
    if (!label.isEmpty() && textMaxWidth > 0) {
      drawTruncatedText(c, paint, label, textX, baselineY, textSize, textColor, textMaxWidth);
    }
  }

  public static void drawRight(
      Canvas c,
      Paint paint,
      String hint,
      float rightEdge,
      float baselineY,
      int textSize,
      int textColor,
      int maxWidth) {
    if (hint == null || hint.isEmpty()) return;
    float totalW = Math.min(maxWidth, measure(paint, hint, textSize));
    drawLeft(c, paint, hint, rightEdge - totalW, baselineY, textSize, textColor, maxWidth);
  }

  private static void drawTruncatedText(
      Canvas c,
      Paint paint,
      String s,
      float x,
      float y,
      int size,
      int color,
      int width) {
    paint.setTextSize(size);
    paint.setColor(color);
    if (paint.measureText(s) > width) {
      int end = paint.breakText(s, true, Math.max(0f, width - paint.measureText("…")), null);
      s = s.substring(0, end) + "…";
    }
    c.drawText(s, x, y, paint);
  }
}
