package com.neotalkie.lanlink;

import java.security.SecureRandom;

/**
 * Handset-first 6-digit confirmation code manager.
 * The code remains valid until a PC authenticates or the handset sleeps/exits.
 * Once a PC authenticates, the code is invalidated and the session is exclusive.
 */
final class LanAuth {
  static final int MAX_FAILURES = 5;
  static final long COOLDOWN_MS = 2000L;

  interface CodeSource {
    String nextCode();
  }

  static final class Result {
    final boolean ok;
    final String reason;
    final boolean rotated;

    Result(boolean ok, String reason, boolean rotated) {
      this.ok = ok;
      this.reason = reason;
      this.rotated = rotated;
    }
  }

  private final CodeSource source;
  private String code;
  private boolean connected;
  private int failures;
  private long cooldownUntil;

  LanAuth() {
    this(new CodeSource() {
      private final SecureRandom random = new SecureRandom();
      public String nextCode() {
        return String.format(java.util.Locale.US, "%06d", random.nextInt(1000000));
      }
    });
  }

  LanAuth(CodeSource source) {
    this.source = source;
    this.code = sanitize(source.nextCode());
  }

  synchronized String code() {
    return code;
  }

  synchronized String formattedCode() {
    if (code == null || code.length() != 6) return "------";
    return code.substring(0, 3) + " " + code.substring(3);
  }

  synchronized boolean isConnected() {
    return connected;
  }

  synchronized String rotate() {
    code = sanitize(source.nextCode());
    connected = false;
    failures = 0;
    cooldownUntil = 0;
    return code;
  }

  synchronized Result verify(String candidate, long nowMs) {
    if (connected) return new Result(false, "already_connected", false);
    if (nowMs < cooldownUntil) return new Result(false, "rate_limited", false);
    String normalized = sanitize(candidate);
    if (normalized.length() == 6 && constantTimeEquals(code, normalized)) {
      connected = true;
      failures = 0;
      cooldownUntil = 0;
      code = "";
      return new Result(true, "ok", false);
    }
    failures++;
    if (failures >= MAX_FAILURES) {
      code = sanitize(source.nextCode());
      failures = 0;
      cooldownUntil = nowMs + COOLDOWN_MS;
      return new Result(false, "code_rotated", true);
    }
    return new Result(false, "invalid_code", false);
  }

  synchronized String disconnect() {
    connected = false;
    return rotate();
  }

  private static String sanitize(String raw) {
    if (raw == null) return "";
    StringBuilder out = new StringBuilder(6);
    for (int i = 0; i < raw.length(); i++) {
      char c = raw.charAt(i);
      if (c >= '0' && c <= '9') out.append(c);
    }
    return out.toString();
  }

  private static boolean constantTimeEquals(String a, String b) {
    if (a == null || b == null || a.length() != b.length()) return false;
    int diff = 0;
    for (int i = 0; i < a.length(); i++) diff |= a.charAt(i) ^ b.charAt(i);
    return diff == 0;
  }
}
