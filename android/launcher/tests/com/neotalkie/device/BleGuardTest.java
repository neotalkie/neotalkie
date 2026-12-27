package com.neotalkie.device;

import java.util.ArrayList;
import java.util.Arrays;

public final class BleGuardTest {
  public static void main(String[] args) {
    ArrayList<String> events = new ArrayList<>();
    BleGuard guard = new BleGuard(events::add);
    guard.cleanup(BleGuard.Step.STOP, () -> { throw new SecurityException("private"); });
    guard.cleanup(BleGuard.Step.CLOSE, () -> { throw new IllegalStateException("private"); });
    guard.cleanup(BleGuard.Step.RELEASE, () -> {});
    if (guard.call(BleGuard.Step.REGISTER, () -> false, true)) throw new AssertionError();
    if (guard.call(BleGuard.Step.ADV, () -> { throw new RuntimeException("private"); }, false))
      throw new AssertionError();
    if (!events.equals(Arrays.asList("BEGIN STOP", "FAIL STOP DENIED", "BEGIN CLOSE",
        "FAIL CLOSE STATE", "BEGIN RELEASE", "END RELEASE", "BEGIN REGISTER",
        "FAIL REGISTER REJECT", "BEGIN ADV", "FAIL ADV RUNTIME"))) throw new AssertionError(events);
    System.out.println("BLE failure isolation and redaction passed");
  }
}
