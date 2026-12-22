# 本地字体

与手台真机（B5，Android 8.1）一致：中文用思源黑体，英文与数字用 Roboto。

| 文件 | 来源与处理 | 许可 |
| --- | --- | --- |
| `NotoSansHans-Regular.woff2` | 真机 `/system/fonts/NotoSansHans-Regular.otf`（Noto Sans CJK SC 2.004，即思源黑体）。裁剪为 ASCII、GB2312 的 6763 个汉字、中日韩标点和界面用到的符号后转 WOFF2，保留 hinting 和字形轮廓。 | SIL Open Font License 1.1，见 [`OFL.txt`](OFL.txt) |
| `Roboto-Regular.woff2` | Android SDK 平台 28 附带的 `Roboto-Regular.ttf` 转 WOFF2，未裁剪。手台上的 Roboto 文件版本略有不同，字形差异很小。 | Apache License 2.0，见 [`NOTICE`](NOTICE) |

重新生成：在 `neo-talkie-design-studio` 运行 `python3 scripts/design-kit-fonts.py --hans <NotoSansHans-Regular.otf> --roboto <Roboto-Regular.ttf>`（需 `pip install fonttools brotli`）。

注意：浏览器 Canvas 不执行 FreeType 的笔画对齐，用这两个字体在浏览器里渲染的文字会比真机略软。设计稿里的 183 张界面图是按真机方式渲染的位图，以它们为准。
