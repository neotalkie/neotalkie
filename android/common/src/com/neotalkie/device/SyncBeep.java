package com.neotalkie.device;

import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;

/**
 * Plays a gentle two-tone confirmation beep on STREAM_MUSIC when companion sync completes.
 */
final class SyncBeep {
  private SyncBeep() {}

  static void play() {
    new Thread(new Runnable() {
      public void run() {
        AudioTrack track = null;
        try {
          int rate = 24000;
          int b1 = rate * 55 / 1000;
          int gap = rate * 55 / 1000;
          int b2 = rate * 65 / 1000;
          int fade = rate * 5 / 1000;
          short[] pcm = new short[b1 + gap + b2];
          fillTone(pcm, 0, b1, rate, 1568.0, fade);
          fillTone(pcm, b1 + gap, b2, rate, 2093.0, fade);
          track = new AudioTrack(
              AudioManager.STREAM_MUSIC,
              rate,
              AudioFormat.CHANNEL_OUT_MONO,
              AudioFormat.ENCODING_PCM_16BIT,
              pcm.length * 2,
              AudioTrack.MODE_STATIC);
          if (track.getState() != AudioTrack.STATE_INITIALIZED) return;
          track.write(pcm, 0, pcm.length);
          track.play();
          Thread.sleep(240);
        } catch (Throwable ignored) {
        } finally {
          if (track != null) {
            try { track.stop(); } catch (Throwable ignored) {}
            try { track.release(); } catch (Throwable ignored) {}
          }
        }
      }
    }, "sync-beep").start();
  }

  private static void fillTone(short[] pcm, int offset, int len, int rate, double hz, int fade) {
    for (int i = 0; i < len; i++) {
      double env = 1.0;
      if (i < fade) env = (double) i / fade;
      else if (i > len - fade) env = (double) (len - i) / fade;
      pcm[offset + i] = (short) Math.round(Math.sin(2.0 * Math.PI * hz * i / rate) * 10000.0 * env);
    }
  }
}
