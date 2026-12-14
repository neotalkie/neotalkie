package com.neotalkie.audiolink;

import android.bluetooth.BluetoothAdapter;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import com.neotalkie.device.DeviceKeys;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

/** Pure A2DP Sink Bluetooth speaker role switcher for M1 (mx_b5 / B5 8.1; disables HFP mic). */
final class MxB5AudioRole {
  private static final String HFP = "persist.service.bt.hfp.client";
  private static final String A2DP = "persist.service.bt.a2dp.sink";

  private static String readRole(String property) throws IOException, InterruptedException {
    Process process = new ProcessBuilder("/system/bin/getprop", property).start();
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream(), "UTF-8"))) {
      String value = reader.readLine();
      if (process.waitFor() != 0) throw new IOException("读取蓝牙配置失败");
      return value == null ? "" : value.trim();
    }
  }

  private static void writeRole(String property, String current, String target) throws IOException, InterruptedException {
    if (target.equals(current)) return;
    Process write = new ProcessBuilder("/system/bin/setprop", property, target).start();
    if (write.waitFor() != 0 || !target.equals(readRole(property)))
      throw new IOException("系统未允许应用修改" + (HFP.equals(property) ? "通话" : "媒体") + "角色");
  }

  private static void waitFor(BluetoothAdapter adapter, int state) throws IOException, InterruptedException {
    long end = SystemClock.elapsedRealtime() + 15000;
    while (adapter.getState() != state) {
      if (SystemClock.elapsedRealtime() >= end) throw new IOException("蓝牙切换超时，请重试");
      Thread.sleep(150);
    }
  }

  static void apply(Context context, boolean open) throws IOException, InterruptedException {
    apply(context, open, null);
  }

  static void apply(Context context, boolean open, String speakerName)
      throws IOException, InterruptedException {
    SharedPreferences prefs = context.getSharedPreferences("role", Context.MODE_PRIVATE);
    try {
      switchRoles(prefs, open, speakerName);
    } catch (IOException | SecurityException e) {
      if (open && prefs.contains("originalA2dp")) {
        try {
          switchRoles(prefs, false, null);
        } catch (IOException | SecurityException restore) {
          e.addSuppressed(restore);
        }
      }
      throw e;
    }
  }

  private static void switchRoles(SharedPreferences prefs, boolean open, String speakerName)
      throws IOException, InterruptedException {
    boolean legacySession = prefs.contains("wasEnabled") || "true".equals(prefs.getString("applied", ""));
    if (!open && !legacySession) return;
    if (!DeviceKeys.profile().btSpeakerSupported())
      throw new IOException("当前机型暂不支持蓝牙音箱角色切换");
    BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
    if (adapter == null) throw new IOException("设备没有蓝牙适配器");
    String hfp = readRole(HFP);
    String a2dp = readRole(A2DP);
    if (!prefs.contains("originalA2dp")) {
      int initial = adapter.getState();
      boolean wasEnabled = initial == BluetoothAdapter.STATE_ON || initial == BluetoothAdapter.STATE_TURNING_ON;
      SharedPreferences.Editor initEdit =
          prefs.edit()
              .putBoolean("wasEnabled", prefs.getBoolean("wasEnabled", legacySession || wasEnabled))
              .putString("originalHfp", hfp)
              .putString("originalA2dp", a2dp)
              .remove("applied");
      String currentName = adapter.getName();
      if (currentName != null && !currentName.trim().isEmpty()
          && !currentName.trim().startsWith(SpeakerIdentity.PREFIX)) {
        initEdit.putString("originalName", currentName.trim());
      }
      if (!initEdit.commit()) throw new IOException("无法保存原蓝牙状态");
    }
    boolean powerOn = open || prefs.getBoolean("wasEnabled", true);
    // Speaker-only mode: enable A2DP sink for media playback, keep HFP client disabled (no mic).
    String hfpTarget = open ? "false" : prefs.getString("originalHfp", "false");
    String a2dpTarget = open ? "true" : prefs.getString("originalA2dp", "");
    boolean change = !hfp.equals(hfpTarget) || !a2dp.equals(a2dpTarget);
    boolean restart = change || !Boolean.toString(open).equals(prefs.getString("applied", ""));
    if (change) {
      if (!prefs.edit().remove("applied").commit()) throw new IOException("无法记录切换状态");
      writeRole(HFP, hfp, hfpTarget);
      writeRole(A2DP, a2dp, a2dpTarget);
    }

    int state = adapter.getState();
    if (state == BluetoothAdapter.STATE_TURNING_OFF) waitFor(adapter, BluetoothAdapter.STATE_OFF);
    if (state == BluetoothAdapter.STATE_TURNING_ON) waitFor(adapter, BluetoothAdapter.STATE_ON);
    if (!open && adapter.isEnabled()) {
      String originalName = prefs.getString("originalName", "");
      if (!originalName.isEmpty() && !originalName.equals(adapter.getName())) {
        adapter.setName(originalName);
      }
    }
    if ((restart || !powerOn) && adapter.isEnabled()) {
      if (!adapter.disable()) throw new IOException("系统未允许关闭蓝牙");
      waitFor(adapter, BluetoothAdapter.STATE_OFF);
    }
    if (powerOn && !adapter.isEnabled()) {
      if (!adapter.enable()) throw new IOException("系统未允许开启蓝牙");
      waitFor(adapter, BluetoothAdapter.STATE_ON);
    }
    if (open && adapter.isEnabled() && speakerName != null && !speakerName.isEmpty()) {
      String currentName = adapter.getName();
      if (!prefs.contains("originalName") && currentName != null && !currentName.trim().isEmpty()
          && !currentName.trim().startsWith(SpeakerIdentity.PREFIX)) {
        prefs.edit().putString("originalName", currentName.trim()).apply();
      }
      if (!speakerName.equals(currentName)) {
        adapter.setName(speakerName);
      }
    } else if (!open && adapter.isEnabled()) {
      String originalName = prefs.getString("originalName", "");
      if (!originalName.isEmpty() && !originalName.equals(adapter.getName())) {
        adapter.setName(originalName);
      }
    }
    SharedPreferences.Editor saved = prefs.edit().putString("applied", Boolean.toString(open));
    if (!open) saved.remove("wasEnabled").remove("originalHfp").remove("originalA2dp").remove("originalName");
    if (!saved.commit())
      throw new IOException("无法记录已应用的模式");
  }
}
