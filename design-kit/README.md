# NeoTalkie Design Kit

本目录收录面向 **160 × 128 无触屏安卓对讲机** 与配套移动端的设计资产，包括 Design Tokens、点阵位图、本地像素屏渲染器、品牌 Logo、设备插画、SVG 图标与字体。完整的设计理念与项目总览见 [仓库首页 README](../README.md#design-kit为-160128-小屏而生的像素风设计体系)。

## 目录结构

```text
design-kit/
├── tokens/             # radio.json（手台参数）、bitmaps.json（点阵位图）、mobile.css（移动端变量）
├── renderer/           # 轻量 160×128 像素屏渲染器（node renderer/server.mjs）
├── logo/               # 品牌方形 Logo（浅色底 / 深色底 / 透明底，含 SVG 与 PNG）
├── devices/            # 设备插画与配网线稿
├── icons/              # 可编辑 SVG 图标
├── fonts/              # 思源黑体（裁剪版）与 Roboto（WOFF2）
└── preview/            # README 展示总览图
```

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

## Logo、插画、图标与字体

| 目录 | 说明 |
| --- | --- |
| [`logo/`](logo/) | 品牌方形 Logo：浅色底、深色底与透明底，均提供 SVG 源文件与高清 PNG |
| [`devices/`](devices/) | 像素风设备插画（含透明底、带背景与按键状态图）及蓝牙配网终端线稿 |
| [`icons/`](icons/) | 可编辑 SVG 矢量图标，涵盖品牌回音声波、PTT 开关、设备、蓝牙、信号弧与基础导航 |
| [`fonts/`](fonts/) | 与真机一致的手台字体：思源黑体（裁剪版）`NotoSansHans-Regular.woff2` 与 `Roboto-Regular.woff2`，附 [字体说明](fonts/README.md)、[OFL.txt](fonts/OFL.txt) 与 [NOTICE](fonts/NOTICE) |

## 开源协议

本目录随主仓库按 [Apache License 2.0](../LICENSE) 发布。屏幕字体：思源黑体按 SIL OFL 1.1（[`fonts/OFL.txt`](fonts/OFL.txt)），Roboto 按 Apache 2.0（[`fonts/NOTICE`](fonts/NOTICE)）。
