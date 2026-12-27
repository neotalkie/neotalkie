package com.neotalkie.device;

import android.bluetooth.BluetoothAdapter;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import com.neotalkie.device.BluetoothTransaction.Snapshot;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

/** Only the Launcher's hardware worker may touch adapter power, local name or ROM roles. */
final class BluetoothHardware implements BluetoothTransaction.Hardware {
  private static final BleGuard guard = new BleGuard(code -> android.util.Log.i("NeoBleStep", code));
  private static final String HFP = "persist.service.bt.hfp.client";
  private static final String SINK = "persist.service.bt.a2dp.sink";
  private final boolean supportsRoles = DeviceKeys.profile().btSpeakerSupported();
  private final BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
  private final SharedPreferences journal;

  private BluetoothHardware(Context context) {
    journal = context.getSharedPreferences("bluetooth_control", Context.MODE_PRIVATE);
  }

  static void apply(Context context, boolean speaker, String name) throws IOException {
    BluetoothHardware hw = new BluetoothHardware(context);
    if (hw.adapter == null || (speaker && !hw.supportsRoles)) throw new IOException("蓝牙不可用");
    BluetoothTransaction.apply(hw, speaker, name);
  }

  private static void commit(SharedPreferences.Editor edit) throws IOException {
    if (!edit.commit()) throw new IOException("保存蓝牙状态失败");
  }

  public Snapshot saved() {
    if (!journal.contains("power")) return null;
    return new Snapshot(journal.getBoolean("power", false), journal.getString("name", ""),
        journal.getString("hfp", ""), journal.getString("sink", ""));
  }

  public void save(Snapshot base) throws IOException {
    commit(journal.edit().putBoolean("power", base.powered).putString("name", base.name)
        .putString("hfp", base.hfp).putString("sink", base.sink));
  }

  public boolean switching() { return journal.getBoolean("switching", false); }
  public void switching(boolean value) throws IOException {
    commit(journal.edit().putBoolean("switching", value));
  }
  public void clear() throws IOException { commit(journal.edit().clear()); }

  private static void pause(long deadline) throws IOException {
    if (SystemClock.elapsedRealtime() >= deadline) throw new IOException("蓝牙操作超时");
    SystemClock.sleep(100);
  }

  private static String command(String... args) throws IOException {
    Process p = new ProcessBuilder(args).redirectErrorStream(true).start();
    long deadline = SystemClock.elapsedRealtime() + 2000;
    try (BufferedReader out = new BufferedReader(new InputStreamReader(p.getInputStream(), "UTF-8"))) {
      for (;;) {
        try {
          if (p.exitValue() != 0) throw new IOException("蓝牙属性操作失败");
          String line = out.readLine();
          return line == null ? "" : line.trim();
        } catch (IllegalThreadStateException running) {
          pause(deadline);
        }
      }
    } finally { p.destroy(); }
  }

  private String property(String key) throws IOException {
    return supportsRoles ? command("/system/bin/getprop", key) : "";
  }

  private void write(String key, String value) throws IOException {
    if (value.equals(property(key))) return;
    command("/system/bin/setprop", key, value);
    if (!value.equals(property(key))) throw new IOException("蓝牙属性未生效");
  }

  public void roles(String hfp, String sink) throws IOException {
    write(HFP, hfp);
    write(SINK, sink);
  }

  public Snapshot read() throws IOException {
    long deadline = SystemClock.elapsedRealtime() + 12000;
    int state;
    while ((state = adapter.getState()) != BluetoothAdapter.STATE_ON
        && state != BluetoothAdapter.STATE_OFF) pause(deadline);
    String name = adapter.getName();
    if (state == BluetoothAdapter.STATE_ON) {
      long nameDeadline = SystemClock.elapsedRealtime() + 2500;
      while ((name == null || name.isEmpty()) && SystemClock.elapsedRealtime() < nameDeadline) {
        SystemClock.sleep(100);
        name = adapter.getName();
      }
    }
    return new Snapshot(state == BluetoothAdapter.STATE_ON, name == null ? "" : name,
        property(HFP), property(SINK));
  }

  public void power(boolean on) throws IOException {
    BleGuard.Step step = on ? BleGuard.Step.ON : BleGuard.Step.OFF;
    guard.begin(step);
    try {
      setPower(on);
      guard.done(step);
    } catch (IOException | RuntimeException e) {
      guard.failure(step, e);
      throw e;
    }
  }

  private void setPower(boolean on) throws IOException {
    int target = on ? BluetoothAdapter.STATE_ON : BluetoothAdapter.STATE_OFF;
    if (adapter.getState() == target) return;
    if (!(on ? adapter.enable() : adapter.disable())) throw new IOException("蓝牙开关失败");
    long deadline = SystemClock.elapsedRealtime() + 12000;
    while (adapter.getState() != target) pause(deadline);
  }

  public void rename(String name) throws IOException {
    if (name.equals(adapter.getName())) return;
    if (!adapter.setName(name)) throw new IOException("蓝牙改名失败");
    long deadline = SystemClock.elapsedRealtime() + 3000;
    while (!name.equals(adapter.getName())) pause(deadline);
  }
}
