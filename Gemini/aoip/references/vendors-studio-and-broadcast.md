# 录音室转换器、专业接口、广电控台、主时钟与分析仪 AoIP 厂商导览

- **适用范围**：母带/录音室顶级转换器、专业音频接口与录音/现场调音台、广电控台/矩阵内通/监听/电台播控，以及广电/录音室主时钟与测试测量仪表。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓验证返回 HTTP 200 的官方产品页、在线手册门户、知识库及 PDF 直链；遇 HTTP 403/429、登录墙或连接超时的站点均如实标注受限状态，不编造或猜测 URL。

---

## 一、母带与录音室顶级转换器

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Merging Technologies** | Anubis SPS, Hapi MkII/MkIII, Horus, VAD / MAD | **RAVENNA / AES67 / ST 2110-30 / -31 / ST 2022-7 / NMOS (IS-04/IS-05)**；Hapi MkIII 可选 **Dante Ready™** | Anubis 最高 256×256ch，Hapi MkIII 双 V3 槽（最高 128ch MADI / 16ch 模拟），VAD 达 136ch；44.1–384 kHz（DXD/DSD256）；PTPv2；Anubis SPS 与 Hapi MkIII 支持双网口 ST 2022-7 Class C 无缝冗余或 Switch 模式 | 跨厂商 AES67/2110 建议使用 ANEMAN 或 NMOS IS-04/IS-05 编排；macOS 运行 VAD 建议采用 Thunderbolt-to-Ethernet 适配器替代不稳定 USB 网卡 |
| **DirectOut** | PRODIGY.MP / PRODIGY.MC, MAVEN.A, EXBOX.RAV, MONTONE.42（注：`EXBOX.BLDS` 为纯 **MADI** 冗余切换器，无 AoIP） | **RAVENNA / AES67 / ST 2110-30 / -31 / ST 2022-7 / NMOS**；PRODIGY / MAVEN.A 经网络模块另支持 **Dante** 与 **SoundGrid** | PRODIGY 系列高密度多卡槽（最高 320ch 模拟/数字 + 多网口）；EXBOX.RAV / MONTONE.42 为 64ch MADI↔AoIP；44.1–192 kHz；PTPv2（ST 2059-2）；双网口 ST 2022-7 + FastSRC / EARS™ 冗余 | RAV.IO / EXBOX.RAV 与 Dante 互通须开启 Dante AES67 模式并用 FastSRC 隔离异步时钟；接入 ST 2110 须对齐 IGMPv3 与 PTPv2 配置 |
| **Focusrite RedNet** | A16R MkII, D16R MkII, AM2, PCIeR, Red 16Line / 8Line / 4Pre | **Dante / AES67**；**ST 2110-30**（须配合 Dante Domain Manager / DDM） | A16R/D16R MkII 16ch（+2ch AES3），AM2 2ch PoE 监听，PCIeR 128ch@96k / 64ch@192k，Red 16Line 64ch Dante；44.1–192 kHz / 24-bit；A16R/D16R/PCIeR 具备双网口主备冗余与双电源 | RedNet PCIeR 仅传音频流，控制面（RedNet Control 2）须走主机独立网卡；ST 2110-30 与跨子网路由依赖 DDM |
| **DAD / NTP Technology** | AX64, AX32, AX Center, Core 256 | **Dante / AES67 / ST 2110-30**（经 DADman 5.8.2+ 与 Dante 固件 v4.2.7+） | AX64 / AX Center / Core 256 均达 256ch Dante（@48k）+ 256ch TB3；44.1–192 kHz（高倍频通道折半）；PTPv2（ST 2059-2 / AES67）；支持双网口 Dante 冗余与可选 Dante SRC 卡 | 与非 Dante AES67/ST 2110 互通时在 DADman / Dante Controller 配多播前缀、RTP 端口与包时间（1ms / 125µs），Dante SRC 卡可解决异频同步 |
| **Avid** | MTRX II, MTRX Studio | **Dante / AES67 / ST 2110-30**（经 DADman 5.8.2+ 固件升级） | MTRX II：256ch@48k / 128ch@96k / 64ch@192k Dante；MTRX Studio：64ch@48–192k Dante；PTPv2；MTRX II 支持多卡槽扩展与双网口冗余 | 底层由 DAD 架构驱动，Dante/AES67/2110 流与监控矩阵须在 DADman 与 Dante Controller 间协同配置 |
| **Antelope Audio** | Galaxy 32/64 Synergy Core（注：`Orion 32+ Gen 4` 仅 TB3/USB/MADI，**无** AoIP/Dante） | **Dante / AES67**（经 Dante Controller 启用 AES67 模式） | Galaxy 32/64 SC 均提供 64ch@48k / 32ch@96k / 16ch@192k Dante I/O；44.1–192 kHz；主/备双 Dante 网口冗余；64-bit AFC™ 时钟 | 必须通过 Antelope Launcher 联网激活；AES67 互通须在 Dante Controller Device View 开启 AES67 模式并锁定单一 PTP 主时钟 |
| **Apogee** | Symphony I/O Mk II Dante | **Dante / AES67**（基于 Audinate Brooklyn 模块，需 Dante Controller 开启 AES67） | 最高 32ch@48–192k Dante（视选配卡与采样率）；支持 Dante + PTHD 混合模式；主/备双网口 | 须在前面板触屏将 Audio Interface Mode (AIM) 设为 Dante 或 Dante+PTHD；AES67 组播流须在 Dante Controller 启用 |
| **Prism Sound** | Dream ADA-128 | **Dante / AES67**（Dante Host Module） | 单 Dante 主机卡 64ch 双向（2U 机箱最多 4 个主机槽）；44.1–192 kHz / 32-bit（含 Pull-up/down）；双 GbE RJ45 支持 Switch/Redundant 模式；QCLOCKS 4 独立时钟域 | QCLOCKS 允许机箱内各模块运行于不同采样率/时钟源；Web 远程 GUI 与 Dante Controller 分管内部 ADRA 矩阵与网络流 |
| **Neumann** | MT 48 | **RAVENNA / AES67**（与 Merging 合作架构） | 单千兆 RJ45 支持 PoE+（802.3at）+ RAVENNA/AES67 + USB-C；44.1–192 kHz；PTPv2；单网口无 ST 2022-7 双网冗余 | 与 Merging ANEMAN / VAD / Horus / Anubis 原生 Peering 互通；与 Dante 互通须 Dante 侧开启 AES67 模式并统一 48 kHz PTPv2 时钟 |

### 2. 官方产品手册 PDF / AoIP 说明书直链导览（HTTP 200）

- **Merging Technologies**
  - 官网入口：https://www.merging.com/
  - 公共 Confluence 文档总库（含 VAD / MAD / RAVENNA / ST 2110 / NMOS 指南）：https://merging.atlassian.net/wiki/spaces/PUBLICDOC/overview
  - Anubis 在线文档：https://merging.atlassian.net/wiki/spaces/PUBLICDOC/pages/4816908/ANUBIS
  - Hapi 在线文档：https://merging.atlassian.net/wiki/spaces/PUBLICDOC/pages/4817021/HAPI
  - Horus 在线文档：https://merging.atlassian.net/wiki/spaces/PUBLICDOC/pages/4816984/HORUS
- **DirectOut**
  - PRODIGY.MP 产品页与文档下载：https://www.directout.eu/product/prodigy-mp/ 、https://www.directout.eu/download/documents-prodigy-mp/
  - PRODIGY.MC 产品页与文档下载：https://www.directout.eu/product/prodigy-mc/ 、https://www.directout.eu/download/documents-prodigy-mc/
  - MAVEN.A 产品页与文档下载：https://www.directout.eu/product/maven-a/ 、https://www.directout.eu/download/documents-maven-a/
  - EXBOX.RAV 手册与 MONTONE.42 文档下载：https://www.directout.eu/download/manual-exbox-rav/ 、https://www.directout.eu/download/documents-montone-42/
  - EXBOX.BLDS 归档支持页：https://www.directout.eu/support/archive/
  - JT-NM Tested ST 2110 合规目录 PDF：https://static.jt-nm.org/documents/JT-NM_Tested_Catalog_ST2110_Full-Online-2022-08.pdf
- **Focusrite RedNet**
  - A16R MkII 下载页与英文用户指南 PDF：https://downloads.focusrite.com/focusrite/rednet/rednet-a16r-mkii 、https://fael-downloads-prod.focusrite.com/customer/prod/s3fs-public/downloads/RedNet%20A16R%20MkII%20%28English%29%20User%20Guide.pdf
  - D16R MkII 下载页与英文用户指南 PDF：https://downloads.focusrite.com/focusrite/rednet/rednet-d16r-mkii 、https://fael-downloads-prod.focusrite.com/customer/prod/s3fs-public/downloads/RedNet%20D16R%20MkII%20%28English%29%20User%20Guide.pdf
  - AM2 / PCIeR 下载页：https://downloads.focusrite.com/focusrite/rednet/rednet-am2 、https://downloads.focusrite.com/focusrite/rednet/rednet-pcier
  - Red 16Line / 8Line / 4Pre 下载页与英文手册 PDF：https://downloads.focusrite.com/focusrite/red/red-16line 、https://downloads.focusrite.com/focusrite/red/red-8line 、https://downloads.focusrite.com/focusrite/red/red-4pre 、https://fael-downloads-prod.focusrite.com/customer/prod/s3fs-public/downloads/Red%20Range%20-%20User%20Manual%20%28English%29.pdf
  - RedNet 快速入门与 RedNet Control 2 规格 PDF：https://fael-downloads-prod.focusrite.com/customer/prod/downloads/rednet-gsg.pdf 、https://fael-downloads-prod.focusrite.com/customer/prod/downloads/rednet-control2-ds-us-2.pdf
- **DAD / NTP Technology**
  - 产品页：https://digitalaudio.dk/ax64/ 、https://digitalaudio.dk/ax32/ 、https://digitalaudio.dk/ax-center/ 、https://digitalaudio.dk/core-256/
  - 规格书与总览折页 PDF：https://digitalaudio.dk/wp-content/uploads/2026/06/Spec-Sheet-AX64-BASE.pdf 、https://digitalaudio.dk/wp-content/uploads/2026/06/Spec-Sheet-AX32-BASE.pdf 、https://digitalaudio.dk/wp-content/uploads/2026/06/Spec-Sheet-AXCNTR-BASE.pdf 、https://digitalaudio.dk/wp-content/uploads/2026/06/Spec-Sheet-CORE256-BASE.pdf 、https://digitalaudio.dk/wp-content/uploads/2026/07/DAD-product-brochure-Oct.-2025-web.pdf
  - 知识库与 AX32 手册 PDF：https://www.digitalaudiosupport.com/knowledge-base/ 、https://www.digitalaudiosupport.com/wp-content/uploads/2023/01/AX32_DX32_A4_8pp_Apr2018_PRINT.pdf
- **Avid（受限说明）**
  - `avid.com/support` 与 `resources.avid.com` 实测返回 HTTP 403（WAF/Cloudflare 拦截，且部分文档需 Avid Master Account 登录），未收录直链 URL。
- **Antelope Audio**
  - 产品页：https://en.antelopeaudio.com/products/galaxy-32-synergy-core/ 、https://en.antelopeaudio.com/products/galaxy-64-synergy-core/
  - 客服支持门户：https://support.antelopeaudio.com/en/support/home （注：旧 `/support/user-manuals/` 及 `/products/orion-32-plus-gen-4/` 实测 404 未收录）
- **Apogee（受限说明）**
  - `apogeedigital.com`（含 `/support/symphony-io-mk-ii` 及 `Symphony-IO-Mk-II-Users-Guide.pdf`）实测返回 HTTP 403，未收录直链 URL。
- **Prism Sound**
  - 主站入口：https://www.prismsound.com/
  - **受限说明**：`prismsound.io`（含 `Dream-ADA-128-Manual-V1.13.pdf` 与产品页）实测返回 HTTP 403，未收录直链 URL。
- **Neumann**
  - MT 48 产品与下载页：https://www.neumann.com/en-gb/products/audio-interfaces/mt-48/
  - 注：MT 48 安全声明与手册 PDF 请经上方官方产品下载页获取（第三方 Optimizely CDN 临时链接与 `mt48.neumann.com` 均不稳定，未收录直链）。

---

## 二、专业音频接口与录音/现场调音台

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **RME** | Digiface AVB, Digiface Dante, M-32 Pro II (-D), M-1620 Pro (-D), 12Mic (-D), AVB Tool | **AVB / Milan**（Digiface AVB、M-32 Pro II、M-1620 Pro、12Mic、AVB Tool）；**Dante + AES67**（Digiface Dante 及 `-D` 后缀型号） | Digiface AVB：128ch@48k / 64ch@96k / 32ch@192k；Digiface Dante：64×64@48k / 32×32@96k / 16×16@192k；M-32 Pro II / 12Mic 具双网口 + 双电源冗余；AVB 走 gPTP（802.1AS），Dante 走 PTPv1/v2 | AVB/Milan（L2）与 Dante/AES67（L3）不互通，须经外部网关/格式桥接；`-D` 型号开 AES67 模式须在 Dante Controller 启用且锁定 48 kHz |
| **MOTU** | 16A (Gen2), 848, 10pre, 1248, 8M, M64, 112D, LP32 | **AVB / Milan**（16A Gen2、848、10pre 获 Milan 认证；1248/8M/M64/112D/LP32 为标准 IEEE 802.1 AVB 桥接端点）；无原生 Dante / AES67 | 1×（44.1/48k）最高 16 流 128×128ch；2×（88.2/96k）减半为 8 流；支持至 192 kHz；gPTP（802.1AS）自动选主 + BNC Word Clock；双 GbE 端口为内置交换桥接（非 ST 2022-7 双路冗余） | 跨品牌 Milan 互通须通过 Avnu 认证交换机或同网段 Milan 端点；多台切换采样率建议经 CueMix Pro / Web App 统一触发 |
| **PreSonus** | StudioLive Series III / SE, NSB (8.8/16.8/32.16), EarMix 16M | **AVB / Milan**（StudioLive Series III、NSB、EarMix 16M 固件升级支持 Milan 认证 AAF 流）；无原生 Dante / AES67 | 每流固定 8ch；采样率固定 **44.1 / 48 kHz**；gPTP（802.1AS）自动同步；单网口星型拓扑（EarMix 16M 支持 PoE，无双口冗余链路） | 必须配合支持 AVB 的交换机（如 SW5E）星型连接；不支持 96 kHz，无法直接与原生 Dante/AES67 互通 |
| **Solid State Logic (SSL)** | System T, SSL Live (L100–L650), Network I/O (SB 32.24, A16.D16, HC Bridge SRC, ST 2110 Bridge) | **Dante + AES67 + ST 2110-30**（System T / Live / Network I/O 原生）；**ST 2110-30 + ST 2022-7 + NMOS (IS-04/IS-05)**（ST 2110 Bridge / HC Bridge SRC） | HC Bridge / ST 2110 Bridge 支持 256 / 512ch 双向桥接；48/96 kHz（HC Bridge SRC 支持异频域硬件 SRC）；双电口/SFP 主备冗余及双电源 | 系统内部 Dante/Live 与广电 ST 2110 主干互通时，建议经 **HC Bridge SRC / ST 2110 Bridge** 做时钟域隔离、SRC 与 NMOS 注册 |
| **Yamaha** | Rivage PM, DM7, DM3, CL/QL, Rio3224-D2/D3, RUio16-D, Tio1608-D2 | **Dante + AES67**（经 Dante Controller 开启）；Rivage PM 另配 **TWINLANe** 环网 | Rivage PM（HY144-D）：144×144@96k；DM7：128×128@96k；DM3：16×16 / 18×18；Rio-D2/D3：32in/24out@96k；Tio1608-D2：16in/8out@48k；双口 Primary/Secondary 冗余（DM3 视模式） | 开启 AES67 模式后仅限 **48 kHz、组播流（每流最多 8ch）与 SAP 发现**；HA 遥控与 Dante Controller 仅走 Primary 网口 |
| **Allen & Heath** | dLive, Avantis, SQ + M-Dante / Waves / gigaACE / SLink 卡 | **Dante + AES67**（M-DL-DANT128 / M-Dante / SQ-Dante）；**SoundGrid**（M-DL-WAVES3 / SQ-Waves）；**gigaACE / SLink**（自有 L2 协议） | 全系 DSP 原生 **96 kHz**；dLive/Avantis Dante 卡 64×64 或 128×128；SQ Dante 卡 64×64；gigaACE 128×128@96k（5 采样/约 52 µs）支持双线冗余；SLink 带每口独立 SRC | Dante 与 Waves 卡支持 48/96 kHz 切换；SLink 可自动识别 gigaACE/DX/dSNAKE 并做 SRC 隔离；AES67 互通须在 Dante 卡启用 AES67 模式（48 kHz） |
| **DiGiCo** | Quantum / SD 系列 + DMI-Dante (64@96) / DMI-KLANG / DMI-AVB | **Dante + AES67**（DMI-Dante / DMI-Dante 64@96）；**AVB / Milan**（DMI-AVB 已获 Milan 认证）；DMI-KLANG 为机箱内沉浸式监听总线 + 网口控制 | DMI-AVB：64×64@48/96k（8 流×8ch，双 etherCON 支持 Redundant/Bridged）；DMI-Dante：64×64@48k / 32×32@96k（64@96 版为 64×64@96k），PRI/SEC 冗余；DMI-KLANG：64in→16 沉浸式混音@48/96k | DMI-AVB 使用 HIVE / Milan Manager / Nebra 管理路由；DMI-Dante 开启 AES67 须锁定 48 kHz 与 SAP 组播；注意 DMI 槽位时钟分配 |

### 2. 官方产品手册 PDF / AoIP 说明书直链导览（HTTP 200）

- **RME**
  - 官方下载总门户：https://www.rme-audio.de/downloads.html
  - Digiface AVB 用户手册 PDF：https://www.rme-audio.de/downloads/dface_avb_e.pdf
  - Digiface Dante 用户手册 PDF：https://www.rme-audio.de/downloads/dface_dante_e.pdf
  - M-32 AD / DA Pro 手册 PDF：https://www.rme-audio.de/downloads/m32ad_e.pdf 、https://www.rme-audio.de/downloads/m32da_e.pdf
  - 12Mic 产品与下载页：https://www.rme-audio.de/12mic.html
  - M-1620 Pro 产品与下载页：https://www.rme-audio.de/m-1620-pro.html
- **MOTU**
  - 官方手册总目录：https://motu.com/en-us/techsupport/manuals/
  - 1248 / 8M / 16A 用户指南 PDF：http://cdn-data.motu.com/manuals/thunderbolt/1248_8M_16A_Switch_User_Guide.pdf
  - 112D 用户指南 PDF：http://cdn-data.motu.com/manuals/thunderbolt/112D_User_Guide.pdf
  - M64 用户指南 PDF：https://s3.amazonaws.com/motu-www-data/manuals/avb/M64_User_Guide.pdf
  - LP32 用户指南 PDF：https://s3.amazonaws.com/motu-www-data/manuals/avb/LP32_User_Guide.pdf
  - AVB Switch 用户指南 PDF：https://cdn-data.motu.com/manuals/avb/AVB_Switch_User_Guide.pdf
- **PreSonus**
  - StudioLive Series III AVB 组网指南 PDF：https://www.fmicassets.com/Damroot/Original/10015/OM_2779300102_EarMix-16_StudioLive-Series-III-AVB-Networking-Guide_EN.pdf
  - EarMix 16M 用户手册 PDF：https://www.fmicassets.com/Damroot/Original/10043/OM_EarMix16M-V3_EN.pdf
  - EarMix 16M 产品页与支持下载门户：https://www.presonus.com/products/earmix-16m-personal-monitor-mixer 、https://www.presonus.com/pages/support-documents-downloads
  - **受限说明**：`support.presonus.com` 知识库文章实测返回 HTTP 403，未收录该子域直链 URL。
- **Solid State Logic (SSL)**
  - SSL Live Help 在线文档总库：https://livehelp.solidstatelogic.com/
  - Dante Bridges 文档页：https://livehelp.solidstatelogic.com/Help/DanteBridges.html
  - Dante Network I/O 文档页：https://livehelp.solidstatelogic.com/Help/DanteNetIO.html
  - System T 手册/技术折页 PDF：https://eu1.download.solidstatelogic.com/System%20T/System%20T%20brochure%20June%2024_web.pdf
  - SSL Live 手册/技术折页 PDF：https://s3.eu-west-1.amazonaws.com/eu1.download.solidstatelogic.com/SSL%20Live%20Brochure_WEB.pdf
- **Yamaha**
  - DM7 在线参考手册：https://manual.yamaha.com/pa/mixers/dm7/rm/
  - DM3 在线参考手册：https://manual.yamaha.com/pa/mixers/dm3/rm/
  - Rivage PM 资源与手册页：https://usa.yamaha.com/business/audio/products/mixers/rivage-pm/resources.html
  - CL 系列资源与手册页：https://usa.yamaha.com/business/audio/products/mixers/cl-series/resources.html
- **Allen & Heath（受限说明）**
  - `www.allen-heath.com` 全站及直链 PDF 实测返回 HTTP 403（WAF/反爬拦截），未收录直链 URL。
- **DiGiCo**
  - Quantum / SD Dante 支持页：https://digico.biz/base_product/dante-for-quantum-and-sd-consoles/
  - DMI-Dante 技术规格 PDF：https://digico.biz/wp-content/uploads/2021/03/DiGiCo-DMI-DANTE-Data-Sheet.pdf
  - DMI-Dante 64@96 技术规格 PDF：https://digico.biz/wp-content/uploads/2021/03/DiGiCo-DMI-DANTE64@96-Data-Sheet.pdf
  - DMI-AVB (Milan) 技术规格 PDF：https://digico.biz/wp-content/uploads/2023/11/DiGiCo-DMI-AVB-Data-Sheet.pdf
  - DMI-KLANG 技术规格 PDF：https://digico.biz/wp-content/uploads/2021/03/DiGiCo-DMI-KLANG-Data-Sheet.pdf
  - KLANG 官方软件与手册下载页：https://www.klang.com/software/

---

## 三、广电控台、矩阵内通、监听与电台播控

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Lawo** | mc² (mc²36/56/96), diamond, Power Core, A__UHD Core, A__stage (48/64/80), A__line | **RAVENNA / AES67 / ST 2110-30 / -31 / ST 2022-7 / NMOS (IS-04/IS-05)**；管理层含 HOME & Ember+ | A__UHD Core 达 1024 DSP 通道；48/96 kHz；IEEE 1588-2008 PTPv2；双 SFP 原生 ST 2022-7 无缝保护切换（SPS） | 与 Dante 互通须开启 Dante AES67 模式；ST 2110 环境下推荐对齐 ST 2059-2 PTP profile；部分 PDF 需 Lawo Download-Center 账号 |
| **Calrec** | Argo (Q/S/M), ImPulse / ImPulse1, Type R, Brio | **ST 2110-30 / -31 / AES67 / RAVENNA / ST 2022-7 / NMOS (IS-04/IS-05)**；Dante 经 AES67 兼容模式 + SAP | ImPulse 每路由卡最高 4096×4096 通道，多 1G/10G SFP；ST 2022-7 无缝合包；PTPv2（ST 2059-2） | 通过 Calrec Connect 管理流；与 Dante 互通须开启 Dante AES67 多播流及 SAP 发现，PTPv2 须统一主时钟 |
| **Studer / Evertz** | Vista (X/V/1), Studer Micro/Mini, ev670, MAGNUM | **ST 2110-30 / -31 / AES67 / RAVENNA / ST 2022-7 / NMOS (IS-04/IS-05)**；Dante（经 STUDER-DANTE-MINI / Micro 内置 / 网关） | Dante 网关典型 64×64ch；1G/10G 双口 ST 2022-7；PTP（ST 2059-2）锁定，支持 DDM；MAGNUM 统一编排 | Studer 传统台面/Dante 接入 Evertz ST 2110 主干须经 STUDER-DANTE-MINI / ev670 网关与边界时钟隔离 PTPv1/v2 |
| **Riedel** | Artist-1024, Bolero, MediorNet (HorizoN / MicroN / MicroN UHD / FusioN) | **AES67 / ST 2110-30 / -31 / RAVENNA / ST 2022-7 / NMOS (IS-04/IS-05)** | Artist-1024 最高 1024 端口（UIC 卡）；Bolero 支持 Integrated / Standalone Link / Standalone 2110（AES67）；双路 ST 2022-7；PTPv2 | Bolero 独立 2110 模式及漫游强依赖精确 PTPv2 同步与无线/IP 蜂窝同步；异构系统通过 NMOS IS-04/IS-05 对接 |
| **Clear-Com** | Eclipse HX (E-IPA-HX), Arcadia Central Station, FreeSpeak (II/Edge), LQ Series | **E-IPA-HX**：AES67 / ST 2110-30 / ST 2022-7 / NMOS（IS-04/IS-05*）/ SIP；**Arcadia**：原生 Dante + AES67；**LQ**：I.V. Core + AES67 | E-IPA-HX：16–64 授权端口，4×RJ45 + 2×SFP，48 kHz / 24-bit；Arcadia：最高 96 端口、64ch Dante/AES67；FreeSpeak IP 收发器需 PoE + PTP | **严禁交换机开启 EEE（Green Ethernet）**；需 L3 交换机配 IGMP Snooping 与 DSCP QoS（PTP EF 46, Audio AF41）；管理/Dante/AES67 建议子网隔离 |
| **Telos Alliance / Axia** | Quasar (XR/SR/Soft), iQx, xNode2, Altus | **Livewire+ / AES67 / ST 2110-30 / ST 2022-7**（xNode2 双口） | xNode2 双千兆支持 ST 2022-7；iQx / Altus 典型支持 30 路并发订阅通道；PTPv2（IEEE 1588-2008）兼容 AES67/2110，旧 Livewire 含 PTPv1 | 跨厂商 AES67 / ST 2110 互通时须统一使用 PTPv2 Grandmaster，避免旧 Livewire PTPv1 时钟冲突 |
| **Wheatstone** | LXE, Blade 4 | **WheatNet-IP / AES67 / ST 2110-30 / ST 2022-7 / NMOS (IS-04/IS-05)**；Dante 经 AES67 兼容模式 | Blade 4 集成原生路由/混音/AoIP 网关；PTPv2（IEEE 1588-2008 / ST 2059-2）锁定 | 与 Dante 互通须在 Dante Controller 启用 AES67 模式，并将 WheatNet-IP Navigator 主时钟锁定至外部 PTPv2 参考 |
| **Genelec** | Smart IP (4410A/4420A/4430A/4435A/4436A), 9401A | **Smart IP 音箱**：Dante / AES67 / ST 2110；**9401A**：ST 2110 / AES67 / RAVENNA / ST 2022-7 / NMOS（IS-04/IS-05）（Dante 经 AES67 模式，原生 Dante 为 9402A） | Smart IP：单网线 PoE/PoE+ 供电+音频+控制，32–96 kHz / 16–24-bit，单流最多 8ch；9401A：16ch 沉浸式输出（DB25 AES/EBU）+ LFE/Aux，44.1–192 kHz，双网口 ST 2022-7 | 44xxA 系列依靠 PoE/PoE+ 供电，须匹配交换机功率预算；9401A 负责 ST 2110/RAVENNA 转 AES/EBU 并配合 GLM 校准，不直接跑原生 Dante（须 AES67 模式） |
| **DHD audio** | XC3 Core, SX2, TX2 (含 52-7067A AES67/RAVENNA 卡) | **AES67 / RAVENNA / ST 2110-30 (Level C) / ST 2022-7（可选）/ NMOS（IS-04，IS-05/08 授权）**；Dante 经 AES67 模式（SX2 含小规模 4ch Dante 选项） | XC3 最高 48 立体声推子 / 72 母线；52-7067A 达 32–64 流、128ch TX / 128ch RX；44.1/48 kHz 含内置硬件 SRC；PTPv2 + Ember+ | 内置 RX/TX SRC 允许 DSP 核心与网络异步运行；TX2/SX2 经单根 APC 网线（最长 100m）连核心传输供电/音频/控制 |

### 2. 官方产品手册 PDF / AoIP 说明书直链导览（HTTP 200）

- **Lawo**（注：部分完整 PDF 需 Lawo Download-Center 登录）
  - A__UHD Core 知识库：https://docs.lawo.com/display/ACORE
  - Power Core 知识库：https://docs.lawo.com/display/POC
  - A__stage / A__line 知识库：https://docs.lawo.com/display/ALN
  - diamond 知识库：https://docs.lawo.com/display/DIA
  - mc² 系列音频制作知识库：https://docs.lawo.com/display/AUD
- **Calrec**
  - 资源中心（含官方手册与白皮书）：https://calrec.com/resources/
  - Remote Production 白皮书 PDF：https://calrec.com/wp-content/uploads/2018/04/Remote-Production-White-Paper-2018-v3.pdf
  - Argo Q 产品页：https://calrec.com/shop/broadcast-audio-consoles/argo-q/
  - Type R 产品页：https://calrec.com/shop/broadcast-audio-consoles/type-r-assist/
  - Brio 产品页：https://calrec.com/shop/broadcast-audio-consoles/brio/
- **Studer / Evertz**
  - Evertz 官网：https://evertz.com/
  - ev670 平台产品页：https://evertz.com/products/ev670
  - MAGNUM 编排平台页：https://evertz.com/products/MAGNUM
- **Riedel**（注：部分深层资料需 MyRiedel 登录）
  - 官方在线手册门户：https://manuals.riedel.net/
  - 官方下载中心：https://www.riedel.net/downloads/
- **Clear-Com**
  - E-IPA-HX 产品页与规格：https://www.clearcom.com/product/e-ipa-hx?id=12194
  - Arcadia Central Station 产品页与规格：https://www.clearcom.com/product/arcadia-central-station?id=34498
  - Eclipse HX 官方文档下载中心：https://www.clearcom.com/Download-Center/product_resources?product=Eclipse%C2%AE%20HX%20Digital%20Matrix%20Intercom%20System
  - Arcadia 官方文档下载中心：https://www.clearcom.com/Download-Center/product_resources?product=Arcadia%C2%AE%20Central%20Station%20System
  - FreeSpeak Edge 官方文档下载中心：https://www.clearcom.com/Download-Center/product_resources?product=FreeSpeak%20Edge%C2%AE%20Wireless%20System
- **Telos Alliance / Axia**
  - 官方在线文档门户（含 Quasar / iQx / Altus / xNode2）：https://docs.telosalliance.com/
  - xNode2 官方在线手册：https://docs.telosalliance.com/docs/xnode2-manual
  - 官方下载中心：https://www.telosalliance.com/downloads
  - Axia iQx 产品页：https://www.telosalliance.com/consoles-audio-mixing/broadcast-consoles/axia-iq-family/axia-iqx
- **Wheatstone（受限说明）**
  - `wheatstone.com` 及 `/product-brochures/` 实测返回 HTTP 403（Cloudflare/WAF 拦截），Zoho 知识库门户超时无响应（HTTP 000），未收录直链 URL。
- **Genelec**
  - Smart IP 系列总览：https://www.genelec.com/smart-ip
  - 4410A / 4420A / 4430A / 4435A / 4436A 产品与手册入口：https://www.genelec.com/4410a 、https://www.genelec.com/4420a 、https://www.genelec.com/4430a 、https://www.genelec.com/4435a 、https://www.genelec.com/4436a
  - 9401A AoIP 系统管理设备产品页：https://www.genelec.com/9401a
- **DHD audio**
  - 官网及系统页：https://dhd.audio/ 、https://dhd.audio/systems/xc3/ 、https://dhd.audio/systems/sx2/ 、https://dhd.audio/systems/tx2/
  - 官方 Wiki AES67/RAVENNA 接口技术文档：https://support.dhd.audio/doku.php?id=aes67:overview

---

## 四、广电与录音室主时钟及测试测量仪表

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP / 同步协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Meinberg** | LANTIME M1000 (IMS) + IMS-HPS100 / microSync (RX/HR/Broadcast) | **PTPv2**（IEEE 1588-2008：ST 2059-2 / AES67 / RAVENNA Default / IEEE 802.1AS AVB） | 1G SFP（HPS100 8ns 硬件时间戳，1-step/2-step GM）；M1000 支持热插拔双电源与双 GNSS 参考源；microSync 紧凑 1U/半机架 | 广播网须启用 ST 2059-2 或 AES67 Media Profile 并统一 Domain Number；跨多域时须用多网口/多 HPS100 隔离 |
| **Telestream** | SPG9000 / PRISM MPI & MPX | **SPG9000**：PTPv2（ST 2059-2 / AES67）, ST 2110-30/-40, ST 2022-7, NMOS（IS-04/IS-05）<br>**PRISM**：ST 2110-30/-31, AES67, ST 2022-7, PTP 分析 | SPG9000 含双 1G/10G PTP 口 + 25G 媒体口 + GNSS + Word Clock/DARS；PRISM 支持多路 ST 2110-30/-31 解码与 PTP 偏移/CMAX/VRX 监测 | SPG9000 可同时跑多 PTP Domain 桥接 ST 2059-2 与 AES67；PRISM 仅作监听分析，不作时钟源 |
| **Tektronix** | SPG8000A (Option PTP) | **PTPv2**（ST 2059-2 / AES67 / AVB / General） | 选配 Option PTP + GNSS/OCXO + 双热插拔电源（DPW）；支持 Master/Slave 混合模式与 Stay GenLock 无冲击保持 | 传统黑场/三电平/Word Clock 与 PTP 混用首选，注意 PTP 配置文件须与下游切换台/音频矩阵严格一致 |
| **Evertz** | 5700MSC / 5700MSC-IP | **PTPv2**（ST 2059-2 / AES67 / AVB 802.1AS）, Master PCR | 2×1GbE + 2×10GbE SFP+；6×模拟同步输出 + 4×SDI 测试发生器；选配 +AUX 支持 AES/Word Clock/DARS/LTC；可选双电源（+2PS） | 5700MSC-IP 支持 Grandmaster 与 Boundary Clock 模式；传统 5700MSC 无原生 PTP，须通过外接或升级 IP 型号 |
| **Brainstorm** | DXD-16 | **PTPv2**（AES67 / ST 2059-2）, **PTPv1**（Dante）, **gPTP**（AVB/Milan） | 4×独立 1GbE（不做交换机物理隔离）；16×可分配 BNC（Word Clock / AES-3id 32–384 kHz / 视频同步 / 10MHz）；双电源；可选 GPS/OCXO | 专为跨时钟域桥接设计：可在同一台机器上以独立网口同时锁定并桥接 Dante PTPv1、AES67 PTPv2 与 AVB gPTP |
| **Mutec** | MC-3+ / MC-3+ USB + REF10 / REF10 NANO | **无原生 AoIP 网口**（纯硬件时钟 / Re-clocker 桥接） | MC-3+ 支持 32–192 kHz（及 ×256/×512 倍频）Word Clock / AES3 / AES11 重时钟；REF10 提供超低相噪 10 MHz OCXO 参考 | 须搭配带 Word Clock / 10 MHz 输入的 Dante/AES67 桥接器（如 Ferrofish / Sonifex）使用，将 10 MHz 转为音频字时钟 |
| **Sonifex** | AVN-GMCS (GM), AVN-DIO10 / DIO19, AVN-CU2 / CU4 | **AVN-GMCS**：PTPv2（AES67 / ST 2059-2 / RAVENNA Default）<br>**DIO / CU**：Dante, AES67, DDM | GMCS 内置 GPS + 8ns 时间戳；DIO10：16ch 3G/12G-SDI↔Dante（48/96 kHz）；DIO19：16×16 AES3↔Dante（44.1–192 kHz，输入带 SRC） | Sonifex 官方提供 `Dante_AES67-Bridge.pdf` 指南；DIO19 物理 AES3 输出强制锁定 Dante 系统采样率，仅输入带 SRC |
| **Audio Precision** | APx500 系列 + APx500 Flex | **无原生硬件 AoIP 口**；通过主机 ASIO / DVS 接入 Dante / AES67 | 依赖 Dante Virtual Soundcard（DVS）或硬件 Dante PCIe 卡（如 RedNet PCIe）；APx500 Flex/ASIO 支持最多 16ch，44.1–96 kHz | 测量时 APx、PC 与 DUT 必须锁定同一 Dante/AES67 PTP 主时钟，否则长扫频会出现采样漂移 |
| **Prism Sound** | dScope Series III / M1 | **无原生硬件 AoIP 口**；通过 Windows ASIO / WDM 接入 Dante / AES67 | dScope 软件可通过 DVS / Dante Via 路由网络音频流做 THD+N / FFT 测试；同厂 Titan/Atlas + MDIO-DANTE 或 Dream ADA-128 具原生 Dante | 依赖 PC 侧虚拟声卡 ASIO 缓冲，高通道/低延时测量建议用硬件 PCIe Dante 卡替代 DVS |
| **Bridge Tech** | VB440 | **ST 2110-10/-20/-21/-30 (AES67)/-31 (S-ADM/Dolby)/-40, ST 2022-6/-7, NMOS, PTP (ST 2059-2)** | 双 100GbE QSFP（兼容 10/25/40/50/100G）；40–80 Gbps+ 实时分析；支持 48/96 kHz 16/24-bit PCM 及 Dolby Atmos S-ADM | HTML5 界面支持最多 8 并发用户，可实时核对 ST 2022-7 主备路径时延差与 PTP 偏移 |
| **Leader** | LV5600 / LV5600W (ZEN 系列 + SER05/06) | **ST 2110-30/-31, AES67 兼容, ST 2022-7, NMOS (IS-04/IS-05), PTP** | SER05（10G）/ SER06（25G）IP 选件；ST 2110-30 48 kHz 24-bit L-PCM（1ms / 125µs），单次分离最多 16ch 音频 | 要求 ST 2110-30 音频与视频同源锁定到同一 PTP 时钟（音频时钟由视频参考同步） |

### 2. 官方产品手册 PDF / AoIP 说明书直链导览（HTTP 200）

- **Meinberg（受限说明）**
  - `meinbergglobal.com` 实测连接被拒/超时（curl 000），未收录直链 URL。
- **Telestream**
  - Telestream 视频产品支持门户：https://www.telestream.net/telestream-support/video/support.htm
  - **受限说明**：`telestream.com` 实测遇 HTTP 403/404 受限，未收录该域名直链。
- **Tektronix（受限说明）**
  - `tek.com` 实测遇 HTTP 403 反爬拦截，未收录直链 URL。
- **Evertz (5700MSC-IP)**
  - 产品页：https://evertz.com/products/5700MSC-IP
  - 官方 Datasheet PDF：https://evertz.com/products/catalogue/5700MSC-IP.pdf
- **Brainstorm (DXD-16)**
  - 产品页：https://brainstormtime.com/products/dxd-16/
  - 支持与手册索引：https://brainstormtime.com/support/
  - 官方 Datasheet PDF：https://brainstormtime.com/wp-content/uploads/2024/08/Brainstorm-DXD-16-Data-Sheet.pdf
- **Mutec (MC-3+ / REF10)**
  - MC-3+ 产品页：https://www.mutec-net.com/product_mc_3_plus.php
  - MC-3+ USB 产品页：https://www.mutec-net.com/product_mc-3-plus-usb.php
  - REF10 产品页：https://www.mutec-net.com/product_ref10.php
- **Sonifex (AVN-GMCS / AVN-DIO)**
  - AVN-GMCS 产品页与手册 PDF：https://sonifex.co.uk/product/avn-gmcs/ 、https://sonifex.co.uk/wp-content/uploads/products/AVN-GMCS/avn-gmc_hb.pdf
  - Dante/AES67 桥接指南 PDF：https://sonifex.co.uk/wp-content/uploads/products/AVN-GMCS/Dante_AES67-Bridge.pdf
  - AVN-DIO10 产品页与手册 PDF：https://sonifex.co.uk/product/avn-dio10/ 、https://sonifex.co.uk/wp-content/uploads/products/AVN-DIO10/A4-AVN-DIO10-BLACK-Handbook-V1.11.pdf
  - AVN-DIO19 产品页与手册 PDF：https://sonifex.co.uk/product/avn-dio19/ 、https://sonifex.co.uk/wp-content/uploads/products/AVN-DIO19/A4-AVN-DIO19-Handbook-V1.06.pdf
- **Audio Precision**
  - 主站入口：https://www.ap.com/
  - **受限说明**：`ap.com/technical-library/` 实测遇 HTTP 429 限流，Technote 125 直链受限未收录。
- **Prism Sound (dScope Series III)**
  - dScope Series III 产品页：https://www.prismsound.com/test_measure/products_subs/dscope/dscope_home.php
  - 软件与手册下载页：https://www.prismsound.com/test_measure/products_subs/dscope/dscope_downloads.php
- **Bridge Technologies (VB440)**
  - VB440 产品页：https://bridgetech.tv/products/vb440/
- **Leader (LV5600 / ZEN-W)**
  - LV5600W 产品页：https://leaderphabrix.com/products/lv5600w-waveform-monitor/
  - LV5600W/7600W 手册 PDF：https://leaderphabrix.com/SoftwareDownloads/Leader/lv5600w_7600w_e_v7_fw85.pdf
  - LV5600W/7600W 规格书 PDF：https://leaderphabrix.com/SoftwareDownloads/Leader/spec_lv5600w_7600w_e_v5.pdf
  - ZEN-W 手册折页 PDF：https://leaderphabrix.com/pdfs/brochures/ZEN-W%20Brochure.pdf
