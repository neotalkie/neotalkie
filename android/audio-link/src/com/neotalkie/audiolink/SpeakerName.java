package com.neotalkie.audiolink;

/** Pure Java Bluetooth speaker name formatting ({@code NeoSpeaker-XXXX}), testable on host. */
final class SpeakerName {
  static final String PREFIX = "NeoSpeaker-";

  static String format(String suffix) {
    return PREFIX + suffix;
  }

  static String suffixFromSerial(String serial) {
    if (serial == null) return null;
    String trimmed = serial.trim();
    if (trimmed.isEmpty() || "unknown".equalsIgnoreCase(trimmed)) return null;
    StringBuilder clean = new StringBuilder(trimmed.length());
    for (int i = 0; i < trimmed.length(); i++) {
      char ch = trimmed.charAt(i);
      if ((ch >= '0' && ch <= '9')
          || (ch >= 'a' && ch <= 'z')
          || (ch >= 'A' && ch <= 'Z')) {
        clean.append(Character.toUpperCase(ch));
      }
    }
    if (clean.length() < 4) return null;
    return clean.substring(clean.length() - 4);
  }

  private SpeakerName() {}
}
