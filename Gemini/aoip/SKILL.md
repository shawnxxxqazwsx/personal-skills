---
name: aoip
description: >-
  Navigate, architect, debug, and verify Audio-over-IP (AoIP) and networked audio
  ecosystems across Layer 3 IP (AES67, SMPTE ST 2110-30/-31, ST 2022-7, ST 2059-2,
  RAVENNA, AMWA NMOS IS-04/05/08, AES70/OCA, Dante, Q-LAN, Livewire+, WheatNet-IP,
  VBAN, NDI Audio, WebRTC WHIP/WHEP, SRT, JackTrip) and Layer 2 AVB/TSN (IEEE
  802.1AS/Qat/Qav, IEEE 1722/1722.1 ATDECC, Avnu Milan, Waves SoundGrid, plus
  L1/L2 non-IP boundaries such as AES50/StageConnect/Ultranet). Includes curated
  official standards, white papers, manufacturer AoIP manuals, managed switch
  deployment guides, open-source stacks, conformance suites, and the Chlora AoIP
  engineering navigation map. Use for AoIP protocol selection, third-party
  hardware/broadcast interop, PTP/gPTP clocking, switch QoS/IGMP design, or
  Chlora network-audio development; do not trigger for generic local DAW UI,
  spatial-audio acoustics (`immersive-audio`), or hardware-EQ modeling.
---

# Audio over IP (AoIP)

Keep transport layers, clock domains, and control planes explicit; anchor changeable device/standard claims to primary official documentation; treat this skill as a **navigation atlas** rather than a raw spec dump.

## Scope boundary

- **In scope:** AoIP protocol families and interoperability boundaries, PTP/gPTP media clocking and ASRC/bypass tradeoffs, official standards/white papers/conformance suites, pro-audio/studio/broadcast/live-sound/cinema manufacturer AoIP manuals, managed switch IGMP/EEE/DSCP/PTP configuration, open-source reference stacks/analyzers, and Chlora's AoIP architecture guide.
- **Out of scope:** spatial rendering/acoustics/ADM authoring (`immersive-audio`), generic DAW session UI operation (`daw-control`), Chlora UI visual styling (`chlora-ui`), and non-networked analog/USB audio debugging.

## Route the request

Read this file first, then open only the `references/` guides needed for the current task.

| Need | Read |
|---|---|
| Protocol taxonomy, official standards, white papers & conformance suites (AES67, ST 2110, NMOS, AES70, Dante, Q-LAN, AVB/Milan, SoundGrid, Livewire+, WheatNet-IP, CobraNet, EtherSound, VBAN, NDI, WHIP/WHEP, SRT, JackTrip, PipeWire) | [references/standards-and-whitepapers.md](references/standards-and-whitepapers.md) |
| Studio converters, pro interfaces, broadcast consoles, intercoms, monitors, PTP grandmasters & analyzers (Merging, DirectOut, Focusrite, DAD, Avid, RME, MOTU, PreSonus, SSL, Yamaha, Lawo, Calrec, Evertz/Studer, Riedel, Clear-Com, Telos, Wheatstone, Genelec, DHD, Meinberg, Telestream, Brainstorm, Sonifex, Leader, etc.) | [references/vendors-studio-and-broadcast.md](references/vendors-studio-and-broadcast.md) |
| Live sound, amps, DSP matrices, wireless mics, cinema & commercial AV (L-Acoustics, Meyer Sound, d&b, Biamp, Q-SYS, Shure, Sennheiser, Symetrix, RTS/OMNEO, Dolby, Crestron NAX, Extron, Bose, BSS, Powersoft, Ferrofish, Behringer/Midas, TASCAM, Audio-Technica, Adamson, NEXO) | [references/vendors-live-install-and-cinema.md](references/vendors-live-install-and-cinema.md) |
| Managed AoIP switches **model-by-model** × protocol matrix (NETGEAR M4250/M4300/M4350/M4500, Luminex GigaCore Gen1/Gen2, L-Acoustics LS10, MOTU, PreSonus SW5E, Cisco Catalyst/CBS/IE, Arista 7050X/7280R3, NVIDIA Spectrum, Extreme, Hirschmann, Juniper, MikroTik, UniFi) | [references/switches-matrix.md](references/switches-matrix.md) |
| Cross-AoIP hardware gateways, clock bridges, software virtual audio matrices & unified control planes (Appsys, DirectOut, SSL, Klark Teknik, L-Acoustics, d&b, Biamp, Brainstorm, Sonifex, VB-Audio Matrix, PipeWire, `zita-njbridge`, GStreamer, AMWA IS-12, AES70-22, Ember+, ANEMAN, Hive, HOME, Orbit, MAGNUM, Cerebrum) | [references/cross-protocol-bridging.md](references/cross-protocol-bridging.md) |
| Switch IGMP/EEE/DSCP/PTP conflict tables, cross-ecosystem clock bridging & 4-step field troubleshooting | [references/switches-clocking-and-interop.md](references/switches-clocking-and-interop.md) |
| Foundational papers, DSP & clocking architecture (DLL time filtering, Kaiser-Sinc ASRC, PTP/gPTP servos, ST 2022-7 & IEEE 802.1CB FRER hitless redundancy, Roc FEC, WebRTC NetEQ, Opus DRED/LACE/FARGAN, SRT TSBPD) | [references/papers-and-dsp-architecture.md](references/papers-and-dsp-architecture.md) |
| Open-source stacks, conformance validators (`nmos-testing`, `sdpoker`, `pi-list`, `Hive`, `avdecc`, `linuxptp`, `PipeWire`, `MediaMTX`, `libdatachannel`), virtual drivers & Wireshark dissectors | [references/open-source-and-tools.md](references/open-source-and-tools.md) |
| AoIP security & zero-trust (AMWA BCP-003/IS-10, EBU R 143, PTPv2.1/NTS4PTP, MACsec, Dante AES-256, SRTP/SRT), cloud/virtualized/REMI broadcast (MediaConnect, EBU DMF/MXL, RIST, HOME Apps, ImPulseV, Altus, Gen-IC) & NGA/S-ADM over IP (ST 2110-41/-31, BS.2125-1, Dolby/MPEG-H) | [references/security-cloud-and-nga.md](references/security-cloud-and-nga.md) |
| Embedded OEM silicon/modules/SDKs (Brooklyn 3/Ultimo/Broadway/DEP/DAL, Merging ZMAN, XMOS, NXP, Intel I210/I226, Microchip, A²B, Macnica), OS/NIC real-time tuning (Linux `PREEMPT_RT`/PHC/ETF/`AF_XDP`, macOS HAL/Workgroups/`avbdeviced`, Windows WaveRT/ASIO/MMCSS/W32Time) & conformance certification playbooks (`nmos-testing`, EBU LIST, UNH-IOL Milan, JT-NM, Wireshark) | [references/silicon-os-and-tuning.md](references/silicon-os-and-tuning.md) |
| Extended global vendor directory (+53 vendors: radio/WAN codecs AEQ/Stagetec/Comrex/Tieline/PRODYS/AVT/Barix/WorldCast/GatesAir; touring PA/amps/consoles Avid S6L/Soundcraft/Cadac/CODA/Martin/RCF/Crown/Lab.gruppen/LEA; studio specialists Grace/Millennia/Neve/KLANG/Sound Devices/Lynx/Burl; commercial AV/wireless ClearOne/ADECIA/Sony/Lectrosonics/Wisycom/Beyerdynamic/Xilica/AUDAC/Magewell; fiber/IP backbone Optocore/BroaMan/Nevion/Imagine/GV/Ross/AJA/Blackmagic/Kiloview/Glensound) | [references/vendors-extended-directory.md](references/vendors-extended-directory.md) |
| Complete AoIP developer IETF RFC index (30 verified RFCs), high-performance open-source engines (Intel MTL DPDK, EBU MXL, GStreamer, FFmpeg, Rust `statime`/`str0m`/`open1722`/`rtrb`, SIP/N-ACIP `baresip`/`pjsip`/`libsrt`/`librist`) & cross-vendor control/diagnostic suites (LA Network Manager, Milan Manager, Nebra, R1, globcon, DADman, Araneo, Engage, Director, PTP Track Hound, RAV-2-SAP) | [references/rfc-and-engines-index.md](references/rfc-and-engines-index.md) |
| Chlora AoIP backend architecture map (6 protocol stacks, `MasterClockBus`/HAL discipline/auto-heal bypass, isolated zero-JUCE build/test lanes, interop invariants) | [references/chlora-aoip-guide.md](references/chlora-aoip-guide.md) |

## Live verification (`web-research`) and knowledge-base updates

1. **When to invoke `web-research`:** Trigger whenever local `references/` cannot answer a specific firmware/hardware question or may be stale—new standard revisions (AES67, SMPTE ST 2110, AMWA NMOS, Avnu Milan, IETF WHIP/WHEP), updated vendor firmware (e.g., Dante Brooklyn 3 ST 2110-30, MOTU/RME/PreSonus Milan certification), or switch OS changes. Prefer primary sources (normative spec pages, official manuals/datasheets, official GitHub repositories); label paywalled or WAF-blocked vendor portals honestly rather than guessing URLs.
2. **Closed-loop write-back (after task verification succeeds):** Merge verified, reusable facts into the matching `references/<topic>.md` in place with the primary URL and verification date (`YYYY-MM-DD`). Create a new `references/<topic>.md` only for a genuinely uncovered major AoIP domain, updating **Route the request** in the same edit.
3. **Anti-pollution guardrails:** Persist only reusable navigation facts (standards, official manual/whitepaper links, hardware protocol matrices, switch rules, architecture entry points). Never store one-off session logs, local user paths, credentials/LAN IPs, unverified URLs, or huge raw spec dumps.

## Resolve the protocol layer first

| Family | Layer | Clocking | Control / Discovery | Typical Examples |
|---|---|---|---|---|
| **Open Broadcast L3 IP** | L3 UDP/RTP (unicast/multicast) | IEEE 1588-2008/-2019 PTPv2 (AES67 / ST 2059-2) | SAP, mDNS/RTSP, AMWA NMOS (IS-04/05/08), AES70/OCA | AES67, SMPTE ST 2110-30/-31 (+ ST 2022-7), RAVENNA |
| **Commercial & Legacy L3 IP** | L3 UDP/IP | PTPv1 (Dante Classic), PTPv2 (Dante AES67/2110, Q-LAN, Livewire+, WheatNet-IP) | Dante Controller/DDM/Director, Q-SYS, Livewire, Navigator | Dante, Q-LAN, Livewire+ AES67, WheatNet-IP, OMNEO (Dante + AES70) |
| **Deterministic L2 AVB / TSN** | L2 IEEE 802.1 (non-routable IP) | IEEE 802.1AS gPTP (Domain 0) + IEEE 1722 CRF | IEEE 1722.1 ATDECC (ADP/ACMP/AECP) + Milan MVU / MSRP | Avnu Milan (v1.0–v1.3), Legacy AVB (MOTU/RME/macOS) |
| **Proprietary L2 & Non-IP L1/L2** | L2 raw Ethernet or L1 point-to-point | Master sync frame or embedded sample clock | Vendor controller / embedded mailbox | Waves SoundGrid (L2), CobraNet/EtherSound (L2); AES50, StageConnect, Ultranet (L1/L2 non-IP) |
| **WAN / Creator / Web Streaming** | L3 UDP/TCP (NAT/WAN-friendly) | Receiver adaptive jitter buffer / ASRC (no LAN PTP) | HTTP REST SDP (WHIP/WHEP), mDNS/Discovery, P2P | VBAN, NDI Audio, WebRTC WHIP/WHEP (Opus), SRT, JackTrip, SonoBus, Roc |

Do not confuse L1/L2 point-to-point links (AES50, StageConnect, Ultranet, MADI) with routable AoIP, and do not assume L2 AVB/Milan endpoints can talk to L3 AES67/Dante/ST 2110 without a hardware bridge.

## Core invariants and cautions

1. **Clocking before routing:** Every L3 AES67/ST 2110/Dante/RAVENNA stream requires one unambiguous PTP Grandmaster per domain; never run unbridged PTPv1 (Domain 0) and PTPv2 (Domain 0) on the same flat broadcast domain without Boundary Clock / domain isolation.
2. **DSCP 46 collision:** Classic Dante marks PTP as `DSCP 56 (CS7)` and Audio as `DSCP 46 (EF)`, whereas AES67 / Q-LAN mark PTP as `DSCP 46 (EF)` and Audio as `DSCP 34 (AF41)`. Align DSCP presets (Dante ≥ v4.2 AES67, Q-SYS Audinate QoS preset, or switch re-marking / VLAN separation) so audio never starves PTP.
3. **Switches make or break AoIP:** Disable IEEE 802.3az EEE (Green Ethernet) on every media port; enable IGMPv2/v3 Snooping + exactly **one** IGMP Querier per VLAN for multicast; use Avnu-certified AVB/TSN switches for Milan.
4. **Open-loop clock discipline vs. ASRC bypass:** Bypassing ASRC ("same-clock") is safe only when sender, receiver, and host audio HAL share the exact same effective clock rate and phase-monitored headroom; any residual ppm split or burst delay without health fallback and auto-heal re-entry causes persistent edge stuttering even while PTP reports `Locked`.
5. **Broadcast SDP & NMOS strictness:** ST 2110 / JT-NM controllers enforce explicit `a=ts-refclk` domain, `a=mediaclk:direct=0`, valid `channel-order`, multi-`a=group:DUP` preservation, odd UDP RTP ports (when RTCP is absent), IS-04 channel symbols (`U01..U64`), CORS/`OPTIONS`/`HEAD`, and IS-08 sub-resource directory routes.
6. **Milan vs. legacy AVB:** Milan mandates 32-bit AAF PCM (48/96/192 kHz, `ut=1` up-to channel formats), CRF media clock (`48 kHz, pull=0, timestamp_interval=96`), `LOCK_ENTITY` (no `ACQUIRE_ENTITY`), and MVU commands (`GET_MILAN_INFO`, `GET_MEDIA_CLOCK_REFERENCE_INFO` with `+6=defaultMcrPrio, +7=userMcrPrio`). Never assume single `AVB_INTERFACE[0]`, `CLOCK_DOMAIN[0]`, `configIndex=0`, or symmetric stream indices.
7. **WAN & creator protocols are asynchronous:** VBAN, NDI, WebRTC WHIP/WHEP, SRT, JackTrip, and SonoBus carry no LAN PTP; receiver-side jitter buffering, continuous RTP/frame timestamps across underruns, and drift-tracking ASRC are mandatory.

## Work method

1. Identify the exact **protocol family**, **devices/vendors**, and **network topology** (single LAN, routed L3 VLANs, dual-net ST 2022-7 / Milan redundancy, or WAN).
2. Open the matching `references/` guide(s) and check official manuals/white papers for vendor-specific caps (channel count, sample rate, packet time, PTP profile, DSCP, switch requirements).
3. Separate **clocking/sync**, **discovery/control**, **media transport**, and **host I/O / ASRC** layers when diagnosing faults or designing integrations.
4. Validate against open conformance tools (`sdpoker`, `nmos-testing`, `EBU LIST`, `Hive`, Wireshark) or Chlora's isolated zero-JUCE test suites before assuming third-party hardware compatibility.
5. Cite verified primary sources for any mutable spec or device capability; invoke `web-research` if a device or firmware revision is not yet covered.

## Response shape

Lead with the protocol/interoperability verdict and recommended architecture. Follow with the clock/DSCP/switch checklist, device-specific constraints, verification path, and verified primary references.
