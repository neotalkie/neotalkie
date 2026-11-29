package com.neotalkie.device;

import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import java.lang.reflect.Method;

/** Restore muted playback at the first audible step on an explicit encoder turn. */
final class RotaryVolume {
  static boolean recover(AudioManager audio, int stream) {
    if (Build.VERSION.SDK_INT >= 23) {
      if (!audio.isStreamMute(stream)) return false;
      audio.setStreamVolume(stream, 1, 0);
      audio.adjustStreamVolume(stream, AudioManager.ADJUST_UNMUTE, 0);
      return true;
    }
    // Android 5.1 keeps mute counts by Binder token. A shell/system mute uses
    // null, while AudioManager.setStreamMute(false) passes the app's own token.
    try {
      Method getService = AudioManager.class.getDeclaredMethod("getService");
      getService.setAccessible(true);
      Object service = getService.invoke(null);
      Class<?> api = Class.forName("android.media.IAudioService");
      if (!(Boolean) api.getMethod("isStreamMute", int.class).invoke(service, stream))
        return false;
      Method mute = api.getMethod("setStreamMute", int.class, boolean.class, IBinder.class);
      audio.setStreamVolume(stream, 1, 0);
      mute.invoke(service, stream, false, null);
      return true;
    } catch (ReflectiveOperationException | SecurityException e) {
      Log.w("RotaryVolume", "Legacy stream mute control unavailable", e);
      return false;
    }
  }
}
