#!/usr/bin/env node
/**
 * Chlora Interactive Offline WebUI Server (Wave D — Exact IPC & Binary Protocol Alignment)
 *
 * Serves all 16 CHLORA_HOST_UI_DIRS + webrtc-listener.html + /host-repair-canvas.html
 * over local HTTP with a stateful mock backend and exact binary frame endpoints:
 *   - /node-meters/ & /node-meters-batch/  (NMTR v1)
 *   - /analyzer-batch/                     (CRAB envelope -> NBL5 / SGP1 v4)
 *   - /nebula-frame/                       (NBL5)
 *   - /spectrogram-frame/                  (SGP1 v4)
 *   - /repair-data/<token>                 (DarkRoom Repair spectrogram + waveform)
 *   - /api/status                          (WebRTC Listener status JSON)
 *
 * Exact __JUCE__ IPC alignment:
 *   - requestGraphIRWaveform       -> mcHostIRWaveform (echoes requestId, sourceGraphLifetime, revision, viewKey)
 *   - loadGraphIR / editGraphIRChannelMapping -> mcHostIRImport / ChloraIrLoaderUI.receiveImport
 *   - requestGraphPresetPreview    -> mcHostState { action: 'graphPresetPreview', graphPresetPreview }
 *   - requestMultiGraphSnapshots   -> mcHostState { action: 'multiGraphSnapshots', snapshots }
 *   - fileGraphRepairAnalysis      -> dynamic /repair-data/<token> + state republish
 *
 * Standalone CLI usage:
 *   node .agents/skills/chlora-ui/scripts/serve_offline_chlora.mjs --port 17870
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '../../../..');

export const CHLORA_HOST_UI_DIRS = [
  'host/web-shell/ui',
  'draftroom/graph/ui',
  'draftroom/strip/ui',
  'draftroom/nodes/ui',
  'draftroom/ir-loader/ui',
  'draftroom/analyzers/common/ui',
  'draftroom/analyzers/level-meter/ui',
  'draftroom/analyzers/nebula/ui',
  'draftroom/analyzers/spectrogram/ui',
  'darkroom/workspace/ui',
  'darkroom/sources/ui',
  'darkroom/playback-monitor/ui',
  'darkroom/repair/ui',
  'audio-bridge/chloe-host/ui',
  'audio-bridge/device-io/ui',
  'meris/ui'
];

export const EXTRA_UI_FILES = [
  { urlPath: '/webrtc-listener.html', repoRel: 'network-audio/webrtc-core/ui/webrtc-listener.html' }
];

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

export function collectUiAssets() {
  const assets = new Map();
  function walk(rootDir, currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(rootDir, full);
      } else {
        const rel = '/' + path.relative(rootDir, full).split(path.sep).join('/');
        assets.set(rel, {
          bytes: fs.readFileSync(full),
          ext: path.extname(full).toLowerCase(),
          source: path.relative(REPO_ROOT, full)
        });
      }
    }
  }
  for (const rel of CHLORA_HOST_UI_DIRS) {
    const full = path.join(REPO_ROOT, rel);
    if (fs.existsSync(full)) walk(full, full);
  }
  for (const extra of EXTRA_UI_FILES) {
    const full = path.join(REPO_ROOT, extra.repoRel);
    if (fs.existsSync(full)) {
      assets.set(extra.urlPath, {
        bytes: fs.readFileSync(full),
        ext: path.extname(full).toLowerCase(),
        source: extra.repoRel
      });
    }
  }
  return assets;
}

export function makeDefaultRepairPacketBuffer(channelsCount = 4, bins = 512, columns = 256, rows = 128) {
  const perChannelBytes = bins * 8 + columns * rows;
  const buf = Buffer.alloc(channelsCount * perChannelBytes);
  let off = 0;
  for (let ch = 0; ch < channelsCount; ++ch) {
    for (let b = 0; b < bins; ++b) {
      const env =
        0.16 +
        0.58 *
          Math.abs(Math.sin(b * 0.045 + ch * 0.7)) *
          Math.exp(-Math.pow((b - bins * 0.45) / (bins * 0.35), 2));
      buf.writeFloatLE(-env * (0.85 + 0.15 * Math.sin(b * 0.31 + ch)), off);
      buf.writeFloatLE(env * (0.85 + 0.15 * Math.cos(b * 0.27 + ch)), off + 4);
      off += 8;
    }
    for (let c = 0; c < columns; ++c) {
      for (let r = 0; r < rows; ++r) {
        const normF = r / rows;
        const formants =
          Math.exp(-Math.pow((normF - 0.18) / 0.075, 2)) * 195 +
          Math.exp(-Math.pow((normF - 0.42) / 0.105, 2)) * 155 +
          Math.exp(-Math.pow((normF - 0.70) / 0.13, 2)) * 98;
        const mod = 0.55 + 0.45 * Math.sin(c * 0.08 + ch * 1.1 + normF * 6.0);
        buf[off++] = Math.max(0, Math.min(255, Math.round(formants * mod + (r < 8 ? 35 : 8))));
      }
    }
  }
  return buf;
}

function buildStandaloneBootstrapScript(initialStateJson) {
  return `<script>
(function(){
  if (typeof window.canvas === 'undefined') window.canvas = { dataset: {} };
  var listeners = new Map();
  var state = ${initialStateJson};
  function dispatch(name, payload) {
    var set = listeners.get(name);
    if (!set) return;
    Array.from(set).forEach(function(fn){ try { fn(payload); } catch(e) { console.error(e); } });
  }
  function publish() {
    dispatch('mcHostState', structuredClone(state));
    dispatch('mcHostSurfaceState', structuredClone(state));
  }
  window.__pushHostEvent = dispatch;
  window.__offlineState = state;
  window.__publishOfflineState = publish;
  window.__JUCE__ = {
    backend: {
      addEventListener: function(name, fn) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
        return [name, fn];
      },
      removeEventListener: function(tok) {
        if (Array.isArray(tok) && tok.length === 2) listeners.get(tok[0])?.delete(tok[1]);
      },
      emitEvent: function(channel, payload) {
        if (!payload || typeof payload !== 'object') return;
        var a = payload.action;
        if (a === 'ready' || a === 'surfaceReady') { queueMicrotask(publish); return; }
        if (a === 'setMode' && payload.mode) { state.mode = payload.mode; queueMicrotask(publish); return; }
        if (a === 'setStripMode' && payload.mode) { state.stripMode = payload.mode; queueMicrotask(publish); return; }
        if (a === 'setTheme') {
          if (payload.themeMode) state.themeMode = payload.themeMode;
          if (payload.darkPalette) state.darkPalette = payload.darkPalette;
          queueMicrotask(publish);
          return;
        }
        if (a === 'fileGraphRepairOpen' && state.fileGraph && state.fileGraph.repairs && state.fileGraph.repairs[0]) {
          state.fileGraph.repairs[0].open = true;
          queueMicrotask(publish);
          return;
        }
        if (a === 'fileGraphRepairClose' && state.fileGraph && state.fileGraph.repairs && state.fileGraph.repairs[0]) {
          state.fileGraph.repairs[0].open = false;
          queueMicrotask(publish);
          return;
        }
      }
    }
  };
  window.addEventListener('load', function(){ setTimeout(publish, 120); });
})();
</script>`;
}

export function createOfflineChloraServer({
  port = 0,
  host = '127.0.0.1',
  standaloneInject = false,
  standaloneInitialState = null,
  handlers = {}
} = {}) {
  const assets = collectUiAssets();
  const repairPackets = new Map();
  let frameHandlers = { ...handlers };

  function setFrameHandlers(next) {
    frameHandlers = { ...(next || {}) };
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', `http://${host}`);
      const rawPath = url.pathname;
      const pathname =
        rawPath === '/' || rawPath === '/host-repair-canvas.html'
          ? '/host-surface.html'
          : rawPath;

      if (pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (pathname === '/api/status') {
        const body = frameHandlers.apiStatus
          ? frameHandlers.apiStatus(url)
          : {
              codec: 'opus',
              sampleRate: 48000,
              channels: 2,
              bitrateKbps: 256,
              active: true,
              streamName: 'Chlora Studio Monitor'
            };
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(body));
        return;
      }

      if (pathname.startsWith('/repair-data/')) {
        const token = pathname.slice('/repair-data/'.length).split('?')[0];
        const pkt =
          repairPackets.get(token) ||
          (typeof frameHandlers.repairData === 'function' ? frameHandlers.repairData(token, url) : null);
        if (pkt) {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
          res.end(pkt);
          return;
        }
        res.writeHead(204);
        res.end();
        return;
      }

      const binaryRoutes = [
        ['/node-meters-batch/', 'nodeMetersBatch'],
        ['/node-meters/', 'nodeMeters'],
        ['/analyzer-batch/', 'analyzerBatch'],
        ['/spectrogram-frame/', 'spectrogramFrame'],
        ['/nebula-frame/', 'nebulaFrame'],
        ['/source-wave/', 'sourceWave'],
        ['/repair-mask/', 'repairMask'],
        ['/band/', 'band']
      ];

      for (const [prefix, handlerKey] of binaryRoutes) {
        if (pathname.startsWith(prefix)) {
          const fn = frameHandlers[handlerKey];
          if (typeof fn === 'function') {
            const payload = fn(pathname, url);
            if (payload) {
              const contentType =
                payload.contentType ||
                (Buffer.isBuffer(payload) || payload instanceof Uint8Array
                  ? 'application/octet-stream'
                  : 'application/json; charset=utf-8');
              const body =
                payload.body !== undefined
                  ? payload.body
                  : Buffer.isBuffer(payload) || payload instanceof Uint8Array
                    ? payload
                    : JSON.stringify(payload);
              res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
              res.end(body);
              return;
            }
          }
          res.writeHead(204);
          res.end();
          return;
        }
      }

      const entry = assets.get(pathname);
      if (entry) {
        if (standaloneInject && pathname === '/host-surface.html' && standaloneInitialState) {
          const html = entry.bytes.toString('utf8');
          const injected = html.replace(
            '<head>',
            '<head>\n' + buildStandaloneBootstrapScript(JSON.stringify(standaloneInitialState))
          );
          res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
          res.end(injected);
          return;
        }
        res.writeHead(200, {
          'Content-Type': MIME[entry.ext] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        res.end(entry.bytes);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found: ' + pathname);
    });

    server.on('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = addr.port;
      resolve({
        server,
        host,
        port: actualPort,
        baseUrl: `http://${host}:${actualPort}`,
        assets,
        repairPackets,
        setFrameHandlers,
        close: () => new Promise((r) => server.close(r))
      });
    });
  });
}

/**
 * Installs a stateful offline __JUCE__ backend bridge into a Playwright page.
 * Handles exact production IPC contracts:
 *   - requestGraphIRWaveform -> mcHostIRWaveform (echoes requestId, sourceGraphLifetime, revision, viewKey)
 *   - loadGraphIR / editGraphIRChannelMapping / requestGraphIRGroupImport -> onAction -> mcHostIRImport
 *   - requestGraphPresetPreview -> onAction -> mcHostState { action: 'graphPresetPreview', graphPresetPreview }
 *   - requestMultiGraphSnapshots -> onAction -> mcHostState { action: 'multiGraphSnapshots', snapshots }
 *   - fileGraphRepairAnalysis -> onAction -> dynamic /repair-data/<token>
 */
export async function installOfflineJuceBridge(page, { irWaveform = null, onAction = null } = {}) {
  if (typeof onAction === 'function') {
    await page.exposeFunction('__chloraOfflineOnAction', async (channel, payload) => {
      await onAction(channel, payload);
    });
  }

  await page.addInitScript(
    ({ irWf, hasOnAction }) => {
      // Upstream guard: host-surface.html:21950 graphFileSourceScope() references undeclared `canvas`
      // when currentGraphScope.bandId is empty (non-stacked DarkRoom).
      if (typeof window.canvas === 'undefined') {
        window.canvas = { dataset: {} };
      }

      const listeners = new Map();
      window.__emitted = [];

      window.__pushHostEvent = (name, payload) => {
        const set = listeners.get(name);
        if (!set) return;
        for (const fn of Array.from(set)) {
          fn(payload);
        }
      };

      window.__JUCE__ = {
        backend: {
          addEventListener(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
            return [name, fn];
          },
          removeEventListener(tok) {
            if (Array.isArray(tok) && tok.length === 2) {
              listeners.get(tok[0])?.delete(tok[1]);
            }
          },
          emitEvent(channel, payload) {
            window.__emitted.push({ channel, payload });
            // Default fast-path IR waveform reply when caller did not override via onAction
            if (
              !hasOnAction &&
              irWf &&
              payload &&
              payload.action === 'requestGraphIRWaveform'
            ) {
              const reply = Object.assign({}, irWf, {
                nodeKey: payload.nodeKey || irWf.nodeKey || '50',
                index: payload.index ?? 0,
                requestId: payload.requestId || '',
                sourceGraphLifetime: payload.sourceGraphLifetime || '',
                revision: payload.revision || irWf.revision || 'ir-hall-714-v1',
                viewKey: payload.viewKey || '',
                waveform: irWf
              });
              queueMicrotask(() => {
                window.__pushHostEvent('mcHostIRWaveform', reply);
                window.ChloraIrLoaderUI?.receiveWaveform?.(reply);
              });
            }
            if (hasOnAction && typeof window.__chloraOfflineOnAction === 'function') {
              window.__chloraOfflineOnAction(channel, payload);
            }
          }
        }
      };
    },
    { irWf: irWaveform, hasOnAction: typeof onAction === 'function' }
  );
}

// ---------------------------------------------------------------------------
// Standalone CLI entry point
// ---------------------------------------------------------------------------
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const portIdx = args.indexOf('--port');
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) || 17870 : 17870;

  let initialState = {
    mode: 'graph',
    stripMode: 'multiChannel',
    hasActiveSession: true,
    hostRun: true,
    bridgeOk: true,
    themeMode: 'light',
    darkPalette: 'graphite',
    inputChannels: 4,
    outputChannels: 4,
    insertChannels: 4,
    sessions: [{ id: 1, instanceId: 1, alive: true, active: true, trackName: 'Offline Studio Session' }],
    plugins: [],
    graphNodes: [],
    graphWires: [],
    graphGroups: [],
    graphComments: [],
    graphCablePins: [],
    graphModulations: [],
    fileGraph: { active: false }
  };

  try {
    const mod = await import('./offline_chlora_scenarios.mjs');
    if (typeof mod.makeOverviewGraphState === 'function') {
      initialState = mod.makeOverviewGraphState({ themeMode: 'light' });
    }
  } catch (_) {}

  const srv = await createOfflineChloraServer({
    port,
    standaloneInject: true,
    standaloneInitialState: initialState
  });
  console.log(`Chlora Offline WebUI server listening at ${srv.baseUrl}/host-surface.html (assets=${srv.assets.size})`);
  console.log(`WebRTC Listener preview: ${srv.baseUrl}/webrtc-listener.html`);
}
