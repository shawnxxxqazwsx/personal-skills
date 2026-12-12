# 现场扩声、功放、DSP 矩阵、无线与影院/商用 AV AoIP 厂商导览

- **适用范围**：现场扩声系统与功放、固定安装 DSP 矩阵、数字无线话筒/内通，以及影院音频处理器、商用 AV 安装系统、转换器与演出控台。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓验证返回 HTTP 200 的官方产品页、文档中心、白皮书及 PDF 直链；遇 HTTP 403、登录墙或连接重置/WAF 拦截的站点均如实标注受限状态，不编造或猜测 URL。

---

## 一、现场扩声、功放、DSP 矩阵与无线话筒

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **L-Acoustics** | P1 / L-ISA Processor II / LC16D / LS10 / LA4X / LA12X / LA7.16 | **Milan (AVB)**（全系核心）；**AES67**（仅 LC16D）；无原生 Dante | P1：20×16 DSP（8 AVB）；L-ISA II：64 in / 128 out Milan-AVB + MADI；LC16D：128ch Milan-AVB 或 AES67 + 64 MADI + 16 AES/EBU；LA4X/LA12X：4×4（收 1×8ch 流取 4ch）；LA7.16：16×16（16ch AVB）；LS10：AVB 交换机（150 流）。Milan 支持 **48/96 kHz**（DSP 内部 96 kHz），AES67 仅 **48 kHz**；双 etherCON 无缝冗余（gPTP 802.1AS） | 全系以 Milan-AVB 为主，不直接接入纯 Dante；与 Dante/AES67 生态互通须经 **LC16D**（切至 48 kHz AES67 模式）或外部网关 |
| **Meyer Sound** | GALAXY 408 / 816 / PANTHER / Nebra (控制) | **Milan (AVB)**；无原生 Dante / AES67 | GALAXY：64 AVB in（8 流）/ 16 AVB out（2 流）+ 8/16 模拟/AES3，内部固定 **96 kHz**；PANTHER：内置 Milan AVB 端点（etherCON TOP），**48/96 kHz**；支持双网口无缝冗余（CRF 时钟 + gPTP） | 须使用 Avnu 认证交换机；PANTHER/GALAXY 由 **Nebra** 与 Compass 管理路由及遥测；接入 Dante/AES67 须外接格式桥接器 |
| **d&b audiotechnik** | DS10 / DS20 / DS100(M) / D40 / D80 / D90 | DS10：**Dante + AES67**；DS20/D40/D90：**Milan (AVB)** + **AES70/OCA**（控制）；DS100：**Dante + AES67**（**DS100M** 为 **Milan + AES67**）；D80：无原生 AoIP（仅模拟/AES3） | DS10/DS20：16 AES3 out / 4 AES3 in（5 口交换机带冗余）；DS100：64×24(S) / 64×64(L) / 128×64(XL，**48 kHz** 限定，**96 kHz** 降为 64×64)；D40/D90：8 Milan in + 4 模拟 + 4 AES3（**48/96 kHz**，D90 AES3 最高 192 kHz），PRI/SEC 冗余 | D80 须经 DS10（Dante）或 DS20（Milan）桥接入网；D40/D90/DS100 控制走 **AES70/OCA**（R1 软件）；注意区分 DS100（Dante）与 DS100M（Milan）硬件版本 |
| **Biamp** | TesiraFORTÉ DAN / AVB / X (400/800/1600) / Devio (SCX/SCR) | FORTÉ AVB：**AVB**；FORTÉ DAN：**Dante + AES67**；FORTÉ X：**AVB + Dante + AES67**（三协议并发）；Devio SCX：**AVB**；Devio SCR：无 AoIP | AVB 通道 **128×128**，Dante **32×32**；全系固定 **48 kHz**；FORTÉ X 内置 5×1GbE（4×PoE+）统一承载 AVB/Dante/控制；AES67 通道计入 32×32 Dante 配额 | 混合时钟域严格遵循 **`AES67 > Dante > AVB`** 层级；Dante AES67 组播默认 `239.69.x.x/16`；Devio SCX 接入 Dante 须外接 TC-5D；SCR 仅支持 USB/模拟 |
| **QSC Q-SYS** | Core 110f / Nano / 510i / 610 / QIO | **Q-LAN**（原生）+ **AES67**（v5.3+ 原生）+ **Dante**（软件授权或 510i 硬件卡）；QIO 仅 **Q-LAN** | 固定 **48 kHz**；Core 110f/Nano：128×128 Q-LAN/AES67（Nano 基础 64×64）；Core 510i：8 扩展槽（128×128）；Core 610：256×256（可扩至 384×384）+ 8×8 软件 Dante 起（可扩至 256×256）；双 LAN A/B 冗余 | Q-LAN 固定系统延迟 3.167 ms；同网收敛 Q-LAN 与软件 Dante 时须在 Q-SYS Designer 启用 **Audinate QoS** 预设；QIO 依赖同子网 Q-SYS Core，不直出 Dante |
| **Shure** | Axient Digital (AD4D/Q) / ULX-D (D/Q) / MXA920 / IntelliMix P300 / ANI | **Dante + AES67**（经 Dante Controller 开启） | 全系 **24-bit / 48 kHz**；AD4D/Q、ULXD4D/Q、MXA920 支持 Switched / Redundant 双网口；P300：10×8 Dante + 8ch AEC；ANI（ANI4IN / ANIUSB-MATRIX）：Ultimo/UltimoX 芯片 2–4ch | 启用 AES67 须先关闭 Dante 加密/安全流；Dante 芯片对单播/组播流（Flow）数量有上限（Brooklyn 约 32 流，Ultimo 2–4 流，每流通常最多 4ch）；支持 Shure Designer 自动路由 |
| **Sennheiser** | EW-DX EM 2/4 Dante / TeamConnect Ceiling 2 & M / Spectera | **Dante + AES67**（经 Dante Controller） | 全系 **24-bit / 48 kHz**；EW-DX Dante 版支持 Single Cable / Split / Redundant 三种网络模式；TCC 2/M 双口支持 Switched 级联或 Redundant PRI/SEC（PoE）；Spectera Base Station 64ch（32 in / 32 out）双网口冗余 Dante + 可选 MADI | EW-DX EM 2 需区分普通版与 Dante 版（普通版网口仅控制）；Spectera 无线链路强制 AES-256 加密，WebUI/API 走 HTTPS TLS 1.3 |
| **Symetrix** | Radius NX (4x4 / 12x8) / Prism | **Dante + AES67**（经 Dante Controller） | **24-bit / 48 kHz**；最高 **64×64（128ch）** 冗余 Dante 通道；内置 4 口 GbE 交换机复用 Dante 与控制 | 使用 **Symetrix Composer** 配置 DSP 与 Dante 路由；注意 Composer 版本与硬件固件/Dante 内核升级路径 |
| **Bosch / RTS** | ODIN / KP-Series (KP-4016 / KP-5032) | **OMNEO**（= **Dante** 音频传输 + **AES70/OCA** 开放控制）+ **AES67** | ODIN：1RU 最高 128 端口，支持光纤 IFL 多框级联、RJ45/SFP OMNEO 端口及双冗余热插拔电源；KP-Series：原生 OMNEO/Dante + 板载 DSP | **OMNEO = Dante + AES70/OCA**，可直接与标准 Dante/AES67 音频及 AES70 控制互通；KP-Series 可经 RVON/trunking 向后兼容传统 RTS 矩阵 |

### 2. 官方手册 / 白皮书直链索引（HTTP 200）

- **L-Acoustics**
  - 官方文档中心：https://www.l-acoustics.com/documentation-center/
  - P1：https://www.l-acoustics.com/products/p1/
  - L-ISA Processor II：https://www.l-acoustics.com/products/l-isa-processor-ii-core/
  - LS10：https://www.l-acoustics.com/products/ls10/
  - LC16D：https://www.l-acoustics.com/products/lc16d/
  - LA7.16：https://www.l-acoustics.com/products/la7-16/
- **Meyer Sound**
  - 官方文档门户（含 GALAXY / PANTHER / AVB 手册）：https://docs.meyersound.com/
  - Galileo GALAXY：https://meyersound.com/product/galileo-galaxy/
  - PANTHER：https://meyersound.com/product/panther/
  - Nebra 软件：https://software.meyersound.com/nebra
- **d&b audiotechnik**
  - DS10：https://www.dbaudio.com/global/en/products/processing-and-matrix/ds10/
  - DS20：https://www.dbaudio.com/global/en/products/processing-and-matrix/ds20/
  - DS100：https://www.dbaudio.com/global/en/products/processing-and-matrix/ds100/
  - D40：https://www.dbaudio.com/global/en/products/amplifiers/d40/
  - D80：https://www.dbaudio.com/global/en/products/amplifiers/d80/
  - D90：https://www.dbaudio.com/global/en/products/amplifiers/d90/
- **Biamp**
  - Cornerstone 技术文档库：https://support.biamp.com/
  - TesiraFORTÉ：https://www.biamp.com/products/product-families/tesiraforte
  - TesiraFORTÉ X：https://www.biamp.com/products/product-families/tesiraforte-x
  - Devio：https://www.biamp.com/products/product-families/devio
- **QSC Q-SYS**
  - Q-SYS Help Center（含 Q-LAN / AES67 / Dante 指南）：https://help.qsys.com/
  - Processing 总览：https://www.qsys.com/products-solutions/q-sys/processing/
  - Core 110f：https://www.qsys.com/products-solutions/q-sys/processing/core-110f/
  - Core Nano：https://www.qsys.com/products-solutions/q-sys/processing/core-nano/
  - **受限说明**：Core 610 产品页实测返回 HTTP 403，未收录直链 URL（相关文档请通过 `help.qsys.com` 查阅）。
- **Shure**
  - Axient Digital AD4Q：https://www.shure.com/en-US/docs/guide/AD4Q
  - ULX-D：https://www.shure.com/en-US/docs/guide/ULXD
  - MXA920：https://www.shure.com/en-US/docs/guide/MXA920
  - IntelliMix P300：https://www.shure.com/en-US/docs/guide/P300
  - ANIUSB-Matrix：https://www.shure.com/en-US/docs/guide/ANIUSB-MATRIX
  - ANI4IN：https://www.shure.com/en-US/docs/guide/ANI4IN
- **Sennheiser**
  - 官方文档门户（TCC 2/M、Spectera 手册入口）：https://docs.cloud.sennheiser.com/en-us/portal/index.html
  - EW-DX 产品家族页：https://www.sennheiser.com/en-us/product-families/ew-dx
- **Symetrix**
  - 官网（Radius NX / Prism / Composer 入口）：https://www.symetrix.co/
- **Bosch / RTS**
  - RTS Intercoms 官网（ODIN / KP-Series / OMNEO 入口）：https://www.rtsintercoms.com/

---

## 二、影院、商用 AV 安装、功放、转换器与演出控台

### 1. 厂商设备协议矩阵表

| 厂商 | 代表型号 | 支持 AoIP 协议 | 通道/采样率与冗余要点 | 互操作注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| **Dolby** | CP950 / CP950A / IMS3000 / DAC3202 | **Dolby Atmos Connect (AES67)** + **BLU-link**；**无原生 Dante** | AES67：48 kHz，8ch/流组播；BLU-link 承载 Atmos 64ch 渲染输出至 DMA / DAC3202 | 与 Dante 互通须通过手动 RTP/SAP 对齐或专用网关（非原生 Dante） |
| **Crestron** | DM NAX (`DM-NAX-8ZSA` / `DM-NAX-AMP-X300` 等) | 原生 **AES67**；部分型号支持原生 **Dante / AES67** 双协议 | 2ch AES67 流收发，依赖 IGMP Snooping 与 PTPv2 | 可与开启 AES67 兼容模式的 Dante 设备互通；跨网段组播须配置 IGMP Snooping 与 Querier |
| **Extron** | DMP 64/128 Plus AT / AXI 22 AT / AXI 44 AT | **Dante**（AT 型号，支持 DDM）+ **AES67** 兼容模式 | AT 型号内置 Dante 接口并支持 Dante Domain Manager (DDM) | AES67 兼容模式须通过 Dante Controller 开启 |
| **Bose Professional** | ControlSpace EX-1280 / EX-1280C / EX-440C / EX-UH | **Dante**（内置） | EX 系列支持 **64×64ch** Dante | 须配合 ControlSpace Designer 与 Dante Controller 进行矩阵和网络路由配置 |
| **Harman / BSS** | Soundweb OMNI (`256p`/`512p`) / Soundweb London | **Soundweb OMNI**：原生 **Dante / AES67**<br>**Soundweb London**：原生 **BLU-link** | OMNI 最高 **512×512 @ 96 kHz**；London BLU-link 为 256ch 菊花链总线 | London 系列须经 BLU-DA / BLU-DAN 桥接接入 Dante / AES67 网络 |
| **Powersoft** | Unica / Duecanali DSP+D / Quattrocanali DSP+D / T-Series | **Dante + AES67** | Unica 原生支持 Dante/AES67；Duecanali/Quattrocanali `DSP+D` 等型号支持 Dante 及 AES67 | `DSP+D` 等型号须通过 ArmoníaPlus 与 Dante Controller 配置 AES67 |
| **Ferrofish** | Pulse16 DX / A32pro Dante | **Dante** + MADI (SFP) + ADAT | **64×64ch** Dante，具备 Primary / Secondary 冗余网口 | 支持 Dante 与 MADI (SFP)、ADAT 间自由交叉路由 |
| **Behringer / Midas** | WING / X32 / Midas HD96-24 / M32 | **AES50** (SuperMAC/HyperMAC) + **StageConnect** + **Dante**（扩展卡）+ **Waves** (SoundGrid/ProLink) | StageConnect（WING / SC-U）：单根 3-pin XLR 传 32ch @ 48 kHz；Dante 卡：X-DANTE 32×32、WING-DANTE 64×64、KT DN32-DANTE、HD96 CM1 插槽 | AES50 与 StageConnect 为自有 L1/L2 非 IP 链路，接入标准 AoIP 网络须配 Dante 或 Waves 扩展卡 |
| **TASCAM** | ML-32D / ML-16D / Sonicview / Studio Bridge | ML-32D/16D & Sonicview：**Dante**（ML 系列支持 **SMPTE ST 2110-30** 固件）；Studio Bridge：**无原生 AoIP** | ML-32D/16D 与 Sonicview 具备 Primary / Secondary 冗余网口；Studio Bridge 为 24-track SD 录机 + 24×24 USB/模拟接口 | 选型需注意 Studio Bridge 不带原生 AoIP 网口；ML 系列跑 ST 2110-30 须刷对应固件 |
| **Audio-Technica** | ATND1061 (`ATND1061DAN`) / ES954 | `ATND1061DAN`：原生 **Dante** + AES67 模式；`ES954`：模拟 4 振膜吊麦阵列（无原生 AoIP） | `ATND1061DAN` 支持 PoE 供电与 Dante AES67 模式 | `ES954` 须接入 `ATDM-1012DAN` 等 Dante 混音器方可入网 |
| **Adamson** | CS-Series (`CS7`/`CS10`/`CS118`/`CS119`) / CS Gateway / CS Bridge | **Milan** 认证冗余 AVB | 单网线菊花链同时传输音频与控制 | 接入非 Milan 设备须经 CS Gateway / CS Bridge 桥接 AES/EBU 与模拟信号 |
| **NEXO** | NXAMP4x1mk2 / 4x2mk2 / 4x4mk2 | 扩展槽可选 **Dante / AES67**（`NXDT104mk2` / `NXAEDT`）或 **EtherSound**（`NXES104`）；机身双网口仅用于 NeMo 控制 | 扩展卡支持 **44.1–96 kHz**（Dante/AES67）及 AES/EBU | 机身自带双网口不承载音频，AoIP 音频传输必须安装后部扩展卡 |

### 2. 官方手册 / 白皮书直链索引（HTTP 200）

- **Dolby**
  - CP950 / CP950A 手册 PDF：https://professional.dolby.com/siteassets/products/cp950a/dolby_cp950-cp950a_manual_issue_13.pdf
  - IMS3000 产品页：https://professional.dolby.com/product/dolby-cinema-imaging-products/ims3000/
  - DAC3202 产品页：https://professional.dolby.com/product/dolby-audio-solutions-for-movie-theaters/dac3202/
  - **受限说明**：IMS3000 完整安装手册位于 `customer.dolby.com` 登录墙后，未收录直链 URL。
- **Crestron**
  - DM NAX 产品方案页：https://www.crestron.com/Products/Featured-Solutions/DM-NAX-Audio
  - DM NAX 官方手册：https://docs.crestron.com/en-us/8918/Content/Topics/Product-Manual/DM-NAX-Audio-over-IP.htm
- **Extron（受限说明）**
  - `www.extron.com` 对非浏览器请求返回 TCP Connection Reset / WAF 拦截，无法实抓确认 HTTP 200，未收录直链 URL。
- **Bose Professional**
  - EX-1280 产品页：https://boseprofessional.com/products/processors/open-architecture/ex-1280/controlspace-ex-1280-digital-signal-processor
  - EX 端点分类页：https://boseprofessional.com/product-category/processors/endpoints
- **Harman / BSS**
  - Soundweb OMNI 256p 产品页：https://bssaudio.com/en/products/256p
  - BLU-link 技术页：https://bssaudio.com/en/blu-link
- **Powersoft**
  - AES67 应用笔记 PDF：https://www.powersoft.com/api/media/file/PS_AN_AES67_on_DSP%2B_A%2B_models.pdf?v=msa4lvj2
  - Unica T 数据表 PDF：https://www.powersoft.com/api/media/file/PS_unicaTouring4T_DS_EN.pdf?v=ms9fk98b
  - Duecanali 系列：https://www.powersoft.com/en/products/install-amps/duecanali-series
  - Quattrocanali 系列：https://www.powersoft.com/en/products/install-amps/quattrocanali-series
  - T-Series 系列：https://www.powersoft.com/en/products/touring-amps/t-series
- **Ferrofish**
  - Pulse16 DX 产品页：https://www.ferrofish.com/product/pulse16-dx/?v=55add3d845bf
  - A32pro Dante 产品页：https://www.ferrofish.com/a32pro-dante-converter-multimode/?v=55add3d845bf
- **Behringer / Midas**
  - Behringer WING：https://www.behringer.com/en/products/0603-AEN
  - Behringer X-DANTE：https://www.behringer.com/en/products/0606-ABX
  - Behringer SC-U (StageConnect)：https://www.behringer.com/en/products/0606-AEG
  - Midas M32：https://www.midasconsoles.com/en/products/0603-ADX
  - Midas 官网（含 HD96 入口）：https://www.midasconsoles.com/en
- **TASCAM**
  - ML-16D / ML-32D：https://www.tascam.eu/en/ml-16d_ml-32d
  - Sonicview XP / Studio Bridge：`tascam.com/us/product/` 区域直链易随官网改版 404，请通过 `tascam.eu` / `tascam.com` 官方支持站检索对应型号手册。
- **Audio-Technica**
  - ATND1061 产品页：https://www.audio-technica.com/en/atnd1061
  - ES954 产品页：https://www.audio-technica.com/en/es954
- **Adamson**
  - Adamson Control / CS 生态页：https://power.adamsonsystems.com/control/
- **NEXO**
  - NXAMP4x2mk2 产品页：https://www.nexo-sa.com/products/nxamp4x2mk2/
  - NXAMPmk2 手册/彩页 PDF：https://www.nexo-sa.com/wp-content/uploads/42679-NXAMP-MKII-Brochure-V9-WEB.pdf
  - **受限说明**：`nxamp4x4mk2` 路径实测返回 HTTP 403，未收录直链 URL。
