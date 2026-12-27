package com.neotalkie.device;

import android.content.Context;
import java.util.ArrayList;
import java.util.List;

/** First-entry AI usage notice acceptance state and auto-wrapped pages for the 160x128 screen. */
final class TalkNotice {
  static final int VERSION = 1;
  private static final String PREFS = "neotalkie_talk_notice";
  private static final String KEY_ACCEPTED_VERSION = "accepted_version";

  interface LineBreaker {
    int breakLine(String text, int start, int end);
  }

  static final class Page {
    final String title;
    final String[] lines;

    Page(String title, String... lines) {
      this.title = title;
      this.lines = lines;
    }
  }

  static final Page[] PAGES = {
    new Page("AI使用须知", "本应用为AI语音工具，非真人对讲亦非陪伴。AI回答仅供参考，使用风险自担。"),
    new Page("儿童与场景", "禁用于应急、医疗等关键场景，勿作儿童独立陪伴工具，未成年人须在监护人引导下使用。"),
    new Page("数据与合规", "须自备合规第三方模型密钥；仅按住PTT时采音并直连云端，本项目不收集录音与密钥。")
  };

  /**
   * Wrap every paragraph to the measured display width and split into N-line pages keeping the same
   * section title, so no character is truncated with an ellipsis before moving to the next section.
   */
  static List<Page> paginate(LineBreaker breaker, int maxLinesPerPage) {
    int perPage = Math.max(1, maxLinesPerPage);
    ArrayList<Page> out = new ArrayList<>();
    for (Page section : PAGES) {
      ArrayList<String> wrapped = new ArrayList<>();
      for (String raw : section.lines) {
        if (raw == null || raw.isEmpty()) continue;
        int start = 0;
        while (start < raw.length()) {
          int count = breaker.breakLine(raw, start, raw.length());
          if (count <= 0) count = 1;
          int end = Math.min(raw.length(), start + count);
          wrapped.add(raw.substring(start, end));
          start = end;
        }
      }
      for (int i = 0; i < wrapped.size(); i += perPage) {
        int end = Math.min(i + perPage, wrapped.size());
        out.add(new Page(section.title, wrapped.subList(i, end).toArray(new String[0])));
      }
    }
    return out;
  }

  static boolean accepted(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_ACCEPTED_VERSION, 0) >= VERSION;
  }

  static void accept(Context context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt(KEY_ACCEPTED_VERSION, VERSION).apply();
  }
}
