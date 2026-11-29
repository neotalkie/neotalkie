package com.neotalkie.lanlink;

import android.util.Log;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Single-port HTTP status server + RFC 6455 WebSocket server bound to the handset's Wi-Fi IPv4.
 * Only one authenticated PC client is allowed at a time.
 */
final class LanVoiceServer {
  static final int PREFERRED_PORT = 8765;
  private static final String TAG = "VoiceOverLan";

  interface Listener {
    void onCodeRotated(String formattedCode);
    void onClientConnected(String clientName);
    void onClientDisconnected();
    boolean onAudioDownStart(int sampleRate);
    void onAudioDownFrame(byte[] pcm, int length);
    void onAudioDownEnd();
  }

  private final String deviceName;
  private final byte[] indexHtml;
  private final LanAuth auth;
  private final Listener listener;
  private final Object sendLock = new Object();
  private ServerSocket server;
  private Thread acceptThread;
  private volatile boolean running;
  private volatile Socket activeSocket;
  private volatile OutputStream activeOut;
  private volatile boolean receivingAudio;

  LanVoiceServer(String deviceName, byte[] indexHtml, LanAuth auth, Listener listener) {
    this.deviceName = deviceName;
    this.indexHtml = indexHtml;
    this.auth = auth;
    this.listener = listener;
  }

  int start(InetAddress bindAddress) throws IOException {
    ServerSocket sock;
    try {
      sock = new ServerSocket(PREFERRED_PORT, 4, bindAddress);
    } catch (IOException busy) {
      sock = new ServerSocket(0, 4, bindAddress);
    }
    server = sock;
    running = true;
    final ServerSocket bound = sock;
    acceptThread = new Thread(new Runnable() {
      public void run() {
        while (running) {
          try {
            final Socket client = bound.accept();
            new Thread(new Runnable() {
              public void run() { handleConnection(client); }
            }, "LanVoiceClient").start();
          } catch (IOException e) {
            if (running) Log.w(TAG, "Accept error", e);
            break;
          }
        }
      }
    }, "LanVoiceAccept");
    acceptThread.start();
    return sock.getLocalPort();
  }

  String formattedCode() {
    return auth.formattedCode();
  }

  boolean isClientConnected() {
    return activeOut != null && auth.isConnected();
  }

  String rotateCode() {
    disconnectClient();
    return auth.formattedCode();
  }

  void disconnectClient() {
    Socket s = activeSocket;
    activeSocket = null;
    activeOut = null;
    if (receivingAudio) {
      receivingAudio = false;
      listener.onAudioDownEnd();
    }
    if (s != null) {
      try { s.close(); } catch (IOException ignored) {}
    }
    auth.disconnect();
  }

  void sendKey(String key, boolean down, long ts) {
    sendJson("{\"type\":\"key\",\"key\":\"" + key + "\",\"state\":\"" + (down ? "down" : "up")
        + "\",\"ts\":" + ts + "}");
  }

  void sendAudioUpStart() {
    sendJson("{\"type\":\"audio_up_start\",\"rate\":16000,\"channels\":1,\"format\":\"pcm16\"}");
  }

  void sendAudioUpFrame(byte[] pcm, int length) {
    OutputStream out = activeOut;
    if (out == null) return;
    synchronized (sendLock) {
      if (activeOut != out) return;
      try {
        WebSocketCodec.writeBinary(out, pcm, length);
      } catch (IOException e) {
        closeQuietly(activeSocket);
      }
    }
  }

  void sendAudioUpEnd() {
    sendJson("{\"type\":\"audio_up_end\"}");
  }

  void sendAudioDownInterrupted() {
    receivingAudio = false;
    sendJson("{\"type\":\"audio_down_interrupted\"}");
  }

  void close() {
    running = false;
    Socket s = activeSocket;
    activeSocket = null;
    activeOut = null;
    if (receivingAudio) {
      receivingAudio = false;
      listener.onAudioDownEnd();
    }
    closeQuietly(s);
    ServerSocket srv = server;
    server = null;
    if (srv != null) {
      try { srv.close(); } catch (IOException ignored) {}
    }
  }

  private void sendJson(String json) {
    OutputStream out = activeOut;
    if (out == null) return;
    synchronized (sendLock) {
      if (activeOut != out) return;
      try {
        WebSocketCodec.writeText(out, json);
      } catch (IOException e) {
        closeQuietly(activeSocket);
      }
    }
  }

  private void handleConnection(Socket socket) {
    boolean promoted = false;
    try {
      socket.setTcpNoDelay(true);
      socket.setSoTimeout(15000);
      BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
      OutputStream out = socket.getOutputStream();
      String requestLine = readLine(in);
      if (requestLine == null || requestLine.isEmpty()) return;
      String[] parts = requestLine.split(" ");
      if (parts.length < 2) return;
      String method = parts[0];
      String path = parts[1];
      int q = path.indexOf('?');
      if (q >= 0) path = path.substring(0, q);

      Map<String, String> headers = new HashMap<String, String>();
      String line;
      while ((line = readLine(in)) != null && !line.isEmpty()) {
        int colon = line.indexOf(':');
        if (colon > 0) {
          headers.put(line.substring(0, colon).trim().toLowerCase(Locale.US),
              line.substring(colon + 1).trim());
        }
      }

      if ("GET".equals(method) && "/ws".equals(path)
          && "websocket".equalsIgnoreCase(headers.get("upgrade"))
          && headers.containsKey("sec-websocket-key")) {
        promoted = handleWebSocket(socket, in, out, headers.get("sec-websocket-key"));
        return;
      }

      if ("GET".equals(method) && ("/".equals(path) || "/index.html".equals(path))) {
        writeHttp(out, "200 OK", "text/html; charset=utf-8", indexHtml);
      } else if ("GET".equals(method) && "/status".equals(path)) {
        String body = "{\"device\":" + JSONObject.quote(deviceName)
            + ",\"app\":\"Voice over Lan\",\"connected\":" + isClientConnected()
            + ",\"ws\":\"/ws\"}";
        writeHttp(out, "200 OK", "application/json; charset=utf-8", body.getBytes(StandardCharsets.UTF_8));
      } else {
        writeHttp(out, "404 Not Found", "text/plain; charset=utf-8", "Not Found".getBytes(StandardCharsets.UTF_8));
      }
    } catch (IOException ignored) {
    } finally {
      if (promoted) {
        if (activeSocket == socket) {
          activeSocket = null;
          activeOut = null;
          if (receivingAudio) {
            receivingAudio = false;
            listener.onAudioDownEnd();
          }
          if (running) {
            auth.disconnect();
            listener.onClientDisconnected();
          }
        }
      }
      closeQuietly(socket);
    }
  }

  private boolean handleWebSocket(Socket socket, InputStream in, OutputStream out, String wsKey)
      throws IOException {
    String accept = WebSocketCodec.acceptKey(wsKey);
    String handshake = "HTTP/1.1 101 Switching Protocols\r\n"
        + "Upgrade: websocket\r\n"
        + "Connection: Upgrade\r\n"
        + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
    out.write(handshake.getBytes(StandardCharsets.US_ASCII));
    out.flush();

    WebSocketCodec.Frame first = WebSocketCodec.readFrame(in);
    if (first == null || first.opcode != WebSocketCodec.OP_TEXT) return false;
    String code = "";
    String clientName = "PC";
    try {
      JSONObject obj = new JSONObject(first.text());
      if (!"auth".equals(obj.optString("type"))) return false;
      code = obj.optString("code", "");
      String rawName = obj.optString("client", "").trim();
      if (!rawName.isEmpty()) clientName = rawName.length() > 24 ? rawName.substring(0, 24) : rawName;
    } catch (JSONException e) {
      return false;
    }

    LanAuth.Result res = auth.verify(code, System.currentTimeMillis());
    if (!res.ok) {
      WebSocketCodec.writeText(out, "{\"type\":\"auth_err\",\"reason\":\"" + res.reason
          + "\",\"rotated\":" + res.rotated + "}");
      if (res.rotated) listener.onCodeRotated(auth.formattedCode());
      return false;
    }

    socket.setSoTimeout(0);
    activeSocket = socket;
    activeOut = out;
    synchronized (sendLock) {
      WebSocketCodec.writeText(out, "{\"type\":\"auth_ok\",\"device\":" + JSONObject.quote(deviceName)
          + ",\"rate\":16000,\"channels\":1,\"format\":\"pcm16\"}");
    }
    listener.onClientConnected(clientName);

    while (running && activeSocket == socket) {
      WebSocketCodec.Frame frame = WebSocketCodec.readFrame(in);
      if (frame == null || frame.opcode == WebSocketCodec.OP_CLOSE) break;
      if (frame.opcode == WebSocketCodec.OP_PING) {
        synchronized (sendLock) {
          WebSocketCodec.writeFrame(out, WebSocketCodec.OP_PONG, frame.payload, 0, frame.payload.length);
        }
      } else if (frame.opcode == WebSocketCodec.OP_TEXT) {
        handleClientText(frame.text());
      } else if (frame.opcode == WebSocketCodec.OP_BINARY) {
        if (receivingAudio) listener.onAudioDownFrame(frame.payload, frame.payload.length);
      }
    }
    return true;
  }

  private void handleClientText(String text) {
    try {
      JSONObject obj = new JSONObject(text);
      String type = obj.optString("type");
      if ("ping".equals(type)) {
        sendJson("{\"type\":\"pong\"}");
      } else if ("audio_down_start".equals(type)) {
        int rate = obj.optInt("rate", LanAudioBridge.CAPTURE_RATE);
        if (listener.onAudioDownStart(rate)) {
          receivingAudio = true;
        } else {
          sendAudioDownInterrupted();
        }
      } else if ("audio_down_end".equals(type)) {
        if (receivingAudio) {
          receivingAudio = false;
          listener.onAudioDownEnd();
        }
      }
    } catch (JSONException ignored) {}
  }

  private static void writeHttp(OutputStream out, String status, String contentType, byte[] body)
      throws IOException {
    String header = "HTTP/1.1 " + status + "\r\n"
        + "Content-Type: " + contentType + "\r\n"
        + "Content-Length: " + body.length + "\r\n"
        + "Cache-Control: no-store\r\n"
        + "Connection: close\r\n\r\n";
    out.write(header.getBytes(StandardCharsets.US_ASCII));
    out.write(body);
    out.flush();
  }

  private static String readLine(InputStream in) throws IOException {
    ByteArrayOutputStream buf = new ByteArrayOutputStream(128);
    int prev = -1;
    while (buf.size() < 4096) {
      int b = in.read();
      if (b < 0) return buf.size() == 0 ? null : buf.toString("ISO-8859-1");
      if (b == '\n') {
        byte[] raw = buf.toByteArray();
        int len = (raw.length > 0 && prev == '\r') ? raw.length - 1 : raw.length;
        return new String(raw, 0, len, StandardCharsets.ISO_8859_1);
      }
      buf.write(b);
      prev = b;
    }
    throw new IOException("HTTP header line too long");
  }

  private static void closeQuietly(Socket s) {
    if (s != null) {
      try { s.close(); } catch (IOException ignored) {}
    }
  }
}
