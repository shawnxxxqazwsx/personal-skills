// Offline Chlora Scenarios, Left-to-Right DAG Layout Calculator & Binary Frame Generators
// Upgraded for 91-sample suite with full Wave C v2-01..05 contract fixes.
// Strictly aligned with host-surface.html, host-level-meter.js, host-nebula.js,
// host-spectrogram.js, host-ir-loader.js, host-ir-distance.js, host-stack.js,
// host-channel.js, host-chloe-input.js, host-device-io.js, host-file-browser.js,
// host-file-graph.js, host-aoip-topology.js, host-stacked-canvas.js, and host-meris.js.

export const ROLES_16 = [
  'L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs',
  'Ltf', 'Rtf', 'Ltr', 'Rtr', 'Lw', 'Rw', 'Ltm', 'Rtm'
];

export const SPATIAL_LAYOUTS = [
  { id: 'stereo', name: 'Stereo', channels: 2, roles: ['L', 'R'] },
  { id: 'surround-5.1', name: '5.1 Surround', channels: 6, roles: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs'] },
  { id: 'surround-7.1', name: '7.1 Surround', channels: 8, roles: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs'] },
  { id: 'atmos-7.1.4', name: '7.1.4 Atmos', channels: 12, roles: ROLES_16.slice(0, 12) },
  { id: 'atmos-9.1.6', name: '9.1.6 Atmos', channels: 16, roles: ROLES_16.slice(0, 16) }
];

export const LAYOUT = {
  worldScale: 3,
  originX: 64,
  originY: 64,
  colGap: 96,
  rowGap: 64,
  groupPadX: 28,
  groupPadTop: 44,
  groupPadBottom: 24
};

export function wx(px) { return Math.round(Number(px) * LAYOUT.worldScale); }
export function wy(py) { return Math.round(Number(py) * LAYOUT.worldScale); }

export function estimateNodeBoxPx(node) {
  if (!node) return { w: 220, h: 120 };
  if (node.isLfo) return { w: 480, h: 306 };
  if (node.isIrLoader) return { w: 400, h: 280 };
  if (node.isNebula) {
    return node.nebula && node.nebula.detailExpanded ? { w: 560, h: 420 } : { w: 400, h: 280 };
  }
  if (node.isLevelMeter) {
    const ch = Math.max(1, Math.min(128, Number(node.meterChannels || node.mainIn || 4)));
    const cols = Math.min(16, ch);
    const rows = Math.ceil(ch / cols);
    return { w: Math.max(480, 268 + cols * 28), h: 111 + rows * 260 };
  }
  if (node.isSpectrogram) return { w: 460, h: 330 };
  if (node.isStack) return { w: 228, h: Math.max(178, 52 + Math.max(1, node.mainIn || 4) * 20) };
  if (node.isChannel) return { w: 270, h: node.snakeWrapped ? 96 : Math.max(96, 52 + (node.mainIn || 4) * 16) };
  if (node.isSum) {
    const branches = Math.max(2, Number(node.sumInputs || (node.sumBranches || []).length || 2));
    return { w: 340, h: 36 + 44 * branches + 12 };
  }
  if (node.isFanout || node.isBundle) return { w: 76, h: 68 };
  if (node.isRouter) {
    const rows = Math.max(2, node.mainIn || 4, node.mainOut || 4);
    return node.routerMatrix ? { w: 240, h: 260 } : { w: 190, h: Math.max(150, 48 + rows * 16) };
  }
  if (node.isMeris) return { w: 424, h: 318 };
  if (node.isMicInput) return { w: 324, h: 248 };
  if (node.isChloeInput) {
    if (node.spatialMeters) return { w: 340, h: 400 };
    const ch = Math.max(1, Math.min(128, Number(node.mainOut || node.chloeInput?.channels || 4)));
    const cols = ch <= 32 ? ch : ch <= 64 ? 32 : 64;
    const banks = ch > 32 ? 2 : 1;
    return { w: Math.max(166, 116 + cols * 16), h: Math.max(400, 140 + banks * 260) };
  }
  if (node.isChloeOutput || (node.isOutput && node.spatialMeters)) {
    if (node.spatialMeters) return { w: 340, h: 400 };
  }
  if (node.isDeviceInput || node.isDeviceOutput) {
    const ch = Math.max(1, Number(node.deviceIo?.channels || node.mainIn || node.mainOut || 8));
    const isAvb = !!(node.isAvbNode || node.deviceIo?.protocol === 'avb');
    return { w: 396, h: 118 + (isAvb ? 30 : 0) + Math.min(ch, 24) * 22 };
  }
  if (node.isPlayback || node.isFilePlayback) return { w: 440, h: 260 };
  if (node.isFileMonitor || (node.isOutput && node.isMonitorBus)) return { w: 500, h: 562 };
  if (node.isFileSource) {
    const ch = Math.max(1, node.mainOut || 4);
    const metersH = Math.max(128, Math.min(ch, 24) * 20 - 2);
    return { w: 408, h: Math.max(248, 120 + metersH) };
  }
  if (node.isInput || node.isOutput) {
    const ch = Math.max(1, node.mainIn || node.mainOut || 4);
    const cols = Math.min(32, ch);
    const banks = ch > 32 ? 2 : 1;
    return { w: Math.max(180, 116 + cols * 16), h: Math.max(400, 140 + banks * 260) };
  }
  if (node.hasInlineParameters) {
    const count = Math.max(1, ((node.exposed || {}).parameters || []).length);
    const ch = Math.max(1, Number(node.mainOut || node.mainIn || 2));
    return { w: 240, h: Math.max(58 + count * 62, 50 + ch * 32) };
  }
  return { w: 190, h: 118 };
}

/**
 * Computes strictly left-to-right column-aligned DAG positions with zero overlaps.
 */
export function layoutDagColumns(columns, options = {}) {
  const originX = options.originX ?? LAYOUT.originX;
  const originY = options.originY ?? LAYOUT.originY;
  const colGap = options.colGap ?? LAYOUT.colGap;
  const rowGap = options.rowGap ?? LAYOUT.rowGap;

  let curX = originX;
  let maxRight = originX;
  let maxBottom = originY;
  const allNodes = [];
  const positionsByKey = new Map();

  for (const colItems of columns) {
    if (!Array.isArray(colItems) || colItems.length === 0) continue;
    let colMaxW = 0;
    const measured = colItems.map((entry) => {
      const node = entry.node || entry;
      const box = estimateNodeBoxPx(node);
      const w = entry.extraW ? box.w + entry.extraW : box.w;
      const h = entry.extraH ? box.h + entry.extraH : box.h;
      if (w > colMaxW) colMaxW = w;
      return { node, w, h, gapY: entry.gapY ?? rowGap, offsetY: entry.offsetY ?? 0 };
    });

    let curY = originY;
    for (const item of measured) {
      const px = curX;
      const py = curY + item.offsetY;
      item.node.hasPosition = true;
      item.node.x = wx(px);
      item.node.y = wy(py);
      positionsByKey.set(String(item.node.nodeKey), { px, py, w: item.w, h: item.h });
      allNodes.push(item.node);
      if (px + item.w > maxRight) maxRight = px + item.w;
      if (py + item.h > maxBottom) maxBottom = py + item.h;
      curY = py + item.h + item.gapY;
    }
    curX += colMaxW + colGap;
  }

  return {
    nodes: allNodes,
    boundsPx: { x: originX, y: originY, maxRight, maxBottom, width: maxRight - originX, height: maxBottom - originY },
    positionsByKey
  };
}

export function makeGroupForMembers(id, name, colour, memberNodes, positionsByKey, pad = {}) {
  const padX = pad.x ?? LAYOUT.groupPadX;
  const padTop = pad.top ?? LAYOUT.groupPadTop;
  const padBot = pad.bottom ?? LAYOUT.groupPadBottom;
  let minX = Infinity, minY = Infinity, maxR = -Infinity, maxB = -Infinity;
  const members = [];
  for (const n of memberNodes) {
    members.push(Number(n.index));
    const pos = positionsByKey.get(String(n.nodeKey));
    if (pos) {
      if (pos.px < minX) minX = pos.px;
      if (pos.py < minY) minY = pos.py;
      if (pos.px + pos.w > maxR) maxR = pos.px + pos.w;
      if (pos.py + pos.h > maxB) maxB = pos.py + pos.h;
    }
  }
  if (!Number.isFinite(minX)) { minX = 200; minY = 40; maxR = 600; maxB = 340; }
  const gx = minX - padX;
  const gy = minY - padTop;
  const gw = (maxR - minX) + padX * 2;
  const gh = (maxB - minY) + padTop + padBot;
  return {
    id,
    name,
    label: name,
    comment: name,
    color: colour,
    colour,
    members,
    x: wx(gx),
    y: wy(gy),
    w: wx(gw),
    h: wy(gh)
  };
}

export function makeCommentPx(id, text, px, py, pw = 520, ph = 56, parentGroupId = undefined) {
  const c = { id, text, x: wx(px), y: wy(py), w: wx(pw), h: wy(ph) };
  if (parentGroupId !== undefined) c.parentGroupId = parentGroupId;
  return c;
}

export function makeCablePinPx(id, px, py, fromIdx, fromKey, toIdx, toKey, channelCount = 4, isBundle = true) {
  return {
    id,
    x: wx(px),
    y: wy(py),
    from: fromIdx,
    fromKey: String(fromKey),
    fromRole: 'main',
    fromCh: 0,
    to: toIdx,
    toKey: String(toKey),
    toRole: 'main',
    toCh: 0,
    channelCount,
    bundleWidth: channelCount,
    snakeBranch: 0,
    snakeInputBranch: 0,
    order: 0,
    isBundle
  };
}

export function validateDagClean(nodes, wires, groups = [], comments = []) {
  const errors = [];
  const boxMap = new Map();
  for (const n of nodes) {
    const b = estimateNodeBoxPx(n);
    const px = Number(n.x) / 3;
    const py = Number(n.y) / 3;
    boxMap.set(String(n.nodeKey), { key: n.nodeKey, name: n.name, L: px, T: py, R: px + b.w, B: py + b.h });
  }
  const boxes = Array.from(boxMap.values());
  for (let i = 0; i < boxes.length; ++i) {
    for (let j = i + 1; j < boxes.length; ++j) {
      const a = boxes[i], b = boxes[j];
      if (a.L < b.R && a.R > b.L && a.T < b.B && a.B > b.T) {
        errors.push(`Overlap between nodes ${a.name}(${a.key}) and ${b.name}(${b.key})`);
      }
    }
  }
  for (const w of wires) {
    const src = boxMap.get(String(w.fromKey));
    const dst = boxMap.get(String(w.toKey));
    if (src && dst && src.L >= dst.L) {
      errors.push(`Backward wire ${w.fromKey}(L=${src.L}) -> ${w.toKey}(L=${dst.L})`);
    }
  }
  for (const c of comments) {
    const cx = Number(c.x) / 3, cy = Number(c.y) / 3, cw = Number(c.w) / 3, ch = Number(c.h) / 3;
    for (const a of boxes) {
      if (cx < a.R && cx + cw > a.L && cy < a.B && cy + ch > a.T) {
        errors.push(`Comment ${c.id} overlaps node ${a.name}(${a.key})`);
      }
    }
    for (const g of groups) {
      const gx = Number(g.x) / 3, gy = Number(g.y) / 3, gw = Number(g.w) / 3, gh = Number(g.h) / 3;
      if (c.parentGroupId == null && cx < gx + gw && cx + cw > gx && cy < gy + gh && cy + ch > gy) {
        errors.push(`Comment ${c.id} overlaps Group ${g.id}`);
      }
    }
  }
  return errors;
}

export function makePluginCatalogue() {
  const list = [
    { uid: 'vst3-ff-proq4', name: 'FabFilter Pro-Q 4', maker: 'FabFilter', vendor: 'FabFilter', format: 'VST3', category: 'EQ', channels: 16, channelLabel: '2–16ch', maxChannels: 16, verifiedChannels: [2, 4, 6, 8, 12, 16] },
    { uid: 'vst3-ff-prol2', name: 'FabFilter Pro-L 2', maker: 'FabFilter', vendor: 'FabFilter', format: 'VST3', category: 'Dynamics', channels: 16, channelLabel: '2–16ch', maxChannels: 16, verifiedChannels: [2, 4, 6, 8, 12, 16] },
    { uid: 'vst3-ff-proc2', name: 'FabFilter Pro-C 2', maker: 'FabFilter', vendor: 'FabFilter', format: 'VST3', category: 'Dynamics', channels: 8, channelLabel: '2–8ch', maxChannels: 8, verifiedChannels: [2, 4, 6, 8] },
    { uid: 'vst3-ssl-bus', name: 'SSL Native Bus Compressor 2', maker: 'Solid State Logic', vendor: 'Solid State Logic', format: 'VST3', category: 'Dynamics', channels: 8, channelLabel: '2–8ch', maxChannels: 8, verifiedChannels: [2, 4, 6, 8] },
    { uid: 'vst3-altiverb-8', name: 'Altiverb 8 XL', maker: 'Audio Ease', vendor: 'Audio Ease', format: 'VST3', category: 'Reverb', channels: 16, channelLabel: '2–16ch', maxChannels: 16, verifiedChannels: [2, 6, 8, 12, 16] },
    { uid: 'au-valhalla-vv', name: 'ValhallaVintageVerb', maker: 'Valhalla DSP', vendor: 'Valhalla DSP', format: 'AU', category: 'Reverb', channels: 2, channelLabel: '2ch', maxChannels: 2, verifiedChannels: [2] },
    { uid: 'au-valhalla-delay', name: 'ValhallaDelay', maker: 'Valhalla DSP', vendor: 'Valhalla DSP', format: 'AU', category: 'Delay', channels: 2, channelLabel: '2ch', maxChannels: 2, verifiedChannels: [2] },
    { uid: 'clap-soundtoys-decapitator', name: 'Decapitator', maker: 'Soundtoys', vendor: 'Soundtoys', format: 'CLAP', category: 'Saturation', channels: 2, channelLabel: '2ch', maxChannels: 2, verifiedChannels: [2] }
  ];
  return list;
}

export function makeUnifiedChannelSettings() {
  const atmos = ROLES_16.map((label, i) => ({ role: i + 1, label }));
  const auroLabels = ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs', 'HL', 'HR', 'HLs', 'HRs', 'T'];
  const auro = auroLabels.map((label, i) => ({ role: i + 1, label }));
  return { enabled: true, family: 'atmos', atmos, auro };
}

export function makeAoipDeviceIo() {
  const names24 = [
    ...ROLES_16,
    'Cue L', 'Cue R', 'Talkback', 'Stem 1', 'Stem 2', 'Stem 3', 'Stem 4', 'Sync'
  ];
  return {
    running: true,
    starting: false,
    sampleRate: 48000,
    requestedSampleRate: 48000,
    requestedBufferSize: 256,
    availableSampleRates: [44100, 48000, 96000, 192000],
    availableBufferSizes: [64, 128, 256, 512, 1024],
    clockAuthorityPolicy: 'auto',
    masterClock: {
      authorityKind: 'avb_milan',
      sourceName: 'StageBox A (Milan)',
      lockState: 'locked',
      sampleRateHz: 48000,
      ptpGrandmasterId: '00:11:22:FF:FE:33:44:55',
      domain: 0,
      freqAdjPpm: 0.0,
      halDisciplinePpm: 0.0,
      jitterUs: 1.2,
      halDisciplineSupported: true,
      halDisciplineActive: true,
      peers: [
        { name: 'StageBox A (Milan)', lockState: 'locked', authorityKind: 'avb_milan' },
        { name: 'Control Room AES67', lockState: 'exact-sync', authorityKind: 'aes67_ptp' }
      ]
    },
    inputDevices: [
      {
        id: 'CoreAudio\navb-milan:en19:0011223344556677',
        name: 'StageBox A (Milan)',
        channels: 16,
        active: true,
        isPrimary: true,
        avbMilan: true,
        avbMilanVerified: true,
        avbInterfaceName: 'en19',
        avbEntityIdHex: '0011223344556677',
        avbIsClockMaster: true,
        avbSampleRateHz: 48000,
        avbClockSourceNames: ['Internal', 'CRF 0'],
        avbClockSourceIndices: [0, 5],
        avbActiveClockSourceIndex: 0
      },
      { id: 'CoreAudio\nBuiltIn:MacStudio', name: 'Apogee Symphony Desktop', channels: 24, active: true, avbMilan: false, channelNames: names24 },
      { id: 'CoreAudio\nBuiltIn:MacStudio12', name: 'Apogee Symphony 12ch', channels: 12, active: true, avbMilan: false, channelNames: ROLES_16.slice(0, 12) },
      { id: 'AES67\naes67-studio-rx', name: 'Studio Main 7.1.4 (AES67)', channels: 12, active: true },
      { id: 'VBAN\nvban-console-rx', name: 'FOH Console (VBAN)', channels: 8, active: true },
      { id: 'WebRTC\nwhip-remote-talent', name: 'Remote Booth WHIP', channels: 2, active: true }
    ],
    outputDevices: [
      {
        id: 'CoreAudio\navb-milan:en19:0011223344556677',
        name: 'StageBox A (Milan)',
        channels: 16,
        active: true,
        isPrimary: true,
        avbMilan: true,
        avbMilanVerified: true,
        avbInterfaceName: 'en19',
        avbEntityIdHex: '0011223344556677',
        avbIsClockMaster: true,
        avbSampleRateHz: 48000
      },
      { id: 'CoreAudio\nBuiltIn:MacStudio', name: 'Apogee Symphony Desktop', channels: 24, active: true, avbMilan: false, channelNames: names24 },
      { id: 'CoreAudio\nBuiltIn:MacStudio12', name: 'Apogee Symphony 12ch', channels: 12, active: true, avbMilan: false, channelNames: ROLES_16.slice(0, 12) },
      { id: 'AES67\naes67-studio-tx', name: 'Atmos Renderer (AES67)', channels: 12, active: true },
      { id: 'VBAN\nvban-monitor-tx', name: 'Cue Mix (VBAN)', channels: 8, active: true },
      { id: 'WebRTC\nwhep-client-feed', name: 'Client Monitor WHEP', channels: 2, active: true }
    ],
    avbEntities: [
      {
        entityIdHex: '0011223344556677',
        name: 'StageBox A (Milan)',
        interfaceName: 'en19',
        milanVerified: true,
        lockState: 'locked',
        sampleRateHz: 48000,
        txStreams: [{ id: 'avb-tx-1', name: 'Stage Mic 1–16', channels: 16, active: true }],
        rxStreams: [{ id: 'avb-rx-1', name: 'Monitor Return 1–16', channels: 16, active: true }]
      }
    ],
    avbVirtualDevices: [
      {
        interfaceName: 'en19',
        entityIdHex: '0011223344556677',
        name: 'Chlora AVB Bridge',
        sampleRateHz: 48000,
        isClockMaster: true,
        inputChannels: 16,
        outputChannels: 16
      }
    ],
    aes67: {
      enabled: true,
      running: true,
      ptpLocked: true,
      ptpGrandmasterId: '00:11:22:FF:FE:33:44:55',
      domain: 0,
      txStreams: [
        { id: 'aes67-studio-tx', name: 'Atmos Renderer', multicastIp: '239.69.10.20', port: 5004, channels: 12, sampleRate: 48000, direction: 'tx', active: true, ptpLocked: true }
      ],
      rxStreams: [
        { id: 'aes67-studio-rx', name: 'Studio Main 7.1.4', multicastIp: '239.69.10.10', port: 5004, channels: 12, sampleRate: 48000, direction: 'rx', active: true, ptpLocked: true }
      ]
    },
    vban: {
      enabled: true,
      running: true,
      txStreams: [
        { id: 'vban-monitor-tx', name: 'Cue Mix', remoteHost: '192.168.10.42', port: 6980, channels: 8, sampleRate: 48000, direction: 'tx', active: true }
      ],
      rxStreams: [
        { id: 'vban-console-rx', name: 'FOH Console', remoteHost: '192.168.10.20', port: 6980, channels: 8, sampleRate: 48000, direction: 'rx', active: true }
      ]
    },
    webrtc: {
      enabled: true,
      listening: true,
      port: 8443,
      sessions: [
        { id: 'whip-remote-talent', name: 'Remote WHIP', direction: 'rx', mode: 'whip', state: 'connected', iceState: 'ok', codec: 'Opus', bitrateKbps: 128, jitterMs: 0.2, channels: 2, active: true },
        { id: 'whep-client-feed', name: 'Client WHEP', direction: 'tx', mode: 'whep', state: 'connected', iceState: 'ok', codec: 'Opus', bitrateKbps: 128, jitterMs: 0.2, channels: 2, active: true }
      ]
    }
  };
}

// ============================================================================
// Node Factories
// ============================================================================

export function makeChloeInputNode(index = 0, nodeKey = '10', px = 64, py = 64, ch = 4, instanceId = 1, trackName = 'Atmos 7.1.4 Master') {
  const safeId = Number.isInteger(instanceId) && instanceId >= 1 && instanceId <= 64 ? instanceId : 1;
  return {
    index, nodeKey: String(nodeKey), name: 'Chloe Input', title: 'Chloe Input',
    isChloeInput: true, isInput: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: 0, mainOut: ch, numIns: 0, numOuts: ch,
    chloeInput: {
      channels: ch,
      instanceId: safeId,
      trackName,
      dawName: 'Nuendo',
      bridgeAlive: true,
      gainDb: 0.0,
      channelNames: ROLES_16.slice(0, ch),
      levels: Array.from({ length: ch }, (_, i) => 0.45 + 0.25 * Math.sin(i * 0.7)),
      mutes: Array(ch).fill(false),
      solos: Array(ch).fill(false)
    }
  };
}

export function makeChloeOutputNode(index = 6, nodeKey = '80', px = 1120, py = 64, ch = 4) {
  return {
    index, nodeKey: String(nodeKey), name: 'Chloe Output', title: 'Chloe Output',
    isOutput: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0
  };
}

export function makeStackNode(index = 1, nodeKey = '20', px = 360, py = 64, ch = 4, opts = {}) {
  const empty = !!opts.empty;
  const bypassSecondRow = !!opts.bypassSecondRow;
  const strips = Array.from({ length: ch }, (_, i) => ({
    channel: i,
    width: 1,
    name: ROLES_16[i] || `Ch ${i + 1}`,
    groupId: i < 2 ? '1' : '2',
    gainDb: empty ? 0.0 : (i === 0 ? 0.0 : i === 1 ? -0.5 : i === 2 ? 1.0 : -3.2),
    muted: false,
    soloed: !empty && bypassSecondRow && i === 0,
    deactivated: !empty && bypassSecondRow && i === 2,
    bypassed: false,
    level: empty ? 0.0 : (0.52 + 0.15 * Math.cos(i)),
    grDb: empty || bypassSecondRow ? 0 : (i < 2 ? -2.8 : -1.4),
    slots: empty
      ? []
      : [
          { slotIndex: 0, uid: 'vst3-ff-proq4', name: 'FabFilter Pro-Q 4', bypassed: false, loaded: true, grDb: 0 },
          { slotIndex: 1, uid: 'vst3-ff-proc2', name: 'FabFilter Pro-C 2', bypassed: bypassSecondRow, loaded: true, grDb: bypassSecondRow ? 0 : (i < 2 ? -2.8 : -1.4) }
        ]
  }));
  const mountedSummary = empty
    ? []
    : [
        { row: 0, name: 'FabFilter Pro-Q 4', activeChannels: ch, totalChannels: ch, bypassed: false },
        { row: 1, name: 'FabFilter Pro-C 2', activeChannels: bypassSecondRow ? 0 : ch, totalChannels: ch, bypassed: bypassSecondRow }
      ];
  const chainRows = empty
    ? []
    : [
        { row: 0, name: 'FabFilter Pro-Q 4', isCompressor: false, bypassed: false },
        { row: 1, name: 'FabFilter Pro-C 2', isCompressor: true, bypassed: bypassSecondRow }
      ];
  return {
    index, nodeKey: String(nodeKey), name: 'Stack', title: opts.title || (empty ? 'Stack (Empty)' : 'Master Stack'),
    isStack: true,
    bypassed: !!opts.bypassed,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: ch, numIns: ch, numOuts: ch,
    stack: {
      channels: ch,
      nameMode: 'standard',
      meterMode: 'peak',
      mountedSummary,
      chainRows,
      strips,
      groups: [
        { id: '1', name: 'L/R', channels: [0, 1], color: '#426147', sidechainLinked: true },
        { id: '2', name: 'C/LFE', channels: [2, 3], color: '#3c5c75', sidechainLinked: false }
      ]
    }
  };
}

export function makeAlignNode(index = 1, nodeKey = '301', px = 340, py = 80, ch = 4) {
  const channelStates = Array.from({ length: ch }, (_, i) => ({
    index: i,
    channel: i,
    name: ROLES_16[i] || `Ch ${i + 1}`,
    gainDb: [0.0, -0.5, 1.2, -2.0][i % 4],
    delayMs: [0.0, 0.42, 1.15, 0.18][i % 4],
    solo: i === 0,
    mute: false,
    polarityInverted: i === 2,
    level: 0.48 + i * 0.08
  }));
  return {
    index, nodeKey: String(nodeKey), name: 'Align', title: 'Align',
    isChannel: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: ch, numIns: ch, numOuts: ch,
    channelMasterGainDb: -0.5,
    channelMasterDelayMs: 0.25,
    channelMasterPolarityInverted: false,
    channelFormatPreference: 0,
    channelInferredFormatName: ch === 4 ? 'Quad' : ch === 6 ? '5.1' : `${ch}ch`,
    channelStates
  };
}

export function makePluginNode(index = 1, nodeKey = '30', px = 340, py = 80, title = 'FabFilter Pro-Q 4', ch = 2, params = null, opts = {}) {
  const collapsed = !!opts.collapsed;
  const parameters = collapsed
    ? []
    : (params || [
        { id: 'p1', parameterId: 1, name: 'Band 1 Freq', writable: true, modulatable: true, kind: 'continuous', value: 0.44, defaultValue: 0.5, text: '1.12 kHz' },
        { id: 'p2', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: true, kind: 'continuous', value: 0.65, defaultValue: 0.5, text: '+3.0 dB' },
        { id: 'p3', parameterId: 3, name: 'Band 1 Q', writable: true, modulatable: true, kind: 'continuous', value: 0.32, defaultValue: 0.3, text: '1.45' },
        { id: 'p4', parameterId: 4, name: 'Output Level', writable: true, modulatable: true, kind: 'continuous', value: 0.5, defaultValue: 0.5, text: '0.0 dB' }
      ]);
  return {
    index, nodeKey: String(nodeKey), name: title, title,
    isPlugin: true,
    bypassed: !!opts.bypassed,
    hasInlineParameters: !collapsed && parameters.length > 0,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: ch, numIns: ch, numOuts: ch,
    sandboxed: true, workerState: 'online',
    exposed: { parameterLayout: 'layout-v1', configuring: false, parameters }
  };
}

export function makeLfoNode(index = 4, nodeKey = '40', px = 64, py = 380, opts = {}) {
  const wave = opts.wave || 'sine';
  const base = {
    wave,
    enabled: opts.enabled !== false,
    sync: opts.sync !== false,
    rateHz: Number(opts.rateHz ?? 1.5),
    beats: Number(opts.beats ?? 0.5),
    depth: Number(opts.depth ?? 0.38),
    offset: Number(opts.offset ?? 0),
    phase: Number(opts.phase ?? 0.25),
    smoothMs: Number(opts.smoothMs ?? 20)
  };
  if (wave === 'custom') {
    base.customInitialized = true;
    base.editorPoints = opts.editorPoints || [
      { x: 0.0, y: -0.6, mode: 'curve', out: { x: 0.14, y: 0.9 } },
      { x: 0.38, y: 0.85, mode: 'curve', in: { x: 0.24, y: 0.95 }, out: { x: 0.52, y: -0.2 } },
      { x: 0.72, y: -0.45, mode: 'linear' },
      { x: 1.0, y: -0.6, mode: 'curve', in: { x: 0.88, y: -0.85 } }
    ];
    base.curve = Array.from({ length: 128 }, (_, i) => {
      const t = i / 128;
      return Math.max(-1, Math.min(1, Math.sin(t * Math.PI * 2 - 0.6) * 0.78 + 0.18 * Math.sin(t * Math.PI * 4)));
    });
  }
  return {
    index, nodeKey: String(nodeKey), name: 'LFO', title: 'LFO',
    isLfo: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: 0, mainOut: 0, numIns: 0, numOuts: 0,
    lfo: base
  };
}

export function makeRouterNode(index = 1, nodeKey = '401', px = 320, py = 80, inCh = 8, outCh = 8, routerMatrix = true, patches = null, opts = {}) {
  const defaultPatches = patches || [
    { input: 0, output: 1 }, { input: 1, output: 0 },
    { input: 2, output: 2 }, { input: 3, output: 3 },
    { input: 4, output: 4 }, { input: 5, output: 5 },
    { input: 6, output: 6 }, { input: 7, output: 7 },
    { input: 2, output: 3 }
  ];
  const routerRoutes = defaultPatches.map((p, idx) => ({
    input: p.input ?? p.in ?? idx,
    output: p.output ?? p.out ?? idx,
    gainDb: p.gainDb ?? (idx === 8 ? -3.0 : 0.0),
    delayMs: p.delayMs ?? (idx === 2 ? 0.45 : 0.0),
    polarityInverted: !!p.polarityInverted
  }));
  const routerAdvanced = !!opts.routerAdvanced;
  return {
    index, nodeKey: String(nodeKey), name: 'Router', title: 'Router',
    isRouter: true,
    routerMatrix: routerAdvanced ? false : !!routerMatrix,
    routerAdvanced,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: inCh, mainOut: outCh, numIns: inCh, numOuts: outCh,
    routerChannelsIn: inCh,
    routerChannelsOut: outCh,
    routerRoutes,
    routes: routerRoutes
  };
}

export function makeMergeNode(index = 3, nodeKey = '501', px = 700, py = 120, branches = null, outCh = 4) {
  const sumBranches = branches || [
    { index: 0, label: 'Dry', gainDb: 0.0, soloed: false, muted: false, polarityInverted: false, connected: true },
    { index: 1, label: 'Wet', gainDb: -6.0, soloed: false, muted: false, polarityInverted: false, connected: true }
  ];
  return {
    index, nodeKey: String(nodeKey), name: 'Merge', title: 'Merge',
    isSum: true,
    sumInputs: sumBranches.length,
    sumOutputGainDb: -0.5,
    sumBranches,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: sumBranches.length * outCh, mainOut: outCh, numIns: sumBranches.length * outCh, numOuts: outCh
  };
}

export function makeFanoutNode(index = 1, nodeKey = '502', px = 280, py = 140) {
  return {
    index, nodeKey: String(nodeKey), name: 'Fanout', title: 'Fanout',
    isFanout: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: 1, mainOut: 1, numIns: 1, numOuts: 1
  };
}

export function makeSnakeNode(index = 4, nodeKey = '503', px = 980, py = 140, lanes = 4) {
  return {
    index, nodeKey: String(nodeKey), name: 'Snake', title: 'Snake',
    isBundle: true,
    bundleLaneCount: lanes,
    bundleMode: `${lanes}ch Bus`,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: 1, mainOut: 1, numIns: 1, numOuts: 1
  };
}

export function makeIrLoaderNode(index = 2, nodeKey = '50', px = 640, py = 64, opts = {}) {
  const withBank = opts.withBank !== false;
  const ch = Number(opts.channels) || (withBank ? 16 : 4);
  const distanceEnabled = opts.distanceEnabled !== false;
  const wfRev = String(opts.waveformRevision || (ch === 16 ? 'ir-hall-916-v1' : 'ir-hall-714-v1'));
  const nonLfeSlots = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const chEdits = Array.from({ length: ch }, (_, i) => ({
    start: i < 2 ? 0.02 : 0.0,
    end: i % 2 === 0 ? 0.94 : 0.88,
    fadeIn: 0.04,
    fadeOut: 0.14,
    gainDb: i === 3 ? -3.0 : 0.0,
    muted: false,
    solo: false
  }));
  const files = opts.singleFileMapping
    ? ['/IR Banks/Konzerthaus_Quad_48k.wav']
    : (withBank
        ? ['/IR Banks/Konzerthaus_9.1.6_L.wav', '/IR Banks/Konzerthaus_9.1.6_R.wav', '/IR Banks/Konzerthaus_9.1.6_Ls.wav', '/IR Banks/Konzerthaus_9.1.6_Rs.wav']
        : ['/IR Banks/Konzerthaus_4ch.wav']);

  const irLoader = {
    loaded: true,
    ready: true,
    status: 'Ready',
    files,
    fileName: withBank && !opts.singleFileMapping ? 'Konzerthaus 9.1.6 Bank' : 'Konzerthaus_Quad_48k.wav',
    bankName: withBank && !opts.singleFileMapping ? 'Konzerthaus 9.1.6 Bank' : '',
    isBank: withBank && !opts.singleFileMapping,
    mode: 'diagonal',
    convention: withBank ? '9.1.6' : 'channels',
    inputs: ch, outputs: ch, channels: ch, irChannels: ch,
    sampleRate: 48000, sourceSampleRate: 48000, sourceFrames: 115200,
    durationSeconds: 2.4, fullDurationSeconds: 2.4, decaySeconds: 2.1, effectiveDecaySeconds: 2.1,
    sizePercent: 100, wet: 0.32, gainDb: -1.0, preDelayMs: 14,
    waveformRevision: wfRev,
    inputLabels: ROLES_16.slice(0, ch),
    outputLabels: ROLES_16.slice(0, ch),
    internalRouting: {
      supported: true,
      internalBankInputs: ch === 16 ? 15 : 2,
      topologyRevision: ch === 16 ? 'ir-topo-916-1' : 'ir-topo-2x2-1',
      activeInputs: ch === 16 ? nonLfeSlots : [0, 1],
      activeOutputs: ch === 16 ? nonLfeSlots : [0, 1],
      kernelRoutes: (ch === 16 ? nonLfeSlots : [0, 1]).map((s) => ({ input: s, output: s })),
      outputRoutes: (ch === 16 ? nonLfeSlots : [0, 1]).map((s) => ({ input: s, output: s }))
    },
    distanceCurve: {
      supported: withBank && ch === 16,
      enabled: distanceEnabled,
      depthDb: Number(opts.distanceDepthDb ?? 12),
      control1X: 0.12,
      control1Y: 0.53,
      control2X: 0.62,
      control2Y: 0.15
    },
    edits: {
      master: { start: 0.01, end: 0.95, fadeIn: 0.03, fadeOut: 0.12, gainDb: 0, muted: false },
      channels: chEdits,
      routeSources: Array.from({ length: ch }, (_, i) => i)
    }
  };
  if (withBank && !opts.singleFileMapping) {
    irLoader.groupBanks = 1;
    irLoader.groupLabel = 'Konzerthaus 9.1.6 Bank';
    irLoader.groupManifest = { name: 'Konzerthaus 9.1.6 Bank', format: '9.1.6', bankCount: 1 };
  }
  return {
    index, nodeKey: String(nodeKey), name: 'IR Loader', title: 'IR Loader',
    isIrLoader: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: ch, numIns: ch, numOuts: ch,
    irLoader
  };
}

export function makeIrWaveformPayload(revision = 'ir-hall-916-v1', channelsCount = 16) {
  const bins = 256;
  const channels = Array.from({ length: channelsCount }, (_, chIdx) => {
    const min = [];
    const max = [];
    const scale = 0.92 - Math.min(0.35, chIdx * 0.02);
    for (let i = 0; i < bins; ++i) {
      const t = i / bins;
      const burst = t < 0.06 ? (t / 0.06) : Math.exp(-(t - 0.06) * (3.8 + (chIdx % 3) * 0.4));
      const detail = 0.72 + 0.28 * Math.sin(i * 0.42 + chIdx * 0.7);
      const amp = burst * detail * scale;
      min.push(-amp * 0.88);
      max.push(amp);
    }
    return {
      label: ROLES_16[chIdx] || `Ch ${chIdx + 1}`,
      name: `${ROLES_16[chIdx] || `Ch ${chIdx + 1}`} · Konzerthaus.wav`,
      input: chIdx,
      output: chIdx,
      source: chIdx,
      gainDb: chIdx === 3 ? -3.0 : 0.0,
      min,
      max,
      rawMin: min,
      rawMax: max
    };
  });
  return {
    revision,
    bins,
    durationSeconds: 2.4,
    sourceFrames: 115200,
    rawPeak: 0.94,
    channels,
    sum: { min: channels[0].min, max: channels[0].max },
    rawSum: { min: channels[0].min, max: channels[0].max }
  };
}

export function makeIrTimeDetailWaveform({
  revision = 'ir-hall-916-v1',
  viewport = null,
  totalFrames = 115200,
  durationSeconds = 2.4
} = {}) {
  const vp = viewport || { start: 0, span: 1, bins: 512, firstChannel: 0, channelCount: 16 };
  const bins = Math.max(64, Math.min(Number(vp.bins) || 512, 512));
  const firstCh = Number(vp.firstChannel) || 0;
  const chCount = Math.max(1, Number(vp.channelCount) || 16);
  const firstFrame = Math.max(0, Math.round((Number(vp.start) || 0) * totalFrames));
  const frameCount = Math.max(bins, Math.min(totalFrames - firstFrame, Math.round((Number(vp.span) || 1) * totalFrames)));

  const buildCurve = (chIdx) => {
    const min = [];
    const max = [];
    const scale = 0.90 - Math.min(0.32, chIdx * 0.018);
    for (let i = 0; i < bins; ++i) {
      const t = i / bins;
      const burst = t < 0.04 ? (t / 0.04) : Math.exp(-(t - 0.04) * (4.1 + (chIdx % 4) * 0.35));
      const amp = burst * (0.74 + 0.26 * Math.cos(i * 0.31 + chIdx)) * scale;
      min.push(-amp * 0.88);
      max.push(amp);
    }
    return { min, max, rawMin: min, rawMax: max };
  };

  const overview = buildCurve(0);
  const channels = Array.from({ length: chCount }, (_, i) => {
    const chIdx = firstCh + i;
    const c = buildCurve(chIdx);
    return {
      index: chIdx,
      gainDb: 0,
      min: c.min,
      max: c.max,
      rawMin: c.rawMin,
      rawMax: c.rawMax
    };
  });

  return {
    revision,
    bins,
    totalFrames,
    firstFrame,
    frameCount,
    durationSeconds,
    viewStart: firstFrame / totalFrames,
    viewSpan: frameCount / totalFrames,
    mode: 'envelope',
    overview: { min: overview.min, max: overview.max },
    channels
  };
}

export function makeIrImportReply({
  requestId,
  nodeKey,
  sourceGraphLifetime = 'lt-chlora-sample-1',
  convention = '9.1.6'
}) {
  const files = ROLES_16.slice(0, 8).map((role, idx) => ({
    path: `/IR Banks/Konzerthaus/Konzerthaus_${role}.wav`,
    name: `Konzerthaus_${role}.wav`,
    channels: 2,
    sampleRate: 48000,
    durationSeconds: 2.4,
    assignedOutput: idx,
    sourceChannel: 0
  }));
  return {
    requestId: String(requestId || 'iri-req-1'),
    nodeKey: String(nodeKey || '50'),
    sourceGraphLifetime: String(sourceGraphLifetime),
    convention,
    outputCount: 8,
    files,
    inputChannelNames: ROLES_16.slice(0, 8),
    suggested: {
      mode: 'linked',
      convention: 'channels',
      editExisting: true,
      edits: { routeSources: [0, 2, 4, 6, 8, 10, 12, 14] }
    }
  };
}

export function makeLevelMeterNode(index = 3, nodeKey = '70', px = 980, py = 64, ch = 8, opts = {}) {
  const targetOn = opts.targetLevelEnabled ?? opts.targetEnabled !== false;
  return {
    index, nodeKey: String(nodeKey), name: 'Level Meter', title: 'Level Meter',
    isLevelMeter: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0,
    meterChannels: ch,
    levelMeter: {
      channels: ch,
      standard: 'itu',
      mode: opts.mode || 'peak',
      targetEnabled: targetOn,
      targetLevelEnabled: targetOn,
      targetLevelDb: Number(opts.targetLevelDb ?? -14.0),
      targetToleranceDb: Number(opts.targetToleranceDb ?? 1.5),
      measurementTarget: 6,
      measurementLayout: ch === 6 ? '5.1 · PCM Downmix' : ch === 8 ? '7.1 · PCM Downmix' : '7.1.4 · PCM Downmix',
      formatPreference: 0,
      formatStatus: 'inferred',
      formatName: ch === 8 ? '7.1' : ch === 6 ? '5.1' : `${ch}ch`,
      bandPassHzLow: opts.bpLow || 0,
      bandPassHzHigh: opts.bpHigh || 0
    }
  };
}

export function makeLevelMeterRealtimePayload(nodeKey = '70', index = null, channels = 8) {
  const levels = Array.from({ length: channels }, (_, i) => +(0.42 + 0.34 * Math.abs(Math.sin(i * 0.72 + 0.5))).toFixed(4));
  const rmsLevels = levels.map((v) => +(v * 0.74).toFixed(4));
  const row = {
    nodeKey: String(nodeKey),
    data: {
      channels,
      formatPreference: 0,
      formatStatus: 'inferred',
      formatName: channels === 8 ? '7.1' : channels === 6 ? '5.1' : 'Quad',
      measurementTarget: 6,
      measurementLayout: '5.1 · PCM Downmix',
      targetLevelEnabled: true,
      targetLevelDb: -14.0,
      targetToleranceDb: 1.5,
      levels,
      rmsLevels,
      momentary: -14.2,
      shortTerm: -13.9,
      integrated: -14.1,
      loudnessRange: 4.4,
      truePeakMax: -1.1,
      dcOffset: 0.002,
      loudnessValid: true,
      peakHoldDb: -2.4,
      status: 'ok'
    }
  };
  if (index != null) row.index = index;
  return [row];
}

export function makeNebulaNode(index = 2, nodeKey = '90', px = 620, py = 64, ch = 6, opts = {}) {
  const speakers6 = [
    { name: 'L', x: -0.707, y: 0.707, z: 0 },
    { name: 'R', x: 0.707, y: 0.707, z: 0 },
    { name: 'C', x: 0.0, y: 1.0, z: 0 },
    { name: 'LFE', x: 0.0, y: 0.85, z: -0.25 },
    { name: 'Ls', x: -0.866, y: -0.5, z: 0 },
    { name: 'Rs', x: 0.866, y: -0.5, z: 0 }
  ];
  const speakers8 = [
    ...speakers6,
    { name: 'Lrs', x: -0.55, y: -0.83, z: 0 },
    { name: 'Rrs', x: 0.55, y: -0.83, z: 0 }
  ];
  const speakers = opts.speakers || (ch === 8 ? speakers8 : speakers6.slice(0, ch));
  const phasePairs = opts.phasePairs || [{ a: 0, b: 1 }, { a: 4, b: 5 }].filter((p) => p.a < ch && p.b < ch);
  const detailGroups = ch >= 6
    ? [
        { id: 0, projection: 'top', members: [0, 1, 2] },
        { id: 1, projection: 'top', members: [4, 5] },
        { id: 2, projection: 'front', members: [0, 1, 2] },
        { id: 3, projection: 'front', members: [4, 5] },
        { id: 4, projection: 'front', members: [0, 1, 4, 5] }
      ]
    : undefined;
  return {
    index, nodeKey: String(nodeKey), name: 'Jelly', title: 'Jelly',
    isNebula: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0,
    nebula: {
      channels: ch,
      connectedChannels: ch,
      angleEditingSupported: true,
      mapping: opts.mapping || (ch === 6 ? '5.1' : ch === 8 ? '7.1' : 'custom'),
      speakers,
      phasePairs,
      ...(detailGroups ? { detailGroups } : {}),
      inputSource: 'graph',
      captureIdentity: `cap-nebula-${nodeKey}`,
      formatPreference: 0,
      formatStatus: 'inferred',
      formatName: ch === 6 ? '5.1' : ch === 8 ? '7.1' : '5.1.4',
      inferredFormatName: ch === 6 ? '5.1' : ch === 8 ? '7.1' : '5.1.4',
      outlineHidden: opts.outline === false,
      contourSmoothing: 0.65,
      phaseAllLinks: true,
      phaseMode: opts.phaseMode !== false,
      detailsEnabled: !!opts.detailExpanded,
      detailExpanded: !!opts.detailExpanded,
      bandPassEnabled: !!opts.bpEnabled,
      bandPassLowHz: opts.bpLowHz ?? 120,
      bandPassHighHz: opts.bpHighHz ?? 12000
    }
  };
}

export function makeSpectrogramNode(index = 2, nodeKey = '95', px = 580, py = 64, ch = 8, opts = {}) {
  const lfeOnly = !!opts.lfeOnly;
  const lfeChannel = Number(opts.lfeChannel ?? opts.channel ?? 4) || 4;
  return {
    index, nodeKey: String(nodeKey),
    name: lfeOnly ? 'LFE Spectrum' : 'Spectrogram',
    title: lfeOnly ? 'LFE Spectrum' : 'Spectrogram',
    isSpectrogram: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0,
    spectrogram: {
      channels: ch,
      lfeOnly,
      channel: lfeChannel,
      lfeChannel,
      lfeOverlay: opts.lfeOverlay !== false,
      thresholdDb: Number(opts.thresholdDb ?? -42),
      toleranceDb: Number(opts.toleranceDb ?? 6),
      lowPassHz: Number(opts.lowPassHz ?? 200),
      lfeEnabled: opts.lfeEnabled !== false,
      noiseCalibration: opts.noise || 'pink',
      meterTargetEnabled: true,
      meterTargetDb: -18
    }
  };
}

export function makeDeviceIoNode(index, nodeKey, px, py, { protocol = 'hw', isOutput = false, channels = 8, deviceId, deviceName } = {}) {
  const protoCaps = {
    hw: { prefix: 'CoreAudio\nBuiltIn:MacStudio', name: 'Apogee Symphony Desktop', role: 'Device' },
    avb: { prefix: 'CoreAudio\navb-milan:en19:0011223344556677', name: 'StageBox A (Milan)', role: 'AVB Device' },
    aes67: { prefix: isOutput ? 'AES67\naes67-studio-tx' : 'AES67\naes67-studio-rx', name: isOutput ? 'Atmos Renderer (AES67)' : 'Studio Main 7.1.4 (AES67)', role: 'AES67 Device' },
    vban: { prefix: isOutput ? 'VBAN\nvban-monitor-tx' : 'VBAN\nvban-console-rx', name: isOutput ? 'Cue Mix (VBAN)' : 'FOH Console (VBAN)', role: 'VBAN' },
    webrtc: { prefix: isOutput ? 'WebRTC\nwhep-client-feed' : 'WebRTC\nwhip-remote-talent', name: isOutput ? 'Client Monitor WHEP' : 'Remote Booth WHIP', role: 'WebRTC' }
  };
  const spec = protoCaps[protocol] || protoCaps.hw;
  const titleMap = {
    hw: isOutput ? 'Device Output' : 'Device Input',
    avb: isOutput ? 'AVB Device Output' : 'AVB Device Input',
    aes67: isOutput ? 'AES67 Device Output' : 'AES67 Device Input',
    vban: isOutput ? 'VBAN Output' : 'VBAN Input',
    webrtc: isOutput ? 'WebRTC Send' : 'WebRTC Receive'
  };
  const label = titleMap[protocol] || (isOutput ? 'Device Output' : 'Device Input');
  const chNames = Array.from({ length: channels }, (_, i) => ROLES_16[i] || `Ch ${i + 1}`);
  return {
    index,
    nodeKey: String(nodeKey),
    name: label,
    title: label,
    isDeviceInput: !isOutput,
    isDeviceOutput: isOutput,
    isAvbNode: protocol === 'avb',
    isAes67Node: protocol === 'aes67',
    isVbanNode: protocol === 'vban',
    isWebRtcNode: protocol === 'webrtc',
    hasPosition: true, x: wx(px), y: wy(py),
    mainIn: isOutput ? channels : 0,
    mainOut: isOutput ? 0 : channels,
    numIns: isOutput ? channels : 0,
    numOuts: isOutput ? 0 : channels,
    deviceIo: {
      protocol,
      deviceId: deviceId || spec.prefix,
      deviceName: deviceName || spec.name,
      channels,
      channelNames: chNames,
      effectiveChannelNames: chNames,
      gainDb: 0.0,
      sampleRate: 48000,
      active: true,
      mutes: Array(channels).fill(false),
      solos: Array(channels).fill(false),
      levels: Array.from({ length: channels }, (_, i) => 0.4 + 0.25 * Math.sin(i + (isOutput ? 1 : 0)))
    }
  };
}

export function makeMicInputNode(index = 0, nodeKey = '310', px = 64, py = 64, opts = {}) {
  return {
    index,
    nodeKey: String(nodeKey),
    name: 'Mic Input',
    title: 'Mic Input',
    isMicInput: true,
    hasPosition: true,
    x: wx(px),
    y: wy(py),
    mainIn: 0,
    mainOut: 1,
    numIns: 0,
    numOuts: 1,
    micInput: {
      deviceId: opts.deviceId || 'CoreAudio\nBuiltIn:MacStudio',
      deviceName: opts.deviceName || 'Apogee Symphony Desktop',
      channel: Number(opts.channel ?? 0),
      inputChannelName: opts.inputChannelName || 'Mic 1 · UMIK-2',
      inputChannelNames: ['Mic 1 · UMIK-2'],
      calFileName: opts.calFileName || 'UMIK-2_7091234_90deg.txt',
      calFilePath: '/Users/studio/Chlora/Calibration/UMIK-2_7091234_90deg.txt',
      calPointCount: Number(opts.calPointCount ?? 184),
      rmsDbfs: Number(opts.rmsDbfs ?? -22.4),
      peakDbfs: Number(opts.peakDbfs ?? -18.2),
      clipped: false,
      active: true
    }
  };
}

export function makeFileSourceNode(index = 0, nodeKey = '500', ch = 4, title = 'Dialogue_Boom_4ch.wav') {
  return {
    index, nodeKey: String(nodeKey),
    name: 'File Source', title,
    isFileSource: true, isInput: true,
    hasPosition: true, x: 0, y: 0, mainIn: 0, mainOut: ch, numIns: 0, numOuts: ch
  };
}

export function makePlaybackNode(index = 1, nodeKey = '600', ch = 4) {
  return {
    index, nodeKey: String(nodeKey),
    name: 'Playback', title: 'Playback',
    isFilePlayback: true, isPlayback: true,
    hasPosition: true, x: 0, y: 0, mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0
  };
}

export function makeMonitorBusNode(index = 2, nodeKey = '700', ch = 12) {
  return {
    index, nodeKey: String(nodeKey),
    name: 'Monitor Bus', title: 'Monitor Bus',
    isFileMonitor: true, isOutput: true, isMonitorBus: true,
    hasPosition: true, x: 0, y: 0, mainIn: ch, mainOut: 0, numIns: ch, numOuts: 0
  };
}

export function makeMerisNode(index = 3, nodeKey = '60', px = 640, py = 430) {
  return {
    index, nodeKey: String(nodeKey), name: 'Meris', title: 'Meris 7.1.4',
    isMeris: true,
    hasPosition: true, x: wx(px), y: wy(py), mainIn: 4, mainOut: 4, numIns: 4, numOuts: 4, sidechainIn: 1,
    meris: {
      calibrated: true,
      calibratedAt: '2026-12-09T10:30:00Z',
      bypassed: false,
      mimoEnabled: true,
      layoutId: '7.1.4',
      layoutLabel: '7.1.4',
      mainIn: 4,
      mainOut: 4,
      headroomTrimDb: -1.8,
      inputLabels: ROLES_16.slice(0, 4),
      outputLabels: ROLES_16.slice(0, 4),
      summaryCurves: {
        freqs_hz: [20, 40, 80, 160, 320, 640, 1250, 2500, 5000, 10000, 20000],
        target_spl_db: [75, 76, 76.5, 76, 75.5, 75, 75, 74.8, 74.2, 73.5, 72.5],
        after_spl_db: { L: [74.6, 75.9, 76.4, 75.9, 75.6, 75.1, 75.0, 74.7, 74.3, 73.4, 72.2] }
      }
    }
  };
}

export function makeMerisBackendPatch(overrides = {}) {
  const freqs = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
  const beforeL = [69.2, 71.5, 75.8, 81.4, 83.2, 77.6, 70.1, 73.4, 78.9, 76.2, 72.8, 74.1, 75.5, 74.0, 73.6, 75.2, 76.1, 75.4, 74.8, 73.9, 75.2, 76.0, 75.1, 74.4, 73.8, 74.2, 73.6, 72.9, 72.1, 71.2, 69.8];
  const afterL = beforeL.map((v) => +(75.0 + (v - 75.0) * 0.16).toFixed(2));
  const targetDb = freqs.map((f) => +(75.8 - Math.max(0, Math.log10(f / 200)) * 1.1).toFixed(2));
  const irTime = Array.from({ length: 120 }, (_, i) => +(i * 0.15).toFixed(2));
  const irAmp = Array.from({ length: 120 }, (_, i) => +(Math.exp(-i * 0.08) * Math.cos(i * 0.55)).toFixed(4));
  const irPhase = freqs.map((f, i) => +((Math.sin(i * 0.35) * 18) - i * 2.1).toFixed(2));

  return {
    layout_id: '7.1.4',
    layout_label: '7.1.4',
    calibration_mode: 'mimo',
    active_step: 'setup',
    measurement: { running: false, progress: 1.0, active_channel: 'L', noise_floor_db: -64.2 },
    sweep: { level_dbfs: -18, duration_s: 3.0, pre_roll_s: 0.4 },
    solve_status: 'solved',
    solve_progress: 1.0,
    cloud_connected: true,
    cloud_url: 'https://meris-cloud.example.invalid',
    auth: {
      signedIn: true,
      merisAuthorized: true,
      busy: false,
      username: 'studio_engineer',
      email: 'mix@chlora.studio',
      role: 'pro'
    },
    channels: ROLES_16.slice(0, 12).map((role, idx) => ({
      index: idx, name: role, lfe: role === 'LFE', measured: true,
      delay_ms: +(idx * 0.35).toFixed(2), gain_db: +(idx === 3 ? -1.5 : -0.4).toFixed(1),
      spl_db: 75.2, status: 'ok'
    })),
    results: {
      freqs_hz: freqs,
      target_spl_db: targetDb,
      channels: { L: { before_db: beforeL, after_db: afterL, phase_deg: irPhase, ir_ms: irTime, ir_amp: irAmp } }
    },
    verification: {
      freqs_hz: freqs,
      target_spl_db: targetDb,
      predicted_spl_db: afterL,
      measured_spl_db: afterL.map((v) => +(v + 0.15).toFixed(2)),
      phase_deg: irPhase
    },
    audition: { active: true, bypassed: false, trim_db: -1.8 },
    cloud_recordings: [
      { id: 'rec-20261210', name: 'Studio_Main_7.1.4_MIMO', date: '2026-12-10', layout: '7.1.4' }
    ],
    curves: Object.fromEntries(ROLES_16.slice(0, 12).map((role, chIdx) => [
      role,
      {
        freqHz: freqs,
        splDb: freqs.map((f, i) => role === 'LFE'
          ? (f <= 120 ? +(76 + 3 * Math.sin(i * 0.5)).toFixed(2) : +(72 - (i - 8) * 3.5).toFixed(2))
          : +(74.8 + 4.2 * Math.sin(i * 0.42 + chIdx * 0.6) - Math.max(0, Math.log10(f / 4000)) * 2.5).toFixed(2)),
        ir: Array.from({ length: 96 }, (_, k) => +(Math.exp(-k * 0.09) * Math.cos(k * 0.52 + chIdx * 0.3)).toFixed(4))
      }
    ])),
    config: { targetMerisNodeKey: '60', dolbyFormatId: '7.1.4', mimoEnabled: true },
    ...overrides
  };
}

export function makeMerisAuthGateBackendPatch() {
  return makeMerisBackendPatch({
    cloud_connected: false,
    auth: {
      signedIn: false,
      merisAuthorized: false,
      busy: false,
      cloudUrl: 'https://meris-cloud.example.invalid',
      userId: '',
      email: '',
      username: '',
      role: '',
      jobCount: 0,
      error: '',
      errorCode: ''
    }
  });
}

export function makeMerisMeasurementCurvesPayload(nodeKey = '60') {
  const freqs = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
  const channels = {};
  ROLES_16.slice(0, 12).forEach((role, chIdx) => {
    const isLfe = role === 'LFE';
    const spl = freqs.map((f, i) => {
      if (isLfe) return f <= 120 ? +(76 + 3 * Math.sin(i * 0.5)).toFixed(2) : +(72 - (i - 8) * 3.5).toFixed(2);
      return +(74.8 + 4.2 * Math.sin(i * 0.42 + chIdx * 0.6) - Math.max(0, Math.log10(f / 4000)) * 2.5).toFixed(2);
    });
    const ir = Array.from({ length: 96 }, (_, k) => +(Math.exp(-k * 0.09) * Math.cos(k * 0.52 + chIdx * 0.3)).toFixed(4));
    channels[role] = { freqHz: freqs, splDb: spl, freqs_hz: freqs, spl_db: spl, ir };
  });
  return {
    nodeKey: String(nodeKey),
    freqHz: freqs,
    freqs_hz: freqs,
    channels,
    activeChannel: 'L',
    noiseFloorDb: -64.2
  };
}

// ============================================================================
// Preset Previews & Base State
// ============================================================================

export function makePresetPreviewModel(presetId, scope = 'ordinary') {
  const models = {
    'preset-atmos-master': () => {
      const n0 = makeStackNode(0, 'p-stack', 40, 40, 4);
      const n1 = makeIrLoaderNode(1, 'p-ir', 340, 40, { withBank: true, channels: 4 });
      const n2 = makeLevelMeterNode(2, 'p-lm', 820, 40, 4);
      const res = layoutDagColumns([[{ node: n0 }], [{ node: n1 }], [{ node: n2 }]], { originX: 40, originY: 40, colGap: 96, rowGap: 64 });
      const wires = [
        { from: 0, fromKey: 'p-stack', fromRole: 'main', to: 1, toKey: 'p-ir', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
        { from: 1, fromKey: 'p-ir', fromRole: 'main', to: 2, toKey: 'p-lm', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
      ];
      return { presetId, name: '7.1.4 Atmos Master Bus', scope, revisionToken: 'rev-1', nodes: res.nodes, wires, groups: [makeGroupForMembers(1, 'Master Chain', '#3c5c75', [n0, n1], res.positionsByKey)], comments: [], pins: [] };
    },
    'preset-parallel-verb': () => {
      const n0 = makeFanoutNode(0, 'p-fan', 40, 120);
      const n1 = makeAlignNode(1, 'p-aln', 210, 40, 4);
      const n2 = makeIrLoaderNode(2, 'p-ir', 210, 220, { withBank: false, channels: 4 });
      const n3 = makeMergeNode(3, 'p-mrg', 680, 100);
      const res = layoutDagColumns([[{ node: n0 }], [{ node: n1 }, { node: n2 }], [{ node: n3 }]], { originX: 40, originY: 40, colGap: 96, rowGap: 64 });
      const wires = [
        { from: 0, fromKey: 'p-fan', fromRole: 'main', to: 1, toKey: 'p-aln', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
        { from: 0, fromKey: 'p-fan', fromRole: 'main', to: 2, toKey: 'p-ir', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
        { from: 1, fromKey: 'p-aln', fromRole: 'main', to: 3, toKey: 'p-mrg', toRole: 'main', snakeInputBranch: 0, isBundle: true, channelCount: 4, bundleWidth: 4 },
        { from: 2, fromKey: 'p-ir', fromRole: 'main', to: 3, toKey: 'p-mrg', toRole: 'main', snakeInputBranch: 1, isBundle: true, channelCount: 4, bundleWidth: 4 }
      ];
      return { presetId, name: 'Parallel Hall Reverb Matrix', scope, revisionToken: 'rev-1', nodes: res.nodes, wires, groups: [], comments: [], pins: [] };
    },
    'preset-live-aoip': () => {
      const n0 = makeDeviceIoNode(0, 'p-avb', 40, 40, { protocol: 'avb', isOutput: false, channels: 8 });
      const n1 = makeRouterNode(1, 'p-rtr', 340, 40, 8, 8, false);
      const n2 = makeDeviceIoNode(2, 'p-aes', 620, 40, { protocol: 'aes67', isOutput: true, channels: 8 });
      const res = layoutDagColumns([[{ node: n0 }], [{ node: n1 }], [{ node: n2 }]], { originX: 40, originY: 40, colGap: 96, rowGap: 64 });
      const wires = [
        { from: 0, fromKey: 'p-avb', fromRole: 'main', to: 1, toKey: 'p-rtr', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
        { from: 1, fromKey: 'p-rtr', fromRole: 'main', to: 2, toKey: 'p-aes', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 }
      ];
      return { presetId, name: 'Milan AVB + AES67 Bridge', scope, revisionToken: 'rev-1', nodes: res.nodes, wires, groups: [], comments: [], pins: [] };
    },
    'preset-lfo-filter': () => {
      const n0 = makePluginNode(0, 'p-eq', 40, 40, 'FabFilter Pro-Q 4', 2);
      const n1 = makeLfoNode(1, 'p-lfo', 40, 380);
      const n2 = makeSpectrogramNode(2, 'p-sp', 360, 40, 2);
      const res = layoutDagColumns([[{ node: n0 }, { node: n1 }], [{ node: n2 }]], { originX: 40, originY: 40, colGap: 96, rowGap: 64 });
      const wires = [{ from: 0, fromKey: 'p-eq', fromRole: 'main', to: 2, toKey: 'p-sp', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 }];
      return { presetId, name: 'Modulated Filter Bank', scope, revisionToken: 'rev-1', nodes: res.nodes, wires, groups: [], comments: [], pins: [] };
    }
  };
  const fn = models[presetId] || models['preset-atmos-master'];
  return fn();
}

export function makeRichGraphPresets() {
  return [
    { id: 'preset-atmos-master', name: '7.1.4 Atmos Master Bus', nodeCount: 3, wireCount: 2, scope: 'ordinary', summary: 'Stack · IR Loader · Level Meter', updatedAt: '2026-12-10' },
    { id: 'preset-parallel-verb', name: 'Parallel Hall Reverb Matrix', nodeCount: 4, wireCount: 4, scope: 'ordinary', summary: 'Fanout · Align · IR Loader · Merge', updatedAt: '2026-12-08' },
    { id: 'preset-live-aoip', name: 'Milan AVB + AES67 Bridge', nodeCount: 3, wireCount: 2, scope: 'ordinary', summary: 'AVB In · Router · AES67 Out', updatedAt: '2026-12-05' },
    { id: 'preset-lfo-filter', name: 'Modulated Filter Bank', nodeCount: 3, wireCount: 1, scope: 'ordinary', summary: 'Pro-Q 4 · LFO · Spectrogram', updatedAt: '2026-12-01' }
  ];
}

export function makeBaseHostState(overrides = {}) {
  const aoip = makeAoipDeviceIo();
  const routes1to1 = Array.from({ length: 8 }, (_, i) => ({ input: i, output: i, from: i, to: i }));
  return {
    activeInstanceId: 1,
    activeIndex: 0,
    bindingGeneration: 12,
    graphLifetime: 'lt-chlora-sample-1',
    graphTopology: 'topo-chlora-sample-1',
    mode: 'graph',
    stripMode: 'multiChannel',
    patchbay: false,
    hasActiveSession: true,
    hostRun: true,
    bridgeOk: true,
    zoomPct: 100,
    alwaysOnTop: false,
    skipStripGraphOnly: false,
    themeMode: 'light',
    darkPalette: 'graphite',
    titleFont: 'charm',
    bodyFont: 'original',
    renderScale: 2.0,
    mcpEnabled: true,
    mcpSocketPath: '/tmp/chlora-mcp.sock',
    inputChannels: 8,
    outputChannels: 8,
    insertChannels: 8,
    inputChannelNames: ROLES_16.slice(0, 8),
    outputChannelNames: ROLES_16.slice(0, 8),
    inputLayoutName: '7.1 Surround',
    outputLayoutName: '7.1 Surround',
    unifiedChannelSettings: makeUnifiedChannelSettings(),
    inputGainDb: 0.0,
    masterGainDb: -1.5,
    inputLevels: [0.58, 0.56, 0.44, 0.25, 0.38, 0.40, 0.32, 0.34],
    outputLevels: [0.54, 0.52, 0.41, 0.22, 0.35, 0.37, 0.29, 0.31],
    masterLevels: [0.54, 0.52, 0.41, 0.22, 0.35, 0.37, 0.29, 0.31],
    inputMuted: Array(8).fill(false),
    inputSoloed: Array(8).fill(false),
    channels: Array.from({ length: 8 }, (_, i) => ({
      index: i,
      name: ROLES_16[i],
      gainDb: i === 2 ? 1.5 : i === 3 ? -3.0 : 0.0,
      peak: 0.42 + ((i * 19) % 42) / 100,
      selected: i < 2,
      soloed: i === 0,
      muted: i === 7,
      polarityInverted: i === 3
    })),
    routes: routes1to1,
    inserts: [
      { index: 0, name: 'FabFilter Pro-Q 4', start: 0, width: 6, layer: 0, bypassed: false, selected: true, workerToken: 'tok-1', workerRevision: '1', sandboxed: true, workerState: 'online', workerRetryable: false },
      { index: 1, name: 'SSL Native Bus Compressor 2', start: 0, width: 2, layer: 1, bypassed: false, selected: false, workerToken: 'tok-2', workerRevision: '1', sandboxed: true, workerState: 'online', workerRetryable: false },
      { index: 2, name: 'Altiverb 8 XL', start: 6, width: 2, layer: 0, bypassed: false, selected: false, workerToken: 'tok-3', workerRevision: '1', sandboxed: true, workerState: 'online', workerRetryable: false },
      { index: 3, name: 'FabFilter Pro-L 2', start: 0, width: 8, layer: 2, bypassed: false, selected: false, workerToken: 'tok-4', workerRevision: '1', sandboxed: true, workerState: 'online', workerRetryable: false }
    ],
    insertLanes: Array.from({ length: 8 }, (_, ch) => ({
      channel: ch,
      slots: [
        { index: 0, name: ch < 2 ? 'Pro-Q 4' : ch === 3 ? 'LFE HPF' : 'Channel EQ', bypassed: false, workerToken: `mm-${ch}-0`, workerRevision: '1', workerState: 'ready', workerRetryable: false },
        { index: 1, name: ch < 2 ? 'Pro-C 2' : 'Trim', bypassed: ch === 7, workerToken: `mm-${ch}-1`, workerRevision: '1', workerState: 'ready', workerRetryable: false }
      ]
    })),
    plugins: makePluginCatalogue(),
    chloeDiscoveredInstances: [
      { instanceId: 1, trackName: 'Atmos 7.1.4 Master', dawName: 'Nuendo', inputChannels: 8, sampleRate: 48000, bridgeAlive: true },
      { instanceId: 2, trackName: 'Dialog Stem', dawName: 'Nuendo', inputChannels: 4, sampleRate: 48000, bridgeAlive: true },
      { instanceId: 3, trackName: 'Score Ambience', dawName: 'Nuendo', inputChannels: 8, sampleRate: 48000, bridgeAlive: true }
    ],
    sessions: [
      { id: 1, instanceId: 1, alive: true, active: true, trackName: 'Atmos 7.1.4 Master', dawName: 'Nuendo' },
      { id: 2, instanceId: 2, alive: true, active: false, trackName: 'Dialog Stem', dawName: 'Nuendo' },
      { id: 3, instanceId: 3, alive: true, active: false, trackName: 'Score Ambience', dawName: 'Nuendo' }
    ],
    fileProjects: [
      { projectId: 'proj-darkroom-1', name: 'Film Mix — Reel 03', open: true, running: true }
    ],
    patchbayProjects: [
      { id: 'patchbay-main', name: 'Studio Calib', active: false, open: true, running: true, nodeCount: 4 }
    ],
    graphPresets: makeRichGraphPresets(),
    graphPresetScope: 'ordinary',
    graphPresetFolder: '/Users/studio/Chlora/Presets',
    pluginFolders: ['/Library/Audio/Plug-Ins/VST3'],
    auPluginFolders: ['/Library/Audio/Plug-Ins/Components'],
    clapPluginFolders: ['/Library/Audio/Plug-Ins/CLAP'],
    irBankFolders: ['/Users/studio/Chlora/IR Banks/Acoustics'],
    fileGraph: { active: false, deviceIo: aoip },
    graphNodes: [],
    graphWires: [],
    graphGroups: [],
    graphComments: [],
    graphCablePins: [],
    graphModulations: [],
    ...overrides,
    ...(Array.isArray(overrides.graphWires)
      ? {
          graphWires: overrides.graphWires.map((w) => (w && w.isBundle && !(Number(w.bundleWidth) > 0)
            ? { ...w, bundleWidth: Math.max(1, Number(w.channelCount) || 2) }
            : w))
        }
      : {})
  };
}

// ============================================================================
// Scenario Constructors (Strict L -> R Clean DAGs)
// ============================================================================

export function makeOverviewGraphState(overrides = {}) {
  const ch = 4;
  const nIn = makeChloeInputNode(0, '10', 0, 0, ch, 1, 'Atmos 7.1.4 Master');
  const nLfo = makeLfoNode(4, '40', 0, 0);
  const nStack = makeStackNode(1, '20', 0, 0, ch);
  const nEq = makePluginNode(5, '30', 0, 0, 'FabFilter Pro-Q 4', ch, [
    { id: 'p_freq', parameterId: 1, name: 'Band 1 Freq', writable: true, modulatable: true, kind: 'continuous', value: 0.42, defaultValue: 0.5, text: '1.24 kHz' },
    { id: 'p_gain', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: true, kind: 'continuous', value: 0.62, defaultValue: 0.5, text: '+2.4 dB' }
  ]);
  const nIr = makeIrLoaderNode(2, '50', 0, 0, { withBank: true, channels: ch, waveformRevision: 'ir-hall-714-v1' });
  const nMerge = makeMergeNode(7, '55', 0, 0, [
    { index: 0, label: 'Wet', gainDb: -4.5, soloed: false, muted: false, polarityInverted: false, connected: true },
    { index: 1, label: 'Dry', gainDb: 0.0, soloed: false, muted: false, polarityInverted: false, connected: true }
  ], ch);
  const nOut = makeChloeOutputNode(6, '80', 0, 0, ch);
  const nMeter = makeLevelMeterNode(3, '70', 0, 0, ch, { targetLevelEnabled: true });

  const columns = [
    [{ node: nIn, gapY: 72 }, { node: nLfo }],
    [{ node: nStack, gapY: 230 }, { node: nEq }],
    [{ node: nIr }],
    [{ node: nMerge }],
    [{ node: nOut, gapY: 130 }, { node: nMeter }]
  ];
  const res = layoutDagColumns(columns, { originX: 48, originY: 118, colGap: 96, rowGap: 64 });

  const group1 = makeGroupForMembers(101, 'Hall & Stack Bus', '#7a2e3a', [nStack, nIr], res.positionsByKey);
  const commentTop = makeCommentPx(201, 'Atmos 7.1.4 Master Bus', 48, 14, 520, 56);

  const wires = [
    { from: 0, fromKey: '10', fromRole: 'main', to: 1, toKey: '20', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 1, fromKey: '20', fromRole: 'main', to: 2, toKey: '50', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 2, fromKey: '50', fromRole: 'main', to: 7, toKey: '55', toRole: 'main', snakeInputBranch: 0, isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 0, fromKey: '10', fromRole: 'main', to: 5, toKey: '30', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 5, fromKey: '30', fromRole: 'main', to: 7, toKey: '55', toRole: 'main', snakeInputBranch: 1, isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 7, fromKey: '55', fromRole: 'main', to: 6, toKey: '80', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 7, fromKey: '55', fromRole: 'main', to: 3, toKey: '70', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
  ];

  const modulations = [
    { source: 4, sourceKey: '40', target: 5, targetKey: '30', id: 'p_freq', layout: 'layout-v1', base: 0.42, depth: 0.35 }
  ];

  return makeBaseHostState({
    mode: 'graph',
    inputChannels: ch,
    outputChannels: ch,
    insertChannels: ch,
    graphNodes: res.nodes,
    graphWires: wires,
    graphGroups: [group1],
    graphComments: [commentTop],
    graphCablePins: [],
    graphModulations: modulations,
    ...overrides
  });
}

export function makeThemeShowcaseState(themeMode = 'light', darkPalette = 'graphite') {
  const ch = 4;
  const nAvbIn = makeDeviceIoNode(0, 't-avb', 0, 0, { protocol: 'avb', isOutput: false, channels: ch });
  const nRouter = makeRouterNode(1, 't-rtr', 0, 0, 8, 8, true);
  const nStack = makeStackNode(2, 't-stk', 0, 0, ch);
  const nAvbOut = makeDeviceIoNode(3, 't-out1', 0, 0, { protocol: 'avb', isOutput: true, channels: ch });

  const res = layoutDagColumns([
    [{ node: nAvbIn }],
    [{ node: nRouter }],
    [{ node: nStack }],
    [{ node: nAvbOut }]
  ], { originX: 64, originY: 56, colGap: 96, rowGap: 64 });

  const group1 = makeGroupForMembers(102, 'AoIP Routing & Stack', '#3c5c75', [nRouter, nStack], res.positionsByKey);
  const wires = [
    { from: 0, fromKey: 't-avb', fromRole: 'main', to: 1, toKey: 't-rtr', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 1, fromKey: 't-rtr', fromRole: 'main', to: 2, toKey: 't-stk', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
    { from: 2, fromKey: 't-stk', fromRole: 'main', to: 3, toKey: 't-out1', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
  ];

  return makeBaseHostState({
    mode: 'graph',
    patchbay: true,
    patchbayGraphReady: true,
    themeMode,
    darkPalette,
    inputChannels: ch,
    outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: wires,
    graphGroups: [group1]
  });
}

export function makeAllGraphsState() {
  const b1 = makeThemeShowcaseState('light', 'graphite');
  const s1In = makeChloeInputNode(0, 's1-in', 64, 60, 4, 1, 'Atmos 7.1.4 Master');
  const s1Ir = makeIrLoaderNode(1, 's1-ir', 380, 60, { withBank: true, channels: 4, waveformRevision: 'ir-hall-714-v1' });
  const s1Out = makeChloeOutputNode(2, 's1-out', 880, 60, 4);
  const s1Res = layoutDagColumns([[{ node: s1In }], [{ node: s1Ir }], [{ node: s1Out }]], { originX: 64, originY: 54, colGap: 96, rowGap: 64 });
  const s1Wires = [
    { from: 0, fromKey: 's1-in', fromRole: 'main', to: 1, toKey: 's1-ir', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
    { from: 1, fromKey: 's1-ir', fromRole: 'main', to: 2, toKey: 's1-out', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
  ];

  const s2In = makeChloeInputNode(0, 's2-in', 64, 60, 2, 2, 'Dialog Stem');
  const s2Al = makeAlignNode(1, 's2-al', 380, 60, 2);
  const s2Out = makeChloeOutputNode(2, 's2-out', 760, 60, 2);
  const s2Res = layoutDagColumns([[{ node: s2In }], [{ node: s2Al }], [{ node: s2Out }]], { originX: 64, originY: 54, colGap: 96, rowGap: 64 });
  const s2Wires = [
    { from: 0, fromKey: 's2-in', fromRole: 'main', to: 1, toKey: 's2-al', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 },
    { from: 1, fromKey: 's2-al', fromRole: 'main', to: 2, toKey: 's2-out', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 }
  ];

  return makeBaseHostState({
    mode: 'graph',
    patchbay: true,
    patchbayGraphReady: true,
    stackedCanvasActive: true,
    activeBandId: 'session:1',
    inputChannels: 4,
    outputChannels: 4,
    graphNodes: s1Res.nodes,
    graphWires: s1Wires,
    multiGraphBands: [
      {
        bandId: 'patchbay:patchbay-main',
        kind: 'patchbay',
        projectId: 'patchbay-main',
        title: 'Calibration / Patchbay',
        snapshotToken: 'snap-patchbay-1',
        active: false, open: true, running: true, alive: true, mode: 'graph',
        nodeCount: b1.graphNodes.length, wireCount: b1.graphWires.length,
        extentW: 1500, extentH: 520,
        graph: { graphNodes: b1.graphNodes, graphWires: b1.graphWires, graphGroups: b1.graphGroups }
      },
      {
        bandId: 'session:1',
        kind: 'chloe',
        sessionId: 1, sessionIndex: 0,
        title: '#1 · Atmos 7.1.4 Master',
        snapshotToken: 'snap-s1-1',
        active: true, open: true, running: true, alive: true, mode: 'graph',
        nodeCount: s1Res.nodes.length, wireCount: s1Wires.length,
        extentW: 1300, extentH: 460,
        graph: { graphNodes: s1Res.nodes, graphWires: s1Wires }
      },
      {
        bandId: 'session:2',
        kind: 'chloe',
        sessionId: 2, sessionIndex: 1,
        title: '#2 · Dialog Stem',
        snapshotToken: 'snap-s2-1',
        active: false, open: true, running: true, alive: true, mode: 'graph',
        nodeCount: s2Res.nodes.length, wireCount: s2Wires.length,
        extentW: 1200, extentH: 420,
        graph: { graphNodes: s2Res.nodes, graphWires: s2Wires }
      }
    ]
  });
}

export function makeAllGraphsSnapshots(requestedBandIds = null) {
  const st = makeAllGraphsState();
  const snapshots = {};
  for (const band of st.multiGraphBands) {
    if (Array.isArray(requestedBandIds) && requestedBandIds.length && !requestedBandIds.includes(band.bandId)) {
      continue;
    }
    snapshots[band.bandId] = {
      bandId: band.bandId,
      snapshotToken: band.snapshotToken || `snap-${band.bandId}`,
      mode: 'graph',
      loading: false,
      activeInstanceId: band.sessionId || 1,
      bindingGeneration: st.bindingGeneration,
      graphLifetime: `lt-${band.bandId}`,
      graphTopology: `topo-${band.bandId}`,
      inputChannels: 4,
      outputChannels: 4,
      graphNodes: band.graph?.graphNodes || [],
      graphWires: (band.graph?.graphWires || []).map((w) => (w && w.isBundle && !(Number(w.bundleWidth) > 0)
        ? { ...w, bundleWidth: Math.max(1, Number(w.channelCount) || 2) }
        : w)),
      graphGroups: band.graph?.graphGroups || [],
      graphComments: [],
      graphCablePins: [],
      graphModulations: []
    };
  }
  return { action: 'multiGraphSnapshots', snapshots };
}

export function makeStackScenarioState() {
  const nIn = makeChloeInputNode(0, 'stk-in', 0, 0, 4, 1);
  const nStack = makeStackNode(1, '20', 0, 0, 4);
  const nOut = makeChloeOutputNode(2, 'stk-out', 0, 0, 4);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nStack }], [{ node: nOut }]], { originX: 40, originY: 110, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 4, outputChannels: 4,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'stk-in', fromRole: 'main', to: 1, toKey: '20', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
      { from: 1, fromKey: '20', fromRole: 'main', to: 2, toKey: 'stk-out', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
    ]
  });
}

export function makeAlignScenarioState() {
  const nIn = makeChloeInputNode(0, 'aln-in', 0, 0, 4, 1);
  const nAlign = makeAlignNode(1, '301', 0, 0, 4);
  const nOut = makeChloeOutputNode(2, 'aln-out', 0, 0, 4);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nAlign }], [{ node: nOut }]], { originX: 40, originY: 110, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 4, outputChannels: 4,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'aln-in', fromRole: 'main', to: 1, toKey: '301', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
      { from: 1, fromKey: '301', fromRole: 'main', to: 2, toKey: 'aln-out', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
    ]
  });
}

export function makeLfoScenarioState() {
  const nIn = makeChloeInputNode(0, 'lfo-in', 0, 0, 2, 1);
  const nEq = makePluginNode(1, '30', 0, 0, 'FabFilter Pro-Q 4', 2, [
    { id: 'p_cut', parameterId: 1, name: 'Cutoff Freq', writable: true, modulatable: true, kind: 'continuous', value: 0.45, defaultValue: 0.5, text: '1.1 kHz' },
    { id: 'p_gain', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: true, kind: 'continuous', value: 0.65, defaultValue: 0.5, text: '+3.0 dB' }
  ]);
  const nLfo = makeLfoNode(2, '40', 0, 0);
  const nOut = makeChloeOutputNode(3, 'lfo-out', 0, 0, 2);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nEq, gapY: 64 }, { node: nLfo }], [{ node: nOut }]], { originX: 64, originY: 72, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 2, outputChannels: 2,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'lfo-in', fromRole: 'main', to: 1, toKey: '30', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 },
      { from: 1, fromKey: '30', fromRole: 'main', to: 3, toKey: 'lfo-out', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 }
    ],
    graphModulations: [
      { source: 2, sourceKey: '40', target: 1, targetKey: '30', id: 'p_cut', layout: 'layout-v1', base: 0.45, depth: 0.38 }
    ]
  });
}

export function makeLfoCustomBezierScenarioState() {
  const nIn = makeChloeInputNode(0, 'lfo-cb-in', 0, 0, 2, 1);
  const nEq = makePluginNode(1, '31', 0, 0, 'FabFilter Pro-Q 4', 2, [
    { id: 'p_cut', parameterId: 1, name: 'Cutoff Freq', writable: true, modulatable: true, kind: 'continuous', value: 0.48, defaultValue: 0.5, text: '1.4 kHz' },
    { id: 'p_q', parameterId: 2, name: 'Band 1 Q', writable: true, modulatable: true, kind: 'continuous', value: 0.35, defaultValue: 0.3, text: '1.60' }
  ]);
  const nLfo = makeLfoNode(2, '41', 0, 0, { wave: 'custom', sync: false, rateHz: 2.4, depth: 0.52, phase: 0.0, smoothMs: 12 });
  const nOut = makeChloeOutputNode(3, 'lfo-cb-out', 0, 0, 2);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nEq, gapY: 64 }, { node: nLfo }], [{ node: nOut }]], { originX: 64, originY: 72, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 2, outputChannels: 2,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'lfo-cb-in', fromRole: 'main', to: 1, toKey: '31', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 },
      { from: 1, fromKey: '31', fromRole: 'main', to: 3, toKey: 'lfo-cb-out', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 }
    ],
    graphModulations: [
      { source: 2, sourceKey: '41', target: 1, targetKey: '31', id: 'p_cut', layout: 'layout-v1', base: 0.48, depth: 0.52 }
    ]
  });
}

export function makeRouterScenarioState() {
  const nIn = makeChloeInputNode(0, 'rtr-in', 0, 0, 8, 1);
  const nRouter = makeRouterNode(1, '401', 0, 0, 8, 8, true);
  const nOut = makeChloeOutputNode(2, 'rtr-out', 0, 0, 8);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nRouter }], [{ node: nOut, offsetY: 160 }]], { originX: 40, originY: 96, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 8, outputChannels: 8,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'rtr-in', fromRole: 'main', to: 1, toKey: '401', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
      { from: 1, fromKey: '401', fromRole: 'main', to: 2, toKey: 'rtr-out', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 }
    ]
  });
}

export function makeRouterAdvancedScenarioState() {
  const nIn = makeChloeInputNode(0, 'rtra-in', 0, 0, 8, 1);
  const nRouter = makeRouterNode(1, '402', 0, 0, 8, 8, false, [
    { input: 0, output: 0, gainDb: 0.0, delayMs: 0.0, polarityInverted: false },
    { input: 1, output: 1, gainDb: -1.5, delayMs: 0.25, polarityInverted: false },
    { input: 2, output: 2, gainDb: 1.0, delayMs: 0.8, polarityInverted: false },
    { input: 3, output: 3, gainDb: -3.0, delayMs: 0.0, polarityInverted: true },
    { input: 4, output: 4, gainDb: -2.0, delayMs: 1.2, polarityInverted: false },
    { input: 5, output: 5, gainDb: -2.0, delayMs: 1.2, polarityInverted: false }
  ], { routerAdvanced: true });
  const nOut = makeChloeOutputNode(2, 'rtra-out', 0, 0, 8);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nRouter }], [{ node: nOut, offsetY: 160 }]], { originX: 40, originY: 96, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 8, outputChannels: 8,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'rtra-in', fromRole: 'main', to: 1, toKey: '402', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
      { from: 1, fromKey: '402', fromRole: 'main', to: 2, toKey: 'rtra-out', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 }
    ]
  });
}

export function makeMergeSnakeFanoutScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'msf-in', 0, 0, ch, 1);
  const nFan = makeFanoutNode(1, '502', 0, 0);
  const nEq = makePluginNode(2, 'msf-eq', 0, 0, 'Dry · Pro-Q 4', ch, [
    { id: 'p1', parameterId: 1, name: 'High-Pass', writable: true, modulatable: false, kind: 'continuous', value: 0.28, defaultValue: 0.2, text: '85 Hz' }
  ]);
  const nIr = makeIrLoaderNode(3, 'msf-ir', 0, 0, { withBank: false, channels: ch, waveformRevision: 'ir-hall-714-v1' });
  const nMerge = makeMergeNode(4, '501', 0, 0, [
    { index: 0, label: 'Dry', gainDb: 0.0, soloed: false, muted: false, polarityInverted: false, connected: true },
    { index: 1, label: 'Wet', gainDb: -6.0, soloed: false, muted: false, polarityInverted: false, connected: true }
  ], ch);
  const nSnake = makeSnakeNode(5, '503', 0, 0, ch);
  const nOut = makeChloeOutputNode(6, 'msf-out', 0, 0, ch);
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nFan }],
    [{ node: nEq, gapY: 64 }, { node: nIr }],
    [{ node: nMerge }],
    [{ node: nSnake }],
    [{ node: nOut }]
  ], { originX: 48, originY: 80, colGap: 96, rowGap: 64 });

  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'msf-in', fromRole: 'main', to: 1, toKey: '502', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: '502', fromRole: 'main', to: 2, toKey: 'msf-eq', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: '502', fromRole: 'main', to: 3, toKey: 'msf-ir', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'msf-eq', fromRole: 'main', to: 4, toKey: '501', toRole: 'main', snakeInputBranch: 0, isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 3, fromKey: 'msf-ir', fromRole: 'main', to: 4, toKey: '501', toRole: 'main', snakeInputBranch: 1, isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 4, fromKey: '501', fromRole: 'main', to: 5, toKey: '503', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 5, fromKey: '503', fromRole: 'main', to: 6, toKey: 'msf-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeMergeDetailScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'md-in', 0, 0, ch, 1);
  const nFan = makeFanoutNode(1, 'md-fan', 0, 0);
  const nEq = makePluginNode(2, 'md-eq', 0, 0, 'Stem EQ', ch, [
    { id: 'p1', parameterId: 1, name: 'Shelf', writable: true, modulatable: false, kind: 'continuous', value: 0.4, defaultValue: 0.5, text: '-1.2 dB' }
  ]);
  const nAlign = makeAlignNode(3, 'md-aln', 0, 0, ch);
  const nIr = makeIrLoaderNode(4, 'md-ir', 0, 0, { withBank: false, channels: ch, waveformRevision: 'ir-hall-714-v1' });
  const nMerge = makeMergeNode(5, 'md-mrg', 0, 0, [
    { index: 0, label: 'Stem', gainDb: 0.0, soloed: false, muted: false, polarityInverted: false, connected: true },
    { index: 1, label: 'Align', gainDb: -3.5, soloed: true, muted: false, polarityInverted: false, connected: true },
    { index: 2, label: 'Hall', gainDb: -8.0, soloed: false, muted: false, polarityInverted: true, connected: true }
  ], ch);
  const nOut = makeChloeOutputNode(6, 'md-out', 0, 0, ch);
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nFan }],
    [{ node: nEq, gapY: 64 }, { node: nAlign, gapY: 64 }, { node: nIr }],
    [{ node: nMerge }],
    [{ node: nOut }]
  ], { originX: 48, originY: 64, colGap: 96, rowGap: 64 });

  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'md-in', fromRole: 'main', to: 1, toKey: 'md-fan', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'md-fan', fromRole: 'main', to: 2, toKey: 'md-eq', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'md-fan', fromRole: 'main', to: 3, toKey: 'md-aln', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'md-fan', fromRole: 'main', to: 4, toKey: 'md-ir', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'md-eq', fromRole: 'main', to: 5, toKey: 'md-mrg', toRole: 'main', snakeInputBranch: 0, isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 3, fromKey: 'md-aln', fromRole: 'main', to: 5, toKey: 'md-mrg', toRole: 'main', snakeInputBranch: 1, isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 4, fromKey: 'md-ir', fromRole: 'main', to: 5, toKey: 'md-mrg', toRole: 'main', snakeInputBranch: 2, isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 5, fromKey: 'md-mrg', fromRole: 'main', to: 6, toKey: 'md-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeSnakeFanoutDetailScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'sf-in', 0, 0, ch, 1);
  const nSnake = makeSnakeNode(1, 'sf-snk', 0, 0, ch);
  const nFan = makeFanoutNode(2, 'sf-fan', 0, 0);
  const nP1 = makePluginNode(3, 'sf-p1', 0, 0, 'FabFilter Pro-Q 4', ch);
  const nP2 = makePluginNode(4, 'sf-p2', 0, 0, 'ValhallaDelay', ch, [
    { id: 'pd1', parameterId: 1, name: 'Delay Time', writable: true, modulatable: true, kind: 'continuous', value: 0.36, defaultValue: 0.5, text: '1/8 D' },
    { id: 'pd2', parameterId: 2, name: 'Feedback', writable: true, modulatable: true, kind: 'continuous', value: 0.42, defaultValue: 0.3, text: '42%' },
    { id: 'pd3', parameterId: 3, name: 'Low Cut', writable: true, modulatable: false, kind: 'continuous', value: 0.25, defaultValue: 0.2, text: '140 Hz' },
    { id: 'pd4', parameterId: 4, name: 'Mix', writable: true, modulatable: true, kind: 'continuous', value: 0.35, defaultValue: 0.5, text: '35%' }
  ]);
  const nOut1 = makeChloeOutputNode(5, 'sf-out1', 0, 0, ch);
  const nOut2 = makeLevelMeterNode(6, 'sf-lm', 0, 0, ch, { targetLevelEnabled: true });
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nSnake }],
    [{ node: nFan }],
    [{ node: nP1, gapY: 64 }, { node: nP2 }],
    [{ node: nOut1, gapY: 96 }, { node: nOut2 }]
  ], { originX: 48, originY: 64, colGap: 96, rowGap: 64 });

  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'sf-in', fromRole: 'main', to: 1, toKey: 'sf-snk', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'sf-snk', fromRole: 'main', to: 2, toKey: 'sf-fan', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'sf-fan', fromRole: 'main', to: 3, toKey: 'sf-p1', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'sf-fan', fromRole: 'main', to: 4, toKey: 'sf-p2', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 3, fromKey: 'sf-p1', fromRole: 'main', to: 5, toKey: 'sf-out1', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 4, fromKey: 'sf-p2', fromRole: 'main', to: 6, toKey: 'sf-lm', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeGroupCommentPinScenarioState() {
  const ch = 2;
  const nIn = makeChloeInputNode(0, '701', 0, 0, ch, 1);
  const nEq = makePluginNode(1, '702', 0, 0, 'FabFilter Pro-Q 4', ch, [
    { id: 'p1', parameterId: 1, name: 'Band 1 Freq', writable: true, modulatable: false, kind: 'continuous', value: 0.44, defaultValue: 0.5, text: '1.12 kHz' },
    { id: 'p2', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: false, kind: 'continuous', value: 0.62, defaultValue: 0.5, text: '+2.4 dB' }
  ]);
  const nOut = makeChloeOutputNode(2, '703', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nEq }], [{ node: nOut }]], { originX: 120, originY: 164, colGap: 140 });
  const inBox = res.positionsByKey.get('701');
  const eqBox = res.positionsByKey.get('702');
  const pinX = inBox.px + inBox.w + 48;
  const pinY = eqBox.py + 124;
  const group = makeGroupForMembers(88, 'Mastering', '#658c82', [nEq], res.positionsByKey, { top: 64, bottom: 26, x: 32 });
  const comment = makeCommentPx(99, 'Parallel stem bus', inBox.px, 14, 480, 56);
  const pin = makeCablePinPx(77, pinX, pinY, 0, '701', 1, '702', ch, true);
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '701', fromRole: 'main', to: 1, toKey: '702', toRole: 'main', isBundle: true, channelCount: ch },
      { from: 1, fromKey: '702', fromRole: 'main', to: 2, toKey: '703', toRole: 'main', isBundle: true, channelCount: ch }
    ],
    graphGroups: [group],
    graphComments: [comment],
    graphCablePins: [pin]
  });
}

export function makePluginWrapperScenarioState() {
  const ch = 2;
  const nIn = makeChloeInputNode(0, '800', 0, 0, ch, 1);
  const nEq = makePluginNode(1, '801', 0, 0, 'FabFilter Pro-Q 4', ch);
  const nOut = makeChloeOutputNode(2, '802', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nEq }], [{ node: nOut }]], { originX: 140, originY: 120, colGap: 110 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '800', fromRole: 'main', to: 1, toKey: '801', toRole: 'main', isBundle: true, channelCount: ch },
      { from: 1, fromKey: '801', fromRole: 'main', to: 2, toKey: '802', toRole: 'main', isBundle: true, channelCount: ch }
    ]
  });
}

export function makeIrLoaderScenarioState({ withBank = true, channels = 16, distanceEnabled = true, singleFileMapping = false } = {}) {
  const nIn = makeChloeInputNode(0, '49', 0, 0, channels, 1);
  const wfRev = singleFileMapping ? 'ir-hall-quad-v1' : (channels === 16 ? 'ir-hall-916-v1' : 'ir-hall-714-v1');
  const nIr = makeIrLoaderNode(1, '50', 0, 0, {
    withBank,
    channels,
    distanceEnabled,
    singleFileMapping,
    waveformRevision: wfRev
  });
  const nOut = makeChloeOutputNode(2, '51', 0, 0, channels);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nIr }], [{ node: nOut }]], { originX: 64, originY: 100, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: channels, outputChannels: channels,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '49', fromRole: 'main', to: 1, toKey: '50', toRole: 'main', isBundle: true, channelCount: channels, bundleWidth: channels },
      { from: 1, fromKey: '50', fromRole: 'main', to: 2, toKey: '51', toRole: 'main', isBundle: true, channelCount: channels, bundleWidth: channels }
    ]
  });
}

export function makeLevelMeterScenarioState() {
  const ch = 8;
  const nIn = makeChloeInputNode(0, '68', 0, 0, ch, 1);
  const nStk = makeStackNode(1, '69', 0, 0, ch);
  const nLm = makeLevelMeterNode(2, '70', 0, 0, ch, { targetLevelEnabled: true, targetLevelDb: -14.0, targetToleranceDb: 1.5 });
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nStk }], [{ node: nLm }]], { originX: 72, originY: 110, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '68', fromRole: 'main', to: 1, toKey: '69', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: '69', fromRole: 'main', to: 2, toKey: '70', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeNebulaScenarioState(opts = {}) {
  const ch = Number(opts.channels || 6);
  const nIn = makeChloeInputNode(0, '89', 0, 0, ch, 1);
  const nNeb = makeNebulaNode(1, '90', 0, 0, ch, { bpEnabled: true, bpLowHz: 140, bpHighHz: 11500, detailExpanded: !!opts.detailExpanded });
  const nOut = makeChloeOutputNode(2, '91', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nNeb }], [{ node: nOut }]], { originX: 80, originY: 96, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '89', fromRole: 'main', to: 1, toKey: '90', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 0, fromKey: '89', fromRole: 'main', to: 2, toKey: '91', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeSpectrogramScenarioState() {
  const ch = 8;
  const nIn = makeChloeInputNode(0, '93', 0, 0, ch, 1);
  const nFan = makeFanoutNode(1, '94', 0, 0);
  const nSpec = makeSpectrogramNode(2, '95', 0, 0, ch, { lfeOnly: false, lfeChannel: 4 });
  const nLfe = makeSpectrogramNode(3, '96', 0, 0, ch, { lfeOnly: true, channel: 4, lfeChannel: 4 });
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nFan }],
    [{ node: nSpec, gapY: 64 }, { node: nLfe }]
  ], { originX: 72, originY: 64, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: '93', fromRole: 'main', to: 1, toKey: '94', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: '94', fromRole: 'main', to: 2, toKey: '95', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: '94', fromRole: 'main', to: 3, toKey: '96', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeChloeInputScenarioState() {
  const nIn = makeChloeInputNode(0, '10', 0, 0, 8, 1, 'Atmos 7.1.4 Master');
  const nStk = makeStackNode(1, '20', 0, 0, 8);
  const nOut = makeChloeOutputNode(2, '80', 0, 0, 8);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nStk }], [{ node: nOut }]], { originX: 90, originY: 100, colGap: 96 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 8, outputChannels: 8,
    graphNodes: res.nodes,
    chloeDiscoveredInstances: [
      { instanceId: 1, trackName: 'Atmos 7.1.4 Master', dawName: 'Nuendo', inputChannels: 8, sampleRate: 48000, bridgeAlive: true },
      { instanceId: 2, trackName: 'Dialog Stem', dawName: 'Nuendo', inputChannels: 4, sampleRate: 48000, bridgeAlive: true },
      { instanceId: 3, trackName: 'Score Ambience', dawName: 'Nuendo', inputChannels: 8, sampleRate: 48000, bridgeAlive: true }
    ],
    graphWires: [
      { from: 0, fromKey: '10', fromRole: 'main', to: 1, toKey: '20', toRole: 'main', isBundle: true, channelCount: 8 },
      { from: 1, fromKey: '20', fromRole: 'main', to: 2, toKey: '80', toRole: 'main', isBundle: true, channelCount: 8 }
    ]
  });
}

export function makeChloeOutputScenarioState() {
  const nIn = makeChloeInputNode(0, 'co-in', 0, 0, 8, 1, 'Atmos 7.1.4 Master');
  const nAlign = makeAlignNode(1, 'co-aln', 0, 0, 8);
  const nOut = makeChloeOutputNode(2, 'co-out', 0, 0, 8);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nAlign }], [{ node: nOut }]], { originX: 90, originY: 100, colGap: 96 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: 8, outputChannels: 8,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'co-in', fromRole: 'main', to: 1, toKey: 'co-aln', toRole: 'main', isBundle: true, channelCount: 8 },
      { from: 1, fromKey: 'co-aln', fromRole: 'main', to: 2, toKey: 'co-out', toRole: 'main', isBundle: true, channelCount: 8 }
    ]
  });
}

export function makeDeviceIoScenarioState() {
  const ch = 12;
  const nDevIn = makeDeviceIoNode(0, '101', 0, 0, {
    protocol: 'hw', isOutput: false, channels: ch,
    deviceId: 'CoreAudio\nBuiltIn:MacStudio12', deviceName: 'Apogee Symphony 12ch'
  });
  const nDevOut = makeDeviceIoNode(1, '102', 0, 0, {
    protocol: 'hw', isOutput: true, channels: ch,
    deviceId: 'CoreAudio\nBuiltIn:MacStudio12', deviceName: 'Apogee Symphony 12ch'
  });
  const res = layoutDagColumns([[{ node: nDevIn }], [{ node: nDevOut }]], { originX: 120, originY: 80, colGap: 180 });
  return makeBaseHostState({
    mode: 'graph', patchbay: true, patchbayGraphReady: true, inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [{ from: 0, fromKey: '101', fromRole: 'main', to: 1, toKey: '102', toRole: 'main', isBundle: true, channelCount: ch }]
  });
}

export function makeAoipCardsScenarioState() {
  const nAvbIn = makeDeviceIoNode(0, '201', 0, 0, { protocol: 'avb', isOutput: false, channels: 8 });
  const nAesIn = makeDeviceIoNode(1, '202', 0, 0, { protocol: 'aes67', isOutput: false, channels: 8 });
  const nVbanIn = makeDeviceIoNode(2, '203', 0, 0, { protocol: 'vban', isOutput: false, channels: 8 });
  const nRtcIn = makeDeviceIoNode(3, '204', 0, 0, { protocol: 'webrtc', isOutput: false, channels: 2 });
  const nRouter = makeRouterNode(4, '205', 0, 0, 16, 16, false);
  const nAvbOut = makeDeviceIoNode(5, '206', 0, 0, { protocol: 'avb', isOutput: true, channels: 8 });
  const nAesOut = makeDeviceIoNode(6, '207', 0, 0, { protocol: 'aes67', isOutput: true, channels: 8 });

  const res = layoutDagColumns([
    [{ node: nAvbIn, gapY: 64 }, { node: nAesIn, gapY: 64 }, { node: nVbanIn, gapY: 64 }, { node: nRtcIn }],
    [{ node: nRouter }],
    [{ node: nAvbOut, gapY: 64 }, { node: nAesOut }]
  ], { originX: 64, originY: 64, colGap: 120, rowGap: 64 });

  const wires = [
    { from: 0, fromKey: '201', fromRole: 'main', to: 4, toKey: '205', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
    { from: 1, fromKey: '202', fromRole: 'main', to: 4, toKey: '205', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
    { from: 2, fromKey: '203', fromRole: 'main', to: 4, toKey: '205', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
    { from: 3, fromKey: '204', fromRole: 'main', to: 4, toKey: '205', toRole: 'main', isBundle: true, channelCount: 2, bundleWidth: 2 },
    { from: 4, fromKey: '205', fromRole: 'main', to: 5, toKey: '206', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 },
    { from: 4, fromKey: '205', fromRole: 'main', to: 6, toKey: '207', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 }
  ];

  return makeBaseHostState({
    mode: 'graph', patchbay: true, patchbayGraphReady: true,
    graphNodes: res.nodes,
    graphWires: wires
  });
}

export function makeAoipPairScenarioState({ protocols = ['avb', 'aes67'] } = {}) {
  const p1 = protocols[0] || 'avb';
  const p2 = protocols[1] || 'aes67';
  const ch1 = p1 === 'avb' ? 16 : p1 === 'vban' ? 8 : 12;
  const ch2 = p2 === 'webrtc' ? 2 : 12;
  const n1In = makeDeviceIoNode(0, 'pair-in-1', 0, 0, { protocol: p1, isOutput: false, channels: ch1 });
  const n2In = makeDeviceIoNode(1, 'pair-in-2', 0, 0, { protocol: p2, isOutput: false, channels: ch2 });
  const nRouter = makeRouterNode(2, 'pair-rtr', 0, 0, 16, 16, true);
  const n1Out = makeDeviceIoNode(3, 'pair-out-1', 0, 0, { protocol: p1, isOutput: true, channels: ch1 });
  const n2Out = makeDeviceIoNode(4, 'pair-out-2', 0, 0, { protocol: p2, isOutput: true, channels: ch2 });

  const res = layoutDagColumns([
    [{ node: n1In, gapY: 64 }, { node: n2In }],
    [{ node: nRouter }],
    [{ node: n1Out, gapY: 64 }, { node: n2Out }]
  ], { originX: 72, originY: 72, colGap: 120, rowGap: 64 });

  return makeBaseHostState({
    mode: 'graph', patchbay: true, patchbayGraphReady: true,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'pair-in-1', fromRole: 'main', to: 2, toKey: 'pair-rtr', toRole: 'main', isBundle: true, channelCount: ch1, bundleWidth: ch1 },
      { from: 1, fromKey: 'pair-in-2', fromRole: 'main', to: 2, toKey: 'pair-rtr', toRole: 'main', isBundle: true, channelCount: ch2, bundleWidth: ch2 },
      { from: 2, fromKey: 'pair-rtr', fromRole: 'main', to: 3, toKey: 'pair-out-1', toRole: 'main', isBundle: true, channelCount: ch1, bundleWidth: ch1 },
      { from: 2, fromKey: 'pair-rtr', fromRole: 'main', to: 4, toKey: 'pair-out-2', toRole: 'main', isBundle: true, channelCount: ch2, bundleWidth: ch2 }
    ]
  });
}

export function makeMicInputScenarioState() {
  const nIn = makeChloeInputNode(0, 'mic-chloe', 0, 0, 4, 1);
  const nMic = makeMicInputNode(1, '310', 0, 0);
  const nMeris = makeMerisNode(2, '60', 0, 0);
  const nOut = makeChloeOutputNode(3, 'mic-out', 0, 0, 4);

  const res = layoutDagColumns([
    [{ node: nIn, gapY: 64 }, { node: nMic }],
    [{ node: nMeris }],
    [{ node: nOut }]
  ], { originX: 72, originY: 72, colGap: 108, rowGap: 64 });

  return makeBaseHostState({
    mode: 'graph', inputChannels: 4, outputChannels: 4,
    graphNodes: res.nodes,
    micInputRealtime: [{ index: 1, nodeKey: '310', rmsDbfs: -22.4, peakDbfs: -18.2, clipped: false, active: true }],
    graphWires: [
      { from: 0, fromKey: 'mic-chloe', fromRole: 'main', to: 2, toKey: '60', toRole: 'main', isBundle: true, channelCount: 4 },
      { from: 1, fromKey: '310', fromRole: 'main', to: 2, toKey: '60', toRole: 'sidechain', isBundle: false, channelCount: 1 },
      { from: 2, fromKey: '60', fromRole: 'main', to: 3, toKey: 'mic-out', toRole: 'main', isBundle: true, channelCount: 4 }
    ]
  });
}

export function makeMerisInGraphScenarioState() {
  return makeMicInputScenarioState();
}

export function makeStripScenarioState({ stripMode = 'multiChannel', themeMode = 'light', soloMutePolarity = false } = {}) {
  const channels = Array.from({ length: 8 }, (_, i) => ({
    index: i,
    name: ROLES_16[i],
    gainDb: i === 2 ? 1.5 : i === 3 ? -3.0 : i === 4 ? -1.8 : 0.0,
    peak: 0.44 + ((i * 19) % 42) / 100,
    selected: i < 2,
    soloed: soloMutePolarity ? (i === 0 || i === 1) : (i === 0),
    muted: soloMutePolarity ? (i === 5 || i === 7) : (i === 7),
    polarityInverted: soloMutePolarity ? (i === 2 || i === 3) : (i === 3)
  }));
  return makeBaseHostState({
    mode: 'strip',
    stripMode,
    themeMode,
    darkPalette: 'graphite',
    channels
  });
}

export function makeDarkRoomState({
  repairOpen = true,
  repairToken = '0123456789abcdef0123456789abcdef',
  activeTab = 'graph'
} = {}) {
  const sha = 'a'.repeat(64);
  const pts = [{ seconds: 0, db: 0 }, { seconds: 4.5, db: -3.5 }, { seconds: 10, db: 0 }];
  const waveform = Array.from({ length: 160 }, (_, i) => Math.sin(i * 0.18) * 0.78 * (0.6 + 0.4 * Math.cos(i * 0.05)));

  const fSrc = makeFileSourceNode(0, '500', 4, 'Dialogue_Boom_4ch.wav');
  const fEq = makePluginNode(1, '520', 0, 0, 'FabFilter Pro-Q 4', 4, [
    { id: 'p_freq', parameterId: 1, name: 'Cutoff Freq', writable: true, modulatable: false, kind: 'continuous', value: 0.42, defaultValue: 0.5, text: '1.12 kHz' },
    { id: 'p_gain', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: false, kind: 'continuous', value: 0.65, defaultValue: 0.5, text: '+3.0 dB' }
  ]);
  const fPlay = makePlaybackNode(2, '600', 4);
  const fMon = makeMonitorBusNode(3, '700', 12);

  const fgLayout = layoutDagColumns([
    [{ node: fSrc }],
    [{ node: fEq }],
    [{ node: fPlay, gapY: 64 }, { node: fMon }]
  ], { originX: 60, originY: 60, colGap: 96, rowGap: 64 });

  const rIn = makeChloeInputNode(0, 'r-in', 0, 0, 4, 1, 'Dialogue_Boom_4ch.wav');
  const rEq = makePluginNode(1, 'r-eq', 0, 0, 'FabFilter Pro-Q 4', 4, [
    { id: 'p_freq', parameterId: 1, name: 'Cutoff Freq', writable: true, modulatable: false, kind: 'continuous', value: 0.44, defaultValue: 0.5, text: '1.12 kHz' },
    { id: 'p_gain', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: false, kind: 'continuous', value: 0.62, defaultValue: 0.5, text: '+2.4 dB' }
  ]);
  const rOut = makeChloeOutputNode(2, 'r-out', 0, 0, 4);
  const repLayout = layoutDagColumns([
    [{ node: rIn }], [{ node: rEq }], [{ node: rOut }]
  ], { originX: 40, originY: 36, colGap: 96, rowGap: 64 });

  return makeBaseHostState({
    mode: activeTab,
    themeMode: 'dark',
    darkPalette: 'carbon',
    inputChannels: 4,
    outputChannels: 4,
    insertChannels: 4,
    graphNodes: fgLayout.nodes,
    graphWires: [
      { from: 0, fromKey: '500', fromRole: 'main', to: 1, toKey: '520', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
      { from: 1, fromKey: '520', fromRole: 'main', to: 2, toKey: '600', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
      { from: 1, fromKey: '520', fromRole: 'main', to: 3, toKey: '700', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
    ],
    fileGraph: {
      active: true,
      projectId: 'proj-darkroom-1',
      name: 'Film Mix — Reel 03',
      loading: false,
      exporting: false,
      busy: false,
      player: { playing: true, positionSeconds: 2.4, positionFrames: 115200, totalFrames: 480000, sampleRate: 48000 },
      audition: { index: 0, key: '500', historyId: 'hist-500', name: 'Dialogue_Boom_4ch.wav', ready: true, lengthSeconds: 10, waveform },
      analysisTargets: [
        {
          index: 0, key: '500', historyId: 'hist-500', name: 'Dialogue_Boom_4ch.wav',
          channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
          cached: true, ready: true, playable: true, analysisReady: true,
          cacheIdentity: 'wf-darkroom-500', playbackIdentity: 'wf-darkroom-500'
        },
        {
          index: 2, key: '600', historyId: 'hist-600', name: 'Playback',
          channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
          cached: true, ready: true, playable: true, analysisReady: true,
          cacheIdentity: 'wf-darkroom-600', playbackIdentity: 'wf-darkroom-600'
        }
      ],
      sources: [
        {
          index: 0, key: '500', historyId: 'hist-500', name: 'Dialogue_Boom_4ch.wav',
          sourceGeneration: '1', sourceReady: true, loading: false, gainDb: 0, channels: 4,
          solos: [false, false, false, false], mutes: [false, false, false, false], levels: [0.58, 0.62, 0.44, 0.39],
          source: {
            path: '/Studio/Reel03/Dialogue_Boom_4ch.wav', sha256: sha, channels: 4, sampleRate: 48000, frames: 480000, adm: false,
            tracks: [{ channel: 0, label: 'Boom L' }, { channel: 1, label: 'Boom R' }, { channel: 2, label: 'Lav 1' }, { channel: 3, label: 'Lav 2' }]
          },
          playback: { playing: true, waveformIdentity: 'wf-darkroom-500', waveDataset: { frames: '480000', token: 'd'.repeat(32) }, volumeAutomation: { enabled: true, points: pts } }
        }
      ],
      playbackNodes: [
        {
          index: 2, key: '600', historyId: 'hist-600', name: 'Playback',
          channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
          cached: true, ready: true, playable: true, analysisReady: true, outputLayout: '5.1',
          cacheIdentity: 'wf-darkroom-600', playbackIdentity: 'wf-darkroom-600',
          levels: [0.61, 0.57, 0.44, 0.38],
          volumeAutomation: { enabled: true, points: pts }
        }
      ],
      monitorNodes: [
        {
          index: 3, key: '700', historyId: 'hist-700',
          rawChannels: 12, inputChannels: 12, outputChannels: 12,
          listeningLayoutId: 'atmos-7.1.4', listeningChannels: 12,
          deviceId: 'dev-a', gainDb: -2.0,
          mutes: Array(12).fill(false), solos: Array(12).fill(false),
          physicalMap: Array.from({ length: 12 }, (_, i) => i),
          meterMode: 'bars', meters: [0.55, 0.58, 0.42, 0.28, 0.35, 0.37, 0.25, 0.26, 0.18, 0.20, 0.15, 0.16],
          listeningLayouts: SPATIAL_LAYOUTS,
          inputLayouts: [{ id: 'source-roles', name: 'Source Roles', channels: 12, roles: ROLES_16.slice(0, 12) }],
          outputDevices: [
            { id: 'dev-a', name: 'Apogee Symphony Desktop', outputChannels: 16 },
            { id: 'dev-b', name: 'StageBox A (Milan)', outputChannels: 32 }
          ],
          bufferChoices: [128, 256, 512, 1024], bufferFrames: 256
        }
      ],
      repairs: [
        {
          id: 'rep-reel03-1', historyId: 'hist-500', sha256: sha, open: repairOpen, busy: false,
          firstFrame: '24000', endFrame: '345600', viewFirst: '0', viewEnd: '480000',
          channels: [0, 1], lowHz: 80, highHz: 14000, trackHeight: 220, columns: 1,
          displayZoom: 1, displayBlend: 0.42, displayFloor: -100, displayCeiling: -8,
          inputRevision: '1', activeStepId: 'step-eq-1',
          input: { frames: 480000, sha256: sha },
          renderHistory: [
            { id: 'original', label: 'Original', parentId: '', sha256: sha },
            { id: 'step-eq-1', label: 'FabFilter Pro-Q 4 (Clean)', parentId: 'original', sha256: 'b'.repeat(64) },
            { id: 'step-gain-1', label: 'Clip Gain Trim (-1.5 dB)', parentId: 'step-eq-1', sha256: 'c'.repeat(64) }
          ],
          playback: { playing: false, positionSeconds: 2.4, loopEnabled: false },
          analysis: { ready: true, progress: 1 },
          packet: repairOpen
            ? { token: repairToken, channels: [0, 1], firstFrame: '24000', endFrame: '345600', bins: 512, columns: 256, rows: 128, minDb: -110, maxDb: 0 }
            : null,
          cache: { totalBytes: 24576000, reclaimableBytes: 8192000, reclaimableCount: 2, items: [] },
          replace: { eligible: true, code: 'READY', matchesDisk: false, inFlight: false, affectedSourceCount: 1, replacedStepId: '' },
          graph: {
            graphLifetime: 'rep-lt-1', graphTopology: 'rep-topo-1', bindingGeneration: 1, activeInstanceId: 1,
            inputChannels: 4, outputChannels: 4, insertChannels: 4,
            graphNodes: repLayout.nodes,
            graphWires: [
              { from: 0, fromKey: 'r-in', fromRole: 'main', to: 1, toKey: 'r-eq', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
              { from: 1, fromKey: 'r-eq', fromRole: 'main', to: 2, toKey: 'r-out', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
            ],
            graphGroups: []
          }
        }
      ],
      nodes: fgLayout.nodes,
      deviceIo: makeAoipDeviceIo()
    }
  });
}

export function makeDarkRoomFileGraphState() {
  return makeDarkRoomState({ repairOpen: false, activeTab: 'graph' });
}

export function makeDarkRoomPlaybackMonitorState() {
  const sha = 'a'.repeat(64);
  const pts = [{ seconds: 0, db: 0 }, { seconds: 4.5, db: -3.5 }, { seconds: 10, db: 0 }];
  const waveform = Array.from({ length: 160 }, (_, i) => Math.sin(i * 0.18) * 0.78 * (0.6 + 0.4 * Math.cos(i * 0.05)));

  const fSrc = makeFileSourceNode(0, '500', 4, 'Dialogue_Boom_4ch.wav');
  const fPlay = makePlaybackNode(1, '600', 4);
  const fMon = makeMonitorBusNode(2, '700', 12);

  const layout = layoutDagColumns([
    [{ node: fSrc }],
    [{ node: fPlay, gapY: 64 }, { node: fMon }]
  ], { originX: 48, originY: 64, colGap: 96, rowGap: 64 });

  const base = makeDarkRoomState({ repairOpen: false, activeTab: 'graph' });
  base.graphNodes = layout.nodes;
  base.graphWires = [
    { from: 0, fromKey: '500', fromRole: 'main', to: 1, toKey: '600', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 },
    { from: 0, fromKey: '500', fromRole: 'main', to: 2, toKey: '700', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
  ];
  base.fileGraph.nodes = layout.nodes;
  base.fileGraph.player = { playing: true, positionSeconds: 2.4, positionFrames: 115200, totalFrames: 480000, sampleRate: 48000 };
  base.fileGraph.audition = { index: 0, key: '500', historyId: 'hist-500', name: 'Dialogue_Boom_4ch.wav', ready: true, lengthSeconds: 10, waveform };
  base.fileGraph.analysisTargets = [
    {
      index: 0, key: '500', historyId: 'hist-500', name: 'Dialogue_Boom_4ch.wav',
      channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
      cached: true, ready: true, playable: true, analysisReady: true,
      cacheIdentity: 'wf-darkroom-500', playbackIdentity: 'wf-darkroom-500'
    },
    {
      index: 1, key: '600', historyId: 'hist-600', name: 'Playback',
      channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
      cached: true, ready: true, playable: true, analysisReady: true,
      cacheIdentity: 'wf-darkroom-600', playbackIdentity: 'wf-darkroom-600'
    }
  ];
  base.fileGraph.playbackNodes = [
    {
      index: 1, key: '600', historyId: 'hist-600', name: 'Playback',
      channels: 4, sampleRate: 48000, frames: 480000, lengthSeconds: 10,
      cached: true, ready: true, playable: true, analysisReady: true, outputLayout: '5.1',
      cacheIdentity: 'wf-darkroom-600', playbackIdentity: 'wf-darkroom-600',
      levels: [0.61, 0.57, 0.44, 0.38],
      volumeAutomation: { enabled: true, points: pts }
    }
  ];
  base.fileGraph.monitorNodes = [
    {
      index: 2, key: '700', historyId: 'hist-700',
      rawChannels: 12, inputChannels: 12, outputChannels: 12,
      listeningLayoutId: 'atmos-7.1.4', listeningChannels: 12,
      deviceId: 'dev-a', gainDb: -2.0,
      mutes: Array(12).fill(false), solos: Array(12).fill(false),
      physicalMap: Array.from({ length: 12 }, (_, i) => i),
      meterMode: 'bars', meters: [0.55, 0.58, 0.42, 0.28, 0.35, 0.37, 0.25, 0.26, 0.18, 0.20, 0.15, 0.16],
      listeningLayouts: SPATIAL_LAYOUTS,
      inputLayouts: [{ id: 'source-roles', name: 'Source Roles', channels: 12, roles: ROLES_16.slice(0, 12) }],
      outputDevices: [
        { id: 'dev-a', name: 'Apogee Symphony Desktop', outputChannels: 16 },
        { id: 'dev-b', name: 'StageBox A (Milan)', outputChannels: 32 }
      ],
      bufferChoices: [128, 256, 512, 1024], bufferFrames: 256
    }
  ];
  base.fileGraph.sources[0].source.sha256 = sha;
  return base;
}

export function makeFileSourceCardScenarioState() {
  const fSrc = makeFileSourceNode(0, '500', 4, 'Dialogue_Boom_4ch.wav');
  const fPlay = makePlaybackNode(1, '600', 4);
  const layout = layoutDagColumns([[{ node: fSrc }], [{ node: fPlay }]], { originX: 72, originY: 96, colGap: 110 });
  const base = makeDarkRoomPlaybackMonitorState();
  base.graphNodes = layout.nodes;
  base.graphWires = [
    { from: 0, fromKey: '500', fromRole: 'main', to: 1, toKey: '600', toRole: 'main', isBundle: true, channelCount: 4, bundleWidth: 4 }
  ];
  base.fileGraph.nodes = layout.nodes;
  base.fileGraph.monitorNodes = [];
  return base;
}

export function makeMonitorBusCardScenarioState() {
  const fSrc = makeFileSourceNode(0, '500', 12, 'Atmos_Stem_714.wav');
  const fMon = makeMonitorBusNode(1, '700', 12);
  const layout = layoutDagColumns([[{ node: fSrc }], [{ node: fMon }]], { originX: 72, originY: 64, colGap: 110 });
  const base = makeDarkRoomPlaybackMonitorState();
  base.inputChannels = 12;
  base.outputChannels = 12;
  base.graphNodes = layout.nodes;
  base.graphWires = [
    { from: 0, fromKey: '500', fromRole: 'main', to: 1, toKey: '700', toRole: 'main', isBundle: true, channelCount: 12, bundleWidth: 12 }
  ];
  base.fileGraph.nodes = layout.nodes;
  base.fileGraph.sources[0].channels = 12;
  base.fileGraph.sources[0].levels = Array.from({ length: 12 }, (_, i) => 0.45 + 0.25 * Math.sin(i));
  base.fileGraph.playbackNodes = [];
  base.fileGraph.monitorNodes[0].index = 1;
  return base;
}

// ============================================================================
// 8 Additional Node State Variant Scenarios
// ============================================================================

export function makeChloeSpatialMetersScenarioState() {
  const ch = 12;
  const speakerLayout = [
    { channel: 0, azimuth: -30, layer: 0 },
    { channel: 1, azimuth: 30, layer: 0 },
    { channel: 2, azimuth: 0, layer: 0 },
    { channel: 3, azimuth: 0, layer: 3 },
    { channel: 4, azimuth: -110, layer: 0 },
    { channel: 5, azimuth: 110, layer: 0 },
    { channel: 6, azimuth: -145, layer: 0 },
    { channel: 7, azimuth: 145, layer: 0 },
    { channel: 8, azimuth: -45, layer: 1 },
    { channel: 9, azimuth: 45, layer: 1 },
    { channel: 10, azimuth: -135, layer: 1 },
    { channel: 11, azimuth: 135, layer: 1 }
  ];
  const nIn = { ...makeChloeInputNode(0, 'sp-in', 0, 0, ch, 1, 'Atmos 7.1.4 Spatial'), spatialMeters: true };
  const nStk = makeStackNode(1, 'sp-stk', 0, 0, ch);
  const nOut = { ...makeChloeOutputNode(2, 'sp-out', 0, 0, ch), spatialMeters: true };
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nStk }], [{ node: nOut }]], { originX: 64, originY: 72, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph',
    inputChannels: ch,
    outputChannels: ch,
    inputChannelNames: ROLES_16.slice(0, ch),
    outputChannelNames: ROLES_16.slice(0, ch),
    inputLayoutName: '7.1.4 Atmos',
    outputLayoutName: '7.1.4 Atmos',
    inputLayoutSource: 'daw',
    outputLayoutSource: 'daw',
    inputSpeakerLayout: speakerLayout,
    outputSpeakerLayout: speakerLayout,
    inputLevels: Array.from({ length: ch }, (_, i) => 0.42 + 0.28 * Math.abs(Math.sin(i * 0.65))),
    outputLevels: Array.from({ length: ch }, (_, i) => 0.40 + 0.26 * Math.abs(Math.cos(i * 0.55))),
    inputMeters: Array.from({ length: ch }, (_, i) => 0.42 + 0.28 * Math.abs(Math.sin(i * 0.65))),
    outputMeters: Array.from({ length: ch }, (_, i) => 0.40 + 0.26 * Math.abs(Math.cos(i * 0.55))),
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'sp-in', fromRole: 'main', to: 1, toKey: 'sp-stk', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'sp-stk', fromRole: 'main', to: 2, toKey: 'sp-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makePluginCollapsedBypassedScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'pcb-in', 0, 0, ch, 1);
  const nPlugBypass = makePluginNode(1, 'pcb-byp', 0, 0, 'SSL Native Bus Comp 2', ch, [], { collapsed: true, bypassed: true });
  const nPlugOpen = makePluginNode(2, 'pcb-open', 0, 0, 'FabFilter Pro-Q 4', ch);
  const nOut = makeChloeOutputNode(3, 'pcb-out', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nPlugBypass }], [{ node: nPlugOpen }], [{ node: nOut }]], { originX: 64, originY: 88, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'pcb-in', fromRole: 'main', to: 1, toKey: 'pcb-byp', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'pcb-byp', fromRole: 'main', to: 2, toKey: 'pcb-open', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'pcb-open', fromRole: 'main', to: 3, toKey: 'pcb-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeIrLoaderSingleFileScenarioState() {
  return makeIrLoaderScenarioState({ withBank: false, channels: 4, distanceEnabled: false, singleFileMapping: true });
}

export function makeLfoMultiWaveformScenarioState() {
  const ch = 2;
  const nIn = makeChloeInputNode(0, 'lfow-in', 0, 0, ch, 1);
  const nEq = makePluginNode(1, 'lfow-eq', 0, 0, 'FabFilter Pro-Q 4', ch, [
    { id: 'p_cut', parameterId: 1, name: 'Cutoff Freq', writable: true, modulatable: true, kind: 'continuous', value: 0.45, defaultValue: 0.5, text: '1.12 kHz' },
    { id: 'p_gain', parameterId: 2, name: 'Band 1 Gain', writable: true, modulatable: true, kind: 'continuous', value: 0.64, defaultValue: 0.5, text: '+2.8 dB' },
    { id: 'p_q', parameterId: 3, name: 'Band 1 Q', writable: true, modulatable: true, kind: 'continuous', value: 0.34, defaultValue: 0.3, text: '1.50' },
    { id: 'p_out', parameterId: 4, name: 'Output Level', writable: true, modulatable: true, kind: 'continuous', value: 0.50, defaultValue: 0.5, text: '0.0 dB' }
  ]);
  const nLfoSine = makeLfoNode(2, 'lfow-1', 0, 0, { wave: 'sine', sync: true, beats: 0.5, depth: 0.42, phase: 0.25, smoothMs: 12 });
  const nLfoSq = makeLfoNode(3, 'lfow-2', 0, 0, { wave: 'square', sync: true, beats: 1.0, depth: 0.58, phase: 0.0, smoothMs: 0 });
  const nLfoUp = makeLfoNode(4, 'lfow-3', 0, 0, { wave: 'up', sync: true, beats: 0.25, depth: 0.50, phase: 0.0, smoothMs: 18 });
  const nLfoFree = makeLfoNode(5, 'lfow-4', 0, 0, { wave: 'triangle', sync: false, rateHz: 2.8, depth: 0.38, phase: 0.5, smoothMs: 32 });
  const nOut = makeChloeOutputNode(6, 'lfow-out', 0, 0, ch);
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nEq }],
    [{ node: nLfoSine, gapY: 64 }, { node: nLfoSq, gapY: 64 }, { node: nLfoUp, gapY: 64 }, { node: nLfoFree }],
    [{ node: nOut }]
  ], { originX: 64, originY: 64, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'lfow-in', fromRole: 'main', to: 1, toKey: 'lfow-eq', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'lfow-eq', fromRole: 'main', to: 6, toKey: 'lfow-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ],
    graphModulations: [
      { source: 2, sourceKey: 'lfow-1', target: 1, targetKey: 'lfow-eq', id: 'p_cut', layout: 'layout-v1', base: 0.45, depth: 0.42 },
      { source: 3, sourceKey: 'lfow-2', target: 1, targetKey: 'lfow-eq', id: 'p_gain', layout: 'layout-v1', base: 0.64, depth: 0.58 },
      { source: 4, sourceKey: 'lfow-3', target: 1, targetKey: 'lfow-eq', id: 'p_q', layout: 'layout-v1', base: 0.34, depth: 0.50 },
      { source: 5, sourceKey: 'lfow-4', target: 1, targetKey: 'lfow-eq', id: 'p_out', layout: 'layout-v1', base: 0.50, depth: 0.38 }
    ]
  });
}

export function makeStackStatesScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'stks-in', 0, 0, ch, 1);
  const nEmpty = makeStackNode(1, 'stks-empty', 0, 0, ch, { empty: true, title: 'Stack (Empty)' });
  const nBypassSolo = makeStackNode(2, 'stks-byp', 0, 0, ch, { bypassSecondRow: true, title: 'Stack (Solo / Bypass)' });
  const nOut = makeChloeOutputNode(3, 'stks-out', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nEmpty }], [{ node: nBypassSolo }], [{ node: nOut }]], { originX: 64, originY: 88, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'stks-in', fromRole: 'main', to: 1, toKey: 'stks-empty', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'stks-empty', fromRole: 'main', to: 2, toKey: 'stks-byp', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'stks-byp', fromRole: 'main', to: 3, toKey: 'stks-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeAlign714ScenarioState() {
  const ch = 12;
  const nIn = makeChloeInputNode(0, 'aln12-in', 0, 0, ch, 1, 'Atmos 7.1.4 Master');
  const nAlign = makeAlignNode(1, 'aln12', 0, 0, ch);
  nAlign.channelInferredFormatName = '7.1.4 Atmos';
  const nOut = makeChloeOutputNode(2, 'aln12-out', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nAlign }], [{ node: nOut }]], { originX: 64, originY: 72, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    inputChannelNames: ROLES_16.slice(0, ch),
    outputChannelNames: ROLES_16.slice(0, ch),
    inputLayoutName: '7.1.4 Atmos',
    outputLayoutName: '7.1.4 Atmos',
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'aln12-in', fromRole: 'main', to: 1, toKey: 'aln12', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'aln12', fromRole: 'main', to: 2, toKey: 'aln12-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeLevelMeterCompactScenarioState() {
  const ch = 2;
  const nIn = makeChloeInputNode(0, 'lmc-in', 0, 0, ch, 1);
  const nFan = makeFanoutNode(1, 'lmc-fan', 0, 0);
  const nLmCompact = makeLevelMeterNode(2, 'lmc-bars', 0, 0, ch, { mode: 'rms', targetLevelEnabled: false });
  nLmCompact.levelMeter.compact = true;
  nLmCompact.levelMeter.loudnessEnabled = false;
  const nLmFull = makeLevelMeterNode(3, 'lmc-full', 0, 0, 8, { mode: 'peak', targetLevelEnabled: true, targetLevelDb: -14.0, targetToleranceDb: 1.5 });
  const res = layoutDagColumns([
    [{ node: nIn }],
    [{ node: nFan }],
    [{ node: nLmCompact, gapY: 64 }, { node: nLmFull }]
  ], { originX: 64, originY: 64, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'lmc-in', fromRole: 'main', to: 1, toKey: 'lmc-fan', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'lmc-fan', fromRole: 'main', to: 2, toKey: 'lmc-bars', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'lmc-fan', fromRole: 'main', to: 3, toKey: 'lmc-full', toRole: 'main', isBundle: true, channelCount: 8, bundleWidth: 8 }
    ]
  });
}

export function makeRouterCompactCardScenarioState() {
  const ch = 4;
  const nIn = makeChloeInputNode(0, 'rcmp-in', 0, 0, ch, 1);
  const nRouterCompact = makeRouterNode(1, 'rcmp-rtr', 0, 0, ch, ch, false, [
    { input: 0, output: 1 }, { input: 1, output: 0 }, { input: 2, output: 2 }, { input: 3, output: 3 }
  ]);
  const nRouterMatrix = makeRouterNode(2, 'rcmp-mtx', 0, 0, ch, ch, true, [
    { input: 0, output: 1 }, { input: 1, output: 0 }, { input: 2, output: 2 }, { input: 3, output: 3 }
  ]);
  const nOut = makeChloeOutputNode(3, 'rcmp-out', 0, 0, ch);
  const res = layoutDagColumns([[{ node: nIn }], [{ node: nRouterCompact }], [{ node: nRouterMatrix }], [{ node: nOut, offsetY: 160 }]], { originX: 64, originY: 88, colGap: 96, rowGap: 64 });
  return makeBaseHostState({
    mode: 'graph', inputChannels: ch, outputChannels: ch,
    graphNodes: res.nodes,
    graphWires: [
      { from: 0, fromKey: 'rcmp-in', fromRole: 'main', to: 1, toKey: 'rcmp-rtr', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 1, fromKey: 'rcmp-rtr', fromRole: 'main', to: 2, toKey: 'rcmp-mtx', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch },
      { from: 2, fromKey: 'rcmp-mtx', fromRole: 'main', to: 3, toKey: 'rcmp-out', toRole: 'main', isBundle: true, channelCount: ch, bundleWidth: ch }
    ]
  });
}

export function makeFileBrowserState() {
  const curDir = '/Users/studio/Chlora/IR Banks/Acoustics';
  return {
    visible: true,
    serial: 1,
    mode: 'open',
    paletteRole: 'irLoader',
    title: 'Load IR WAV / Bank',
    confirmLabel: 'Import',
    currentDir: curDir,
    pathText: curDir,
    canBack: true,
    multipleSelection: true,
    allowImportCopies: true,
    locations: [
      { name: 'Desktop', path: '/Users/studio/Desktop', iconKind: 'folder', exists: true },
      { name: 'Documents', path: '/Users/studio/Documents', iconKind: 'folder', exists: true },
      { name: 'Music', path: '/Users/studio/Music', iconKind: 'folder', exists: true }
    ],
    quickAccess: [
      { name: 'Konzerthaus', path: '/Users/studio/Chlora/IR Banks/Acoustics', exists: true, removable: true },
      { name: 'Plate Collection', path: '/Users/studio/Chlora/IR Banks/Plates', exists: true, removable: true }
    ],
    ancestors: [
      { name: 'studio', path: '/Users/studio', depth: 0 },
      { name: 'Chlora', path: '/Users/studio/Chlora', depth: 1 },
      { name: 'IR Banks', path: '/Users/studio/Chlora/IR Banks', depth: 2 },
      { name: 'Acoustics', path: curDir, depth: 3, isCurrent: true }
    ],
    entries: [
      {
        name: 'Konzerthaus_Main_7.1.4_48k.wav',
        path: `${curDir}/Konzerthaus_Main_7.1.4_48k.wav`,
        isDirectory: false, iconKind: 'audio',
        sizeBytes: 18432000, sizeText: '18.4 MB', modifiedMs: 1765200000000, modifiedText: 'Dec 09', selectable: true
      },
      {
        name: 'Konzerthaus_Gallery_4ch.wav',
        path: `${curDir}/Konzerthaus_Gallery_4ch.wav`,
        isDirectory: false, iconKind: 'audio',
        sizeBytes: 6144000, sizeText: '6.1 MB', modifiedMs: 1765100000000, modifiedText: 'Dec 08', selectable: true
      },
      {
        name: 'Stage_Nearfield_L.wav',
        path: `${curDir}/Stage_Nearfield_L.wav`,
        isDirectory: false, iconKind: 'audio',
        sizeBytes: 1536000, sizeText: '1.5 MB', modifiedMs: 1765000000000, modifiedText: 'Dec 07', selectable: true
      },
      {
        name: 'Stage_Nearfield_R.wav',
        path: `${curDir}/Stage_Nearfield_R.wav`,
        isDirectory: false, iconKind: 'audio',
        sizeBytes: 1536000, sizeText: '1.5 MB', modifiedMs: 1765000000000, modifiedText: 'Dec 07', selectable: true
      }
    ],
    selectedPaths: [`${curDir}/Konzerthaus_Main_7.1.4_48k.wav`]
  };
}

// ============================================================================
// Synthetic Binary Frame Generators (Exact Production Codec Match)
// ============================================================================

export function makeLevelMeterFrame({ sequence = 1n, globalFlags = 0, nodes = [] } = {}) {
  const recBuffers = [];
  for (const rec of nodes) {
    const channels = Math.max(1, Math.min(128, Number(rec.channels) || 4));
    const hasRms = rec.hasRms !== false;
    const floatCount = channels * (hasRms ? 2 : 1);
    const padBytes = (floatCount & 1) !== 0 ? 4 : 0;
    const recLen = 16 + floatCount * 4 + padBytes;
    const rb = Buffer.alloc(recLen);
    let keyVal = 0n;
    try { keyVal = BigInt(String(rec.nodeKey || '0').replace(/\D+/g, '') || '0'); } catch (_) { keyVal = 0n; }
    rb.writeBigUInt64LE(keyVal, 0);
    rb.writeUInt32LE(Number(rec.nodeKind || 13) >>> 0, 8);
    rb.writeUInt16LE(channels, 12);
    rb.writeUInt16LE(hasRms ? 1 : 0, 14);
    for (let i = 0; i < channels; ++i) {
      const lv = Array.isArray(rec.levels) && rec.levels[i] != null ? Number(rec.levels[i]) : (0.38 + 0.34 * Math.abs(Math.sin(i * 0.75 + 0.4)));
      rb.writeFloatLE(lv, 16 + i * 4);
      if (hasRms) {
        const rv = Array.isArray(rec.rmsLevels) && rec.rmsLevels[i] != null ? Number(rec.rmsLevels[i]) : lv * 0.72;
        rb.writeFloatLE(rv, 16 + (channels + i) * 4);
      }
    }
    recBuffers.push(rb);
  }
  const totalLen = 24 + recBuffers.reduce((s, b) => s + b.length, 0);
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x52544D4E, 0); // "NMTR"
  out.writeUInt32LE(1, 4);
  out.writeBigUInt64LE(BigInt(sequence), 8);
  out.writeUInt32LE(globalFlags >>> 0, 16);
  out.writeUInt32LE(nodes.length >>> 0, 20);
  let off = 24;
  for (const rb of recBuffers) { rb.copy(out, off); off += rb.length; }
  return out;
}

export function makeLevelMeterJsonStats(nodeKey = '70', channels = 8) {
  return makeLevelMeterRealtimePayload(nodeKey, 2, channels)[0];
}

export function makeNebulaFrame({ sequence = 1n, channels = 6, sampleRate = 48000, particleCount = 192, detailed = false } = {}) {
  const correlationCount = (channels * (channels - 1)) / 2;
  const phasePairs = [];
  for (let i = 0; i + 1 < channels; i += 2) {
    phasePairs.push({ a: i, b: i + 1, valid: 1, corr: 0.78 - i * 0.08 });
  }
  phasePairs.push({ a: 0xFFFFFFFF, b: 0xFFFFFFFF, valid: 1, corr: 0.72 });
  const phaseCount = phasePairs.length;

  const isDetailed = !!detailed;
  const detailCount = isDetailed ? 5 : 0;
  const detailPoints = isDetailed ? 36 : 0;
  const pktHeader = 32;
  const frmHeader = isDetailed ? 104 : 96; // NBL6 : NBL5
  const stride = 36;
  const detailBytes = isDetailed ? detailCount * (8 + detailPoints * stride) : 0;
  const totalBytes = pktHeader + frmHeader + particleCount * stride + (phaseCount + correlationCount) * 16 + detailBytes;
  const buf = Buffer.alloc(totalBytes);

  buf.writeUInt32LE(isDetailed ? 0x364c424e : 0x354c424e, 0); // "NBL6" / "NBL5"
  buf.writeUInt32LE(isDetailed ? 6 : 5, 4);
  buf.writeUInt32LE(32, 8);
  buf.writeUInt32LE(frmHeader, 12);
  buf.writeUInt32LE(1, 16);
  buf.writeUInt32LE(0, 20);
  buf.writeUInt32LE(0, 24);
  buf.writeUInt32LE(0, 28);

  const at = 32;
  buf.writeBigUInt64LE(BigInt(sequence), at + 0);
  buf.writeBigUInt64LE(BigInt(48000), at + 8);
  buf.writeDoubleLE(sampleRate, at + 16);
  buf.writeDoubleLE(0.016, at + 24);
  buf.writeUInt32LE(1, at + 32);
  buf.writeUInt32LE(channels, at + 36);
  buf.writeUInt32LE(1, at + 40); // mapped
  buf.writeUInt32LE(particleCount, at + 44);
  buf.writeUInt32LE(phaseCount, at + 48);
  buf.writeUInt32LE(0, at + 52);
  buf.writeUInt32LE(0, at + 56);
  buf.writeUInt32LE(0, at + 60);
  buf.writeDoubleLE(1.2, at + 64);
  buf.writeDoubleLE(0.05, at + 72);
  buf.writeUInt32LE(correlationCount, at + 80);
  buf.writeUInt32LE(0, at + 84);
  buf.writeBigUInt64LE(BigInt(48000), at + 88);
  if (isDetailed) {
    buf.writeUInt32LE(detailCount, at + 96);
    buf.writeUInt32LE(0, at + 100);
  }

  let off = at + frmHeader;
  const writeParticle = (p, groupPhase = 0) => {
    const theta = (p / Math.max(1, particleCount)) * Math.PI * 2 + groupPhase;
    const elev = Math.sin(p * 0.37 + groupPhase) * 0.48;
    const rad = 0.25 + 0.52 * ((p % 11) / 11);
    const x = Math.max(-0.98, Math.min(0.98, Math.cos(theta) * Math.cos(elev) * rad));
    const y = Math.max(-0.98, Math.min(0.98, Math.sin(theta) * Math.cos(elev) * rad));
    const z = Math.max(-0.98, Math.min(0.98, Math.sin(elev) * rad));
    const hz = 120 * Math.pow(80, (p % 32) / 32);
    const db = -32 + 22 * ((p % 7) / 7);
    const v = 0.38 + 0.58 * ((p % 9) / 9);
    const qx = Math.cos(theta) * 0.35;
    const qy = Math.sin(theta) * 0.35;
    const qz = 0.12;
    buf.writeFloatLE(x, off + 0);
    buf.writeFloatLE(y, off + 4);
    buf.writeFloatLE(z, off + 8);
    buf.writeFloatLE(hz, off + 12);
    buf.writeFloatLE(db, off + 16);
    buf.writeFloatLE(v, off + 20);
    buf.writeFloatLE(qx, off + 24);
    buf.writeFloatLE(qy, off + 28);
    buf.writeFloatLE(qz, off + 32);
    off += stride;
  };
  for (let p = 0; p < particleCount; ++p) writeParticle(p, 0);

  for (const pp of phasePairs) {
    buf.writeUInt32LE(pp.a >>> 0, off + 0);
    buf.writeUInt32LE(pp.b >>> 0, off + 4);
    buf.writeUInt32LE(pp.valid >>> 0, off + 8);
    buf.writeFloatLE(pp.corr, off + 12);
    off += 16;
  }

  for (let a = 0; a < channels; ++a) {
    for (let b = a + 1; b < channels; ++b) {
      buf.writeUInt32LE(a, off + 0);
      buf.writeUInt32LE(b, off + 4);
      buf.writeUInt32LE(1, off + 8);
      buf.writeFloatLE(Math.max(-0.8, Math.min(0.92, 0.72 - (b - a) * 0.18)), off + 12);
      off += 16;
    }
  }
  if (isDetailed) {
    for (let g = 0; g < detailCount; ++g) {
      buf.writeUInt32LE(g, off + 0);
      buf.writeUInt32LE(detailPoints, off + 4);
      off += 8;
      for (let pd = 0; pd < detailPoints; ++pd) {
        writeParticle(pd * 5 + g, g * 0.55);
      }
    }
  }
  return buf;
}

export function makeNebulaDetailedFrame(opts = {}) {
  return makeNebulaFrame({ ...opts, detailed: true });
}

export function makeSpectrogramFrame({
  sequenceLow = 1,
  sequenceHigh = 0,
  channels = 8,
  sampleRate = 48000,
  lfeChannel = 4
} = {}) {
  const POINT_COUNT = 2048;
  const PACKET_BYTES = 64 + POINT_COUNT * 16 + 64;
  const buf = Buffer.alloc(PACKET_BYTES);
  const flags = 1 | 2 | 4 | 8 | 16 | 64 | 128 | ((lfeChannel & 255) << 8);

  buf.writeUInt32LE(0x53475031, 0); // "SGP1"
  buf.writeUInt32LE(4, 4);
  buf.writeUInt32LE(POINT_COUNT, 8);
  buf.writeUInt32LE(channels >>> 0, 12);
  buf.writeUInt32LE(1, 16);
  buf.writeUInt32LE(flags >>> 0, 20);
  buf.writeUInt32LE(sequenceLow >>> 0, 24);
  buf.writeUInt32LE(sequenceHigh >>> 0, 28);
  buf.writeDoubleLE(sampleRate, 32);
  buf.writeDoubleLE(sampleRate * 0.5, 40);
  buf.writeFloatLE(0.0002, 48);
  buf.writeFloatLE(0.0001, 52);
  buf.writeDoubleLE(2.0, 56);

  const p0 = 64;
  const p1 = p0 + POINT_COUNT * 4;
  const p2 = p1 + POINT_COUNT * 4;
  const p3 = p2 + POINT_COUNT * 4;
  for (let i = 0; i < POINT_COUNT; ++i) {
    const norm = i / (POINT_COUNT - 1);
    const fullDb = -34 - 46 * Math.pow(norm, 0.72) + 8 * Math.sin(norm * 26) + 5 * Math.cos(norm * 58);
    const smoothDb = -36 - 44 * Math.pow(norm, 0.72) + 4 * Math.sin(norm * 14);
    const lfeDb = norm < 0.25 ? (-24 - 30 * (norm / 0.25) + 4 * Math.sin(norm * 32)) : (-96 - 18 * norm);
    const peakDb = fullDb + 4.5;
    buf.writeFloatLE(Math.max(-118, Math.min(-18, fullDb)), p0 + i * 4);
    buf.writeFloatLE(Math.max(-118, Math.min(-18, smoothDb)), p1 + i * 4);
    buf.writeFloatLE(Math.max(-118, Math.min(-18, lfeDb)), p2 + i * 4);
    buf.writeFloatLE(Math.max(-118, Math.min(-18, peakDb)), p3 + i * 4);
  }

  const m = 64 + POINT_COUNT * 16;
  buf.writeFloatLE(-24.5, m + 0);
  buf.writeUInt32LE(1000, m + 4);
  buf.writeUInt32LE(300, m + 8);
  buf.writeUInt32LE(0, m + 16);
  buf.writeFloatLE(-21.8, m + 32);
  buf.writeUInt32LE(1, m + 36);
  buf.writeFloatLE(54.0, m + 40);
  buf.writeFloatLE(-18.4, m + 44);
  buf.writeFloatLE(0.34, m + 56);
  buf.writeFloatLE(0.39, m + 60);
  return buf;
}

/**
 * Wraps individual payloads for `/analyzer-batch/` (host-surface.html:48645-48673).
 * Layout: [0..4]: 0x42415243 ("CRAB"), [4..8]: count, then [status, len, bytes...] * count.
 */
export function makeAnalyzerBatchEnvelope(items = []) {
  let total = 8;
  const resolved = items.map((it) => {
    const rawBuf = it?.buffer ?? it?.payload ?? null;
    const st = Number(it?.status ?? (rawBuf ? 0 : 1));
    const buf = st === 0 && rawBuf ? rawBuf : null;
    total += 8 + (buf ? buf.length : 0);
    return { st, buf };
  });
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x42415243, 0); // "CRAB"
  out.writeUInt32LE(resolved.length >>> 0, 4);
  let off = 8;
  for (const { st, buf } of resolved) {
    const len = buf ? buf.length : 0;
    out.writeUInt32LE(st >>> 0, off);
    out.writeUInt32LE(len >>> 0, off + 4);
    off += 8;
    if (len > 0) {
      buf.copy(out, off);
      off += len;
    }
  }
  return out;
}

export function makeRepairAnalysisPacket({ channels = 2, bins = 512, columns = 256, rows = 128 } = {}) {
  const chCount = Array.isArray(channels) ? channels.length : Math.max(1, Number(channels) || 2);
  const perChannelBytes = bins * 8 + columns * rows;
  const buf = Buffer.alloc(chCount * perChannelBytes);
  let off = 0;
  for (let ch = 0; ch < chCount; ++ch) {
    for (let b = 0; b < bins; ++b) {
      const env = 0.15 + 0.55 * Math.abs(Math.sin(b * 0.045 + ch * 0.8)) * Math.exp(-Math.pow((b - bins * 0.45) / (bins * 0.35), 2));
      buf.writeFloatLE(-env * (0.85 + 0.15 * Math.sin(b * 0.31)), off);
      buf.writeFloatLE(env * (0.85 + 0.15 * Math.cos(b * 0.27)), off + 4);
      off += 8;
    }
    for (let c = 0; c < columns; ++c) {
      for (let r = 0; r < rows; ++r) {
        const normF = r / rows;
        const formants =
          Math.exp(-Math.pow((normF - 0.18) / 0.08, 2)) * 185 +
          Math.exp(-Math.pow((normF - 0.42) / 0.11, 2)) * 145 +
          Math.exp(-Math.pow((normF - 0.72) / 0.14, 2)) * 90;
        const mod = 0.55 + 0.45 * Math.sin(c * 0.08 + ch * 1.1 + normF * 6.0);
        buf[off++] = Math.max(0, Math.min(255, Math.round(formants * mod + (r < 8 ? 35 : 8))));
      }
    }
  }
  return buf;
}
