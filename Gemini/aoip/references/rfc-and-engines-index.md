# AoIP 核心开发者 RFC、高性能开源引擎与跨厂商控制套件索引

- **适用范围**：AoIP 底层协议开发所需的 30 项 IETF RFC 精确索引、高性能开源引擎/库/SDK（DPDK / 共享内存 / GStreamer / FFmpeg / Rust / SIP & WAN），以及跨厂商网络路由、时钟监控与抓包诊断软件套件。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓确认返回 HTTP 200 的官方 RFC、仓库、手册与产品页面；对返回 HTTP 403 或登录重定向的受限页面如实标注，不编造失效 URL。

---

## 一、AoIP 核心开发者 IETF RFC 索引表

### 1. 核心 RTP/RTCP、Profile 与扩展

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 3550** | *RTP: A Transport Protocol for Real-Time Applications* | 12 字节 RTP 头部、SSRC、序号/时间戳回绕与 RTCP SR/RR 抖动丢包统计（AES67 / ST 2110-30 / RAVENNA 基础） | [rfc3550](https://datatracker.ietf.org/doc/html/rfc3550) |
| **RFC 3551** | *RTP Profile for Audio and Video Conferences with Minimal Control* | 定义 `RTP/AVP` Profile、静态 PT 10/11（L16 44.1 kHz）及动态 `L16`/`L24` 编码名 | [rfc3551](https://datatracker.ietf.org/doc/html/rfc3551) |
| **RFC 4585** | *Extended RTP Profile for Real-time Transport Control Protocol (RTCP)-Based Feedback (RTP/AVPF)* | 启用即时反馈（`NACK` / `PLI`），用于 WebRTC 与低延迟 WAN 恢复；AES67 使用 `RTP/AVP`（非 AVPF） | [rfc4585](https://datatracker.ietf.org/doc/html/rfc4585) |
| **RFC 5761** | *Multiplexing RTP Data and Control Packets on a Single Port* | `a=rtcp-mux` 将 RTP 与 RTCP 复用到单 UDP 端口（WebRTC/WHIP 必选，按 PT 64–95 区分） | [rfc5761](https://datatracker.ietf.org/doc/html/rfc5761) |
| **RFC 8285** | *A General Mechanism for RTP Header Extensions* | 单字节/两字节 `a=extmap` 头部扩展（如 `ssrc-audio-level`、`abs-send-time`），用于 WebRTC 与 ST 2110 元数据 | [rfc8285](https://datatracker.ietf.org/doc/html/rfc8285) |

### 2. 线性 PCM 与 Opus 编码/封装

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 3190** | *RTP Payload Format for 12-bit DAT Audio and 20- and 24-bit Linear Sampled Audio* | 大端紧凑打包 24-bit 线性 PCM（`L24`）字节序与声道交织，AES67 / RAVENNA / ST 2110-30 通用 | [rfc3190](https://datatracker.ietf.org/doc/html/rfc3190) |
| **RFC 6716** | *Definition of the Opus Audio Codec* | SILK+CELT 混合编码标准（48 kHz 内部时钟，2.5–60 ms 帧），用于 WAN AoIP、EBU N/ACIP 与 WebRTC | [rfc6716](https://datatracker.ietf.org/doc/html/rfc6716) |
| **RFC 7587** | *RTP Payload Format for the Opus Speech and Audio Codec* | 定义 `opus/48000/2` 及 `a=fmtp`（`minptime`、`useinbandfec`、`stereo`、`sprop-stereo`）RTP 映射 | [rfc7587](https://datatracker.ietf.org/doc/html/rfc7587) |
| **RFC 7845** | *Ogg Encapsulation for the Opus Audio Codec* | `.opus` Ogg 容器（`OpusHead`/`OpusTags`），用于 AoIP 录播、Icecast 流与测试激励文件 | [rfc7845](https://datatracker.ietf.org/doc/html/rfc7845) |

### 3. 会话描述、通告与信令控制

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 4566** | *SDP: Session Description Protocol* | 基础 SDP 语法（`v=`、`o=`、`s=`、`c=`、`m=audio`、`a=rtpmap`、`a=ptime`），AES67-2013/2018 与 NMOS IS-05 规范引用 | [rfc4566](https://datatracker.ietf.org/doc/html/rfc4566) |
| **RFC 8866** | *SDP: Session Description Protocol* | 替代 RFC 4566；澄清 ABNF、IPv6/多播 TTL 语法及媒体级属性解析规则 | [rfc8866](https://datatracker.ietf.org/doc/html/rfc8866) |
| **RFC 2974** | *Session Announcement Protocol* | UDP 组播 SDP 通告（标准 `224.2.127.254:9875`，Dante/AES67 常用 `239.255.255.255:9875`） | [rfc2974](https://datatracker.ietf.org/doc/html/rfc2974) |
| **RFC 2326** | *Real Time Streaming Protocol (RTSP)* | RTSP 1.0（`DESCRIBE`/`SETUP`/`PLAY`/`TEARDOWN`），RAVENNA 与 AES67 设备拉取 SDP 及控制流主力协议 | [rfc2326](https://datatracker.ietf.org/doc/html/rfc2326) |
| **RFC 7826** | *Real-Time Streaming Protocol Version 2.0* | RTSP 2.0（替代 RFC 2326，支持管线化与 IPv6/NAT，硬件生态仍多实现 1.0） | [rfc7826](https://datatracker.ietf.org/doc/html/rfc7826) |
| **RFC 3261** | *SIP: Session Initiation Protocol* | 呼叫信令控制面（`INVITE`/`ACK`/`BYE` + SDP Offer/Answer），EBU Tech 3326 (N/ACIP) 广电编解码器强制标准 | [rfc3261](https://datatracker.ietf.org/doc/html/rfc3261) |

### 4. 发现、组播、双网冗余与时钟信令

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 6762** | *Multicast DNS* | `224.0.0.251:5353`（`FF02::FB`）无中心 `.local` 主机名解析（RAVENNA、Dante、NMOS） | [rfc6762](https://datatracker.ietf.org/doc/html/rfc6762) |
| **RFC 6763** | *DNS-Based Service Discovery* | PTR/SRV/TXT 服务浏览（`_raop._tcp`、`_ravenna._tcp`、`_nmos-node._tcp`、`_netaudio-arc._udp`） | [rfc6763](https://datatracker.ietf.org/doc/html/rfc6763) |
| **RFC 3376** | *Internet Group Management Protocol, Version 3* | 主机向路由器通告 `INCLUDE`/`EXCLUDE` 源列表，支撑 SSM 加组与交换机 IGMP Snooping | [rfc3376](https://datatracker.ietf.org/doc/html/rfc3376) |
| **RFC 4604** | *Using Internet Group Management Protocol Version 3 (IGMPv3) and Multicast Listener Discovery Protocol Version 2 (MLDv2) for Source-Specific Multicast* | 定义 `232.0.0.0/8`（IPv4）/ `FF3x::/32`（IPv6）`(S,G)` SSM 语义，避免大型 AoIP 网泛洪 | [rfc4604](https://datatracker.ietf.org/doc/html/rfc4604) |
| **RFC 4570** | *Session Description Protocol (SDP) Source Filters* | `a=source-filter: incl IN IP4 <mcast> <src>` 指示接收端通过 IGMPv3 SSM 仅接收指定源 | [rfc4570](https://datatracker.ietf.org/doc/html/rfc4570) |
| **RFC 7104** | *Duplication Grouping Semantics in the Session Description Protocol* | `a=group:DUP` 分组语义，用于无感双路径 RTP 冗余（SMPTE ST 2022-7 / Dante Redundant / RAVENNA Seamless） | [rfc7104](https://datatracker.ietf.org/doc/html/rfc7104) |
| **RFC 7273** | *RTP Clock Source Signalling* | `a=ts-refclk:ptp=IEEE1588-2008:<gm-id>:<domain>` 与 `a=mediaclk:direct=0` 绑定 RTP 与 PTPv2 | [rfc7273](https://datatracker.ietf.org/doc/html/rfc7273) |

### 5. 安全、前向纠错 (FEC) 与 WebRTC

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 3711** | *The Secure Real-time Transport Protocol (SRTP)* | AES-CM/GCM 加密与 HMAC-SHA1/AEAD 认证，用于 WebRTC 及安全广域网 AoIP | [rfc3711](https://datatracker.ietf.org/doc/html/rfc3711) |
| **RFC 5764** | *Datagram Transport Layer Security (DTLS) Extension to Establish Keys for the Secure Real-time Transport Protocol (SRTP)* | `DTLS-SRTP`（`use_srtp` 扩展与 `a=fingerprint`）点对点带内密钥协商 | [rfc5764](https://datatracker.ietf.org/doc/html/rfc5764) |
| **RFC 6816** | *Simple Low-Density Parity Check (LDPC) Staircase Forward Error Correction (FEC) Scheme for FECFRAME* | 面向 FECFRAME 的 LDPC-Staircase 丢包恢复方案（用于 Roc Toolkit 等高丢包/单向链路） | [rfc6816](https://datatracker.ietf.org/doc/html/rfc6816) |
| **RFC 8829** | *JavaScript Session Establishment Protocol (JSEP)* | WebRTC 规范 SDP Offer/Answer 状态机（`RTCPeerConnection`、Bundle、rtcp-mux、ICE） | [rfc8829](https://datatracker.ietf.org/doc/html/rfc8829) |
| **RFC 8840** | *A Session Initiation Protocol (SIP) Usage for Incremental Provisioning of Candidates for the Interactive Connectivity Establishment (Trickle ICE)* | 基于 SIP INFO 的增量 ICE 候选地址信令（Trickle ICE，区别于 WebRTC JSEP RFC 8829） | [rfc8840](https://datatracker.ietf.org/doc/html/rfc8840) |
| **RFC 9725** | *WebRTC-HTTP Ingestion Protocol (WHIP)* | 单次 HTTP `POST` 交互 SDP + `Link: rel="ice-server"` 的低延迟 WebRTC 推流标准 | [rfc9725](https://datatracker.ietf.org/doc/html/rfc9725) |

### 6. QoS 与 DiffServ

| RFC | 精确核验标题 | 开发者工程用途 | 官方直链 (HTTP 200) |
|---|---|---|---|
| **RFC 2474** | *Definition of the Differentiated Services Field (DS Field) in the IPv4 and IPv6 Headers* | 定义 IPv4 TOS / IPv6 Traffic Class 中 6-bit DSCP 字段，用于交换机队列优先级调度 | [rfc2474](https://datatracker.ietf.org/doc/html/rfc2474) |
| **RFC 4594** | *Configuration Guidelines for DiffServ Service Classes* | 指导服务类队列映射：`EF` (DSCP 46)、`CS4` (32) / `AF41` (34)、`CS6` (48)（AES67/Dante QoS 规划依据） | [rfc4594](https://datatracker.ietf.org/doc/html/rfc4594) |

---

## 二、高性能开源 AoIP 引擎、库与 SDK 导览

| 领域 | 项目 / Crate | 开源协议 | AoIP 与传输核心能力 | 官方仓库 / 文档 (HTTP 200) |
|---|---|---|---|---|
| **DPDK ST 2110** | Intel MTL (`OpenVisualCloud/Media-Transport-Library`) | BSD-3-Clause（eBPF/XDP 辅助代码为双协议 BSD/GPL） | ST 2110-30 (PCM)、-31 (AES3)、-10/-20/-21/-22/-40、ST 2022-7；支持 DPDK PMD、`AF_XDP` 与内核 Socket 后端 | [OpenVisualCloud/Media-Transport-Library](https://github.com/OpenVisualCloud/Media-Transport-Library) |
| **EBU DMF** | MXL (`dmf-mxl/mxl`) | Apache-2.0（LF / EBU / NABA） | 零拷贝共享内存媒体交换层（C++ 核心 + C API & Rust 绑定）；Flow API (SHM) 与 Fabric API；支持 Float32 音频、V210 视频、ANC | [dmf-mxl/mxl](https://github.com/dmf-mxl/mxl) |
| **GStreamer (Rust)** | `gst-plugins-rs` | 按 Crate 区分（`rswebrtc` / `whipsink` / `whepsrc` 为 MPL-2.0；其余多为 MIT OR Apache-2.0） | Rust 插件集：`whipsink` (WHIP)、`whepsrc`/`whepclientsrc` (WHEP)、`webrtcsink`、`rtspsrc2` | [gst-plugins-rs](https://gitlab.freedesktop.org/gstreamer/gst-plugins-rs)、[rswebrtc 文档](https://gstreamer.freedesktop.org/documentation/rswebrtc/index.html) |
| **GStreamer (RTP/PTP)** | `rtpL24pay` / `rtpjitterbuffer` / `GstPtpClock` | LGPL-2.1+ | `rtpL24pay`（RFC 3190 L24 打包）、`rtpjitterbuffer`（抖动平滑/乱序/PLC）；`GstPtpClock` 经 `gst-ptp-helper` 同步 IEEE 1588-2008 PTP 从时钟 | [rtpL24pay](https://gstreamer.freedesktop.org/documentation/rtp/rtpL24pay.html)、[rtpjitterbuffer](https://gstreamer.freedesktop.org/documentation/rtpmanager/rtpjitterbuffer.html)、[GstPtpClock](https://gstreamer.freedesktop.org/documentation/net/gstptpclock.html) |
| **FFmpeg** | FFmpeg Protocols & Formats | LGPL-2.1+ 默认（`--enable-gpl` 转为 GPL-2.0+） | 原生 `-f rtp` + SDP 与 `pcm_s24be`（RFC 3190 `L24`）；兼容 LGPL 启用 `--enable-libsrt`、`--enable-librist`、`--enable-libopus` | [FFmpeg Protocols](https://ffmpeg.org/ffmpeg-protocols.html)、[FFmpeg Formats](https://ffmpeg.org/ffmpeg-formats.html) |
| **Rust PTP** | `pendulum-project/statime` | MIT OR Apache-2.0 | IEEE 1588-2019 (PTPv2.1) OC 与 BC 构建模块（Master/Slave），`no_std` 零分配核心 + `statime-linux` 守护进程 | [pendulum-project/statime](https://github.com/pendulum-project/statime) |
| **Rust WebRTC** | `webrtc-rs/webrtc` & `algesten/str0m` | MIT OR Apache-2.0 | `webrtc-rs`：纯 Rust 异步（Tokio）全栈；`str0m`：Sans-I/O 状态机（无内部线程/Socket），帧级 Opus/G.722 + ICE/DTLS/SRTP/RTP/RTCP | [webrtc-rs/webrtc](https://github.com/webrtc-rs/webrtc)、[algesten/str0m](https://github.com/algesten/str0m) |
| **Rust AVTP** | `open1722` / `COVESA/Open1722` | 封装 MIT OR Apache-2.0；C 库 `open1722-sys` BSD-3-Clause | IEEE 1722 AVTP PDU 解析与构造器（AAF、CRF、CVF、ACF） | [docs.rs/open1722](https://docs.rs/open1722)、[COVESA/Open1722](https://github.com/COVESA/Open1722) |
| **Rust 无锁队列** | `rtrb` & `ringbuf` | MIT OR Apache-2.0 | `rtrb`（Wait-free）与 `ringbuf`（Lock-free `no_std`/const-generic）实时音频 SPSC 环形缓冲 | [rtrb](https://github.com/mgeier/rtrb) ([docs.rs](https://docs.rs/rtrb))、[ringbuf](https://github.com/agerasev/ringbuf) ([docs.rs](https://docs.rs/ringbuf)) |
| **SIP / N/ACIP** | `pjsip/pjproject`、`signalwire/freeswitch`、`baresip/baresip` | `pjproject` GPL-2.0+/商业；`freeswitch` MPL-1.1；`baresip` BSD-3-Clause | `baresip` 内置 EBU N/ACIP Tech 3326（`ebuacip` 模块，支持 L16/L24/G.722/Opus/AAC 及 4 ms 等可调 `ptime` 防分片）；`pjproject`/`freeswitch` 提供完整 SIP/RTP/ICE | [pjproject](https://github.com/pjsip/pjproject)、[freeswitch](https://github.com/signalwire/freeswitch)、[baresip](https://github.com/baresip/baresip) |
| **WAN 可靠传输** | `Haivision/srt` & VideoLAN `librist` | `srt` MPL-2.0；`librist` BSD-2-Clause | `srt`（低延迟 AES 加密 ARQ）；`librist`（VSF TR-06-1 Simple 与 TR-06-2 Main PSK 加密） | [Haivision/srt](https://github.com/Haivision/srt)、[VideoLAN librist](https://code.videolan.org/rist/librist) |

---

## 三、跨厂商 AoIP 控制、路由与网络诊断软件套件

| 软件 / 套件 | 维护方 | 核心能力与协议定位 | 平台与获取门槛 | 官方入口 / 仓库 (HTTP 200) |
|---|---|---|---|---|
| **LA Network Manager** | L-Acoustics | 功放控制（LA4X/LA12X/LA7.16）、P1 处理、M1 调音与固件管理（Milan/AVB、L-Net） | macOS / Win；免费下载（需填表/登录） | [LA Network Manager](https://www.l-acoustics.com/products/network-manager/) |
| **Milan Manager** | L-Acoustics & d&b | 跨品牌 Milan-AVB（IEEE 802.1AS / 1722 / 1722.1）通用发现、流绑定与健康监控 | macOS / Win；免费公开下载 | [milanmanager.com](https://milanmanager.com/) |
| **Nebra & Compass** | Meyer Sound | **Nebra**：一体化控制、遥测与 Milan AVB 路由；**Compass**：GALAXY/CAL 传统控制 | macOS / Win 11；免费下载 | [Nebra](https://software.meyersound.com/nebra)、[Compass](https://software.meyersound.com/compass) |
| **R1** | d&b audiotechnik | 功放、DS100/DS100M 与 Milan 设备拓扑控制及调校（OCA/AES70、Milan/AVB） | macOS / Win；免费 *My d&b* 账号下载 | [d&b R1](https://www.dbaudio.com/global/en/products/software/r1/) |
| **Universal Control** | PreSonus | StudioLive Series III 等驱动、固件升级与 AVB/Milan 路由（v5+ 逐步整合为 Fender Universal Control） | macOS / Win；支持门户免费下载 | [PreSonus Downloads](https://www.presonus.com/pages/support-documents-downloads)（`fender.com` 返回 403，受限未列） |
| **globcon** | DirectOut | PRODIGY/EXBOX/MONTONE 跨设备全局控制、矩阵路由与时钟域管理（RAVENNA/AES67/Dante/MADI） | macOS / Win；官网免费下载 | [DirectOut globcon](https://www.directout.eu/product/globcon/) |
| **DADman** | DAD / NTP | AX/Core/Penta/MTRX 路由矩阵、Pro\|Mon 沉浸声监听与 Cue\|Mix（Dante/AES67/RAVENNA/MADI/EUCON） | macOS / Win；免费支持账号下载 | [DADman](https://digitalaudio.dk/dadman/)、[Digital Audio Support](https://www.digitalaudiosupport.com/) |
| **Araneo** | Luminex | GigaCore 交换机与 LumiNode 全网拓扑发现、Group/VLAN 规划与实时诊断（AVB/Milan/Dante/AES67） | macOS / Win；填表获取下载 | [Luminex Araneo](https://www.luminex.be/products/software/araneo/)、[Product Downloads](https://www.luminex.be/support-2/product-downloads/) |
| **Engage Controller** | NETGEAR | ProAV 交换机（M4250/M4300/M4350/M4500）AV Profile 零代码下发与离线预配置 | macOS / Win；支持页免费下载 | [NETGEAR Engage](https://www.netgear.com/support/product/engage_controller) |
| **Director** | Riedel | Artist 数字矩阵与 Bolero 内通图形配置、Crosspoint 实时诊断与逻辑编程（AES67/MADI） | Windows；*MyRiedel* 授权下载 | [MyRiedel Downloads](https://myriedel.riedel.net/en/downloads/) |
| **Meinberg Device Manager & PTP Track Hound** | Meinberg | **Device Manager**：PTP/NTP/SNMP 时钟设备管理；**PTP Track Hound v2**：pcap 抓包、BMCA/Sync/Delay 时序可视化与漂移诊断 | Win / Linux（Track Hound 含 macOS）；免费下载 | [Device Manager](https://www.meinbergglobal.com/english/sw/mbg-devman.htm)、[PTP Track Hound](https://www.meinbergglobal.com/english/sw/ptp-track-hound.htm)、[ptptrackhound.com](https://www.ptptrackhound.com/) |
| **RAV-2-SAP** | RAVENNA Network | 将 RAVENNA mDNS/RTSP 通告双向转为 SAP，打通与 Dante/Q-LAN/Livewire 等 AES67 设备互发现 | Win / Linux；官网免费下载 | [RAV-2-SAP](https://www.ravenna-network.com/downloads/rav-2-sap/) |
| **开源 AES67 SAP Monitor** | 社区开源 | 轻量级 SAP/SDP 发现、AES67/ST 2110-30 实时监听电平表与嵌入式 Linux `sapd` / `rav-lookup` | Win / macOS / Linux（Electron / C） | [philhartung/aes67-monitor](https://github.com/philhartung/aes67-monitor)、[digisynthetic/aes67-stream-monitor](https://github.com/digisynthetic/aes67-stream-monitor)、[tschiemer/aes67](https://github.com/tschiemer/aes67) |
| **Dante Domain Manager (DDM)** | Audinate | 域隔离、跨子网路由、RBAC、CSV 审计日志、Managed API 与 SNMPv2c (`Audinate-MIB`/`DanteDomain-MIB`) | Linux（CentOS 7 / Rocky Linux 9，支持 HA）；商业授权 | [DDM 产品页](https://www.getdante.com/products/network-management/dante-domain-manager/)（`support.getdante.com/hc/` 返回 403、`dev.audinate.com` 登录重定向，受限未列） |
