package com.neotalkie.device;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.Deflater;
import java.util.zip.Inflater;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Stateless-UX BLE sync framing + 1-RTT ephemeral X25519 + AES-256-GCM session.
 * Pure Java (no Android framework dependencies) so host & cross-repo tests run directly.
 */
final class BleSyncSession {
  static final String SERVICE = "641f2000-cf44-4c44-9121-b0219fd08011";
  static final String RX_CHAR = "641f2010-cf44-4c44-9121-b0219fd08011";
  static final String TX_CHAR = "641f2011-cf44-4c44-9121-b0219fd08011";
  static final String CCCD = "00002902-0000-1000-8000-00805f9b34fb";

  static final int FRAME_HEADER = 0x10;
  static final int FRAME_CONT = 0x11;

  static final int MSG_HELLO_REQ = 0x01;
  static final int MSG_HELLO_RESP = 0x02;
  static final int MSG_REQ = 0x03;
  static final int MSG_RESP = 0x04;

  static final int FLAG_DEFLATE = 0x01;
  static final int MAX_MESSAGE_BYTES = 256 * 1024;
  static final int MIN_CHUNK = 20;
  static final int MAX_CHUNK = 240;

  private static final byte DIR_PHONE_TO_RADIO = 0x01;
  private static final byte DIR_RADIO_TO_PHONE = 0x02;
  private static final byte[] KDF_LABEL = "neotalkie-ble-v1".getBytes(StandardCharsets.US_ASCII);

  static final class IncomingMessage {
    final int type;
    final int flags;
    final byte[] payload;
    IncomingMessage(int type, int flags, byte[] payload) {
      this.type = type;
      this.flags = flags;
      this.payload = payload;
    }
  }

  private byte[] serverPrivate;
  private byte[] serverPublic;
  private byte[] sessionKey;
  private int rxSeq;
  private int txSeq;
  private int chunkSize = MIN_CHUNK;

  // Reassembly buffer for RX frames
  private int rxMsgType;
  private int rxFlags;
  private int rxExpectedLen;
  private int rxOffset;
  private int rxNextChunkSeq;
  private byte[] rxBuf;

  BleSyncSession() {
    this(X25519.generatePrivateKey());
  }

  BleSyncSession(byte[] fixedServerPrivate) {
    this.serverPrivate = Arrays.copyOf(fixedServerPrivate, 32);
    this.serverPublic = X25519.publicFromPrivate(this.serverPrivate);
  }

  synchronized void setMtu(int mtu) {
    this.chunkSize = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, mtu - 3));
  }

  synchronized int chunkSize() {
    return chunkSize;
  }

  synchronized boolean isEstablished() {
    return sessionKey != null;
  }

  synchronized void destroy() {
    if (serverPrivate != null) { Arrays.fill(serverPrivate, (byte) 0); serverPrivate = null; }
    if (serverPublic != null) { Arrays.fill(serverPublic, (byte) 0); serverPublic = null; }
    if (sessionKey != null) { Arrays.fill(sessionKey, (byte) 0); sessionKey = null; }
    resetRx();
  }

  private void resetRx() {
    rxMsgType = 0;
    rxFlags = 0;
    rxExpectedLen = 0;
    rxOffset = 0;
    rxNextChunkSeq = 0;
    rxBuf = null;
  }

  /**
   * Feeds one raw BLE RX frame. Returns a completed IncomingMessage when the final chunk arrives,
   * or null if more chunks are expected. Throws IllegalArgumentException on malformed/out-of-order frames.
   */
  synchronized IncomingMessage feedFrame(byte[] frame) {
    if (frame == null || frame.length < 3) throw new IllegalArgumentException("short frame");
    int kind = frame[0] & 0xff;
    if (kind == FRAME_HEADER) {
      if (frame.length < 6) throw new IllegalArgumentException("short header");
      int type = frame[1] & 0xff;
      int flags = frame[2] & 0xff;
      int totalLen = ((frame[3] & 0xff) << 16) | ((frame[4] & 0xff) << 8) | (frame[5] & 0xff);
      if (totalLen < 0 || totalLen > MAX_MESSAGE_BYTES) throw new IllegalArgumentException("length out of range");
      int dataLen = frame.length - 6;
      if (dataLen > totalLen) throw new IllegalArgumentException("overflow");
      rxMsgType = type;
      rxFlags = flags;
      rxExpectedLen = totalLen;
      rxBuf = new byte[totalLen];
      System.arraycopy(frame, 6, rxBuf, 0, dataLen);
      rxOffset = dataLen;
      rxNextChunkSeq = 1;
    } else if (kind == FRAME_CONT) {
      if (rxBuf == null) throw new IllegalArgumentException("unexpected continuation");
      int seq = ((frame[1] & 0xff) << 8) | (frame[2] & 0xff);
      if (seq != rxNextChunkSeq) throw new IllegalArgumentException("sequence mismatch");
      int dataLen = frame.length - 3;
      if (dataLen <= 0 || rxOffset + dataLen > rxExpectedLen) throw new IllegalArgumentException("continuation overflow");
      System.arraycopy(frame, 3, rxBuf, rxOffset, dataLen);
      rxOffset += dataLen;
      rxNextChunkSeq++;
    } else {
      throw new IllegalArgumentException("unknown frame kind");
    }

    if (rxOffset == rxExpectedLen) {
      IncomingMessage done = new IncomingMessage(rxMsgType, rxFlags, rxBuf);
      resetRx();
      return done;
    }
    return null;
  }

  /** Handles MSG_HELLO_REQ (32-byte client X25519 public key) and returns chunked MSG_HELLO_RESP frames. */
  synchronized List<byte[]> handleHello(byte[] clientPublic) throws Exception {
    if (serverPrivate == null || clientPublic == null || clientPublic.length != 32) {
      throw new IllegalArgumentException("invalid hello");
    }
    byte[] shared = X25519.scalarmult(serverPrivate, clientPublic);
    if (X25519.isAllZero(shared)) {
      throw new SecurityException("invalid peer key");
    }
    try {
      sessionKey = deriveSessionKey(shared, clientPublic, serverPublic);
      rxSeq = 0;
      txSeq = 0;
    } finally {
      Arrays.fill(shared, (byte) 0);
    }
    return frameMessage(MSG_HELLO_RESP, 0, serverPublic, chunkSize);
  }

  /** Decrypts an incoming MSG_REQ payload into UTF-8 JSON text. */
  synchronized String decryptRequest(byte[] ciphertext, int flags) throws Exception {
    if (sessionKey == null) throw new IllegalStateException("session not established");
    int seq = ++rxSeq;
    byte[] plain = gcmDecrypt(sessionKey, DIR_PHONE_TO_RADIO, seq, ciphertext);
    if ((flags & FLAG_DEFLATE) != 0) {
      plain = inflateRaw(plain);
    }
    return new String(plain, StandardCharsets.UTF_8);
  }

  /** Encrypts (and optionally raw-deflates) a UTF-8 JSON response and slices it into TX frames. */
  synchronized List<byte[]> encryptResponse(String json) throws Exception {
    if (sessionKey == null) throw new IllegalStateException("session not established");
    byte[] raw = json.getBytes(StandardCharsets.UTF_8);
    int flags = 0;
    byte[] body = raw;
    if (raw.length > 256) {
      byte[] compressed = deflateRaw(raw);
      if (compressed.length < raw.length - 16) {
        body = compressed;
        flags |= FLAG_DEFLATE;
      }
    }
    int seq = ++txSeq;
    byte[] ct = gcmEncrypt(sessionKey, DIR_RADIO_TO_PHONE, seq, body);
    return frameMessage(MSG_RESP, flags, ct, chunkSize);
  }

  static byte[] deriveSessionKey(byte[] shared, byte[] clientPub, byte[] serverPub) throws Exception {
    MessageDigest sha = MessageDigest.getInstance("SHA-256");
    sha.update(KDF_LABEL);
    sha.update(shared);
    sha.update(clientPub);
    sha.update(serverPub);
    return sha.digest();
  }

  static byte[] makeNonce(byte dir, int seq) {
    byte[] nonce = new byte[12];
    nonce[0] = dir;
    nonce[4] = (byte) (seq >>> 24);
    nonce[5] = (byte) (seq >>> 16);
    nonce[6] = (byte) (seq >>> 8);
    nonce[7] = (byte) seq;
    return nonce;
  }

  static byte[] makeAad(byte dir, int seq) {
    return new byte[] {
        dir,
        (byte) (seq >>> 24),
        (byte) (seq >>> 16),
        (byte) (seq >>> 8),
        (byte) seq
    };
  }

  static byte[] gcmEncrypt(byte[] key, byte dir, int seq, byte[] plain) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, makeNonce(dir, seq)));
    cipher.updateAAD(makeAad(dir, seq));
    return cipher.doFinal(plain);
  }

  static byte[] gcmDecrypt(byte[] key, byte dir, int seq, byte[] ct) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, makeNonce(dir, seq)));
    cipher.updateAAD(makeAad(dir, seq));
    return cipher.doFinal(ct);
  }

  static List<byte[]> frameMessage(int msgType, int flags, byte[] payload, int chunkLimit) {
    int limit = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, chunkLimit));
    List<byte[]> frames = new ArrayList<>();
    int firstCap = limit - 6;
    int firstLen = Math.min(firstCap, payload.length);
    byte[] header = new byte[6 + firstLen];
    header[0] = (byte) FRAME_HEADER;
    header[1] = (byte) msgType;
    header[2] = (byte) flags;
    header[3] = (byte) ((payload.length >>> 16) & 0xff);
    header[4] = (byte) ((payload.length >>> 8) & 0xff);
    header[5] = (byte) (payload.length & 0xff);
    System.arraycopy(payload, 0, header, 6, firstLen);
    frames.add(header);

    int offset = firstLen;
    int seq = 1;
    int contCap = limit - 3;
    while (offset < payload.length) {
      int len = Math.min(contCap, payload.length - offset);
      byte[] cont = new byte[3 + len];
      cont[0] = (byte) FRAME_CONT;
      cont[1] = (byte) ((seq >>> 8) & 0xff);
      cont[2] = (byte) (seq & 0xff);
      System.arraycopy(payload, offset, cont, 3, len);
      frames.add(cont);
      offset += len;
      seq++;
    }
    return frames;
  }

  static byte[] deflateRaw(byte[] input) {
    Deflater deflater = new Deflater(Deflater.DEFAULT_COMPRESSION, true);
    try {
      deflater.setInput(input);
      deflater.finish();
      ByteArrayOutputStream out = new ByteArrayOutputStream(input.length / 2 + 16);
      byte[] buf = new byte[1024];
      while (!deflater.finished()) {
        int n = deflater.deflate(buf);
        if (n > 0) out.write(buf, 0, n);
      }
      return out.toByteArray();
    } finally {
      deflater.end();
    }
  }

  static byte[] inflateRaw(byte[] input) throws Exception {
    Inflater inflater = new Inflater(true);
    try {
      inflater.setInput(input);
      ByteArrayOutputStream out = new ByteArrayOutputStream(input.length * 2 + 16);
      byte[] buf = new byte[1024];
      while (!inflater.finished()) {
        int n = inflater.inflate(buf);
        if (n == 0) {
          if (inflater.needsInput() || inflater.needsDictionary()) break;
        } else {
          out.write(buf, 0, n);
          if (out.size() > MAX_MESSAGE_BYTES) throw new IllegalArgumentException("inflated too large");
        }
      }
      return out.toByteArray();
    } finally {
      inflater.end();
    }
  }
}
