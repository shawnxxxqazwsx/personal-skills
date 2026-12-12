# AoIP 安全治理、云化 REMI 制作与下一代沉浸声 NGA / S-ADM 导览

- **适用范围**：广电与专业 AoIP 的零信任安全/密钥治理、云端容器化 DSP 与 REMI 远程制作/连线协议，以及下一代沉浸声（NGA / S-ADM over IP）与 SMPTE ST 2059-1 时间同步基准。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓确认返回 HTTP 200 的官方标准页、白皮书 PDF、产品文档与开源仓库；对 WAF 拦截（403/406）、反爬校验或付费墙站点仅作文字注明，不编造失效直链。

---

## 一、AoIP 安全加密、鉴权与零信任治理

### 1. 安全协议与机制速查表

| 协议 / 标准 / 产品 | 作用域与层级 | 核心密码学与鉴权机制 | 密钥 / 信任治理 | 工程要点与选型边界 |
|---|---|---|---|---|
| **AMWA BCP-003-01** (`v1.0.1`) | L4–L7 控制面（NMOS HTTP/WS） | TLS 1.3（首选）/ TLS 1.2 + X.509 PKI | 私有或企业 CA；服务端及可选 mTLS 双向校验 | IS-04/05/07/10 传输加密基线；是 BCP-003-02/-03 强前置条件 |
| **AMWA BCP-003-02** (`v1.0.0`) + **IS-10** (`v1.0.1`) | L7 控制面 API 授权 | OAuth 2.0 + JWT（RS256/ES256 等签名校验） | Auth Code（交互用户）/ Client Credentials（IS-04/07 M2M） | 细粒度读写 Scope 鉴权，必须运行在 BCP-003-01 TLS 之上 |
| **AMWA BCP-003-03** (`v1.0.0`) | 控制面证书生命周期 | EST（RFC 7030）over TLS + DNS-SD/mDNS 发现 | 自动化证书签发、轮换与吊销 | 解决大规模广电节点零接触 TLS 证书下发与续期 |
| **EBU R 143** (`2025-03` PDF) | 广电供应链与零信任治理 | 8 大安全域（Vendor ISMS / OS / SD / IM / PS / Cloud SaaS / BC / SM） | 采购 RFI/RFP 安全合规声明（Assertion） | 广电设施“超越边界防御”的采购与全生命周期合规基线 |
| **IEEE 1588-2019 Clause 16.14** + **NTS4PTP** | 时钟同步面（PTPv2.1） | Prong A（`AUTHENTICATION TLV` + HMAC-SHA-256 ICV + 防重放）；Prong B（IPsec/MACsec）；Prong C（BC/隔离）；Prong D（监控/YANG） | 手工/GDOI 或 IETF **NTS4PTP**（TLS-KE 协商会话密钥） | 保护 BMCA 与 Sync/Delay_Req 防欺骗；NTS4PTP 补齐自动密钥管理与启动重放缺口 |
| **IEEE 802.1AE-2018 (MACsec)** | L2 链路层（AVB/TSN/AES67/ST 2110） | GCM-AES-128 / GCM-AES-256（逐帧完整性 + 机密性 + 防重放） | MKA（802.1X-2020）逐跳点对点协商 | 线速硬件加解密、确定性极低抖动，不破坏 PTP 与 QoS 优先级队列 |
| **Dante Media Encryption** + **DDM / Director** | L3/L4 媒体流 + 管理面 | **AES-256** 媒体流端到端加密（Brooklyn 3 / DEP 等硬件零额外延迟） | **DDM / Dante Director** 内置 KMS 自动分发轮换密钥 + RBAC | 支持 `Strict`（强制加密）与 `Compatible`（兼容回退）；非托管网络无法启用 |
| **SRTP (RFC 3711)** / **DTLS-SRTP (RFC 5764)** | L4/L5 实时媒体（WebRTC / WAN AoIP） | SRTP（AES-CM / AES-GCM + HMAC-SHA1）；DTLS-SRTP（媒体路径内 DTLS 握手导出密钥） | 带内协商 Master Key/Salt，SDP `a=fingerprint` 绑定证书指纹 | 零外带信令密钥暴露，WebRTC 与浏览器连线媒体加密标准 |
| **Haivision SRT (Haicrypt)** | L4 广域网可靠传输 | **AES-128 / AES-192 / AES-256**（`AES-CTR`，以 32-bit 包序号作 CTR） | 口令经 PBKDF2 派生 KEK（RFC 3394 Key Wrap）包裹 SEK；`KMmsg` 带内交换 + 奇偶密钥无缝轮换 | `SRTO_PASSPHRASE` / `SRTO_PBKEYLEN`（16/24/32）/ `SRTO_ENFORCEDENCRYPTION`；CTR 天然容忍丢包乱序 |

### 2. 一手规范与官方文档直链（HTTP 200）

- **AMWA NMOS 安全规范族**：[BCP-003-01 (v1.0.1)](https://specs.amwa.tv/bcp-003-01/latest/)、[BCP-003-02 (v1.0.0)](https://specs.amwa.tv/bcp-003-02/latest/)、[BCP-003-03 (v1.0.0)](https://specs.amwa.tv/bcp-003-03/latest/)、[IS-10 (v1.0.1)](https://specs.amwa.tv/is-10/latest/)
- **EBU 网络安全建议**：[EBU R 143 全文 PDF (2025-03)](https://tech.ebu.ch/docs/r/r143.pdf)（注：`tech.ebu.ch/publications/r143` 摘要页返回 HTTP 403，受限未列）
- **PTP 与链路安全**：[IETF NTS4PTP (`draft-ietf-ntp-nts-for-ptp-04`)](https://datatracker.ietf.org/doc/draft-ietf-ntp-nts-for-ptp/)（注：`standards.ieee.org` 与 `1.ieee802.org` 上 IEEE 1588-2019 / 802.1AE-2018 文本返回 HTTP 403/付费墙，受限未列）
- **Dante 安全管理**：[Dante Domain Manager](https://www.getdante.com/products/network-management/dante-domain-manager/)、[Dante Director](https://www.getdante.com/products/network-management/dante-director/)（注：`audinate.com` 与部分 `getdante.com/support/faq/...` 返回 HTTP 403，受限未列）
- **WAN / WebRTC 媒体加密**：[RFC 3711 (SRTP)](https://datatracker.ietf.org/doc/html/rfc3711)、[RFC 5764 (DTLS-SRTP)](https://datatracker.ietf.org/doc/html/rfc5764)、[Haivision SRT Encryption Spec](https://github.com/Haivision/srt/blob/master/docs/features/encryption.md)

---

## 二、云端、虚拟化与 REMI 广电音频制作

### 1. 云化传输、虚拟 DSP 与远程连线速查表

| 协议 / 平台 / 工具 | 版本 / 锚点 | 传输与部署架构 | 核心机制与工程定位 |
|---|---|---|---|
| **AWS Elemental MediaConnect** | `latest` UG | **CDI**（同 Region 无压缩）/ **ST 2110 JPEG XS** / **SRT** / **Zixi** / **RIST** | 云端广播级流枢纽：Region 内 CDI 低延迟互联，混合入口支持 ST 2110-22，REMI 贡献支持 SRT/Zixi/RIST + 加密/CIDR 白名单 |
| **EBU DMF & MXL** | MXL `v1.1+` | 单机 **Flow API**（PTP 纳秒索引共享内存环形缓冲）+ 跨节点 **Fabric API**（RDMA） | 解耦容器化制作（K8s/Docker）的网络封包开销，用零拷贝共享内存替代同节点 ST 2110，支持 Float32 音频与 V210 视频 |
| **VSF TR-06 (RIST)** | `TR-06-1` (2020-06) / `TR-06-2` (2026-12) / `TR-06-3` (2024-06) | **Simple**：RTP/UDP + NACK ARQ；**Main**：GRE-in-UDP 单端口隧道 + AES/PSK/DTLS/EAP-SRP；**Advanced**：可靠 IP 隧道 + 链路绑定 | Main 支持多路径绑定与认证；Advanced 提供隧道级 ARQ 与 LZ4 压缩，可透传 ST 2110 等任意 IP/以太网流 |
| **Lawo HOME Apps** | `HOME mc² DSP` / `HOME Power Core` | COTS x86/GPU 容器化微服务（本地 / 转播车 / AWS·GCP），HOME 统一编排 | 将 A__UHD Core / Power Core 音频 DSP 软件化，混合支持 **ST 2110 / AES67 / RAVENNA / Dante / NDI / SRT** |
| **Calrec ImPulseV** | 96 / 140 / 256 路 DSP | 公有云 / 私有云 / COTS 容器化虚拟核心 + 物理控台或 **Calrec Assist** 浏览器控制 | 保留全通道处理与最高 **7.1.4** 沉浸声混音，支持按 4 周 / 12 周 / 1 年 OpEx 短周期授权 |
| **Telos Infinity VIP & Axia Altus** | VIP + Altus / Altus SE | 无矩阵分布式 IP 内通（WebRTC + 多端）+ 浏览器端虚拟调音台 | **Infinity VIP** 消除中央矩阵并支持虚拟评论员面板（VCP）；**Axia Altus** 提供纯软件多推子广播混音 |
| **Clear-Com Gen-IC & Unity Intercom** | Gen-IC Essential/Premium；Unity Cloud/Self-Hosted | **Gen-IC**：云管理 + I.V. Core 终端混音（Agent-IC/Station-IC + LQ 硬件桥）；**Unity**：Mac/云 Server + 客户端 | **Gen-IC** 面向大型广电（SkyPort 最高 24 通道/384 终端 + 80 路 LQ 2W/4W/SIP）；**Unity** 轻量含远程 Tally |
| **远程录音与广电连线** | Cleanfeed / Source-Connect 4 / SessionLinkPRO / Jamulus / VDO.Ninja | **WebRTC 浏览器**：Cleanfeed, SessionLinkPRO, VDO.Ninja；**DAW 插件**：Source-Connect；**低延迟 UDP**：Jamulus | **Cleanfeed** 零安装立体声连线；**Source-Connect** 为 VO/ADR 行业标准；**SessionLinkPRO** 音画同步多路返送；**Jamulus** 实时合奏；**VDO.Ninja** P2P 直连 OBS/vMix |

### 2. 一手标准、产品与开源仓库直链（HTTP 200）

- **云端传输与共享内存 SDK**：[AWS MediaConnect Protocols](https://docs.aws.amazon.com/mediaconnect/latest/ug/protocols.html)、[EBU DMF / MXL (`dmf-mxl/mxl`)](https://github.com/dmf-mxl/mxl)（注：`tech.ebu.ch/dmf` 与 `tech.ebu.ch/dmf/mxl` 返回 HTTP 403，受限未列）
- **VSF TR-06 (RIST)**：[VSF Technical Recommendations 总目](https://vsf.tv/technical-recommendations/)、[RIST Forum](https://www.rist.tv/)、[TR-06-1 Simple (2020-06 PDF)](https://static.vsf.tv/download/technical_recommendations/VSF_TR-06-1_2020_06_25.pdf)、[TR-06-2 Main (2026-12 PDF)](https://static.vsf.tv/download/technical_recommendations/VSF_TR-06-2_2026-12-01.pdf)、[TR-06-3 Advanced (2024-06 PDF)](https://static.vsf.tv/download/technical_recommendations/VSF_TR-06-3_2024_06_12.pdf)（注：`code.videolan.org/rist/librist` 返回反爬虫校验页，未列作直链）
- **虚拟化 DSP 与云内通**：[Lawo HOME Apps](https://lawo.com/products/home-solution-apps/)、[HOME mc² DSP](https://lawo.com/products/home-mc%c2%b2-dsp/)、[HOME Power Core](https://lawo.com/products/home-power-core/)、[Calrec ImPulseV](https://calrec.com/shop/broadcast-audio-consoles/impulsev/)、[Telos Infinity VIP](https://www.telosalliance.com/ip-intercom-communications/telos-infinity/VIP-virtual-intercom-platform)、[Axia Altus](https://www.telosalliance.com/consoles-audio-mixing/broadcast-consoles/virtual-mixing/axia-altus)、[Clear-Com Gen-IC](https://www.clearcom.com/product/gen-ic?id=41631)、[Unity Intercom](https://www.unityintercom.com/)
- **远程录音与连线**：[Cleanfeed](https://cleanfeed.net/)、[Source-Connect Docs](https://support.source-elements.com/)、[SessionLinkPRO](https://www.sessionlinkpro.com/)、[Jamulus (GitHub)](https://github.com/jamulussoftware/jamulus)、[VDO.Ninja Docs](https://docs.vdo.ninja/)、[VDO.Ninja (GitHub)](https://github.com/steveseguin/vdo.ninja)

---

## 三、下一代沉浸声 NGA / S-ADM over IP

### 1. S-ADM 传输与同步标准速查表

| 标准 / 工作流 | 版本 / 锚点 | 承载层与映射路径 | 核心工程机制与互操作定位 |
|---|---|---|---|
| **ITU-R BS.2125** | `BS.2125-1` (2022-05) | 传输无关元数据模型 | 定义 **S-ADM (Serial ADM)**：将静态 ADM（BS.2076）序列化为逐帧 XML 流，支持线性直播中的动态对象、床声道与个性化呈示 |
| **SMPTE ST 2110-41** | `ST 2110-41` (2024 首版 / 2026 修订) | RTP over IP（FMX） | **Fast Metadata 框架**：独立于 ST 2110-40（SDI ANC）的通用 RTP 载荷、SDP 信令与分段机制，凭 PTP 与 `-20`/`-30` 精确对齐 |
| **SMPTE ST 2127-2** | `ST 2127-2` | S-ADM → ST 2110-41 | 规定 MGA / S-ADM 如何打包进 **ST 2110-41** RTP 流，音频本底由 **ST 2110-30**（PCM）并行传输 |
| **SMPTE ST 2116** | `ST 2116` | S-ADM → ST 337 → AES3 / ST 2110-31 | 定义 S-ADM 经 ST 337 封装后在 AES3 及 IP 侧 **ST 2110-31** 中的透传格式，是广电过渡期最成熟的硬件互操作路径 |
| **Dolby Atmos over IP** | Dolby E / E-AC-3 JOC / S-ADM | `ST 2110-31`（码流）或 `-30` + `-41`/`-31`（S-ADM） | 制作/贡献域经 `-31` 透传 Dolby E 或以 PCM（`-30`）+ S-ADM（`-31` ST 2116 / `-41` ST 2127-2）协同；播发侧编码为 **E-AC-3 JOC** 或 **AC-4** |
| **Fraunhofer MPEG-H 3D Audio** | ISO/IEC 23008-3 / IP 工作流 | `ST 2110-30/-31` + `ST 2110-41` (S-ADM) | 全 IP 制作链以 `-30` 传音频 + `-41` 传实时 S-ADM（兼容经 `-31` 传 ST 2116），支持多格式无缝切换与对白增强/多语言交互 |
| **SMPTE ST 2059-1 / -2** | `ST 2059-1` / `ER 1002:2017` | IEEE 1588 PTPv2（1970 TAI Epoch） | 以 `1970-01-01T00:00:00 TAI` 为纪元，确定性推导视频帧相位、音频采样时钟及 **SMPTE ST 12-1 LTC** 时间码，替代黑场/脉冲同步 |

### 2. 一手标准、文档与开源工具直链（HTTP 200）

- **ITU-R 与 EBU ADM 基线**：[ITU-R BS.2125-1 索引页](https://www.itu.int/rec/R-REC-BS.2125/en)、[BS.2125-1 官方原文 PDF (2022-05)](https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.2125-1-202205-I!!PDF-E.pdf)、[EBU ADM 标准矩阵](https://adm.ebu.io/documents/adm_standards.html)、[EBU ADM Studio 互操作指南](https://adm.ebu.io/tech/ADM_studio.html)
- **SMPTE ST 2110 / S-ADM / ST 2059**：[SMPTE ST 2110 套件总览](https://www.smpte.org/standards/st2110)、[ST 2110-41](https://smpte.io/doc/st2110-41/)、[ST 2127-2](https://smpte.io/doc/st2127-2/)、[ST 2116](https://smpte.io/doc/st2116/)、[ST 2110-31](https://smpte.io/doc/st2110-31/)、[ST 2059-1](https://smpte.io/doc/st2059-1/)、[ST 2059-2](https://smpte.io/doc/st2059-2/)、[SMPTE ER 1002:2017 免费工程报告 PDF](<https://www.smpte.org/hubfs/er1002-2017%20(2).pdf?hsLang=en>)（注：SMPTE 正式标准全文需会员/付费购买；`atsc.org` 返回 HTTP 403，`aimsalliance.org` 返回 HTTP 406，均未列直链）
- **Dolby & Fraunhofer 制作规范**：[Dolby Serial-ADM 文档](https://professionalsupport.dolby.com/s/article/Serial-ADM?language=en_US)、[Dolby E / ADM / S-ADM Emission Profile](https://professionalsupport.dolby.com/s/article/Dolby-E-ADM-and-S-ADM-Profile-for-emission?language=en_US)、[MPEG-H IP 工作流合作页](https://mpegh.com/ip-workflow-partner/)、[Fraunhofer MPEG-H 制作工具](https://www.iis.fraunhofer.de/en/ff/amm/broadcast-streaming/mpegh-audio-production-tools.html)
- **开源 S-ADM / ADM 工具仓库**：[ebu/libadm](https://github.com/ebu/libadm)（C++11 BS.2076 解析构建库）、[DolbyLaboratories/AM-Viewer](https://github.com/DolbyLaboratories/AM-Viewer)（Web 版 S-ADM 实时抓包分析器，支持 ST 2110-31/-41）、[immersive-audio-live/ADM-OSC](https://github.com/immersive-audio-live/ADM-OSC)（现场对象控制到 ADM 的轻量 OSC 协议规范）
