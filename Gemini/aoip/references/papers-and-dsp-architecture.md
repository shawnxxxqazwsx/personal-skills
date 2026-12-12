# AoIP DSP, Clocking, Redundancy, and Packet-Recovery Architecture

Use this reading and architecture map for the cross-protocol engineering fundamentals shared across AoIP stacks: time filtering, asynchronous sample-rate conversion (ASRC), PTP/gPTP clock servos, hitless dual-network redundancy, and WAN anti-jitter/FEC/PLC recovery. All linked URLs were verified HTTP 200 on `2026-12-13`; paywalled or anti-bot-gated publications (such as AES eLibrary, IEEE Xplore, Analog Devices, and HAL) are cited by author, year, and DOI/document ID without direct links.

## Contents

- Engineering Pillars Quick-Reference Matrix
- Time Filtering and Adaptive Resampling
- Hardware/Software ASRC and Polyphase Sinc Interpolation
- IEEE 1588 PTP / 802.1AS gPTP Servos and Timestamping
- Deterministic Transport and Hitless Dual-Network Redundancy
- WAN Anti-Jitter, FEC, and Packet Loss Concealment (PLC)
- Suggested Reading Paths

## Engineering Pillars Quick-Reference Matrix

| Pillar | Representative Works / Standards | Core Algorithm / Mechanism | Key Engineering Parameters & Bounds | Typical AoIP Role |
|---|---|---|---|---|
| **1. Time filtering & adaptive resampling** | Adriaensen (LAC 2005, LAC 2012); `zita-resampler`, `zita-ajbridge`, `zita-njbridge` | 2nd/3rd-order delay-locked loop (DLL) maps discrete interrupts to smooth monotonic time; outer PI loop steers variable resampling ratio | `< 1 ppm` ratio stability in `zita-ajbridge`; continuous ratio variation without pitch wobble | Bridges between unsynchronized audio cards or non-PTP UDP streams (`zita-n2j`/`j2n`) |
| **2. Hardware/software ASRC & polyphase sinc** | Adams & Kwan (*JAES* 1993, ADI `AD1890`/`AD1896`); `libsoxr`, `libsamplerate`, PipeWire SPA | Polyphase Kaiser/Blackman-windowed sinc FIR interpolation + closed-loop phase-ratio estimator | `AD1896`: 24-bit/192 kHz, 139–142 dB SNR, `7.75:1` to `1:8`; PipeWire SPA `resample.quality` `0–14` (default `4` = 48 taps, `MAX_PHASES=1024`) | Hardware TDM/AES3 domain isolation; software host graph mixing and drift tracking |
| **3. PTP / gPTP servos & timestamping** | Linux `SO_TIMESTAMPING`; `linuxptp` (`ptp4l`/`phc2sys`), `statime`, `chrony`; Giorgi & Narduzzi (2011) | PI servo (`linuxptp` `pi.c`) vs. Kalman state-space oscillator phase/frequency/noise tracking (`statime`, Giorgi 2011) | `linuxptp` defaults: `kp_scale=0.7, ki_scale=0.3` (HW) vs. `0.1 / 0.001` (SW); sub-microsecond PHC precision | AES67, SMPTE ST 2110 / ST 2059-2, RAVENNA, and L2 AVB/Milan (`802.1AS`) media clocking |
| **4. Deterministic transport & hitless redundancy** | SMPTE ST 2022-7:2019 + EBU Tech 3371 + JT-NM TR-1001-1; IEEE 802.1CB FRER; Avnu Milan | L3 Red/Blue RTP sequence/timestamp deduplication vs. L2 R-TAG replication/elimination (Vector/Match recovery) | Sub-ms to ms (bounded by path skew buffer) in ST 2022-7; ~2 ms L2 budget in Milan; zero-loss single-link failover | Broadcast IP facilities (ST 2110-30/-31) and deterministic L2 live/install networks |
| **5. WAN anti-jitter, FEC & PLC** | RTP RFC 3550/3611; Moon et al. (1998/1999); Roc Toolkit 0.4.0; WebRTC NetEQ; Opus ML (`mlcodec`); SRT | Clock-skew LP envelope removal; `rs8m`/`ldpc` AL-FEC; NetEQ TSM playout; Opus DRED/LACE/FARGAN; SRT TSBPD + selective NAK ARQ | Roc `ldpc` (`RFC 6816`) for > 1024 packets, `rs8m` for low-latency small blocks; SRT buffer >= `4 x RTT`; Opus DRED >= 1 s history | Unmanaged LAN/Wi-Fi, WebRTC ingest/egress, and WAN broadcast contribution |

## Time Filtering and Adaptive Resampling

Software audio I/O wakes on periodic OS interrupts with scheduling jitter. Directly differentiating noisy block timestamps to drive a resampler introduces audible pitch flutter; a DLL separates interrupt jitter from true clock drift.

| Work / Implementation | Access | Engineering Focus |
|---|---|---|
| Fons Adriaensen, *Using a DLL to Filter Time* (LAC 2005) | [LAC 2005 PDF](https://kokkinizita.linuxaudio.org/papers/usingdll.pdf) | Derives a 2nd/3rd-order delay-locked loop that turns jittery periodic callbacks into a monotonic sample-to-wallclock time mapping |
| Fons Adriaensen, *Controlling Adaptive Resampling* (LAC 2012) | [Paper PDF](https://kokkinizita.linuxaudio.org/papers/adapt-resamp.pdf), [Slides PDF](https://kokkinizita.linuxaudio.org/papers/adapt-resamp-pres.pdf) | Dual-loop control architecture driving a variable-ratio resampler from noisy block timestamps without oscillation or pitch modulation |
| `libzita-resampler` (`Resampler` / `VResampler`) | [Documentation](https://kokkinizita.linuxaudio.org/linuxaudio/zita-resampler/resampler.html) | Fixed-ratio and continuously variable-ratio (`VResampler`) polyphase Kaiser-sinc implementation via coefficient linear interpolation |
| `zita-ajbridge` & `zita-njbridge` | [Quickguide](https://kokkinizita.linuxaudio.org/linuxaudio/zita-ajbridge-doc/quickguide.html), [Index](https://kokkinizita.linuxaudio.org/linuxaudio/) | Production ALSA-to-JACK (`a2j`/`j2a`) and 64-ch UDP unicast/multicast (`j2n`/`n2j`) bridges achieving `< 1 ppm` ratio stability without word clock |

## Hardware/Software ASRC and Polyphase Sinc Interpolation

Hardware ASRCs isolate asynchronous digital audio interfaces (such as AES3, MADI, or cross-domain AoIP bridges) in silicon, whereas host mixers and non-PTP software stacks rely on bandlimited polyphase sinc interpolation.

| Work / Implementation | Access | Engineering Focus |
|---|---|---|
| Robert Adams & Tom Kwan, *Theory and VLSI Architectures for Asynchronous Sample-Rate Converters* (*JAES* Vol. 41 No. 7/8, 1993) & *Jitter Analysis of Asynchronous Sample-rate Conversion* (95th AES Convention, 1993) | Paywalled (AES eLibrary; no direct link) | Foundational VLSI polyphase FIR + digital phase-ratio tracking theory behind commercial hardware ASRCs |
| Analog Devices `AD1890` / `AD1896` ASRC Architectures | Timeout / bot-gated (`analog.com`; no direct link) | Reference hardware ASRC benchmarks (`AD1890` first-gen 106–120 dB; `AD1896` 24-bit/192 kHz up to 139–142 dB SNR across `7.75:1` to `1:8` ratios) |
| `libsoxr` (The SoX Resampler Library, Rob Sykes) | [chirlu/soxr](https://github.com/chirlu/soxr) (SourceForge mirror returns HTTP 403) | High-precision 1D and variable-rate polyphase resampler with `soxr-lsr.h` drop-in compatibility |
| `libsamplerate` (Secret Rabbit Code, Erik de Castro Lopo) | [libsndfile/libsamplerate](https://github.com/libsndfile/libsamplerate), [Quality Reference](https://libsndfile.github.io/libsamplerate/quality.html) | Bandlimited sinc interpolation in C with explicit SNR/bandwidth tradeoffs across converter presets |
| PipeWire SPA Native Resampler | [spa-resample(1)](https://docs.pipewire.org/page_man_spa-resample_1.html), [resample-native.c](https://gitlab.freedesktop.org/pipewire/pipewire/-/blob/master/spa/plugins/audioconvert/resample-native.c) | Native Blackman-windowed sinc resampler (`resample.quality` `0–14`, default `4` = 48 taps, dynamic `8–1024` taps, `MAX_PHASES=1024`) |

## IEEE 1588 PTP / 802.1AS gPTP Servos and Timestamping

Media-clock accuracy in AES67, SMPTE ST 2110, RAVENNA, and Avnu Milan depends on NIC/MAC hardware timestamping (PHC) paired with a properly damped clock servo; software timestamping alone leaves OS scheduling jitter in the path.

| Work / Implementation | Access | Engineering Focus |
|---|---|---|
| Linux Kernel Networking Timestamping (`SO_TIMESTAMPING`) | [Kernel Docs](https://www.kernel.org/doc/html/latest/networking/timestamping.html) | Normative Linux socket API for `SOF_TIMESTAMPING_RX/TX_HARDWARE` and PTP Hardware Clock (PHC) correlation |
| `linuxptp` (`ptp4l` / `phc2sys`, Richard Cochran) | [richardcochran/linuxptp](https://github.com/richardcochran/linuxptp) (SourceForge returns HTTP 403) | Standard Linux IEEE 1588 / 802.1AS implementation; `pi.c` applies distinct PI gains (`kp_scale=0.7, ki_scale=0.3` HW vs. `0.1 / 0.001` SW) |
| `statime` (Pendulum Project) | [pendulum-project/statime](https://github.com/pendulum-project/statime) | Memory-safe Rust IEEE 1588-2019 (PTPv2.1) stack supporting modern state-space/Kalman-style filtering servos |
| `chrony` | [Documentation](https://chrony-project.org/documentation.html), [Comparison](https://chrony-project.org/comparison.html), [chrony.conf (v4.6)](https://chrony-project.org/doc/4.6/chrony.conf.html) | Hardware-timestamped NTP/PHC reference and `ntpshm`/`phc2sys` system-clock discipline comparison |
| Giada Giorgi & Claudio Narduzzi, *Performance Analysis of Kalman-Filter-Based Clock Synchronization in IEEE 1588 Networks*, *IEEE Trans. Instrum. Meas.* 60(8), pp. 2902–2909 (2011) | Paywalled / 202 anti-bot (`DOI: 10.1109/TIM.2011.2113120`; no direct link) | Models local oscillator phase, frequency offset, and process noise with a Kalman filter for IEEE 1588 servo stability |

## Deterministic Transport and Hitless Dual-Network Redundancy

Broadcast L3 IP uses packet-level Red/Blue sequence merging (**SMPTE ST 2022-7**), whereas L2 AVB/TSN uses reserved bandwidth shaping (**802.1Qav/Qat**), strict media profiles (**Milan**), or frame-level replication/elimination (**IEEE 802.1CB FRER**).

| Standard / Paper / Reference | Access | Engineering Focus |
|---|---|---|
| EBU Tech 3371 — *The Technology Pyramid for Media Nodes* | [tech3371.pdf](https://tech.ebu.ch/docs/tech/tech3371.pdf) (`tech.ebu.ch/pyramid` returns 403) | Broadcast facility baseline aligning ST 2059-2 PTP, ST 2110-30/-31, ST 2022-7 seamless protection switching, and NMOS |
| JT-NM TR-1001-1 & JT-NM Tested | [JT-NM Home](https://www.jt-nm.org/), [TR-1001-1](https://www.jt-nm.org/tr-1001-1), [JT-NM Tested](https://www.jt-nm.org/jt-nm-tested) | System environment rules (v1.1, 2020) and multi-vendor ST 2110 / ST 2022-7 / NMOS interoperability test catalogs |
| RAVENNA Network & ST 2110 / AES67 Mapping | [ravenna-network.com](https://www.ravenna-network.com/) (`aimsalliance.org/white-papers/` returns 406) | Explains how ST 2110-30 tightens AES67 (`ST 2059-2` follower-only, `Media Clock Offset=0`, IGMPv3/SSM, Levels A/B/C up to 64 ch @ 125 µs) vs. `-31` AM824 |
| Lisa Maile et al., *Ensuring Reliable and Predictable Behavior of IEEE 802.1CB Frame Replication and Elimination* (2023) | [arXiv:2306.13469](https://arxiv.org/abs/2306.13469) | Analyzes FRER Vector/Match recovery functions, history windows, and reset timers to prevent false drops or duplicate frames |
| Peter Danielis et al., *Frame Replication and Elimination for Reliability in Time-Sensitive Networks* (2021) | [arXiv:2109.13677](https://arxiv.org/abs/2109.13677) | Open-source OMNeT++ FRER simulation model evaluating transient and permanent link failover |
| 5G-ACIA White Paper — *Integration of 5G with Time-Sensitive Networking* | [5G-ACIA White Paper](https://5g-acia.org/whitepapers/integration-of-5g-with-time-sensitive-networking-for-industrial-communications/) | Examines IEEE 802.1CB FRER mapping across heterogeneous redundant TSN paths (IEEE `1.ieee802.org`/`standards.ieee.org` pages returned 403 in this sweep) |
| Avnu/OpenAvnu & `milan-fpga` | [Avnu/OpenAvnu](https://github.com/Avnu/OpenAvnu), [kebag-logic/milan-fpga](https://github.com/kebag-logic/milan-fpga) (`avnu.org` returns 403) | Avnu AVB/TSN reference stack and open-source SystemVerilog TSN data-plane reference targeting Milan Spec v1.2 |

## WAN Anti-Jitter, FEC, and Packet Loss Concealment (PLC)

Over unmanaged Wi-Fi or WAN links without LAN PTP, receivers must separate linear crystal clock skew from stochastic network jitter, bound latency with adaptive playout or TSBPD windows, and mask bursts using application-layer FEC, ARQ, or neural PLC.

| Work / Standard / Repo | Access | Engineering Focus |
|---|---|---|
| IETF RFC 3550 (RTP) & RFC 3611 (RTCP XR) | [RFC 3550](https://www.rfc-editor.org/rfc/rfc3550.txt), [RFC 3611](https://www.rfc-editor.org/rfc/rfc3611.txt) | Normative RTP timestamps, RTCP SR wallclock mapping, interarrival jitter estimation, and jitter-buffer delay metrics |
| Sue B. Moon, Jim Kurose & Don Towsley, *Packet Audio Playout Delay Adjustment: Performance Bounds and Algorithms* (*Multimedia Systems*, 1998) | [Springer Link](https://link.springer.com/10.1007/s005300050073) | Derives online quantile-based playout delay bounds balancing latency against late-loss rate |
| Ramjee et al. (IEEE INFOCOM 1994) & Moon, Skelly, Towsley (IEEE INFOCOM 1999) | Paywalled / 202 anti-bot (`DOI: 10.1109/INFCOM.1994.337672`; `DOI: 10.1109/INFCOM.1999.749287`; no direct link) | Classic adaptive talkspurt playout (`1994`) and linear-programming lower-envelope clock-skew removal (`1999`) |
| Roc Toolkit 0.4.0 Internals (`rs8m`, `ldpc`, Frequency Estimator & Resampler) | [FEC](https://roc-streaming.org/toolkit/docs/internals/fec.html), [FE & Resampler](https://roc-streaming.org/toolkit/docs/internals/fe_resampler.html), [Network Protocols](https://roc-streaming.org/toolkit/docs/internals/network_protocols.html), [GitHub](https://github.com/roc-streaming/roc-toolkit), [RFC 6816](https://www.rfc-editor.org/info/rfc6816/) | `rs8m` (GF($2^8$)) for low-latency small blocks vs. `ldpc` (RFC 6816 LDPC-Staircase) for > 1024 packets; frequency estimator + continuous resampling (HAL `hal-00850118v1` gated) |
| WebRTC NetEQ (`libwebrtc`) & Empirical TSM Analysis | [neteq.h](https://webrtc.googlesource.com/src/+/main/api/neteq/neteq.h), [webrtcHacks Deep Dive](https://webrtchacks.com/how-webrtcs-neteq-jitter-buffer-provides-smooth-audio/), [Cinar, Melvin & Počta 2016](http://komunikacie.uniza.sk/artkey/csl-201601-0003_a-black-box-analysis-of-the-extent-of-time-scale-modification-introduced-by-webrtc-adaptive-jitter-buffer-and-i.php) | `NetEqNetworkStatistics`, `delay_manager` histogram target delay, `decision_logic`, and time-scale modification (accelerate/preemptive expand) tradeoffs |
| Opus Baseline & IETF `mlcodec` Extensions (2022–2026) | [RFC 6716](https://www.rfc-editor.org/info/rfc6716/), [RFC 7587](https://www.rfc-editor.org/info/rfc7587/), [opus-codec.org](https://opus-codec.org/), [draft-ietf-mlcodec-opus-extension-07](https://datatracker.ietf.org/doc/draft-ietf-mlcodec-opus-extension/), [draft-ietf-mlcodec-opus-dred-07](https://datatracker.ietf.org/doc/draft-ietf-mlcodec-opus-dred/) | Baseline Opus codec/RTP framing plus backward-compatible Padding extensions for Deep Redundancy (**DRED**, >= 1 s history) |
| Opus ML Trilogy (Valin / Büthe / Mustafa et al., 2022–2024) | [DRED (2022)](https://arxiv.org/abs/2212.04453), [LACE (2023)](https://arxiv.org/abs/2307.06610), [NoLACE (2023)](https://arxiv.org/abs/2309.14521), [FARGAN (2024)](https://arxiv.org/abs/2405.21069) | RDO-VAE deep redundancy (**DRED**), causal adaptive-convolution enhancement (**LACE/NoLACE**), and low-complexity pitch-predicted synthesis (**FARGAN**) |
| SRT (`draft-sharabayko-srt-01`: TSBPD & Selective ARQ) | [Datatracker](https://datatracker.ietf.org/doc/draft-sharabayko-srt/), [HTML Draft](https://haivision.github.io/srt-rfc/draft-sharabayko-srt.html), [Technical Overview PDF (2018)](https://ossrs.io/lts/zh-cn/assets/files/SRT_Protocol_TechnicalOverview_DRAFT_2018-10-17-e74c1ba00b24e7149bf46826be46cc62.pdf) | 32-bit microsecond TSBPD pacing (`RCVLATENCY >= 4 x RTT`), compressed NAK ARQ, and `TLPKTDROP` head-of-line bounding (`haivision.com` & `srtalliance.org` 403) |

## Suggested Reading Paths

```text
Understand software clock-drift tracking -> Adriaensen (2005 DLL) -> Adriaensen (2012 Adaptive Resampling) -> zita-resampler
Design hardware or host ASRC -> Adams & Kwan (1993) -> PipeWire resample-native.c / libsoxr
Debug LAN PTPv2 / gPTP lock -> Linux SO_TIMESTAMPING -> linuxptp pi.c -> statime / Giorgi & Narduzzi (2011)
Architect hitless LAN redundancy -> EBU Tech 3371 + JT-NM TR-1001-1 (L3 ST 2022-7) or Maile 2023 (L2 802.1CB FRER)
Build WAN / Wi-Fi packet recovery -> Moon et al. (1998) -> Roc internals / WebRTC NetEQ -> Opus DRED + SRT TSBPD
```
