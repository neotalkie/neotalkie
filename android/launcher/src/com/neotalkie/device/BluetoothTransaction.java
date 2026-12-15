package com.neotalkie.device;

import java.io.IOException;

/** Write-ahead snapshot survives failed switches, direct handovers and process death. */
final class BluetoothTransaction {
  static final class Snapshot {
    final boolean powered;
    final String name, hfp, sink;
    Snapshot(boolean powered, String name, String hfp, String sink) {
      this.powered = powered;
      this.name = name;
      this.hfp = hfp;
      this.sink = sink;
    }
  }

  interface Hardware {
    Snapshot read() throws IOException;
    Snapshot saved();
    void save(Snapshot snapshot) throws IOException;
    boolean switching();
    void switching(boolean value) throws IOException;
    void power(boolean on) throws IOException;
    void roles(String hfp, String sink) throws IOException;
    void rename(String name) throws IOException;
    void clear() throws IOException;
  }

  private static String normal(String value) { return "true".equals(value) ? "false" : value; }

  static void apply(Hardware hw, boolean speaker, String name) throws IOException {
    boolean restore = name == null;
    Snapshot current = hw.read();
    Snapshot base = hw.saved();
    if (base == null) {
      // Old firmware could die with a persistent speaker role but no Launcher journal.
      String hfp = normal(current.hfp), sink = normal(current.sink);
      if (restore && hfp.equals(current.hfp) && sink.equals(current.sink)) return;
      base = new Snapshot(current.powered, current.name, hfp, sink);
      hw.save(base);
    }
    String hfp = speaker ? "false" : base.hfp;
    String sink = speaker ? "true" : base.sink;
    // Restore the original name before switching off when possible. Avoid booting
    // the stack a second time only to rename an originally powered-down adapter.
    if (restore && !base.powered && current.powered && !base.name.isEmpty()) {
      hw.rename(base.name);
      current = hw.read();
    }
    if (hw.switching() || !hfp.equals(current.hfp) || !sink.equals(current.sink)) {
      // A matching property alone cannot prove that the running stack reloaded it.
      hw.switching(true);
      hw.power(false);
      hw.roles(hfp, sink);
      hw.switching(false);
    }
    String target = restore ? base.name : name;
    boolean powered = !restore || base.powered;
    if (powered || (!target.isEmpty() && !target.equals(current.name))) {
      hw.power(true);
      if (base.name.isEmpty()) {
        String original = hw.read().name;
        if (original.isEmpty()) throw new IOException("无法保存蓝牙名称");
        base = new Snapshot(base.powered, original, base.hfp, base.sink);
        hw.save(base);
        if (restore) target = original;
      }
      hw.rename(target);
    }
    if (!powered) hw.power(false);
    Snapshot actual = hw.read();
    if (actual.powered != powered || !actual.hfp.equals(hfp) || !actual.sink.equals(sink)
        || (powered && !target.equals(actual.name))) throw new IOException("蓝牙状态不一致");
    if (restore) hw.clear();
  }
}
