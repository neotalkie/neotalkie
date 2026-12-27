package com.neotalkie.audiolink;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.security.SecureRandom;
import java.util.Locale;

/** Stable Bluetooth speaker broadcast name: {@code NEO SPEAKER-XXXX}. */
final class SpeakerIdentity {
  static final String PREFIX = SpeakerName.PREFIX;
  private static final String PREFS = "speaker_identity";
  private static final String KEY_SUFFIX = "fallbackSuffix";

  static String deviceName(Context context) {
    String suffix = SpeakerName.suffixFromSerial(Build.SERIAL);
    if (suffix == null) {
      SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
      suffix = prefs.getString(KEY_SUFFIX, "");
      if (suffix.isEmpty()) {
        suffix = String.format(Locale.US, "%04X", new SecureRandom().nextInt(65536));
        prefs.edit().putString(KEY_SUFFIX, suffix).apply();
      }
    }
    return SpeakerName.format(suffix);
  }

  private SpeakerIdentity() {}
}
