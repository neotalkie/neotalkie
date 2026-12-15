package com.neotalkie.device;

import com.neotalkie.device.BluetoothTransaction.Snapshot;
import java.io.IOException;

/** Simulate a process dying immediately after each persistent or hardware mutation. */
public final class BluetoothTransactionTest implements BluetoothTransaction.Hardware {
  private Snapshot saved;
  private boolean on, switching;
  private String name = "original", hfp = "", sink = "", loaded = "";
  private int writes, crash;

  private void changed() throws IOException {
    if (++writes == crash) throw new IOException("power loss");
  }
  private static void check(boolean ok) { if (!ok) throw new AssertionError(); }
  public Snapshot read() { return new Snapshot(on, on ? name : "", hfp, sink); }
  public Snapshot saved() { return saved; }
  public void save(Snapshot value) throws IOException { saved = value; changed(); }
  public boolean switching() { return switching; }
  public void switching(boolean value) throws IOException { switching = value; changed(); }
  public void power(boolean enabled) throws IOException {
    if (enabled == on) return;
    check(saved != null);
    on = enabled;
    if (on) loaded = sink;
    changed();
  }
  public void roles(String h, String s) throws IOException {
    check(!on && switching && saved != null);
    hfp = h;
    changed();
    sink = s;
    changed();
  }
  public void rename(String next) throws IOException {
    check(on && saved != null && !saved.name.isEmpty());
    name = next;
    changed();
  }
  public void clear() throws IOException { saved = null; changed(); }

  private boolean run(boolean initial, int sequence, int point) throws IOException {
    on = initial;
    crash = point;
    boolean interrupted = false;
    try {
      for (int i = 0; i < 4; i++) {
        boolean speaker = (sequence & (1 << i)) != 0;
        String target = speaker ? "NeoSpeaker-1234" : "NeoTalkie-1234";
        BluetoothTransaction.apply(this, speaker, target);
        check(on && target.equals(name) && speaker == loaded.equals("true") && !switching);
      }
      BluetoothTransaction.apply(this, false, null);
    } catch (IOException e) {
      interrupted = true;
    }
    crash = 0;
    BluetoothTransaction.apply(this, false, null);
    check(saved == null && !switching && on == initial && name.equals("original"));
    check(hfp.isEmpty() && sink.isEmpty() && (!on || loaded.isEmpty()));
    return interrupted;
  }

  public static void main(String[] args) throws IOException {
    int cases = 0;
    for (boolean power : new boolean[]{false, true}) {
      for (int sequence = 0; sequence < 16; sequence++) {
        for (int point = 1; ; point++) {
          cases++;
          if (!new BluetoothTransactionTest().run(power, sequence, point)) break;
        }
      }
    }
    System.out.println("Bluetooth journal: " + cases + " switch/crash scenarios checked");
  }
}
