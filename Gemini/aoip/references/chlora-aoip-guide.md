# Chlora AoIP 工程导览地图

> **核验日期：`2026-12-13`** ｜ 本文档面向在 Chlora 仓库内快速定位、开发、验证与排障 5 大 AoIP 协议栈（AES67/ST 2110/RAVENNA、AMWA NMOS、AVB/Milan、VBAN、WebRTC WHIP/WHEP）及共享时钟/音频桥接层的工程师。所有路径均为仓库相对路径。

---

## 1. 模块边界与核心文件地图

| 模块路径 | 职责边界 | 关键核心文件 |
|---|---|---|
| `network-audio/common/` | 跨协议基础设施：权威主时钟总线、Kaiser-Sinc ASRC、无锁环形缓冲、极简 HTTP Server/Client、mDNS 服务 | `include/chlora_net/MasterClockBus.h`、`KaiserSincAsrc.h`、`LockFreeAudioRing.h`、`src/HttpMiniServer.cpp`、`src/HttpMiniClient.cpp`、`src/MdnsService.cpp` |
| `network-audio/aes67-core/` | 零外部依赖纯 C++20 AES67 / RAVENNA / ST 2110-30/-31 / ST 2022-7 / ST 2059-2 引擎 + 独立 CLI | `include/chlora_aes67/{Aes67Engine,PtpEngine,RtpAudio,SdpDiscovery,Types,UdpSocket}.h`、`src/{Aes67Engine,PtpEngine,RtpAudio,SdpDiscovery,UdpSocket}.cpp`、`tools/chlora_aes67_cli.cpp` |
| `network-audio/aes67-host/` | Host 宿主侧 AES67 桥接封装与 macOS mDNS 发现集成 | `ChloraAes67.h`、`ChloraAes67Mdns.h`、`ChloraAes67Mdns.mm` |
| `network-audio/nmos-core/` | AMWA NMOS IS-04 v1.3 / IS-05 v1.1 / IS-08 v1.0 节点、Registry 客户端、JSON/SDP 校验与通道映射 | `include/chlora_nmos/{NmosNode,NmosTypes,NmosChannelMap,NmosIdentity,NmosTransportBridge}.h`、`src/{NmosNode,NmosJson,NmosRegistryClient,NmosChannelMap}.cpp` |
| `network-audio/avb/` | macOS CoreAudio AVB / IEEE 1722.1 ATDECC / Avnu Milan 实体发现、ACMP 路由、时钟控制器与代理后端 | `ChloraCoreAudioAvb.h`、`ChloraCoreAudioAvbAtdecc.{h,mm}`、`AvbAtdecc{WireCodec,AemDescriptors,AcmpRouting,ClockController,EntityBridge,WatchdogAndRelay}.inc`、`ChloraRouteProxyAvbBackend.h` |
| `network-audio/vban-core/` | VBAN 1.0 Rev 13 协议编解码、抖动缓冲、ASRC 与引擎 | `include/chlora_vban/{VbanProtocol,VbanEngine,VbanJitterBuffer,VbanRingBuffer,VbanSocket,VbanAsrc,VbanBackend}.h`、`src/*.cpp` |
| `network-audio/webrtc-core/` | WebRTC WHIP (RFC 9725) / WHEP (draft-05) / Opus (RFC 7587) 会话与本地 Listener HTTP 服务 | `include/chlora_webrtc/{WebRtcAudioSession,WebRtcBackend,WhipWhepClient,LocalListenerServer,OpusAudioCodec,Types}.h`、`src/*.cpp` |
| `audio-bridge/device-io/DeviceIoController.h` | 多协议统一 I/O 编排、主时钟同步、ASRC Hub、`evaluateSameClockDomainBypass` 门控与 RT 自愈状态机 | `audio-bridge/device-io/DeviceIoController.h`、`audio-bridge/device-io/tests/ChloraAsrcHubVerify.cpp` |
| `audio-bridge/chlora-audio-bridge/` | macOS `Chlora Audio Bridge.driver` CoreAudio HAL 驱动与 `'clfd'` 外部时钟驯服数学核心 | `ChloraAudioBridge.cpp`、`ChloraAudioBridgeABI.h`、`ChloraBridgeClockMath.h`、`ChloraAudioBridgeClockVerify.cpp` |
| `audio-bridge/route-service/ChloraRouteService.cpp` | 独立多 Patchbay 路由守护服务、IPC 控制面命令分发（含 `aoipRecover` 与网络音频控制）、系统休眠唤醒恢复 | `audio-bridge/route-service/ChloraRouteService.cpp` |

---

## 2. 协议覆盖与互操作契约矩阵

| 协议栈 | 覆盖标准 / 版本 | 关键互操作契约与硬边界 |
|---|---|---|
| **AES67 / ST 2110 / RAVENNA** | AES67、RAVENNA (SAP/mDNS/RTSP)、SMPTE ST 2110-30/-31、ST 2022-7、ST 2059-2 | 1. **SDP 多 `a=group:DUP`**：仅同组主/次 `m=audio` 绑定为 ST 2022-7 备腿，且严格校验 `a=rtpmap` 编码/采样率/通道一致；单播 `c=IN IP4` 不拼 `/ttl`；ST 2110 不输出遗留 `a=clock-domain:PTPv2`，未锁定时输出 `a=ts-refclk:localmac=...`。<br>2. **奇数 RTP 端口**：`parseSdp()` 与 `TxStreamConfig`/`RxStreamConfig::allowOddRtpPort` 默认 `true`（兼容无 RTCP 广电设备），显式 `false` 恢复 RFC 3550 偶数校验。<br>3. **ST 2110-30/-31 级别**：`St2110_31` Level B 上限 8ch（48k/125µs）、Level BX 上限 4ch（96k/125µs），强制偶数通道，支持 `80 µs`（`0.08 ms`）与 `a=ptime:0.12`；禁止 `St2110_30` `L16/96kHz`；AM824 TX 锚定 `rtpTimestamp % 192` 并提供零分配 CS CRC-8 校验。<br>4. **ST 2022-7 冗余**：支持 `TxStreamConfig::sourceBindIp`/`sourceBindPort` 显式源绑定；主腿冷启动失败时允许备腿降级运行；RX 环自动扩容至 `>= 150 ms`（覆盖 Class B 50ms / Class C 150ms）。<br>5. **ST 2059-2 PTP**：Management SM TLV 设置 `startingBoundaryHops = 16` / `boundaryHops = 16` 允许穿越 BC，且不覆写 Announce `leapSecondPending`。 |
| **AMWA NMOS** | IS-04 v1.3、IS-05 v1.1、IS-08 v1.0 | 1. **HTTP/CORS 合规**：`allowedCorsOrigin` 默认 `"*"`（显式 `""` 回退 same-origin）；全部 GET 端点支持 `HEAD`；`OPTIONS` 返 `204`；`405` 自动附加 RFC 7231 `Allow` 头。<br>2. **IS-04 Schema**：填充真实 NIC MAC；`source.channels[].symbol` >8ch 用 `U09..U64`（>64ch 用 `NSC065..NSC128`）；无有效 LLDP 邻居时省略 `attached_network_device`；`controls[].href` 带尾斜杠 `/`；mDNS Registry 允许合规企业 FQDN 并阻断 SSRF。<br>3. **IS-05 Connection**：端口范围 `1..65535`（放行奇数端口）；拒收空 `transport_params: []` 返 `400`；多媒段 SDP 提取音频段；无有效流时 `GET /transportfile` 返 `404`；支持 ST 2022-7 仅备腿启用。<br>4. **IS-08 Channel Mapping**：`GET /inputs/{id}` 与 `GET /outputs/{id}` 返回子资源目录数组，完整对象保留在 `GET /io`。 |
| **AVB / Milan** | IEEE 802.1AS、1722 (AAF/CRF/AM824)、1722.1 ATDECC、Avnu Milan | 1. **AAF 弹性通道与高通道**：支持 `up_to` (`ut=1`, bit 52) 弹性通道匹配与 `nsr=0xA` (24 kHz)；单流上限 64ch（解除 8ch 静默截断）；未知 AVTP subtype (`>=0x08`) 不误判为音频流。<br>2. **锁与重试**：`ScopedAemEntityLock` 仅在收到 `NOT_IMPLEMENTED`/`NOT_SUPPORTED` 时无锁回退，超时/丢包一律失败；`IN_PROGRESS (9)` 有界退避重试（最多 4 次）。<br>3. **消除单设备假设**：动态使用 `currentConfiguration`、枚举全部 `AVB_INTERFACE`（选 `asCapable`+有效 GM 口）与 `CLOCK_DOMAIN`（上限 64）；保留 `GET_MEDIA_CLOCK_REFERENCE_INFO` `+6=defaultMcrPrio, +7=userMcrPrio` 字节序。<br>4. **ACMP / CRF / macOS**：Milan Listener 置 `FAST_CONNECT`、Class B 置 `CLASS_B`；建链前按 `supportsCrf`/`supportsAm824` 协商格式；兼容 macOS `avbdeviced` MVU 错标 `VendorUniqueCommand` 响应。 |
| **VBAN** | VBAN 1.0 Rev 13 | 1. **严格报头校验**：采样率表收紧为官方 21 项 `0..20`（`6000..705600` Hz，拒收非标索引 21）；校验 `(formatBit & 0x08) == 0`、`VBAN_DATA_MAX_SIZE = 1436`、`nbs <= 256`。<br>2. **Service 边界**：自定义 224B 遥测隔离至 `VbanServiceType::ChloraTelemetry (240)`，不再误解 `VBAN_SERVICE_RTPACKET (33)`；`RtPacketRegister (34)` 回应 `format_nbc=34 / format_bit=0`。<br>3. **共存与抗抖动**：非 0 端口默认开启 `SO_REUSEPORT`（与 Voicemeeter/Receptor 同机共存）；按 `(senderIp, streamName)` 锁存源端（2s 超时释放）；`VbanJitterBuffer` 支持采样率与同率通道数热切换（`discardUpTo` 防误删新包）及 TX 欠载平滑淡出。 |
| **WebRTC** | WHIP (RFC 9725)、WHEP (draft-05)、Opus (RFC 7587) | 1. **RTCP 与 WHEP Server-Offer**：挂载标准 `RtcpSrReporter` 与 `ChloraRtcpReceivingSession`（自动回 RR + 丢包/RTT 遥测）；支持空 `POST` 触发 WHEP Server-Offer（`201`/`406` + `PATCH application/sdp`）。<br>2. **HTTP / Trickle-ICE / 安全重定向**：Trickle-ICE 片段合规输出 `m=audio 9 UDP/TLS/RTP/SAVPF <pt>` 并追踪轮转 `ETag`；跨源 `Location` 自动剥离 `Authorization: Bearer`，拒绝 `https->http` 降级；`LocalListenerServer` 默认开放 CORS 与 `Expose-Headers`。<br>3. **Opus 与抗抖动**：默认 `minptime=10`/`a=ptime:10`/`useinbandfec=1`/`usedtx=0`；启用 `enableIceTcp`；`RtpReorderBuffer` 64 槽；ICE `Disconnected` 容忍 ~5s；4 线程并发重连池。 |

---

## 3. 时钟仲裁与自愈核心不变量

开发或修改任何 AoIP 路径时，以下 4 条时钟与实时安全不变量不得破坏：

1. **`MasterClockBus` 权威仲裁（`network-audio/common/include/chlora_net/MasterClockBus.h`）**
   - 固定 4 槽：`Internal (0)`、`CoreAudioHardware (1)`、`AvbHardware (2)`、`PtpNetwork (3)`；策略枚举为 `AutoHardwareFirst` / `PreferPtpNetwork` / `PreferLocalHardware` / `InternalOnly`。
   - 频偏平滑斜率限速 **`<= 2.0 ppm/s`**（`slewActive` 期间严禁提前激活零 ASRC 直通）；采样率热切换（如 `48k -> 96k`）时保持当前硬件/AVB 权威（`Locked`/`Holdover`），**不得静默回落至 `Internal`**；系统休眠唤醒（`resetOnWake`）立即作废旧 holdover/provider 状态。
2. **`Chlora Audio Bridge` HAL `'clfd'` 驯服与 `evaluateSameClockDomainBypass` 门控**
   - `Chlora Audio Bridge.driver` 暴露属性 `kPropClockDisciplinePpm ('clfd')`（定义于 `audio-bridge/chlora-audio-bridge/ChloraAudioBridgeABI.h`），将 `MasterClockBus` 权威频偏写入虚拟驱动时钟模型（由 `ChloraBridgeClockMath.h` 计算零相位跳变的时间戳斜率）。
   - `DeviceIoController::evaluateSameClockDomainBypass(...)` 是**唯一**决定辅流（AES67 / BridgeHal Aux 等）能否绕过 ASRC（`srcBypassReason = "exact-sync"`）的门控函数：当 `MasterClockBus` 仍在 slew、HAL 频偏滞后/未收敛、或主辅时钟域不匹配时，必须强制保持 ASRC 接管，严禁误开直通。
3. **RT 单写者 `Aes67BypassAutoHealState` 自愈回切（`audio-bridge/device-io/DeviceIoController.h`）**
   - 音频实时回调独占更新 `aes67TxAutoHeal_` / `aes67RxAutoHeal_`（零锁、零堆分配）：
     - 异常积分触发阈值：`kRxAnomalyTriggerScore = 12`、`kTxAnomalyTriggerScore = 24`（上限 `36`；普通异常 `+3`，TX 严重短写 `+12`）。
     - 触发后立即回退至 ASRC 保护，进入指数退避冷却（`kBaseCooldownSec = 10s` 至 `kMaxCooldownSec = 160s`；60s 窗口内 `>= 3` 次振荡锁定冷却）。
     - 仅当冷却结束且缓冲水位连续 **`5.0 s`** 稳定在中心容差 `<= 192` 帧内，才允许无爆音回切至 `exact-sync` 直通。
4. **无旧工程兼容保护分支**
   - 任何协议行为、控制律或参数更新均直接替换旧逻辑，同时作用于已加载与新建节点，不保留 legacy 兼容分支。

---

## 4. 零 JUCE 快速构建与 CTest 验证通道

所有并行构建与测试必须经由 `tools/mc_build_lane.py` 在独立 build lane 执行（严禁日常编译/测试直接占用共享 `build-juce`）：

```bash
# 通用模板（以具体子模块目录为 -S，独立 lane 目录为 -B）
python3 tools/mc_build_lane.py run --lane <lane-id> --build-dir <build-dir> -- \
  cmake -S <module-source-dir> -B <build-dir> -DCMAKE_BUILD_TYPE=Release
python3 tools/mc_build_lane.py run --lane <lane-id> --build-dir <build-dir> -- \
  cmake --build <build-dir> --parallel
python3 tools/mc_build_lane.py run --lane <lane-id> --build-dir <build-dir> -- \
  ctest --test-dir <build-dir> --output-on-failure
```

### 各协议栈独立通道与 CTest 目标速查

| 协议 / 层 | 建议 Lane & Build Dir | 独立 CMake 源码目录（`-S`） | CTest 测试目标名 |
|---|---|---|---|
| **Common / MasterClockBus** | `aoip-common` / `build-lane-aoip-common` | `network-audio/common` | `chlora_net_common_verify`、`chlora_master_clock_bus_verify`、`chlora_resampler_exact_sync_verify` |
| **AES67 / ST 2110 / PTP** | `aoip-aes67` / `build-lane-aoip-aes67` | `network-audio/aes67-core` | `chlora_aes67_ptp_verify`、`chlora_aes67_rtp_verify`、`chlora_aes67_discovery_verify`、`chlora_aes67_socket_verify`、`chlora_aes67_e2e_loopback_verify`、`chlora_aes67_multinic_redundancy_verify`、`chlora_aes67_virtual_device_64x64_verify`、`chlora_aes67_st2110_ravenna_verify`、`chlora_aes67_jitter_benchmark`、`chlora_aes67_hw_interop_simulator_verify`（附 CLI 目标 `chlora_aes67_cli`） |
| **NMOS (IS-04/05/08)** | `aoip-nmos` / `build-lane-aoip-nmos` | `network-audio/nmos-core` | `nmos_core_verify` |
| **VBAN (Rev 13)** | `aoip-vban` / `build-lane-aoip-vban` | `network-audio/vban-core` | `vban_codec_verify`、`vban_loopback_verify` |
| **WebRTC (WHIP/WHEP)** | `aoip-webrtc` / `build-lane-aoip-webrtc` | `network-audio/webrtc-core` | `chlora_webrtc_core_verify` |
| **AVB / Milan** | 根 CMake 独立 lane（如 `build-lane-aoip-avb`） | 仓库根目录 `.`（带 `zero-juce` 标签） | `chlora_avb_clock_receipt`、`chlora_avb_clock_proxy`、`chlora_avb_stale_recovery`、`chlora_route_avb_lazy_bind_verify` |
| **DeviceIo & HAL 时钟** | 根 CMake 独立 lane / `audio-bridge/chlora-audio-bridge` | 仓库根目录 `.` / `audio-bridge/chlora-audio-bridge` | `chlora_aes67_device_io_verify`、`chlora_audio_bridge_clock_verify`（以及 `audio-bridge/device-io/tests/ChloraAsrcHubVerify.cpp`） |

---

## 5. 实时运行态只读诊断与恢复入口

在实机联调运行中的 Chlora / `ChloraRouteService` 时，优先通过原生 `chlora` CLI（或等价 MCP 工具）读取遥测与触发恢复，避免盲改配置：

| 入口 | 用途与关键观测字段 |
|---|---|
| `chlora state` | **首选只读快照**：检查 `deviceIo.masterClock`（权威源 `authority`、策略 `policy`、锁定状态 `lockState`、频偏与 slew 状态）以及 `deviceIo.auxStreamHealth[].srcBypassReason`（直通锁定时为 `"exact-sync"`，若降级为 ASRC 可直接定位原因）。 |
| `chlora avb-control` / `aes67-control` / `nmos-control` / `vban-control` / `webrtc-control` | 各协议栈只读状态查询与流/路由控制（对应 `control/catalog/commands.v1.json` 中的 `network.*_control` 命令族）。 |
| `aoipRecover`（`ChloraRouteService` IPC 命令） | 当系统休眠唤醒、网卡热插拔或链路抖动导致 PTP/NMOS/VBAN/AVB 状态陈旧时，调用 `DeviceIoController::handleSystemWakeOrLinkChange()`，刷新设备与 AVB 快照缓存、重同步跨 runtime AES67 偏好并返回最新 `aes67`、`masterClock` 与 `deviceIo` 状态。 |
| `chlora_aes67_cli` | 脱离宿主独立抓测 PTP 锁定、SAP/mDNS 发现、SDP 解析与环回流（位于 `network-audio/aes67-core/tools/chlora_aes67_cli.cpp`）。 |
