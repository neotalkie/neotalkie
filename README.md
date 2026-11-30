<p align="center">
  <img src="docs/assets/banner.png" alt="NeoTalkie — 唤醒经典对讲机，可自由魔改的语音 AI 硬件" width="100%" />
</p>

# NeoTalkie

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Platform: Android 5.1+](https://img.shields.io/badge/Android-5.1%2B-3DDC84?logo=android&logoColor=white)](docs/getting-started.md)
[![Language: Java](https://img.shields.io/badge/Native-Java-ED8B00?logo=openjdk&logoColor=white)](android/README.md)
[![Docs PRs Welcome](https://img.shields.io/badge/Docs_PRs-welcome-brightgreen.svg)](#维护与开源说明)
[![E2E by Midscene](https://badge.midscenejs.com/by-midscene)](https://www.midscenejs.com/)

**把一台不到 300 元的安卓对讲机，变成开箱即用、可自由魔改的 AI 硬件——尤其为语音交互而生。**

> An open-source, pixel-styled device software suite that turns an off-the-shelf Android walkie-talkie into a genuinely fun, voice-first hackable AI hardware platform.

[为什么做](#为什么做-neotalkie) · [演示](#演示demo) · [仓库里有什么](#仓库里有什么) · [硬件与购买](#硬件平台与购买渠道) · [快速启动](#快速启动) · [维护与合作](#维护与开源说明)

---

## 为什么做 NeoTalkie？

**安卓对讲机，可能是眼下最被低估的智能硬件底座。**

做语音 AI 硬件，最耗精力的往往不是模型和交互本身，而是画板子、3D 打印、选扬声器和做续航。而一台不到 300 元人民币的公网安卓对讲机，本身就是几十年对讲场景验证过的成熟整机：

- **买来就是完整的语音交互形态**：**不用 3D 打印，不用选开发板，不用焊接**。配备 160×128 无触屏点阵屏、侧面大 PTT 键 / 上下侧键 / MENU / EXIT 与顶部物理音量旋钮（单手即可盲操），内置麦克风、专为人声外放调校的大功率扬声器，以及长续航电池（_待核实_ mAh）。
- **基于 Android，二开与魔改门槛极低**：搭载 Android 5.1.1（高通 MSM8909 四核，RAM _待核实_ / ROM _待核实_），支持 2.4GHz Wi-Fi、经典蓝牙与 BLE，插上 USB 就能 ADB 调试并直接安装 APK——会写原生 Android 就能改，把仓库交给 AI 编程助手（Claude Code / Codex / Cursor）更能直接带你上手改造。

<!-- TODO: 核实并补充 RAM / ROM / 电池容量具体参数 -->

---

## 演示（Demo）

> 🎬 **演示视频即将上线**：以下位置预留给实机录制的 Demo 视频与动图，直观展示这台不到 300 元的安卓手台都能怎么玩。

| 玩法场景 | 演示内容 | 演示视频 / 预览 |
| --- | --- | --- |
| **像素风桌面与实体交互** | 160×128 纯像素风桌面、上下键单列导航、物理音量旋钮与底部像素音量条 | _待补充（视频链接）_ |
| **PTT 一键 AI 语音对讲** | 按住侧面 PTT 唤醒对讲（ASR → LLM → TTS）、下侧键轮换频道、上下文追问与退出控制 | _待补充（视频链接）_ |
| **手机 BLE 配网与后台管理** | 手台「手机配置」BLE 物理授权加密配网、亮屏局域网自动重连、修改模型/频道与查看记录 | _待补充（视频链接）_ |
| **蓝牙耳机模式（Audio Link）** | 变身手机/电脑蓝牙音箱与蓝牙耳麦，按住 PTT 传音、松手静音 | _待补充（视频链接）_ |
| **Voice over Lan** | 局域网 mDNS 发现 + 6 位确认码直连 PC，实时上报 PTT/上下键与双向 PCM 语音 | _待补充（视频链接）_ |

<!-- TODO: 在上方表格或下方直接嵌入 GitHub 视频链接 / Bilibili / YouTube 演示链接 -->

---

## 仓库里有什么

原厂安卓手台虽然性价比高，但裸机做 AI 硬件开发有不少现实短板：**160×128 无触屏小屏很难盲调界面、输 Wi-Fi 密码和 API Key 极其痛苦、Android 5.1.1 厂商 ROM 按键/蓝牙坑多、传统 Gradle 工程又重又慢**。

为了补齐这些短板、改善开发体验，同时也给大家提供开箱可玩的完整示范，本仓库（[`neotalkie`](https://github.com/neotalkie/neotalkie)，纯设备端开源软件，不含平台后台与云端密钥）一次性提供了以下 **3 个核心部分**：

### 1. 4 个 Demo 应用与轻量开发底座

- 🏠 **[NeoTalkie 桌面](android/launcher/)**（`com.neotalkie.launcher`）— 像素风 HOME 桌面与设备状态页，负责 BLE 配网、亮屏局域网管理及签名保护的跨应用 PTT 交接（不持语音密钥、不申请麦克风）。
- 🎙️ **[喂喂有回音（AI 对讲）](android/talk/)**（`com.neotalkie.talk`）— 主力 Demo：按住 PTT 唤醒语音对讲（ASR → LLM → TTS），支持 `F8` 轮换频道、上下文追问主题、播报时长限制与本地最近 100 条记录。
- 🎧 **[蓝牙耳机模式](android/audio-link/)**（`com.neotalkie.hfpmic`）— `mx_b5` 专用可选 Demo：变身蓝牙音箱（A2DP）与 PTT 传音耳麦（HFP），退出自动恢复原蓝牙角色。
- 🌐 **[Voice over Lan](android/lan-link/)**（`com.neotalkie.lanlink`）— 局域网桥接 Demo：亮屏前台 mDNS 广播，凭 6 位确认码与 PC 建立 WebSocket，实时上报按键事件与双向 PCM 语音。
- 🧩 **[共享交互底座与无 Gradle 工具链](android/common/)**（[`android/scripts/`](android/scripts/) · [`docs/`](docs/architecture.md)）— 在 `android/common/` 沉淀无触屏单列导航、公共底部音量条与 PTT 状态机；采用纯 Python + JDK 17 直接编译出包与 ADB 一键装机（**不依赖 Gradle 或 Node**），并在 `docs/` 中记录完整硬件踩坑与协议，方便你或 AI 编程助手直接二开。

### 2. 一套适配 160×128 小屏的设计体系与工作台

针对小屏开发每次微调都要反复打包刷机的痛点，仓库内置了完整的像素风设计体系与电脑端工具：

- **Design Studio 与交互模拟器**：[`tools/simulator/`](tools/simulator/README.md) 无需连真机或配密钥，即可在浏览器走查全部页面基准稿、导入 Android 真机截图做**并排与叠加比对**，并用带机身的交互模拟器演练按键/旋钮/PTT 交互。
- **UI 单一事实源与视觉门禁**：像素图形、布局、文案与 185 个命名场景定义在 `config/radio-ui/`，通过 `make ui-generate` 同步生成 Java/JS 代码，并用 `make ui-visual` / `make ui-check` 自动截图比对差异，确认满意再刷机（见 [UI 一致性契约](docs/radio-ui-contract.md) 与 [手台界面模拟器](docs/radio-simulator.md)）。

> 🖼️ **设计组件与理念总览图（占位）**
>
> _待补充：后续将在此展示 NeoTalkie 的像素风设计组件、160×128 屏幕网格规范以及 Design Studio 走查界面截图。_

<!-- TODO: 替换为设计资源包 / Design Studio 组件与理念展示图 -->

### 3. 一套无线配网与直连云端（BYOK）体验

针对无触屏设备无法直接输密码、填长密钥的问题，同时为了压低语音对话延迟，仓库打通了从配网到对话的完整链路：

- **BLE 物理授权配网 + 亮屏局域网管理**：在手台打开「手机配置」，用配套的微信小程序通过 BLE 扫码核对确认码并按 `MENU` 物理授权，即可加密下发 Wi-Fi 与模型配置；开启后台管理后亮屏经同一 Wi-Fi 自动重连，随时修改频道与查看近 100 条记录。出于安全与运营考量小程序源码暂不开放，但设备端已公开全部 [BLE 与局域网协议](docs/ble-provisioning.md) 及 [配置服务约定](docs/device-configuration.md)，也可用 `android/scripts/provision.py`（ADB）或自建上位机替代。
- **自带 Key 直连云厂商（BYOK）**：手台内 ASR / LLM / TTS 全部直连你配置的第三方云厂商，**无中间商转发**——消除中转耗时（Every second matters）、密钥与对话只留本地、按官方定价透明计费。配置时选择接入模式并填写 API Key 与模型 ID；按量接入需同时授权方舟和豆包语音的 IAM API Key。<!-- TODO: 替换为《3 分钟在火山引擎开通你所必要的这些 Key》文档链接 -->

---

## 硬件平台与购买渠道

NeoTalkie 目前在 **`mx_b5`** 平台完成开发与真机验收；其他同类安卓手台也欢迎自行适配，核心玩法、频道与通信协议均可复用，通常只需核对实体按键键值、PTT 厂商广播与系统权限差异。

### `mx_b5` 硬件规格概览

- **系统与芯片**：Android 5.1.1，高通 MSM8909 四核处理器，RAM _待核实_ / ROM _待核实_
- **屏幕与交互**：160×128 横屏，**无触屏**，纯实体按键（侧面大 PTT 键、上下侧键、MENU / EXIT、顶部音量旋钮）
- **连接与音频**：Wi-Fi（2.4GHz）、经典蓝牙 + BLE、内置麦克风与专为人声外放调校的大功率扬声器
- **调试与续航**：USB ADB 调试（可直接安装 APK）；电池容量：_待核实_

<!-- TODO: 补充 RAM / ROM / 电池容量等具体规格 -->

### 购买渠道与代刷说明

可选购买渠道：

- **淘宝**：_链接待补充_
- **闲鱼**：_链接待补充_
- **1688**：_链接待补充_

> 下单时可备注让卖家**预刷 NeoTalkie 固件**，到手配网即用。本项目不生产或销售硬件，硬件质量、合规认证与售后由对应商家负责；预刷固件不含任何 AI 对话额度，需自行配置第三方云服务 API Key。

<!-- TODO: 补充具体购买链接与硬件厂商介绍 -->

---

## 快速启动

### 一键复制 Prompt，让你的 AI 直接开工

克隆仓库后，用你顺手的 AI 编程助手（Claude Code、Codex、Cursor 等）打开本项目，**直接复制下面两行 Prompt 丢给它**——仓库里的开发规范、硬件特性、踩坑记录和构建流程都已经整理成了清晰文档，AI 读完就能带你一步到位。

**1）新机上手：检查环境、编译 APK 并刷入已连接的手台**

```text
请先阅读 AGENTS.md、docs/getting-started.md、docs/architecture.md 和 docs/verification.md，掌握本项目的硬件特性、按键/蓝牙踩坑记录与构建规则。
然后帮我检查本机 JDK/Android SDK 环境，完成依赖准备、离线构建与测试，并引导我通过 ADB 将 APK 安装到已连接的手台。
```

**2）二次开发与魔改：基于现有架构给手台加新功能或改像素界面**

```text
请先阅读 AGENTS.md、docs/architecture.md、docs/radio-ui-contract.md 和 docs/verification.md，了解无触屏实体按键规范、共享音量条、Design Studio 走查流程及 mx_b5 硬件踩坑经验。
我想基于这套底座给手台实现【在这里写下你的想法，例如：一个像素风番茄钟 / 自定义按键快捷工具】，请先给我拆解方案并开始开发。
```

### 手动构建与离线测试

如果你想自己手动跑命令行，先按 [新设备启用](docs/getting-started.md) 准备好 JDK 17 与 Android SDK（`android-28`、`build-tools;35.0.0`、`platform-tools`），然后运行：

```sh
make setup
python3 android/scripts/setup.py
make android-build
make test
```

- `setup.py` 仅下载并校验公开 Java 依赖（SHA-256）。
- `make test` 全程离线运行，不连接任何外部语音或大模型服务。
- 构建产物：
  - `android/launcher/build/neotalkie-launcher.apk`
  - `android/talk/build/neotalkie-talk.apk`
  - `android/audio-link/build/neotalkie-audio-link.apk`
  - `android/lan-link/build/neotalkie-lan-link.apk`

### 上手小贴士

- **手机配网与管理**：在手台桌面打开 **「手机配置」**，用微信助手通过 BLE 扫描连接、核对两端确认码并按 `MENU` 物理授权即可完成配网。开启后台管理后，手台亮屏即可经同一 Wi-Fi 自动重连，随时修改模型、密钥、频道或拉取最近 100 条问答与用量。详见 [BLE 配网与局域网管理](docs/ble-provisioning.md)。
- **蓝牙耳机模式（原 Audio Link）**：在手台打开 **「蓝牙耳机模式」**，按确定键触发 **「蓝牙配对」**（120 秒可发现窗口），手机或电脑连接后即可当作蓝牙音箱播放媒体，并按住 PTT 作为蓝牙耳麦传音。详见 [蓝牙耳机模式说明](android/README.md#蓝牙耳机模式原-neotalkie-audio-link)。

### 完整文档

- **入门与上手**：[开发总览与约束](AGENTS.md) · [新设备启用](docs/getting-started.md) · [Android 工程与音频互联说明](android/README.md) · [开发工具](tools/README.md)
- **架构与协议**：[系统架构与模块边界](docs/architecture.md) · [BLE 配网与后台管理](docs/ble-provisioning.md) · [手台配置服务约定](docs/device-configuration.md) · [OTA 静默更新与发布流水线](docs/ota.md) · [项目 Backlog](docs/backlog.md)
- **界面与校验**：[UI 一致性契约](docs/radio-ui-contract.md) · [离线模拟器](docs/radio-simulator.md) · [场景目录](docs/radio-simulator-states.md) · [真机验收记录](docs/verification.md)

---

## 维护与开源说明

### 开发声明与维护规则

为了让大家在探索和参与项目时有清晰的预期，这里把我们的开发方式与协作原则直接说透：

- **🤖 AI 协作开发声明**：本项目的代码由**人工设计把关 + AI 协作**共同完成，**代码主体主要由 AI 编写**。我们非常拥抱这种开发范式，也**强烈鼓励你同样借助 AI** 来阅读仓库、适配你手里的新设备、修复问题，或者给手台魔改出完全意想不到的新玩法！
- **📝 文档优先，最欢迎硬件踩坑经验**：在社区协作中，我们**优先维护仓库里的 Markdown 文档**。相比大段功能代码，我们更希望能一起沉淀**真实硬件相关的知识与踩坑经验**——比如某款安卓手台哪些地方特别香、哪些地方很坑、实体按键的键值与 ROM 广播特性、蓝牙/音频链路怪癖、不同固件的权限差异等。**这类由大家亲手实测、人工整理沉淀的硬件经验文档 PR，我们会优先审阅并合并。**
- **🔧 代码维护边界**：受限于维护者的时间与精力，功能性代码 PR 我们**只会接收并合并极高优先级的一部分关键修复**；其余功能建议、新需求或一般性 PR 不一定能够逐一回复，还请大家多多包涵。

**核心理念始终只有一句话：自己动手，尽情折腾！** 把 NeoTalkie 当作你的起跑线，叫上你的 AI 助手，去把它改成你最想要的随身 AI 硬件吧。

### 开源协议与免责声明

本项目采用 **[Apache License 2.0](LICENSE)** 开源协议，欢迎自由使用、修改、二次开发与分发。

> **重要免责与合规提示**：NeoTalkie 仅提供纯设备端开源软件（BYOK 架构），不托管后台、不收集数据、不提供 AI 服务。对讲回复均由外部 AI 模型自动生成，**非真人通信，仅供参考**；本项目**严禁用于应急通信、医疗、法律等高风险场景，亦不适用于情感陪伴或儿童独立陪伴场景（未成年人及儿童须在监护人陪同与有效引导下使用）**。使用者须自行接入合法合规的第三方云服务并独立承担使用风险与法律责任。完整条款请阅读 [使用须知与免责声明（DISCLAIMER.md）](DISCLAIMER.md)。

各应用引入的第三方组件与字体许可声明分别保留在对应目录的 `THIRD_PARTY.md` 和 `assets/NOTICE` 中。

### 联系与合作

我们非常欢迎更多硬件厂商与供应链伙伴提供合适的设备接入 NeoTalkie，一起探索 AI 时代高可玩性硬件的更多可能。

如果你手上有合适的安卓手台、便携音频设备或相关合作想法，欢迎发邮件联系：

- **联系邮箱**：`ottomao[at]gmail.com`（发信时请将 `[at]` 替换为标准邮箱分隔符）
