package com.neotalkie.device;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;

public final class BleSyncSessionTest {
  private static void check(boolean ok, String msg) {
    if (!ok) throw new AssertionError(msg);
  }

  private static byte[] hex(String s) {
    int n = s.length() / 2;
    byte[] out = new byte[n];
    for (int i = 0; i < n; i++) out[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
    return out;
  }

  private static String toHex(byte[] data) {
    StringBuilder sb = new StringBuilder(data.length * 2);
    for (byte b : data) sb.append(String.format("%02x", b & 0xff));
    return sb.toString();
  }

  public static void main(String[] args) throws Exception {
    if (args.length > 0 && "bridge".equals(args[0])) {
      runBridge();
      return;
    }

    // 1. RFC 7748 Section 6.1 X25519 test vector
    byte[] alicePriv = hex("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a");
    byte[] alicePub = X25519.publicFromPrivate(alicePriv);
    check("8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a".equals(toHex(alicePub)), "alicePub");

    byte[] bobPriv = hex("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb");
    byte[] bobPub = X25519.publicFromPrivate(bobPriv);
    check("de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f".equals(toHex(bobPub)), "bobPub");

    byte[] ss1 = X25519.scalarmult(alicePriv, bobPub);
    byte[] ss2 = X25519.scalarmult(bobPriv, alicePub);
    check("4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742".equals(toHex(ss1)), "shared1");
    check(toHex(ss1).equals(toHex(ss2)), "shared match");

    // 2. Full 1-RTT session roundtrip at MTU=20 and MTU=185
    for (int mtu : new int[] { 23, 185 }) {
      BleSyncSession server = new BleSyncSession(bobPriv);
      server.setMtu(mtu);

      List<byte[]> helloFrames = BleSyncSession.frameMessage(BleSyncSession.MSG_HELLO_REQ, 0, alicePub, mtu - 3);
      BleSyncSession.IncomingMessage helloMsg = null;
      for (byte[] f : helloFrames) helloMsg = server.feedFrame(f);
      check(helloMsg != null && helloMsg.type == BleSyncSession.MSG_HELLO_REQ, "hello assembled");

      List<byte[]> respFrames = server.handleHello(helloMsg.payload);
      BleSyncSession clientReassembler = new BleSyncSession();
      BleSyncSession.IncomingMessage helloResp = null;
      for (byte[] f : respFrames) helloResp = clientReassembler.feedFrame(f);
      check(helloResp != null && helloResp.type == BleSyncSession.MSG_HELLO_RESP, "hello resp");
      check(toHex(helloResp.payload).equals(toHex(bobPub)), "server pub matches");

      byte[] clientKey = BleSyncSession.deriveSessionKey(ss1, alicePub, bobPub);

      // Client sends encrypted Chinese config JSON
      String reqJson = "{\"op\":\"push_config\",\"wifi\":{\"ssid\":\"测试WiFi_2.4G\",\"password\":\"pass1234\"},\"talk\":{\"apiKey\":\"sk-test-中文密钥\"}}";
      byte[] reqCt = BleSyncSession.gcmEncrypt(clientKey, (byte) 0x01, 1, reqJson.getBytes(StandardCharsets.UTF_8));
      List<byte[]> reqFrames = BleSyncSession.frameMessage(BleSyncSession.MSG_REQ, 0, reqCt, mtu - 3);
      BleSyncSession.IncomingMessage rxMsg = null;
      for (byte[] f : reqFrames) rxMsg = server.feedFrame(f);
      check(rxMsg != null && rxMsg.type == BleSyncSession.MSG_REQ, "req assembled");
      String decryptedReq = server.decryptRequest(rxMsg.payload, rxMsg.flags);
      check(reqJson.equals(decryptedReq), "decrypted req matches");

      // Server sends large repetitive 50-record JSON (triggers raw deflate compression)
      StringBuilder big = new StringBuilder("{\"ok\":true,\"rows\":[");
      for (int i = 1; i <= 50; i++) {
        if (i > 1) big.append(',');
        big.append("{\"id\":").append(i)
            .append(",\"channelName\":\"助手频道\",\"topic\":\"天气查询\",\"question\":\"今天北京天气怎么样？\",\"answer\":\"今天北京晴转多云，气温二十度，适合户外活动。\"}");
      }
      big.append("]}");
      String respJson = big.toString();
      List<byte[]> outFrames = server.encryptResponse(respJson);
      BleSyncSession.IncomingMessage rxResp = null;
      for (byte[] f : outFrames) rxResp = clientReassembler.feedFrame(f);
      check(rxResp != null && rxResp.type == BleSyncSession.MSG_RESP, "resp assembled");
      check((rxResp.flags & BleSyncSession.FLAG_DEFLATE) != 0, "large resp should be deflated");
      byte[] plainResp = BleSyncSession.gcmDecrypt(clientKey, (byte) 0x02, 1, rxResp.payload);
      String decodedResp = new String(BleSyncSession.inflateRaw(plainResp), StandardCharsets.UTF_8);
      check(respJson.equals(decodedResp), "inflated resp matches");

      // Tamper rejection
      byte[] badCt = reqCt.clone();
      badCt[badCt.length - 1] ^= 1;
      boolean rejected = false;
      try {
        server.decryptRequest(badCt, 0);
      } catch (Exception expected) {
        rejected = true;
      }
      check(rejected, "tampered ciphertext must be rejected");
      server.destroy();
    }
    System.out.println("BleSyncSessionTest OK");
  }

  /** Stdin/stdout bridge for cross-repo JS <-> Java interop tests. */
  private static void runBridge() throws Exception {
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    BleSyncSession server = new BleSyncSession();
    String line;
    while ((line = in.readLine()) != null) {
      if (line.startsWith("MTU ")) {
        server.setMtu(Integer.parseInt(line.substring(4).trim()));
        System.out.println("OK");
      } else if (line.startsWith("RX ")) {
        BleSyncSession.IncomingMessage msg = server.feedFrame(hex(line.substring(3).trim()));
        if (msg == null) {
          System.out.println("MORE");
        } else if (msg.type == BleSyncSession.MSG_HELLO_REQ) {
          List<byte[]> out = server.handleHello(msg.payload);
          StringBuilder sb = new StringBuilder("TX");
          for (byte[] f : out) sb.append(' ').append(toHex(f));
          System.out.println(sb);
        } else if (msg.type == BleSyncSession.MSG_REQ) {
          String req = server.decryptRequest(msg.payload, msg.flags);
          System.out.println("REQ " + req);
        }
      } else if (line.startsWith("RESP ")) {
        String json = line.substring(5);
        List<byte[]> out = server.encryptResponse(json);
        StringBuilder sb = new StringBuilder("TX");
        for (byte[] f : out) sb.append(' ').append(toHex(f));
        System.out.println(sb);
      } else if (line.equals("QUIT")) {
        break;
      }
    }
    server.destroy();
  }
}
