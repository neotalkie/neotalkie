package com.neotalkie.lanlink;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Deque;
import java.util.List;

/**
 * Thread-safe in-memory uplink buffer for Voice over Lan.
 *
 * <p>Audio capture always writes into this buffer regardless of Wi-Fi or client state so that
 * PTT press/release never blocks on network I/O and audio recorded while offline is retained
 * and flushed completely once a client connects or reconnects.
 */
final class LanUplinkBuffer {
  /** Default 8 MiB cap (~4.2 minutes of 16 kHz 16-bit mono PCM). */
  static final int DEFAULT_MAX_AUDIO_BYTES = 8 * 1024 * 1024;
  static final int MAX_CONTROL_MESSAGES = 64;

  static final class Segment {
    final long id;
    final long downTs;
    final List<byte[]> frames = new ArrayList<byte[]>();
    boolean recording = true;
    long upTs;
    int audioBytes;
    boolean truncated;

    Segment(long id, long downTs) {
      this.id = id;
      this.downTs = downTs;
    }
  }

  private final int maxAudioBytes;
  private final Deque<String> controlQueue = new ArrayDeque<String>();
  private final Deque<Segment> segments = new ArrayDeque<Segment>();
  private long nextSegmentId = 1L;
  private int totalAudioBytes;
  private int droppedSegments;

  LanUplinkBuffer() {
    this(DEFAULT_MAX_AUDIO_BYTES);
  }

  LanUplinkBuffer(int maxAudioBytes) {
    this.maxAudioBytes = Math.max(1024, maxAudioBytes);
  }

  synchronized long beginPtt(long downTs) {
    // Safety net: close any previous unclosed segment before opening a new one.
    Segment tail = segments.peekLast();
    if (tail != null && tail.recording) {
      tail.recording = false;
      tail.upTs = downTs;
    }
    long id = nextSegmentId++;
    segments.addLast(new Segment(id, downTs));
    notifyAll();
    return id;
  }

  synchronized boolean appendPcm(long segmentId, byte[] data, int length) {
    if (segmentId <= 0 || data == null || length <= 0) return false;
    Segment seg = findSegmentLocked(segmentId);
    if (seg == null || !seg.recording) return false;

    while (totalAudioBytes + length > maxAudioBytes && segments.size() > 1) {
      Segment oldest = segments.peekFirst();
      if (oldest == null || oldest == seg || oldest.recording) break;
      segments.removeFirst();
      totalAudioBytes -= oldest.audioBytes;
      droppedSegments++;
    }
    if (totalAudioBytes + length > maxAudioBytes) {
      seg.truncated = true;
      return false;
    }

    seg.frames.add(Arrays.copyOf(data, length));
    seg.audioBytes += length;
    totalAudioBytes += length;
    notifyAll();
    return true;
  }

  synchronized void endPtt(long segmentId, long upTs) {
    if (segmentId <= 0) return;
    Segment seg = findSegmentLocked(segmentId);
    if (seg == null || !seg.recording) return;
    seg.recording = false;
    seg.upTs = upTs;
    notifyAll();
  }

  synchronized void discardSegment(long segmentId) {
    if (segmentId <= 0) return;
    Segment seg = findSegmentLocked(segmentId);
    if (seg != null && segments.remove(seg)) {
      totalAudioBytes -= seg.audioBytes;
      if (totalAudioBytes < 0) totalAudioBytes = 0;
      notifyAll();
    }
  }

  synchronized void enqueueControl(String json) {
    if (json == null || json.isEmpty()) return;
    while (controlQueue.size() >= MAX_CONTROL_MESSAGES) {
      controlQueue.removeFirst();
    }
    controlQueue.addLast(json);
    notifyAll();
  }

  synchronized void clearControls() {
    controlQueue.clear();
  }

  synchronized String pollControl() {
    return controlQueue.pollFirst();
  }

  synchronized Segment peekHeadSegment() {
    return segments.peekFirst();
  }

  /**
   * Reads the next frame at {@code frameIndex} for {@code segment}.
   * Returns null if no frame is currently available at that index.
   */
  synchronized byte[] getFrame(Segment segment, int frameIndex) {
    if (segment == null || frameIndex < 0 || frameIndex >= segment.frames.size()) return null;
    return segment.frames.get(frameIndex);
  }

  synchronized boolean isSegmentDone(Segment segment, int sentFrames) {
    return segment != null && !segment.recording && sentFrames >= segment.frames.size();
  }

  synchronized void completeSegment(Segment segment) {
    if (segment == null) return;
    if (segments.peekFirst() == segment) {
      segments.removeFirst();
      totalAudioBytes -= segment.audioBytes;
      if (totalAudioBytes < 0) totalAudioBytes = 0;
    } else if (segments.remove(segment)) {
      totalAudioBytes -= segment.audioBytes;
      if (totalAudioBytes < 0) totalAudioBytes = 0;
    }
    notifyAll();
  }

  synchronized boolean hasPendingWork(Segment activeSegment, int sentFrames) {
    if (!controlQueue.isEmpty()) return true;
    Segment head = segments.peekFirst();
    if (head == null) return false;
    if (head != activeSegment) return true;
    return sentFrames < head.frames.size() || !head.recording;
  }

  synchronized void waitForWork(Segment activeSegment, int sentFrames, long timeoutMs)
      throws InterruptedException {
    if (hasPendingWork(activeSegment, sentFrames)) return;
    if (timeoutMs <= 0) wait();
    else wait(timeoutMs);
  }

  synchronized void wakeAll() {
    notifyAll();
  }

  synchronized int pendingSegmentCount() {
    return segments.size();
  }

  synchronized int totalAudioBytes() {
    return totalAudioBytes;
  }

  synchronized int droppedSegments() {
    return droppedSegments;
  }

  synchronized void clear() {
    controlQueue.clear();
    segments.clear();
    totalAudioBytes = 0;
    notifyAll();
  }

  private Segment findSegmentLocked(long segmentId) {
    Segment tail = segments.peekLast();
    if (tail != null && tail.id == segmentId) return tail;
    for (Segment s : segments) {
      if (s.id == segmentId) return s;
    }
    return null;
  }
}
