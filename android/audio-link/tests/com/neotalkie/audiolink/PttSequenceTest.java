package com.neotalkie.audiolink;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public final class PttSequenceTest implements PttSequence.Port {
  private final List<String> changes = new ArrayList<>();

  public void audio(boolean open) { changes.add(open ? "open" : "close"); }
  public void status(String message) { changes.add("status:" + message); }

  private void expect(String... expected) {
    if (!changes.equals(Arrays.asList(expected))) throw new AssertionError(changes.toString());
  }

  private static void deduplicatePressAndRelease() {
    PttSequenceTest io = new PttSequenceTest();
    PttSequence ptt = new PttSequence(io);
    ptt.release();
    ptt.press();
    ptt.press();
    ptt.release();
    ptt.release();
    io.expect("open", "close");
  }

  private static void resetOnDisconnect() {
    PttSequenceTest io = new PttSequenceTest();
    PttSequence ptt = new PttSequence(io);
    ptt.press();
    ptt.reset();
    ptt.release();
    io.expect("open", "close", "status:等待 PTT");
  }

  private static void resetWhileIdle() {
    PttSequenceTest io = new PttSequenceTest();
    PttSequence ptt = new PttSequence(io);
    ptt.reset();
    io.expect("status:等待 PTT");
  }

  public static void main(String[] args) {
    deduplicatePressAndRelease();
    resetOnDisconnect();
    resetWhileIdle();
    System.out.println("PTT audio gate sequences passed");
  }
}
