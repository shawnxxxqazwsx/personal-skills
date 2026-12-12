# 扩展 AoIP 厂商设备与官方手册总览（53 家行业厂商）

- **适用范围**：广电播控/电台/WAN 贡献编解码器、巡演 PA/功放/现场控台、录音室话放/监听/耳返/多轨录机、商用 AV/会议波束成形话筒/数字无线/转换器，以及光纤舞台箱与广电 IP 视频/音频骨干路由。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓验证返回 HTTP 200 的官方产品页、规格书 PDF、手册与技术文章直链；遇 HTTP 403/404/500、SSL 证书错误、域名不可达或登录墙的站点均如实标注受限状态，不编造或猜测 URL。

---

## 一、广电播控、电台调音台与 WAN 贡献编解码器

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP / 贡献协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **AEQ** | Forum IP (FR/M_CORE), Atrium (X_CORE), Netbox 32 AD / 8 AD / DSP | **Dante**、**AES67**；Atrium 可选 **ST 2110-30/-31**、**RAVENNA**、**NMOS** | Forum IP：32–64ch Dante/AES67 @ 48 kHz；Atrium X_CORE：最高 1024×1024 矩阵，单卡 64ch Dante/AES67 或 128ch RAVENNA/ST 2110-30/-31 + 冗余 DSP/控制/电源；Netbox 32/64–160ch + 16×16 GPIO 隧道 | Dante 设备开启 AES67 互操作时通常固定 48 kHz；Forum IP / Netbox 须通过 Dante Controller 或 DDM 管理 AES67 组播流；Atrium 须确认所配 AoIP 卡版本 |
| **Stagetec** | NEXUS (XFIP / NEXUS compact / AXIO), AURUS / AURATUS, AVATUS | **ST 2110-30/-31**、**AES67**、**RAVENNA**、**Dante**、**NMOS (IS-04/IS-05)**、Ember+ | XFIP 卡：单卡 256×256ch（ST 2110-30/-31、AES67、RAVENNA）；支持 **SMPTE ST 2022-7** 双网无损冗余与 IEEE 1588v2 PTPv2 主/从同步 | AXIO / NEXUS compact 可通过 WebUI 在 ST 2110/AES67/RAVENNA 与 Dante 间切换或桥接；接入局内 IP 矩阵时须统一 ST 2059-2 / AES67 PTP Profile 与 NMOS 控制权 |
| **Salzbrenner / DELEC** | `oratis` 数字对讲矩阵、`oratis compact` (CS 0800/1212/1624)、`unito` | **Dante**、**AES67**（经 Dante 选配/兼容模式） | `oratis` 分布式矩阵 8–4,000+ 端口，48 kHz / 24-bit；Dante 选配卡提供 64ch AoIP；去中心化矩阵卡架构消除单点故障 | DELEC 核心 AoIP 对讲系列为 **`oratis`**（非 `orbito`）；须选配 Dante 卡或 Dante 对讲面板（如 Desk 16 Dante）方可接入标准 IP 音频网，配置依赖 IcconXP |
| **Comrex** | ACCESS NX / NX Rack, BRIC-Link III, Gagl | **AES67**（ACCESS NX Rack / MultiRack）、**EBU N/ACIP (Tech 3326 / SIP)**；编码含 **Opus**、PCM、AAC/HE-AAC、FLAC、G.722/G.711 | 立体声/双单声道贡献编解码；**CrossLock** VPN 多链路捆绑（Ethernet/Wi-Fi/4G-5G）+ **Redundant** 双流全复制冗余；Gagl 云服务支持最多 5 路浏览器嘉宾接入 | BRIC-Link III 主打低成本点对点 WAN，**本地 AoIP 接 AES67 须用 ACCESS NX Rack / MultiRack**；与第三方编解码器互通须切至 **EBU 3326 / SIP** 模式 |
| **Tieline** | Gateway / Gateway 4, Bridge-IT II / XTRA II, ViA | **AES67**、**ST 2110-30**、**RAVENNA**、**Livewire+**、**NMOS (IS-04/05/07)**、**EBU N/ACIP (Tech 3326/3368)**、**SIP**、Ember+；可选 **Dante** 卡 | Gateway 支持多通道；全系支持 **ST 2022-7** 局内无缝保护切换，以及 **SmartStream PLUS**（多路发包冗余）+ **Fuse-IP**（WAN 链路捆绑） | 原生支持 AES67/ST 2110-30/RAVENNA/Livewire+ 发现与路由，接 **Dante** 须选配硬件卡或走 AES67 互操作；WAN 跨品牌互通走 EBU N/ACIP (Tech 3326/3368) |
| **PRODYS** | Quantum (One / ST / 2 ST / XL / W-XL), Ikusnet3 HR（视频为主） | **EBU N/ACIP (Tech 3326/3368 / SIP)**；Quantum 可选 **Dante / AES67**（Brooklyn 卡）或 **RAVENNA / AES67**（Merging ZMAN 卡） | Quantum 支持立体声/多通道 STL 与外场贡献；**BRAVE** 多路径链路聚合（以太网/Wi-Fi/4G/5G）与纠错冗余 | Dante 与 RAVENNA 均为 Quantum **硬件选配卡**，部署前须确认卡槽型号；跨厂商 WAN 互通须启用 EBU Tech 3326/3368 (SIP/RTP) 标准模式 |
| **AVT** | MAGIC ACip3, MAGIC ACX (Dante WAN Bridge) | **EBU N/ACIP (Tech 3326 / SIP)**、**AES67**（ACip3 可选 6ch 升级）、**Dante / AES67**（ACX 内置）；官方测试互通 RAVENNA / Livewire | ACip3：Opus/PCM/MPEG-L2/FLAC/G.722，AES67 升级支持 6×RX（2 流）+ 6×TX（1 流），支持冗余电源；ACX：8→32ch 无压缩 PCM Dante WAN 桥接，双冗余 GbE + 自动抖动缓冲与 SRA | ACip3 默认不含 AES67，须确认已激活 **AES67 6-Channels Upgrade**；MAGIC ACX 专用于跨 WAN 传输原生 Dante/AES67 多通道流并解决时钟与抖动问题 |
| **Barix** | Exstreamer M400 / MR400 / MPA400, Instreamer ICE, RetailPlayer | **AES67**（M400 等现代型号）、**Dante** 互操作（经 AES67）、**SIP / SIPS / SRTP**；编码含 **Opus**、PCM（44.1 kHz 16-bit）、MP3（8–48 kHz）、AAC-HE、G.711/G.722 | 单/双声道紧凑型编解码器；M400 支持冗余电源输入与平衡线路接口；RetailPlayer 支持 URL 主备流 + USB 本地故障切换 | 老款型号仅走 RTP/Icecast/SIP，**AES67 与同步播放仅见于 M400 等新一代固件/硬件**；Dante 互通依赖 AES67 组播配置，无原生双网口 ST 2022-7 冗余 |
| **WorldCast / APT** | APT IP AoIP Multi-channel Codec, APT IP Codec / Silver, Virtual APT IP Codec | **AES67**、**Dante**（选配模块）、**EBU N/ACIP (Tech 3326 / SIP)**、**ST 2110**（页面标注支持标准兼容） | 多通道机箱最高 16ch 模块化；**SureStream** 专利多路径同发无损冗余 + SynchroStream；Virtual APT 支持基于 AES67 的服务器高密度虚拟化与 HA 冗余 | 硬件接入本地 Dante/AES67 须选配 APT Dante/AES67 接口卡；SureStream 为端到端专利多路冗余机制，跨品牌互通须切回 EBU Tech 3326 标准模式 |
| **GatesAir** | Intraplex IP Link (100n / 100c / 100e / 200n / MPXp) | **AES67**、**SRT**（128/256-bit 加密）、RTP/UDP（兼容 **Opus**、Linear PCM、AAC-LC/HE、G.722） | 100n/c/e 为单双向立体声，200n 为双双向立体声，MPXp 专攻 FM 复合信号（μMPX/AES192）；3 个独立千兆 IP 口，**Dynamic Stream Splicing (DSS)** 无损双路径/时间分集冗余 + 可选冗余电源 + USB 备播 | DSS 与 SRT 为核心强项，接入局内 AoIP 须确认启用 **AES67** 模块；N/ACIP 须通过标准 RTP/UDP 与通用编码参数手动对齐 |

### 2. 官方产品手册 / 文档直链导览（HTTP 200）

- **AEQ**：https://www.aeq.eu/en/products/forum-ip 、https://www.aeq.eu/en/products/atrium 、https://www.aeq.eu/en/products/netbox
- **Stagetec**：https://www.stagetec.com/en/avatus.html 、https://www.stagetec.com/en/auratus.html 、https://www.stagetec.com/en/nexus-compact.html
- **Salzbrenner / DELEC（受限说明）**：`www.salzbrenner.com` / `salzbrenner.com` 实抓出现 SSL 证书域名不匹配错误，`delec.de` 域名不可达，未收录直链 URL。
- **Comrex**：https://www.comrex.com/products/bric-link-iii/ 、https://www.comrex.com/products/access-nx-rack-ip-audio-codec/ 、https://www.comrex.com/products/gagl/ 、https://www.comrex.com/news/access-aes67-compatibility/
- **Tieline**：https://tieline.com/gateway/ 、https://tieline.com/via/ 、https://tieline.com/wp-content/uploads/bsk-pdf-manager/2026/04/Bridge-IT-II-16th_Feb_2026_V3_2_English.pdf
- **PRODYS**：https://www.prodys.net/product/quantum-one-2/ 、https://www.prodys.net/support/quantum-w-xl/
- **AVT**：https://www.avt-nbg.de/en/products/magic-acip3-audiocodec 、https://www.avt-nbg.de/sites/default/files/downloads/dokumentationen/magic_acx_dante_wan_bridge_hardware_000777_v0003.pdf
- **Barix**：https://barix.com/product/exstreamer-m400/ 、https://barix.com/product/instreamer-ice/ 、https://barix.com/product/retailplayer/ 、https://barix.com/blog/2021/10/06/barix-ip-audio-devices-now-with-aes67-and-synchronised-playout/
- **WorldCast / APT**：https://www.worldcastsystems.com/products/audio-and-mpx-distribution/audio-over-ip/apt-aoip-multichannel-codec 、https://www.worldcastsystems.com/products/audio-and-mpx-distribution/audio-over-ip
- **GatesAir**：https://www.gatesair.com/products/transport/audio-contribution-distribution/intraplex-ip-link

---

## 二、巡演 PA、功放与现场调音台

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP / 数字音频协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Avid** | VENUE S6L (E6L/E6LX + Stage 64 + DNT-192 + MLN-192 + WSG-HD) | **AVB-Milan** (MLN-192)、**AVB** (AVB-192 专有系统/Pro Tools)、**Dante / AES67** (DNT-192, Brooklyn II)、**SoundGrid** (WSG-HD) | DNT-192：每卡 16ch 双向（16×0/0×16/8×8），Stage 64 最多 6 卡（64 in / 32 out 上限），48/96/192 kHz + 板载 ASRC，Primary/Secondary 双口冗余；MLN-192：128ch @ 96 kHz；WSG-HD：128 双向路径 + 双服务器冗余 | 控台引擎原生走 Avid 专有 AVB-192，接第三方 Milan 功放须 E6L 装 **MLN-192**；Dante 仅经舞台箱 **DNT-192** 接入且须在 Dante Controller 开启 AES67 模式；SoundGrid 仅连 Waves 服务器 |
| **Soundcraft** | Vi1000 / Vi3000 / Vi5000 / Vi7000 / Si Impact | **Dante**、**BLU-link** (ViSi Connect / D21m 卡)、**MADI** (AES10 光纤/Cat5) | Dante 卡：Vi/Si 通常 64×64ch（Vi5000/7000 可扩至 64/128ch），48/96 kHz，Primary/Secondary 冗余；BLU-link：256ch 环形容错总线（单线断开自动回环）；MADI：64ch @ 48 kHz（96 kHz 减半） | 须区分 ViSi Connect（Vi1000/3000/Si）与 D21m（Vi5000/7000 本地机架）插槽规格；BLU-link 为 Harman 专有环形总线，不能与标准以太网/Dante 混接同一 VLAN |
| **Cadac** | CM-J50 + CM-DT64 网桥 | **MegaCOMMS**（原生 TDM 专有协议）、**Dante / AES67**（经 CM-DT64 网桥） | MegaCOMMS：128 双向 ch @ 96 kHz / 24-bit（BNC 150 m / LC 光纤 2 km 镜像双口），全系统延迟 37 samples（<0.4 ms）；CM-DT64：64 双向 ch Dante/AES67，双冗余电源 | 控台表面无原生 Dante 口，必须经 **CM-DT64** 桥接；MegaCOMMS 为专有 TDM 时分复用协议，不可经普通以太网交换机传输 |
| **CODA Audio** | LINUS14D / LINUS12C / LINUS10C | **Dante**（仅 LINUS14D 标配）、**LiNET / LiNET-C**（专有 AES3-over-CAT5e） | LINUS14D：96 kHz 双 SHARC DSP，Dante（Primary/Secondary 双口）+ LiNET（8ch 数字音频，屏蔽 CAT5e 最长 300 m，支持菊花链与模拟自动回退）；LINUS10C 为 4ch LiNET-C | LINUS12C / LINUS10C 无原生 Dante，须靠 LiNET 或模拟/AES3 接入；当前 LINUS14D 规格以 Dante + LiNET 为主，勿默认所有 LINUS 型号支持 Milan |
| **Martin Audio** | iKON iK42 / iK81 | **Dante / AES67** | iK42：4 路 DSP 接收 Dante 输入；iK81：8ch Dante（可路由至 4 路输入 DSP）；双 RJ45（Primary/Secondary 冗余或菊花链）；内部 96 kHz DSP（启用 FIR 时输出切至 48 kHz） | 早期无 Dante 型号须返厂/授权中心加装内部 Dante 卡；控制软件 **VU-NET** 走独立 TCP/IP 控制口，与 Dante 音频口分离 |
| **RCF** | XPS 16K / XPS 16KD | **Dante**（仅 XPS 16KD 型号）、**RDNet**（专有控制网）、AES3 | XPS 16KD（Brooklyn Dante 模块）：32×32ch @ 96 kHz，双 EtherCon（LAN3/4 Primary/Secondary 冗余或菊花链），独立 LAN1/2 RDNet 控制口 | 仅带 **D** 后缀的 **XPS 16KD** 含 Dante；DSP 内部为 40-bit 浮点 96 kHz，RDNet 控制网与 Dante 音频网在物理端口上隔离（LAN1/2 vs LAN3/4） |
| **Fohhn** | DI-2.2000 / DI-4.2000（选配 IN-30/IN-50）, Airea AM-40 | **Dante / AES67**（DI 系列选配 IN-30/IN-50 Ultimo 模块）、**Airea**（专有音频 + 48V 供电 + 控制总线） | IN-30/IN-50 Dante：48 kHz / 24-bit，支持 AES67；AM-40 Airea：16ch AES/EBU 输入转 8 个 Airea RJ45 口（带电，驱动多达 32 只 Airea 有源箱，延迟 0.95 ms，限 100 m） | **Airea** 含 48V 直流供电，严禁直接插普通以太网交换机或非 Airea 设备；Airea 系统进 Dante/AES67 须经 Fohhn ABX-6 等接口盒 |
| **EAW** | RADIUS RSX 系列 (RSX89/129/208L/12M/18F/218) | **Dante** | 全系标配双 Neutrik etherCON RJ45（支持 Dante 主/环通及控制），提供模拟 XLR 输入/环通并支持网络中断时**自动模拟故障切换 (Failover)** | 支持内建 WAP 无线接入点供电口供 EAWmosaic iOS 调音；双口主要用于菊花链环通而非独立 Primary/Secondary 冗余网 |
| **Crown / JBL Pro** | Crown I-Tech HD (4x3500HD), Crown DCi-N / DCi-DA, JBL Intonato 24 | **BLU-link**（DCi-N / Intonato 24）、**Dante / AES67**（DCi-DA / Intonato 24 选配 BLUDAN 卡）、**CobraNet**（I-Tech HD） | DCi-DA：8×8（或对应型号通道）Dante/AES67，48/96 kHz，双口 Primary/Secondary 冗余，兼容 DDM；DCi-N & Intonato 24：256ch BLU-link（Cat5e/6 容错环，支持模拟回退）；I-Tech HD：4ch AES3 + CobraNet + VDrive | **关键区分**：I-Tech HD 原生是 **CobraNet / AES3**（**不含 BLU-link 或 Dante**）；仅 **DCi-N** 走 BLU-link，**DCi-DA** 走 Dante/AES67；Intonato 24 接 Dante 须选配 BLUDAN 卡 |
| **Lab.gruppen** | PLM+ (20K44/12K44/8K44/5K44), D Series Lake (D 200:4L 等) | **Dante / AES67**（Lake 模块） | 8 路双冗余 Dante/AES67 输入（Primary/Secondary 双口，支持 SRC），48/96 kHz；支持 Dante / AES3 / Iso-Float 模拟多级自动故障切换 | 须在 Dante Controller 中开启 AES67 才能收非 Dante 的 AES67 组播流；控制软件 Lake Controller 与 Dante 可共用或分网管理 |
| **LEA Professional** | Connect Series Dante 型号 (CS354D/704D 等) | **Dante / AES67** | 标准型号 8×8 Dante @ 48/96 kHz（单播/组播），半机架紧凑型号 2×2 @ 48 kHz；支持 Primary/Secondary 冗余或 Switched 菊花链模式，支持多输入优先级自动备份 | AES67 须通过 Dante Controller 开启配置；内建 96 kHz SHARC DSP 带 SRC，可与不同采样率前端混用 |
| **Outline** | Newton 16 / 16+4 / 16+8 | **Dante / AES67**、**MADI**（BNC 同轴 + SC 光纤）、AES3 | 216×216 FPGA 矩阵固定 96 kHz / 64-bit 处理；含 64ch Dante/AES67（Primary/Secondary 双口）+ 64ch 同轴 MADI + 64ch 光纤 MADI + 16ch AES3；14 种时钟源 + 全输入 ASRC + 输出 SSRC（96→48 kHz），双冗余电源，4 级输入故障切换 | 原生内置多格式协议转换与 ASRC/SSRC，常作大型巡演 FOH 多控台（Dante/MADI/AES3 混接）核心矩阵与 WFIR 系统处理器 |

### 2. 官方产品手册 / 文档直链导览（HTTP 200）

- **Avid**：https://resources.avid.com/SupportFiles/VENUE/S6L_Product_Specifications.pdf 、https://www.avid.com/products/venue-s6l-system/mln-192-milan-option-card 、https://www.avid.com/products/venue-s6l-system/wsg-hd-waves-soundgrid-option-card
- **Soundcraft**：https://www.soundcraft.com/en/products/vi1000.html 、https://www.soundcraft.com/en/products/vi5000.html
- **Cadac**：https://www.cadac-consoles.com/cm-j50 、https://www.cadac-consoles.com/cm-network-bridge
- **CODA Audio**：https://codaaudio.com/electronics/linus14/
- **Martin Audio**：https://martin-audio.com/products/electronics/ik42
- **RCF**：https://www.rcf.it/en/products/product-detail/xps-16kd
- **Fohhn**：https://www.fohhn.com/en/catalog/di-42000 、https://www.fohhn.com/en/technologies/dante
- **EAW**：https://eaw.com/wp-content/uploads/2020/04/RSX208L_SPECS.pdf
- **Crown / JBL Pro**：https://www.crownaudio.com/en/product_families/i-tech-hd-series 、https://www.crownaudio.com/en/products/dci-8-600da 、https://www.crownaudio.com/en/products/dci-8-600n 、https://jblpro.com/en/products/intonato-24
- **Lab.gruppen**：https://www.labgruppen.com/ja/products/0107-AAM （注：英文 series 页实测 404 未收录）
- **LEA Professional**：https://leaprofessional.com/products/dante-connect/
- **Outline**：https://newton.outline.it/tech-specs.html

---

## 三、录音室话放、监听控制器、个人耳返与多轨录机

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP / 数字音频协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Grace Design** | m108 / m908 | **Dante / AES67**（Dante 选配卡，Brooklyn II）、**RAVENNA / AES67 / ST 2110-30/-31**（RAVENNA 选配卡，Merging ZMAN） | m908 Dante 卡：32×32ch @ 44.1–96 kHz（176.4/192 kHz 降至 16×16），双千兆 RJ45 冗余；m908 RAVENNA/ST 2110 卡：32×32ch 最高 192 kHz，双千兆 RJ45 + PTP 时钟；m108 可选装同系 Dante 或 RAVENNA/ST 2110 扩展卡 | 须按现场网络选装对应扩展卡；Dante 卡与非 Dante AES67/ST 2110 互通须在 Dante Controller 开启 AES67 模式 |
| **Millennia** | HV-3R / HV-3D（Dante 选配） | **Dante**（内置 AD/Dante 选配卡；HV-3R 另支持 TCP/IP 遥控与 Pro Tools MIDI PRE 协议） | HV-3R 为 8ch 程控话放（1 dB 步进，最高 80 dB 增益），HV-3D 为 4/8ch 手动开关话放；均可选配内部 A/D + Dante 接口卡输出至 Dante 网络并锁定 Dante 主时钟 | HV-3D 为纯手动面板增益开关（无网络远程增益控制），远程控麦须选 **HV-3R**；Dante 为选配模块（另有 MADI 等版本） |
| **Rupert Neve Designs** | RMP-D8 | **Dante** | 8ch 话放 + 8 路镜像 **Gain Compensation (GC)** 输出（ch 9–16 固定 -6 dB 衰减供监听台），最高 24-bit / 192 kHz；双千兆 RJ45 Primary/Secondary 冗余，双冗余锁定电源 | 支持 **Yamaha CL/QL/PM/NUAGE** 原生控台识别（类 Rio 遥控）及 RND 桌面遥控软件；共享话放时注意利用 ch 9–16 GC 镜像通道避免 FOH 调增益导致监听削波 |
| **Hear Technologies** | Hear Back PRO（配 `PROHDA` Dante 卡） | **Dante**（支持 Dante 固件下的 **AES67** 互操作模式） | 单张 `PROHDA` 卡提供 16×16ch @ 44.1–192 kHz / 24-bit；单台 PRO Hub 可插 2 卡做 A/B 16ch 切换，或插满 4 卡扩展至两套独立 Dante 输出 | HUB 与个人混音器之间走专用 Cat5e/6 总线；AES67 须通过 Dante Controller 在底层的 Dante 模块启用兼容模式 |
| **Aviom** | A360 + D800-Dante | **Dante / AES67**（D800-Dante）、**A-Net (Pro16e)**（专用个人监听总线） | D800-Dante：64ch Dante 入 / 16ch 出（含 **Network Mix Back** 回传），44.1–192 kHz / 24-bit（高采样率自动转 48 kHz 供 A-Net），双 EtherCon Primary/Secondary 冗余；直供电驱 8 台 A360 | A360 本身不直连以太网/Dante，必须经 **D800-Dante** 桥接；A360 可从 64ch 池自定义映射，老款 A-16II 仅能用 ch 1–16；背面 DIP 开关切 Dante / A-Net 源 |
| **KLANG** | KLANG:konductor / :vokal / :kontroller | **Dante / AES67**、**MADI**、**Optocore**（通过 DiGiCo DMI 扩展卡实现） | `:konductor`：128 入 → 16 组 3D 沉浸耳返混音，48/96 kHz，处理延迟 <0.25 ms，3 个 DMI 槽（单槽 64×64ch @ 48/96 kHz，内建 192×192 路由矩阵），双冗余电源 + 前面板 PoE 供 `:kontroller`；`:vokal` 1RU 紧凑版（24 入 → 12 混音） | 协议完全由背面 **DMI 卡**（如 `DMI-DANTE64@96`、`DMI-MADI`、`DMI-Optocore`）决定，可跨协议硬转换；`:kontroller` 通过 PoE 以太网连处理器或交换机 |
| **JoeCo** | BlackBox BBR64-Dante | **Dante** | 64ch 同步录制/回放 @ 44.1/48 kHz（88.2/96 kHz 减半轨数），16/24-bit；支持 **56ch Dante + 8ch 平衡模拟**混合录；单 RJ45 Dante 口 + BNC Word Clock I/O；直写外接 USB 2.0 (FAT32) BWAV 文件，断电 Safe & Sound 恢复 | 单网口非双口冗余设计；外部存储要求 FAT32 与高可靠 USB 盘；支持多台级联扩展轨数 |
| **Sound Devices** | Scorpio / 888 / A20-Nexus / A20-SuperNexus | **Dante / AES67**（全系），**MADI / Optocore**（A20-SuperNexus 高容量数字输出选配） | Scorpio：32×32ch @ 最高 96 kHz，双千兆以太网（变压器隔离）；888：16×16ch，双千兆以太网；A20-Nexus：8→16ch（软件授权扩展）Dante/AES67 + PoE+ 单线供电；A20-SuperNexus：最高 64ch 数字输出（Dante/MADI/Optocore），RJ45 + SFP 光纤冗余与控制 | A20-Nexus 支持 PoE+ 远端部署或经 A20-QuickDock 直挂 8 系列录机；SuperNexus 须在网页/菜单明确分配 RJ45 与 SFP 端口用途（Dante 主/备 vs 网页控制） |
| **Lynx Studio** | Aurora(n) + LT-Dante (`LT-DNT`) | **Dante / AES67** | LSlot 扩展卡支持 32×32ch @ 44.1/48/96 kHz（176.4/192 kHz 降至 16×16），双 RJ45 Primary/Secondary 冗余或菊花链；配 Aurora(n) 1RU 机身（8/16/24/32 模拟 I/O、SynchroLock 2 时钟、板载 32ch microSD 录机） | 兼容 Aurora(n)、老款 Aurora 与 Hilo 的 LSlot 槽位（须对应固件）；启用 AES67 须通过 Dante Controller 配置 |
| **Burl Audio** | B80 / B16 Mothership + **BMB3**（注：`BMB4` 为 SoundGrid） | **Dante**（**BMB3** 主板）；**SoundGrid**（**BMB4** 主板） | **BMB3**：双 RJ45 Dante 口支持冗余/菊花链，64×64ch @ 44.1–96 kHz（176.4/192 kHz 降至 32×32ch），含 1× BNC WC In / 2× WC Out；B80 为 10 槽 4U 机箱，B16 为 2 槽 2U 机箱 | **关键勘误**：B80/B16 的 Dante 主板型号是 **`BMB3`**；**`BMB4`** 是单网口 64ch 的 **Waves SoundGrid** 主板，两者协议不互通，不可混标 |

### 2. 官方产品手册 / 文档直链导览（HTTP 200）

- **Grace Design**：https://gracedesign.com/products/microphone-preamplifiers/m108/ 、https://gracedesign.com/wp-content/uploads/pdf_manuals/m908_system_specifications_revA.pdf 、https://gracedesign.com/support/manuals/m908_user_manual_RevP.pdf
- **Millennia**：https://www.mil-media.com/product/hv-3r/ 、https://www.mil-media.com/wp-content/uploads/2025/02/HV-3-preamp-comparison-110221.pdf 、https://www.mil-media.com/product/hv-3d-8-madi/
- **Rupert Neve Designs**：https://rupertneve.com/products/rmp-d8
- **Hear Technologies**：https://heartechnologies.com/products/Hear_Back_PRO.html
- **Aviom**：https://aviom.com/ （注：D800-Dante / A360 产品子页请求超时，受限未列产品直链）
- **KLANG**：https://www.klang.com/product/konductor/ 、https://www.klang.com/product/vokal/ 、https://www.klang.com/product/kontroller/ 、https://www.klang.com/tech-specs/
- **JoeCo（受限说明）**：`joeco.co.uk` 实抓返回 HTTP 500，未收录直链 URL。
- **Sound Devices**：https://www.sounddevices.com/products/scorpio 、https://www.sounddevices.com/products/888 、https://cdn.sounddevices.com/wp-content/uploads/2023/07/A20-Nexus-User-Guide-V1.50.pdf （注：A20-Nexus / SuperNexus 产品页 404 未收录）
- **Lynx Studio**：https://www.lynxstudio.com/products/aurora-n/ 、https://www.lynxstudio.com/products/lslot/lynx-lt-dante/
- **Burl Audio**：https://www.burlaudio.com/products/b80-mothership 、https://www.burlaudio.com/products/b16-mothership

---

## 四、商用 AV、会议波束成形话筒、数字无线与多协议转换器

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **ClearOne** | CONVERGE Pro 2 (128D / 128VD / 48VTD / 128SRD) | **Dante**、**AES67**（经 Dante Controller 开启）；部分型号含 VoIP (SIP) / POTS | 16×16 Dante；48/96 kHz、24-bit；双千兆 RJ-45（Primary/Secondary 冗余或菊花链） | AES67 受限于 Dante 48 kHz / L24 组播；P-Link / C-Link 为 ClearOne 专有总线 |
| **Yamaha ADECIA** | RM-CR / RM-CG / RM-TT | **Dante**、**AES67**（经 Dante Controller 开启） | RM-CR 16×16、RM-CG 1 In / 2 Out；固定 48 kHz / 24-bit；单 PoE RJ-45，**无双网口物理冗余** | AES67 仅 48 kHz / L24 组播（每流 ≤8ch）；交换机须关闭 EEE 并配置 QoS |
| **Sony** | MAS-A100（吸顶麦）/ DWR-R03D（DWX 无线） | MAS-A100：**Dante**、**AES67**（仅组播）；DWR-R03D：**Dante** | MAS-A100：2ch 输出（Main/Rec）、48 kHz / 24-bit、单 PoE 口无冗余；DWR-R03D：2ch + 监听、48 kHz / 24-bit、**双 RJ-45 无缝冗余** | MAS-A100 AES67 仅组播且内部处理延迟 ≤24 ms |
| **Lectrosonics** | DSQD / DCHR / Aspen SPNDNT | DSQD & SPNDNT：**Dante**、**AES67**；DCHR：**无 AoIP**（仅模拟/AES3） | DSQD：4ch、48 kHz / 24-bit、双千兆 RJ-45；SPNDNT：32×32、**锁定 48 kHz** / 24-bit；DCHR：2ch 便携 | SPNDNT 不可改采样率（影响内部 DSP 滤波器）；DSQD 须按 Wire-Lists #56 配置 AES67 |
| **Wisycom** | MRK16 / MTK982 | MRK16：**Dante**（兼 AES59/AES72）；MTK982：**无原生 AoIP**（AES3/模拟，网口仅控制） | MRK16：16ch（4×MCR54）、48/96 kHz（AES59/72 固定 48 kHz）、**双 RJ-45 冗余** + 5 口交换机/SFP/双电源 | MTK982 进 Dante 须外接转换器；MRK16 跑 96 kHz 时注意与 48 kHz AES59/72 边界 |
| **Beyerdynamic** | Unite AP4 / Quinta CU | Unite AP4：**Dante**、**AES67**；Quinta CU：**AVB (IEEE 802.1)**（非 Dante） | Unite AP4：4×4（最多 2 流，8 台扩展至 32ch）、48 kHz / 24-bit、单口无冗余；Quinta CU：4 路并发、48 kHz | Quinta CU 原生走 AVB，入 Dante 须经 AVB↔Dante 桥接器 |
| **Allen & Heath** | AHM-64 / AHM-32 / AHM-16 | **SLink**（AHM-64 内置 128×128，32/16 选配）+ **Dante**、**AES67**（选配 M-SQ-DANT64/32 卡） | 96 kHz FPGA 核心；Dante 卡 64×64 或 32×32、48/96 kHz、DDM、**Primary/Secondary 冗余或交换** | SLink 为专有 L2 点对点协议，不可混入通用交换机；Dante 须选配扩展卡 |
| **Xilica** | Solaro QR1 / FR1 (FR1-D + XC-CTODN) | **Dante**、**AES67**（默认关闭） | QR1：4×4、固定 48 kHz；FR1：64×64 @ 48 kHz 或 32×32 @ 96 kHz | AES67 必须在 Dante Controller 开启（Designer 不可配）；FR1 在 96 kHz 通道减半且须调硬件拨码 |
| **AtlasIED** | Atmosphere (-D) / BlueBridge (BB-1616DT 等) | **Dante**、**AES67**（BlueBridge DT 明确支持） | BlueBridge DT 典型 16×16、48 kHz / 24-bit | 仅 `-D` / `DT` 型号带 Dante；Atmosphere 与 BlueBridge 软件生态独立 |
| **AUDAC** | Atellio LUNA-F / LUNA-U (+ANM88) | **Dante**、**AES67** | LUNA-F：16×16→64×64、**双口冗余/Split/菊花链**；LUNA-U (+ANM88)：8×8→32×32、单口无冗余；全系 48 kHz | LUNA-F 的 Redundant 与 Split（控制/音频分离）模式互斥 |
| **Magewell** | Pro Convert Audio DX | **Dante ↔ NDI ↔ SRT ↔ RTSP/RTMP(S)/UDP/RTP/HTTP(S)** + UAC USB | Dante 8ch 24-bit；网络流同时收发 2×4ch 16-bit；UAC 4ch 24-bit/48kHz；44.1/48/88.2/96 kHz；单 PoE 口无冗余 | Dante 为 24-bit 而 NDI/SRT 为 2×4ch 16-bit，内置 WebUI 虚拟矩阵交叉路由 |

### 2. 官方产品手册 / 文档直链导览（HTTP 200）

- **ClearOne**：https://www.clearone.pl/uploads/1/8/5/3/18530930/converge_pro_2_ds_2017.pdf （注：`clearone.com` 返回 HTTP 403 受限）
- **Yamaha ADECIA**：https://usa.yamaha.com/business/audio/products/processors/rm-cr/specs.html 、https://data.yamaha.com/files/download/other_assets/9/1382189/RM-CG_reference_manual_En_H1.pdf
- **Sony**：https://www.sony.jp/products/catalog/MAS-A100_2306.pdf 、https://www.sony.jp/pro-audio/products/DWR-R03D_W/ （注：`pro.sony` 返回 HTTP 403 受限）
- **Lectrosonics**：https://lectrosonics.com/wp-content/uploads/filr/3315/DSQDman.pdf 、https://lectrosonics.com/wire-lists-56-connecting-dsqd-and-m2t-via-dante-to-an-aes67-device/
- **Wisycom**：https://wisycom.com/ （注：具体产品子页受限未列 URL）
- **Beyerdynamic**：https://support.beyerdynamic.com/hc/en-us/sections/360003224180-Unite
- **Allen & Heath (AHM)**：https://www.allen-heath.com/hardware/ahm/ahm-64/resources/
- **Xilica**：https://support.xilica.com/en/articles/3934338 、https://support.xilica.com/en/articles/3931778
- **AtlasIED（受限说明）**：`atlasied.com` 返回 HTTP 403，未收录直链 URL。
- **AUDAC**：https://audac.eu/eu/products/d/luna-f---flexible-network-audio-matrix-processor 、https://audac.eu/eu/products/d/luna-u---unified-audio-matrix-processor
- **Magewell**：https://www.magewell.com/tech-specs/pro-convert-audio-dx

---

## 五、光纤舞台箱与广电 IP 视频/音频骨干路由

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP / 光纤协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Optocore** | Festival Box (Grand/Petit), AutoRouter, X6R-FX/TP, DD32R-FX | **Optocore** (2G 光纤 TDM)、**SANE**、**MADI**；Festival Box 透明透传 **Dante / AES67 / AVB-Milan / SoundGrid** | Festival Box：Grand 12 SFP + 4×10G AUX 光隧道 / Petit 6 SFP，CWDM 双工光纤，双冗余电源；AutoRouter：最多 20 双工端口智能星型冗余；X6R：16ch AD/DA；DD32R-FX：32 对 AES/EBU（64ch），双 2G 光口 + 双 SANE，双电源 | Festival Box / AutoRouter 为协议透明物理/星型传输，不内置 Dante/AES67 与 Optocore TDM 间的格式转换；Dante/AES67 须经以太网隧道口或外部网桥接入 |
| **BroaMan** | Route66, Mux22 | **Optocore**、**SANE**、**MADI**、AES3、3G/12G-SDI；CWDM/SFP 透明透传以太网 AoIP 隧道 | Route66：2RU 40×40 无阻塞光复用/视频矩阵（40 BNC SDI + 20 双工/36 单工 LC 光口），内置 Optocore 卡与双 SANE，支持 AutoRouter 星型闭环；Mux22：1RU 音视频/对讲/数据复用，CWDM 双纤环网冗余，双电源 | 音视频与控制为近零延迟原生透传（不编解码），与 Optocore / OCS 原生互通；第三方 AoIP（Dante/AES67）须走其千兆以太网或 SFP AUX 隧道 |
| **Nevion / Sony** | Virtuoso | **ST 2110-30** (Level A/B)、**ST 2110-31** (AES3 Level A/B)、**AES67**、**NMOS** (IS-04/05/08)、MADI | 48 kHz 线性 PCM，每流 1–8ch（支持 Class C 对齐）；支持 **ST 2022-7** 双 10GE/25GE 无缝保护切换；IEEE 1588v2 / ST 2059-2 PTP 同步；内置加嵌/解嵌、混音、延时与增益 | ST 2110-30 与 AES67 混接须对齐 PTP（ST 2059-2 vs AES67 profile）及封包时长/通道数；NMOS IS-08 通道映射依赖具体媒体功能软件授权 |
| **Imagine Communications** | Selenio Network Processor (SNP) | **ST 2110-30**、**ST 2110-31**、**AES67**、**NMOS** (IS-04/05)、MADI (可选 vSFP) | 1RU 4 独立可重配处理引擎；单流最高 16ch，单台最高 512 路音频流；**ST 2022-7** 无缝冗余；ST 2059 PTP 同步；支持每路增益、唇音同步延时与通道洗牌 | 配合 Magellan SDN 或第三方 NMOS 控制器时须明确 IS-04/IS-05 与 CCSP 控制权边界；跨厂商 AES67 互通须统一单流通道数与组播策略 |
| **Grass Valley** | IPG-4901, Kaleido-IP, Kahuna IP | **ST 2110-30**、**AES67**、**NMOS** (IS-04/05)、ST 2022-6 (IPG-4901 WAN 输入) | IPG-4901：GV Node 3RU 单槽 WAN 网关，双 10GbE SFP+，单卡 6×3G 或 9×HD 含音频加解嵌，ST 2022-6/AES67 转 LAN ST 2110，**ST 2022-7 Class A** 冗余 + 2 帧对齐；Kaleido-IP：ST 2110/AES67 多画面监看 | IPG-4901 专门承担 WAN 侧 ST 2022-6 / AES67 到 LAN 侧 ST 2110 的规范化与帧对齐；COTS 交换机环境依赖 GV Convergent / GV Orbit 与 NMOS 协同 |
| **Ross Video** | Ultrix (IPX-IO / Ultrimix-Dante), Newt | **ST 2110-30** (IPX-IO & Newt)、**Dante / AES67** (Ultrimix-Dante)、**NMOS** (IS-04/05/08/10)、Ember+ | ULTRIX-IPX-IO：4×100GE QSFP28，16 主 + 16 备视频流含 ST 2110-30；Ultrimix-Dante：HDX/MODX 卡 AUX C/D 直出，单网 64ch / 冗余 32ch @ 48 kHz，内置 SRC；Newt：ST 2110-30 Level A/B/C，ST 2022-7 冗余 | **关键区分**：原生 **ST 2110-30** 走 **IPX-IO** 卡；**Ultrimix-Dante** 走 AUX 口 Dante 生态（AES67 模式限 PTP Domain 0、1 ms 封包），内置 SRC 支持异步运行 |
| **AJA** | OG-DANTE-12GAM, IPR-10G2-HDMI | **Dante / AES67 / ST 2110-30 / RAVENNA** (OG-DANTE-12GAM)；**ST 2110-30 / NMOS** IS-04/05 (IPR-10G2-HDMI) | OG-DANTE-12GAM：openGear 12G-SDI 64ch（32 嵌 + 32 解），44.1–96 kHz，SDI 48 kHz 同步，双 etherCON 冗余；IPR-10G2-HDMI：双 10GbE SFP+ **ST 2022-7** 冗余，8ch HDMI + 2ch 模拟输出，支持 PTP/BB 参考 | OG-DANTE-12GAM 须同时用 Ross DashBoard 与 Dante Controller/DDM；IPR-10G2-HDMI 不支持 Dante，仅收 ST 2110-30 且 SFP+ 模块须另配 |
| **Blackmagic Design** | 2110 IP Converter 系列 | **ST 2110-30** (Level C)、**NMOS** (IS-04 v1.3.2 / IS-05 v1.1.2 / BCP-002-01 / BCP-004-01) | 48 kHz / 24-bit 电视标准 PCM；ST 2110-21 发送端 Narrow、接收端 Narrow/Wide/Sync/Async；IEEE 1588-2008 / ST 2059-1/-2 PTP 同步 | ST 2110-30 仅标称 **Level C**；NMOS IS-04 支持 P2P（mDNS/DNS-SD）与注册服务，接入第三方 ST 2110 矩阵须核对 Level C 兼容 |
| **Kiloview** | RF02 + FMG-400, N50, N60, E3, D350 | **NDI** (Full/HX2/HX3/NDI 6)、**SRT**、**Dante Audio / Dante AV-H** (RF02+FMG-400)、RTMP/RTSP/HLS/WHIP | RF02+FMG-400：2RU 网关，NDI/SRT 与 Dante Audio/AV-H 互转；N50 (12G-SDI)/N60 (HDMI) 4Kp60 双向，双千兆 PoE 聚合/容错；E3 双路编码；D350 最高 9×1080p60 / 16×1080p30 解码 | N50/N60/E3/D350 单机无硬件 Dante 芯片，原生聚焦 NDI/SRT；硬件级 Dante 桥接须用 **RF02 + FMG-400** 网关或主机侧软件桥接 |
| **Glensound** | Inferno, Beatrice (B1/B2/D8+/R16), Dark88 / Dark1616 | **Dante**、**AES67** | Inferno：7 in × 8 out @ 48 kHz/24-bit，双 etherCON PoE + SFP 光口，AC/DC/PoE 三重电源冗余；Beatrice：B1/B2/D8+/R16 内置本地矩阵（如 R16 11×11）；Dark88/1616：8×8 / 16×16，32–192 kHz，双 RJ45 + 双 SFP + 双电源（1616S/M 含 SRC） | 开启 **AES67 模式**时受限于 Dante 规范：**仅组播、无冗余流**、48 kHz / L24 / 1 ms 封包、每流最多 8ch；Dark88 支持交换机直连或独立 Primary/Secondary 冗余 |

### 2. 官方产品手册 / 文档直链导览（HTTP 200）

- **Optocore**：https://optocore.com/2025/the-festival-box-a-protocol-agnostic-fiber-transport-for-demanding-productions/ 、https://optocore.com/product/autorouter/ 、https://optocore.com/product/x6r-fx/ 、https://optocore.com/product/dd32r-fx/
- **BroaMan**：https://broadcastmanufactur.com/product/mux-22/ 、https://broadcastmanufactur.com/product/route-66/
- **Nevion / Sony**：https://nevion.com/wp-content/uploads/2025/09/Nevion_Virtuoso_SDI_IP_ST2110_R2539.pdf
- **Imagine Communications**：https://imaginecommunications.com/content/uploads/2024/10/ImagineComms_SNP_Datasheet_R1.5.pdf 、https://imaginecommunications.com/content/uploads/2024/11/SNP-Datasheet-Synchronizer_R1.1.pdf
- **Grass Valley**：https://www.grassvalley.com/wp-content/uploads/2025/07/kaleido-ip_DS-PUB-3-0134C-EN.pdf （注：IPG-4901 / Kahuna IP 官网直链未单独实抓，由 AV-iQ/手册交叉印证）
- **Ross Video**：https://www.rossvideo.com/products/routing-systems/ultrix/ultrix-specifications/ 、https://documentation.rossvideo.com/files/Brochures/Routers/Ultrix/Ultrimix-Dante-Brochure.pdf 、https://www.rossvideo.com/products/signal-processing/newt/
- **AJA**：https://www.aja.com/products/og-dante-12gam 、https://www.aja.com/news/story/1771-aja-ships-ipr10g2hdmi-and-ipr10g2sdibr-smpte-st-2110-miniconverters
- **Blackmagic Design**：https://www.blackmagicdesign.com/jp/products/blackmagic2110ipconverter/techspecs
- **Kiloview**：https://www.kiloview.com/en/products/ndi/n50/ 、https://www.kiloview.com/en/kiloview-infocomm-2024/ 、https://www.kiloview.com/en/kiloview-to-showcase-the-most-complete-and-lightweight-av-over-ip-solutions-at-infocomm-2025/ （注：D350 旧链接 404 受限未收录）
- **Glensound**：https://www.glensound.co.uk/product-details/inferno-553/ 、https://www.glensound.co.uk/assets/library/60213f35721a7-Beatrice%20B1%20and%20B2%20v4.pdf 、https://www.glensound.co.uk/assets/library/5880dfbca6460-Dark%2088.pdf
