# BLE 配网与局域网管理协议

## 概览与流程

手台名称固定为 `NeoTalkie-XXXX`（首次进入「配置本机 / 手机配置」时生成四位十六进制编号并持久化）。

1. **前台 BLE 加密同步与自动绑定**：在手台桌面打开 **「配置本机」**（进入「手机配置」页，`BleSetupActivity`），手机通过 BLE 扫描并连接对应的 `NeoTalkie-XXXX`。双方通过 1-RTT 临时 X25519 密钥协商建立 AES-256-GCM 加密会话，无需人工核对确认码或按 MENU 授权。
2. **一次性拉取与推送**：手机可经 BLE 加密通道直接调用 `pull_config` 读取设备信息、当前 Wi-Fi 状态（含 IP）、`lanKey` 与对讲配置，或调用 `push_config` 同时写入对讲配置与 Wi-Fi 凭证，也可调用 `wifi_status` 轮询联网结果、调用 `pull_records` 分页拉取最近 500 条问答记录。
3. **自动开启后台局域网管理**：`pull_config` 或 `push_config` 执行时，手台自动调用 `ManagementService.ensureBinding()` 生成或沿用 32 字节绑定凭证并启用后台管理，同时通过加密 BLE 通道向手机返回 `lanKey` 与当前 Wi-Fi IP。
4. **亮屏局域网自动重连**：离开「手机配置」页后，前台 BLE GATT 服务关闭并恢复进入前的蓝牙状态。此后只要手台处于亮屏状态且与手机在同一 Wi-Fi 下，已绑定手机即可使用 `lanKey` 直接向手台 TCP `38672` 发起双向 HMAC 认证，读取/修改对讲配置或拉取最近 500 条问答记录，无需手台退出对讲。手台熄屏时自动关闭后台管理端口并清空会话，再次亮屏自动恢复监听。

桌面服务统一仲裁手机配置和音箱对蓝牙的使用。手机断开后，配置页会重新启动广播；等待连接时也可按确定键手动刷新广播。熄屏会结束当前 BLE 会话。亮屏并回到「手机配置」页后，手台用原编号重新广播，手机需要重新扫描、连接和握手。若启动失败，手台自动重试一次，仍失败时可按确定键重试。

> 后台 BLE 低功耗发现广播（历史版本中的 IPv4 UUID 广播）已停用：`ManagementService.startDiscovery()` 为空实现，当前 Wi-Fi IP 直接在 BLE `pull_config` / `push_config` 响应中返回给手机。

---

## 前台 BLE 同步协议（`BleSyncSession`）

### GATT 服务与特征

- **Service UUID**：`641f2000-cf44-4c44-9121-b0219fd08011`
- **RX Characteristic（手机 → 手台）**：`641f2010-cf44-4c44-9121-b0219fd08011`（`WRITE` / `WRITE_NO_RESPONSE`）
- **TX Characteristic（手台 → 手机）**：`641f2011-cf44-4c44-9121-b0219fd08011`（`NOTIFY`，CCCD `00002902-0000-1000-8000-00805f9b34fb`）
- **ScanResponse 机型广播（Manufacturer Data）**：蓝牙名保持 `NeoTalkie-XXXX`，ScanResponse 附加厂商数据 `companyId = 0xFFFF`（小端 `[0xFF, 0xFF]`），载荷为 `['N', 'T', 0x01, ...ASCII deviceProfile]`（如 `M1`、`S1`），供小程序在未连接前的扫描阶段直接识别机型。

### 分帧格式

单包有效负载长度由连接 MTU 动态决定（`clamp(mtu - 3, 20, 240)`），单条逻辑消息上限为 `256 KiB`。

| 帧类型 | 首字节 | 结构 |
| --- | --- | --- |
| 首帧（`FRAME_HEADER`） | `0x10` | `0x10 \| msgType[1] \| flags[1] \| totalLen[3, 大端] \| payload...` |
| 续帧（`FRAME_CONT`） | `0x11` | `0x11 \| chunkSeq[2, 大端，从 1 递增] \| payload...` |

- `flags & 0x01`（`FLAG_DEFLATE`）表示载荷经过 raw DEFLATE 压缩。
- `msgType`：`0x01`（`MSG_HELLO_REQ`）、`0x02`（`MSG_HELLO_RESP`）、`0x03`（`MSG_REQ`）、`0x04`（`MSG_RESP`）。

### 1-RTT 密钥协商与加密

1. 手机生成临时 X25519 密钥对，发送 `MSG_HELLO_REQ`（32 字节客户端公钥）。
2. 手台计算 `shared = X25519(serverPrivate, clientPublic)`（拒绝全零共享密钥），派生 32 字节会话密钥：
   ```text
   sessionKey = SHA-256("neotalkie-ble-v1" || shared || clientPublic || serverPublic)
   ```
   随后返回 `MSG_HELLO_RESP`（32 字节服务端公钥）。
3. 后续 `MSG_REQ` / `MSG_RESP` 均使用 AES-256-GCM 加密，方向字节区分上下行（手机→手台 `0x01`，手台→手机 `0x02`），配合递增序号生成 nonce；会话关闭后清零密钥材料。

> **安全边界说明**：当前 1-RTT 临时 X25519 握手用于防止被动窃听，但不包含人工确认码或证书身份校验，无法抵御近场主动 BLE 中间人攻击（MITM）。由于 `pull_config` / `push_config` 会传输 Wi-Fi 密码、API Key 与 `lanKey`，请仅在可信的近场环境下打开手台「手机配置」页，并在完成配置后及时退出该页面以关闭 BLE 广播。

### BLE RPC 操作（`BleSyncHandler`）

解密后的请求与响应均为 UTF-8 JSON 对象，通过 `op` 字段区分：

| `op` | 说明 |
| --- | --- |
| `pull_config` | 返回 `device`（`name`、`battery`、`deviceProfile`、`deviceModel`、`serial`、`firmware`）、`wifi`（`ssid`、`connected`、`ip`）、`lanKey`（64 位小写十六进制）及 `talk`（调用 `CompanionProvider` 的 `info`，带 `includeKey: true`，若未安装则 `available: false`）。 |
| `push_config` | 可选携带 `talk`（跳过乐观锁 `version: -1`，静默保存并返回最新配置）与 `wifi`（`ssid`、`password`、`open`、`hidden`），触发后台连接 Wi-Fi 并返回 `lanKey` 与 `wifiStarted`。 |
| `wifi_status` | 返回当前 Wi-Fi 配网状态机状态、已连接 SSID 与 IPv4 地址。 |
| `pull_records` | 支持 `afterId`、`beforeId`、`limit`（1–50，默认 50），分页读取 `RecentTurns`（本地最多保留最近 500 条）。 |

### Wi-Fi 配网约束与恢复策略

- 支持 Android 5.1 上的 WPA/WPA2 个人网络及开放网络（推荐 2.4GHz）；SSID 限制 1–32 字节 UTF-8（不含 `\0`），WPA 密码限制 8–63 个可打印 ASCII 字符，不支持企业 EAP、WPA3-only 或 64 位十六进制 PSK。
- 连接最长等待约 45 秒，要求目标网络关联并取得非零 IPv4 地址且系统配置保存成功。
- 离开配网页、断开 BLE 或配网超时会取消未完成连接；失败或取消时清理本轮新建网络配置、恢复其他网络的自动连接资格并尽力重连原网络。**更新同名已保存网络会替换其原密码**，失败后无法还原 Android 掩码密码。

---

## 后台局域网管理协议（`ManagementService` / `LanHandshake`）

后台管理服务仅在已绑定、屏幕亮起且存在有效 Wi-Fi IPv4 时监听 TCP `38672`（仅绑定当前 Wi-Fi IPv4 地址）。断网、换址或息屏时立即关闭监听并销毁会话。

握手通过三个 HTTP POST 完成，所有握手值均为小写十六进制，手机随机数和手台随机数各 32 字节。HMAC-SHA256 密钥为 BLE 同步建立的 32 字节绑定凭证（`lanKey`），输入为 ASCII 文本 `lan-v1/<role>/<clientNonce>/<radioNonce>`：

| 路径 | 请求与结果 |
| --- | --- |
| `/hello` | 手机提交 32 字节随机挑战；手台返回自己的 32 字节随机数、空格与 `role=radio` 的 HMAC 证明。 |
| `/session` | 手机核验手台后提交 `role=phone` 的证明。手台校验通过后消费一次性挑战，将 `role=session` 的 HMAC 输出作为 AES-256-GCM 会话密钥。挑战有效期 30 秒，管理会话空闲 5 分钟自动过期。 |
| `/manage` | 使用递增序号及请求/响应独立的 GCM nonce 传输加密 JSON（`app`、`api`、`op`、`data`）。设备信息路由为 `device/info`，对讲路由为 `com.neotalkie.talk`（API v1，支持 `info`、`save`、`records`）。 |

- 局域网 `save` 操作携带 `version` 做乐观锁并发校验；冲突时客户端应重新读取并核对后提交。
- 对讲配置的每个频道返回 `replySeconds`（30、60 或 120 秒，默认 30 秒）；问答记录可携带 `topic` 字段（未生成或旧记录可为空）。

---

## 验证边界与历史兼容说明

- 离线单元测试（`BleSyncSessionTest`、`LanHandshakeTest`、`ManagementEndpointTest` 等）覆盖 X25519 密钥协商、分帧重组、DEFLATE 压缩、AES-256-GCM 双向加解密、局域网双向 HMAC 认证与过期淘汰，不依赖真实硬件或外部网络。
- 仓库中仍保留早期 0.1.2 / 0.2.1 的 `BleProbeProtocol.java` 与 `WifiProvisionSession.java` 用于单元测试及 `Credentials` 数据结构复用，但 `BleSetupActivity` 运行时已不再启用旧特征 `641f2001`/`641f2002` 或前台临时端口 TCP `38671`。
