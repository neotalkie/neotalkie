package com.neotalkie.device;

import android.content.Context;

/** First-entry AI usage notice acceptance state and shared copy pages for the 160x128 screen. */
final class TalkNotice {
  static final int VERSION = 1;
  private static final String PREFS = "neotalkie_talk_notice";
  private static final String KEY_ACCEPTED_VERSION = "accepted_version";

  static final class Page {
    final String title;
    final String[] lines;

    Page(String title, String... lines) {
      this.title = title;
      this.lines = lines;
    }
  }

  static final Page[] PAGES = {
    new Page("AI使用须知", "本应用为AI语音工具", "非真人对讲亦非陪伴", "AI回答仅供参考风险自担"),
    new Page("儿童与场景", "禁用于应急医疗等场景", "勿作儿童独立陪伴工具", "未成年人须监护人引导"),
    new Page("数据与合规", "须自备合规第三方密钥", "仅按住PTT采音直连云端", "项目不收集录音与密钥")
  };

  static boolean accepted(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_ACCEPTED_VERSION, 0) >= VERSION;
  }

  static void accept(Context context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt(KEY_ACCEPTED_VERSION, VERSION).apply();
  }
}
