#!/usr/bin/env node
/**
 * Chlora Full-Offline WebKit UI Renderer & Screenshot Sampler (Wave D+ — 97 Frozen Samples)
 *
 * Reuses:
 *   - ./serve_offline_chlora.mjs     (local static+mock HTTP server & exact __JUCE__ bridge)
 *   - ./offline_chlora_scenarios.mjs (41 clean L->R Snake-bundled DAG scenarios & exact binary decoders)
 *
 * Generates all 97 frozen UI samples across 11 module directories, verifies 0 console/page
 * errors and non-blank pixel variance, and writes .agents/skills/chlora-ui/assets/samples/manifest.json.
 *
 * Usage:
 *   node .agents/skills/chlora-ui/scripts/capture_ui_samples.mjs [--clean] [--only=pattern]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import {
  CHLORA_HOST_UI_DIRS,
  REPO_ROOT,
  createOfflineChloraServer,
  installOfflineJuceBridge
} from './serve_offline_chlora.mjs';

import * as SC from './offline_chlora_scenarios.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLES_ROOT = path.resolve(__dirname, '../assets/samples');

const PLAYWRIGHT_PATH =
  process.env.PLAYWRIGHT_MODULE ||
  path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const { webkit } = createRequire(import.meta.url)(PLAYWRIGHT_PATH);

const MODULE_DIRS = [
  'themes',
  'host-shell',
  'draftroom-graph',
  'draftroom-strip',
  'draftroom-nodes',
  'draftroom-ir-loader',
  'draftroom-analyzers',
  'darkroom',
  'audio-bridge',
  'network-audio',
  'meris'
];

const cliArgs = process.argv.slice(2);
const cleanFlag = cliArgs.includes('--clean');
const onlyArg = (cliArgs.find((a) => a.startsWith('--only=')) || '').split('=')[1] || '';

// ---------------------------------------------------------------------------
// Pure-Node PNG Decoder & Pixel Variance Verification
// ---------------------------------------------------------------------------
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function analyzePngMetrics(filePath) {
  const buf = fs.readFileSync(filePath);
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(pngSig)) {
    throw new Error(`Invalid PNG header: ${filePath}`);
  }
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatChunks = [];
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    return { fileBytes: buf.length, width, height, rgbStdDev: -1, nonBlank: buf.length > 4096 };
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const prev = new Uint8Array(stride);
  const curr = new Uint8Array(stride);
  let count = 0, sumR = 0, sumG = 0, sumB = 0, sumR2 = 0, sumG2 = 0, sumB2 = 0, pos = 0;

  for (let y = 0; y < height; ++y) {
    const filter = raw[pos++];
    for (let i = 0; i < stride; ++i) {
      const x = raw[pos++];
      const a = i >= bpp ? curr[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 0xff;
      else if (filter === 2) v = (x + b) & 0xff;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) v = (x + paethPredictor(a, b, c)) & 0xff;
      curr[i] = v;
    }
    if ((y & 3) === 0) {
      for (let x = 0; x < width; x += 4) {
        const idx = x * bpp;
        const r = curr[idx], g = curr[idx + 1], bl = curr[idx + 2];
        sumR += r; sumG += g; sumB += bl;
        sumR2 += r * r; sumG2 += g * g; sumB2 += bl * bl;
        count++;
      }
    }
    prev.set(curr);
  }
  const meanR = sumR / count, meanG = sumG / count, meanB = sumB / count;
  const varR = Math.max(0, sumR2 / count - meanR * meanR);
  const varG = Math.max(0, sumG2 / count - meanG * meanG);
  const varB = Math.max(0, sumB2 / count - meanB * meanB);
  const rgbStdDev = Math.sqrt((varR + varG + varB) / 3);
  return {
    fileBytes: buf.length,
    width,
    height,
    meanRgb: [Math.round(meanR), Math.round(meanG), Math.round(meanB)],
    rgbStdDev: Number(rgbStdDev.toFixed(2)),
    nonBlank: buf.length > 4096 && rgbStdDev >= 2.0
  };
}

// ---------------------------------------------------------------------------
// Playwright Page Helpers & Universal Stateful IPC Router
// ---------------------------------------------------------------------------
async function createChloraPage(browser, srv, {
  width = 1560,
  height = 920,
  deviceScaleFactor = 2,
  reducedMotion = 'no-preference',
  irChannels = 16,
  irRevision = 'ir-hall-916-v1',
  darkRoomStateRef = null,
  extraOnAction = null
} = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => { pageErrors.push(String((err && err.stack) || err)); });

  let pktSeq = 0;

  await installOfflineJuceBridge(page, {
    onAction: async (channel, payload) => {
      if (!payload || typeof payload !== 'object') return;
      const a = payload.action;

      // 1. IR Loader waveform request (compact card OR ir-detail-* editor)
      if (a === 'requestGraphIRWaveform') {
        const rev = payload.revision || irRevision;
        const baseReply = payload.viewKey
          ? SC.makeIrTimeDetailWaveform({
              revision: rev,
              viewport: payload.viewport || { start: 0, span: 1 },
              totalFrames: 115200,
              durationSeconds: 2.4
            })
          : SC.makeIrWaveformPayload(rev, irChannels);
        const reply = {
          ...baseReply,
          waveform: baseReply,
          nodeKey: payload.nodeKey || '50',
          index: payload.index ?? 0,
          requestId: payload.requestId || '',
          sourceGraphLifetime: payload.sourceGraphLifetime || '',
          revision: rev,
          viewKey: payload.viewKey || ''
        };
        await page.evaluate((r) => {
          window.__pushHostEvent('mcHostIRWaveform', r);
          window.ChloraIrLoaderUI?.receiveWaveform?.(r);
        }, reply);
        return;
      }

      // 2. IR Loader import / channel mapping request
      if (a === 'loadGraphIR' || a === 'editGraphIRChannelMapping' || a === 'requestGraphIRGroupImport' || a === 'loadGraphIRGroup') {
        const reply = SC.makeIrImportReply({
          nodeKey: payload.nodeKey || '50',
          index: payload.index ?? 1,
          requestId: payload.requestId || 'ir-imp-1',
          sourceGraphLifetime: payload.sourceGraphLifetime || ''
        });
        await page.evaluate((r) => {
          window.__pushHostEvent('mcHostIRImport', r);
          window.ChloraIrLoaderUI?.receiveImport?.(r);
        }, reply);
        return;
      }

      // 3. Graph Preset Preview request (host-surface.html:31437 -> :54957 via mcHostSurfaceState!)
      if (a === 'requestGraphPresetPreview' || a === 'previewGraphPreset') {
        const scope = payload.scope || 'ordinary';
        const model = SC.makePresetPreviewModel(payload.presetId || payload.id, scope);
        await page.evaluate(({ m, reqId, sc }) => {
          const base = window.__lastPushedState || { mode: 'graph' };
          const msg = Object.assign({}, base, {
            graphPresetScope: sc,
            graphPresetPreview: Object.assign({}, m, { requestId: reqId || '', scope: sc })
          });
          window.__pushHostEvent('mcHostSurfaceState', msg);
        }, { m: model, reqId: payload.requestId || '', sc: scope });
        return;
      }

      // 4. All Graphs Multi-Band Snapshots request (host-stacked-canvas.js:5589 -> host-surface.html:61323 via mcHostSurfaceState!)
      if (a === 'requestMultiGraphSnapshots') {
        const snapPayload = SC.makeAllGraphsSnapshots(payload.bandIds || null);
        await page.evaluate((sp) => {
          window.__pushHostEvent('mcHostSurfaceState', sp);
        }, snapPayload);
        return;
      }

      // 5. Storage inventory refresh for Settings Storage section (host-storage.js -> window.ChloraStorage.receive)
      if (a === 'storageRefresh') {
        await page.evaluate(() => {
          const reply = {
            storage: {
              root: '/Users/studio/Chlora',
              totalBytes: 428910592,
              projects: [
                {
                  id: 'proj-reel03',
                  name: 'Film Mix — Reel 03',
                  open: true,
                  totalBytes: 284164096,
                  rebuildableCacheBytes: 142082048
                },
                {
                  id: 'proj-atmos',
                  name: 'Atmos 7.1.4 Master',
                  open: false,
                  totalBytes: 144746496,
                  rebuildableCacheBytes: 48248832
                }
              ],
              items: [
                {
                  id: 'c0',
                  projectId: 'proj-reel03',
                  projectIds: ['proj-reel03'],
                  name: 'Film Mix — Reel 03.chlora',
                  category: 'projects',
                  bytes: 4210688,
                  canDelete: false,
                  inUse: true,
                  rebuildable: false
                },
                {
                  id: 'c1',
                  projectId: 'proj-reel03',
                  projectIds: ['proj-reel03'],
                  name: 'Spectral analysis cache (4ch)',
                  category: 'analysis',
                  storageBucket: 'unusedWav',
                  bytes: 137871360,
                  canDelete: true,
                  inUse: false,
                  rebuildable: true
                },
                {
                  id: 'c2',
                  projectId: 'proj-reel03',
                  projectIds: ['proj-reel03'],
                  name: 'DeNoise_Pass01_48k.wav',
                  category: 'renders',
                  storageBucket: 'inUseWav',
                  bytes: 142082048,
                  canDelete: false,
                  inUse: true,
                  rebuildable: false
                },
                {
                  id: 'c3',
                  projectId: 'proj-atmos',
                  projectIds: ['proj-atmos'],
                  name: 'IR convolution cache (9.1.6)',
                  category: 'playback',
                  storageBucket: 'unusedWav',
                  bytes: 48248832,
                  canDelete: true,
                  inUse: false,
                  rebuildable: true
                },
                {
                  id: 'c4',
                  projectId: 'proj-atmos',
                  projectIds: ['proj-atmos'],
                  name: 'Atmos 7.1.4 Master.chlora',
                  category: 'projects',
                  bytes: 96497664,
                  canDelete: true,
                  inUse: false,
                  rebuildable: false
                }
              ]
            }
          };
          window.ChloraStorage?.receive?.(reply);
        });
        return;
      }

      // 5b. DarkRoom FileGraph Playback waveform analysis (host-file-playback.js:918 -> mcHostFilePlaybackAnalysis)
      if (a === 'fileGraphPlaybackOpen' || a === 'fileGraphPlaybackWaveform') {
        const bins = Number(payload.bins) > 0 ? Math.min(2048, Number(payload.bins)) : 512;
        const chList = Array.isArray(payload.channels) && payload.channels.length ? payload.channels : [0, 1, 2, 3];
        const first = payload.first != null ? String(payload.first) : '0';
        const end = payload.end != null ? String(payload.end) : '480000';
        const channels = chList.map((ch) => {
          const min = [];
          const max = [];
          const covered = [];
          for (let i = 0; i < bins; ++i) {
            const t = i / bins;
            const env =
              0.12 +
              0.68 *
                Math.abs(Math.sin(t * 24 + ch * 0.9)) *
                (0.55 + 0.45 * Math.sin(t * 6.283 + ch * 0.5)) *
                Math.exp(-Math.pow((t - 0.52) / 0.42, 2));
            const asym = 0.06 * Math.sin(i * 0.37 + ch);
            min.push(Number((-env + asym).toFixed(4)));
            max.push(Number((env + asym).toFixed(4)));
            covered.push(true);
          }
          return { channel: ch, min, max, covered };
        });
        const reply = {
          editorId: String(payload.editorId || ''),
          generation: String(payload.generation ?? '0'),
          activeInstanceId: String(payload.activeInstanceId || ''),
          bindingGeneration: String(payload.bindingGeneration || ''),
          projectId: String(payload.projectId || ''),
          sourceGraphLifetime: String(payload.sourceGraphLifetime || ''),
          tapHistoryId: String(payload.tapHistoryId || ''),
          nodeKey: String(payload.nodeKey || ''),
          frames: '480000',
          first,
          end,
          coveredEnd: end,
          channelCount: Math.max(4, chList.length),
          bins,
          sampleRate: 48000,
          sourceSha256: 'a'.repeat(64),
          upstreamSignature: 'sig-reel03-v1',
          cacheAudioSha256: 'b'.repeat(64),
          verified: true,
          complete: true,
          channels
        };
        await page.evaluate((r) => {
          window.__pushHostEvent('mcHostFilePlaybackAnalysis', r);
        }, reply);
        return;
      }

      // 6. DarkRoom Repair spectral analysis packet request
      if (a === 'fileGraphRepairAnalysis' && darkRoomStateRef && darkRoomStateRef.current) {
        const token = (++pktSeq).toString(16).padStart(32, '0');
        const chs = Array.isArray(payload.channels) && payload.channels.length ? payload.channels : [0, 1, 2, 3];
        const bins = Number(payload.bins) > 0 ? Number(payload.bins) : 512;
        const columns = Number(payload.columns) > 0 ? Number(payload.columns) : 256;
        const rows = Number(payload.rows) > 0 ? Number(payload.rows) : 128;
        srv.repairPackets.set(token, SC.makeRepairAnalysisPacket({ channels: chs.length, bins, columns, rows }));
        const st = darkRoomStateRef.current;
        if (st.fileGraph && st.fileGraph.repairs && st.fileGraph.repairs[0]) {
          st.fileGraph.repairs[0].open = true;
          st.fileGraph.repairs[0].packet = { ...payload, token, rows, minDb: -110, maxDb: -6 };
        }
        await page.evaluate((nextSt) => {
          window.__pushHostEvent('mcHostState', nextSt);
          window.__pushHostEvent('mcHostSurfaceState', nextSt);
        }, st);
        return;
      }

      if (typeof extraOnAction === 'function') {
        await extraOnAction(channel, payload);
      }
    }
  });

  return { context, page, consoleErrors, pageErrors };
}

async function pushSurfaceState(page, stateObj) {
  const errStack = await page.evaluate((st) => {
    try {
      window.__lastPushedState = st;
      window.__pushHostEvent('mcHostState', st);
      window.__pushHostEvent('mcHostSurfaceState', st);
      return null;
    } catch (err) {
      return err && err.stack ? String(err.stack) : String(err);
    }
  }, stateObj);
  if (errStack) throw new Error('pushSurfaceState error:\n' + errStack);
  await page.waitForTimeout(260);
}

async function pushLevelMeterRealtime(page, baseState, nodeKey = '70', index = null, channels = 8) {
  const rt = SC.makeLevelMeterRealtimePayload(nodeKey, index, channels);
  await pushSurfaceState(page, { ...baseState, levelMeterRealtime: rt });
  await page.evaluate((payload) => {
    window.ChloraLevelMeterUI?.updateRealtime?.(payload);
  }, rt);
}

async function waitForSettle(page, ms = 300) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (ms > 0) await page.waitForTimeout(ms);
}

async function expandFirstVendorGroups(page, count = 2) {
  await page.evaluate((n) => {
    const toggles = Array.from(document.querySelectorAll('#pluginList .plugin-group-label, #pluginList .plugin-group-hd, #pluginList .group-hd, #pluginList button[aria-expanded="false"]'));
    for (let i = 0; i < Math.min(n, toggles.length); ++i) toggles[i].click();
  }, count);
}

/**
 * Smoothly pans the DraftRoom Graph camera via its native #graphStage wheel handler
 * so visible nodes/groups dock cleanly inside a target screen region without overlap.
 */
async function panGraphCameraToBounds(page, { targetLeft = null, targetTop = null } = {}) {
  await page.evaluate(({ tLeft, tTop }) => {
    const stage = document.getElementById('graphStage');
    if (!stage) return;
    const els = Array.from(document.querySelectorAll('#graphCanvas .graph-node:not(.graph-node-exit), #graphCanvas .graph-group-frame'));
    let minL = Infinity, minT = Infinity;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        minL = Math.min(minL, r.left);
        minT = Math.min(minT, r.top);
      }
    }
    if (!Number.isFinite(minL) || !Number.isFinite(minT)) return;
    const dx = tLeft != null ? Math.round(minL - tLeft) : 0;
    const dy = tTop != null ? Math.round(minT - tTop) : 0;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      stage.dispatchEvent(new WheelEvent('wheel', {
        deltaX: dx,
        deltaY: dy,
        deltaMode: 0,
        bubbles: true,
        cancelable: true
      }));
    }
  }, { tLeft: targetLeft, tTop: targetTop });
  await waitForSettle(page, 140);
}

/**
 * Docks the node chain to the left edge via native camera pan, then places the floating
 * editor cleanly in the right half of the viewport with zero overlap.
 */
async function positionFloatingEditorBesideChain(page, editorSelectors, minTop = 86, opts = {}) {
  const { targetChainLeft = 72, minWidth = null, maxWidth = null, maxHeight = null, gapPx = 36 } = opts || {};
  await panGraphCameraToBounds(page, { targetLeft: targetChainLeft });
  await waitForSettle(page, 180);
  await page.evaluate(({ sels, topPx, minW, maxW, maxH, gap }) => {
    let editor = null;
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el && el.getBoundingClientRect().width > 20) { editor = el; break; }
    }
    if (!editor) return;
    const vw = window.innerWidth || 1760;
    if (minW) editor.style.minWidth = minW + 'px';
    if (maxW) { editor.style.width = Math.min(editor.getBoundingClientRect().width || maxW, maxW) + 'px'; }
    if (minW && editor.getBoundingClientRect().width < minW) { editor.style.width = minW + 'px'; }
    if (maxH) { editor.style.height = Math.min(editor.getBoundingClientRect().height || maxH, maxH) + 'px'; }
    const edRect = editor.getBoundingClientRect();
    const nodes = Array.from(document.querySelectorAll('#graphCanvas .graph-node:not(.graph-node-exit)'));
    let chainRight = 0;
    for (const n of nodes) {
      const r = n.getBoundingClientRect();
      if (r.width > 0) chainRight = Math.max(chainRight, r.right);
    }
    const desiredLeft = chainRight > 0 ? Math.round(chainRight + gap) : Math.round(vw - edRect.width - 52);
    const maxLeft = Math.max(40, Math.round(vw - edRect.width - 52));
    editor.style.left = Math.min(desiredLeft, maxLeft) + 'px';
    editor.style.top = Math.max(topPx, Math.round(Math.min(edRect.top, 104))) + 'px';
    editor.style.right = 'auto';
    editor.style.transform = 'none';
  }, { sels: editorSelectors, topPx: minTop, minW: minWidth, maxW: maxWidth, maxH: maxHeight, gap: gapPx });
}

// ---------------------------------------------------------------------------
// Directory Setup & Capture Runner
// ---------------------------------------------------------------------------
function prepareSampleDirs() {
  if (cleanFlag && fs.existsSync(SAMPLES_ROOT)) {
    fs.rmSync(SAMPLES_ROOT, { recursive: true, force: true });
  }
  fs.mkdirSync(SAMPLES_ROOT, { recursive: true });
  for (const dir of MODULE_DIRS) {
    fs.mkdirSync(path.join(SAMPLES_ROOT, dir), { recursive: true });
  }
}

async function runCapture(results, {
  id,
  moduleDir,
  filename,
  title,
  theme = 'light',
  stateDesc = '',
  viewport = { width: 1560, height: 920 },
  fn
}) {
  if (onlyArg) {
    const tokens = onlyArg.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const hay = `${moduleDir}/${filename} ${id} ${title}`.toLowerCase();
    if (!tokens.some((tok) => hay.includes(tok))) return;
  }
  const outPath = path.join(SAMPLES_ROOT, moduleDir, filename);
  const relPath = path.posix.join(moduleDir, filename);
  const t0 = Date.now();
  const { consoleErrors, pageErrors } = await fn(outPath);
  const metrics = analyzePngMetrics(outPath);
  const elapsedMs = Date.now() - t0;

  const ok = consoleErrors.length === 0 && pageErrors.length === 0 && metrics.nonBlank;
  results.push({
    id,
    module: moduleDir,
    path: relPath,
    title,
    theme,
    stateDescription: stateDesc || title,
    viewport,
    elapsedMs,
    ...metrics,
    consoleErrorCount: consoleErrors.length,
    pageErrorCount: pageErrors.length,
    consoleErrors,
    pageErrors,
    ok
  });

  const status = ok ? 'OK  ' : 'FAIL';
  console.log(
    `[${status}] ${relPath.padEnd(50)} ${String(metrics.width + 'x' + metrics.height).padEnd(10)} ` +
    `${(metrics.fileBytes / 1024).toFixed(1).padStart(7)} KB  std=${String(metrics.rgbStdDev).padStart(5)}  ` +
    `err=${consoleErrors.length}/${pageErrors.length}  (${elapsedMs}ms)`
  );
}

// ---------------------------------------------------------------------------
// Complete 91-Sample Frozen Suite
// ---------------------------------------------------------------------------
async function runAll91Samples(browser, srv) {
  const { baseUrl, setFrameHandlers } = srv;
  const results = [];
  let frameSeq = 1;

  function installLiveBinaryHandlers({ meterKey = '70', meterCh = 8, nebulaCh = 6, nebulaDetailed = false, specCh = 8, lfeChannel = 4 } = {}) {
    const makeNeb = () => (nebulaDetailed
      ? SC.makeNebulaDetailedFrame({ sequence: BigInt(++frameSeq), channels: nebulaCh })
      : SC.makeNebulaFrame({ sequence: BigInt(++frameSeq), channels: nebulaCh }));
    setFrameHandlers({
      nodeMeters: () => SC.makeLevelMeterFrame({
        sequence: BigInt(++frameSeq),
        nodes: [{ nodeKey: meterKey, channels: meterCh }]
      }),
      nodeMetersBatch: () => SC.makeLevelMeterFrame({
        sequence: BigInt(++frameSeq),
        nodes: [
          { nodeKey: meterKey, channels: meterCh },
          { nodeKey: '10', channels: 4 },
          { nodeKey: '80', channels: 4 }
        ]
      }),
      nebulaFrame: makeNeb,
      spectrogramFrame: (_pathname, url) => {
        const isLfe = url.searchParams.get('lfe') === '1' || _pathname.includes('96');
        return SC.makeSpectrogramFrame({
          sequenceLow: ++frameSeq,
          sequenceHigh: 0,
          channels: isLfe ? 1 : specCh,
          lfeChannel: isLfe ? 4 : lfeChannel
        });
      },
      analyzerBatch: (_pathname, url) => {
        const q = url.searchParams.get('items') || url.searchParams.get('requests') || '';
        const tokens = q ? q.split(',').filter(Boolean) : ['nebula:90', 'spectrogram:95', 'spectrogram:96'];
        const items = tokens.map((tok) => {
          const lower = tok.toLowerCase();
          if (lower.includes('nebula')) {
            return { status: 0, buffer: makeNeb() };
          }
          const isLfe = lower.includes('lfe') || lower.includes(':96');
          return {
            status: 0,
            buffer: SC.makeSpectrogramFrame({
              sequenceLow: ++frameSeq,
              sequenceHigh: 0,
              channels: isLfe ? 1 : specCh,
              lfeChannel: 4
            })
          };
        });
        return SC.makeAnalyzerBatchEnvelope(items);
      }
    });
  }

  installLiveBinaryHandlers();

  // =========================================================================
  // 1. themes/ (4) — Clean 4-col L->R + Expanded AoIP Streams Drawer for Slate/Carbon Diff
  // =========================================================================
  for (const tc of [
    { id: 'theme-light', file: 'theme-light.png', title: 'Theme: Light Paper (#fff7e9) + AoIP Streams', theme: 'light', themeMode: 'light', darkPalette: 'graphite' },
    { id: 'theme-graphite', file: 'theme-graphite.png', title: 'Theme: Dark Graphite + AoIP Streams', theme: 'dark-graphite', themeMode: 'dark', darkPalette: 'graphite' },
    { id: 'theme-slate', file: 'theme-slate.png', title: 'Theme: Dark Slate (Cool Blue-Grey AoIP Tokens)', theme: 'dark-slate', themeMode: 'dark', darkPalette: 'slate' },
    { id: 'theme-carbon', file: 'theme-carbon.png', title: 'Theme: Dark Carbon (Deep Carbon AoIP Tokens)', theme: 'dark-carbon', themeMode: 'dark', darkPalette: 'carbon' }
  ]) {
    await runCapture(results, {
      id: tc.id, moduleDir: 'themes', filename: tc.file, title: tc.title, theme: tc.theme,
      fn: async (outPath) => {
        const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
        try {
          await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
          await pushSurfaceState(page, SC.makeThemeShowcaseState(tc.themeMode, tc.darkPalette));
          if (tc.themeMode === 'dark') {
            await page.evaluate((pal) => { document.documentElement.dataset.darkPalette = pal; }, tc.darkPalette);
          }
          await page.click('#toggleNodeBrowser');
          await page.waitForTimeout(380);
          await page.click('#graphStreamsTab');
          await waitForSettle(page, 380);
          // Pan the top 4-node graph band cleanly into y=72..310 above the expanded Streams drawer
          await panGraphCameraToBounds(page, { targetTop: 72 });
          await waitForSettle(page, 180);
          await page.screenshot({ path: outPath });
        } finally { await context.close(); }
        return { consoleErrors, pageErrors };
      }
    });
  }

  // =========================================================================
  // 2. host-shell/ (14)
  // =========================================================================
  await runCapture(results, {
    id: 'topbar-and-shell', moduleDir: 'host-shell', filename: 'topbar-and-shell.png',
    title: 'Host Shell — Active Topbar (STRIP | DraftRoom), Expanded Real Vendors & Clean DAG',
    viewport: { width: 1760, height: 860 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 860, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const ovSt = SC.makeOverviewGraphState({ themeMode: 'light' });
        await pushLevelMeterRealtime(page, ovSt, '70', null, 4);
        const isCollapsed = await page.evaluate(() => document.getElementById('pluginBrowser')?.classList.contains('collapsed'));
        if (isCollapsed) { await page.click('#toggleBrowser'); await page.waitForTimeout(520); }
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 280);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'settings-modal', moduleDir: 'host-shell', filename: 'settings-modal.png',
    title: 'Host Shell — Settings Dialog (Appearance, Window & Graph, Unified Channels)',
    viewport: { width: 1440, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#openSettings');
        await page.waitForTimeout(150);
        await page.locator('#ctxMenu button', { hasText: 'Settings' }).first().click();
        await waitForSettle(page, 320);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'settings-storage-section', moduleDir: 'host-shell', filename: 'settings-storage-section.png',
    title: 'Host Shell — Settings Dialog Scrolled to Plug-ins, Presets, MCP & Storage Sections',
    viewport: { width: 1440, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#openSettings');
        await page.waitForTimeout(150);
        await page.locator('#ctxMenu button', { hasText: 'Settings' }).first().click();
        await waitForSettle(page, 260);
        await page.evaluate(() => {
          const dlg = document.getElementById('settingsDialog');
          if (!dlg) return;
          const scrollables = [dlg, ...Array.from(dlg.querySelectorAll('*'))].filter((el) => el.scrollHeight > el.clientHeight + 20);
          for (const sc of scrollables) sc.scrollTop = sc.scrollHeight;
          const stSec = document.getElementById('storageSection');
          if (stSec) stSec.scrollIntoView({ block: 'end' });
        });
        await waitForSettle(page, 240);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'preset-library-modal', moduleDir: 'host-shell', filename: 'preset-library-modal.png',
    title: 'Host Shell — Graph Preset Library Drawer with Miniature Topology Previews',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#toggleNodeBrowser');
        await page.waitForTimeout(450);
        await page.click('#graphPresetsTab');
        await waitForSettle(page, 450);
        await panGraphCameraToBounds(page, { targetTop: 68 });
        await waitForSettle(page, 180);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'file-browser-modal', moduleDir: 'host-shell', filename: 'file-browser-modal.png',
    title: 'Host Shell — Built-in 3-Column File Browser Dialog (Locations, Path & Selected Audio)',
    viewport: { width: 1440, height: 900 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 900 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.evaluate((fb) => window.ChloraFileBrowserUI?.applyState(fb), SC.makeFileBrowserState());
        await waitForSettle(page, 360);
        const wavRow = page.locator('#chloraFileBrowser .cfb-row', { hasText: 'Konzerthaus_Main_7.1.4_48k.wav' }).first();
        if (await wavRow.count()) { await wavRow.click(); await waitForSettle(page, 220); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'cheat-sheet-modal', moduleDir: 'host-shell', filename: 'cheat-sheet-modal.png',
    title: 'Host Shell — Keyboard Shortcuts & Graph Cheat Sheet Dialog',
    viewport: { width: 1440, height: 900 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 900 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#openSettings');
        await page.waitForTimeout(150);
        await page.locator('#ctxMenu button', { hasText: 'Cheat Sheet' }).first().click();
        await waitForSettle(page, 320);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'brand-menu-open', moduleDir: 'host-shell', filename: 'brand-menu-open.png',
    title: 'Host Shell — Chlora Brand Dropdown Menu (Settings / Cheat Sheet)',
    viewport: { width: 1440, height: 820 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 820 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#openSettings');
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'session-switcher-menu', moduleDir: 'host-shell', filename: 'session-switcher-menu.png',
    title: 'Host Shell — Center Instance & Standalone Project Switcher Dropdown',
    viewport: { width: 1440, height: 820 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 820 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#instanceToggle');
        await waitForSettle(page, 280);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'quick-sidebar-open', moduleDir: 'host-shell', filename: 'quick-sidebar-open.png',
    title: 'Host Shell — Quick Sidebar (Settings Tab Expanded)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStackScenarioState());
        await page.evaluate(() => window.ChloraQuickSidebar?.open?.('settings'));
        await waitForSettle(page, 540);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'quick-sidebar-animating', moduleDir: 'host-shell', filename: 'quick-sidebar-animating.png',
    title: 'Host Shell — Quick Sidebar Mid-Transition Frame (~210ms)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStackScenarioState());
        await waitForSettle(page, 180);
        await page.evaluate(() => window.ChloraQuickSidebar?.open?.('avb'));
        await page.waitForTimeout(210);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  for (const qs of [
    { id: 'quick-sidebar-avb-tab', file: 'quick-sidebar-avb-tab.png', tab: 'avb', title: 'Host Shell — Quick Sidebar AVB / Milan Tab' },
    { id: 'quick-sidebar-aes67-tab', file: 'quick-sidebar-aes67-tab.png', tab: 'aes67', title: 'Host Shell — Quick Sidebar AES67 / NMOS Tab' },
    { id: 'quick-sidebar-vban-tab', file: 'quick-sidebar-vban-tab.png', tab: 'vban', title: 'Host Shell — Quick Sidebar VBAN Tab' },
    { id: 'quick-sidebar-webrtc-tab', file: 'quick-sidebar-webrtc-tab.png', tab: 'webrtc', title: 'Host Shell — Quick Sidebar WebRTC Tab' }
  ]) {
    await runCapture(results, {
      id: qs.id, moduleDir: 'host-shell', filename: qs.file, title: qs.title,
      viewport: { width: 1600, height: 920 },
      fn: async (outPath) => {
        const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
        try {
          await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
          await pushSurfaceState(page, SC.makeStackScenarioState());
          await page.evaluate((t) => window.ChloraQuickSidebar?.open?.(t), qs.tab);
          await waitForSettle(page, 540);
          await page.screenshot({ path: outPath });
        } finally { await context.close(); }
        return { consoleErrors, pageErrors };
      }
    });
  }

  // =========================================================================
  // 3. draftroom-graph/ (15)
  // =========================================================================
  await runCapture(results, {
    id: 'draftroom-graph-overview', moduleDir: 'draftroom-graph', filename: 'draftroom-graph-overview.png',
    title: 'DraftRoom Graph — Clean 5-Column Left-to-Right Parallel DAG Overview',
    viewport: { width: 1640, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 940, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const ovSt = SC.makeOverviewGraphState({ themeMode: 'light' });
        await pushLevelMeterRealtime(page, ovSt, '70', 6, 4);
        await waitForSettle(page, 420);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'plugin-line-collapsed', moduleDir: 'draftroom-graph', filename: 'plugin-line-collapsed.png',
    title: 'DraftRoom Graph — Plugin Line (#libraryRail) Collapsed (40px)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const ovSt = SC.makeOverviewGraphState({ themeMode: 'light' });
        await pushLevelMeterRealtime(page, ovSt, '70', 6, 4);
        const isCollapsed = await page.evaluate(() => document.getElementById('pluginBrowser')?.classList.contains('collapsed'));
        if (!isCollapsed) { await page.click('#toggleBrowser'); await page.waitForTimeout(540); }
        await page.hover('#toggleBrowser');
        await waitForSettle(page, 200);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'plugin-line-animating', moduleDir: 'draftroom-graph', filename: 'plugin-line-animating.png',
    title: 'DraftRoom Graph — Plugin Line Mid-Transition Frame (~180ms WAAPI)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const ovSt = SC.makeOverviewGraphState({ themeMode: 'light' });
        await pushLevelMeterRealtime(page, ovSt, '70', 6, 4);
        await waitForSettle(page, 200);
        await page.click('#toggleBrowser');
        await page.waitForTimeout(180);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'plugin-line-expanded', moduleDir: 'draftroom-graph', filename: 'plugin-line-expanded.png',
    title: 'DraftRoom Graph — Plugin Line Expanded (Real Vendor Groups + Unclipped Right Edge)',
    viewport: { width: 1760, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const ovSt = SC.makeOverviewGraphState({ themeMode: 'light' });
        await pushLevelMeterRealtime(page, ovSt, '70', null, 4);
        const isCollapsed = await page.evaluate(() => document.getElementById('pluginBrowser')?.classList.contains('collapsed'));
        if (isCollapsed) { await page.click('#toggleBrowser'); await page.waitForTimeout(540); }
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-bar-collapsed', moduleDir: 'draftroom-graph', filename: 'node-bar-collapsed.png',
    title: 'DraftRoom Graph — Bottom Node Bar (#nodeBrowser) Collapsed (27px)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        const isCollapsed = await page.evaluate(() => document.getElementById('nodeBrowser')?.classList.contains('collapsed'));
        if (!isCollapsed) { await page.click('#toggleNodeBrowser'); await page.waitForTimeout(540); }
        await page.hover('#toggleNodeBrowser');
        await waitForSettle(page, 200);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-bar-expanded', moduleDir: 'draftroom-graph', filename: 'node-bar-expanded.png',
    title: 'DraftRoom Graph — Bottom Node Bar (#nodeBrowser) Expanded (Routing Category)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        const isCollapsed = await page.evaluate(() => document.getElementById('nodeBrowser')?.classList.contains('collapsed'));
        if (isCollapsed) { await page.click('#toggleNodeBrowser'); await page.waitForTimeout(540); }
        await waitForSettle(page, 220);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-bar-analyzers-category', moduleDir: 'draftroom-graph', filename: 'node-bar-analyzers-category.png',
    title: 'DraftRoom Graph — Bottom Node Bar Analyzer & Sound Design Category Cards',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#toggleNodeBrowser');
        await page.waitForTimeout(450);
        await page.click('#graphAnalyzerTab');
        await waitForSettle(page, 280);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'clock-bar-drawer', moduleDir: 'draftroom-graph', filename: 'clock-bar-drawer.png',
    title: 'DraftRoom Graph — Bottom Clock Topology Drawer (#graphClockTab)',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ patchbay: true, patchbayGraphReady: true, themeMode: 'light' }));
        await page.click('#toggleNodeBrowser');
        await page.waitForTimeout(420);
        await page.click('#graphClockTab');
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'all-graphs-overview', moduleDir: 'draftroom-graph', filename: 'all-graphs-overview.png',
    title: 'DraftRoom Graph — All Graphs (Stacked Canvas Multi-Band View with Live Snapshots)',
    viewport: { width: 1600, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const st = SC.makeAllGraphsState();
        await pushSurfaceState(page, st);
        const alreadyStacked = await page.evaluate(() => document.body.classList.contains('stacked-canvas-active'));
        if (!alreadyStacked) {
          await page.click('#instanceToggle');
          await page.waitForTimeout(160);
          const toggleBtn = page.locator('#toggleStackedCanvas');
          if (await toggleBtn.count()) { await toggleBtn.click(); await page.waitForTimeout(260); }
          await pushSurfaceState(page, st);
        }
        // Explicitly push multiGraphSnapshots to mcHostSurfaceState so all 3 bands populate immediately
        await page.evaluate((sp) => window.__pushHostEvent('mcHostSurfaceState', sp), SC.makeAllGraphsSnapshots());
        await waitForSettle(page, 460);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'aoip-topology-drawer', moduleDir: 'draftroom-graph', filename: 'aoip-topology-drawer.png',
    title: 'DraftRoom Graph — AoIP Streams & Clock Topology Drawer',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ patchbay: true, patchbayGraphReady: true, themeMode: 'light' }));
        await page.click('#toggleNodeBrowser');
        await page.waitForTimeout(420);
        await page.click('#graphStreamsTab');
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'canvas-context-menu', moduleDir: 'draftroom-graph', filename: 'canvas-context-menu.png',
    title: 'DraftRoom Graph — Canvas Add Palette (Shift+A Quick Add Menu)',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await waitForSettle(page, 260);
        await page.mouse.move(420, 320);
        await page.mouse.click(420, 320);
        await page.keyboard.press('Shift+A');
        await waitForSettle(page, 320);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-context-menu', moduleDir: 'draftroom-graph', filename: 'node-context-menu.png',
    title: 'DraftRoom Graph — Stack Node Right-Click Context Menu',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await waitForSettle(page, 260);
        await page.locator('#graphCanvas .graph-node.is-stack').first().click({ button: 'right', position: { x: 40, y: 16 } });
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'wire-context-menu', moduleDir: 'draftroom-graph', filename: 'wire-context-menu.png',
    title: 'DraftRoom Graph — Wire / Cable Right-Click Context Menu',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await waitForSettle(page, 280);
        await page.evaluate(() => {
          const hit = document.querySelector('#graphCanvas svg.graph-wires path.graph-wire-hit, #graphCanvas svg.graph-wires path');
          if (!hit) return;
          const r = hit.getBoundingClientRect();
          hit.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true, cancelable: true,
            clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.5, button: 2
          }));
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        });
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'group-context-menu', moduleDir: 'draftroom-graph', filename: 'group-context-menu.png',
    title: 'DraftRoom Graph — Group Frame Right-Click Context Menu (Colour & Ungroup)',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeGroupCommentPinScenarioState());
        await waitForSettle(page, 280);
        const grp = page.locator('#graphCanvas .graph-group-border.top').first();
        if (await grp.count()) {
          await grp.click({ button: 'right', force: true, position: { x: 64, y: 4 } });
          await waitForSettle(page, 260);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'preset-expanded-preview', moduleDir: 'draftroom-graph', filename: 'preset-expanded-preview.png',
    title: 'DraftRoom Graph — Preset Card Hover / Expanded Preview Lens',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeOverviewGraphState({ themeMode: 'light' }));
        await page.click('#toggleNodeBrowser');
        await page.waitForTimeout(420);
        await page.click('#graphPresetsTab');
        await waitForSettle(page, 380);
        const card = page.locator('#graphPresetsPanel .graph-preset-card').first();
        if (await card.count()) {
          await card.click({ button: 'right', force: true });
          await waitForSettle(page, 200);
          const enlargeBtn = page.locator('#ctxMenu button', { hasText: /Enlarge preview/i }).first();
          if (await enlargeBtn.count()) {
            await enlargeBtn.click({ force: true });
            await page.locator('.graph-preset-editor').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
          }
          await waitForSettle(page, 420);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 4. draftroom-strip/ (4)
  // =========================================================================
  await runCapture(results, {
    id: 'strip-multichannel', moduleDir: 'draftroom-strip', filename: 'strip-multichannel.png',
    title: 'DraftRoom Strip — Multi-Channel 12ch (7.1.4) Routing, Inserts & Mixer',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStripScenarioState({ stripMode: 'multiChannel', themeMode: 'light' }));
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'strip-multimono', moduleDir: 'draftroom-strip', filename: 'strip-multimono.png',
    title: 'DraftRoom Strip — Multi-Mono Per-Channel Linked Lanes (Dark Graphite)',
    theme: 'dark-graphite',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStripScenarioState({ stripMode: 'multiMono', themeMode: 'dark' }));
        await page.evaluate(() => {
          document.documentElement.style.setProperty('--strip-col-w', '96px');
        });
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'strip-slot-menu', moduleDir: 'draftroom-strip', filename: 'strip-slot-menu.png',
    title: 'DraftRoom Strip — Insert Slot Right-Click Context Menu',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStripScenarioState({ stripMode: 'multiChannel', themeMode: 'light' }));
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 280);
        await page.locator('.insert-chip').first().click({ button: 'right' });
        await page.evaluate(() => {
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        });
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'strip-mixer-solo-mute-polarity', moduleDir: 'draftroom-strip', filename: 'strip-mixer-solo-mute-polarity.png',
    title: 'DraftRoom Strip — Active Mixer Solo / Mute / Multi-Select & Meter States',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStripScenarioState({ stripMode: 'multiChannel', themeMode: 'light', soloMutePolarity: true }));
        await expandFirstVendorGroups(page, 2);
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 5. draftroom-nodes/ (17)
  // =========================================================================
  await runCapture(results, {
    id: 'node-stack-card-and-editor', moduleDir: 'draftroom-nodes', filename: 'node-stack-card-and-editor.png',
    title: 'DraftRoom Nodes — Stack v2 Card & Floating Editor (Zero-Overlap Side-by-Side)',
    viewport: { width: 1760, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStackScenarioState());
        await waitForSettle(page, 260);
        await page.locator('[data-stack-expand]').first().click();
        await waitForSettle(page, 360);
        await positionFloatingEditorBesideChain(page, ['.stack-editor', '[data-stack-editor]'], 88, { targetChainLeft: 64 });
        await waitForSettle(page, 180);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-stack-group-menu', moduleDir: 'draftroom-nodes', filename: 'node-stack-group-menu.png',
    title: 'DraftRoom Nodes — Stack v2 Editor Channel Strip & Group Controls',
    viewport: { width: 1760, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStackScenarioState());
        await waitForSettle(page, 260);
        await page.locator('[data-stack-expand]').first().click();
        await waitForSettle(page, 340);
        await positionFloatingEditorBesideChain(page, ['.stack-editor', '[data-stack-editor]'], 88, { targetChainLeft: 64 });
        await waitForSettle(page, 180);
        // Focus the L/R channel group and right-click channel mixer strip to open channel/group menu
        const grpRow = page.locator('.stack-editor .stack-group-row').first();
        if (await grpRow.count()) {
          await grpRow.click({ force: true });
          await waitForSettle(page, 180);
        }
        const mixCol = page.locator('.stack-editor .stack-strip-col').first();
        if (await mixCol.count()) {
          await mixCol.click({ button: 'right', force: true, position: { x: 24, y: 120 } });
          await waitForSettle(page, 260);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-align-card-and-editor', moduleDir: 'draftroom-nodes', filename: 'node-align-card-and-editor.png',
    title: 'DraftRoom Nodes — Align Card & Floating Editor (Zero-Overlap Side-by-Side)',
    viewport: { width: 1720, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1720, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAlignScenarioState());
        await waitForSettle(page, 260);
        const expandBtn = page.locator('#graphCanvas .graph-node.is-channel [data-graph-align-expand], #graphCanvas .graph-node.is-channel [data-graph-router-expand], #graphCanvas .graph-node.is-channel .graph-router-expand-button').first();
        if (await expandBtn.count()) {
          await expandBtn.click();
          await waitForSettle(page, 360);
          await positionFloatingEditorBesideChain(page, ['.align-editor-window', '.graph-router-window', '[data-align-editor]'], 120);
          await waitForSettle(page, 180);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-align-format-submenu', moduleDir: 'draftroom-nodes', filename: 'node-align-format-submenu.png',
    title: 'DraftRoom Nodes — Align Card Right-Click Context Menu & Format Submenu',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAlignScenarioState());
        await waitForSettle(page, 260);
        await page.locator('#graphCanvas .graph-node.is-channel').first().click({ button: 'right', position: { x: 40, y: 18 } });
        await waitForSettle(page, 260);
        const sub = page.locator('#ctxMenu button[aria-haspopup="menu"]').first();
        if (await sub.count()) { await sub.hover(); await waitForSettle(page, 240); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-lfo-card', moduleDir: 'draftroom-nodes', filename: 'node-lfo-card.png',
    title: 'DraftRoom Nodes — LFO Modulator Card Connected to Pro-Q 4 in Full Audio Chain',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeLfoScenarioState());
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-lfo-custom-bezier', moduleDir: 'draftroom-nodes', filename: 'node-lfo-custom-bezier.png',
    title: 'DraftRoom Nodes — LFO Custom Bezier Curve Mode & Interactive Handles',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const customState = SC.makeLfoCustomBezierScenarioState();
        await pushSurfaceState(page, customState);
        await page.waitForFunction(() => {
          const svg = document.querySelector('#graphCanvas .graph-node.is-lfo svg[data-lfo-curve]');
          const r = svg ? svg.getBoundingClientRect() : null;
          return !!(r && r.width > 100 && r.height > 20);
        }, { timeout: 4000 }).catch(() => {});
        await waitForSettle(page, 220);
        // Trigger a second state push after layout so unscaledSvgSize() sees real non-zero rect
        // and computes crisp ~4px handle rx/ry instead of fallback 1px denominator.
        await pushSurfaceState(page, customState);
        // Click a middle handle so Bézier tangent arms & selected point are visibly highlighted.
        const handle = page.locator('#graphCanvas .graph-node.is-lfo ellipse[data-lfo-handle="1"]').first();
        if (await handle.count().catch(() => 0)) {
          await handle.click({ force: true }).catch(() => {});
        }
        await waitForSettle(page, 280);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-router-matrix-editor', moduleDir: 'draftroom-nodes', filename: 'node-router-matrix-editor.png',
    title: 'DraftRoom Nodes — Router Matrix Card & Active 8×8 Crosspoint Editor (Side-by-Side)',
    viewport: { width: 1760, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeRouterScenarioState());
        await waitForSettle(page, 260);
        const expandBtn = page.locator('[data-graph-router-expand]').first();
        if (await expandBtn.count()) {
          await expandBtn.click();
          await waitForSettle(page, 360);
          await positionFloatingEditorBesideChain(page, ['.graph-router-window', '.graph-router-matrix'], 110, { targetChainLeft: 64, minWidth: 740 });
          await waitForSettle(page, 180);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-router-advanced-mode', moduleDir: 'draftroom-nodes', filename: 'node-router-advanced-mode.png',
    title: 'DraftRoom Nodes — Router Matrix Advanced Crosspoint Mode (Gain/Polarity)',
    viewport: { width: 1760, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeRouterAdvancedScenarioState());
        await waitForSettle(page, 260);
        const expandBtn = page.locator('[data-graph-router-expand]').first();
        if (await expandBtn.count()) {
          await expandBtn.click();
          await waitForSettle(page, 340);
          const advToggle = page.locator('.graph-router-window button', { hasText: /Advanced/i }).first();
          if (await advToggle.count()) { await advToggle.click({ force: true }); await waitForSettle(page, 240); }
          await positionFloatingEditorBesideChain(page, ['.graph-router-window', '.graph-router-matrix'], 110, { targetChainLeft: 64, gapPx: 56 });
          await waitForSettle(page, 180);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-merge-snake-fanout', moduleDir: 'draftroom-nodes', filename: 'node-merge-snake-fanout.png',
    title: 'DraftRoom Nodes — Parallel Dry/Wet Fanout → Pro-Q 4 / IR Loader → Merge → Snake',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeMergeSnakeFanoutScenarioState());
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-merge-card-detail', moduleDir: 'draftroom-nodes', filename: 'node-merge-card-detail.png',
    title: 'DraftRoom Nodes — Merge Node 3-Branch Parallel Summing Detail',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeMergeDetailScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-snake-and-fanout-detail', moduleDir: 'draftroom-nodes', filename: 'node-snake-and-fanout-detail.png',
    title: 'DraftRoom Nodes — Snake Bus & Multi-Branch Fanout Routing Detail',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeSnakeFanoutDetailScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-group-comment-pin', moduleDir: 'draftroom-nodes', filename: 'node-group-comment-pin.png',
    title: 'DraftRoom Nodes — Clean Group Frame (Titled), Comment Card & Inline Cable Pin',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeGroupCommentPinScenarioState());
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-plugin-wrapper', moduleDir: 'draftroom-nodes', filename: 'node-plugin-wrapper.png',
    title: 'DraftRoom Nodes — Plug-in Wrapper Card with Contained Exposed Parameters',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makePluginWrapperScenarioState());
        await waitForSettle(page, 340);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-plugin-wrapper-collapsed-and-bypassed', moduleDir: 'draftroom-nodes', filename: 'node-plugin-wrapper-collapsed-and-bypassed.png',
    title: 'DraftRoom Nodes — Plug-in Wrapper Collapsed/Bypassed vs Expanded Inline Parameters',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makePluginCollapsedBypassedScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-lfo-waveforms-and-free-mode', moduleDir: 'draftroom-nodes', filename: 'node-lfo-waveforms-and-free-mode.png',
    title: 'DraftRoom Nodes — LFO Multi-Waveform & Free Hz Modes (Sine/Square/Random/Triangle)',
    viewport: { width: 1640, height: 960 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeLfoMultiWaveformScenarioState());
        await waitForSettle(page, 400);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-stack-states-and-bypass', moduleDir: 'draftroom-nodes', filename: 'node-stack-states-and-bypass.png',
    title: 'DraftRoom Nodes — Stack v2 States: Empty Collapsed vs Loaded Solo/Bypassed Chain',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeStackStatesScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-align-714-multichannel', moduleDir: 'draftroom-nodes', filename: 'node-align-714-multichannel.png',
    title: 'DraftRoom Nodes — Align 7.1.4 Multichannel Card & Snake Routing',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAlign714ScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-router-compact-card', moduleDir: 'draftroom-nodes', filename: 'node-router-compact-card.png',
    title: 'DraftRoom Nodes — Router Compact Card vs Matrix Thumbnail Card Comparison',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeRouterCompactCardScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-file-source-card', moduleDir: 'draftroom-nodes', filename: 'node-file-source-card.png',
    title: 'DraftRoom Nodes — File Source Node Card with Multichannel Track Meters',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeFileSourceCardScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-monitor-bus-card', moduleDir: 'draftroom-nodes', filename: 'node-monitor-bus-card.png',
    title: 'DraftRoom Nodes — Monitor Bus 7.1.4 Spatial Output Card in Signal Chain',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeMonitorBusCardScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-mic-input-card', moduleDir: 'draftroom-nodes', filename: 'node-mic-input-card.png',
    title: 'DraftRoom Nodes — Mic Input Calibration Microphone Card (UMIK-1)',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeMicInputScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'node-meris-card-in-graph', moduleDir: 'draftroom-nodes', filename: 'node-meris-card-in-graph.png',
    title: 'DraftRoom Nodes — Meris Acoustic Calibration Node Card in Graph Chain',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeMerisInGraphScenarioState());
        await waitForSettle(page, 360);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 6. draftroom-ir-loader/ (5) — Exact mcHostIRWaveform + mcHostIRImport + 9.1.6 Distance
  // =========================================================================
  await runCapture(results, {
    id: 'ir-loader-card', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-card.png',
    title: 'IR Loader — Loaded 9.1.6 IR Bank Card with Live Waveform Preview in Clean Chain',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920, irChannels: 16, irRevision: 'ir-hall-916-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderScenarioState({ withBank: true, channels: 16, distanceEnabled: true }));
        await waitForSettle(page, 460);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'ir-loader-waveform-editor', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-waveform-editor.png',
    title: 'IR Loader — Full Waveform Editor Modal (Master + Per-Channel Envelopes)',
    viewport: { width: 1600, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 940, irChannels: 16, irRevision: 'ir-hall-916-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderScenarioState({ withBank: true, channels: 16, distanceEnabled: true }));
        await waitForSettle(page, 280);
        await page.locator('[data-ir-expand]').first().click();
        await waitForSettle(page, 520);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'ir-loader-import-modal', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-import-modal.png',
    title: 'IR Loader — Same-Window IR Import Mapping Modal (#chloraFileBrowser[data-view="ir-import"])',
    viewport: { width: 1440, height: 900 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 900, irChannels: 4, irRevision: 'ir-hall-714-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderScenarioState({ withBank: false, channels: 4, singleFileMapping: true }));
        await waitForSettle(page, 260);
        const loadBtn = page.locator('[data-ir-load]').first();
        if (await loadBtn.count()) {
          await loadBtn.click();
          await waitForSettle(page, 420);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'ir-loader-distance-modal', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-distance-modal.png',
    title: 'IR Loader — Active 9.1.6 Master Distance Attenuation Curve Modal',
    viewport: { width: 1440, height: 900 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1440, height: 900, irChannels: 16, irRevision: 'ir-hall-916-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderScenarioState({ withBank: true, channels: 16, distanceEnabled: true }));
        await waitForSettle(page, 280);
        await page.locator('[data-ir-distance-open]').first().click({ force: true });
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'ir-loader-channel-mapping-menu', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-channel-mapping-menu.png',
    title: 'IR Loader — Internal Routing & Channel Mapping Popover / Context Menu',
    viewport: { width: 1780, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1780, height: 940, irChannels: 16, irRevision: 'ir-hall-916-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderScenarioState({ withBank: true, channels: 16, distanceEnabled: true }));
        await waitForSettle(page, 280);
        const routingBtn = page.locator('[data-ir-routing-open]').first();
        if (await routingBtn.count() && !(await routingBtn.isDisabled())) {
          await routingBtn.click();
          await waitForSettle(page, 340);
          // Shift floating IR routing windows left so Output Router clears right Quick Sidebar by >= 64px
          await page.evaluate(() => {
            const wins = Array.from(document.querySelectorAll('.graph-router-window, .ir-routing-window')).filter((w) => w.getBoundingClientRect().width > 20);
            if (!wins.length) return;
            const maxR = Math.max(...wins.map((w) => w.getBoundingClientRect().right));
            const targetMaxR = (window.innerWidth || 1780) - 72;
            if (maxR > targetMaxR) {
              const shift = Math.round(maxR - targetMaxR);
              for (const w of wins) {
                const curL = w.getBoundingClientRect().left;
                w.style.left = Math.max(56, Math.round(curL - shift)) + 'px';
                w.style.right = 'auto';
                w.style.transform = 'none';
              }
            }
          });
          await waitForSettle(page, 160);
        } else {
          await page.locator('#graphCanvas .graph-node.is-ir-loader').first().click({ button: 'right', position: { x: 60, y: 18 } });
          await waitForSettle(page, 260);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'ir-loader-single-file-mode', moduleDir: 'draftroom-ir-loader', filename: 'ir-loader-single-file-mode.png',
    title: 'IR Loader — Single-File 4ch WAV Mode with Live Waveform Preview & Snake Wires',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920, irChannels: 4, irRevision: 'ir-quad-single-v1' });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeIrLoaderSingleFileScenarioState());
        await waitForSettle(page, 460);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 7. draftroom-analyzers/ (8) — Real CRAB Envelope + NMTR + NBL5 + SGP1(lfeChannel=4)
  // =========================================================================
  await runCapture(results, {
    id: 'analyzer-level-meter', moduleDir: 'draftroom-analyzers', filename: 'analyzer-level-meter.png',
    title: 'DraftRoom Analyzers — Connected 8ch Level Meter (Active Bars + LUFS + Target)',
    fn: async (outPath) => {
      installLiveBinaryHandlers({ meterKey: '70', meterCh: 8 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const lmSt = SC.makeLevelMeterScenarioState();
        await pushLevelMeterRealtime(page, lmSt, '70', 2, 8);
        await waitForSettle(page, 620);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-level-meter-compact', moduleDir: 'draftroom-analyzers', filename: 'analyzer-level-meter-compact.png',
    title: 'DraftRoom Analyzers — Level Meter 2ch RMS Target Off vs 8ch Peak Target -14 LUFS',
    viewport: { width: 1640, height: 940 },
    fn: async (outPath) => {
      installLiveBinaryHandlers({ meterKey: 'lmc-full', meterCh: 8 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 940 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const lmSt = SC.makeLevelMeterCompactScenarioState();
        const rtBars = SC.makeLevelMeterRealtimePayload('lmc-bars', 2, 2);
        const rtFull = SC.makeLevelMeterRealtimePayload('lmc-full', 3, 8);
        const mergedRt = {
          ...rtFull,
          nodes: [...(rtBars.nodes || []), ...(rtFull.nodes || [])],
          byKey: { ...(rtBars.byKey || {}), ...(rtFull.byKey || {}) }
        };
        await pushSurfaceState(page, { ...lmSt, levelMeterRealtime: mergedRt });
        await page.evaluate((payloads) => {
          for (const p of payloads) window.ChloraLevelMeterUI?.updateRealtime?.(p);
        }, [rtBars, rtFull]);
        await waitForSettle(page, 520);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-level-meter-settings', moduleDir: 'draftroom-analyzers', filename: 'analyzer-level-meter-settings.png',
    title: 'DraftRoom Analyzers — Level Meter Right-Click Settings & Standard Menu',
    fn: async (outPath) => {
      installLiveBinaryHandlers({ meterKey: '70', meterCh: 8 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const lmSt = SC.makeLevelMeterScenarioState();
        await pushLevelMeterRealtime(page, lmSt, '70', null, 8);
        await waitForSettle(page, 450);
        const tgtBtn = page.locator('#graphCanvas [data-level-target], #graphCanvas .graph-node.is-level-meter button[aria-label*="Target" i]').first();
        if (await tgtBtn.count()) {
          await tgtBtn.click({ force: true });
          await waitForSettle(page, 280);
        } else {
          await page.locator('#graphCanvas .graph-node.is-level-meter').first().click({ button: 'right', force: true, position: { x: 60, y: 18 } });
          await waitForSettle(page, 260);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-nebula-jelly', moduleDir: 'draftroom-analyzers', filename: 'analyzer-nebula-jelly.png',
    title: 'DraftRoom Analyzers — Connected 6ch Jelly / Nebula 3D Spatial Field (Live NBL5)',
    fn: async (outPath) => {
      installLiveBinaryHandlers({ nebulaCh: 6 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeNebulaScenarioState());
        await waitForSettle(page, 700);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-nebula-expanded-5slice', moduleDir: 'draftroom-analyzers', filename: 'analyzer-nebula-expanded-5slice.png',
    title: 'DraftRoom Analyzers — Jelly / Nebula Expanded 5-Slice Detail View (NBL6)',
    fn: async (outPath) => {
      installLiveBinaryHandlers({ nebulaCh: 6, nebulaDetailed: true });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeNebulaScenarioState({ detailExpanded: true }));
        await waitForSettle(page, 500);
        const detailVisible = await page.evaluate(() => {
          const el = document.querySelector('#graphCanvas .nebula-detail, #graphCanvas [data-nebula-detail]');
          return !!(el && !el.hidden && el.getBoundingClientRect().height > 20);
        });
        if (!detailVisible) {
          const detailBtn = page.locator('#graphCanvas .graph-node.is-nebula button', { hasText: /Detail/i }).first();
          if (await detailBtn.count()) { await detailBtn.click({ force: true }); await waitForSettle(page, 450); }
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-nebula-angles-modal', moduleDir: 'draftroom-analyzers', filename: 'analyzer-nebula-angles-modal.png',
    title: 'DraftRoom Analyzers — Jelly / Nebula Speaker Angles Editor Modal',
    fn: async (outPath) => {
      installLiveBinaryHandlers({ nebulaCh: 6 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeNebulaScenarioState());
        await waitForSettle(page, 450);
        const anglesBtn = page.locator('#graphCanvas .graph-node.is-nebula button', { hasText: /Angles/i }).first();
        if (await anglesBtn.count() && !(await anglesBtn.isDisabled())) {
          await anglesBtn.click({ force: true });
          await waitForSettle(page, 360);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-spectrogram-lfe', moduleDir: 'draftroom-analyzers', filename: 'analyzer-spectrogram-lfe.png',
    title: 'DraftRoom Analyzers — Connected Spectrogram & LFE Spectrum Parallel Analysis (Live SGP1)',
    viewport: { width: 1600, height: 960 },
    fn: async (outPath) => {
      installLiveBinaryHandlers({ specCh: 8, lfeChannel: 4 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 960 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeSpectrogramScenarioState());
        await waitForSettle(page, 700);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'analyzer-spectrogram-expanded-editor', moduleDir: 'draftroom-analyzers', filename: 'analyzer-spectrogram-expanded-editor.png',
    title: 'DraftRoom Analyzers — Expanded Spectrogram High-Res Floating Window (960×408)',
    viewport: { width: 1680, height: 940 },
    fn: async (outPath) => {
      installLiveBinaryHandlers({ specCh: 8, lfeChannel: 4 });
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1680, height: 940 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeSpectrogramScenarioState());
        await waitForSettle(page, 450);
        const expandBtn = page.locator('#graphCanvas .graph-node.is-spectrogram .graph-router-expand-button, #graphCanvas .graph-node.is-spectrogram [data-spectrogram-expand]').first();
        if (await expandBtn.count()) {
          await expandBtn.click({ force: true });
          await waitForSettle(page, 450);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 8. darkroom/ (9) — Strictly Isolated DarkRoom (#181a1d) Workspace!
  // =========================================================================
  async function openDarkRoomWorkspace(page, stRef, st) {
    stRef.current = st;
    await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
    await pushSurfaceState(page, st);
    await page.click('#audioRepairMode');
    st.fileGraph.repairs[0].open = true;
    await pushSurfaceState(page, st);
    await waitForSettle(page, 850);
  }

  await runCapture(results, {
    id: 'darkroom-overview', moduleDir: 'darkroom', filename: 'darkroom-overview.png',
    title: 'DarkRoom — Full Workspace Overview (#181a1d Spectrogram, Transport, FileGraph & History)',
    theme: 'darkroom',
    fn: async (outPath) => {
      const stRef = { current: null };
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { darkRoomStateRef: stRef });
      try {
        await openDarkRoomWorkspace(page, stRef, SC.makeDarkRoomState({ repairOpen: false }));
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-filegraph-workspace', moduleDir: 'darkroom', filename: 'darkroom-filegraph-workspace.png',
    title: 'DarkRoom — Standalone Project FileGraph Canvas (File Source → Processing → Playback/Monitor)',
    theme: 'darkroom',
    viewport: { width: 1600, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1600, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeDarkRoomFileGraphState());
        await waitForSettle(page, 400);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-playback-monitor', moduleDir: 'darkroom', filename: 'darkroom-playback-monitor.png',
    title: 'DarkRoom — FileGraph Playback Floating Editor (.fgp-editor) & 7.1.4 Monitor Bus',
    theme: 'darkroom',
    viewport: { width: 1760, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1760, height: 940 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeDarkRoomPlaybackMonitorState());
        await waitForSettle(page, 380);
        const pbExpand = page.locator('#graphCanvas .graph-node.fg-playback-node [data-fg-playback-open], #graphCanvas [data-fg-playback-open], #graphCanvas [data-fgp-expand]').first();
        if (await pbExpand.count()) {
          await pbExpand.click({ force: true });
          await waitForSettle(page, 460);
          await positionFloatingEditorBesideChain(page, ['.fgp-editor'], 90, { targetChainLeft: 64, maxWidth: 920, maxHeight: 620 });
          await waitForSettle(page, 220);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-display-sidebar', moduleDir: 'darkroom', filename: 'darkroom-display-sidebar.png',
    title: 'DarkRoom — Right DISPLAY Quick Sidebar Expanded (Spectrogram Blend/Floor/Ceiling)',
    theme: 'darkroom',
    fn: async (outPath) => {
      const stRef = { current: null };
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { darkRoomStateRef: stRef });
      try {
        await openDarkRoomWorkspace(page, stRef, SC.makeDarkRoomState({ repairOpen: false }));
        const dispTab = page.locator('.fg-repair aside.chlora-quick-sidebar.is-darkroom button').first();
        if (await dispTab.count()) { await dispTab.click({ force: true }); await waitForSettle(page, 520); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-monitor-settings-modal', moduleDir: 'darkroom', filename: 'darkroom-monitor-settings-modal.png',
    title: 'DarkRoom — Monitor Bus 7.1.4 Spatial & Output Device Settings Modal',
    theme: 'darkroom',
    viewport: { width: 1560, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1560, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeDarkRoomPlaybackMonitorState());
        await waitForSettle(page, 360);
        const devBtn = page.locator('#graphCanvas button', { hasText: /Device|Settings/i }).first();
        if (await devBtn.count()) { await devBtn.click({ force: true }); await waitForSettle(page, 360); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-repair-history-and-export', moduleDir: 'darkroom', filename: 'darkroom-repair-history-and-export.png',
    title: 'DarkRoom — Render History Branch Tree & Replace / Import to DraftRoom Bar',
    theme: 'darkroom',
    fn: async (outPath) => {
      const stRef = { current: null };
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { darkRoomStateRef: stRef });
      try {
        await openDarkRoomWorkspace(page, stRef, SC.makeDarkRoomState({ repairOpen: false }));
        const histNode = page.locator('.fg-repair-history-node, .fg-repair [data-step-id]').last();
        if (await histNode.count()) { await histNode.click({ button: 'right' }); await waitForSettle(page, 280); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'darkroom-node-menu', moduleDir: 'darkroom', filename: 'darkroom-node-menu.png',
    title: 'DarkRoom — Dedicated Spectral Context Menu (#repairSpectrumMenu)',
    theme: 'darkroom',
    fn: async (outPath) => {
      const stRef = { current: null };
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { darkRoomStateRef: stRef });
      try {
        await openDarkRoomWorkspace(page, stRef, SC.makeDarkRoomState({ repairOpen: false }));
        const ch = page.locator('.fg-repair-channel').first();
        if (await ch.count()) {
          await ch.click({ button: 'right', position: { x: 240, y: 110 } });
          await waitForSettle(page, 300);
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 9. audio-bridge/ (4)
  // =========================================================================
  await runCapture(results, {
    id: 'chloe-input-card-and-menu', moduleDir: 'audio-bridge', filename: 'chloe-input-card-and-menu.png',
    title: 'Audio Bridge — Chloe Input Card (Bound Instance) & Instance Picker Menu',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeChloeInputScenarioState());
        await waitForSettle(page, 300);
        const instBtn = page.locator('[data-chloe-input-instance], #graphCanvas .graph-node button.chloe-input-instance').first();
        if (await instBtn.count()) { await instBtn.click({ force: true }); await waitForSettle(page, 300); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'chloe-output-card-and-menu', moduleDir: 'audio-bridge', filename: 'chloe-output-card-and-menu.png',
    title: 'Audio Bridge — Chloe Output Card & Right-Click Routing Menu',
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv);
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeChloeOutputScenarioState());
        await waitForSettle(page, 300);
        await page.locator('#graphCanvas .graph-node.is-output, #graphCanvas .graph-node').last().click({ button: 'right', position: { x: 40, y: 18 } });
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'chloe-input-spatial-meters', moduleDir: 'audio-bridge', filename: 'chloe-input-spatial-meters.png',
    title: 'Audio Bridge — Chloe Input & Output Spatial Meters Mode (7.1.4 Circular Radar SVG)',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        const st = structuredClone(SC.makeChloeSpatialMetersScenarioState());
        for (const n of st.graphNodes || []) {
          if (n.chloeInput && Array.isArray(st.inputSpeakerLayout)) {
            n.chloeInput.speakerLayout = st.inputSpeakerLayout;
            n.chloeInput.meterStyle = 'spatial';
          } else if (n.index === 1) {
            // Spatial radar expands Chloe Input width (~410px); shift Stack & Output right so zero overlap
            n.x = (Number(n.x) || 0) + 240 * 3;
          } else if (n.index === 2) {
            n.x = (Number(n.x) || 0) + 240 * 3;
          }
        }
        await pushSurfaceState(page, st);
        await waitForSettle(page, 320);
        // Also enable Spatial meters on Chloe Output via its real Meter style submenu
        const outNode = page.locator('#graphCanvas .graph-node.is-output, #graphCanvas .graph-node').last();
        if (await outNode.count()) {
          await outNode.click({ button: 'right', position: { x: 48, y: 18 } });
          await waitForSettle(page, 180);
          const meterStyleSub = page.locator('#ctxMenu button', { hasText: /Meter style/i }).first();
          if (await meterStyleSub.count()) {
            await meterStyleSub.hover();
            await waitForSettle(page, 180);
          }
          const spBtn = page.locator('#ctxMenu button:not([disabled])', { hasText: /Spatial meters/i }).first();
          if (await spBtn.count()) {
            await spBtn.click({ force: true });
            await waitForSettle(page, 260);
          } else {
            await page.keyboard.press('Escape');
          }
        }
        await waitForSettle(page, 260);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'device-io-card-and-submenu', moduleDir: 'audio-bridge', filename: 'device-io-card-and-submenu.png',
    title: 'Audio Bridge — Connected 24ch Device I/O Cards & Expanded 2nd-Level Channel Submenu',
    viewport: { width: 1640, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 940 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeDeviceIoScenarioState());
        await waitForSettle(page, 320);
        const mapBtn = page.locator('#graphCanvas [data-device-io-map], #graphCanvas .device-io-route .device-io-choice').first();
        if (await mapBtn.count()) {
          await mapBtn.click({ force: true });
          await waitForSettle(page, 260);
          const subTrigger = page.locator('.ctx-menu.ctx-device-choice button[aria-haspopup="menu"], #ctxMenu button[aria-haspopup="menu"]').first();
          if (await subTrigger.count()) {
            await subTrigger.hover();
            await waitForSettle(page, 300);
          }
        }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'device-io-zoom-and-hw-menu', moduleDir: 'audio-bridge', filename: 'device-io-zoom-and-hw-menu.png',
    title: 'Audio Bridge — Device I/O Hardware Picker & Zoom / Right-Click Menu',
    viewport: { width: 1640, height: 940 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 940 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeDeviceIoScenarioState());
        await waitForSettle(page, 320);
        const hwBtn = page.locator('#graphCanvas [data-device-io-label-mode]').first();
        if (await hwBtn.count()) { await hwBtn.click({ force: true }); await waitForSettle(page, 280); }
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 10. network-audio/ (4)
  // =========================================================================
  await runCapture(results, {
    id: 'webrtc-listener', moduleDir: 'network-audio', filename: 'webrtc-listener.png',
    title: 'Network Audio — WebRTC Browser Listener (Dark Theme)',
    theme: 'dark',
    viewport: { width: 560, height: 640 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 560, height: 640 });
      try {
        await page.goto(`${baseUrl}/webrtc-listener.html`, { waitUntil: 'load' });
        await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
        await waitForSettle(page, 280);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'aoip-node-cards', moduleDir: 'network-audio', filename: 'aoip-node-cards.png',
    title: 'Network Audio — Clean Parallel L→R AoIP Node Topology (AVB/Milan, AES67, VBAN, WebRTC)',
    viewport: { width: 1680, height: 980 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1680, height: 980 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAoipCardsScenarioState());
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'aoip-avb-aes67-detail', moduleDir: 'network-audio', filename: 'aoip-avb-aes67-detail.png',
    title: 'Network Audio — AVB/Milan & AES67 Connected Input/Output Node Detail',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAoipPairScenarioState({ protocols: ['avb', 'aes67'] }));
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  await runCapture(results, {
    id: 'aoip-vban-webrtc-detail', moduleDir: 'network-audio', filename: 'aoip-vban-webrtc-detail.png',
    title: 'Network Audio — VBAN & WebRTC Connected Input/Output Node Detail',
    viewport: { width: 1640, height: 920 },
    fn: async (outPath) => {
      const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1640, height: 920 });
      try {
        await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
        await pushSurfaceState(page, SC.makeAoipPairScenarioState({ protocols: ['vban', 'webrtc'] }));
        await waitForSettle(page, 380);
        await page.screenshot({ path: outPath });
      } finally { await context.close(); }
      return { consoleErrors, pageErrors };
    }
  });

  // =========================================================================
  // 11. meris/ (8)
  // =========================================================================
  const rawMerisPatch = SC.makeMerisBackendPatch();
  const merisStatePatch = {
    ...(rawMerisPatch.statePatch || rawMerisPatch),
    auth: {
      signedIn: true,
      merisAuthorized: true,
      busy: false,
      userId: 'usr-studio-01',
      username: 'studio_pro',
      email: 'pro@chlora.audio',
      role: 'pro',
      jobCount: 14,
      cloudUrl: 'https://meris-cloud.example.invalid'
    },
    cloudStatus: { ok: true, status: 'healthy', gpu: 'RTX 4090', queueDepth: 0, version: '2.4.1' },
    devices: [
      { id: 'dev-symphony', name: 'Apogee Symphony Desktop', inputChannels: 4, outputChannels: 16, sampleRate: 48000 },
      { id: 'dev-umik', name: 'miniDSP UMIK-1', inputChannels: 1, outputChannels: 0, sampleRate: 48000 }
    ],
    selectedLayoutId: '7.1.4',
    calibrated: true,
    mimoEnabled: true,
    headroomTrimDb: -1.8,
    measurementComplete: true,
    solveStatus: 'completed',
    solveProgress: 1.0,
    activeJobId: 'job-meris-714-01'
  };
  const merisCurvesPayload = SC.makeMerisMeasurementCurvesPayload('60');

  async function openMerisStep(page, stepNumber, { openAdvanced = false, openGuide = false, authGate = false } = {}) {
    await page.goto(`${baseUrl}/host-surface.html`, { waitUntil: 'load' });
    await pushSurfaceState(page, SC.makeBaseHostState({
      mode: 'graph', inputChannels: 4, outputChannels: 4,
      graphNodes: [SC.makeMerisNode(0, '60', 220, 120)]
    }));
    const stateToPush = authGate ? SC.makeMerisAuthGateBackendPatch() : merisStatePatch;
    await page.evaluate(({ stP, cvP }) => {
      window.__pushHostEvent('mcHostMeasurementState', stP);
      if (cvP) window.__pushHostEvent('mcHostMeasurementCurves', cvP);
    }, { stP: stateToPush, cvP: authGate ? null : merisCurvesPayload });
    await waitForSettle(page, 240);

    await page.locator('[data-meris-open-btn]').first().click();
    await page.locator('.meris-modal').waitFor({ state: 'visible', timeout: 5000 });
    await waitForSettle(page, 260);

    if (authGate) {
      const signBtn = page.locator('.meris-modal [data-open-auth-gate]').first();
      if (await signBtn.count()) {
        await signBtn.click({ force: true });
        await waitForSettle(page, 320);
      }
    } else {
      const stepBtn = page.locator(`.meris-modal [data-mw-step="${stepNumber}"]`).first();
      if (await stepBtn.count()) {
        await stepBtn.click({ force: true });
        await waitForSettle(page, 280);
      }
      // Push live curves AFTER entering the target step so Step 2 #liveSweepCanvas draws immediately
      await page.evaluate((cvP) => {
        window.__pushHostEvent('mcHostMeasurementCurves', cvP);
      }, merisCurvesPayload);
      await waitForSettle(page, 320);

      if (openAdvanced) {
        const advBtn = page.locator('[data-meris-advanced-btn]').first();
        if (await advBtn.count()) { await advBtn.click({ force: true }); await waitForSettle(page, 300); }
      }
      if (openGuide) {
        const guideBtn = page.locator('.meris-modal button', { hasText: /向导|Guide/i }).first();
        if (await guideBtn.count()) { await guideBtn.click({ force: true }); await waitForSettle(page, 320); }
      }
    }
  }

  for (const ms of [
    { id: 'meris-step1-setup', file: 'meris-step1-setup.png', title: 'Meris Calibration — Step 1: Room & Microphone Setup', step: 1 },
    { id: 'meris-step2-measure', file: 'meris-step2-measure.png', title: 'Meris Calibration — Step 2: Acoustic Sweep Capture (Live Curves)', step: 2 },
    { id: 'meris-step3-solve', file: 'meris-step3-solve.png', title: 'Meris Calibration — Step 3: Cloud MIMO Solver & Soundfield Analysis', step: 3 },
    { id: 'meris-step4-verify', file: 'meris-step4-verify.png', title: 'Meris Calibration — Step 4: Target Curve & Phase Verification', step: 4 },
    { id: 'meris-step5-deploy', file: 'meris-step5-deploy.png', title: 'Meris Calibration — Step 5: Deploy & Headroom Trim', step: 5 },
    { id: 'meris-advanced-popover', file: 'meris-advanced-popover.png', title: 'Meris Calibration — Advanced Solver Settings Popover', step: 3, opts: { openAdvanced: true } },
    { id: 'meris-auth-gate', file: 'meris-auth-gate.png', title: 'Meris Calibration — Cloud Account Auth Gate', step: 1, opts: { authGate: true } },
    { id: 'meris-guide-overlay', file: 'meris-guide-overlay.png', title: 'Meris Calibration — Interactive 24-Step Guide Overlay', step: 5, opts: { openGuide: true } }
  ]) {
    await runCapture(results, {
      id: ms.id, moduleDir: 'meris', filename: ms.file, title: ms.title,
      viewport: { width: 1520, height: 920 },
      fn: async (outPath) => {
        const { context, page, consoleErrors, pageErrors } = await createChloraPage(browser, srv, { width: 1520, height: 920 });
        try {
          await openMerisStep(page, ms.step, ms.opts || {});
          await page.screenshot({ path: outPath });
        } finally { await context.close(); }
        return { consoleErrors, pageErrors };
      }
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Main Entry
// ---------------------------------------------------------------------------
async function main() {
  prepareSampleDirs();
  const srv = await createOfflineChloraServer({ port: 0 });
  console.log(`Chlora Offline WebKit Sampler (Wave D — 91 Samples) — assets=${srv.assets.size}, clean=${cleanFlag}, server=${srv.baseUrl}`);

  const browser = await webkit.launch({ headless: true });
  let samples = [];
  try {
    samples = await runAll91Samples(browser, srv);
  } finally {
    await browser.close();
    await srv.close();
  }

  const manifestPath = path.join(SAMPLES_ROOT, 'manifest.json');
  let mergedSamples = samples;
  if (onlyArg && !cleanFlag && fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(prev.samples)) {
        const byId = new Map(samples.map((s) => [s.id, s]));
        mergedSamples = prev.samples.map((s) => (byId.has(s.id) ? byId.get(s.id) : s));
        for (const s of samples) {
          if (!mergedSamples.some((m) => m.id === s.id)) mergedSamples.push(s);
        }
      }
    } catch (_) {}
  }

  const totalConsoleErrors = mergedSamples.reduce((acc, s) => acc + s.consoleErrorCount, 0);
  const totalPageErrors = mergedSamples.reduce((acc, s) => acc + s.pageErrorCount, 0);
  const failedSamples = mergedSamples.filter((s) => !s.ok);

  const manifest = {
    generatedAt: new Date().toISOString(),
    phase: 'wave-d-91-frozen',
    assetCountLoaded: srv.assets.size,
    uiDirsLoaded: CHLORA_HOST_UI_DIRS,
    moduleDirs: MODULE_DIRS,
    summary: {
      totalSamples: mergedSamples.length,
      passedSamples: mergedSamples.length - failedSamples.length,
      failedSamples: failedSamples.length,
      totalConsoleErrors,
      totalPageErrors
    },
    samples: mergedSamples
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`\nManifest written: ${path.relative(REPO_ROOT, manifestPath)}`);
  console.log(
    `Summary: ${manifest.summary.passedSamples}/${manifest.summary.totalSamples} passed, ` +
    `consoleErrors=${totalConsoleErrors}, pageErrors=${totalPageErrors}`
  );

  if (failedSamples.length > 0) {
    for (const f of failedSamples) {
      console.error(`FAILED ${f.path}:`, {
        nonBlank: f.nonBlank,
        rgbStdDev: f.rgbStdDev,
        consoleErrors: f.consoleErrors,
        pageErrors: f.pageErrors
      });
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
