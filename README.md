<p align="center">
  <img src="docs/assets/banner.png" alt="NeoTalkie — 唤醒经典对讲机，可自由魔改的语音 AI 硬件" width="100%" />
</p>

# NeoTalkie

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Platform: Android 5.1+](https://img.shields.io/badge/Android-5.1%2B-3DDC84?logo=android&logoColor=white)](docs/getting-started.md)
[![Language: Java](https://img.shields.io/badge/Native-Java-ED8B00?logo=openjdk&logoColor=white)](android/README.md)
[![Docs PRs Welcome](https://img.shields.io/badge/Docs_PRs-welcome-brightgreen.svg)](#维护与开源说明)
[![E2E by Midscene](https://badge.midscenejs.com/by-midscene)](https://www.midscenejs.com/)

**NeoTalkie: 唤醒经典对讲机，变成可自由魔改的语音 AI 硬件**

> NeoTalkie: Reawaken the classic walkie-talkie as hackable voice AI hardware.

[改造潜力](#安卓对讲机的巨大改造潜力) · [NeoTalkie OS](#neotalkie-os) · [硬件与购买](#硬件平台与购买渠道) · [快速启动](#快速启动) · [维护与合作](#维护与开源说明)

---

## 安卓对讲机的巨大改造潜力

不需要画板子、3D 打印或焊接，一台现成的公网安卓对讲机，本身就是为语音交互而生的现成硬件底座：

1. **完善的语音硬件配置，拿起来就能讲**
   - 机身自带大尺寸侧面 PTT 键、顶部物理音量旋钮以及上下侧键 / MENU / EXIT，单手盲操即可完成按住说话、切频道与调音量。
   - 内置麦克风、专为人声外放调校的大功率扬声器、160×128 屏幕及长续航电池，省去音频腔体与整机结构打样。
   - 标配 4G SIM 卡槽、Wi-Fi、经典蓝牙与 BLE——除了连 Wi-Fi，插上一张流量卡就能走在马路上随时联网对讲，同时满足手机无线配网需求。
2. **成本极低，整机约 300 元**
   - 只需 300 元左右即可买到带外壳、屏幕、喇叭和电池的完整成机，比从零采购开发板、模组和 3D 打印外壳的 DIY 方案更便宜、更可靠。
3. **丰富的 Android 8.1 开发生态**
   - 它本质上就是一台运行 Android 8.1 的设备，对应的主控方案与开发板经过了长期、大规模的量产验证，硬件驱动与外设支持十分完善。
   - 拥有海量现成的 Android 开发工具链与开源生态，插上 USB 即可 ADB 调试并直接安装 APK；会写原生 Android 或使用 AI 编程助手（Claude Code / Codex / Cursor），就能快速上手魔改。
4. **稳定的出海供应链**
   - 这类公网对讲机已经在市场上稳定迭代了多年，主要由福建等地的电子制造企业生产并长期销往海外市场，从开模、元器件到整机产能都有现成积累，拿货与二次定制都有可靠保障。

---

## NeoTalkie OS

原厂安卓手台虽然硬件底座扎实，但直接拿来体验或做 AI 硬件开发有不少现实短板：160×128 无触屏小屏很难看清和操作、原厂系统界面粗糙且不适配语音交互、在设备端输 Wi-Fi 密码和 API Key 极其痛苦。

为此，我们为它适配了一套更适合语音交互开发的 OS 环境，取名 NeoTalkie OS（本仓库 [`neotalkie`](https://github.com/neotalkie/neotalkie) 为纯设备端开源软件，不含平台后台与云端密钥），为你提供以下部分：

### 1. AI 语音对讲与扩展应用

配合手台的 4G 流量卡或 Wi-Fi 联网能力，我们提供了核心对讲应用与两个扩展玩法：

#### (a) 喂喂有回音：AI 语音对讲

🎙️ **[喂喂有回音（AI 对讲）](android/talk/)** — 本项目最核心的主力应用。接入火山大模型，完整还原用传统对讲机和 AI 实时语音对讲的体验：**按住侧面 PTT 说话、松手即听回答**。支持多频道切换（按一下下侧键即可轮换频道），并可在微信小程序上为不同频道配置预设的人物人设、提示词与多种音色，同时支持上下文追问与播报时长控制。

![喂喂有回音 AI 语音对讲界面](docs/assets/screens/strip-talk.png)

#### (b) 两个趣味扩展模式

除了核心的 AI 对讲外，我们还顺手做了两个偏次要的小扩展模式，主要是供大家体验、折腾着玩的「彩蛋玩法」，也是为了直观展示这台开源安卓硬件究竟有多少可自定义的空间：

- 🔊 **[蓝牙音箱模式](android/audio-link/)** — 把对讲机变成一台便携蓝牙音箱（纯 A2DP Sink 媒体播放）：打开配对后，手机或电脑连上就能把音频外放到手台大功率扬声器，并可通过顶部旋钮调节音量。
- 🌐 **[Voice over Lan](android/lan-link/)** — 把对讲机上所有的实体按键状态和双向语音音频暴露在局域网上，供 PC 端直接订阅与控制。配套提供 Node.js JS/TS 客户端 SDK（[`packages/voice-over-lan-sdk/`](packages/voice-over-lan-sdk/README.md)），如果你暂时不想折腾设备端代码，直接用电脑接收订阅就能快速玩出各种花样。

![蓝牙音箱模式与 Voice over Lan 界面](docs/assets/screens/strip-extensions.png)

### 2. 为它重新设计：小屏交互与 NeoTalkie 桌面

这台机器在用户体验上最大的瓶颈，就在这块低分辨率（`160×128`）、不支持触控的屏幕上。针对这一短板，我们重新设计了整套交互与像素风样式方案——从元素设计、排版布局到字体选择都按像素网格逐一打磨，让它从交互体验上变成一台精致的小机器，甚至能获得类似传统功能机或 RTOS 设备那样干脆利落的手感，从而确保整机体验。

🏠 **[NeoTalkie 桌面](android/launcher/)** 就是这套设计落地的直观体现——我们把整套上层界面与交互全改了：全面适配手台实体按键（上下键切换菜单、MENU 确认、EXIT 返回、转动顶部旋钮呼出底部像素音量条）。点亮屏幕，就能在顶栏一眼看到时间、电量与信号状态；主菜单直达配置本机、喂喂有回音、蓝牙音箱模式、Voice over Lan、设备管理与系统设置，在任意界面按住侧面 PTT 键还能直接唤醒对讲。

![NeoTalkie 桌面界面总览](docs/assets/screens/strip-launcher.png)

### 3. 无线配网与直连云端（BYOK）体验

针对无触屏设备无法直接输密码、填长密钥的问题，同时为了压低语音对话延迟，仓库打通了从配网到对话的完整链路：

- **BLE 加密同步配网 + 亮屏局域网管理**：在手台桌面打开「配置本机」（进入「手机配置」页），用配套的微信小程序通过 BLE 建立 X25519 + AES-256-GCM 加密会话，即可下发 Wi-Fi 与模型配置并自动完成绑定；此后手台亮屏时可经同一 Wi-Fi 自动重连，随时修改频道与查看近 500 条记录。[MiniProgram](https://github.com/neotalkie/miniprogram) 独立维护。设备端公开了 [BLE 与局域网协议](docs/ble-provisioning.md) 及 [配置服务约定](docs/device-configuration.md)，也可用 `android/scripts/provision.py`（ADB）或自建上位机替代。
- **自带 Key 直连云厂商（BYOK）**：手台内 ASR / LLM / TTS 全部直连你配置的第三方云厂商，无中间商转发——消除中转耗时（Every second matters）、密钥与对话只留本地、按官方定价透明计费。配置时选择接入模式（`agent_plan` 或 `payg`）并填写对应 API Key 与模型 ID；按量接入需分别配置方舟 API Key 与豆包语音 API Key。<!-- TODO: 替换为《3 分钟在火山引擎开通你所必要的这些 Key》文档链接 -->

![无线配网与后台管理界面](docs/assets/screens/strip-provisioning.png)

### 4. 开放调试环境

NeoTalkie OS 默认开放完整的 ADB 调试环境，想要二次开发时插上 USB 数据线就能直接调试、装包，不需要繁琐的解锁折腾。你可以直接用 Codex 或任意熟悉的安卓应用开发工具来开发和魔改自己的应用。

---

## 硬件平台与购买渠道

目前我们只适配了一台机器：`mx_b5`（其他同类安卓手台也欢迎自行参考适配，通常只需核对实体按键键值、PTT 厂商广播与系统权限差异）。

### `mx_b5` 硬件规格概览

- **系统与芯片**：Android 5.1.1，高通 MSM8909 四核处理器，RAM _待核实_ / ROM _待核实_
- **屏幕与交互**：160×128 横屏，无触屏，纯实体按键（侧面大 PTT 键、上下侧键、MENU / EXIT、顶部音量旋钮）
- **连接与音频**：Wi-Fi（2.4GHz）、经典蓝牙 + BLE、内置麦克风与专为人声外放调校的大功率扬声器
- **调试与续航**：USB ADB 调试（可直接安装 APK）；电池容量：_待核实_

<!-- TODO: 补充 RAM / ROM / 电池容量等具体规格 -->

### 推荐厂家与购买渠道

强烈建议大家直接选择已经预刷了 NeoTalkie 固件的推荐厂家购买，省去自己搭建编译环境与首次刷机的门槛，拿到机器开机配网就能直接体验：

- **推荐厂家一（_厂家名称待补充_）**：
  - 淘宝：_链接待补充_
  - 1688 / 闲鱼：_链接待补充_
- **推荐厂家二（_厂家名称待补充_）**：
  - 购买链接：_链接待补充_

<!-- TODO: 补充推荐厂家名称及具体购买链接 -->

> **重要免责声明**：NeoTalkie 为纯开源软件项目，本项目不生产、不销售任何硬件设备，也不负责任何硬件售后。硬件本身的质量、合规认证、固件预刷履约以及一切售后服务请全部直接联系对应厂家或销售商家处理；预刷固件不含任何 AI 对话额度，到手后需自行配置第三方云服务 API Key。

---

## 快速启动

### 一键复制 Prompt，让你的 AI 直接开工

克隆仓库后，用你顺手的 AI 编程助手（Claude Code、Codex、Cursor 等）打开本项目，直接复制下面两行 Prompt 丢给它——仓库里的开发规范、硬件特性、踩坑记录和构建流程都已经整理成了清晰文档，AI 读完就能带你一步到位。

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

- **手机配网与管理**：在手台桌面打开「配置本机」（进入「手机配置」页），用微信助手通过 BLE 扫描连接并加密同步 Wi-Fi、模型与频道配置，同时自动完成后台管理绑定。此后手台亮屏即可经同一 Wi-Fi 自动重连，随时修改配置或拉取最近 500 条问答与用量。详见 [BLE 配网与局域网管理](docs/ble-provisioning.md)。
- **蓝牙音箱模式（原 Audio Link）**：在手台打开「蓝牙音箱模式」，按确定键触发「蓝牙配对」（120 秒可发现窗口），手机或电脑连接后即可将音频外放到手台扬声器。详见 [蓝牙音箱模式说明](android/README.md#蓝牙音箱模式原-neotalkie-audio-link)。

### 完整文档

- **入门与上手**：[开发总览与约束](AGENTS.md) · [新设备启用](docs/getting-started.md) · [Android 工程与音频互联说明](android/README.md) · [开发工具](tools/README.md)
- **架构与协议**：[系统架构与模块边界](docs/architecture.md) · [BLE 配网与后台管理](docs/ble-provisioning.md) · [手台配置服务约定](docs/device-configuration.md) · [OTA 静默更新与发布流水线](docs/ota.md) · [项目 Backlog](docs/backlog.md)
- **界面与校验**：[UI 一致性契约](docs/radio-ui-contract.md) · [离线模拟器](docs/radio-simulator.md) · [场景目录](docs/radio-simulator-states.md) · [真机验收记录](docs/verification.md)

---

## 维护与开源说明

### 设计资源

[DesignKit](https://github.com/neotalkie/design-kit) 整理了轻量 160×128 像素屏渲染器、183 张手台设计稿、Design Tokens 与点阵位图、设备插画、SVG 图标和字体。也可以直接在本仓库浏览[设计基准图](tools/simulator/studio/baseline/)或运行[交互模拟器](tools/simulator/README.md)。

### 维护方式

- **🤖 AI 协作开发**：项目由人工设计把关、AI 协作编写，也鼓励你直接用 AI 读代码、修问题或适配手头的新设备。
- **📝 欢迎硬件实测文档**：相比大段代码，我们更希望能一起记录不同机型的真实硬件经验——比如按键键值、ROM 广播、蓝牙与音频差异或踩坑笔记，这类文档 PR 会优先合并。
- **🔧 代码合入说明**：维护精力有限，代码方面主要合并关键修复，其余新功能建议或一般性 PR 可能无法逐一回复。

把 NeoTalkie 当作你的起跑线，叫上 AI 助手，尽情把它改成你想要的样子吧。

### 开源协议与免责声明

本项目采用 [Apache License 2.0](LICENSE) 开源协议，欢迎自由使用、修改、二次开发与分发。

> **重要免责与合规提示**：NeoTalkie 仅提供纯设备端开源软件（BYOK 架构），不托管后台、不收集数据、不提供 AI 服务。对讲回复均由外部 AI 模型自动生成，非真人通信，仅供参考；本项目严禁用于应急通信、医疗、法律等高风险场景，亦不适用于情感陪伴或儿童独立陪伴场景（未成年人及儿童须在监护人陪同与有效引导下使用）。使用者须自行接入合法合规的第三方云服务并独立承担使用风险与法律责任。完整条款请阅读 [使用须知与免责声明（DISCLAIMER.md）](DISCLAIMER.md)。

各应用引入的第三方组件与字体许可声明分别保留在对应目录的 `THIRD_PARTY.md` 和 `assets/NOTICE` 中。

### 联系与合作

我们非常欢迎更多硬件厂商与供应链伙伴提供合适的设备接入 NeoTalkie，一起探索 AI 时代高可玩性硬件的更多可能。

如果你手上有合适的安卓手台、便携音频设备或相关合作想法，欢迎发邮件联系：

- **联系邮箱**：`ottomao[at]gmail.com`（发信时请将 `[at]` 替换为标准邮箱分隔符）
