package com.neotalkie.device;

import java.io.*;
import java.nio.charset.Charset;
import java.util.zip.GZIPInputStream;

/** Volcengine v3 binary framing for streaming ASR. */
public final class Protocol {
  public static final Charset UTF8 = Charset.forName("UTF-8");
  public static final int MAX = 2 * 1024 * 1024;

  public static final class Frame {
    public int error;
    public boolean last;
    public byte[] body;
  }

  public static byte[] asr(byte[] body, boolean audio, boolean last) throws IOException {
    ByteArrayOutputStream b = new ByteArrayOutputStream(body.length + 8);
    DataOutputStream d = new DataOutputStream(b);
    d.write(
        new byte[] {
          0x11, (byte) (audio ? (last ? 0x22 : 0x20) : 0x10), (byte) (audio ? 0 : 0x10), 0
        });
    d.writeInt(body.length);
    d.write(body);
    return b.toByteArray();
  }

  private static byte[] field(DataInputStream d) throws IOException {
    int n = d.readInt();
    if (n < 0 || n > MAX || n > d.available()) throw new IOException("Invalid frame length");
    byte[] b = new byte[n];
    d.readFully(b);
    return b;
  }

  public static Frame decode(byte[] bytes) throws IOException {
    if (bytes.length < 8 || bytes.length > MAX + 4096) throw new IOException("Invalid frame size");
    int header = (bytes[0] & 15) * 4, kind = (bytes[1] & 255) >> 4, flags = bytes[1] & 15;
    int serial = (bytes[2] & 255) >> 4, compression = bytes[2] & 15;
    if ((bytes[0] & 255) >> 4 != 1
        || header < 4
        || header > bytes.length
        || (kind != 9 && kind != 15)
        || serial > 1
        || compression > 1) throw new IOException("Unsupported voice frame");
    DataInputStream d =
        new DataInputStream(new ByteArrayInputStream(bytes, header, bytes.length - header));
    Frame f = new Frame();
    if (kind == 15) f.error = d.readInt();
    if ((flags & 1) != 0) d.readInt();
    f.body = field(d);
    if (d.available() != 0) throw new IOException("Trailing voice data");
    if (compression == 1) {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      GZIPInputStream in = new GZIPInputStream(new ByteArrayInputStream(f.body));
      byte[] buf = new byte[4096];
      int n;
      while ((n = in.read(buf)) != -1) {
        if (out.size() + n > MAX) throw new IOException("Inflated frame too large");
        out.write(buf, 0, n);
      }
      in.close();
      f.body = out.toByteArray();
    }
    f.last = (flags & 2) != 0;
    if (kind != 9 && f.error == 0) throw new IOException("Unexpected ASR frame");
    return f;
  }

  private Protocol() {}
}
