# NeoTalkie 架构

设备端目录为 `NeoTalkie/`。[MiniProgram](https://github.com/neotalkie/miniprogram) 维护手机助手与协议互通测试。[DesignKit](https://github.com/neotalkie/design-kit) 从设备端固定模拟器和手机助手导出精选设计资源。两个配套仓库均无需参与 APK 构建。

核心功能由四个独立 Android 应用提供：`com.neotalkie.launcher`（NeoTalkie桌面）、`com.neotalkie.talk`（喂喂有回音）、`com.neotalkie.btspeaker`（蓝牙音箱模式，原 Audio Link）和 `com.neotalkie.lanlink`（Voice over Lan）。四个 APK 使用相同签名，独立进程、独立私有文件与生命周期。共享 Java 命名空间 `com.neotalkie.device` 是代码组织方式，不代表共享 Android UID 或数据。禁止使用 sharedUserId。

桌面持有设备管理和 HOME 入口，入口顺序为 `配置本机`、`喂喂有回音`（AI智能语音对话）、`蓝牙音箱模式`（已安装时）、`Voice over Lan`（已安装时）、`设备管理`、其余第三方应用，并将 `Android Settings`（功能说明「操作系统原生设置」）固定置于最后一个 tab；每个入口带有独立风格图标与功能解释字段。设备管理菜单在小顶栏与底栏之间垂直居中，最多三项时行高 24 px，出现第四项时行高 20 px、字号 16 px，软件更新与其他入口同屏显示。设备管理提供网络状态、语音服务诊断（跳转至对讲 APK 的诊断页）、本机信息以及「软件更新」全量 OTA（按 Cloudflare Pages 主源 `https://ota.neotalkie.com/latest/ota-manifest.json` → GitHub Releases 兜底顺序读取 `ota-manifest.json`，内置 `ISRG Root X1` 根证书并校验 SHA-256，支持 `removedPackages` 静默清理废弃旧包，在具备静默安装权限的设备上经 `PackageInstaller` 无弹窗升级全部应用——Android 5.1 需预置到 `/system/priv-app/` 获取 `INSTALL_PACKAGES`，Android 6.0+ 可通过 `dpm set-device-owner` 激活——且始终最后安装桌面自身；见[OTA 静默更新与发布流水线](ota.md)）。「配置本机」进入手机配置页，提供前台 BLE 加密同步会话（`BleSyncSession`），承接 Wi-Fi 配网、配置同步、自动绑定与历史记录读取。对讲应用已移除应用内菜单，语音连通诊断留在对讲 APK 中并由桌面「设备管理 → 语音服务诊断」跳转进入。公共 UI/电源/音量代码从 `android/common/` 编译进各 APK，不作为独立安装包。

## 工程与依赖边界

根目录是多工程集合，使用 Makefile 调度构建，不是 npm workspace。完整目录树见 [README](../README.md)。四个独立 APK 分别位于 `android/launcher`、`android/talk`、`android/audio-link` 和 `android/lan-link`。

- `android/` 内四个应用各有 Manifest、资源和 Java 源码；`common/` 由构建脚本在编译期共享给各 APK。`scripts/` 直接调用 Android SDK、JDK 和 Python，不要求 Node 或 Gradle。
- `android/audio-link/` 交付「蓝牙音箱模式」（`com.neotalkie.btspeaker`，原 NeoTalkie Audio Link），仅提供纯蓝牙音箱（A2DP Sink 媒体播放）功能，已移除 HFP 麦克风与 PTT 控麦。桌面通过系统应用列表发现它。通过同签名桌面服务申请 A2DP Sink，HFP 保持关闭。系统蓝牙负责配对与 A2DP 媒体解码播放。首页采用 160×128 Canvas 自绘页并叠加公共音量条，在前台接管旋钮并调节媒体音量（`STREAM_MUSIC`）。首页显示手台蓝牙名与状态，底栏提供 `MENU 配对`（失败时为 `MENU 重试`）与 `EXIT 返回` 提示。选择配对时先读取当前可发现状态；已获系统授予 WRITE_SECURE_SETTINGS 的 mx_b5 安装可直接开启 120 秒可发现窗口，其余安装由 Android 请求用户确认。首次配对码由系统处理。界面可见期间绑定音箱服务，退出后由桌面串行交接蓝牙控制权。见[真机验证](verification.md)。
- `android/lan-link/` 交付 `Voice over Lan`（`com.neotalkie.lanlink`）独立 APK，桌面为其提供独立像素风图标与入口。该应用严格采用手台优先策略，复用系统统一息屏时长，仅在亮屏且前台可见期间启动 Wi-Fi 单端口 HTTP 状态页 + RFC 6455 WebSocket 服务并经 `NsdManager` 广播 `_neotalkie._tcp.` mDNS 服务（Wi-Fi 断开重连自动恢复）；一旦息屏或离开应用立即停服、清空本地音频缓冲、断开连接并注销 mDNS。未连接时屏幕显示 6 位确认码，PC 或浏览器输入该确认码校验通过后免二次确认直接建立单连接独占会话（连续输错 5 次自动刷新确认码并冷却）。无论 Wi-Fi 或客户端连接状态如何，按住 PTT 即立即启动 16 kHz 单声道 PCM 采集并写入本地内存缓冲队列，松开 PTT 立即停录封口；发送由独立异步线程完成，若中途断线则在重连后从该段开头完整补发，不阻断采集或主线程。连接后实时上报 PTT、上键（F7）、下键（F8）的按下/松开事件；麦克风严格只在按住 PTT 时采集，不支持 PC 主动监听；同时支持接收 PC 下行的 PCM 语音播报（按住 PTT 立即打断），首页接入共享底部音量条。内置 HTTP 页面仅用于状态查看与 PTT 语音监听，不提供网页端对讲。
- `packages/voice-over-lan-sdk/` 交付与 `android/lan-link/` 协议完全对应的 Node.js JavaScript/TypeScript 客户端 SDK（`@neotalkie/voice-over-lan`，基于 `ws` 与 `bonjour-service`），提供 mDNS 设备发现与持续监听、HTTP `/status` 查询、6 位确认码认证、按键订阅、上行 PTT PCM 流与整段 WAV 聚合、下行整段/流式 PCM 播报与打断通知，以及离线单元测试（`make sdk-test`）。
- `tools/` 独立声明 Playwright、PNG 和图片比较依赖，包含离线模拟器与共享 UI 校验工具。它读取 `config/radio-ui/` 并生成 Android/模拟器适配代码，不打入设备运行包。

桌面 `Android Settings` 发送 `Settings.ACTION_SETTINGS`，打开系统设置首页；「手机配置」仍进入 NeoTalkie 的 BLE 页面。系统设置由设备 ROM 提供，本仓库不实现或修改它。桌面在切换到另一个外部应用（包括通过菜单打开或按 PTT 跳转到对讲）前，会通过 `ActivityManager.killBackgroundProcesses` 清理上一个外部应用的后台进程（并在 4 秒后补扫一次以承接蓝牙角色恢复后的收尾），避免对讲、音频互联及后续应用在后台争夺音频与按键资源。

## 手台顶栏双模式与桌面规范

160×128 手台屏幕的共享顶栏（`StatusStrip`）采用双模式设计规范，统一由 `config/radio-ui/contract.json` 定义尺寸与色彩常量：

| 模式 | 高度与分割线 | 时间点阵（3×5） | 电池与网络 | 适用页面 |
| --- | --- | --- | --- | --- |
| **大顶栏（`STANDARD`）** | `27 px`，白色分割线 `y = 26` | `scale = 4`（20 px 高） | 竖向电池 + 充电闪电 + 19×17 Wi-Fi / 蜂窝信号（其余联网显示 14 px「联网」） | 对讲主屏（强待机时钟可读性）、菜单与状态信息页 |
| **小顶栏（`COMPACT`）** | `16 px`，低干扰分割线 `#36383e`（`y = 15`） | `scale = 2`（10 px 高） | 右侧横向 14×8 电池 + 迷你闪电 + 13×10 紧凑 Wi-Fi / 蜂窝信号（其余联网显示 10 px「联网」） | Launcher 桌面及后续需要更大主区的内容密集页面 |

Launcher 桌面使用小顶栏模式，主区（`y = 16..103`）采用单屏聚焦应用卡片：居中 `44×44` 独立风格应用图标（不套统一边框，突出各自轮廓与主色——`喂喂有回音` 为三道品牌像素回音弧、`设备管理` 为异形手台硬件轮廓、`Android Settings` 与第三方应用在真机上直接渲染系统/APK 原生图标、`配置本机` 为亮白手机叠加微信绿卡片与蓝牙蓝徽章、`蓝牙音箱模式` 为靛蓝高保真音箱箱体与青色低音单元/声波图标、`Voice over Lan` 为深青蓝圆角卡片与局域网信号弧/节点图标）、`17 px` 居中应用名、`13 px` 居中功能解释字段（`#b0b3b8`，超宽自动缩至最低 9 px），右上角点阵页码与右侧纵向定位点条配合实体上下键切换。

CI 从工具锁文件安装工具，运行各工程离线测试和 UI 图册检查。私有配置、签名、依赖缓存与构建输出均留在忽略目录，不作为工程源码。

## 手台设计工作台

独立维护的外部包 `@neotalkie/design-studio`（不在本开源仓库内）维护渲染源码、场景与 Android 页面的映射及冻结设计稿。本仓库拥有 `config/radio-ui/` 的正式场景输入和生成器，`tools/simulator/` 保留导出的固定工作台发行副本，`studio-release.json` 记录内容摘要。独立检出本仓库即可运行离线模拟器与一致性校验。每个场景使用稳定 ID，对应原生应用包名、Activity 和输入参数。真机采集由操作者明确触发，实际图片保存在本机。见[UI 一致性](radio-ui-contract.md)。

## 手台音量键与音量条

Android 将音量键事件分发给当前持有焦点的窗口。每个自研 APK 都从 `android/common/` 复用音量条，在自己的前台窗口接入。同一 Activity 窗口内切换首页、菜单或模式页，只需接入一次。新 Activity 或拥有独立焦点窗口的应用内对话框，需要在该窗口分发按键并显示音量条。打开系统设置或系统配对弹窗后，音量反馈由 ROM 负责。

- **按键与亮屏**　在窗口的 `dispatchKeyEvent` 或等效入口把音量键的按下、重复和松开交给共享组件。`handleKey` 返回 `true` 时立即消费事件，避免同一格旋钮同时触发系统面板或重复调档，并同步通过 `ScreenPower.touch(..., true)` 点亮屏幕和刷新息屏计时。在息屏状态下若系统通过 `VOLUME_CHANGED_ACTION` 广播媒体或蓝牙通话音量变化，NeoTalkie 也会立即唤醒屏幕并在页面恢复时显示底部音量条。系统静音时向任一方向转动顶部旋钮，当前播放流恢复至第 1 档，之后逐格调节。方向键继续用于页面导航。
- **显示**　自绘页面在 160×128 逻辑画布上最后绘制 `VolumeStrip`。标准 Android 控件页面把 `VolumeStripOverlay` 放在内容上方。旋钮方向适配、实际档位读数和自动收起时间都由共享组件处理。Activity 暂停或对话框关闭时调用 `hide()`。
- **音频通路**　页面按当前播放通路选择音量流。桌面、对讲、蓝牙音箱模式与 Voice over Lan 均调节媒体音量（`STREAM_MUSIC`）。音量条读取被调节音量流的当前档位和最大档位。

自绘页面可参考[桌面首页](../android/launcher/src/com/neotalkie/device/HomeActivity.java)，标准控件页面可参考[Voice over Lan](../android/lan-link/src/com/neotalkie/lanlink/LanVoiceActivity.java)。

## 跨应用 PTT

设备 ROM 的 F1 和 `com.zello.ptt.down/up` 是平台输入协议，名称保持原样，不代表依赖 Zello。前台页面与息屏前页面接收输入，同进程用 PttHandoff 去重。桌面按下 PTT 后创建随机短时令牌，并显式启动对讲 MainActivity。对讲查询桌面的 `content://com.neotalkie.launcher.ptt`，确认同一令牌仍按住且未超过 30 秒才开始采音。快速松手、过期令牌、桌面进程重启或查询失败均不得启动录音。

PTT provider 和桌面内部页面由 `com.neotalkie.launcher.permission.CONTROL` 签名权限保护；`held` 查询与 `release` 操作仅接受令牌，不读写语音配置。松手由 ROM 广播、按键和受保护的释放接口完成。两个 APK 同签名，签名密钥只保存在忽略目录。物理广播时序、冷启动和拔线息屏仍必须用真机验收。

## 蓝牙生命周期

桌面的 `BluetoothControlService` 使用 `CONTROL` 签名权限保护 Messenger 接口。配网和音箱各自持有独立的 `BluetoothLease` 回调 Binder。局域网管理服务不再参与蓝牙控制。音箱依赖同版桌面，OTA 先装音箱、最后装桌面，更新完成前若控制服务不可用，音箱提示更新桌面。

- **仲裁**　`BluetoothArbiter` 在主线程保留一个持有者、一个最新候选和一个在途硬件任务。按用户请求时的单调时钟排序，自动重试沿用原时间。新请求到达时通知原持有者清理 GATT 或音频代理。收到释放或 Binder 死亡通知后才交接，等待超时的申请者自行撤销，不强行夺取。旧任务即使完成也不能给已撤销的请求授权。
- **硬件操作**　单线程执行 `BluetoothTransaction`。第一次切换前同步保存电源、名称和角色，在修改角色前记录切换中标志，关机后写属性并读回，按需重新开启适配器并核对名称。原本关机且名称不可读时，在首次改名前补存原名。仅支持音箱的机型操作厂商属性。按厂家默认策略，无恢复记录时遗留的 HFP 或 A2DP Sink 开启值视为旧版残留，归一为关闭。
- **恢复**　最后一个请求释放后恢复快照，最多尝试两次。失败保留快照，开机、桌面创建、升级或服务重启时再恢复。活跃请求期间忽略恢复通知。音箱必须等本轮 A2DP Sink 代理接通并查询连接状态，代理断开或适配器关闭时清理旧状态，自动重试一次。仅亮屏且界面可见时申请。
- **验证范围**　`make android-test` 直接调用生产仲裁器，枚举最长 10 步、三个请求的到达乱序、释放或进程死亡、成功、失败与恢复事件，在各前缀注入重复完成和重复释放。检查独占、禁止过期授权、释放后有界停止，以及原持有者响应且硬件成功时最新请求可获得控制权。恢复测试枚举初始开关和四次模式选择，在每个模拟写入点中断后重新恢复。模型不覆盖 Android Binder 实现、厂商回调丢失概率或实际射频可见性。

## 手机与设备

设备助手提供 BLE 扫描、连接与加密配置同步，不连接云平台、不要求登录。Wi-Fi 密码仅为用户主动输入并加密下发，不保存到小程序存储，不收集语音密钥。桌面持有仅前台开放的 BLE GATT 服务（`BleSetupActivity` + `BleSyncSession` / `BleSyncHandler`），退出时清理连接并恢复蓝牙状态。协议与流程见 [BLE 配网与局域网管理](ble-provisioning.md)。

手机配置页同时跟踪前台生命周期与屏幕交互状态。熄屏或离开页面时撤销广播、关闭 GATT 和加密会话；唤醒并回到该页时重新注册服务，收到本轮广播成功回调后才显示就绪。服务注册与广播启动分别有 5 秒超时，失败后最多自动重试一次。手机断连后重新启动广播。空闲时按确定可刷新广播，已有连接不会被这个按键打断。

桌面的 `WifiConnector` 负责操作系统 Wi-Fi，不依赖对讲 APK。对讲设置由桌面通过版本化本机接口转交给对讲，配置由对讲校验与保存；接口由只接受同签名调用的 `CompanionProvider` 实现。设备尚未联网时仍可通过 BLE 完成首次配网与配置写入。

## 配置和构建

`config/device.example.json` 仅为空字段示例。用户在手机上填写后，通过 BLE 加密同步或已绑定的局域网会话写入对讲应用私有 `files/config.json`，权限 0600；不在命令参数或日志中打印值。prompt 从 `config/prompts/default.txt` 编译进对讲 APK。用户必须配置自己的模型或 endpoint ID。

`launcher` 和 `talk` 源码 Manifest 声明了 `android:debuggable="true"`（本地 `-dev` 构建保留，便于使用 ADB `run-as` 调试；使用 `build.py --build-number` / `--release` 构建的正式发布包会自动将其改为 `false`）。使用者可通过桌面「配置本机」进入手机配置完成设置。模型服务是用户自行配置的外部供应商 API，不是本仓库的服务端。

## 手机管理与本地记录

桌面 APK 统一负责系统配网、管理鉴权和请求转发。各子应用定义自己的配置接口、校验并保存数据。管理界面按应用定制页面、字段样式和交互，一个应用可以使用多张表单。已授权的手机可从同一 Wi-Fi 在对讲期间建立管理会话。见[手台配置服务与子应用的架构约定](device-configuration.md)。

### 当前固件行为

前台 BLE 配网/配置同步与后台 `ManagementService` 局域网管理分工协作：手机在「配置本机」页经 BLE 完成一次配置拉取或推送后，手台自动生成或沿用 32 字节绑定密钥并开启后台管理，同时将 `lanKey` 与当前 Wi-Fi IP 返回给手机。此后即使关闭配置页，已绑定手机仍可在手台亮屏期间经同一 Wi-Fi（TCP `38672`）双向认证访问；管理端口仅绑定 Wi-Fi 地址，使用每次连接独立的 AES-GCM 会话密钥，局域网保存带配置版本乐观锁防止覆盖。对讲 APK 的 `CompanionConfig` 保存模型、按量密钥（`arkApiKey`、`speechApiKey`）、频道和记忆期限，对讲首页下侧键显示活动频道名称，并按配置顺序循环选择。mx_b5 的实体下侧键按下时报告 F8，松开后 ROM 还会补发扫描码为 0 的向右键。对讲首页只在 F8 首次按下时切换频道。切换活动频道后生成新上下文。对讲首页的 EXIT 先收起本轮内容并返回讲话提示，保留已有上下文。只有已显示待机提示（含未配置提示）时才退出应用。每个频道使用 `replySeconds` 设置 30、60 或 120 秒的播报上限，流式合成按 24 kHz 单声道 16 位 PCM 样本数封顶。每轮回答末尾的 `<topic>` 概括用户当轮发言，最多六个汉字。手台在送入 TTS 前拆出主题，将其与本轮问答一同保存，并在上下文有效时用最近一轮主题替换“继续追问”。`RecentTurns` 在应用私有 SQLite 中保留最近 500 条文字问答、已返回的 token 用量与耗时，通过分页按需读取。

## 真机视觉验收

[Midscene Test 冒烟](../tools/midscene/README.md) 通过 ADB 串行运行四个 APK，用豆包检查关键画面并在本地生成 HTML 报告。该入口须显式启动，独立于离线构建和测试。

对讲回归在调试 APK 中通过应用私有文件编排离线语音事件。真实 Talk 界面、按键路径与会话逻辑消费这些事件，运行时使用合成频道和内存会话。Midscene 将真机检查点截图写到本地报告。

小程序首次配置和新建频道时预填可编辑的提示词示例。保存后可清空。频道指令可覆盖默认角色、语言和表达方式，手台按频道时长组合内置提示、频道指令和输出格式。


### 豆包语音合成 3.0

对讲仅接受按量接入。识别沿用二进制 ASR，问答走方舟 Responses，合成改用 [3.0 双向流式 WebSocket](https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-websocket?lang=zh)。每轮用用户选择的音色 ID 建立连接，发送 `init`，收到 `ready` 后流式发送 `text`，以 `close` 提交尾段。按顺序解码 `audio` 中的 Base64 PCM，收到关闭原因的 `final` 才正常结束。语言参数为 `auto`，不推断用户要使用的音色。服务检测只验证到 `ready`，不提交合成文本。

旧套餐不会自动产生按量请求。升级后重新填写两把按量密钥，旧版音色清空待选。未配置完整的频道显示待配置。
