# AoIP 交换机基线、跨生态互通与 PTP/DSCP 排障速查

> **核验日期：`2026-12-13`**（本文档所有外部官方白皮书与 KB 直链均经实抓确认 HTTP 200；返回 HTTP 403 的受限站点已显式标注，未编造替代链接。）

---

## 1. 通用 AoIP 交换机 4 条硬基线

任何承载 Dante、AES67、SMPTE ST 2110-30、RAVENNA、Livewire+、WheatNet-IP 或 AVB/Milan 的管理型交换机，上线前必须满足以下 4 条硬约束：

| # | 硬基线 | 强制要求 | 违规后果 / 典型症状 |
|---|---|---|---|
| 1 | **IGMPv2/v3 Snooping + 唯一 Querier** | 每个媒体 VLAN 启用 IGMP Snooping 与 Fast Leave，且**全 VLAN 仅保留 1 个活跃 IGMP Querier**；Unknown Multicast 仅发往 Query Port（必要时为环网配静态 Router Port）。 | 无 Querier 或多 Querier 冲突会导致组播表项老化，表现为 **约 2–5 分钟后音频静默断流** 或全端口组播泛洪。 |
| 2 | **全局禁用 IEEE 802.3az EEE** | **所有媒体端口强制关闭 EEE（Energy Efficient Ethernet / Green Ethernet）**；严禁使用无法关闭 EEE 的非网管交换机。 | LPI 休眠/唤醒引入微秒至毫秒级非对称抖动，导致 **PTP 失锁、突发爆音或丢包**。 |
| 3 | **DSCP 严格优先级队列（Strict Priority）** | `PTP/时钟` 映射至最高严格优先级队列，`实时音频 RTP` 次高，`控制/mDNS (224.0.0.251)` 走常规队列；放宽广播/多播风暴抑制（Storm Control）阈值。 | PTP 与高码率音视频同队列引发时钟漂移；风暴抑制过严会误杀高通道多播流与 mDNS 发现。 |
| 4 | **PTP 版本对齐与冗余物理隔离** | 区分 PTPv1（Dante 原生）、PTPv2（AES67/ST 2110/DDM）与 gPTP 802.1AS（AVB/Milan）；ST 2022-7 / Dante / Milan 的 **Primary (Red) 与 Secondary (Blue)** 必须物理或独立 ISL 组隔离，严禁环路互联。 | 跨网环路或双时钟域混跑引发 BMCA 抢主、双腿同源失效或无声。 |

---

## 2. 八大管理型交换机配置矩阵与官方直链

> 按具体硬件型号、Avnu 认证、PTPv2 硬件 BC/TC 与深浅缓存拆分的详细选型表请参见 [`switches-matrix.md`](switches-matrix.md)。

| 厂商 / 系列 | IGMPv2/v3 & Querier | EEE (802.3az) | DSCP 队列与预设 | PTP / AVB-Milan 支持 | 已知踩坑 |
|---|---|---|---|---|---|
| **Netgear AV Line** (`M4250` / `M4300` / `M4350`) | AV UI 模板自动开 Snooping/Fast Leave；跨机用 **IGMP Plus™** + Auto-Trunk | AV 模板自动关闭媒体口 EEE | `Audio Dante` / `AES67 Audio` / `Audio Video AVB` / `AVB MILAN` / `Audio Video SMPTE` 一键配 QoS；NMOS 走控制 VLAN + mDNS | M4250/M4350 支持 AVB/Milan（部分型号需授权，M4300/M4500 **不支持** AVB）；特定 M4350 SMPTE 型号支持 PTPv2 BC/GM (`SMPTE-2059-2`)；`Hybrid` 模板支持 M4350 核心 + AES67 边缘 | M4300 不支持 AVB；多台 Milan 仅设一台 gPTP GM（`Priority1/2=8`，默认 248） |
| **Luminex GigaCore** (`10` / `14R` / `16Xt` / `26i` / `30i`) | 基于 **Groups**（类 VLAN）隔离，组内自动管理多播 | 媒体组默认优化低延迟 | 组/端口按预设自动映射高优先级队列；配合 **Araneo** 拓扑与时钟监控 | 并发独立支持 **gPTP (802.1AS)** 与 **PTPv2 BC/TC/Replicate**（AES67 / SMPTE / AES-SMPTE Interop）；Gen2 v1.8.0+ 支持 **Milan Operating Mode**（Auto/Primary/Secondary 防误插色标告警） | 自定义 Group 2+ 默认**不开启** `AVB Enabled`，需手动勾选并确保 ISL Trunk 同组 |
| **Cisco** (`CBS350` / `Catalyst 9200/9300/9400`) | CBS350 需在 `Multicast > Properties` 同开 **Bridge Multicast Filtering** + Snooping + Querier；Cat9k 用 `ip igmp snooping [vlan N] querier` | CBS350 在 `Green Ethernet > Properties` 关闭；Cat9k 端口关闭 EEE | `mls qos trust dscp` + `policy-map` 将 CS7/EF 设为 `priority level 1` | Cat9300/9400 支持原生 `avb` (802.1AS) 与 `ptp mode boundary delay-req` / `e2etransparent`；Cat9200 AVB 受硬件限制；CBS350 支持基础 PTP/QoS | Cat9300 堆叠 SSO 切换不无缝同步运行态 PTP（会重收敛）；部分上行/管理口不支持硬件时间戳 |
| **Arista M&E** (`7050X` / `7280R/R2/R3`) | IGMPv2/v3 Snooping + PIM-SM/SSM（Spine-Leaf 组播路由） | 数据中心媒体端口禁用节能休眠 | 硬件时间戳 + 严格优先级队列保护 PTP（EF/CS7），防 ST 2110 视频微突发拥塞 | EOS 原生支持 **SMPTE ST 2059-2** 与 AES67 PTPv2 Boundary Clock（推荐 Multicast Sync/Announce + Unicast Delay-Req/Resp） | 7050X 浅缓存适合 Leaf，大规模 ST 2110 Spine 需 7280R 深缓存防丢包 |
| **Extreme Networks** (`EXOS` / `VOSS`) | `enable igmp snooping [querier] vlan <name>` | `configure ports <list> eee off` | `enable diffserv-aware` + `map diffserv codepoint 46 to qosprofile 7` | `enable avb`（需 AVB Feature Pack 授权）+ `enable network-clock ptp`（需 Network Timing 授权） | AVB 与 PTP 均需单独 License；未开授权命令不生效 |
| **Ubiquiti UniFi** (`Pro` / `Enterprise AV`) | Networks 中开启 IGMP Snooping，调松风暴抑制防误杀 | 关闭端口级 Green Ethernet/省电 | 端口配置开启 **Pro AV** 预设（自动映射 Dante/AES67/ST 2110 DSCP） | Enterprise AV (EAV) 系列支持多交换机 PTP 同步 | Storm Control 阈值过严易丢包 |
| **Hirschmann** (`HiOS`) | `Advanced > IPMC > IGMP Snooping` 开 IGMPv2 + Querier；Unknown Multicast 设 `Send to Query Ports` | `Port Settings > EEE` 全局/端口禁用 | DiffServ/CoS 将 PTP 映至 Queue 7、Audio 映至 Queue 6 | `Time > PTP` 支持 `v2-boundary-clock` / `v2-transparent-clock`（Dante PTPv1 建议 TC 防跨 VLAN 篡改） | 修改后必须执行 Save Configuration 持久化；MRP/HIPER-Ring 需配静态 Router Port |
| **Juniper** (`EX` / `Junos OS`) | `set protocols igmp-snooping vlan <name> querier-election` | `ether-options no-energy-efficient-ethernet` | `class-of-service schedulers ... priority strict` 绑定 `expedited-forwarding` | `set protocols ptp profile-type aes67` / SMPTE（支持 BC/OC/TC） | 需按具体 EX 型号核对硬件时间戳与 PTP Profile 支持矩阵 |

### 官方交换机配置文档直链（HTTP 200 实测）

- **Audinate Dante 跨厂商交换机配置指南 (v7.1 PDF)**：https://www.getdante.com/wp-content/uploads/2026/07/Information-for-Network-Admins-v7.1.pdf
- **Netgear AV Line 预设模板总览**：https://kb.netgear.com/000070430/Overview-of-preconfigured-AV-profile-templates
- **Netgear ProAV 配置示例指南 (PDF)**：https://www.downloads.netgear.com/files/ProAV/Configuration_Example_Guide_ProAV_Installations.pdf
- **Luminex GigaCore PTPv2 Boundary Clock**：https://support.luminex.be/portal/en/kb/articles/feature-ptpv2-boundary-clock
- **Luminex GigaCore Milan Operating Mode**：https://support.luminex.be/portal/en/kb/articles/milan-operating-mode
- **Luminex GigaCore Avid S6L / AVB 指南**：https://support.luminex.be/portal/en/kb/articles/gigacore-switches-and-avid-s6l
- **Cisco CBS250/350 与 Catalyst 9300 AVB/PTP 配置指南**：`www.cisco.com` 受 Akamai WAF 限制对自动化抓取返回 HTTP 403，请在浏览器访问 Cisco 文档门户检索 *CBS 250/350 Administration Guide*、*Catalyst 9300 AVB Configuration Guide* 与 *Catalyst 9300 PTP Configuration Guide*。
- **Arista M&E PTP 白皮书 (PDF)**：https://www.arista.com/assets/data/pdf/Whitepapers/ME-PTP-White-Paper.pdf
- **Arista PTP Webinar Follow-Up (PDF)**：https://www.arista.com/assets/data/pdf/Whitepapers/Arista-PTP-Webinar-2023-Follow-Up.pdf
- **Extreme Networks EXOS AVB 指南**：https://documentation.extremenetworks.com/exos_32.4/GUID-257C36D6-60C8-44FC-B467-16BE993A714C.shtml
- **Extreme Networks EXOS PTP / Network Clock 指南**：https://documentation.extremenetworks.com/FLR_31.3/GUID-34246DD4-0093-4921-B005-2861382A7063.shtml
- **Hirschmann HiOS 参考手册集合 (PDF)**：https://www.doc.hirschmann.com/pdf/ManualCollection_RSP_HiOS-2A-10300_en.pdf
- **Juniper Feature Explorer (PTP)**：https://apps.juniper.net/feature-explorer/feature/7163
- *受限站点说明*：Ubiquiti UniFi 帮助中心（`help.ui.com`）与 Belden 主站部分 PDF（`belden.com`）在核验时返回 HTTP 403，未列直链。

---

## 3. 跨生态 AoIP 互通桥接速查

### 3.1 L3 IP 音频生态（Dante ↔ AES67 ↔ ST 2110-30 ↔ RAVENNA ↔ Livewire+ ↔ WheatNet-IP）

| 生态组合 | 时钟与域 | 发现 / 绑定机制 | 关键互操作约束 |
|---|---|---|---|
| **Dante ↔ AES67 / ST 2110-30** | Dante 原生 PTPv1；启用 AES67/ST 2110-30 模式后切为 PTPv2（ST 2059-2） | Dante Controller v4.17+ 支持直接导入/导出 SDP 文本（无需强制 DDM） | 统一 48 kHz；Level A `1 ms`（48 samples）或 Level C `125 µs`；Dante AES67 默认组播受 `239.69.x.x` 约束 |
| **RAVENNA (Merging/Lawo) ↔ AES67 / Dante** | PTPv2（Default / AES67 / ST 2059-2 Profile） | ANEMAN / SAP / mDNS 或手动 SDP 交换 | RAVENNA 为 AES67 超集；跨 Dante 需对齐 `1 ms` 封包、L24 / 48 kHz 与组播地址段 |
| **Livewire+ ↔ WheatNet-IP (AES67)** | 共享外部 PTPv2 Grandmaster；Wheatstone Navigator 设 `PTP-AES67`（需免费 PTP 授权） | WheatNet-IP 不解析 SAP/mDNS，需手动配 Multicast IP + UDP 端口 + SDP | **严禁地址冲突**：`239.192.0.0`/.1（Livewire Ch1/2）在 WheatNet-IP 中保留给时钟节拍器，Livewire 流必须避开；GPIO/PAD 不跨 AES67 边界 |

**官方跨生态互通指南直链（HTTP 200 实测）：**
- Audinate Dante AES67 & ST 2110 Technical Dive (PDF)：https://www.getdante.com/wp-content/uploads/2025/02/DanteInteroperabilityAES67ST2110-TechnicalDive-20240212.pdf
- Audinate Dante ST 2110-30 & AES67 Support Updates (2026 PDF)：https://www.getdante.com/wp-content/uploads/2026/01/Public-DanteST2110-30AES67SupportUpdates.pdf
- Audinate DDM AES67 & SMPTE Domains：https://dev.audinate.com/GA/ddm/userguide/1.7/webhelp/content/appendix/aes67_and_smpte_domains.htm
- Audinate Dante Controller Clock Config：https://dev.audinate.com/GA/dante-controller/userguide/webhelp/content/clock_config_tab.htm
- RAVENNA / AES67 / ST 2110 Comparison V03 (PDF)：https://www.ravenna-network.com/wp-content/uploads/2024/04/RAVENNA_RAVENNA-AES67-ST-2110-Comparison_V03.pdf
- RAVENNA Practical Guide to AES67 (Part 2)：https://www.ravenna-network.com/your-practical-guide-to-aes67-part-2-2/
- Merging Configure Merging & AES67 Devices (PDF)：https://www.merging.com/uploads/assets/Installers/ravenna/Configure%20Merging%20and%20AES67%20Devices.pdf
- Telos Alliance Livewire+ AES67：https://www.telosalliance.com/livewire-aes67-aoip-networking
- Wheatstone Telos VX ↔ WheatNet-IP AES67 KB：https://support.wheatstone.com/portal/en/kb/articles/how-to-set-up-telos-vx-with-wheatnet-ip-using-aes67-6-12-2024
- JT-NM TR-1001-1（v1.1 PDF / 主页）：https://static.jt-nm.org/documents/JT-NM_TR-1001-1_2020_v1.1.pdf ｜ https://www.jt-nm.org/tr-1001-1

### 3.2 L2 确定性网络（Milan ↔ 传统 AVB / MOTU / RME / macOS）

| 维度 | Milan / AVB 混网基线与约束 |
|---|---|
| **底层协议与 QoS** | 依赖 IEEE 802.1AS (gPTP)、802.1Qav (CBS)、802.1Qat (MSRP) 与 1722 (AVTP)；**无需手动配置 DSCP QoS**，但必须使用 AVB/TSN 认证交换机（或具备内置 Milan 交换芯片的桥接端站，如 MOTU 16A/848/10pre）。 |
| **macOS Direct AVB 限制** | 原生 CoreAudio AVB（通过 Audio MIDI Setup）不支持 44.1 / 88.2 / 176.4 kHz，无法与第三方内核驱动混用，且系统重启后不自动保留部分直连 AVB 绑定设置。 |
| **拓扑与冗余** | 推荐星型拓扑，100M 链路最多 7 跳 / 1G 链路最多 14 跳；Milan 冗余采用物理双网隔离（Primary/Secondary 独立交换机与独立 gPTP Grandmaster）。 |

**官方 Milan / AVB 指南直链（HTTP 200 实测）：**
- d&b audiotechnik TI 370 (Milan / AVB PDF)：https://www.dbaudio.com/assets/products/downloads/ti/dbaudio-technical-information-ti370-1.3-en.pdf
- Meyer Sound Managing AVB Networks：https://docs.meyersound.com/products/en/user-guide---managingavbnetworks.html
- RME Milan-Certified Firmware Tech Info：https://rme-audio.jp/knowledge-base/tech-info/milan-certified-firmware/
- MOTU Direct AVB Limitations (macOS)：https://motu.com/techsupport/technotes/direct-avb-limitations
- MOTU 16A/848/10pre Milan Certification：https://motu.com/en-us/news/16a-848-and-10pre-audio-interfaces-now-milan-certified/
- Apple Audio MIDI Setup AVB Guide：https://support.apple.com/guide/audio-midi-setup/browse-your-network-for-an-avb-device-amsavb001/mac
- UNH-IOL TSN/ProAV (Milan) Test Plans：https://www.iol.unh.edu/testing/tsn/proav/test-plans
- *受限站点说明*：`milanav.com` 在核验时返回 HTTP 403，未列直链。

---

## 4. PTPv1 vs PTPv2 / Domain 0 vs 127 / DSCP 46 冲突对照与现场排障

### 4.1 时钟版本、Domain 与 DSCP 冲突矩阵

| 协议 / 模式 | PTP 版本 | 默认 Domain | PTP DSCP | Audio (RTP) DSCP | 冲突点与工程对策 |
|---|---|---|---|---|---|
| **Dante Native** | PTPv1 (1588-2002) | `0` | **56** (CS7) *(部分文档标 CS6/48)* | **46** (EF) | **EF=46 撞车**：与 AES67/Q-LAN 的 PTP=46 落入同一队列，高音频负载下挤占时钟包 |
| **Dante AES67 模式 (v4.2+)** | PTPv2 (1588-2008) | `0`（DDM/手动可配 0–127） | **46** (EF) | **34** (AF41) | 与标准 AES67 对齐；旧版 v4.2 前固件 Audio 仍为 46 |
| **AES67 / Q-LAN (Q-SYS)** | PTPv2 (1588-2008) | `0`（支持 0–127） | **46** (EF) | **34** (AF41) | Q-SYS 可将 QoS Preset 切换为 Audinate 模式以对齐 Dante |
| **ST 2110-30 / RAVENNA (Lawo/DirectOut)** | PTPv2 (ST 2059-2) | `0` 或 `127`（广播常用） | **46** (EF) 或 **48** (CS6) | **34** (AF41) 或 **46** (EF) | 端节点普遍支持自定义 DSCP；Domain 0 与 Dante PTPv1 混网时需隔离或迁至非 0 域 |

### 4.2 现场 4 步排障清单

1. **单 Grandmaster 核查**：确认全网/全 VLAN 仅存在 1 台权威主时钟；非 Master 节点（尤其 ST 2110 / Dante 端站）开启 `Follower Only`，阻止 BMCA 异常抢主。
2. **PTPv1/v2 隔离或桥接**：禁止在同一扁平广播域无桥接混跑 PTPv1 (`Domain 0`) 与 PTPv2 (`Domain 0`)；使用支持双协议的主时钟/边界时钟，或将 PTPv2 迁移至 Domain `1–127`（如广播常用 `127`）。
3. **DSCP 队列对齐**：优先将 Dante 固件升级至 `>= v4.2`（使 Audio 切至 AF41/34）；或调整 Q-SYS/DirectOut/Sonifex 端 DSCP；若旧设备不可改，在交换机入口按 `UDP 319/320` 重标 DSCP 或拆分独立 VLAN。
4. **组播防洪复核**：确认交换机开启 IGMPv2/v3 Snooping 且有唯一 IGMP Querier，排除组播泛洪导致的“伪丢时钟/间歇爆音”。

### 官方白皮书与对照表直链（HTTP 200 实测）

- Q-SYS QoS Settings Across Q-LAN, Dante, and AES67：https://support.qsys.com/en_US/awareness/awareness-%7C-quality-of-service-settings-across-qlan-dante-and-aes67
- Luminex QoS DSCP Mapping Table：https://support.luminex.be/portal/en/kb/articles/qos-dscp-mapping-table
- DirectOut AES67 Stream Setup & DSCP (PDF)：https://www.directout.eu/wp-content/uploads/2021/09/info_aes67_stream_setup.pdf
- AIMS / DirectOut IP Showcase Real-Life AES67 (PDF)：https://aimsalliance.org/wp-content/uploads/2023/09/1000-Claudio-Becker-Foss-IPShowcase_DirectOut_AES67_RealLife.pdf
- Sonifex Guide to Media Networking (AVN PDF)：https://sonifex.co.uk/wp-content/uploads/2026/02/avn_guide.pdf
- RAVENNA AoIP Transport & Sync Fundamentals (PDF)：https://www.ravenna-network.com/wp-content/uploads/2021/11/AoIP-Transport-Synchronization-Fundamentals-in-a-Nutshell.pdf
- Shure Dante & AES67 Multicast Groups (PDF)：https://content-files.shure.com/KnowledgeBaseFiles/Dante_and_AES67_Multicast_Groups.pdf
