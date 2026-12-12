# AoIP 交换机具体型号 × 协议支持矩阵

> **核验日期：`2026-12-13`**（按具体硬件型号与固件/授权边界划分；本文档所有官方直链均经实抓确认 HTTP 200，对返回 HTTP 403/429 或 JS 挑战的站点已诚实标注受限说明，未编造或强塞失效链接。通用 4 条交换机硬基线、跨生态桥接与 DSCP/PTP 排障请参见 [`switches-clocking-and-interop.md`](switches-clocking-and-interop.md)。）

---

## 1. 三个选型核心维度

在为 AoIP（AES67 / ST 2110 / Dante / RAVENNA / AVB / Milan）挑选管理型交换机时，必须先厘清以下三条硬边界：

1. **Avnu AVB 交换机认证 vs Milan 终端认证**
   - Avnu Alliance 对**交换机**颁发的是 **Avnu AVB 桥接认证**（要求硬件完整支持 IEEE 802.1AS gPTP + 802.1Qav CBS 整形 + 802.1Qat MSRP/MVRP 流预留），而 **Milan** 认证面向终端设备（部分交换机在 AV UI 中内置 Milan 模板并通过 Avnu AVB 认证）。仅支持 QoS 或普通 PTPv2 的交换机无法替代 AVB/TSN 认证交换机。
2. **硬件 PTPv2 BC/TC vs 仅 QoS 优先**
   - **Boundary Clock (BC)** 与 **Transparent Clock (TC)** 依赖交换机 ASIC 硬件时间戳消除多跳排队抖动，是 SMPTE ST 2110 / ST 2059-2 与多跳高精度 AES67 的硬前提；仅靠 DSCP 严格优先级队列（无硬件时间戳）只能在单跳或轻载 Dante/AES67 场景下勉强工作，跨多跳或混跑视频突发时极易导致 PTP 失锁。
   - **互斥注意**：在多数 Pro-AV 交换机（如 NETGEAR M4250/M4350）上，**同一 VLAN 内不可同时启用 AVB (gPTP) 与 PTPv2 TC/BC**，必须按 VLAN/Group 物理或逻辑隔离。
3. **浅缓存 Leaf vs 深缓存 VOQ Spine**
   - **浅/中缓存共享内存交换机**（如 Arista 7050X3 ~32 MB）适合接入 **ST 2110-21 Narrow Senders**（FPGA 网关、摄像机等平滑发包硬件）作 Leaf 层；
   - **深缓存 VOQ 交换机**（如 Arista 7280R3 GB 级缓存）用于吸收 **Wide Senders**（软件编码器、服务器多流微突发），作大规模 ST 2110 Spine 层防丢包。

---

## 2. (A) Pro-AV / 巡演 / Milan-AVB 交换机型号矩阵

| 厂商 / 系列 | 具体型号 / 世代 | AVB / Milan (802.1AS/Qav/Qat) | PTPv2 (IEEE 1588-2008) / ST 2110 | 核心架构 / 授权与工程踩坑 |
|---|---|---|---|---|
| **NETGEAR AV Line** | **M4250** 全系 | **原生支持**（免额外授权，内置 Milan 模板） | 仅 1-step E2E **TC**；**不支持 BC/GM 与 ST 2110** | AVB VLAN 内不可同时启用 PTP-TC（gPTP 与 PTPv2 时间戳互斥） |
| **NETGEAR AV Line** | **M4300 / M4500** (`M4500-32C`, `M4500-48XF8C`) | **不支持 AVB/Milan** | 支持 1-step E2E **TC**（支持 Dante/AES67；**无硬件 BC/GM**） | 适合作为非 AVB 的高速 25G/100G 汇聚/Spine（配合 TC 或外置 GM） |
| **NETGEAR AV Line** | **M4350** 标准款 vs 广电款 | **全系原生支持**（免授权；**不支持堆叠内开 AVB**，支持 LAG） | 标准款仅 **TC**；仅 **8 款**带硬件 **PTPv2 BC/GM（支持 ST 2059-2 / ST 2110）**：`M4350-8M2V`, `M4350-16M4V`, `M4350-24M4X4V`, `M4350-24F4X`, `M4350-16V4C`, `M4350-40X4C`, `M4350-40F4C`, `M4350-16C` | 同一 VLAN 内 AVB 与 PTPv2 BC 不可混用；ST 2110 必须认准上述 8 款硬件 BC 型号 |
| **Luminex GigaCore** | **Gen1**：`10`（停产）, `14R`, `16RFO`, `16Xt`, `26i` | 需固件 **v2.8.0+**（免授权） | 支持 PTPv2（需按 Group/VLAN 隔离） | Gen1 开启 AVB 后禁用 MultiLinkX 聚合、限制铜口 SFP 且 MTU 限 1522B；自定义 Group 2+ 需手动勾选 `AVB Enabled` |
| **Luminex GigaCore** | **Gen2 (10G)**：`30i`, `10i`, `16i`, `18t`, `20t` | **Avnu 官方认证**，开箱支持 Milan + Araneo 编排（含 Milan Operating Mode 防误插色标告警） | 原生硬件时间戳，支持 PTPv2 **BC/GM** 与 AVB 跨 VLAN 共存 | 无 Gen1 硬件瓶颈，支持 PoE++ (802.3bt) 与 RlinkX 毫秒级冗余切换 |
| **L-Acoustics** | **LS10** | **Avnu/Milan 生态认证**（IEEE 802.1BA-2011），最高 150 流 | 支持 gPTP GM，非通用 ST 2110 核心 | 8×etherCON + 2×SFP，**5 秒极速启动**，半宽 1U 便于双机红蓝冗余网并排上机架 |
| **MOTU** | **AVB Switch** | **IEEE 802.1 AVB/TSN**（6×1G RJ45，最高 512 流） | 仅 gPTP（非 ST 2110 / PTPv2 BC） | 桌面/半宽轻量扩展；注意 PreSonus StudioLive 文档明确**不支持**混用 MOTU 交换机 |
| **PreSonus** | **SW5E** | **IEEE 802.1AVB**（含 802.1AS/Qat，StudioLive III 支持 Milan） | 仅 gPTP | 5×etherCON（前 4 口支持 802.3at PoE，第 5 口非 PoE 级联） |

---

## 3. (B) 企业级 / 数据中心 / 广电 ST 2110 与工业交换机型号矩阵

| 厂商 / 系列 | 具体型号 | AVB / Milan | PTPv2 硬件时间戳 / 时钟模式 | 缓存、授权与工程关键差异 / 避坑 |
|---|---|---|---|---|
| **Cisco Catalyst / CBS** | **Catalyst 9200 / 9200L** & **CBS350** | **不支持** | **无硬件 PTPv2 时间戳**（仅 SNTP/软件辅助） | **严禁用于 ST 2110 或多跳高精度 AES67**；CBS350 需同开 Bridge Multicast Filtering + Snooping + Querier |
| **Cisco Catalyst** | **9300 / 9400 / 9500** | **支持**（IOS XE 16.8.1a+，需 **Network Advantage** 授权） | **UADP ASIC** 硬件时间戳，支持 **BC / TC / OC** | **不支持堆叠与 EtherChannel 下开 AVB**；启用 SDA Fabric 叠加会破坏硬件 PTP；堆叠 SSO 切换会触发 PTP 重收敛 |
| **Cisco Industrial** | **IE-3300 / IE-4000** | IE-4000 支持 802.1AS（IE-3300 视镜像） | 工业 ASIC/FPGA 硬件时间戳，支持 **TC / BC**（含电力 C37.238） | 仅 1G/10G 工业导轨场景，无 25G/100G 广电 ST 2110 无阻塞容量 |
| **Arista M&E** | **7050X (7050X3)** | 不主打 AVB | 硬件时间戳，EOS 原生支持 **PTPv2 BC**（SMPTE 2059-2） | 中等动态共享缓存（~32 MB），适合 **ST 2110-21 Narrow Senders**（FPGA 网关/摄像机）Leaf 层 |
| **Arista M&E** | **7280R3 / 7020R** | 不主打 AVB | 硬件时间戳，EOS 原生支持 **PTPv2 BC**（SMPTE 2059-2） | **7280R3 超深 VOQ 缓存（GB 级）** 吸收 **Wide Senders** 软件突发，作 Spine；7020R 作高性价比深缓存接入 Leaf |
| **NVIDIA Spectrum** | **SN2000** (Sp-1) / **SN3000** (Sp-2) / **SN4000** (Sp-3) | 不主打 AVB | **全硬件 PTP 卸载（~10 ns 精度，TC 内部误差 <4 ns）**，Onyx 原生 `ptp profile smpte` **BC/TC**；Cumulus/SONiC 用 `ptp4l` | **WJH (What Just Happened)** 硬件遥测秒级定位丢包；SN2000 短机身适合转播车，SN3000/4000 支撑大规模 100G/400G ST 2110 |
| **Extreme Networks** | **X440-G2** | 需单独购买 **AVB Feature Pack** 授权 | 支持 gPTP (802.1AS)；48 口版 AVB **仅限端口 1–24 与 51–52（光口）** | 遗留非 Universal 硬件，端口物理受限且 AVB/PTP 均需单独 License |
| **Extreme Networks** | **5420 / 5520** (Universal) | 运行 **Switch Engine (EXOS)** 时 **Base 授权原生内置 AVB**（免额外买 Key） | 支持 gPTP (802.1AS) / MSRP / MVRP | Universal 双人格硬件：切换至 Fabric Engine (VOSS) 时不走 EXOS AVB 栈 |
| **Hirschmann (Belden)** | **RSP / GRS / BOBCAT (BRS)** | 运行 HiOS，支持 **802.1AS gPTP + TSN (802.1Qbv)** | 硬件时间戳，支持 **PTPv2 Two-Step TC 与 BC** | 工业默认风暴抑制会误杀高频 PTP/音频多播；TSN/高级功能需对应 HiOS 授权；修改后必须 Save Configuration |
| **Juniper** | **EX4300 / EX4400** | 不主打 AVB | EX4300-MG (Junos 21.4R1+) 与 EX4400 (21.3R1+) **仅支持 TC，不支持 BC** | EX Virtual Chassis 主备切换与 ERPS 环网易致接口锁死在 `discarding` 态 |
| **Juniper** | **QFX5120** (`-32C/-48T/-48Y/-48YM`) | 不主打 AVB | Junos 20.4R1+/21.2R1+ 支持 **TC 与 BC** | 部分 Broadcom 芯片版本在 two-step 主端口存在版本限制，选型前必查 Feature Explorer |

### 消费/SMB 边界交换机明确限制与避坑表（MikroTik / Ubiquiti UniFi）

| 厂商 / 系列 | 具体型号 / 固件要求 | 协议与硬件时间戳边界 | 必须知晓的工程避坑 |
|---|---|---|---|
| **MikroTik** | **CRS3xx / CRS5xx**（RouterOS v7：`CRS5xx` 需 **v7.16+**；`CRS320/326-4C` 需 **v7.17+**） | `/system/ptp` 支持 `802.1as` / `aes67` / `smpte2059` 配置与特定芯片 **2-step OC/BC** 硬件时间戳（`MGMT` 口不支持）；**无完整 Avnu MSRP/Qav 认证** | 1. **SwOS 无高级 PTP 菜单**，必须跑 RouterOS v7。<br>2. 配置失误触发回退 CPU 转发会瞬间 100% 满载丢音。<br>3. **Dante 原生使用 PTPv1，在 MikroTik 上配置 PTPv2 对原生 Dante 无效**。 |
| **Ubiquiti UniFi** | **Pro / Pro Max** vs **Enterprise AV (EAV)**（UniFi OS 8.4.59+ / 固件 7.1.26+） | **不支持完整 Avnu AVB/Milan**；标准 Pro/Pro Max 仅提供 QoS 优先 + 泛洪（**无硬件 PTP**）；**仅 EAV 系列**支持硬件 **PTP GM/BC/TC** | 1. “Pro AV” 为黑盒预设模板，深度排障仍需进 CLI。<br>2. **未显式配置唯一 IGMP Querier 时，多播流数分钟后断流或全网泛洪**。<br>3. 必须关闭端口级 **EEE (802.3az)** 并调松 Storm Control 阈值。 |

---

## 4. 已验证官方手册、标准与开源参考直链（HTTP 200）

### 厂商产品页与配置白皮书

- **NETGEAR AV Network Solutions（官方选型入口）**：https://www.netgear.com/av/
- **NETGEAR ProAV 配置示例指南 (PDF)**：https://www.downloads.netgear.com/files/ProAV/Configuration_Example_Guide_ProAV_Installations.pdf
- **Luminex GigaCore 全系 / 30i / 10 官方产品页**：https://www.luminex.be/products/gigacore/ ｜ https://www.luminex.be/products/gigacore/gigacore-30i/ ｜ https://www.luminex.be/product/gigacore-10/
- **Luminex GigaCore PTPv2 Boundary Clock / Milan Operating Mode KB**：https://support.luminex.be/portal/en/kb/articles/feature-ptpv2-boundary-clock ｜ https://support.luminex.be/portal/en/kb/articles/milan-operating-mode
- **L-Acoustics LS10 官方产品页**：https://www.l-acoustics.com/products/ls10/
- **MOTU AVB Switch 官方产品页**：https://motu.com/en-us/products/avb/avb-switch/
- **Arista M&E PTP 白皮书 & Webinar Follow-Up (PDF)**：https://www.arista.com/assets/data/pdf/Whitepapers/ME-PTP-White-Paper.pdf ｜ https://www.arista.com/assets/data/pdf/Whitepapers/Arista-PTP-Webinar-2023-Follow-Up.pdf
- **NVIDIA Ethernet Switching (Spectrum SN2000/3000/4000)**：https://www.nvidia.com/en-us/networking/ethernet-switching/
- **Extreme Networks 5520 / 5420 / X440-G2 官方产品页**：https://www.extremenetworks.com/products/switches/universal-switches/5520 ｜ https://www.extremenetworks.com/products/switches/universal-switches/5420 ｜ https://www.extremenetworks.com/products/switches/extremexos-switches/x440-g2
- **Extreme Networks EXOS AVB / PTP 指南**：https://documentation.extremenetworks.com/exos_32.4/GUID-257C36D6-60C8-44FC-B467-16BE993A714C.shtml ｜ https://documentation.extremenetworks.com/FLR_31.3/GUID-34246DD4-0093-4921-B005-2861382A7063.shtml
- **Hirschmann HiOS 参考手册集合 (PDF)**：https://www.doc.hirschmann.com/pdf/ManualCollection_RSP_HiOS-2A-10300_en.pdf
- **Juniper Feature Explorer (PTP) & HPE/Juniper EX4400 官方页**：https://apps.juniper.net/feature-explorer/feature/7163 ｜ https://buy.hpe.com/us/en/networking/juniper-solutions/juniper-switching-solutions/juniper-ex4400-line-of-switches/p/1014920181
- **MikroTik RouterOS 官方文档门户**：https://manual.mikrotik.com/
- **Audinate Dante 交换机配置指南 (v7.1 PDF) & 技术资源目录**：https://www.getdante.com/wp-content/uploads/2026/07/Information-for-Network-Admins-v7.1.pdf ｜ https://www.getdante.com/resources/catalog/?_ct_resource_category=97

### 设施标准与开源参考实现

- **EBU Tech 3371 — *Minimum User Requirements to Build and Manage an IP-Based Media Facility***：https://tech.ebu.ch/docs/tech/tech3371.pdf
- **AMWA NMOS Specifications**：https://specs.amwa.tv/nmos/
- **IETF RFC 7273 — *RTP Clock Source Signalling***：https://datatracker.ietf.org/doc/html/rfc7273
- **Avnu/OpenAvnu & `linuxptp`（TSN / Linux PHC PTPv2 参考实现）**：https://github.com/Avnu/OpenAvnu ｜ https://github.com/richardcochran/linuxptp

### 受限未列 URL 站点说明（实抓非 HTTP 200）

- 以下官方站点在 `2026-12-13` 核验时返回访问受限状态，未收录其具体 URL：`avnu.org`（HTTP 403）、`cisco.com` 配置指南（HTTP 403）、`help.ui.com` UniFi Pro AV 文档（HTTP 403）、`presonus.com` SW5E 产品页（HTTP 429）、`aes.org` AES67 标准页（HTTP 403）、`belden.com` 主站部分 PDF（HTTP 403）、`arista.com` 媒体方案 HTML 页（JS Client Challenge）。
