package com.neotalkie.device;

public final class BleSetupWindowTest {
  private static void check(boolean ok) {
    if (!ok) throw new AssertionError();
  }

  public static void main(String[] args) {
    StringBuilder events = new StringBuilder();
    BleSetupWindow window = new BleSetupWindow(() -> events.append('+'), () -> events.append('-'));
    window.update(true, false);
    window.restart();
    check(events.length() == 0);
    window.update(true, true);
    window.started();
    check(window.ready());

    // No Activity pause on this ROM. Duplicate screen broadcasts must be harmless.
    window.update(true, false);
    window.update(true, false);
    check(!window.ready() && !window.retry());
    window.update(true, true);
    window.update(true, true);
    check(events.toString().equals("+-+") && !window.ready());
    window.started();
    check(window.retry() && !window.ready());
    check(!window.retry());
    window.restart();
    check(window.retry());
    check(events.toString().equals("+-++++"));

    // Pause before screen-off, resume while still dark, then wake.
    window.update(false, true);
    window.update(false, false);
    window.update(true, false);
    check(events.toString().equals("+-++++-"));
    window.update(true, true);
    window.started();
    check(window.ready());
    // Screen-off before pause, wake before resume.
    window.update(true, false);
    window.update(false, false);
    window.update(false, true);
    window.update(true, true);
    check(events.toString().equals("+-++++-+-+") && !window.ready());
    System.out.println("BLE setup screen lifecycle and bounded recovery passed");
  }
}
