# mx_b5 真机 UI 冒烟

在 `tools/midscene` 用 Node.js 24 执行 `npm ci`。确认 `adb` 在 PATH 中，目标设备已解锁，并已安装四个 APK。用测试机和测试数据，运行会唤醒设备、切换前台 App 并按音量减少键。

显式启动火山方舟 Agent Plan 视觉验收。

```sh
export ANDROID_DEVICE_ID=12344321  # 换成实际 adb 序列号
export MIDSCENE_MODEL_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3
export MIDSCENE_MODEL_NAME=doubao-seed-2.1-lite
export MIDSCENE_MODEL_FAMILY=doubao-seed
export MIDSCENE_MODEL_API_KEY="$(cat /path/to/local-agent-plan-key)"
npm exec -- midscene-test model verify
npm run launcher
npm run smoke
unset MIDSCENE_MODEL_API_KEY
```

- `npm run launcher`：回归 Launcher 桌面全部一级入口（配置本机、喂喂有回音、蓝牙音箱模式、Voice over Lan、设备管理、Android Settings）、配置本机页、设备管理各级菜单与子页面（网络状态、语音服务诊断、本机信息，确认无 USB 调试）以及 Talk 主页按 MENU 不弹出菜单。
- `npm run smoke`：四个 APK 的基础冒烟与音量条检查，含最后一个故意失败的视觉对照（CLI 因此返回 1，其余正常用例均需通过）。报告位于 `midscene_run/report/`，包含各 App 操作前后的真机截图。同一张按键后截图用于报告与断言，蓝牙和局域网用例仅将底部音量条裁切图发给模型。报告可能含有设备信息和确认码，保存在本机。

此入口独立于离线 `make test`。完整场景覆盖以 `config/radio-ui/scenarios.json` 为准，本轮只覆盖冒烟路径。

## 静音对讲回归

1. 将手台扬声器媒体音量调为 0。安装 `make build` 生成的可调试 Talk APK，确认 `adb -s "$ANDROID_DEVICE_ID" shell run-as com.neotalkie.talk id` 可用。
2. 设置上文的模型环境变量，运行 `npm run talk`。报告保留每个检查点的原生画面和断言。场景标题使用已有场景 ID，组合操作另外标注。
3. 如也需要四个 APK 冒烟，运行 `npm run smoke`。音量检查使用减小键，适合在媒体音量为 0 时运行。

对讲回归通过 ADB 驱动 F7、F8、EXIT 和翻行，并把分开的 PTT 按下与松开事件送入同一键处理入口。私有调试场景替代麦克风、ASR、模型和 TTS 输入，使用合成频道和内存会话，测试结束后清理调试文件。覆盖完整一轮、继续追问、播放中打断和迟到回调、多频道切换与回绕、单频道、录音到限自动提交、切频道后旧轮仍按原频道播报上限收尾、输入太短与空转写、连接失败和断网恢复。模型只检查 UI 截图。真麦克风、喇叭和在线语音服务仍需显式实测。
