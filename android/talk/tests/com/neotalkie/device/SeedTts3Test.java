package com.neotalkie.device;

import java.io.IOException;
import java.util.Arrays;
import okhttp3.Request;
import org.json.JSONObject;

public final class SeedTts3Test {
  static void check(boolean condition) {
    if (!condition) throw new AssertionError();
  }

  public static void main(String[] args) throws Exception {
    String voice = "multi_male_jamie_v3_uranus_bigtts";
    check(!SeedTts3.validVoice("") && !SeedTts3.validVoice("zh_female_vv_uranus_bigtts"));
    check(!SeedTts3.validVoice(voice + "/../"));
    Request request = SeedTts3.request(voice, "fixture");
    check(
        request
            .url()
            .toString()
            .equals(
                "https://voice.cn-beijing.volces.com/api/v3/text-to-speech/"
                    + voice
                    + "/streaming-input"));
    check(
        "fixture".equals(request.header("X-Api-Key"))
            && request.header("X-Api-Resource-Id") == null);
    JSONObject init = new JSONObject(SeedTts3.init());
    check("doubao-seed-tts-3.0".equals(init.getString("model_id")));
    check("auto".equals(init.getString("language_code")));
    check("pcm".equals(init.getJSONObject("output_format").getString("format")));
    check(init.getJSONObject("output_format").getInt("sample_rate") == 24000);
    SeedTts3.ready("{\"event\":\"ready\"}");
    String sample = "Hi, \"你好\"!";
    check(sample.equals(new JSONObject(SeedTts3.text(sample)).getString("content")));
    check(
        Arrays.equals(
            new byte[] {1, 2}, SeedTts3.audio("{\"event\":\"audio\",\"audio\":\"AQI=\"}")));
    check(
        SeedTts3.audio("{\"event\":\"final\",\"reason\":\"TTS_STREAM_FINAL_REASON_FLUSHED\"}")
                .length
            == 0);
    check(
        SeedTts3.audio("{\"event\":\"final\",\"reason\":\"TTS_STREAM_FINAL_REASON_CLOSED\"}")
            == null);
    for (String msg :
        new String[] {
          "{}",
          "{\"event\":\"audio\",\"audio\":\"AA==\"}",
          "{\"event\":\"audio\",\"audio\":\"!\"}",
          "{\"event\":\"final\"}",
          "{\"event\":\"error\",\"error\":{\"code\":\"invalid_voice\",\"message\":\"secret\"}}"
        }) {
      try {
        SeedTts3.audio(msg);
        throw new AssertionError(msg);
      } catch (IOException e) {
        check(!e.getMessage().contains("secret"));
      }
    }
    System.out.println("SeedTts3Test passed");
  }
}
