# NeoTalkie 微信小程序助手开发规范

## 定位、目录与能力边界

本仓库包含正式微信小程序与移动端静态设计原型，两者源码须保持清晰分离。密钥、真实对话、微信私有配置、生成产物与预览文件均不进入 Git（`data/`、`dist/`、`src/generated/`、`**/project.private.config.json` 已忽略）。

| 路径 | 职责 |
| --- | --- |
| `src/` | 微信小程序正式源码（`project.config.json` 指定 `miniprogramRoot: "src/"`），含 `pages/home`（使用须知先列手台 AI 风险与未成年人保护，最后列蓝牙权限和本地隐私，传输页底部显示小程序版本，五个快捷音色与「更多」）、`pages/voices`（完整音色库，按需播放火山引擎官方样音）、`pages/bluetooth`、`pages/detail`、`pages/log`（全版本操作日志，仅本次内存最近 500 条，收发参数按字段脱敏）、`components/pixel`、`lib/`、`assets/`、`app.wxss`。 |
| `src/generated/` | 由 `scripts/build-crypto.mjs` 从 `node-forge` 生成的加密运行时和包版本（已忽略，勿手动提交）。 |
| `apps/mobile-companion-prototype/` | 独立离线移动端设计原型（用于样式基准与视觉走查）。 |
| `scripts/` | `build-crypto.mjs`、`build.mjs`、`test.mjs`、`publish-preview.mjs`、`wechat-devtools.sh`。 |
| `tests/` | 离线单元测试与跨仓 Java 互通测试。 |
| `docs/` | 设计体系、协议、验收文档与品牌资产（`docs/brand/`）。 |

**当前支持范围**：BLE 配置读写与绑定（广播名 `NeoTalkie-XXXX`，下发 Wi-Fi 后不等待联网）、使用本次蓝牙读取的 IP 在同 Wi-Fi 下同步记录（不展示网络状态，缺地址或连接失败时引导返回「传输」页）、设备信息（`device/info`）及语音对讲应用配置与最近 100 条问答记录查看（`com.neotalkie.talk`）。**暂不支持**蓝牙音箱模式（`com.neotalkie.btspeaker`）与 Voice over Lan（`com.neotalkie.lanlink`）配置。

## 视觉体系与设计约束

- 移动端视觉规范、Design Tokens、3×5 点阵像素组件、图标与状态约定记录在 [docs/design-system.md](docs/design-system.md)，共享于 `apps/mobile-companion-prototype/styles.css` 与 `src/app.wxss`。调整样式或新增页面前须先查阅并保持两端与文档同步。
- 核心视觉语言为浅色工程白体系 + 信号橙 `#f04e1a` + 炭黑 `#18191c` + 与 Android 手台对齐的 PTT 青 `#42b49a`；禁用早期深墨绿与荧光绿配色。
- 所有信号、连接、回音类图标与加载动效必须使用 Logo 同源的三道像素弯弧（`)))`，对应 `echo-arc-1/2/3.svg`），禁止使用竖条音频均衡器样式。
- 检查连接、断开、配网和记录页时，须核对筛选胶囊文字居中、缺值横线 `--` 与单位对齐。

## 构建、测试与预览发布

发布目录使用 `dist/miniprogram/`，AppID 从环境变量 `NEOTALKIE_WECHAT_APPID` 或忽略的 `data/wechat-appid.txt` 读取。禁止在跟踪文件中写入官方配置。素材变更后同步同级 DesignKit。

依赖环境：Node.js `>= 24.11.0`；`npm test` 中的 BLE/Wi-Fi/LAN 互通测试会调用 **JDK 17** 编译运行同级 `../NeoTalkie` 的 Android Java 互通类（可通过 `NEOTALKIE_FIRMWARE_ROOT`、`NEOTALKIE_JAVA_HOME` 覆盖，默认自动查找 `../NeoTalkie/.tools/android/jdk/Contents/Home`）。

- 本地构建：`npm run build`（生成加密包、语法检查并打包至 `dist/miniprogram/`）
- 离线测试：`npm test`（全程离线，不访问外部服务）
- 真实预览交付：经操作者确认后执行 `npm run preview -- "版本说明"`（调用 `scripts/publish-preview.mjs` 与 `scripts/wechat-devtools.sh` 编译微信工程并在 `data/artifacts/wechat-preview/` 生成真实预览二维码；支持 `NEOTALKIE_WECHAT_CLI`，云端预览目标与配置须保留在环境变量或仓库外）。

## 核心文档

- [移动端设计体系与 Design Tokens](docs/design-system.md)
- [BLE 配网与局域网管理协议](docs/ble-provisioning.md)
- [真机验收记录](docs/verification.md)

接入模式 `apiMode` 必填且仅支持 `payg`。方舟问答使用 `arkApiKey`，豆包语音识别与 3.0 合成使用 `speechApiKey`，留空沿用已保存的对应按量密钥。普通读取仅返回密钥状态，加密 BLE 同步使用 `includeKey=true` 临时回显，手机草稿不保存密钥。Agent Plan 暂停使用，不复用旧套餐或单字段密钥。小程序首次配置、新建频道及读取未选或旧版音色时默认选中「云舟」。用户可按频道更改，已有的豆包 3.0 音色选择保持不变。

小程序首次配置和新建频道时预填可编辑的提示词示例。保存后可清空。频道指令可覆盖默认角色、语言和表达方式，手台按频道时长组合内置提示、频道指令和输出格式。
