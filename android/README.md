# Android 工程

本目录交付桌面、对讲、可选的蓝牙音箱模式（Audio Link）以及 Voice over Lan 四个 APK。四个应用各自拥有 Manifest、资源、源码及测试，并在编译期共享 `common/` 中的 Java 源码。

当前使用 Python 脚本直接调用 JDK 17 与 Android SDK 构建，没有 Gradle 工程，也不使用 Node 运行时。电脑依赖与首次安装见 [新设备启用](../docs/getting-started.md)。

在仓库根目录执行：

```sh
make android-setup
make android-build
make android-test
make install SERIAL=YOUR_SERIAL
```

只构建一个应用可运行 `python3 android/scripts/build.py launcher`、`talk`、`audio-link` 或 `lan-link`。APK 输出到各自的 `build/`。默认安装命令 `make install SERIAL=...` 会一次性安装全部四个 APK 并检查 Device Owner 状态。公共 UI 来自 `config/radio-ui/`，调整后先运行 `make ui-generate`；检查流程见 [UI 契约](../docs/radio-ui-contract.md)。

`data/android/private/` 中的本机签名和对讲私有配置应保留，不得提交。四个 APK 使用同一份本地签名，升级时覆盖安装。[应用边界与 PTT 接口](../docs/architecture.md)。

### 蓝牙音箱模式（原 NeoTalkie Audio Link）

请搭配同签名、包含蓝牙控制服务的桌面版本使用。配网与音箱共用[桌面的蓝牙仲裁服务](../docs/architecture.md#蓝牙生命周期)。音箱关闭后由桌面完成恢复，无需等待即可进入手机配置。

1. 打开「蓝牙音箱模式」，按确定键触发「蓝牙配对」。如果出现系统确认，选「允许」。配对窗口为 120 秒。在手机或电脑的蓝牙列表中选择首页显示的设备名并核对配对码。
2. 听音乐时，在手机或电脑的媒体输出列表中选择手台即可通过 A2DP Sink 播放媒体音频（当前版本为纯蓝牙音箱模式，已移除 HFP 麦克风）。若从旧版升级后仍只显示旧服务，可在蓝牙音箱模式打开时断开并重连手台。
   在首页转动旋钮，底部音量条显示当前媒体音量（`STREAM_MUSIC`）档位，停转 1.6 秒后收起。
3. 在首页按返回即退出。回到桌面或切到其他应用也会关闭蓝牙音箱模式，自动恢复原蓝牙角色，可直接打开「喂喂有回音」。

构建目标为 `audio-link`，产物为 `android/audio-link/build/neotalkie-audio-link.apk`，包名为 `com.neotalkie.btspeaker`（OTA 更新会自动清理旧包 `com.neotalkie.hfpmic`）。

### Voice over Lan（局域网按键与语音桥接）

1. 确保手台已连接 Wi-Fi，在桌面打开 **Voice over Lan**。手台启动本地 HTTP/WebSocket 服务并经 mDNS（`_neotalkie._tcp.`）广播，首页显示局域网地址与 6 位确认码。
2. 在同局域网 PC 浏览器打开首页显示的地址（或由 PC 客户端经 mDNS 发现 `/ws`），输入 6 位确认码即可直连，无需在手台再次确认。
3. 网页端实时显示 PTT / 上键（F7）/ 下键（F8）状态并可监听手台按住 PTT 传来的 16 kHz PCM 语音；PC 客户端亦可通过 WebSocket 下发 PCM 语音由手台播报（按住 PTT 可随时打断）。
4. 息屏、按返回或切换其他应用时自动停服并注销 mDNS。构建目标为 `lan-link`，产物为 `android/lan-link/build/neotalkie-lan-link.apk`（包名 `com.neotalkie.lanlink`）。
