package com.neotalkie.lanlink;

import java.util.Arrays;

public final class LanUplinkBufferTest {
  private static void assertTrue(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  private static void testOfflineBufferAndImmediateStop() {
    LanUplinkBuffer buf = new LanUplinkBuffer();
    long segId = buf.beginPtt(1000L);
    byte[] scratch = new byte[640];
    Arrays.fill(scratch, (byte) 0x11);
    assertTrue(buf.appendPcm(segId, scratch, 640), "first frame buffered");

    // Mutate caller scratch buffer to verify defensive copy.
    Arrays.fill(scratch, (byte) 0x22);
    assertTrue(buf.appendPcm(segId, scratch, 640), "second frame buffered");

    // Release PTT: recording stops immediately and late frames are ignored.
    buf.endPtt(segId, 1080L);
    Arrays.fill(scratch, (byte) 0x33);
    assertTrue(!buf.appendPcm(segId, scratch, 640), "late frame after release rejected");

    assertTrue(buf.pendingSegmentCount() == 1, "one segment buffered");
    assertTrue(buf.totalAudioBytes() == 1280, "1280 bytes buffered");

    LanUplinkBuffer.Segment head = buf.peekHeadSegment();
    assertTrue(head != null && head.downTs == 1000L && head.upTs == 1080L, "timestamps preserved");
    assertTrue(buf.getFrame(head, 0)[0] == 0x11, "frame 0 isolated");
    assertTrue(buf.getFrame(head, 1)[0] == 0x22, "frame 1 isolated");
    assertTrue(buf.getFrame(head, 2) == null, "no extra frames");
    assertTrue(buf.isSegmentDone(head, 2), "segment done after 2 frames");
  }

  private static void testMidStreamDisconnectRetriesCompleteSegment() {
    LanUplinkBuffer buf = new LanUplinkBuffer();
    long segId = buf.beginPtt(2000L);
    byte[] f0 = new byte[]{1, 2, 3, 4};
    byte[] f1 = new byte[]{5, 6, 7, 8};
    buf.appendPcm(segId, f0, f0.length);

    // First connection reads frame 0, then disconnects before end.
    LanUplinkBuffer.Segment head1 = buf.peekHeadSegment();
    assertTrue(Arrays.equals(f0, buf.getFrame(head1, 0)), "first conn reads f0");
    assertTrue(!buf.isSegmentDone(head1, 1), "still recording");

    // User keeps holding PTT while offline, then releases.
    buf.appendPcm(segId, f1, f1.length);
    buf.endPtt(segId, 2100L);

    // Control messages cleared on reconnect must not clear buffered audio.
    buf.enqueueControl("{\"type\":\"key\",\"key\":\"up\",\"state\":\"down\"}");
    buf.clearControls();
    assertTrue(buf.pollControl() == null, "stale controls cleared");
    assertTrue(buf.pendingSegmentCount() == 1, "audio segment retained across reconnect");

    // Reconnected client replays from frame 0 through completion.
    LanUplinkBuffer.Segment head2 = buf.peekHeadSegment();
    assertTrue(head2 == head1, "same segment retained");
    assertTrue(Arrays.equals(f0, buf.getFrame(head2, 0)), "replay f0");
    assertTrue(Arrays.equals(f1, buf.getFrame(head2, 1)), "replay f1");
    assertTrue(buf.isSegmentDone(head2, 2), "segment done on replay");
    buf.completeSegment(head2);
    assertTrue(buf.pendingSegmentCount() == 0 && buf.totalAudioBytes() == 0, "cleared after delivery");
  }

  private static void testCapEvictsOldestFinishedSegment() {
    LanUplinkBuffer buf = new LanUplinkBuffer(1024);
    byte[] chunk = new byte[512];

    long s1 = buf.beginPtt(10L);
    assertTrue(buf.appendPcm(s1, chunk, 512), "s1 chunk 1");
    assertTrue(buf.appendPcm(s1, chunk, 512), "s1 chunk 2");
    buf.endPtt(s1, 20L);

    long s2 = buf.beginPtt(30L);
    assertTrue(buf.appendPcm(s2, chunk, 512), "s2 evicts finished s1");
    assertTrue(buf.droppedSegments() == 1, "one old segment dropped");
    assertTrue(buf.pendingSegmentCount() == 1, "s2 remains");
    assertTrue(buf.peekHeadSegment().id == s2, "head is s2");
  }

  public static void main(String[] args) {
    testOfflineBufferAndImmediateStop();
    testMidStreamDisconnectRetriesCompleteSegment();
    testCapEvictsOldestFinishedSegment();
    System.out.println("Voice over Lan uplink buffer checks passed");
  }
}
