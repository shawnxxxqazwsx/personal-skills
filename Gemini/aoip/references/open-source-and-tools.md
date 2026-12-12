# Open-Source AoIP Stacks, Conformance Suites, Virtual Drivers, and Analyzers

Use this index for reference implementations, automated conformance verification, Linux/cross-platform AoIP hosts, virtual audio drivers, and packet-capture diagnostics. All listed URLs were verified HTTP 200 on `2026-12-13`.

## Contents

- Conformance Suites and NMOS Reference Stacks
- AVDECC / Milan Controllers and L2 AVB/TSN Stacks
- Linux and Cross-Platform Audio, PTP, and Streaming Stacks
- Virtual Soundcards and Host Routing Drivers
- Wireshark Dissectors and Display-Filter Guide

## Conformance Suites and NMOS Reference Stacks

| Project | Purpose & Scope | Protocols / Specs | Platform | Verified URLs (2026-12-13) |
|---|---|---|---|---|
| **AMWA-TV/nmos-testing** | Official AMWA automated NMOS compliance test suite (invokes `sdpoker` internally for SDP validation) | NMOS IS-04..IS-12, BCP-002..BCP-008 | Cross-platform (Python / Docker) | [AMWA-TV/nmos-testing](https://github.com/AMWA-TV/nmos-testing) |
| **AMWA-TV/sdpoker** | CLI, Web, and library validator checking SDP payloads against RFC 4566/4570, AES67, and SMPTE ST 2110 | SDP (RFC 4566/4570), ST 2110, AES67 | Cross-platform (Node.js) | [AMWA-TV/sdpoker](https://github.com/AMWA-TV/sdpoker) |
| **ebu/pi-list** | EBU Live IP Software Toolkit (`EBU LIST`): `.pcap` ingest for ST 2110, PTP, and AES67 timing/packet-pacing analysis | ST 2110 (-20/-30/-40), ST 2022-7, PTP, AES67, RTP | Linux (Docker) | [ebu/pi-list](https://github.com/ebu/pi-list) (`list.ebu.io` timed out during check) |
| **sony/nmos-cpp** | Open-source C++ AMWA NMOS Node and Registry reference implementation | NMOS IS-04/05/07/08/09/10, BCP-002/003/004 | Linux, Windows, macOS | [sony/nmos-cpp](https://github.com/sony/nmos-cpp) |
| **AMWA-TV/nmos-in-stream-id-timing** | Reference tooling and official Wireshark Lua plugin for RTP header extension timing metadata | RTP header extensions, NMOS / ST 2110 timing | Cross-platform (Wireshark Lua) | [AMWA-TV/nmos-in-stream-id-timing](https://github.com/AMWA-TV/nmos-in-stream-id-timing) |

## AVDECC / Milan Controllers and L2 AVB/TSN Stacks

| Project | Purpose & Scope | Protocols / Specs | Platform | Verified URLs (2026-12-13) |
|---|---|---|---|---|
| **L-Acoustics/avdecc** | Modern C++17 open-source IEEE 1722.1 (ATDECC) and Milan entity control/monitoring library | IEEE 1722.1 (ATDECC), Avnu Milan | macOS, Windows, Linux | [L-Acoustics/avdecc](https://github.com/L-Acoustics/avdecc) |
| **Hive** (`christophe-calmejane/Hive`) | Cross-vendor GUI AVDECC / Milan network controller built on `L-Acoustics/avdecc` | IEEE 1722.1 (ADP/ACMP/AECP), Avnu Milan | macOS, Windows, Linux | [christophe-calmejane/Hive](https://github.com/christophe-calmejane/Hive) |
| **AVnu/OpenAvnu** | Avnu Alliance-sponsored TSN/AVB building blocks (`gptp`, `libavtp`, `avtp-pipeline`, `mrpd`) | IEEE 802.1AS, 1722 (AVTP), 802.1Qat/Qav | Linux (selected components cross-platform) | [AVnu/OpenAvnu](https://github.com/AVnu/OpenAvnu) |
| **jdkoftinoff/jdksavdecc-c** | Widely referenced pure-C IEEE 1722.1 (AVDECC) stack | IEEE 1722.1 (ATDECC) | Cross-platform (C) | [jdkoftinoff/jdksavdecc-c](https://github.com/jdkoftinoff/jdksavdecc-c) |
| **audioscience/avdecc-lib** | Open-source C++ library for IEEE 1722.1 device discovery and control | IEEE 1722.1 (ATDECC) | Cross-platform (C++) | [audioscience/avdecc-lib](https://github.com/audioscience/avdecc-lib) |
| **scrambletools/esp_avb** | Embedded Milan/AVB component implementing 802.1AS, 1722, 1722.1, and Milan v1.3 MVU commands | IEEE 802.1AS, 1722, 1722.1, Milan v1.3 MVU | Embedded (ESP-IDF, v2.48.1) | [scrambletools/esp_avb](https://components.espressif.com/components/scrambletools/esp_avb/versions/2.48.1/readme) |
| **OpenMixerProject/StageConnect** | Community open-source hardware/protocol docs for non-IP Behringer StageConnect (`ADI AD2428` A²B registers & mailbox) | Behringer StageConnect / ADI A²B *(non-IP)* | Embedded / MCU | [OpenMixerProject/StageConnect](https://github.com/OpenMixerProject/StageConnect) |

## Linux and Cross-Platform Audio, PTP, and Streaming Stacks

| Project | Purpose & Scope | Protocols / Specs | Platform | Verified URLs (2026-12-13) |
|---|---|---|---|---|
| **linuxptp** (`ptp4l`, `phc2sys`, `pmc`) | Linux IEEE 1588 PTPv2 boundary/ordinary clock (`ptp4l`), PHC-to-system sync (`phc2sys`), and management client (`pmc`) | IEEE 1588-2008 PTPv2, 802.1AS, AES67 & ST 2059 profiles | Linux | [linuxptp.nwtime.org](https://linuxptp.nwtime.org/), [richardcochran/linuxptp](https://github.com/richardcochran/linuxptp) |
| **bondagit/aes67-linux-daemon** | Userspace AES67/RAVENNA daemon with WebUI, REST API, SAP/mDNS discovery, and SDP/NMOS integration | AES67, RAVENNA, SAP, mDNS, RTSP, NMOS (IS-04/05) | Linux | [bondagit/aes67-linux-daemon](https://github.com/bondagit/aes67-linux-daemon) |
| **Ravenna-ALSA-LKM** | Kernel-mode ALSA virtual soundcard (`MergingRavennaALSA.ko`) handling RTP media I/O and PTP interrupts | RAVENNA, AES67, RTP, PTP | Linux | [MergingTechnologies/ravenna-alsa-lkm](https://bitbucket.org/MergingTechnologies/ravenna-alsa-lkm), [bondagit/ravenna-alsa-lkm](https://github.com/bondagit/ravenna-alsa-lkm) |
| **PipeWire** (AoIP modules) | Modular Linux audio graph with native AES67/RAVENNA (`rtp-sink`/`source`/`session`), VBAN (`vban-send`/`recv`), and Roc (`roc-sink`/`source`) | AES67/RAVENNA (RTP+PTP), VBAN, Roc (RTP+FEC) | Linux | [pipewire repo](https://gitlab.freedesktop.org/pipewire/pipewire), [rtp-sink](https://docs.pipewire.org/page_module_rtp_sink.html), [rtp-source](https://docs.pipewire.org/page_module_rtp_source.html), [rtp-session](https://docs.pipewire.org/page_module_rtp_session.html), [vban-send](https://docs.pipewire.org/page_module_vban_send.html), [vban-recv](https://docs.pipewire.org/page_module_vban_recv.html), [roc-sink](https://docs.pipewire.org/page_module_roc_sink.html), [roc-source](https://docs.pipewire.org/page_module_roc_source.html) |
| **roc-streaming/roc-toolkit** | Real-time network streaming toolkit (`roc-send`/`roc-recv`) with RTP + FEC (`rs8m`/`ldpc`) + adaptive clock-drift resampler | RTP + FEC (`rs8m`/`ldpc`) + RTCP | Linux, macOS, Cross-platform | [roc-streaming/roc-toolkit](https://github.com/roc-streaming/roc-toolkit), [Roc Toolkit Docs](https://roc-streaming.org/toolkit/docs/) |
| **libdatachannel** | Lightweight standalone C/C++ library for WebRTC DataChannels, Media Transport, and WebSockets | WebRTC (ICE/DTLS/SCTP/SRTP), WebSocket | Linux, Windows, macOS, iOS, Android | [paullouisageneau/libdatachannel](https://github.com/paullouisageneau/libdatachannel), [libdatachannel.org](https://libdatachannel.org/) |
| **MediaMTX** | Zero-dependency Go real-time media server and proxy | WebRTC (WHIP/WHEP), RTSP, RTMP, SRT, LL-HLS | Linux, Windows, macOS | [bluenviron/mediamtx](https://github.com/bluenviron/mediamtx) |
| **OBS Studio** | Open-source streaming/broadcast studio with native WebRTC WHIP output (v30.0+) and SRT support | WHIP, WebRTC, SRT, RTMP | Windows, macOS, Linux | [obsproject/obs-studio](https://github.com/obsproject/obs-studio), [OBS WHIP Streaming Guide](https://obsproject.com/kb/whip-streaming-guide) |
| **Haivision/srt** | Reference MPL 2.0 C/C++ library and `srt-live-transmit` interop test tool | SRT (UDP/UDT, TSBPD, ARQ, AES) | Linux, Windows, macOS | [Haivision/srt](https://github.com/Haivision/srt) |
| **JackTrip** & **SonoBus** | Ultra-low-latency WAN uncompressed PCM (`JackTrip`) and P2P PCM/Opus (`SonoBus`) open-source apps/plugins | JackTrip UDP, SonoBus P2P/Opus | Windows, macOS, Linux (+ mobile for SonoBus) | [JackTrip Docs](https://jacktrip.github.io/jacktrip/), [SonoBus Home](https://www.sonobus.net/) |

## Virtual Soundcards and Host Routing Drivers

| Driver / App | Role & Channel / Protocol Support | Protocols | Platform | Verified URLs (2026-12-13) |
|---|---|---|---|---|
| **Merging VAD / MAD** | Core Audio (`VAD`) and Windows (`MAD`) virtual audio devices connecting DAWs directly to AoIP (ST 2022-7 in Premium) | RAVENNA, AES67, ST 2022-7, NMOS | macOS (VAD), Windows (MAD) | [merging.com](https://www.merging.com/), [Merging Public Docs](https://merging.atlassian.net/wiki/spaces/PUBLICDOC/overview) |
| **Audinate DVS & Dante Via** | **DVS**: virtual soundcard (up to 64x64 ch; Pro 128x128); **Dante Via**: routes local apps and USB/built-in interfaces onto Dante | Dante, AES67 (DVS compatible mode) | Windows, macOS | [DVS Product](https://www.getdante.com/products/software-essentials/dante-virtual-soundcard/), [DVS WebHelp](https://dev.audinate.com/GA/dvs/userguide/webhelp/), [Dante Via Product](https://www.getdante.com/products/software-essentials/dante-via/), [Dante Via v2.7 Guide (PDF)](https://dev.audinate.com/GA/via/userguide-1-4/pdf/latest/AUD-MAN-Via-User_Guide-v2.7.pdf) |
| **VB-Audio Voicemeeter** | Virtual mixer and multi-bus router with built-in VBAN LAN audio/MIDI streaming | VBAN (UDP), ASIO / WDM / KS / MME | Windows (VBAN endpoints also on macOS/mobile) | [Voicemeeter](https://vb-audio.com/Voicemeeter/), [VBAN Overview](https://vb-audio.com/Voicemeeter/vban.htm) |
| **Waves SoundGrid Driver** | ASIO / Core Audio virtual driver bridging DAWs to L2 SoundGrid DSP/I/O networks (`128 ch @ 48 kHz`, `64 ch @ 96 kHz`) | Waves SoundGrid (L2) | Windows, macOS | [SoundGrid Driver Guide (PDF)](https://assets.wavescdn.com/pdf/soundgrid/soundgrid-driver.pdf) |

## Wireshark Dissectors and Display-Filter Guide

Wireshark ships built-in dissectors for PTP, RTP/RTCP, IEEE 1722 (AVTP), IEEE 1722.1 (ATDECC), mDNS, and HTTP/JSON (for AMWA NMOS). Add the official AMWA Lua plugin when inspecting ST 2110 / NMOS RTP header extension timing.

| Target Traffic | Display Filter / Entry Point | Official Reference (2026-12-13) |
|---|---|---|
| **PTPv1 / PTPv2 (AES67 / ST 2059-2 / Dante / Q-LAN)** | `ptp` (L3 multicast `224.0.1.129`) | [Wireshark PTP Wiki](https://wiki.wireshark.org/Protocols/ptp), [PTP Display Filter Ref](https://www.wireshark.org/docs/dfref/p/ptp.html) |
| **802.1AS gPTP (L2 AVB / Milan)** | `eth.type == 0x88f7` or `ptp` | [PTP Display Filter Ref](https://www.wireshark.org/docs/dfref/p/ptp.html) |
| **RTP / RTCP Media Streams (AES67 / ST 2110 / RAVENNA)** | `rtp` or `rtcp` (plus `AMWA-TV/nmos-in-stream-id-timing` Lua plugin for RTP header extensions) | [Wireshark RTP Wiki](https://wiki.wireshark.org/RTP), [RTP Display Filter Ref](https://www.wireshark.org/docs/dfref/r/rtp.html), [nmos-in-stream-id-timing](https://github.com/AMWA-TV/nmos-in-stream-id-timing) |
| **IEEE 1722 AVTP (AAF / CRF)** | `ieee1722` or `eth.type == 0x22f0` | [IEEE 1722 Display Filter Ref](https://www.wireshark.org/docs/dfref/i/ieee1722.html) |
| **IEEE 1722.1 ATDECC (ADP / ACMP / AECP / MVU)** | `ieee17221` | [IEEE 1722.1 Display Filter Ref](https://www.wireshark.org/docs/dfref/i/ieee17221.html) |
| **NMOS Control Plane (IS-04 / IS-05 / IS-08)** | `http` (REST/JSON payloads) + `mdns` (`ip.dst == 224.0.0.251`) for P2P DNS-SD | [AMWA NMOS Specs](https://specs.amwa.tv/nmos/) |
| **Vendor / Classic Protocols** | VBAN: `udp.port == 6980`; Q-LAN audio: `udp.port == 6517`; CobraNet L2: `eth.type == 0x8819` | See [standards-and-whitepapers.md](standards-and-whitepapers.md) |
