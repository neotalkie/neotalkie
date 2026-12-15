package com.neotalkie.device;

import android.content.Context;
import java.io.*;
import org.json.JSONObject;

final class Config {
  final String apiMode, llmApiKey, speechApiKey, model, speaker, prompt;
  final boolean webSearch;
  final String channelId,channelName;
  final long contextMs;
  final int replySeconds;
  final Context context;

  Config(Context c) throws Exception {
    this(c, CompanionConfig.read(c));
  }

  static String systemPrompt(Context c) throws IOException {
    try (InputStream in = c.getAssets().open("prompt.txt")) {
      return read(in).trim();
    }
  }

  Config(Context c, JSONObject o) throws Exception {
    context=c.getApplicationContext();
    JSONObject channel=CompanionConfig.active(o);
    channelId=channel.getString("id");channelName=channel.getString("name");
    replySeconds = channel.getInt("replySeconds");
    contextMs=channel.getInt("contextMin")*60000L;
    apiMode = ApiMode.requireValid(o.getString("apiMode"));
    // Agent Plan disabled: llmApiKey = speechApiKey = CompanionConfig.resolveAgentPlanKey(o);
    llmApiKey = CompanionConfig.resolveArkKey(o);
    speechApiKey = CompanionConfig.resolveSpeechKey(o);
    model = o.optString("model", "");
    if (model.trim().isEmpty()) throw new IOException("Missing model or endpoint ID");
    speaker = channel.getString("speaker");
    if (!SeedTts3.validVoice(speaker)) throw new IOException("请选择豆包 3.0 音色");
    webSearch = o.optBoolean("webSearch", true);
    prompt =
        systemPrompt(c).replace("{replySeconds}", Integer.toString(replySeconds))
        + "\n频道指令：\n" + channel.getString("systemPrompt")
        + "\n输出要求：正文只用纯文本口语，不要使用任何Markdown格式或符号（如**、*、#、`、表格或项目符号），控制在"
        + replySeconds
        + "秒内说完（约"
        + (4 * replySeconds)
        + "个汉字或"
        + (2 * replySeconds)
        + "个英文单词以内），直接回答重点。回答末尾另附 <topic>主题</topic>，用一至六个汉字概括用户这次说的内容。标签内仅写主题。";
  }

  static String read(InputStream in) throws IOException {
    try {
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      byte[] buf = new byte[4096];
      int n;
      while ((n = in.read(buf)) != -1) {
        if (b.size() + n > 65536) throw new IOException("配置文件过大");
        b.write(buf, 0, n);
      }
      return new String(b.toByteArray(), Protocol.UTF8);
    } finally {
      in.close();
    }
  }
}
