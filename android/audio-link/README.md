# 蓝牙音箱模式（NeoTalkie Audio Link）

Android 应用 ID：`com.neotalkie.btspeaker`（显示名「蓝牙音箱模式」，原 `com.neotalkie.hfpmic` / NeoTalkie Audio Link）。面向 `mx_b5`（Android 5.1.1）的纯 A2DP Sink 蓝牙音箱应用：前台可见时启用 `persist.service.bt.a2dp.sink` 并关闭 `persist.service.bt.hfp.client`（已移除 HFP 麦克风），按确定键开启 120 秒可发现配对窗口，复用 `android/common/` 共享底部音量条控制媒体音量（`STREAM_MUSIC`），退出或切换应用时自动恢复原蓝牙角色与开关状态。无第三方运行时依赖。

在仓库根目录运行 `python3 android/scripts/build.py audio-link`；输出 `build/neotalkie-audio-link.apk`。使用说明见 [Android 工程](../README.md#蓝牙音箱模式原-neotalkie-audio-link)，架构与硬件细节见 [系统架构](../../docs/architecture.md)。
