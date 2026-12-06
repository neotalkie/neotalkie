package com.neotalkie.device;

import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.SSLException;

/** Safe, bounded diagnostics: never display provider bodies, credentials or exception messages. */
final class ServiceCheckResult {
  private static final Pattern SAFE_CODE = Pattern.compile("[A-Za-z0-9._-]{2,48}");
  private static final Pattern JSON_CODE = Pattern.compile("\"code\"\\s*:\\s*\"([A-Za-z0-9._-]{2,48})\"");
  private static final Pattern INLINE_CODE = Pattern.compile("\\bcode:([A-Za-z0-9._-]{2,48})");

  final String name, message, detail, code;
  final boolean success;
  final long elapsedMs;

  ServiceCheckResult(String name, boolean success, String message, String detail, long elapsedMs) {
    this(name, success, message, detail, "", elapsedMs);
  }

  ServiceCheckResult(
      String name, boolean success, String message, String detail, String code, long elapsedMs) {
    this.name = name;
    this.success = success;
    this.message = message;
    this.detail = detail;
    this.code = code == null ? "" : code;
    this.elapsedMs = elapsedMs;
  }

  static String summaryLine(ServiceCheckResult r) {
    if (r.success) return r.name + UiContract.T_TEXT_004;
    if (!r.code.isEmpty()) return r.name + " " + r.code;
    return r.name + UiContract.T_TEXT_003;
  }

  static String httpError(int code) {
    if (code == 401 || code == 403) return UiContract.T_TEXT_144;
    if (code == 429) return UiContract.T_TEXT_127;
    if (code >= 500) return UiContract.T_TEXT_060;
    return UiContract.T_TEXT_048;
  }

  static String httpDetail(int status, String apiCode) {
    String shortCode = shortenCode(apiCode);
    return shortCode.isEmpty() ? "HTTP " + status : "HTTP " + status + " " + shortCode;
  }

  static String speechFrameMessage(int errorCode, String apiCode) {
    if ("AgentPlanDeductNotEnabled".equals(shortenCode(apiCode))) return UiContract.T_TEXT_144;
    return UiContract.T_TEXT_059;
  }

  static String speechFrameDetail(int errorCode, String apiCode) {
    String shortCode = shortenCode(apiCode);
    if (errorCode != 0) {
      return shortCode.isEmpty() ? "CODE " + errorCode : errorCode + " " + shortCode;
    }
    return shortCode.isEmpty() ? UiContract.T_TEXT_125 : shortCode;
  }

  static String extractErrorCode(String body) {
    if (body == null || body.isEmpty()) return "";
    Matcher jm = JSON_CODE.matcher(body);
    if (jm.find()) {
      String c = sanitizeCode(jm.group(1));
      if (!c.isEmpty()) return c;
    }
    Matcher im = INLINE_CODE.matcher(body);
    String fallback = "";
    while (im.find()) {
      String c = sanitizeCode(im.group(1));
      if (c.isEmpty()) continue;
      if (!isDigitsOnly(c)) return c;
      if (fallback.isEmpty()) fallback = c;
    }
    return fallback;
  }

  private static boolean isDigitsOnly(String s) {
    for (int i = 0; i < s.length(); i++) {
      char ch = s.charAt(i);
      if (ch < '0' || ch > '9') return false;
    }
    return !s.isEmpty();
  }

  static String shortenCode(String apiCode) {
    String safe = sanitizeCode(apiCode);
    if (safe.isEmpty()) return "";
    int dot = safe.lastIndexOf('.');
    if (dot >= 0 && dot + 1 < safe.length()) safe = safe.substring(dot + 1);
    return safe;
  }

  private static String sanitizeCode(String raw) {
    if (raw == null) return "";
    String s = raw.trim();
    if (!SAFE_CODE.matcher(s).matches()) return "";
    String lower = s.toLowerCase();
    if (lower.contains("secret") || lower.contains("token") || lower.contains("bearer") || lower.startsWith("ark-"))
      return "";
    return s;
  }

  static String networkError(Throwable error) {
    for (int depth = 0; error != null && depth < 8; depth++, error = error.getCause()) {
      if (error instanceof UnknownHostException) return UiContract.T_TEXT_023;
      if (error instanceof SocketTimeoutException) return UiContract.T_TEXT_142;
      if (error instanceof SSLException) return UiContract.T_TEXT_027;
    }
    return UiContract.T_TEXT_108;
  }
}
