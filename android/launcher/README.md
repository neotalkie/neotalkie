# NeoTalkie 桌面

Android 应用 ID：`com.neotalkie.launcher`（显示名「NeoTalkie桌面」）。默认 HOME、应用入口、设备管理（网络状态、语音服务诊断入口、本机信息、软件更新）、Android 系统设置首页、前台 BLE 加密配网与配置同步、亮屏局域网加密后台管理（`ManagementService`）与 OTA 全量静默更新（`OtaUpdater` / `OtaAdminReceiver`）。无语音服务密钥、无模型 SDK，不申请麦克风权限。

在仓库根目录运行 `python3 android/scripts/build.py launcher`；输出 `build/neotalkie-launcher.apk`。PTT 跨应用接口见 [架构](../../docs/architecture.md)，BLE 与后台管理见 [协议和验收](../../docs/ble-provisioning.md)，OTA 机制见 [OTA 静默更新](../../docs/ota.md)。
