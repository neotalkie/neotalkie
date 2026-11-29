package com.neotalkie.lanlink;

import java.util.concurrent.atomic.AtomicInteger;

public final class LanAuthTest {
  private static void assertTrue(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  private static void testSuccessfulAuthAndExclusiveLock() {
    final String[] codes = {"123456", "654321"};
    final AtomicInteger idx = new AtomicInteger();
    LanAuth auth = new LanAuth(() -> codes[idx.getAndIncrement()]);
    assertTrue("123 456".equals(auth.formattedCode()), "formatted code");
    assertTrue(!auth.isConnected(), "initially disconnected");

    // Spaces are ignored on user input; valid code connects immediately.
    LanAuth.Result ok = auth.verify("123 456", 1000L);
    assertTrue(ok.ok && !ok.rotated, "valid 6-digit code should connect");
    assertTrue(auth.isConnected(), "should be connected");

    // Second client cannot displace connected client even with old code.
    LanAuth.Result blocked = auth.verify("123456", 1001L);
    assertTrue(!blocked.ok && "already_connected".equals(blocked.reason), "exclusive lock");

    // Disconnect rotates to a new code.
    auth.disconnect();
    assertTrue(!auth.isConnected(), "disconnected");
    assertTrue("654 321".equals(auth.formattedCode()), "rotated code after disconnect");
  }

  private static void testBruteForceRotationAndCooldown() {
    final String[] codes = {"111111", "222222"};
    final AtomicInteger idx = new AtomicInteger();
    LanAuth auth = new LanAuth(() -> codes[idx.getAndIncrement()]);

    for (int i = 0; i < LanAuth.MAX_FAILURES - 1; i++) {
      LanAuth.Result r = auth.verify("000000", 1000L + i);
      assertTrue(!r.ok && "invalid_code".equals(r.reason) && !r.rotated, "attempt " + i);
    }
    LanAuth.Result fifth = auth.verify("000000", 2000L);
    assertTrue(!fifth.ok && "code_rotated".equals(fifth.reason) && fifth.rotated, "rotates on 5th fail");
    assertTrue("222 222".equals(auth.formattedCode()), "new code active");

    // Cooldown rejects even the new code until COOLDOWN_MS elapses.
    LanAuth.Result limited = auth.verify("222222", 2500L);
    assertTrue(!limited.ok && "rate_limited".equals(limited.reason), "cooldown enforced");

    LanAuth.Result after = auth.verify("222222", 2000L + LanAuth.COOLDOWN_MS);
    assertTrue(after.ok, "accepted after cooldown");
  }

  public static void main(String[] args) {
    testSuccessfulAuthAndExclusiveLock();
    testBruteForceRotationAndCooldown();
    System.out.println("Voice over Lan 6-digit auth checks passed");
  }
}
