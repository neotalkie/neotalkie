import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import {
  VoiceOverLanAuthError,
  VoiceOverLanClient,
  normalizeConfirmationCode,
  resolveEndpoints,
} from "../src/index.js";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function writeWsFrame(socket, opcode, payload) {
  const data = typeof payload === "string" ? Buffer.from(payload, "utf8") : Buffer.from(payload);
  let header;
  if (data.length <= 125) {
    header = Buffer.from([0x80 | opcode, data.length]);
  } else if (data.length <= 65535) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
  }
  socket.write(Buffer.concat([header, data]));
}

function createFrameParser(onFrame) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + len) return;
      const mask = masked ? buf.subarray(offset, offset + 4) : null;
      offset += maskLen;
      const payload = Buffer.from(buf.subarray(offset, offset + len));
      buf = buf.subarray(offset + len);
      if (mask) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      onFrame({ opcode, payload });
    }
  };
}

async function startMockHandset(code = "123456") {
  let connected = false;
  let activeSocket = null;
  const receivedDownlink = { starts: [], frames: [], ends: 0 };

  const server = http.createServer((req, res) => {
    if (req.url === "/status") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          device: "NeoTalkie-Test",
          app: "Voice over Lan",
          connected,
          ws: "/ws",
        })
      );
      return;
    }
    res.writeHead(404);
    res.end("Not Found");
  });

  server.on("upgrade", (req, socket) => {
    const key = req.headers["sec-websocket-key"];
    const accept = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    let authed = false;
    const parse = createFrameParser(({ opcode, payload }) => {
      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x1) {
        const msg = JSON.parse(payload.toString("utf8"));
        if (!authed) {
          if (msg.type === "auth" && msg.code === code) {
            authed = true;
            connected = true;
            activeSocket = socket;
            writeWsFrame(
              socket,
              0x1,
              JSON.stringify({
                type: "auth_ok",
                device: "NeoTalkie-Test",
                rate: 16000,
                channels: 1,
                format: "pcm16",
              })
            );
          } else {
            writeWsFrame(
              socket,
              0x1,
              JSON.stringify({ type: "auth_err", reason: "invalid_code", rotated: false })
            );
            socket.end();
          }
          return;
        }
        if (msg.type === "ping") {
          writeWsFrame(socket, 0x1, JSON.stringify({ type: "pong" }));
        } else if (msg.type === "audio_down_start") {
          receivedDownlink.starts.push(msg.rate);
        } else if (msg.type === "audio_down_end") {
          receivedDownlink.ends += 1;
        }
      } else if (opcode === 0x2 && authed) {
        receivedDownlink.frames.push(new Uint8Array(payload));
      }
    });

    socket.on("data", parse);
    socket.on("close", () => {
      if (activeSocket === socket) {
        activeSocket = null;
        connected = false;
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    port,
    receivedDownlink,
    sendText(obj) {
      writeWsFrame(activeSocket, 0x1, JSON.stringify(obj));
    },
    sendBinary(bytes) {
      writeWsFrame(activeSocket, 0x2, bytes);
    },
    async close() {
      if (activeSocket) activeSocket.destroy();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test("normalizeConfirmationCode and resolveEndpoints", () => {
  assert.equal(normalizeConfirmationCode("123 456"), "123456");
  assert.throws(() => normalizeConfirmationCode("12345"), RangeError);
  assert.deepEqual(resolveEndpoints({ host: "192.168.1.9" }), {
    wsUrl: "ws://192.168.1.9:8765/ws",
    httpBaseUrl: "http://192.168.1.9:8765",
  });
  assert.deepEqual(resolveEndpoints({ url: "http://10.0.0.2:9000" }), {
    wsUrl: "ws://10.0.0.2:9000/ws",
    httpBaseUrl: "http://10.0.0.2:9000",
  });
});

test("end-to-end auth, status, keys, uplink audio/WAV, ping, and downlink interrupt", async () => {
  const handset = await startMockHandset("654321");
  try {
    const client = new VoiceOverLanClient({
      host: "127.0.0.1",
      port: handset.port,
      clientName: "UnitTest",
    });

    // HTTP /status before connecting
    const statusBefore = await client.fetchStatus();
    assert.equal(statusBefore.device, "NeoTalkie-Test");
    assert.equal(statusBefore.connected, false);

    // Wrong confirmation code rejects with VoiceOverLanAuthError
    await assert.rejects(
      () => client.connect("000000"),
      (err) => err instanceof VoiceOverLanAuthError && err.reason === "invalid_code" && !err.rotated
    );

    // Correct confirmation code (with space) succeeds
    const info = await client.connect("654 321");
    assert.equal(info.device, "NeoTalkie-Test");
    assert.equal(info.rate, 16000);
    assert.equal(client.connected, true);

    // Ping/pong RTT
    const rtt = await client.ping();
    assert.ok(rtt >= 0 && rtt < 2000);

    // Key events & snapshot
    const keyLog = [];
    const unsubKey = client.on("key", (ev) => keyLog.push(`${ev.key}:${ev.state}`));
    let upDownFired = 0;
    client.on("up:down", () => {
      upDownFired++;
    });

    handset.sendText({ type: "key", key: "up", state: "down", ts: 100 });
    handset.sendText({ type: "key", key: "up", state: "up", ts: 150 });

    // Uplink PTT audio utterance (2 frames of 640B)
    const frames = [];
    const endPromise = new Promise((resolve) => client.once("audio:end", resolve));
    client.on("audio:frame", (f) => frames.push(f));

    handset.sendText({ type: "key", key: "ptt", state: "down", ts: 200 });
    handset.sendText({ type: "audio_up_start", rate: 16000, channels: 1, format: "pcm16" });
    const f1 = new Uint8Array(640).fill(0x20);
    const f2 = new Uint8Array(640).fill(0x40);
    handset.sendBinary(f1);
    handset.sendBinary(f2);
    handset.sendText({ type: "audio_up_end" });
    handset.sendText({ type: "key", key: "ptt", state: "up", ts: 240 });

    const utterance = await endPromise;
    assert.equal(frames.length, 2);
    assert.equal(utterance.frameCount, 2);
    assert.equal(utterance.byteLength, 1280);
    assert.equal(utterance.durationMs, 40);
    assert.equal(utterance.pcm.byteLength, 1280);
    const wav = utterance.toWav();
    assert.equal(wav.byteLength, 44 + 1280);
    assert.equal(upDownFired, 1);
    assert.ok(keyLog.includes("up:down") && keyLog.includes("ptt:down"));
    unsubKey();

    // Downlink playPcm (unpaced for fast unit test)
    const downPcm = new Uint8Array(1280).fill(0x11);
    const playRes = await client.playPcm(downPcm, { rate: 16000, pace: false });
    assert.equal(playRes.interrupted, false);
    assert.equal(playRes.bytesSent, 1280);
    assert.equal(playRes.framesSent, 2);

    // Wait briefly for server socket to process incoming frames
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(handset.receivedDownlink.starts, [16000]);
    assert.equal(handset.receivedDownlink.frames.length, 2);
    assert.equal(handset.receivedDownlink.ends, 1);

    // Downlink interruption when handset presses PTT
    const interruptedPromise = new Promise((resolve) => client.once("audio:interrupted", resolve));
    const stream = client.startAudioDown({ rate: 24000 });
    assert.equal(stream.write(new Uint8Array(960)), true);
    handset.sendText({ type: "audio_down_interrupted" });
    const interruptEv = await interruptedPromise;
    assert.equal(interruptEv.activeDownlink, true);
    assert.equal(stream.interrupted, true);
    assert.equal(stream.write(new Uint8Array(960)), false);

    client.disconnect();
    assert.equal(client.connected, false);
    assert.deepEqual(client.keys, { ptt: false, up: false, down: false });
  } finally {
    await handset.close();
  }
});
