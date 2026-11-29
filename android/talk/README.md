# 喂喂有回音（NeoTalkie 对讲）

Android 应用 ID：`com.neotalkie.talk`（显示名「喂喂有回音」）。原生 Java AI 语音对讲、PTT 采音与 ASR/AI/TTS 链路、下侧键（F8）轮换频道、播报时长限制、短期上下文与追问主题、本地最近 100 条文字记录、语音服务诊断及签名保护的 `CompanionProvider` 局域网配置接口。没有 HOME 入口。共享 UI 从 `android/common/` 编译。

在仓库根目录运行 `python3 android/scripts/build.py talk`；输出 `build/neotalkie-talk.apk`。启用和 ADB 私有配置见 [新设备启用](../../docs/getting-started.md)。
