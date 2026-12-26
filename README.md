<p align="center">
  <img src="assets/banner.png" alt="NeoTalkie — 唤醒经典对讲机，可自由魔改的语音 AI 硬件" width="100%" />
</p>

# NeoTalkie

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Platform: Android 8.1](https://img.shields.io/badge/Android-8.1-3DDC84?logo=android&logoColor=white)](android/README.md)

**唤醒经典对讲机，变成可自由魔改的语音 AI 硬件**

**Reawaken the classic walkie-talkie as hackable voice AI hardware.**

---

## 安卓对讲机的巨大改造潜力

不需要画板子、3D 打印或焊接，一台现成的公网安卓对讲机，本身就是为语音交互而生的现成硬件底座：

1. **完善的语音和硬件交互**：物理音量旋钮、大面积 PTT 键、内置麦克风、扬声器、可拆卸长续航电池、标配 4G SIM 卡槽、Wi-Fi、经典蓝牙与 BLE——全套硬件全部现成，拿起来就能直接玩。
2. **成本极低，整机仅 200 多元人民币**：直接买到带外壳、屏幕、喇叭和电池的完整成机，比零散采购 DIY 更便宜可靠。
3. **丰富的 Android 开发生态**：量产成熟的 Android 硬件底座，插上 USB 就能 ADB 调试装包，配合原生生态或 AI 编程助手（Claude Code / Codex / Cursor）即可快速魔改。
4. **稳定的出海供应链**：经多年迭代并长期销往海外的成熟公网对讲机供应链，拿货与二次定制都有保障。

### 首个适配机型：弘讯 T60

本项目选定了 **弘讯 T60** 作为首个完整适配的参考机型：

- **参考规格**：Android 8.1 · 高通 MSM8909 · 512MB RAM + 4GB 存储 · 1.77 英寸屏（160×128）· 3000mAh 可拆卸电池 · Type-C
- **获取硬件**：[预刷 NeoTalkie 固件的弘讯 T60（淘宝购买）](https://m.tb.cn/h.jBjnMgE)

> 预刷固件由厂家代刷，本项目不提供也不承诺任何硬件售后服务，硬件相关服务请直接联系厂家。

---

## NeoTalkie OS

本项目定义了一整套开源方案，包括以下部分：

### 1. 喂喂有回音：AI 语音对讲

🎙️ **[喂喂有回音（AI 对讲）](android/talk/)** — 本项目最核心的主力应用。接入火山引擎大模型，完整还原用传统对讲机和 AI 实时语音对讲的体验：**按住侧面 PTT 说话、松手即听回答**。支持多频道切换（按一下下侧键即可轮换频道），并可在配套微信小程序上为不同频道配置人设、提示词与豆包 3.0 音色，同时支持上下文追问与播报时长控制。

> 注意：应用不含任何内置 AI 额度，使用前**必须自行申请并配置火山引擎按量付费（`payg`）的方舟 API Key 与豆包语音 API Key**，密钥仅保存在手台本地并直连云端服务。

![喂喂有回音 AI 语音对讲界面](assets/screens/strip-talk.png)

### 2. 小屏交互与 NeoTalkie 桌面

🏠 **[NeoTalkie 桌面](android/launcher/)** — 我们为这块低分辨率（`160×128`）、无触控的小屏重新定义了一整套像素风桌面与交互方案：全面适配手台实体按键（上下键、MENU / EXIT、顶部音量旋钮），顶栏直显时间、电量与信号，任意界面按住侧面 PTT 键即可直接唤醒对讲。更多设计理念查看 [Design Kit](#design-kit为-160128-小屏而生的像素风设计体系)。

![NeoTalkie 桌面界面总览](assets/screens/strip-launcher.png)

### 3. 无线配网体验

针对无触屏设备不便直接输入密码与长密钥的问题，在手台桌面打开「配置本机」后，可通过配套的微信小程序助手（[`miniprogram/`](miniprogram/README.md)）经蓝牙（BLE）加密完成 Wi-Fi 与模型配置；绑定后手台亮屏时可经同一局域网自动重连，随时调整频道与查看对话记录。

![无线配网与后台管理界面](assets/screens/strip-provisioning.png)

### 4. 开放调试环境

NeoTalkie OS 默认开放完整的 ADB 调试环境，想要二次开发时插上 USB 数据线就能直接调试、装包，不需要繁琐的解锁折腾。你可以直接用 Claude Code / Codex 或任意熟悉的安卓应用开发工具来开发和魔改自己的应用。

### 5. 两个趣味扩展模式

除了核心的 AI 对讲外，我们还顺手做了两个偏次要的小扩展模式，供大家体验折腾、直观展示这台开源安卓硬件的可自定义空间：

- 🔊 **[蓝牙音箱模式](android/audio-link/)** — 把对讲机变成一台便携蓝牙音箱（纯 A2DP Sink 媒体播放）：打开配对后，手机或电脑连上就能把音频外放到手台大功率扬声器，并可通过顶部旋钮调节音量。
- 🌐 **[Voice over Lan](android/lan-link/)** — 把对讲机上所有的实体按键状态和双向语音音频暴露在局域网上，供 PC 端直接订阅与控制。仓库配套提供 Node.js JS/TS 客户端 SDK（[`voice-over-lan-sdk/`](voice-over-lan-sdk/README.md)），用电脑接收订阅就能快速玩出各种花样。

![蓝牙音箱模式与 Voice over Lan 界面](assets/screens/strip-extensions.png)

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

- **[`android/`](android/)**：手台端 4 个独立 Android APK（桌面与配网/OTA、喂喂有回音 AI 对讲、蓝牙音箱模式、Voice over Lan）及构建/ADB 脚本
- **[`miniprogram/`](miniprogram/)**：配套微信小程序助手与移动端静态原型（BLE 加密配网、频道/音色配置、局域网记录同步）
- **[`design-kit/`](design-kit/)**：160×128 像素风设计体系资产（183 张基准界面 PNG、Design Tokens、点阵位图、本地渲染器、插画、图标与字体）
- **[`voice-over-lan-sdk/`](voice-over-lan-sdk/)**：Node.js JavaScript/TypeScript 客户端 SDK（`@neotalkie/voice-over-lan`），对接手台 Voice over Lan 服务

---

## 维护与开源说明

### 开源协议与免责声明

本项目采用 [Apache License 2.0](LICENSE) 开源协议，欢迎自由使用、修改、二次开发与分发。

> **重要免责与合规提示**：NeoTalkie 仅提供纯端侧开源软件（BYOK 架构），不托管后台、不收集数据、不提供 AI 服务。对讲回复均由外部 AI 模型自动生成，非真人通信，仅供参考；本项目严禁用于应急通信、医疗、法律等高风险场景，亦不适用于情感陪伴或儿童独立陪伴场景（未成年人及儿童须在监护人陪同与有效引导下使用）。使用者须自行接入合法合规的第三方云服务并独立承担使用风险与法律责任。

第三方组件与字体许可声明见 [THIRD_PARTY.md](THIRD_PARTY.md) 及各 Android 应用目录下的 `THIRD_PARTY.md` / `assets/NOTICE`。

### 联系与合作

欢迎硬件厂商、供应链伙伴及有合作想法的朋友发邮件至 `ottomao[at]gmail.com`（发信时将 `[at]` 替换为 `@`），一起探索 AI 时代高可玩性硬件的更多可能。
