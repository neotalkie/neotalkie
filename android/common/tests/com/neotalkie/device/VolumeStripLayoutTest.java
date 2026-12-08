package com.neotalkie.device;

public final class VolumeStripLayoutTest {
  private static void check(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  public static void main(String[] args) {
    // M1: "5/5" -> width = -2 + 3 * 8 = 22px; must match historical 5-bar geometry exactly.
    VolumeStripLayout m1 = VolumeStripLayout.compute(5, 22);
    check(m1.segments == 5, "M1 segments");
    check(m1.valueLeft == 132, "M1 valueLeft");
    check(m1.segmentLefts[0] == 6 && m1.segmentRights[0] == 26, "M1 first segment");
    check(m1.segmentLefts[4] == 97 && m1.segmentRights[4] == 117, "M1 last segment");
    check(m1.segmentRights[4] < m1.valueLeft, "M1 no overlap");

    // S1: "15/15" -> width = -2 + 5 * 8 = 38px; must never overlap valueLeft (116).
    VolumeStripLayout s1 = VolumeStripLayout.compute(15, 38);
    check(s1.segments == 15, "S1 segments");
    check(s1.valueLeft == 116, "S1 valueLeft");
    check(s1.barRight <= s1.valueLeft - 4, "S1 safe gap before 15/15");
    for (int i = 0; i < s1.segments; i++) {
      check(s1.segmentRights[i] > s1.segmentLefts[i], "S1 positive segment width at " + i);
      check(s1.segmentRights[i] <= s1.barRight, "S1 right bound at " + i);
      if (i > 0) {
        check(s1.segmentLefts[i] > s1.segmentRights[i - 1], "S1 separated segments at " + i);
      }
    }

    // S1 single-digit: "0/15" -> width = -2 + 4 * 8 = 30px.
    VolumeStripLayout s1Zero = VolumeStripLayout.compute(15, 30);
    check(s1Zero.valueLeft == 124, "S1 0/15 valueLeft");
    check(s1Zero.segmentRights[14] <= s1Zero.valueLeft - 4, "S1 0/15 no overlap");

    VolumeStripLayout empty = VolumeStripLayout.compute(0, 0);
    check(empty.segments == 0, "zero max volume");
  }
}
