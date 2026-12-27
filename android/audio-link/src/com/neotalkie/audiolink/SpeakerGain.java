package com.neotalkie.audiolink;

/**
 * Pure Java millibel attenuation curve for Bluetooth speaker mode on high-gain walkie-talkie
 * speakers (e.g. B5 5-step STREAM_MUSIC). Clamped to the device Equalizer's supported band range.
 */
final class SpeakerGain {
  static short attenuationMb(int level, int maxLevel, short minBandMb, short maxBandMb) {
    if (level <= 0 || maxLevel <= 0) return 0;
    int target;
    if (level == 1) {
      target = -1200;
    } else if (level == 2) {
      target = -900;
    } else if (level == 3) {
      target = -600;
    } else if (level == 4) {
      target = -300;
    } else {
      target = -200;
    }
    if (target < minBandMb) target = minBandMb;
    if (target > maxBandMb) target = maxBandMb;
    return (short) target;
  }

  private SpeakerGain() {}
}
