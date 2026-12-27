package com.neotalkie.device;

import android.media.AudioManager;
import android.media.IAudioService;
import android.os.Build;
import android.os.IBinder;

public final class RotaryVolumeTest extends AudioManager implements IAudioService {
  private final int stream;
  private int level = 4;
  private boolean muted = true;

  RotaryVolumeTest(int stream) { this.stream = stream; }

  public boolean isStreamMute(int selected) {
    if (selected != stream) throw new AssertionError("wrong playback stream");
    return muted;
  }

  public void setStreamVolume(int selected, int index, int flags) {
    if (selected != stream || !muted) throw new AssertionError("unexpected volume change");
    level = index;
  }

  public void setStreamMute(int selected, boolean state, IBinder owner) {
    if (Build.VERSION.SDK_INT >= 23 || owner != null || state || selected != stream || level != 1)
      throw new AssertionError("expected legacy system mute release at the first step");
    muted = false;
  }

  public void adjustStreamVolume(int selected, int direction, int flags) {
    if (Build.VERSION.SDK_INT < 23 || direction != ADJUST_UNMUTE || selected != stream || level != 1)
      throw new AssertionError("unexpected unmute");
    muted = false;
  }

  public static void main(String[] args) {
    for (int sdk : new int[]{22, 23}) {
      Build.VERSION.SDK_INT = sdk;
      for (int stream : new int[]{3, 6}) {
        RotaryVolumeTest audio = new RotaryVolumeTest(stream);
        AudioManager.service = audio;
        if (!RotaryVolume.recover(audio, stream) || audio.muted || audio.level != 1)
          throw new AssertionError("muted turn failed");
        if (RotaryVolume.recover(audio, stream))
          throw new AssertionError("next turn must adjust normally");
      }
    }
  }
}
