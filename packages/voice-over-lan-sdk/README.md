# `@neotalkie/voice-over-lan`

面向 Node.js 的 JavaScript / TypeScript SDK，用于对接 NeoTalkie 手台上的 **[Voice over Lan](../../android/lan-link/)**（`com.neotalkie.lanlink`）局域网语音与按键桥接服务。

为确保跨平台稳定可靠（macOS / Windows / Linux 无需本地编译工具链），本包采用 Node.js 生态成熟依赖：
- **WebSocket**：[`ws`](https://github.com/websockets/ws)（支持全版本 Node.js，也允许通过 `options.WebSocket` 注入自定义实现）
- **mDNS 局域网发现**：[`bonjour-service`](https://github.com/onlxltd/bonjour-service)（纯 JS，完整支持多网卡、两阶段查询及设备上下线监听）

## 能力总览

| 手台端能力 | SDK 对应 API |
| --- | --- |
| mDNS 广播 `_neotalkie._tcp.` | `discoverDevices()`（一次性扫描）、`createDiscoveryBrowser()`（持续监听上线/下线） |
| HTTP 状态接口 `GET /status` | `client.fetchStatus()` |
| 6 位确认码 WebSocket 认证（`/ws`） | `client.connect(code)`、`VoiceOverLanAuthError` |
| 实体按键订阅（`ptt` / `up` F7 / `down` F8） | `client.on("key" \| "ptt:down" \| "ptt:up" \| "up:down" \| "down:down" ...)`、`client.keys` |
| PTT 上行 16 kHz PCM 语音（含手台断网本地缓冲重连补发） | `client.on("audio:start" \| "audio:frame" \| "audio:end")`、`ev.toWav()` |
| PC 下行 PCM 语音播报（支持 8/16/24/44.1/48 kHz）与 PTT 打断 | `client.playPcm()`、`client.startAudioDown()`、`client.on("audio:interrupted")` |
| 协议心跳 `ping` / `pong` | `client.ping()`、`heartbeatIntervalMs` |

## 安装与运行测试

```sh
cd packages/voice-over-lan-sdk
npm install
npm test
```

## 快速上手（Node.js）

```js
import {
  VoiceOverLanClient,
  discoverDevices,
  createDiscoveryBrowser,
} from "./src/index.js";
import { writeFile } from "node:fs/promises";

// 1. 局域网 mDNS 发现手台（也可使用 createDiscoveryBrowser 持续监听上下线，或直接填 IP:端口）
const [device] = await discoverDevices({ timeoutMs: 2000 });
const client = new VoiceOverLanClient({
  url: device ? device.wsUrl : "ws://192.168.1.42:8765/ws",
  clientName: "My PC Bridge",
  heartbeatIntervalMs: 15000,
});

// 2. 订阅实体按键
client.on("key", ({ key, state, ts }) => {
  console.log(`[KEY] ${key} -> ${state} (${ts})`);
});
client.on("up:down", () => console.log("上键 (F7) 按下"));
client.on("down:down", () => console.log("下键 (F8) 按下"));

// 3. 订阅手台 PTT 语音（支持逐帧流式消费 + 结束时直接拿到完整 PCM / WAV）
client.on("audio:frame", ({ rms, frameIndex }) => {
  if (frameIndex % 10 === 0) console.log(`音量 RMS=${rms.toFixed(3)}`);
});
client.on("audio:end", async ({ id, durationMs, toWav }) => {
  console.log(`第 ${id} 段语音结束，时长 ${durationMs} ms`);
  await writeFile(`ptt-${id}.wav`, toWav());
});

// 4. 监听下行播报被手台 PTT 打断
client.on("audio:interrupted", () => {
  console.log("手台按下 PTT，下行播报已打断");
});

// 5. 输入手台屏幕上的 6 位确认码建立独占连接
const info = await client.connect("123 456");
console.log("已连接手台:", info);

// 6. 向手台扬声器播报 PCM16 LE 音频（整段或流式均可）
// const res = await client.playPcm(pcmUint8Array, { rate: 16000 });
// const stream = client.startAudioDown({ rate: 24000 });
// stream.write(chunk);
// stream.end();
```
