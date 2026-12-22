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

[改造潜力](#安卓对讲机的巨大改造潜力) · [NeoTalkie OS](#neotalkie-os) · [Design Kit](#design-kit为-160128-小屏而生的像素风设计体系) · [仓库结构](#仓库结构) · [硬件与购买](#硬件平台与购买渠道) · [快速启动](#快速启动) · [维护与合作](#维护与开源说明)

---

## 安卓对讲机的巨大改造潜力

不需要画板子、3D 打印或焊接，一台现成的公网安卓对讲机，本身就是为语音交互而生的现成硬件底座：

1. **完善的语音硬件配置，拿起来就能讲**
   - 机身自带大尺寸侧面 PTT 键、顶部物理音量旋钮以及上下侧键 / MENU / EXIT，单手盲操即可完成按住说话、切频道与调音量。
   - 内置麦克风、专为人声外放调校的大功率扬声器、160×128 屏幕及长续航电池，省去音频腔体与整机结构打样。
   - 标配 4G SIM 卡槽、Wi-Fi、经典蓝牙与 BLE——除了连 Wi-Fi，插上一张流量卡就能走在马路上随时联网对讲，同时满足手机无线配网需求。
2. **成本极低，整机约 300 元**
   - 只需 300 元左右即可买到带外壳、屏幕、喇叭和电池的完整成机，比从零采购开发板、模组和 3D 打印外壳的 DIY 方案更便宜、更可靠。
3. **丰富的 Android 开发生态**
   - 它本质上就是一台运行 Android 的设备，对应的主控方案与开发板经过了长期、大规模的量产验证，硬件驱动与外设支持十分完善。
   - 拥有海量现成的 Android 开发工具链与开源生态，插上 USB 即可 ADB 调试并直接安装 APK；会写原生 Android 或使用 AI 编程助手（Claude Code / Codex / Cursor），就能快速上手魔改。
4. **稳定的出海供应链**
   - 这类公网对讲机已经在市场上稳定迭代了多年，主要由福建等地的电子制造企业生产并长期销往海外市场，从开模、元器件到整机产能都有现成积累，拿货与二次定制都有可靠保障。

---

## NeoTalkie OS

原厂安卓手台虽然硬件底座扎实，但直接拿来体验或做 AI 硬件开发有不少现实短板：160×128 无触屏小屏很难看清和操作、原厂系统界面粗糙且不适配语音交互、在设备端输 Wi-Fi 密码和 API Key 极其痛苦。

为此，我们为它适配了一套面向语音交互开发的开源软件栈（本仓库为纯开源端侧软件，不含平台后台与云端密钥），一次性提供**手台固件 + 微信小程序助手 + 像素风 Design Kit + 局域网 SDK**：

### 1. AI 语音对讲与扩展应用

配合手台的 4G 流量卡或 Wi-Fi 联网能力，我们提供了核心对讲应用与两个扩展玩法：

#### (a) 喂喂有回音：AI 语音对讲

🎙️ **[喂喂有回音（AI 对讲）](android/talk/)** — 本项目最核心的主力应用。接入火山大模型，完整还原用传统对讲机和 AI 实时语音对讲的体验：**按住侧面 PTT 说话、松手即听回答**。支持多频道切换（按一下下侧键即可轮换频道），并可在配套微信小程序上为不同频道配置预设的人物人设、提示词与多种音色，同时支持上下文追问与播报时长控制。

![喂喂有回音 AI 语音对讲界面](docs/assets/screens/strip-talk.png)

#### (b) 两个趣味扩展模式

除了核心的 AI 对讲外，我们还顺手做了两个偏次要的小扩展模式，主要是供大家体验、折腾着玩的「彩蛋玩法」，也是为了直观展示这台开源安卓硬件究竟有多少可自定义的空间：

- 🔊 **[蓝牙音箱模式](android/audio-link/)** — 把对讲机变成一台便携蓝牙音箱（纯 A2DP Sink 媒体播放）：打开配对后，手机或电脑连上就能把音频外放到手台大功率扬声器，并可通过顶部旋钮调节音量。
- 🌐 **[Voice over Lan](android/lan-link/)** — 把对讲机上所有的实体按键状态和双向语音音频暴露在局域网上，供 PC 端直接订阅与控制。仓库直接配套提供 Node.js JS/TS 客户端 SDK（[`voice-over-lan-sdk/`](voice-over-lan-sdk/README.md)），如果你暂时不想折腾设备端代码，直接用电脑接收订阅就能快速玩出各种花样。

![蓝牙音箱模式与 Voice over Lan 界面](docs/assets/screens/strip-extensions.png)

### 2. 为它重新设计：小屏交互与 NeoTalkie 桌面

这台机器在用户体验上最大的瓶颈，就在这块低分辨率（`160×128`）、不支持触控的屏幕上。针对这一短板，我们重新设计了整套交互与像素风样式方案——从元素设计、排版布局到字体选择都按像素网格逐一打磨，让它从交互体验上变成一台精致的小机器，甚至能获得类似传统功能机或 RTOS 设备那样干脆利落的手感，从而确保整机体验。

🏠 **[NeoTalkie 桌面](android/launcher/)** 就是这套设计落地的直观体现——我们把整套上层界面与交互全改了：全面适配手台实体按键（上下键切换菜单、MENU 确认、EXIT 返回、转动顶部旋钮呼出底部像素音量条）。点亮屏幕，就能在顶栏一眼看到时间、电量与信号状态；主菜单直达配置本机、喂喂有回音、蓝牙音箱模式、Voice over Lan、设备管理与系统设置，在任意界面按住侧面 PTT 键还能直接唤醒对讲。

![NeoTalkie 桌面界面总览](docs/assets/screens/strip-launcher.png)

### 3. 无线配网与直连云端（BYOK）体验

针对无触屏设备无法直接输密码、填长密钥的问题，同时为了压低语音对话延迟，仓库打通了从配网到对话的完整链路：

- **BLE 加密同步配网 + 亮屏局域网管理**：在手台桌面打开「配置本机」（进入「手机配置」页），用本仓库自带的微信小程序助手（[`miniprogram/`](miniprogram/README.md)）通过 BLE 建立 X25519 + AES-256-GCM 加密会话，即可下发 Wi-Fi 与模型配置并自动完成绑定；此后手台亮屏时可经同一 Wi-Fi 自动重连，随时修改频道与查看对话记录。设备端同时公开了 [BLE 与局域网协议](docs/ble-provisioning.md) 及 [配置服务约定](docs/device-configuration.md)，也可用 `android/scripts/provision.py`（ADB）或自建上位机替代。
- **自带 Key 直连云厂商（BYOK）**：手台内 ASR / LLM / TTS 全部直连你配置的第三方云厂商，无中间商转发——消除中转耗时（Every second matters）、密钥与对话只留本地、按官方定价透明计费。仅支持按量付费（`payg`）。填写方舟 API Key、豆包语音 API Key 和模型 ID，并为各频道选择豆包语音合成 3.0 音色。

![无线配网与后台管理界面](docs/assets/screens/strip-provisioning.png)

### 4. 开放调试环境

NeoTalkie OS 默认开放完整的 ADB 调试环境，想要二次开发时插上 USB 数据线就能直接调试、装包，不需要繁琐的解锁折腾。你可以直接用 Claude Code / Codex 或任意熟悉的安卓应用开发工具来开发和魔改自己的应用。

---

## Design Kit：为 160×128 小屏而生的像素风设计体系

为了让手台端与配套移动端保持统一且高辨识度的硬件质感，本仓库在 [`design-kit/`](design-kit/README.md) 中完整开源了整套视觉与交互设计资产：

<p align="center">
  <img src="design-kit/preview/design-principles.png" alt="NeoTalkie Design Kit 总览：视觉语言、交互原则与设计资产" width="100%" />
</p>

<p align="center">
  <img src="design-kit/preview/screens.png" alt="183 张 160×128 像素基准界面总览" width="100%" />
</p>

<p align="center">
  <img src="design-kit/preview/assets.png" alt="NeoTalkie 设备插画与 22 个 SVG 图标预览" width="100%" />
</p>

**开箱即用的设计资产一览**（详情见 [`design-kit/README.md`](design-kit/README.md)）：

- **183 张基准界面 PNG**：`160×128` 原始尺寸，完整覆盖桌面与配网（45 张）、AI 语音对讲（122 张）、蓝牙音箱（11 张）与 Voice over Lan（5 张）全部状态。
- **跨端 Design Tokens & 点阵位图**：手台参数 [`radio.json`](design-kit/tokens/radio.json)、点阵位图 [`bitmaps.json`](design-kit/tokens/bitmaps.json) 与移动端 CSS 变量 [`mobile.css`](design-kit/tokens/mobile.css)。
- **本地 160×128 像素屏渲染器**：零第三方依赖的网页预览与 PNG 导出工具（[`design-kit/renderer/`](design-kit/renderer/)）。
- **插画、图标与字体**：6 张 M1 / S1 设备插画与配网线稿、22 个可编辑 SVG 图标，以及与真机一致的裁剪版思源黑体与 Roboto 字体。

---

## 仓库结构

各子目录独立使用原生工具链构建与测试，按需进入对应目录即可：

| 目录 | 说明 | 文档 |
| --- | --- | --- |
| [`android/`](android/) | 手台端 4 个独立 Android APK（桌面与配网/OTA、喂喂有回音 AI 对讲、蓝牙音箱模式、Voice over Lan）及构建/ADB 脚本 | [android/README.md](android/README.md) |
| [`miniprogram/`](miniprogram/) | 配套微信小程序助手与移动端静态原型（BLE 加密配网、频道/音色配置、局域网记录同步） | [miniprogram/README.md](miniprogram/README.md) |
| [`design-kit/`](design-kit/) | 160×128 设计体系资产：183 张基准界面 PNG、Design Tokens、点阵位图、本地渲染器、插画、图标与字体 | [design-kit/README.md](design-kit/README.md) |
| [`voice-over-lan-sdk/`](voice-over-lan-sdk/) | Node.js JavaScript/TypeScript 客户端 SDK（`@neotalkie/voice-over-lan`），对接手台 Voice over Lan 服务 | [voice-over-lan-sdk/README.md](voice-over-lan-sdk/README.md) |
| [`tools/`](tools/) | Midscene 真机视觉冒烟测试（`midscene/`）与开源发布预检脚本（`scripts/check-public.py`） | [tools/README.md](tools/README.md) |
| [`docs/`](docs/) | 系统架构、新设备启用、BLE/局域网协议、OTA 静默更新与真机验收记录 | [docs/architecture.md](docs/architecture.md) |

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

建议购买前向商家确认所选版本已预刷 NeoTalkie 固件，这样就可以省去搭建编译环境和首次刷机的步骤。

- **宏讯 T60** · [淘宝购买](https://m.tb.cn/h.jBjnMgE)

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
请先阅读 AGENTS.md、docs/architecture.md 和 docs/verification.md，了解无触屏实体按键规范、共享音量条及 mx_b5 硬件踩坑经验。
我想基于这套底座给手台实现【在这里写下你的想法，例如：一个像素风番茄钟 / 自定义按键快捷工具】，请先给我拆解方案并开始开发。
```

### 各模块构建与技术文档

具体的环境依赖、构建打包、测试与真机安装说明分别维护在各子目录及文档中：

- **模块开发指南**：[Android 工程](android/README.md) · [微信小程序助手](miniprogram/README.md) · [Design Kit](design-kit/README.md) · [Voice over Lan SDK](voice-over-lan-sdk/README.md) · [开发工具](tools/README.md)
- **入门与架构**：[开发总览与约束](AGENTS.md) · [新设备启用](docs/getting-started.md) · [系统架构与模块边界](docs/architecture.md) · [BLE 配网与后台管理](docs/ble-provisioning.md) · [手台配置服务约定](docs/device-configuration.md) · [OTA 静默更新与发布流水线](docs/ota.md) · [真机验收记录](docs/verification.md) · [项目 Backlog](docs/backlog.md)

---

## 维护与开源说明

### 维护方式

- **🤖 AI 协作开发**：项目由人工设计把关、AI 协作编写，也鼓励你直接用 AI 读代码、修问题或适配手头的新设备。
- **📝 欢迎硬件实测文档**：相比大段代码，我们更希望能一起记录不同机型的真实硬件经验——比如按键键值、ROM 广播、蓝牙与音频差异或踩坑笔记，这类文档 PR 会优先合并。
- **🔧 代码合入说明**：维护精力有限，代码方面主要合并关键修复，其余新功能建议或一般性 PR 可能无法逐一回复。

把 NeoTalkie 当作你的起跑线，叫上 AI 助手，尽情把它改成你想要的样子吧。

### 开源协议与免责声明

本项目采用 [Apache License 2.0](LICENSE) 开源协议，欢迎自由使用、修改、二次开发与分发。

> **重要免责与合规提示**：NeoTalkie 仅提供纯端侧开源软件（BYOK 架构），不托管后台、不收集数据、不提供 AI 服务。对讲回复均由外部 AI 模型自动生成，非真人通信，仅供参考；本项目严禁用于应急通信、医疗、法律等高风险场景，亦不适用于情感陪伴或儿童独立陪伴场景（未成年人及儿童须在监护人陪同与有效引导下使用）。使用者须自行接入合法合规的第三方云服务并独立承担使用风险与法律责任。完整条款请阅读 [使用须知与免责声明（DISCLAIMER.md）](DISCLAIMER.md)。

第三方组件与字体许可声明见 [THIRD_PARTY.md](THIRD_PARTY.md) 及各 Android 应用目录下的 `THIRD_PARTY.md` / `assets/NOTICE`。

### 联系与合作

我们非常欢迎更多硬件厂商与供应链伙伴提供合适的设备接入 NeoTalkie，一起探索 AI 时代高可玩性硬件的更多可能。

如果你手上有合适的安卓手台、便携音频设备或相关合作想法，欢迎发邮件联系：

- **联系邮箱**：`ottomao[at]gmail.com`（发信时请将 `[at]` 替换为标准邮箱分隔符）
