package com.neotalkie.device;

import android.bluetooth.BluetoothAdapter;
import android.os.SystemClock;
import android.util.Log;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Ensures mx_b5 persistent Bluetooth audio-sink roles (A2DP Sink / HFP Client)
 * are always reset to false whenever the launcher is active, on boot, or before BLE sync.
 */
final class AudioRoleGuard {
  private static final String TAG = "NeoTalkieBLE";
  private static final String HFP = "persist.service.bt.hfp.client";
  private static final String A2DP = "persist.service.bt.a2dp.sink";
  private static final ExecutorService EXEC = Executors.newSingleThreadExecutor();

  static void resetIfStuckAsync() {
    EXEC.execute(AudioRoleGuard::resetIfStuckSync);
  }

  /**
   * Synchronously resets stuck A2DP Sink / HFP Client persist properties and cycles BT off
   * so Bluedroid drops the speaker/headset profiles. No-op when both are already false.
   */
  static synchronized boolean resetIfStuckSync() {
    if (!DeviceKeys.profile().btSpeakerSupported()) return false;
    try {
      boolean hfpOn = "true".equalsIgnoreCase(getProp(HFP));
      boolean a2dpOn = "true".equalsIgnoreCase(getProp(A2DP));
      if (!hfpOn && !a2dpOn) return false;

      Log.i(TAG, "resetting stuck BT audio roles hfp=" + hfpOn + " a2dp=" + a2dpOn);
      if (hfpOn) setProp(HFP, "false");
      if (a2dpOn) setProp(A2DP, "false");

      BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
      if (adapter != null) {
        int state = adapter.getState();
        if (state == BluetoothAdapter.STATE_TURNING_ON) waitFor(adapter, BluetoothAdapter.STATE_ON, 8000);
        if (adapter.isEnabled()) {
          adapter.disable();
          waitFor(adapter, BluetoothAdapter.STATE_OFF, 8000);
        }
      }
      return true;
    } catch (Throwable t) {
      Log.w(TAG, "AudioRoleGuard reset failed: " + t.getClass().getSimpleName());
      return false;
    }
  }

  private static String getProp(String key) throws Exception {
    try {
      Class<?> sp = Class.forName("android.os.SystemProperties");
      Object value = sp.getMethod("get", String.class, String.class).invoke(null, key, "");
      return value == null ? "" : value.toString().trim();
    } catch (Throwable ignored) {
    }
    Process p = new ProcessBuilder("/system/bin/getprop", key).start();
    try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"))) {
      String line = r.readLine();
      p.waitFor();
      return line == null ? "" : line.trim();
    }
  }

  private static void setProp(String key, String value) throws Exception {
    Process p = new ProcessBuilder("/system/bin/setprop", key, value).start();
    p.waitFor();
  }

  private static void waitFor(BluetoothAdapter adapter, int target, long timeoutMs) throws InterruptedException {
    long end = SystemClock.elapsedRealtime() + timeoutMs;
    while (adapter.getState() != target && SystemClock.elapsedRealtime() < end) {
      Thread.sleep(150);
    }
  }
}
