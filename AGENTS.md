# NeoTalkie 仓库开发规范

本仓库统一承载 NeoTalkie 全部对外开源项目：手台 Android 固件（`android/`）、微信小程序助手（`miniprogram/`）、设计资源包（`design-kit/`）以及 Voice over Lan 客户端 SDK（`voice-over-lan-sdk/`）。各子目录使用各自原生工具链独立构建与测试。

## 范围与边界

本仓库仅包含设备端开源软件与开发工具，不包含任何平台后台、账号数据、云端密钥或用户录音。自动化测试与离线演示不得连接外部服务；真机硬件功能、蓝牙、真实模型与付费语音验收均由操作者明确触发，不纳入自动测试。

| 目录 | 职责 |
| --- | --- |
| `android/launcher/` | 独立桌面 APK（`com.neotalkie.launcher`，显示名「NeoTalkie桌面」）：HOME 桌面、设备管理页（单屏居中，发现更新时追加第四行，网络状态、语音服务诊断入口、本机信息、软件更新）、Android 系统设置入口、前台 BLE 加密配网与配置同步，熄屏关闭、亮屏返回配置页时重新广播（`BleSetupActivity` / `BleSyncSession`）、已绑定手机亮屏局域网管理（`ManagementService`）、签名保护的 PTT 交接 Provider，以及基于 Device Owner 的 OTA 检查、校验与静默安装。 |
| `android/talk/` | 独立对讲 APK（`com.neotalkie.talk`，显示名「喂喂有回音」）：PTT 采音、ASR/AI/TTS 对话链路、短期上下文与 `<topic>` 追问主题、下侧键（F8）轮换已配置频道、EXIT 从回答返回讲话页、按频道限制播报时长、本地最近 500 条文字记录与用量统计、语音服务诊断、签名保护的 Companion Provider。 |
| `android/audio-link/` | 可选 mx_b5 蓝牙音箱 APK（`com.neotalkie.btspeaker`，显示名「蓝牙音箱模式」，原 NeoTalkie Audio Link）：前台可见时仅启用 A2DP Sink 媒体播放（已移除 HFP 麦克风），复用共享底部音量条控制媒体音量；配对按钮触发 120 秒可发现窗口并由系统完成绑定。 |
| `android/lan-link/` | 独立局域网语音按键桥接 APK（`com.neotalkie.lanlink`，显示名「Voice over Lan」）：仅亮屏且前台运行时通过 mDNS 广播 `_neotalkie._tcp.`，提供内置 HTTP 状态页与 6 位确认码保护的 RFC 6455 WebSocket，无论网络状态按住 PTT 即本地缓冲采音、松开即刻停录并在 Wi-Fi/客户端重连后完整补发，实时上报 PTT/F7/F8 按键事件与 16 kHz PCM 语音，并播报 PC 下发的 PCM 语音。 |
| `voice-over-lan-sdk/` | `Voice over Lan` 对应的 Node.js JS/TS 客户端子包（`@neotalkie/voice-over-lan`，基于 `ws` + `bonjour-service`），封装 mDNS 设备发现（`_neotalkie._tcp.`，支持一次性扫描与持续监听）、`/status` 查询、6 位确认码认证、实体按键订阅、上行 PTT PCM/WAV 接收、下行 PCM 播报与 PTT 打断以及心跳保活。 |
| `miniprogram/` | 微信小程序配套助手与移动端静态原型，提供 BLE 加密配网与配置同步、亮屏局域网同步问答记录、音色库试听与频道管理；`npm test` 会调用 JDK 17 验证与 `android/` 的跨端协议互通。 |
| `design-kit/` | 160×128 像素屏设计体系资源包：183 张基准界面 PNG、Design Tokens、点阵位图、本地像素屏渲染器、设备插画、SVG 图标与字体。 |
| `android/common/` | 编译期共享的原生 Java 源码（UI 常量 `UiContract.java`、渲染、电源/亮屏控制、共享底部音量条、单列导航与 PTT 契约）；不包含模型调用或共享密钥。 |
| `android/config/` | 打包进对讲 APK 的默认提示词 `android/config/prompts/default.txt` 与公开示例配置 `android/config/device.example.json`。 |
| `android/scripts/` | 纯 Python 构建、离线单测、依赖下载校验、OTA 清单生成（`release_manifest.py`）与显式 ADB 工具（`device.py` 支持 `doctor`/`install`/`home`/`status`/`device-owner`）。 |
| `tools/midscene/` | 显式启动的 mx_b5 真机视觉验收。用 Midscene Test 驱动物理按键路径、回归静音离线对讲并生成本地 HTML 报告，独立于离线测试。 |
| `tools/scripts/` | 开源发布前敏感信息与公开源检查（`check-public.py`），不访问设备或外部服务。 |

仓库根目录不设 `Makefile` 或根 `package.json`，保持根目录精简，各子目录按各自原生命令构建与测试。Android 工程直接通过 Python + JDK 17 + Android SDK 构建，无 Gradle，构建 APK 不依赖 Node 运行时。调整源码目录时须保留被忽略的 `data/android/private/` 本地签名密钥与私有配置。

每次调整模块、协议、依赖或目录边界时，须在同一次变更中同步更新本索引及对应架构文档。

## 交互与交付规范

- **共享底部音量条**：每个自研 APK 的前台窗口须将音量键交给 `android/common/` 的共享底部音量条。系统静音时向任一方向转动顶部旋钮，当前播放流恢复至第 1 档，之后逐格调节。新增 Activity 或单独接收按键的应用内对话框时，须覆盖该窗口的按键分发和音量条显示；同一窗口内切换页面可沿用已有接入。见 [手台音量键与音量条](docs/architecture.md#手台音量键与音量条)。
- **无触屏实体按键设计**：所有手台应用均按无触屏设备设计。首页、菜单、模式选择和应用内对话框的可操作项须单列纵向排列；上、下键逐项移动可见焦点，确定键执行当前项，返回键返回上级或退出。完整操作路径须仅靠实体按键走通，不得依赖触摸、左右键或横排按钮。
- **蓝牙交接**：仅桌面 `BluetoothControlService` 的串行执行器经 `BluetoothHardware` 操作适配器电源、名称及 ROM 角色。音箱和配网通过 `BluetoothLease` 申请，清理本地资源后才能释放。保留仲裁与恢复模型测试，见[蓝牙生命周期](docs/architecture.md#蓝牙生命周期)。
- **机型适配隔离**：新增机型时，将厂商按键广播、屏幕参数与 ROM 差异集中在设备适配代码中；频道、模型配置、历史记录与手机通信协议沿用通用实现。
- **UI 常量与视觉验收**：共享 UI 文案、布局、配色与计时常量直接维护在 `android/common/src/com/neotalkie/device/UiContract.java`。真机界面回归统一由 `tools/midscene/` E2E 视觉验收覆盖。
- **构建、测试与部署**：
  - Android：`python3 android/scripts/setup.py`、`python3 android/scripts/build.py`（或单编 `launcher|talk|audio-link|lan-link`）、`python3 android/scripts/test.py`
  - Voice over Lan SDK：`npm --prefix voice-over-lan-sdk ci --ignore-scripts && npm --prefix voice-over-lan-sdk test`
  - 微信小程序：`npm --prefix miniprogram ci --ignore-scripts && npm --prefix miniprogram run build && npm --prefix miniprogram test`
  - 公开源码预检：`python3 tools/scripts/check-public.py`
  - 真机部署：`python3 android/scripts/device.py --serial <SERIAL> install`（安装全部 4 个 APK 并校验 Device Owner）或用明确序列号覆盖安装本次改动涉及的 APK；改动通过构建和测试后，默认保留本地签名覆盖安装到已连接的目标手台并打开应用供操作者测试，设备离线或目标不明确时说明部署状态。

## 核心文档

- [Android 工程与各应用说明](android/README.md) · [微信小程序助手](miniprogram/README.md) · [Design Kit](design-kit/README.md) · [Voice over Lan SDK](voice-over-lan-sdk/README.md) · [开发工具](tools/README.md)
- [系统架构与模块边界](docs/architecture.md)
- [手台配置服务、按应用定制表单与后台管理设计](docs/device-configuration.md)
- [BLE 配网与局域网管理协议](docs/ble-provisioning.md)
- [OTA 静默更新与发布流水线](docs/ota.md)
- [新设备启用、SDK 与 ADB 配置](docs/getting-started.md)
- [离线验证与真机验收记录](docs/verification.md)
- [项目 Backlog](docs/backlog.md)

接入模式 `apiMode` 必填且仅支持 `payg`。方舟问答使用 `arkApiKey`，豆包语音识别与 3.0 合成使用 `speechApiKey`，留空沿用已保存的对应按量密钥。普通读取仅返回密钥状态，加密 BLE 同步使用 `includeKey=true` 临时回显，手机草稿不保存密钥。Agent Plan 暂停使用，不复用旧套餐或单字段密钥。每个频道的 `speaker` 由用户选择豆包 3.0 预置音色，未选或旧版音色留空待选，不根据频道名、提示词或语种代选。

小程序首次配置和新建频道时预填可编辑的提示词示例。保存后可清空。频道指令可覆盖默认角色、语言和表达方式，手台按频道时长组合内置提示、频道指令和输出格式。
