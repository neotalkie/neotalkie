package com.neotalkie.audiolink;

/** One physical press can arrive as both a key and a vendor broadcast. */
final class PttSequence {
  interface Port {
    void audio(boolean open);
    void status(String text);
  }

  private final Port port;
  private boolean held;

  PttSequence(Port port) { this.port = port; }

  void press() {
    if (held) return;
    held = true;
    port.audio(true);
  }

  void release() {
    if (!held) return;
    held = false;
    port.audio(false);
  }

  /** Loss of transport invalidates an active press for the old connection. */
  void reset() {
    if (held) {
      held = false;
      port.audio(false);
    }
    port.status("等待 PTT");
  }
}
