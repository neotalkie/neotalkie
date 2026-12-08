package com.neotalkie.device;

/**
 * Pure geometry calculator for {@link VolumeStrip} segments on the 160x128 logical canvas.
 *
 * <p>Preserves exact M1 (5-step) bar pixels while reserving dynamic room for wider labels such as
 * {@code "15/15"} so segments never overlap the numeric readout.
 */
public final class VolumeStripLayout {
  static final int BAR_LEFT = 6;
  static final int VALUE_RIGHT = 154;
  static final int DEFAULT_BAR_RIGHT = 117;
  static final int VALUE_GAP = 4;
  static final int MAX_SEGMENTS = 15;

  public final int segments;
  public final int valueLeft;
  public final int barRight;
  public final int[] segmentLefts;
  public final int[] segmentRights;

  private VolumeStripLayout(
      int segments, int valueLeft, int barRight, int[] segmentLefts, int[] segmentRights) {
    this.segments = segments;
    this.valueLeft = valueLeft;
    this.barRight = barRight;
    this.segmentLefts = segmentLefts;
    this.segmentRights = segmentRights;
  }

  public static VolumeStripLayout compute(int maximum, int valueWidth) {
    int safeWidth = Math.max(0, valueWidth);
    int valueLeft = VALUE_RIGHT - safeWidth;
    int barRight =
        safeWidth > 0 ? Math.min(DEFAULT_BAR_RIGHT, valueLeft - VALUE_GAP) : DEFAULT_BAR_RIGHT;
    if (maximum <= 0) {
      return new VolumeStripLayout(0, valueLeft, barRight, new int[0], new int[0]);
    }
    int segments = Math.min(maximum, MAX_SEGMENTS);
    int gap = segments >= 10 ? 2 : 3;
    int span = Math.max(segments, barRight - BAR_LEFT + gap);
    float step = (float) span / segments;
    int[] lefts = new int[segments];
    int[] rights = new int[segments];
    for (int i = 0; i < segments; i++) {
      int left = Math.round(BAR_LEFT + i * step);
      int right = Math.round(BAR_LEFT + (i + 1) * step) - gap;
      if (right <= left) right = left + 1;
      if (right > barRight) right = barRight;
      if (left >= right) left = Math.max(BAR_LEFT, right - 1);
      lefts[i] = left;
      rights[i] = right;
    }
    return new VolumeStripLayout(segments, valueLeft, barRight, lefts, rights);
  }
}
