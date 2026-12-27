# NeoTalkie 设备助手

首次使用或须知版本更新后，小程序会提示确认《使用须知与免责声明》。请先了解 AI 回答风险、未成年人保护和手台使用限制。可随时在「传输」页底部重新查看。小程序和手台分别记录确认状态。

在手台打开「手机配置」，在助手「传输」页通过蓝牙连接并读取配置。手台只用 4G 也能读写配置。可选填 Wi-Fi 设置，留空保持原网络设置。手台确认保存后，助手提示「配置信息已同步」，不等待联网。

同步问答记录需要手台亮屏且与手机连接同一 Wi-Fi。助手仅使用本次蓝牙读取获得的地址。换网后，请回到「传输」页重新读取，再到「记录」页同步。已缓存的记录可离线查看。[操作与协议](docs/ble-provisioning.md)

「传输」页管理模型、密钥和最多三个频道，每个频道可设置名称、音色、提示词、上下文时长和回答限时（30、60 或 120 秒）。记录页按需读取手台最近 100 条文字问答、每轮主题和可用的 token 用量，可按主题搜索。手机会缓存设备与绑定信息、待发送的网络名称、频道草稿和问答记录，可在小程序中清理。模型密钥通过加密同步临时回显，不写入新草稿。更新后首次打开首页会清理旧草稿中的密钥。静态设计原型位于 [Mobile Prototype](apps/mobile-companion-prototype/README.md)。

## 语音配置

仅支持按量付费。请先在火山引擎开通所需模型、语音识别和豆包语音合成 3.0，再填写方舟问答与豆包语音的 API Key。旧套餐密钥不能用于按量调用。

在频道里可直接选择团子、云舟、Jamie、Mel 或 Stokie。点「更多」进入全部 67 种音色，按名称、场景、语种或口音筛选，点「确定选择」后回填当前频道。点「试听」只播放火山引擎 CDN 的公开样音，不提交文本、密钥或调用合成服务。标签来自[火山引擎 3.0 音色列表](https://docs.volcengine.com/docs/doubao-voice/voice-list-3-0-1?lang=zh)，相同 ID 合并场景。语种标签说明音色特点，回答语言由频道指令等决定。小程序首次配置预设「闲聊」（云舟）和「英语聊天」（美式英语 Jamie）。新建频道默认选中「云舟」。读取或写入时自动补齐未选或旧版音色，「英语聊天」和旧预设名「英语对话」使用 Jamie，其余频道使用云舟。用户可按频道更改，已有的豆包 3.0 音色选择保持不变。

## 构建和交付

~~~sh
npm ci --ignore-scripts
npm run build
npm test
# 已配置自己的 AppID 后，可选执行真机预览
# npm run preview -- '设备助手开发预览'
~~~

测试需要 JDK 17，默认读取同仓库的 `../android/` 互通测试源码，也可用 `NEOTALKIE_FIRMWARE_ROOT` 指定路径。加密依赖 node-forge 从锁定版本构建，许可声明见仓库根目录 [THIRD_PARTY.md](../THIRD_PARTY.md)。

公开工程使用 `touristappid` 占位。需要真机预览时，在构建前将自己的 AppID 写入本地 `data/wechat-appid.txt`（单行，已忽略），或设置 `NEOTALKIE_WECHAT_APPID`。环境变量优先。用微信开发者工具导入构建后的 `dist/miniprogram/`，登录获授权账号并开启服务端口。预览命令只在需要时执行，生成的二维码保存在 `data/artifacts/wechat-preview/`。通过 `NEOTALKIE_WECHAT_CLI` 指定开发者工具路径。请勿提交个人配置、预览码或构建输出。

## 设计与开发

[移动端设计规范](docs/design-system.md) 和 [静态交互原型](apps/mobile-companion-prototype/README.md) 用于核对界面。同仓库的 [DesignKit](../design-kit/README.md) 收录选定的图标、设备插画和移动端 CSS 变量。

[返回主仓库 README](../README.md) · [配套 Android 固件](../android/README.md)
