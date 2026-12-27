package com.neotalkie.lanlink;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Minimal RFC 6455 WebSocket handshake and frame codec with zero external dependencies. */
final class WebSocketCodec {
  static final int OP_CONTINUATION = 0x0;
  static final int OP_TEXT = 0x1;
  static final int OP_BINARY = 0x2;
  static final int OP_CLOSE = 0x8;
  static final int OP_PING = 0x9;
  static final int OP_PONG = 0xA;
  static final int MAX_PAYLOAD = 262144;
  private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

  static final class Frame {
    final int opcode;
    final byte[] payload;

    Frame(int opcode, byte[] payload) {
      this.opcode = opcode;
      this.payload = payload;
    }

    String text() {
      return new String(payload, StandardCharsets.UTF_8);
    }
  }

  static String acceptKey(String clientKey) {
    try {
      MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
      byte[] digest = sha1.digest((clientKey.trim() + GUID).getBytes(StandardCharsets.US_ASCII));
      return base64(digest);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  static Frame readFrame(InputStream in) throws IOException {
    int fragmentedOpcode = -1;
    ByteArrayOutputStream assembled = null;

    while (true) {
      int b0 = in.read();
      if (b0 < 0) return fragmentedOpcode < 0 ? null : new Frame(OP_CLOSE, new byte[0]);
      int b1 = in.read();
      if (b1 < 0) throw new EOFException("Truncated WebSocket header");
      boolean fin = (b0 & 0x80) != 0;
      int opcode = b0 & 0x0F;
      boolean masked = (b1 & 0x80) != 0;
      long length = b1 & 0x7F;
      if (length == 126) {
        byte[] ext = readExact(in, 2);
        length = ((ext[0] & 0xFF) << 8) | (ext[1] & 0xFF);
      } else if (length == 127) {
        byte[] ext = readExact(in, 8);
        length = 0;
        for (int i = 0; i < 8; i++) length = (length << 8) | (ext[i] & 0xFF);
      }
      if (length < 0 || length > MAX_PAYLOAD) {
        throw new IOException("WebSocket frame too large: " + length);
      }
      byte[] mask = masked ? readExact(in, 4) : null;
      byte[] payload = readExact(in, (int) length);
      if (mask != null) {
        for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }

      if (opcode >= OP_CLOSE) {
        return new Frame(opcode, payload);
      }
      if (fragmentedOpcode < 0) {
        if (opcode == OP_CONTINUATION) {
          throw new IOException("Unexpected continuation frame");
        }
        if (fin) {
          return new Frame(opcode, payload);
        }
        fragmentedOpcode = opcode;
        assembled = new ByteArrayOutputStream(Math.max(256, payload.length * 2));
        assembled.write(payload);
      } else {
        if (opcode != OP_CONTINUATION) {
          throw new IOException("Expected continuation frame, got opcode " + opcode);
        }
        if (assembled.size() + payload.length > MAX_PAYLOAD) {
          throw new IOException("Fragmented WebSocket message too large");
        }
        assembled.write(payload);
        if (fin) {
          return new Frame(fragmentedOpcode, assembled.toByteArray());
        }
      }
    }
  }

  static void writeFrame(OutputStream out, int opcode, byte[] payload, int offset, int length)
      throws IOException {
    out.write(0x80 | (opcode & 0x0F));
    if (length <= 125) {
      out.write(length);
    } else if (length <= 65535) {
      out.write(126);
      out.write((length >>> 8) & 0xFF);
      out.write(length & 0xFF);
    } else {
      out.write(127);
      long len = length & 0xFFFFFFFFL;
      for (int shift = 56; shift >= 0; shift -= 8) out.write((int) ((len >>> shift) & 0xFF));
    }
    if (length > 0) out.write(payload, offset, length);
    out.flush();
  }

  static void writeText(OutputStream out, String text) throws IOException {
    byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
    writeFrame(out, OP_TEXT, bytes, 0, bytes.length);
  }

  static void writeBinary(OutputStream out, byte[] data, int length) throws IOException {
    writeFrame(out, OP_BINARY, data, 0, length);
  }

  private static byte[] readExact(InputStream in, int count) throws IOException {
    byte[] buf = new byte[count];
    int offset = 0;
    while (offset < count) {
      int n = in.read(buf, offset, count - offset);
      if (n < 0) throw new EOFException("Unexpected end of WebSocket stream");
      offset += n;
    }
    return buf;
  }

  private static String base64(byte[] bytes) {
    StringBuilder sb = new StringBuilder(((bytes.length + 2) / 3) * 4);
    for (int i = 0; i < bytes.length; i += 3) {
      int b0 = bytes[i] & 0xFF;
      int b1 = (i + 1 < bytes.length) ? (bytes[i + 1] & 0xFF) : 0;
      int b2 = (i + 2 < bytes.length) ? (bytes[i + 2] & 0xFF) : 0;
      sb.append(B64[b0 >>> 2]);
      sb.append(B64[((b0 & 0x03) << 4) | (b1 >>> 4)]);
      sb.append(i + 1 < bytes.length ? B64[((b1 & 0x0F) << 2) | (b2 >>> 6)] : '=');
      sb.append(i + 2 < bytes.length ? B64[b2 & 0x3F] : '=');
    }
    return sb.toString();
  }

  private WebSocketCodec() {}
}
