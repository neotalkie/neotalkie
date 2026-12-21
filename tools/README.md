# 开发工具

本仓库自带离线手台设计工作台与交互模拟器的固定发行副本，在仓库根目录运行 `node tools/simulator/server.mjs` 即可打开（首页按应用展示设计稿和 Android 实图，`/lab` 进入交互模拟器；工作台源码位于独立维护的外部仓库 `neo-talkie-design-studio`，不在本开源仓库内）。

`simulator/` 提供离线手台 UI 与设计工作台发行副本；`ui/` 生成共享契约（`make ui-generate`）；`midscene/` 提供显式触发的 mx_b5 真机视觉冒烟测试（见 [`midscene/README.md`](midscene/README.md)）；`scripts/` 检查开源内容。

界面视觉回归统一由 `midscene/` 真机 E2E 验收覆盖。完整契约说明见 [UI 契约](../docs/radio-ui-contract.md) 和 [模拟器说明](simulator/README.md)。
