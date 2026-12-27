package com.neotalkie.lanlink;

import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.util.Log;

/**
 * Half-duplex PCM audio bridge for Voice over Lan.
 * Microphone capture starts immediately on PTT press regardless of network state,
 * and stops immediately on PTT release without blocking the UI thread.
 * Incoming PC PCM playback is immediately interrupted whenever PTT is pressed.
 */
final class LanAudioBridge {
  static final int CAPTURE_RATE = 16000;
  static final int FRAME_BYTES = 640; // 20 ms @ 16 kHz, 16-bit mono PCM
  private static final String TAG = "VoiceOverLan";

  interface CaptureSink {
    void onPcmFrame(long sessionId, byte[] data, int length);
  }

  private final Object playLock = new Object();
  private final Object captureLock = new Object();
  private final Object recorderLock = new Object();
  private AudioTrack track;
  private AudioRecord activeRecorder;
  private Thread captureThread;
  private volatile boolean capturing;
  private volatile long activeSessionId;

  boolean startCapture(final long sessionId, final CaptureSink sink) {
    interruptPlayback();
    synchronized (captureLock) {
      if (capturing && activeSessionId == sessionId) return true;
      stopCaptureInternal(true);

      int minBuf = AudioRecord.getMinBufferSize(
          CAPTURE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
      int bufSize = Math.max(minBuf, FRAME_BYTES * 4);
      final AudioRecord recorder;
      try {
        recorder = new AudioRecord(
            MediaRecorder.AudioSource.MIC,
            CAPTURE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            bufSize);
        if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
          recorder.release();
          return false;
        }
        recorder.startRecording();
      } catch (RuntimeException e) {
        Log.w(TAG, "Unable to start AudioRecord", e);
        return false;
      }

      synchronized (recorderLock) {
        activeRecorder = recorder;
      }
      activeSessionId = sessionId;
      capturing = true;
      captureThread = new Thread(new Runnable() {
        public void run() {
          byte[] frame = new byte[FRAME_BYTES];
          try {
            while (capturing && activeSessionId == sessionId) {
              int n = recorder.read(frame, 0, frame.length);
              if (n > 0 && capturing && activeSessionId == sessionId) {
                sink.onPcmFrame(sessionId, frame, n);
              } else if (n < 0) {
                break;
              }
            }
          } catch (RuntimeException e) {
            Log.w(TAG, "AudioRecord loop error", e);
          } finally {
            synchronized (recorderLock) {
              if (activeRecorder == recorder) activeRecorder = null;
              try { recorder.stop(); } catch (RuntimeException ignored) {}
              try { recorder.release(); } catch (RuntimeException ignored) {}
            }
          }
        }
      }, "LanAudioCapture");
      captureThread.start();
      return true;
    }
  }

  /**
   * Immediately halts microphone capture without blocking the caller on thread join.
   * Calling {@link AudioRecord#stop()} wakes any blocked {@code read()} promptly.
   */
  void stopCapture() {
    stopCaptureInternal(false);
  }

  private void stopCaptureInternal(boolean waitForThread) {
    capturing = false;
    activeSessionId = 0L;
    synchronized (recorderLock) {
      if (activeRecorder != null) {
        try { activeRecorder.stop(); } catch (RuntimeException ignored) {}
      }
    }
    if (waitForThread) {
      Thread t;
      synchronized (captureLock) {
        t = captureThread;
        captureThread = null;
      }
      if (t != null && t != Thread.currentThread()) {
        try { t.join(250); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
      }
    }
  }

  boolean startPlayback(int sampleRate) {
    if (capturing) return false;
    int rate = (sampleRate == 24000 || sampleRate == 8000 || sampleRate == 44100 || sampleRate == 48000)
        ? sampleRate : CAPTURE_RATE;
    synchronized (playLock) {
      releaseTrackLocked();
      int minBuf = AudioTrack.getMinBufferSize(
          rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
      if (minBuf <= 0) return false;
      try {
        track = new AudioTrack(
            AudioManager.STREAM_MUSIC,
            rate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            Math.max(minBuf, FRAME_BYTES * 8),
            AudioTrack.MODE_STREAM);
        if (track.getState() != AudioTrack.STATE_INITIALIZED) {
          releaseTrackLocked();
          return false;
        }
        track.play();
        return true;
      } catch (RuntimeException e) {
        Log.w(TAG, "Unable to start AudioTrack", e);
        releaseTrackLocked();
        return false;
      }
    }
  }

  void writePlayback(byte[] pcm, int length) {
    if (capturing || length <= 0) return;
    synchronized (playLock) {
      if (track != null) {
        try {
          track.write(pcm, 0, length);
        } catch (RuntimeException ignored) {}
      }
    }
  }

  void finishPlayback() {
    synchronized (playLock) {
      releaseTrackLocked();
    }
  }

  void interruptPlayback() {
    synchronized (playLock) {
      if (track != null) {
        try { track.pause(); } catch (RuntimeException ignored) {}
        try { track.flush(); } catch (RuntimeException ignored) {}
      }
      releaseTrackLocked();
    }
  }

  private void releaseTrackLocked() {
    if (track != null) {
      try { track.stop(); } catch (RuntimeException ignored) {}
      try { track.release(); } catch (RuntimeException ignored) {}
      track = null;
    }
  }

  void close() {
    stopCaptureInternal(true);
    interruptPlayback();
  }
}
