# 开发工具

本仓库自带离线手台设计工作台与交互模拟器的固定发行副本，在仓库根目录运行 `node tools/simulator/server.mjs` 即可打开（首页按应用展示设计稿和 Android 实图，`/lab` 进入交互模拟器；工作台源码位于独立维护的外部仓库 `neo-talkie-design-studio`，不在本开源仓库内）。

`simulator/` 提供离线手台 UI 与设计工作台发行副本；`ui/` 生成共享契约、检查 Java/JS 行为并输出截图对照；`midscene/` 提供显式触发的 mx_b5 真机视觉冒烟测试（见 [`midscene/README.md`](midscene/README.md)）；`scripts/` 检查开源内容。

本目录的 `package.json` 与锁文件只管理这些电脑端工具的依赖，安装到本目录 `node_modules/`。它不管理 Android 的运行依赖。

在固件仓库根目录执行 `make setup` 安装依赖，用 `make browser-setup` 安装截图用 Chromium，再用 `make ui-visual BASE=HEAD` 生成对照。完整流程见 [UI 契约](../docs/radio-ui-contract.md) 和 [模拟器说明](simulator/README.md)。
