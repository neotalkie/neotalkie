package com.neotalkie.device;

/** Main thread. Screen broadcasts and Activity callbacks can arrive in either order. */
final class BleSetupWindow {
  private final Runnable start, stop;
  private boolean active;
  private boolean retried;
  private boolean advertising;

  BleSetupWindow(Runnable start, Runnable stop) {
    this.start = start;
    this.stop = stop;
  }

  void update(boolean resumed, boolean interactive) {
    boolean next = resumed && interactive;
    if (active == next) return;
    active = next;
    if (active) restart();
    else {
      advertising = false;
      stop.run();
    }
  }

  void restart() {
    if (!active) return;
    retried = false;
    advertising = false;
    start.run();
  }

  boolean retry() {
    advertising = false;
    if (!active || retried) return false;
    retried = true;
    start.run();
    return true;
  }

  boolean retrying() { return retried; }

  void stopped() { advertising = false; }

  void started() {
    advertising = active;
  }

  boolean ready() {
    return advertising;
  }
}
