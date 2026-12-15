package com.neotalkie.device;

import com.neotalkie.device.BluetoothArbiter.Job;

/**
 * Bounded exhaustive scheduler over the production arbiter. A/B/C are requests in
 * user-intent order, not Binder delivery order. Lowercase = cleanup/death, +/- =
 * worker success/failure, R = recovery. Replay each prefix from an empty process.
 */
public final class BluetoothModelTest implements BluetoothArbiter.Port<Character> {
  private final BluetoothArbiter<Character> arbiter = new BluetoothArbiter<>(this);
  private final boolean[] seen = new boolean[3], live = new boolean[3];
  private Job<Character> job;
  private Character owner;
  private int newest = -1;
  private boolean revoked, recovering;
  private static long paths;

  private static void check(boolean ok) { if (!ok) throw new AssertionError(); }

  public void apply(Job<Character> next) {
    check(job == null && owner == null);
    if (next.target != null) check(next.target - 'A' == newest && live[newest]);
    job = next;
  }
  public void grant(Character id) {
    check(job == null && owner == null && live[id - 'A'] && id - 'A' == newest);
    owner = id;
    revoked = false;
  }
  public void revoke(Character id) {
    check(id.equals(owner) && !revoked);
    revoked = true;
  }
  public void reject(Character id, String error) {
    check(!id.equals(owner) && live[id - 'A']);
    live[id - 'A'] = false;
  }
  public void idle() {
    check(owner == null && job == null);
    for (boolean active : live) check(!active);
  }

  private void step(char event) {
    if (event == 'R') {
      recovering = true;
      arbiter.recover();
    } else if (event == '+' || event == '-') {
      Job<Character> previous = job;
      job = null;
      arbiter.complete(previous, event == '+' ? null : "fault");
      // Duplicate late completions must not consume a newer job.
      arbiter.complete(previous, null);
    } else if (event >= 'a') {
      int i = event - 'a';
      Character id = (char) ('A' + i);
      live[i] = false;
      if (id.equals(owner)) owner = null;
      arbiter.release(id);
      arbiter.release(id);
    } else {
      int i = event - 'A';
      seen[i] = live[i] = true;
      newest = Math.max(newest, i);
      arbiter.acquire(event, i);
    }
    if (owner != null && newest > owner - 'A') check(revoked);
    if (owner == null && job == null) idle();
  }

  private void settle() {
    // Assume a responsive owner and successful hardware from this point on.
    if (owner != null && revoked) step((char) ('a' + owner - 'A'));
    Character expected = newest >= 0 && live[newest] ? (char) ('A' + newest) : null;
    for (int i = 0; i < 3 && job != null; i++) step('+');
    check(job == null && owner == expected);
  }

  private static void explore(String trace) {
    BluetoothModelTest state = new BluetoothModelTest();
    try {
      for (int n = 0; n < trace.length(); n++) state.step(trace.charAt(n));
      paths++;
      BluetoothModelTest progress = new BluetoothModelTest();
      for (int n = 0; n < trace.length(); n++) progress.step(trace.charAt(n));
      progress.settle();
      if (trace.length() < 10) {
        for (int i = 0; i < 3; i++) {
          if (!state.seen[i]) explore(trace + (char) ('A' + i));
          if (state.live[i]) explore(trace + (char) ('a' + i));
        }
        if (!state.recovering) explore(trace + "R");
        if (state.job != null) {
          explore(trace + "+");
          explore(trace + "-");
        }
      }
      // Quiescence: all clients disappear, even permanent failure must stop
      // within the in-flight transition and two restoration attempts.
      for (int i = 0; i < 3; i++) if (state.live[i]) state.step((char) ('a' + i));
      for (int i = 0; i < 3 && state.job != null; i++) state.step('-');
      state.idle();
    } catch (AssertionError e) {
      if (e.getMessage() != null) throw e;
      throw new AssertionError("trace=" + trace, e);
    }
  }

  public static void main(String[] args) {
    explore("");
    // An automatic retry retains the original timestamp. It may reacquire
    // after releasing, but must never preempt a newer foreground request.
    BluetoothModelTest retry = new BluetoothModelTest();
    retry.step('A');
    retry.step('+');
    retry.step('a');
    retry.step('A');
    retry.settle();
    retry.step('B');
    retry.step('a');
    retry.step('A');
    retry.settle();
    check(retry.owner == 'B');
    System.out.println("Bluetooth arbitration: " + paths + " event prefixes checked");
  }
}
