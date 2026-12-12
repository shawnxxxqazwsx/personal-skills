# 嵌入式 AoIP 芯片、OS 内核实时调优与合规测试手册

- **适用范围**：嵌入式 AoIP 芯片/OEM 模块/FPGA IP 与开发 SDK、三大操作系统（Linux / macOS / Windows）内核与网卡实时调优基线，以及 AMWA NMOS、EBU LIST、Avnu Milan、JT-NM、AES67 PICS 与 Wireshark 合规测量及抓包手册。
- **核验日期**：`2026-12-13`
- **链接收录原则**：仅收录经实抓验证返回 HTTP 200 的一手官方文档、规范页、PDF 与开源仓库直链；所有遇 WAF、限流、HTTP 403/406 或付费墙/NDA 限制的站点均仅在受限说明中列出域名与原因，不附带失效或受阻链接。

---

## 一、嵌入式 OEM 芯片、模块与开发 SDK

### 1. OEM 芯片、SoC、NIC 与开发栈矩阵

| 生态 / 厂商 | 产品 / 方案 | 形态与核心架构 | 协议与标准版本 | 通道 / 速率 / 关键特性 | 同步 / TSN / 控制面 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Audinate** | **Brooklyn 3** | Mini-PCI OEM 模块（Zynq-7000 FPGA SoC，pin 兼容 Brooklyn II） | Dante、AES67、SMPTE ST 2110（配合 DDM） | 64×64ch @ 48/96 kHz，1GbE | 硬件 PTP，DDP / Dante API |
| **Audinate** | **Ultimo / Ultimo X** | 单芯片 ASIC | Dante、AES67 | 2×2 / 4×4ch，低成本 / PoE 终端 | 硬件 PTP，DDP (Dante Device Protocol) |
| **Audinate** | **Broadway** | 单芯片 ASIC | Dante、AES67 | 最高 16×16ch @ 96 kHz，1GbE，~0.25 ms | 硬件 PTP，DDP 控制面 |
| **Audinate** | **Dante HC** | FPGA IP 核（Single FPGA） | Dante、AES67、ST 2110（DDM） | 512×512ch 双向无压缩 | 硬件 PTP，DDP / 宿主控制 |
| **Audinate** | **DEP / DAL** | DEP：Linux（x86/ARM）或 SHARC DSP 软件栈；DAL：Win/macOS C/C++ SDK | Dante、AES67 | 通道数依宿主算力而定 | 软件/宿主 NIC PTP，DDP / DAL API |
| **Merging** | **ZMAN** | 59.6×44.5 mm OEM 夹层模块（双 ARM + FPGA，pin 兼容 Brooklyn II） | RAVENNA、AES67、ST 2110-30/-31、ST 2022-7 | 256×256ch（512×512 矩阵），32 流，最高 384 kHz / DSD256 | 低相噪板载时钟，PTPv2（1588-2008 / ST 2059-1），NMOS IS-04/IS-05，ANEMAN |
| **XMOS** | **xCORE-200 / xcore.ai** | 多核确定性微控制器（XS2 / XS3，如 XU316） | IEEE AVB（802.1AS、1722、1722.1 AVDECC、802.1Q SRP/MRP）、Avnu Milan | 软硬件协同 MAC + 媒体时钟恢复 PLL；xCORE-200 为官方 `sw_avb` / `lib_tsn` 主力，xcore.ai（XS3）常需定制/三方栈 | 硬件时间片确定性执行；Milan 需 32-bit AAF 与特定 AVDECC 模型扩展 |
| **NXP** | **i.MX RT1170 / 8M Plus / LS1028A** | RT1170：1GHz M7+M4 MCU；8MP：4×A53+M7；LS1028A：含 4 口 Felix TSN 交换机 + ENETC | IEEE 802.1AS-2020（含多域）、802.1Qbv、802.1Qbu、802.1Qci | RT1170 / 8MP 作 TSN 端点；LS1028A 作 TSN 桥接/交换机兼端点 | Real-time Edge Software（`PREEMPT_RT` Linux / `tc` / `tsntool` / `sysrepo` NETCONF） |
| **Intel** | **I210 / I225 / I226** | PCIe 网卡控制器（I210：1GbE `igb`；I225/I226：2.5GbE `igc`） | IEEE 1588 PHC、802.1AS-2020（I225/I226）、802.1Qav (CBS)、802.1Qbv (TAS)、ETF LaunchTime | I210：硬件 CBS + ETF；I225/I226：4 TX 队列全支持 LaunchTime + 硬件 Qbv + 双 1588 定时器 | Linux `tc-etf`（`SO_TXTIME`） / `tc-cbs` / `linuxptp` / AF_XDP TX metadata |
| **Microchip** | **LAN9662 / LAN9668 / KSZ9477** | LAN9662：4 口 TSN + A7 + RTE；LAN9668：8 口 TSN + 2×PHY；KSZ9477：7 口网管交换机 | IEEE 1588v2、TSN（802.1AS/Qbv/Qav 等，LAN966x）、HSR/PRP（KSZ9477） | 1GbE（SGMII/RGMII/MII） | Linux `switchdev` / DSA 驱动架构；LAN966x 完整寄存器手册需 NDA |
| **ADI** | **A²B (AD2428 / AD2433)** | 单对双绞线菊花链音频总线收发器（非以太网，AEC-Q100） | ADI 专有 A²B 协议（非 IP 边界：I2S/TDM + I2C + SPI + 时钟 + 供电） | 节点间 15 m / 总长 40 m+；AD2433 增强至最高 50 W 总线供电与 10 Mbps SPI | 固定超帧同步（~50 µs 确定性延迟），SigmaStudio / SigmaStudio+ 图形化配置 |
| **Macnica** | **MPA1000 / ME10** | MPA1000：全栈 OEM 模块；ME10：23×23 mm 484-BGA SoC | SMPTE ST 2110、IPMX (VSF TR-10)、AMWA NMOS IS-04/IS-05 | 1GbE 传输 4K60p 4:4:4（JPEG-XS/TicoXS）+ 7.1ch L-PCM（48kHz/24-bit）+ USB HID KVM | 亚帧级延迟，RESTful NMOS 发现与连接管理 |

### 2. 官方规格书、SDK 与开源仓库直链（HTTP 200）

- **Audinate / Dante**
  - Dante Brooklyn 3 Datasheet (2024-06 PDF)：https://www.getdante.com/wp-content/uploads/2024/06/dante_brooklyn3.pdf
  - Dante for Audio Manufacturers 总览页：https://www.getdante.com/products/solutions-for-manufacturers/dante-for-audio/
  - Dante Application Library (DAL)：https://www.getdante.com/software/dante-application-library/
  - Ultimo / Broadway / Dante HC / DEP for SHARC 产品说明：请访问 `getdante.com/products/solutions-for-manufacturers/dante-for-audio/`（`audinate.com/press/` 对部分自动化抓取返回 WAF 403，故不单列新闻稿直链）
- **Merging ZMAN**
  - RAVENNA Network — ZMAN OEM Module：https://www.ravenna-network.com/product/zman-oem/
  - Merging Technologies 官网：https://www.merging.com/
- **XMOS AVB / TSN**
  - `xmos/lib_tsn`：https://github.com/xmos/lib_tsn
  - `xcore/sw_avb`：https://github.com/xcore/sw_avb
- **NXP TSN**
  - Real-time Edge Software User Guide：请在 NXP 官方文档门户 `docs.nxp.com` 检索最新版 `REALTIMEEDGEUG`（`nxp.com/docs/en/user-guide/` 静态 PDF 路径已随版本更替返回 404）
  - `nxp-real-time-edge-sw`：https://github.com/nxp-real-time-edge-sw
  - i.MX 8M Plus 官方文档：https://docs.nxp.com/bundle/IMX8MPCEC/page/topics/imx_8m_plus_introduction.html （i.MX RT1170 数据手册请在 `docs.nxp.com` 检索最新版 `IMXRT1170` 文档）
- **Intel I210 / I225 / I226（Linux 内核驱动与时间接口）**
  - `igb` 驱动文档：https://docs.kernel.org/networking/device_drivers/ethernet/intel/igb.html
  - 硬件时间戳 / PTP Driver API / AF_XDP TX Metadata：https://docs.kernel.org/networking/timestamping.html 、https://docs.kernel.org/driver-api/ptp.html 、https://docs.kernel.org/networking/xsk-tx-metadata.html
- **Microchip TSN**
  - `microchip-ung/bsp-doc`：https://github.com/microchip-ung/bsp-doc
  - Linux Kernel `switchdev` 文档：https://docs.kernel.org/networking/switchdev.html
- **Macnica MPA1000 / ME10**
  - ME10 SoC IPMX Datasheet (PDF)：https://www.macnica.com/content/dam/macnicaglobal2/americas/mai/en/pdfs/products/macnica-products/me10-soc-ipmx-transceiver-soc.pdf
  - MPA1000 Launch Kit 2-Pager (2022-04 PDF)：https://www.macnica.co.jp/business/semiconductor/macnica_products/MPA1000%20Launch%20Kit%202%20pager%20202204.pdf
- **受限站点说明（未列 URL）**：`xmos.com` 产品页（HTTP 406）、`intel.com` ARK 规格页（HTTP 403）、`microchip.com` 产品页（HTTP 403，且 LAN966x 完整寄存器手册需 myMicrochip/NDA）、`analog.com` AD2428/AD2433 产品页（WAF HTTP 403）。

---

## 二、操作系统内核与 NIC 实时调优指南（Linux / macOS / Windows）

### 1. Linux（PREEMPT_RT、PHC 时间戳、TSN Qdiscs、Kernel Bypass、LinuxPTP）

| 技术域 | 工程调优基线 | 已核验官方直链 (HTTP 200) |
| :--- | :--- | :--- |
| **`PREEMPT_RT`** | Linux **v6.12** 主线合入（`CONFIG_PREEMPT_RT`）。将 `spinlock_t`/`rwlock_t` 转为带优先级继承的 `rt_mutex`，并强制 `CONFIG_IRQ_FORCED_THREADING`。音频/PTP 线程使用 `SCHED_FIFO` + `mlockall()`，隔离核（`isolcpus`/`nohz_full`）并禁用深层 CPU C-states | *注：`wiki.linuxfoundation.org` 实测受 WAF 阻断，未列 URL* |
| **`SO_TIMESTAMPING` & PHC** | `setsockopt(..., SO_TIMESTAMPING, SOF_TIMESTAMPING_RX_HARDWARE + TX_HARDWARE + RAW_HARDWARE)`；TX 硬件时间戳经 `MSG_ERRQUEUE`（`recvmsg` cmsg）返回；PHC 通过 `/dev/ptpX` 暴露为 POSIX 时钟供 `clock_gettime`/`clock_adjtime` 调用 | https://www.kernel.org/doc/html/latest/networking/timestamping.html<br>https://www.kernel.org/doc/html/latest/driver-api/ptp.html |
| **`ethtool -T`** | 启动 `ptp4l` 前先运行 `ethtool -T <iface>`，确认网卡驱动具备 `hardware-transmit`、`hardware-receive`、`hardware-raw-clock` 及绑定的 `PTP Hardware Clock` 索引 | https://man7.org/linux/man-pages/man8/ethtool.8.html |
| **TSN Qdiscs (`mqprio`, `ETF`, `TAPRIO`)** | `mqprio` 将 SKB 优先级映射至硬件 TX 队列；`tc-etf`（Earliest TxTime First）依据 `SO_TXTIME` 精确调度发包时间（RB-tree 或 NIC 硬件卸载）；`tc-taprio` 按流量类别执行 IEEE 802.1Qbv 时间门控 | https://man7.org/linux/man-pages/man8/tc-mqprio.8.html<br>https://man7.org/linux/man-pages/man8/tc-etf.8.html<br>https://man7.org/linux/man-pages/man8/tc-taprio.8.html |
| **`AF_XDP` & `DPDK`** | `AF_XDP`（`XSK` + UMEM 四环 RX/TX/FILL/COMPLETION + `XDP_REDIRECT`）绕过内核协议栈并支持 `xsk_tx_metadata` `txtime` 发包；`DPDK`（`VFIO`/`UIO` + Poll Mode Drivers）实现零拷贝无中断高通道 AoIP 网关收发 | https://www.kernel.org/doc/html/latest/networking/af_xdp.html<br>https://doc.dpdk.org/guides/linux_gsg/index.html<br>https://doc.dpdk.org/guides/prog_guide/index.html |
| **LinuxPTP (`ptp4l`, `phc2sys`, `timemaster`)** | `ptp4l` 运行 OC/BC/TC 状态机与 BMCA 将 PHC（`/dev/ptpX`）同步至 GM（L2/802.1AS 使用 `-2 -f gPTP.cfg`）；`phc2sys -s eth0 -c CLOCK_REALTIME -w -m` 将系统时钟同步到 PHC；`timemaster` 协同 `ptp4l`/`phc2sys` 与 `chronyd`/`ntpd` | https://linuxptp.nwtime.org/<br>https://github.com/richardcochran/linuxptp |

### 2. macOS（CoreAudio HAL、实时调度、原生 AVB 与硬件时间戳边界）

| 技术域 | 工程调优基线 | 已核验官方直链 (HTTP 200) |
| :--- | :--- | :--- |
| **`AudioServerPlugIn` HAL** | 用户态 HAL 驱动包位于 `/Library/Audio/Plug-Ins/HAL`；实现 `AudioServerPlugInDriverInterface` 虚表（`StartIO` / `StopIO` / `DoIOOperation`）与 `AudioServerPlugInIOCycleInfo` 时序同步，通过 `Info.plist` 中 `AudioServerPlugIn_MachServices` 完成沙箱 IPC | https://developer.apple.com/documentation/coreaudio<br>https://developer.apple.com/documentation/coreaudio/audioserverplugindriverinterface<br>https://developer.apple.com/documentation/coreaudio/audioserverpluginhostinterface |
| **`THREAD_TIME_CONSTRAINT_POLICY` vs Audio Workgroups** | 传统 Mach `thread_policy_set(..., THREAD_TIME_CONSTRAINT_POLICY)` 仅设定 `period`/`computation`/`constraint`，在 Apple Silicon 上缺少 P/E 核协同。现代最佳实践：通过 `kAudioDevicePropertyIOThreadOSWorkgroup` 获取设备 `os_workgroup_t`，并用 `os_workgroup_join()` 将辅助 DSP/网络线程加入同一工作组（异步实时线程用 `AudioWorkIntervalCreate`） | https://developer.apple.com/library/archive/documentation/Darwin/Conceptual/KernelProgramming/scheduler/scheduler.html<br>https://developer.apple.com/documentation/audiotoolbox/workgroup_management<br>https://developer.apple.com/documentation/audiotoolbox/workgroup_management/adding_parallel_real-time_threads_to_audio_workgroups<br>https://developer.apple.com/documentation/audiotoolbox/workgroup_management/adding_asynchronous_real-time_threads_to_audio_workgroups<br>https://developer.apple.com/documentation/os/os_workgroup_join<br>https://developer.apple.com/documentation/coreaudio/kaudiodevicepropertyiothreadosworkgroup |
| **原生 AVB (`avbdeviced`, 802.1AS/1722, TB vs USB-C)** | `avbdeviced`（`/usr/sbin/avbdeviced`）管理持久化 AVB 实体与 IEEE 1722.1 ATDECC；内核层实现 IEEE 802.1AS gPTP 与 1722 AVTP（`kAudioDeviceTransportTypeAVB`）。**硬件边界**：必须使用内置 Apple 以太网口或暴露 MAC/PHY 硬件时间戳（`AVBControllerState`）的 **Thunderbolt** PCIe 网卡；通用 **USB-C** 网卡（Realtek/ASIX 等）缺少硬件时间戳支持，无法用于 AVB（`system_profiler SPEthernetDataType` 显示 `AVB Support: No`） | https://developer.apple.com/documentation/coreaudio/kaudiodevicetransporttypeavb<br>*(注：`support.apple.com` AVB 用户指南受限流/WAF 阻断，未列 URL)* |

### 3. Windows（WASAPI / WaveRT / ASIO、MMCSS、NIC 与 DPC/ISR、W32Time PTP）

| 技术域 | 工程调优基线 | 已核验官方直链 (HTTP 200) |
| :--- | :--- | :--- |
| **WASAPI Exclusive / WaveRT / ASIO** | **WASAPI Exclusive** 绕过系统音频引擎混音器；**WaveRT** 直接将环形 DMA 缓冲区暴露给客户端并支持 DMA 事件通知与 `DEVPKEY_KsAudio_PacketSize_Constraints2`；**Steinberg ASIO SDK**（专有/GPLv3 双许可）提供驱动到 DAW 的直通缓冲切换 | https://learn.microsoft.com/en-us/windows/win32/coreaudio/exclusive-mode-streams<br>https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/introducing-the-wavert-port-driver<br>https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio<br>https://github.com/audiosdk/asio |
| **MMCSS `Pro Audio`** | 调用 `AvSetMmThreadCharacteristics("Pro Audio", ...)` 提升实时线程优先级。WASAPI 独占模式下，当设备周期 `< 10 ms` 时系统数据泵线程自动归类为 **`Pro Audio`**（`>= 10 ms` 为 `Audio`） | https://learn.microsoft.com/en-us/windows/win32/procthread/multimedia-class-scheduler-service |
| **NIC 调优 (RSS, IntMod, EEE) 与 DPC/ISR** | 避免 NIC ISR、DPC 与音频实时线程争抢同一 CPU 核。**Interrupt Moderation**（`OID_GEN_INTERRUPT_MODERATION`）与 **EEE**（802.3az）会引入微突发抖动与唤醒尖峰，低延迟 AoIP/PTP 须禁用；启用 **RSS** 分散 RX DPC 负载。微软基线：**ISR <= 25 µs**、**DPC <= 100 µs**（可用 `tracelog -dpcisr -UsePerfCounter` 追踪） | https://learn.microsoft.com/en-us/windows-server/networking/technologies/network-subsystem/net-sub-performance-tuning-nics<br>https://learn.microsoft.com/en-us/windows-server/networking/technologies/network-subsystem/net-sub-performance-counters<br>https://learn.microsoft.com/en-us/windows-hardware/drivers/network/interrupt-moderation<br>https://learn.microsoft.com/en-us/windows-hardware/drivers/network/introduction-to-receive-side-scaling |
| **`W32Time` PTP 与 Winsock/IPHelper 时间戳** | **Win10 1809 / Server 2019+** 内置 `ptpprov.dll`（`W32Time\TimeProviders\PtpClient`、`PtpMasters` 注册表、UDP **319/320**，仅支持 **PTPv2 over IPv4 UDP** **E2E** 两步模式，无原生 L2 裸以太网或 P2P）。自研 AoIP/PTP 守护进程通过 `GetInterfaceActiveTimestampCapabilities` 查询 NIC 能力、`CaptureInterfaceHardwareCrossTimestamp` 关联 NIC PHC 与 QPC，并结合 Winsock `SIO_TIMESTAMPING` / `SO_TIMESTAMP` / `SIO_GET_TX_TIMESTAMP` 获取硬件时间戳 | https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/windows-time-service-tools-and-settings<br>https://learn.microsoft.com/en-us/windows/win32/winsock/winsock-timestamping<br>https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getinterfaceactivetimestampcapabilities<br>https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-captureinterfacehardwarecrosstimestamp |

---

## 三、合规测试、PCAP 测量与认证手册

### 1. 标准合规测试套件、PCAP 指标与认证体系

| 体系 / 工具 | 核心测试套件、指标与工程作用 | 已核验官方直链 (HTTP 200) |
| :--- | :--- | :--- |
| **AMWA `nmos-testing`** | 自动化 NMOS 测试框架：`IS-04-01`（Node API）、`IS-05-01`（Connection Management API）、`IS-08-01`（Channel Mapping API）、`IS-08-02`（IS-08/IS-04 交互）、`BCP-003-01`（HTTPS/WSS 安全通信）、`BCP-003-02`（OAuth 2.0 授权 / `IS-10`） | https://github.com/AMWA-TV/nmos-testing<br>https://specs.amwa.tv/nmos-testing/ |
| **AMWA `sdpoker` & `sony/nmos-cpp`** | `sdpoker`：按 RFC 4566、SMPTE ST 2110 与 AES67 校验 SDP 语法与约束（已集成进 `nmos-testing`）；`nmos-cpp`：C++ NMOS Registry 与虚拟节点（IS-04/05/07/08/09），常作测试基准 SUT/Registry | https://github.com/AMWA-TV/sdpoker<br>https://github.com/sony/nmos-cpp |
| **EBU LIST (`pi-list`) & ST 2110 PCAP 指标** | **ST 2110-21（视频）**：`C_inst`（瞬时网络兼容模型突发度 vs `C_max`）与 `VRX`（虚拟接收缓存占用 vs `VRX_full` 溢出/欠载门限）。**ST 2110-30 / AES67（音频）**：包到达时间 vs RTP 时间戳差值（`Delta Packet vs. RTP`，按 Narrow/Wide 与 1 ms / 125 µs 包间隔设限）及包间抖动校验 | https://github.com/ebu/pi-list<br>https://github.com/ebu/pi-list/blob/master/docs/video_timing_analysis.md<br>https://github.com/ebu/pi-list/blob/master/docs/audio_timing_analysis.md |
| **UNH-IOL Avnu / Milan 认证、PICS、AETS & Milan Manager** | **UNH-IOL**：Avnu / TSN / Milan 授权测试实验室（RTF）；**PICS**：通过 Avnu CMS 提交的协议实现一致性声明（筛选 IEEE 1588/PTP、MVRP 等用例）；**AETS**：Avnu 内部研发预测试套件（Windows 控制端 + 实时 Linux 测试引擎）；**Milan Manager**：跨厂商免费 Milan-AVB 发现、时钟、流路由与离线设计工具 | https://www.iol.unh.edu/<br>https://milanmanager.com/ |
| **JT-NM Tested & TR-1001-1** | **TR-1001-1**：定义 ST 2110 工程网络中的设备行为基线（DHCP、DNS-SD、AMWA IS-04/05/09、BCP-002-01 分组）；**JT-NM Tested**：时点互通评估目录（含 *August 2022* 等报告，区分 *Capable* 与 *Capability not Demonstrated*，非正式认证） | https://www.jt-nm.org/tr-1001-1<br>https://www.jt-nm.org/jt-nm-tested |
| **AES67-2018 / AES67-2023 PICS & Plugfests** | 自 AES67-2018 附录引入并延续至 AES67-2023（关联 `AES-R19`），公开厂商传输、采样率、包时间、PTP profile、发现与 ST 2110-30 能力声明表；互操作报告含 `AES-R12-2014`（Munich）、`AES-R15-2015`（Washington）、`AES-R17-2017`（London） | *注：`aes.org`（含 PICS 库、AES67-2023 规范及 Plugfest 报告）受 WAF/付费墙 403 阻断，未列 URL* |
| **其他受限认证门户** | `tech.ebu.ch/list`（EBU LIST 门户）、`avnu.org/milan/` 与 `avnu.org/certification/` 均返回 WAF/HTTP 403，未列直链 URL | — |

### 2. Wireshark AoIP 解码器与过滤速查表（HTTP 200）

- 通用抓包过滤语法参考（CaptureFilters）：https://wiki.wireshark.org/CaptureFilters

| 协议 | 显示过滤器 (Display Filter) | 官方字段参考页 (`wireshark.org`, HTTP 200) | 抓包过滤与工程备注 |
| :--- | :--- | :--- | :--- |
| **PTP (IEEE 1588)** | `ptp` | https://www.wireshark.org/docs/dfref/p/ptp.html | 抓包：`port 319 or port 320`（L3 UDP）或 `ether proto 0x88f7`（L2 gPTP/802.1AS） |
| **RTP** | `rtp`（如 `rtp.p_type`） | https://www.wireshark.org/docs/dfref/r/rtp.html | 动态 UDP 端口；若未自动识别可使用 *Telephony > RTP* 或 *Decode As* |
| **RTCP** | `rtcp` | https://www.wireshark.org/docs/dfref/r/rtcp.html | 与 RTP 成对使用（通常为相邻奇数 UDP 端口） |
| **SAP** | `sap` | https://www.wireshark.org/docs/dfref/s/sap.html | AES67 / Dante SAP SDP 通告（`udp port 9875`） |
| **AVTP / IEEE 1722** | `ieee1722` | https://www.wireshark.org/docs/dfref/i/ieee1722.html | L2 AVB/TSN 媒体传输帧（`ether proto 0x22f0`） |
| **AVDECC / IEEE 1722.1** | `ieee17221` | https://www.wireshark.org/docs/dfref/i/ieee17221.html | AVDECC 发现与连接控制（AECP / ACMP / ADP） |
| **mDNS** | `dns && udp.port == 5353` | https://www.wireshark.org/docs/dfref/d/dns.html | 由 `dns` 解码器解析（无独立 `mdns` dfref）；抓包过滤 `udp port 5353` |
| **IGMP** | `igmp` | https://www.wireshark.org/docs/dfref/i/igmp.html | 组播成员加组/离组与 Querier 探测（`igmp`） |
| **NMOS HTTP/JSON** | `http` / `json`（如 `http.request.uri contains "/x-nmos" && json`） | https://www.wireshark.org/docs/dfref/h/http.html<br>https://www.wireshark.org/docs/dfref/j/json.html | 结合 `dns && udp.port == 5353` 排查 IS-04 mDNS 服务发现与 IS-05 SDP 交互 |
