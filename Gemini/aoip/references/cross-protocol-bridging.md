# 跨 AoIP 协议协同桥接与统一控制面导览

- **适用范围**：异构 AoIP 协议（Dante、AES67、SMPTE ST 2110-30/-31、RAVENNA、AVB/Milan、Waves SoundGrid、VBAN、WebRTC、SRT、NDI 及 L1/L2 非 IP 链路如 MADI/AES50）之间的协同架构、硬件网关与格式转换、多时钟域桥接、软件虚拟矩阵及跨生态统一控制面标准与编排器。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓验证返回 HTTP 200 的官方手册、规范、白皮书与开源仓库直链；遇 HTTP 403/202、付费墙、登录墙或 404 的站点均如实标注受限状态，不编造 URL。

---

## 一、跨 AoIP 协议协同架构模式速览

将不同传输层（L2 AVB/TSN vs L3 UDP/RTP vs L1/L2 点对点）或不同时钟域（PTPv1、PTPv2 AES67/ST 2059-2、gPTP 802.1AS、独立字时钟）接入同一制作系统时，工程上对应 4 种基础协同模式：

| 协同架构模式 | 适用场景 | 时钟与媒体处理机制 | 优点与边界条件 | 代表方案 |
| :--- | :--- | :--- | :--- | :--- |
| **同域直通（无 SRC 透明互连）** | 同一时钟域且兼容同一媒体格式（如 Dante AES67 模式 ↔ RAVENNA/AES67 ↔ ST 2110-30 Level A/B/C） | 共享单一 PTPv2 Grandmaster；仅做包间隔（1ms vs 125µs）、SDP 参数与多播前缀对齐 | 零重采样、最低确定性延迟；要求全网使用同一采样率（通常 48 kHz）与兼容 PTP profile | Audinate `AVIO`、d&b `DS10`/`DS20`、L-Acoustics `LC16D`（48 kHz AES67 模式） |
| **硬件 SRC 边界隔离** | 两侧使用不同时钟域、不同采样率（如 96 kHz Dante ↔ 48 kHz ST 2110-30），或需网络防火墙隔离广播域 | 网关双网口物理/逻辑隔离，内部经 FPGA **ASRC/FastSRC** 在采样率与时钟域间做无丢帧桥接 | 彻底解耦两端 PTP 域与发现广播（mDNS/SAP/NMOS），容忍异频运行；增加亚毫秒级（典型 <0.15 ms 至数毫秒）SRC 延迟 | DirectOut `PRODIGY`/`EXBOX.RAV`、SSL `ST 2110 Bridge`/`HC Bridge SRC`、Appsys `MVR-64 + SRC`、Glensound `Vittoria`、Klark Teknik `DN9650`/`DN9652` |
| **PTPv1 / PTPv2 / gPTP 物理时钟桥** | 广电、现场与录音室混合网络，需向不同协议域输出同源锁定参考但不直接转发音频包 | 多独立网卡分别充当不同 PTP 版本/Profile（PTPv1 / PTPv2 / 802.1AS gPTP）及 Word Clock/VBB/10 MHz 的边界时钟 | 消除同网段 PTPv1 与 PTPv2 报文冲突；非交换机架构避免跨网广播泛洪 | Brainstorm `DXD-16`/`DXD-8`、Sonifex `AVN-GMCS`、Evertz `ev670` + DDM |
| **软件异步图桥接（DLL + 自适应重采样）** | 工作站/边缘节点汇聚无 PTP 或广域网异步流（ALSA、ASIO、VBAN、ROC、SRT、WebRTC、NDI） | 软件延迟锁相环（DLL）或单一 Master 虚拟时钟驱动连续变比异步重采样（通常 <1 ppm 稳态误差）或抖动缓冲 | 硬件成本低、可跨 LAN/WAN 灵活转码；受限于宿主机 OS 调度抖动，不具备硬实时双网无缝冗余 | PipeWire、JACK2 + `zita-ajbridge`/`zita-njbridge`、VB-Audio `Matrix Coconut`、GStreamer |

---

## 二、跨 AoIP 硬件网关、格式转换器与多时钟桥矩阵

### 1. 硬件网关与时钟桥对比矩阵

| 厂商 / 型号 | 输入协议 ↔ 输出协议 | 内置硬件 SRC / ASRC | 典型通道规模 | 时钟域隔离与同步机制 | 官方页面 / 手册 (HTTP 200) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Appsys** `multiverter MVR-64` (+ `Flexiverter FLX`) | Dante / AES67 ↔ MADI (Opt/Coax/TP) ↔ AES50 ↔ ADAT ↔ AES3/SPDIF | 可选硬件 `SRC-64` / `SRC-128` 异步 SRC 模块 | 704×704 内部路由矩阵（单端口典型 64ch@48kHz） | **Clock A / Clock B 双域完全隔离**；无 SRC 时须同源锁相，加装 SRC 模块后跨异步域无丢帧桥接 | [MVR-64 产品页](https://appsys.ch/products/multiverter) / [MVR-64 手册 PDF](https://www.appsys.ch/downloads/MVR-64/MVR-64_en.pdf) |
| **DirectOut** `PRODIGY.MP` / `PRODIGY.MC` / `MAVEN.A` | Dante ↔ RAVENNA/AES67/ST 2110-30/-31 ↔ SoundGrid ↔ AVB/Milan ↔ MADI/AES3 | 内置 FPGA **FastSRC™**（<0.15 ms）及可选 **HD SRC** | `MP`：416×420；`MC`：320×324；`MAVEN.A`：紧凑模块化 I/O | **双网络模块独立时钟域隔离**；支持 ST 2022-7 无缝冗余及 **EARS™**（BLDS/Pilot Tone 灾备切换） | [PRODIGY.MP](https://www.directout.eu/product/prodigy-mp/) / [PRODIGY.MC](https://www.directout.eu/product/prodigy-mc/) / [MAVEN.A](https://www.directout.eu/product/maven-a/) |
| **DirectOut** `MONTONE.42` / `EXBOX.RAV` | MADI ↔ RAVENNA / AES67 / SMPTE ST 2110-30/-31 | `EXBOX.RAV` 支持 FastSRC；`MONTONE.42` 为 MADI-RAVENNA 桥 | 64ch 双向（@48kHz） | 支持 ST 2022-7 双网冗余与 EARS™ 切换，隔离 MADI 与 IP 时钟域 | [MONTONE.42](https://www.directout.eu/product/montone-42/) / [EXBOX.RAV](https://www.directout.eu/product/exbox-rav/) |
| **Solid State Logic (SSL)** `Net I/O ST 2110 Bridge` / `HC Bridge SRC` | Dante ↔ SMPTE ST 2110-30 (Level A/B/C) / AES67（NMOS IS-04/IS-05） | 内置硬件 SRC（`ST 2110 Bridge` 可旁路；`HC Bridge SRC` 专职异步 SRC） | `ST 2110 Bridge`：512ch（SRC 关）或 256ch（SRC 开）；`HC Bridge SRC`：256ch 双向 | **防火墙式网络与发现隔离**；开 SRC 后允许 Dante（如 96kHz）与 ST 2110（48kHz）完全异步运行，支持 ST 2022-7 | [ST 2110 Bridge](https://www.solidstatelogic.com/products/st-2110-bridge)（注：`HC Bridge SRC` 独立页/PDF 404 受限未列） |
| **Klark Teknik** `DN9650` / `DN9652` | `DN9650`：AES50 ↔ CM-1 扩展卡 (Dante/MADI/AES67)；`DN9652`：双 CM-1 扩展卡互转 | **标配双向多通道 ASRC**（可旁路） | 64ch 双向（内部最高 144ch SRC 处理能力） | **双网络模块时钟域硬隔离**，支持 Word Clock / Video Black Burst / 网络流外部同步 | [Klark Teknik 官网](https://www.klarkteknik.com/en)（注：SPA `modelCode` 直链返回 404 受限未列） |
| **L-Acoustics** `LC16D` | Milan-AVB / AES67 ↔ MADI + AES/EBU | **AES/EBU 输入端每对独立内置 ASRC**（可关闭） | Milan：128×128；AES67：16 流（≤8ch/流）；MADI：64ch@48k / 32ch@96k；AES3：16ch | 支持 Milan/AES67 冗余，同步源可选 Internal / Word Clock / Milan-AVB / MADI / AES3 | [LC16D 产品页](https://www.l-acoustics.com/products/lc16d/)（注：完整手册需登录文档中心受限未列） |
| **d&b audiotechnik** `DS10` / `DS20` / `DS100M` | `DS10`：Dante ↔ AES3；`DS20`：Milan (AVB) ↔ AES3；`DS100M`：Milan + MADI 矩阵引擎 | 无跨网 ASRC（面向同域低抖动同步直连） | `DS10/DS20`：16ch AES3 出 + 4ch AES3 入；`DS100M`：128×64 矩阵 | 内置 5 口交换机（DS20 为全 AVB 交换机），透传 OCA/AES70 控制流，要求前端网络统一时钟域 | [DS10](https://www.dbaudio.com/global/en/products/processing-and-matrix/ds10/) / [DS20](https://www.dbaudio.com/global/en/products/processing-and-matrix/ds20/) / [DS100M](https://www.dbaudio.com/global/en/products/processing-and-matrix/ds100m/) |
| **Biamp** `TesiraFORTÉ X` | **并发桥接** Tesira AVB + Dante + AES67 + USB | 无独立跨网 ASRC（依赖统一时钟树） | 128×128 AVB + 32×32 Dante/AES67 | **严格单向时钟层级：`AES67 (PTPv2) > Dante (PTPv1) > AVB (gPTP/802.1AS)`**；AES67 固定 48kHz（`239.x/16` 组播），须由 Dante 领衔向 AVB 传递时钟 | [TesiraFORTÉ X](https://www.biamp.com/products/families/tesira/tesira-forte-x) / [AES67 时钟层级指南](https://support.biamp.com/Tesira/Control/Using_AES67_in_Tesira) |
| **Merging (Neumann)** `Hapi Mk III` | RAVENNA / AES67 / ST 2110-30/-31（ST 2022-7 + NMOS）或切换 **Dante Ready™** 固件 + MADI/PT64/AES3 | 无内置跨网 ASRC（双固件互斥切换模式，非并发双网桥） | 最高 152 入 / 154 出（Dante 授权可选 16×16 或 64×64） | 基于 ZMAN ARM 模块，支持最高 384kHz PCM / DXD / DSD256，双网口支持冗余或交换模式 | [Hapi Mk III (Neumann)](https://www.neumann.com/en-us/products/audio-interfaces/hapi-mk-iii/) |
| **Audinate** `Dante AVIO` 家族 | USB / 模拟线路 / AES3 / Bluetooth 5.0 ↔ Dante / AES67 | **AES3 款内置同步 SRC**（最高 96kHz）；其余款同步至 Dante 时钟 | 1×1 / 2×2（Bluetooth 为 2 入 1 出） | PoE 供电，受控于 Dante Controller / DDM，在 AES67 模式下接入 PTPv2 域 | [Dante AVIO 家族](https://www.getdante.com/products/adapters/dante-avio-adapters/) |
| **Sonifex** `AVN-DIO20` / `AVN-DIO19` / `AVN-GMCS` | `DIO20`：MADI + AES3 ↔ Dante/AES67；`DIO19`：AES3 ↔ Dante/AES67；`GMCS`：GPS PTP 主时钟 | `AVN-DIO20` 内置硬件 SRC | `DIO20`：64ch MADI + 16ch AES3；`DIO19`：16ch AES3 | `AVN-GMCS` 提供 IEEE 1588-2008 PTPv2 主时钟与 Dante/AES67 跨协议时钟牵引 | [AVN-DIO20](https://sonifex.co.uk/product/avn-dio20/) / [AVN-GMCS](https://sonifex.co.uk/product/avn-gmcs/) |
| **Brainstorm** `DXD-16` / `DXD-8` | **纯时钟桥**：PTPv1 (1588-2002 Dante) ↔ PTPv2 (1588-2008 AES67/ST 2059-2) ↔ gPTP (802.1AS AVB/Milan) ↔ WC/VBB/10MHz | 不传输音频（纯物理/逻辑隔离时钟边界桥） | 4 个独立千兆网口（`DXD-16`） | **非交换机设计**：网口间无数据包透传，各端口可独立配置为不同 PTP 版本/Profile 的 Grandmaster/Boundary/Slave | [DXD-16 Spec Sheet PDF](https://brainstormtime.com/wp-content/uploads/2024/08/Brainstorm-DXD-16-Spec-Sheet.pdf) |
| **Glensound** `Vittoria` / `Vittoria 64` (DD/RR/DR) | Dante ↔ RAVENNA / AES67 / SMPTE ST 2110-30（DR 型跨协议） | **内置全通道高质量 ASRC** | `Vittoria`：32×32（@96kHz）；`Vittoria 64`：64×64（@48kHz） / 32×32（@96kHz） | **100% 物理与逻辑网络防火墙隔离**，音频仅在内部 DSP 跨网传递，两侧可运行完全异步采样率（44.1k–192kHz） | [Vittoria 产品页](https://www.glensound.co.uk/products/network-audio/vittoria/) |
| **Neutrik** `NA2-IO-DLINE` / `NA2-IO-DPRO` | `DLINE`：2×2 模拟线路 ↔ Dante/AES67；`DPRO`：2×2 Mic/Line/AES3 ↔ Dante/AES67 | 无跨网 ASRC（随 Dante/AES67 时钟同步） | 2 入 / 2 出 | `DPRO` 配双 etherCON 支持冗余或菊花链交换模式，PoE 供电 | [NA2-IO-DLINE](https://www.neutrik.com/en/product/na2-io-dline) / [NA2-IO-DPRO](https://www.neutrik.com/en/product/na2-io-dpro) |
| **Evertz** `STUDER-DANTE-MINI` / `ev670` | `STUDER-DANTE-MINI`：Dante ↔ SMPTE ST 2110-30 (Class A/B/C) + NMOS IS-04/05；`ev670`：刀片式 SDI/ST 2110 媒资处理 | 支持跨时钟域与 DDM PTPv1/PTPv2 互通 | `STUDER-DANTE-MINI`：64×64 双向 | 支持 SMPTE ST 2059-2 PTP 同步与 ST 2022-7 双 1GbE 冗余 | [STUDER-DANTE-MINI](https://evertz.com/products/STUDER-DANTE-MINI) / [ev670](https://evertz.com/products/ev670-X30-HW-V2)（注：完整手册需 PIS 登录受限未列） |
| **Yamaha** `RUio16-D` | Dante ↔ USB (PC/Mac VST Rack Pro) ↔ 模拟 XLR | 无独立硬件 ASRC（随 Dante / USB 同步） | 16×16 Dante；18 入 / 16 出 USB；2×2 模拟 | 支持 44.1/48/88.2/96 kHz，带硬件 `Bypass USB` 故障旁路开关保障现场不断音 | [VST Rack / RUio16-D 在线手册](https://manual.yamaha.com/pa/app/vst_rack/) |

### 2. 跨协议白皮书、互通目录与硬件桥接手册（HTTP 200）

- **EBU Tech 3371 — *The Technology Pyramid for Media Nodes***：https://tech.ebu.ch/docs/tech/tech3371.pdf （定义全 IP 广电媒体节点分层基线：Time & Sync → Media Transport → Discovery/Control）
- **AIMS Alliance — *AES67 and SMPTE ST 2110 Commonalities and Constraints*** (April 2019)：https://aimsalliance.org/wp-content/uploads/2019/04/AES67-SMPTE-ST-2110-Commonalities-and-Constraints-Updated-April-2019.pdf （详述 AES67 与 ST 2110-30 在 SDP 参数与 PTPv2 同步上的异同与桥接约束）
- **JT-NM Tested Catalog — *SMPTE ST 2110 / ST 2022-7 / NMOS Interoperability*** (August 2022)：https://static.jt-nm.org/documents/JT-NM_Tested_Catalog_ST2110_Full-Online-2022-08.pdf （DirectOut、Evertz、SSL 等网关设备 ST 2110/2022-7/NMOS 实测合规目录）
- **Appsys ProAudio — *Multiverter MVR-64 User's Manual***：https://www.appsys.ch/downloads/MVR-64/MVR-64_en.pdf
- **Biamp Support — *Using AES67 in Tesira (Clock Domain Hierarchy)***：https://support.biamp.com/Tesira/Control/Using_AES67_in_Tesira
- **Brainstorm Electronics — *DXD-16 Universal Clock Spec Sheet*** (August 2024)：https://brainstormtime.com/wp-content/uploads/2024/08/Brainstorm-DXD-16-Spec-Sheet.pdf
- **Sonifex — *AVN-DIO20 Handbook (v1.05)* & *Dante/AES67 Bridge Application Note***：https://sonifex.co.uk/wp-content/uploads/products/AVN-DIO20/A4-AVN-DIO20-Handbook-V1.05.pdf 、https://sonifex.co.uk/wp-content/uploads/products/AVN-GMCS/Dante_AES67-Bridge.pdf
- **RAVENNA Network Official Portal**：https://www.ravenna-network.com/
- **Linux Audio Conference (HAL Open Science Archive)**：https://hal.science/LAC
- **受限文献说明（未列 URL）**：Avnu Alliance *Milan Specification Consolidated v1.2*（官网返回 HTTP 403）、Audinate *The Relationship Between Dante, AES67 and SMPTE ST 2110*（官网返回 HTTP 403）、AES Standards *AES67-2013/2018* & *AESTD1003V1*（AES E-Library HTTP 403/付费墙）、IEEE Standards *IEEE Std 1588-2008* & *IEEE Std 802.1AS*（IEEE Xplore 返回 HTTP 202 WAF/付费墙）。

---

## 三、软件桥接与虚拟音频矩阵

### 1. 软件桥接与虚拟矩阵对比表

| 方案 / 产品 | 支持协议 / 传输层 | 时钟同步与重采样机制 | 通道规模 / 平台 | 典型工程定位 |
| :--- | :--- | :--- | :--- | :--- |
| **VB-Audio Matrix / Matrix Coconut** | Physical ASIO, WDM/MME/DX, VAIO/VASIO, **VBAN** (UDP) | 单一 Master Device 时钟锁定所有虚拟驱动与 VAIO，消除漂移 | Matrix Coconut 最高 **3112×3112** 矩阵点；Win10/11 (x64/ARM64) | Windows 本地多 ASIO 声卡聚合 + VBAN 跨机矩阵总控 |
| **PipeWire** | `module-rtp-sink/source` (**AES67**), `module-vban-send/recv` (**VBAN** 6980), `module-roc-sink/source` (**ROC** FEC `rs8m`/`ldpc`), `module-raop-sink/discover` (**RAOP/AirPlay**) | `aes67.driver-group` 绑定 PTP 时钟参考（`sess.ts-refclk`）；同图动态重采样 | Linux 通用图调度（低延迟 JACK / PulseAudio / ALSA 兼容） | Linux 下跨多种 AoIP/无线协议同图异构桥接核心 |
| **JACK2 + zita-ajbridge / zita-njbridge** | ALSA `hw:`（`zita-a2j`/`j2a`）；UDP 单播/组播 IPv4/IPv6（`zita-j2n`/`n2j`） | Fons Adriaensen **自适应重采样**（`zita-resampler`），DLL 控制环路使重采样比稳定在 **< 1 PPM**，无需共享字时钟 | `zita-njbridge` 最高 **64ch**（16/24-bit/float）；Linux/JACK | 无 PTP/字时钟条件下的跨机/多声卡高精度低延迟桥接 |
| **GStreamer** | `rtpL24pay`/`depay` (**AES67 / SMPTE ST 2110-30** 24-bit LPCM), `srtsink` (**SRT**), `webrtcsink` (**WebRTC/Opus**) | `GstNet.PtpClock` 绑定 IEEE 1588 PTP 硬件时钟；`webrtcsink` 内置拥塞控制与独立子管线 | 跨平台（Linux/macOS/Win），`gst-plugins-good`/`bad`/`rs` | 广电级 ST 2110/AES67 采集向 WAN（SRT）与浏览器（WebRTC）转码桥接 |
| **NDI Bridge / NDI Audio Direct** | NDI（WAN Host/Join/Local 模式 + AES 加密）；VST3 插件直连 NDI | NDI 原生网络时间戳；Audio Direct 在 DAW 内近零延迟同步 | Audio Direct 支持 **16 mono / 8 stereo / 4 quad**（Win VST3）；Bridge 支持 Win/Linux Embedded | 跨公网 NDI 媒体安全互联及 DAW 无声卡直通 NDI 音频 |
| **Merging ANEMAN** | **RAVENNA / AES67**（开放插件架构支持 Merging / Digigram / Neumann / DirectOut） | PTPv2（IEEE 1588）域管理与采样率分区监控 | ANEMAN 2 为 Client/Server + Web UI；Win/macOS（MAD/VAD/MassCore） | 专业广电/母带级 RAVENNA/AES67 跨厂商虚拟跳线与监控矩阵 |

### 2. 软件桥接官方文档与论文直链（HTTP 200）

- **VB-Audio Matrix / Matrix Coconut**：https://vb-audio.com/Matrix/coconut.htm （详述 3112×3112 路由矩阵、VAIO/VASIO/ASIO/VBAN 槽位及主时钟锁定机制）
- **PipeWire Modules (RTP / VBAN / ROC / RAOP)**：
  - RTP / AES67：https://docs.pipewire.org/page_module_rtp_sink.html
  - VBAN：https://docs.pipewire.org/page_module_vban_send.html
  - ROC：https://docs.pipewire.org/page_module_roc_sink.html
  - RAOP：https://docs.pipewire.org/page_module_raop_sink.html
- **Fons Adriaensen — *Controlling Adaptive Resampling* (LAC 2012) & `zita-ajbridge` / JACK2**：
  - 论文 PDF：https://kokkinizita.linuxaudio.org/papers/adapt-resamp.pdf
  - `zita-ajbridge` 快速指南：https://kokkinizita.linuxaudio.org/linuxaudio/zita-ajbridge-doc/quickguide.html
  - JACK2 仓库：https://github.com/jackaudio/jack2
- **GStreamer RTP / SRT / WebRTC 官方文档**：
  - `rtpL24pay`：https://gstreamer.freedesktop.org/documentation/rtp/rtpL24pay.html
  - `srtsink`：https://gstreamer.freedesktop.org/documentation/srt/srtsink.html
  - `webrtcsink` (`gst-plugins-rs`)：https://gstreamer.freedesktop.org/documentation/rswebrtc/webrtcsink.html
- **NDI 官方文档（NDI Bridge / NDI Audio Direct）**：https://docs.ndi.video/ 、https://docs.ndi.video/all/using-ndi/ndi-for-audio
- **Merging Technologies ANEMAN**：https://www.merging.com/products/aneman

---

## 四、跨生态统一控制面开发标准与广电编排器

### 1. 控制面标准、开源参考栈与广电编排器矩阵

| 标准 / 编排器 | 协议栈 / 版本锚点 | 核心数据模型与能力 | 跨生态融合 / 工程定位 |
| :--- | :--- | :--- | :--- |
| **AMWA IS-12 & MS-05-02** | NMOS Device Control & Monitoring Protocol (WebSocket/JSON)；**MS-05-01/02** + **IS-04/IS-05** | 统一设备控制框架（属性、参数、命令、事件订阅），与 IS-04 发现 / IS-05 连接互补 | 打破 ST 2110/AES67 厂商私有控制壁垒的开放控制面 |
| **AES70-22-2024 (OCA)** | **AES70-2024** 核心修订 + **AES70-22**（Milan 连接管理）+ **AES70-21**（AES67/ST 2110-30） | `OcaGroup` / `OcaCommandSetAgent`；用 OCA 连接管理直接操控 **Milan** AVB 流 | 将专业音频参数控制（OCA）延伸至 Milan 与 AES67 传输连接层 |
| **Lawo Ember+** | TCP/IP 树状控制协议；开源 **`libember`** (C++ DOM) & **`libember_slim`** (ANSI C 嵌入式) | 树状节点参数读写、矩阵交叉点控制、状态订阅 | 广电调音台、路由器与自动化系统广泛部署的轻量级开放控制协议 |
| **IEEE 1722.1 ATDECC 与融合趋势** | **IEEE Std 1722.1** (ADP/AECP/ACMP) ⇄ **AES70** / **AMWA NMOS** | L2 确定性 TSN/Milan (ATDECC) 与 L3 广电 IP (NMOS) 通过多协议网关 + AES70-21/22 适配层协同 | 消除 L2 AVB 与 L3 ST 2110 孤岛，实现单面板跨层统一编排 |
| **sony/nmos-cpp** | AMWA NMOS **IS-04 / IS-05**（C++ 参考实现） | 独立 NMOS Registry 与 Mock Node 实现 | 广电 IP 系统开发、Easy-NMOS 容器化测试与互操作基准 |
| **Hive & L-Acoustics avdecc** | IEEE 1722.1 AVDECC / Avnu Milan（C++17 `la_avdecc`） | 跨品牌 AVB/Milan 实体发现、流连接、诊断与拓扑视图 | 开源 Milan/AVB 网络调试控制器与 C++17 协议栈标杆 |
| **EVS Cerebrum** | 支持 NMOS IS-04/05、Ember+、SNMP 等多协议驱动；Routemaster 引擎 | SDI/IP 混合路由、可定制面板与 UI 包、按点位无关授权 | 大型转播车（OB）与演播室全栈广电控制与监控（BCS） |
| **Grass Valley GV Orbit** | SMPTE ST 2110 / ST 2022-6/7、NMOS、AMPP 集成 | 动态路径寻址（Pathfinding）、异常监控、SDI/IP 混合编排 | 实时拓扑配置、多画面监控与云/本地混合广电编排 |
| **Evertz MAGNUM (MAGNUM-OS)** | SMPTE ST 2110、NMOS、IP/SDI 核心矩阵调度 | 统一路由控制、资源调度与多站点信号编排 | 大型广电中心核心信号调度与底层网络编排 |
| **Ross DashBoard** | 开放控制面板框架（支持 Ross 及第三方设备插件/协议） | 自定义 UI 面板、多设备状态监控与控制 | 广电与现场制作自定义操作界面与轻量控制聚合 |
| **Lawo HOME** | 微服务架构；**NMOS IS-04/05**、ST 2110、IEEE 802.1x/RADIUS；**HOME Apps** | 自动发现、设备隔离（Quarantine）安全准入、虚拟化媒体处理 | 云就绪 IP 广电基础设施零信任管理与软件定义媒体平台 |

### 2. 控制面规范、开源栈与编排器官方直链（HTTP 200）

- **AMWA NMOS IS-12 & MS-05-02**：https://specs.amwa.tv/is-12/ 、https://specs.amwa.tv/ms-05-02/
- **OCA Alliance — AES70-2024 / AES70-21 / AES70-22 总览**：https://ocaalliance.com/what-is-aes70/ （注：AES 标准全文页 `www.aes.org` 返回 HTTP 403 受限未列 URL）
- **Lawo Ember+ 开源仓库 (`libember` / `libember_slim`)**：https://github.com/Lawo/ember-plus
- **L-Acoustics AVDECC & Hive 控制器**：https://github.com/L-Acoustics/avdecc 、https://github.com/christophe-calmejane/Hive （注：`standards.ieee.org` 与 `avnu.org` 返回 HTTP 403/付费墙，受限未列 URL）
- **Sony NMOS C++ 参考实现 (`sony/nmos-cpp`)**：https://github.com/sony/nmos-cpp
- **广电编排器官方产品页**：
  - EVS Cerebrum：https://evs.com/products/control-monitoring-routing-orchestration/cerebrum
  - Grass Valley GV Orbit：https://www.grassvalley.com/products/control-and-monitoring/gv-orbit/
  - Evertz MAGNUM：https://evertz.com/solutions/magnum/
  - Lawo HOME：https://lawo.com/home
  - **受限说明**：Ross DashBoard 官网 `www.rossvideo.com` 返回 HTTP 403，未收录直链 URL。
