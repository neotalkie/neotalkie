# Voice over Lan

Android 应用 ID：`com.neotalkie.lanlink`（显示名「Voice over Lan」）。局域网实体按键与双向语音桥接应用：仅在亮屏且前台运行时经 mDNS（`_neotalkie._tcp.`）广播，提供内置 HTTP 状态页与 6 位确认码保护的 RFC 6455 WebSocket 服务（连续输错 5 次自动刷新并冷却）；无论连接状态，按住 PTT 立即本地缓冲采集 16 kHz 单声道 PCM、松开即刻停录并在断线重连后完整补发，实时上报 PTT / F7 / F8 按键事件，并支持播报 PC 下发的 PCM 语音（按住 PTT 立即打断），接入共享底部音量条。息屏或离开前台立即停服、清缓冲并注销 mDNS。无第三方运行时依赖。

在仓库根目录运行 `python3 android/scripts/build.py lan-link`；输出 `build/neotalkie-lan-link.apk`。配套 Node.js JS/TS 客户端见 [`packages/voice-over-lan-sdk/`](../../packages/voice-over-lan-sdk/README.md)，使用说明见 [Android 工程](../README.md#voice-over-lan局域网按键与语音桥接)。
