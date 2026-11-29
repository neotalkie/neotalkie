# mx_b5 真机 UI 冒烟

在 `tools/midscene` 用 Node.js 24 执行 `npm ci`。确认 `adb` 在 PATH 中，目标设备已解锁，并已安装四个 APK。用测试机和测试数据，运行会唤醒设备、切换前台 App 并按音量增加键。

显式启动火山方舟 Agent Plan 视觉验收。

```sh
export ANDROID_DEVICE_ID=12344321  # 换成实际 adb 序列号
export MIDSCENE_MODEL_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3
export MIDSCENE_MODEL_NAME=doubao-seed-2.1-lite
export MIDSCENE_MODEL_FAMILY=doubao-seed
export MIDSCENE_MODEL_API_KEY="$(cat /path/to/local-agent-plan-key)"
npm exec -- midscene-test model verify
npm run smoke
unset MIDSCENE_MODEL_API_KEY
```

一次运行包含四个 APK 的冒烟和最后一个故意失败的视觉对照。对照应报告断言不成立，CLI 因此返回 1。四个正常用例都需要通过。报告位于 `midscene_run/report/`，包含各 App 操作前后的真机截图。同一张按键后截图用于报告与断言，蓝牙和局域网用例仅将底部音量条裁切图发给模型。报告可能含有设备信息和确认码，保存在本机。

此入口独立于离线 `make test`。完整场景覆盖以 `config/radio-ui/scenarios.json` 为准，本轮只覆盖冒烟路径。
