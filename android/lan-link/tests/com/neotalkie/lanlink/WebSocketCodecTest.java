package com.neotalkie.lanlink;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public final class WebSocketCodecTest {
  private static void assertTrue(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  private static void testRfc6455AcceptKey() {
    // Official RFC 6455 section 1.3 test vector.
    String expected = "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=";
    String actual = WebSocketCodec.acceptKey("dGhlIHNhbXBsZSBub25jZQ==");
    assertTrue(expected.equals(actual), "RFC 6455 accept key mismatch: " + actual);
  }

  private static void testTextAndBinaryRoundTrip() throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    WebSocketCodec.writeText(out, "{\"type\":\"key\",\"key\":\"ptt\",\"state\":\"down\"}");
    byte[] pcm = new byte[640];
    for (int i = 0; i < pcm.length; i++) pcm[i] = (byte) (i * 31);
    WebSocketCodec.writeBinary(out, pcm, pcm.length);

    ByteArrayInputStream in = new ByteArrayInputStream(out.toByteArray());
    WebSocketCodec.Frame f1 = WebSocketCodec.readFrame(in);
    assertTrue(f1 != null && f1.opcode == WebSocketCodec.OP_TEXT, "text opcode");
    assertTrue(f1.text().contains("\"ptt\""), "text payload");

    WebSocketCodec.Frame f2 = WebSocketCodec.readFrame(in);
    assertTrue(f2 != null && f2.opcode == WebSocketCodec.OP_BINARY, "binary opcode");
    assertTrue(Arrays.equals(pcm, f2.payload), "binary 640B PCM payload");
  }

  private static void testMaskedClientFrame() throws Exception {
    byte[] raw = "{\"type\":\"auth\",\"code\":\"123456\"}".getBytes(StandardCharsets.UTF_8);
    byte[] mask = {0x37, (byte) 0xfa, 0x21, 0x3d};
    ByteArrayOutputStream wire = new ByteArrayOutputStream();
    wire.write(0x80 | WebSocketCodec.OP_TEXT);
    wire.write(0x80 | raw.length);
    wire.write(mask);
    for (int i = 0; i < raw.length; i++) wire.write(raw[i] ^ mask[i & 3]);

    WebSocketCodec.Frame decoded = WebSocketCodec.readFrame(new ByteArrayInputStream(wire.toByteArray()));
    assertTrue(decoded != null && decoded.opcode == WebSocketCodec.OP_TEXT, "masked opcode");
    assertTrue("{\"type\":\"auth\",\"code\":\"123456\"}".equals(decoded.text()), "masked text");
  }

  private static void testFragmentedMessageReassembly() throws Exception {
    byte[] part1 = "{\"type\":\"audio_".getBytes(StandardCharsets.UTF_8);
    byte[] part2 = "down_end\"}".getBytes(StandardCharsets.UTF_8);
    ByteArrayOutputStream wire = new ByteArrayOutputStream();
    // First fragment: FIN=0, opcode=OP_TEXT
    wire.write(WebSocketCodec.OP_TEXT);
    wire.write(part1.length);
    wire.write(part1);
    // Final fragment: FIN=1, opcode=OP_CONTINUATION
    wire.write(0x80 | WebSocketCodec.OP_CONTINUATION);
    wire.write(part2.length);
    wire.write(part2);

    WebSocketCodec.Frame decoded = WebSocketCodec.readFrame(new ByteArrayInputStream(wire.toByteArray()));
    assertTrue(decoded != null && decoded.opcode == WebSocketCodec.OP_TEXT, "reassembled opcode");
    assertTrue("{\"type\":\"audio_down_end\"}".equals(decoded.text()), "reassembled text");
  }

  public static void main(String[] args) throws Exception {
    testRfc6455AcceptKey();
    testTextAndBinaryRoundTrip();
    testMaskedClientFrame();
    testFragmentedMessageReassembly();
    System.out.println("Voice over Lan WebSocket codec checks passed");
  }
}
