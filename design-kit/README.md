# NeoTalkie Design Kit

本目录收录面向 **160 × 128 无触屏安卓对讲机** 与配套移动端的设计资产，包括 183 张原始尺寸基准界面图、Design Tokens、点阵位图、本地像素屏渲染器、设备插画、SVG 图标与字体。完整的设计理念与项目总览见 [仓库首页 README](../README.md#design-kit为-160128-小屏而生的像素风设计体系)。

## 目录结构

```text
design-kit/
├── tokens/             # radio.json（手台参数）、bitmaps.json（点阵位图）、mobile.css（移动端变量）
├── screens/            # 183 张 160×128 基准界面 PNG 与 catalog.json 索引
├── renderer/           # 轻量 160×128 像素屏渲染器（node renderer/server.mjs）
├── devices/            # M1 / S1 设备插画与配网线稿
├── icons/              # 22 个可编辑 SVG 图标
├── fonts/              # 思源黑体（裁剪版）与 Roboto（WOFF2）
└── preview/            # README 展示合成图
```

## 183 个基准界面

每张均为 `160 × 128` 原始尺寸 PNG，完整元数据见 [`screens/catalog.json`](screens/catalog.json)。

| 应用 | 场景数 | 涵盖范围 | 目录 |
| --- | :---: | --- | --- |
| **桌面与配置** | 45 | 主入口轮播、BLE 手机配网流程、OTA 更新、设备与网络信息 | [查看全部 45 张](screens/launcher/README.md) |
| **AI 语音对讲** | 122 | 按住说话、收音电平、思考/检索/合成/播报、长文翻行、频道切换、音量条与异常态 | [查看全部 122 张](screens/talk/README.md) |
| **蓝牙音箱** | 11 | 蓝牙配对、待机、媒体播放、通话/媒体音量与连接状态 | [查看全部 11 张](screens/audio/README.md) |
| **Voice over Lan** | 5 | 等待连接、已连接、按键传音、回放与断网提示 | [查看全部 5 张](screens/lan/README.md) |

## Design Tokens

| 文件 | 适用场景 | 内容说明 |
| --- | --- | --- |
| [`tokens/radio.json`](tokens/radio.json) | Android 手台 / Canvas / 嵌入式 UI | 手台设计参数：`colors`（25 个暗面语义色）、`layout`（160×128 网格、安全边距、字号与基线坐标）、`timing`（反馈与状态切换节拍）。 |
| [`tokens/bitmaps.json`](tokens/bitmaps.json) | 手台状态栏 / 像素绘制 | `3×5` 点阵数字（`0–9`）、`6×12` 充电闪电与 `7×11` 翻页箭头位掩码，可直接用 Canvas 或 Android `drawRect` 绘制。 |
| [`tokens/mobile.css`](tokens/mobile.css) | 微信小程序 / Web 配套工具 | `:root` CSS 变量，定义工程白表面层级、品牌语义色、文字灰阶、圆角与字体栈。 |

## 160×128 像素屏渲染器

[`renderer/`](renderer/) 提供零第三方依赖的本地像素屏渲染器，直接读取 `tokens/radio.json`、`tokens/bitmaps.json` 与 `fonts/`，支持 4 种基础手台模板预览、像素网格、整数倍缩放及 PNG 导出。

```sh
node design-kit/renderer/server.mjs
# 打开 http://127.0.0.1:4176
```

## 插画、图标与字体

| 目录 | 数量 | 说明 |
| --- | :---: | --- |
| [`devices/`](devices/) | 6 | M1 / S1 像素风设备插画（透明底与带背景版）、M1 按下 PTT 状态图、蓝牙配网终端线稿 |
| [`icons/`](icons/) | 22 | SVG 矢量图标，涵盖品牌回音声波、PTT 开关、设备、蓝牙、信号弧、三点饰条与基础导航 |
| [`fonts/`](fonts/) | 2 | 与真机一致的手台字体：思源黑体（裁剪版）`NotoSansHans-Regular.woff2` 与 `Roboto-Regular.woff2`，附 [字体说明](fonts/README.md)、[OFL.txt](fonts/OFL.txt) 与 [NOTICE](fonts/NOTICE) |

## 开源协议

本目录随主仓库按 [Apache License 2.0](../LICENSE) 发布。屏幕字体：思源黑体按 SIL OFL 1.1（[`fonts/OFL.txt`](fonts/OFL.txt)），Roboto 按 Apache 2.0（[`fonts/NOTICE`](fonts/NOTICE)）。
