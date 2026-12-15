package com.neotalkie.device;

import java.io.IOException;
import java.util.UUID;
import okhttp3.Request;
import okio.ByteString;
import org.json.JSONException;
import org.json.JSONObject;

/** One JSON WebSocket per reply. ASR continues to use the binary speech protocol. */
final class SeedTts3 {
  static final String CLOSE = "{\"event\":\"close\"}";
  private static final String BASE = "wss://voice.cn-beijing.volces.com/api/v3/text-to-speech/";

  static boolean validVoice(String voice) {
    return voice.matches("multi_[a-zA-Z0-9_]+_v3_uranus_bigtts");
  }

  static Request request(String voice, String key) {
    if (!validVoice(voice)) throw new IllegalArgumentException("请选择豆包 3.0 音色");
    return new Request.Builder()
        .url(BASE + voice + "/streaming-input")
        .header("X-Api-Key", key)
        .header("X-Request-Id", UUID.randomUUID().toString())
        .build();
  }

  static String init() throws JSONException {
    return new JSONObject()
        .put("event", "init")
        .put("model_id", "doubao-seed-tts-3.0")
        .put("language_code", "auto")
        .put("output_format", new JSONObject().put("format", "pcm").put("sample_rate", 24000))
        .toString();
  }

  static String text(String delta) throws JSONException {
    return new JSONObject().put("event", "text").put("content", delta).toString();
  }

  static void ready(String message) throws IOException {
    if (!"ready".equals(parse(message).optString("event"))) throw new IOException("TTS 握手失败");
  }

  private static JSONObject parse(String message) throws IOException {
    try {
      JSONObject json = new JSONObject(message);
      if ("error".equals(json.getString("event"))) {
        JSONObject error = json.optJSONObject("error");
        String code = error == null ? "" : ServiceCheckResult.shortenCode(error.optString("code"));
        throw new IOException("TTS 服务错误 " + (code.isEmpty() ? "unknown" : code));
      }
      return json;
    } catch (JSONException e) {
      throw new IOException("TTS 消息格式错误");
    }
  }

  // null signals end of stream. A flush boundary must not stop playback.
  static byte[] audio(String message) throws IOException {
    JSONObject json = parse(message);
    switch (json.optString("event")) {
      case "audio":
        ByteString pcm = ByteString.decodeBase64(json.optString("audio", ""));
        if (pcm == null || pcm.size() == 0 || (pcm.size() & 1) != 0)
          throw new IOException("TTS 音频格式错误");
        return pcm.toByteArray();
      case "final":
        String reason = json.optString("reason");
        if ("TTS_STREAM_FINAL_REASON_CLOSED".equals(reason)) return null;
        if ("TTS_STREAM_FINAL_REASON_FLUSHED".equals(reason)) return new byte[0];
        throw new IOException("TTS 会话异常结束");
      case "alignment":
        return new byte[0];
      default:
        throw new IOException("TTS 消息格式错误");
    }
  }

  private SeedTts3() {}
}
