# NeoTalkie Backlog

记录已确认、计划在后续迭代中推进的能力与优化项。

## OTA 与发布

- [x] **购买并配置 `neotalkie.com` 域名**：已购买 `neotalkie.com`，OTA 主地址使用 `https://ota.neotalkie.com/latest/ota-manifest.json`（以 GitHub Releases 作为二层兜底）；`neotalkie.com` 与 `www.neotalkie.com` 通过 Cloudflare 302 跳转至 GitHub 项目首页。
- [x] **OTA 下载链接域名转发与地址替换**：已通过 Cloudflare Pages 将 `ota-manifest.json` 与全部 APK 同步发布至自有域名 `https://ota.neotalkie.com/`（主源，GitHub Releases 作为二层兜底），显著改善国内网络下载稳定性。
- [ ] **（可选）小程序端 OTA 镜像源远程配置入口**：设备端 `OtaManifest.resolveUrl()` 与 `OtaUpdater` 已预留 `manifestUrl` / `mirrorPrefix` 替换钩子，后续按需在小程序端补充自定义镜像配置入口。

## 出厂/系统级预置说明

- [ ] **出厂镜像将桌面 APK 预置至 `/system/priv-app/`（Android 5.1 无弹窗静默 OTA 必需）**：
  - `mx_b5` 为 Android 5.1（API 22）非 root 正式版固件，AOSP 5.1 的 `PackageInstaller` 仅向 `/system/priv-app/` 下持有 `android.permission.INSTALL_PACKAGES` 的特权应用开放免弹窗静默安装（`dpm set-device-owner` 仅在 Android 6.0+ 生效）。
  - 制作出厂/量产镜像或自定义 ROM 时，建议将 `neotalkie-launcher.apk` 预置到 `/system/priv-app/`（与原厂 `Launcher.apk` 同级目录），由系统自动授予已声明的 `INSTALL_PACKAGES` 权限，实现真正无弹窗全量静默 OTA；未预置的普通 `adb install` 测试机则自动降级为下载校验后拉起系统安装确认弹窗。
