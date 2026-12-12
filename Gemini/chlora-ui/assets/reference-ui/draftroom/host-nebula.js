(function () {
  "use strict";
  // Nebula is a project display, not a calibrated MiRA renderer. Fixed,
  // energy-conserving circular splats and 350 ms exponential persistence introduce no
  // invented motion. The inner circle is a guide, never an exclusion mask.
  // Display persistence only. The 2026-10-19 same-route pulse comparison showed
  // .65 s retaining visible energy for several seconds after MiRA had faded.
  // Keep this independent of spectral analysis and the 400 ms phase smoothing.
  // Double spatial sampling and integrate the final display pixel footprint.
  // Particle edges use compact coverage; there is no grain texture or Gaussian cloud blur.
  // 2026-11-07: colour stays on the 192 band grid; opacity uses a 768 density plane, about
  // one device pixel per grain at the node's display size, while band mixing stays smooth.
  var SIDE = 192, FINE_SIDE = 768, DOMAIN = 191/159, PLOT_FIT = 1.045, BANDS = 8, TAU = .08, HISTORY_SECONDS = 8, PERIOD = 1000 / 120, POLL_PERIOD = 1000 / 120, DETAIL_POLL_PERIOD = 1000 / 60, DETAIL_PHASE_PERIOD = 1000 / 60, OVERVIEW_PHASE_POLL_PERIOD = 1000 / 28, UNFOCUSED_PERIOD = 1000 / 30, PHASE_TOL_MS = 1.5, INNER = .5, DIRECTION_EPSILON = 1e-6;
  var IS_LE = (new Uint8Array(new Uint32Array([1]).buffer)[0] === 1);
  // For elevation projections (projection === 1, z >= 0), splat writes only y <= 98
  // and contourSplat writes only y <= 95; rows 105..191 are guaranteed strictly zero.
  var FRONT_MAX_SCAN_Y = 104, FRONT_SCAN_LEN = 105 * SIDE;
  function frontMaxScanY(side) {
    return side === 96 ? 53 : side === 64 ? 36 : FRONT_MAX_SCAN_Y;
  }
  function frontScanLen(side) {
    return side === 96 ? 54 * 96 : side === 64 ? 37 * 64 : FRONT_SCAN_LEN;
  }
  function detailOwnerForMode(detailIndex, count, coalesced2) {
    if (coalesced2 && count === 7) return (detailIndex === 0 || detailIndex === 2) ? 2 : 3;
    return rasterOwner(detailIndex + 1, count);
  }
  function gpuGridSide(scale) {
    if (scale >= 1.5) return SIDE;
    if (scale >= 1.0) return 96;
    return 64;
  }
  function gpuParticleStride(scale) {
    return 1;
  }
  function hasAnyEnergy(s) {
    if (!s) return false;
    if (s.energy > 0 || s.contourEnergy > 0) return true;
    var dets = s.details;
    if (dets && dets.length) {
      for (var i = 0; i < dets.length; ++i) {
        var g = dets[i];
        if (g && (g.energy > 0 || g.contourEnergy > 0)) return true;
      }
    }
    return false;
  }
  function hasActiveCloudInput(s) {
    if (!s) return false;
    if (s.cloudInputPresent && (s.cloudInputPresent[0] || s.cloudInputPresent[1])) return true;
    var dets = s.details;
    if (dets && dets.length) {
      for (var i = 0; i < dets.length; ++i) {
        var g = dets[i];
        if (g && g.cloudInputPresent && (g.cloudInputPresent[0] || g.cloudInputPresent[1])) return true;
      }
    }
    return false;
  }
  var BP_MIN_HZ = 20, BP_MAX_HZ = 22050, BP_LOW_MAX_HZ = 20000, BP_HIGH_MIN_HZ = 25;
  var BP_LOG_MIN = Math.log(BP_MIN_HZ), BP_LOG_SPAN = Math.log(BP_MAX_HZ / BP_MIN_HZ);
  var BP_MIN_FRAC = (0.25 * Math.LN2) / BP_LOG_SPAN;
  var BP_DEFAULT_HALF_FRAC = (0.75 * Math.LN2) / BP_LOG_SPAN;
  function hzToBpFrac(hz) {
    var clamped = Math.max(BP_MIN_HZ, Math.min(BP_MAX_HZ, Number(hz) || BP_MIN_HZ));
    return Math.max(0, Math.min(1, (Math.log(clamped) - BP_LOG_MIN) / BP_LOG_SPAN));
  }
  function bpFracToHz(frac) {
    var f = Math.max(0, Math.min(1, Number(frac) || 0));
    return Math.exp(BP_LOG_MIN + f * BP_LOG_SPAN);
  }
  function roundBpHz(hz) {
    var clamped = Math.max(BP_MIN_HZ, Math.min(BP_MAX_HZ, Number(hz) || BP_MIN_HZ));
    if (clamped < 100) return Math.round(clamped * 10) / 10;
    if (clamped < 1000) return Math.round(clamped);
    return Math.round(clamped / 10) * 10;
  }
  function normalizeBandPass(lowHz, highHz) {
    var lo = Number.isFinite(lowHz) ? Math.max(BP_MIN_HZ, Math.min(BP_LOW_MAX_HZ, lowHz)) : BP_MIN_HZ;
    var hi = Number.isFinite(highHz) ? Math.max(BP_HIGH_MIN_HZ, Math.min(BP_MAX_HZ, highHz)) : BP_MAX_HZ;
    if (!(lo < hi)) { lo = BP_MIN_HZ; hi = BP_MAX_HZ; }
    return { lowHz: lo, highHz: hi };
  }
  function formatBpFreq(hz) {
    var v = Math.max(BP_MIN_HZ, Math.min(BP_MAX_HZ, Number(hz) || BP_MIN_HZ));
    if (v >= 1000) {
      var k = v / 1000;
      return (k >= 10 ? k.toFixed(1) : k.toFixed(1)).replace(/\.0$/, "") + "k";
    }
    return String(Math.round(v));
  }
  function formatBpReadout(enabled, lowHz, highHz) {
    if (!enabled) return "Full";
    var n = normalizeBandPass(lowHz, highHz);
    if (n.highHz < 1000) return Math.round(n.lowHz) + "\u2013" + Math.round(n.highHz) + " Hz";
    return formatBpFreq(n.lowHz) + "\u2013" + formatBpFreq(n.highHz);
  }
  function computePlotGeometry(width, height, projection) {
    var radius, cx = width * .5, cy;
    if (projection) {
      radius = Math.max(1, Math.min((width - 10) / (2 * PLOT_FIT), (height - 20) / 1.09));
      cy = (height + radius - 8) * .5;
    } else {
      radius = Math.max(1, Math.min((width - 10) / (2 * PLOT_FIT), (height - 12) / (2 * PLOT_FIT)));
      cy = height * .5;
    }
    return { radius: radius, cx: cx, cy: cy, inner: radius * INNER };
  }
  function renderDpr() {
    if (typeof window === "object" && window && typeof window.ChloraRenderScale === "function") {
      var s = Number(window.ChloraRenderScale());
      if (Number.isFinite(s)) return Math.max(0.5, Math.min(3, s));
    }
    return Math.min((typeof window === "object" && window && window.devicePixelRatio) || 1, 2);
  }
  function scaledPixelBudget(baseLimit, dpr) {
    var ratio = Math.min(2, dpr) / 2;
    var scaled = Math.round(baseLimit * ratio * ratio);
    return Math.max(1, Math.min(baseLimit, scaled));
  }
  var masks = [new Uint8Array(SIDE*SIDE),new Uint8Array(SIDE*SIDE)];
  for(var my=0;my<SIDE;++my)for(var mx=0;mx<SIDE;++mx){var nx=mx*2/(SIDE-1)-1,ny=1-my*2/(SIDE-1),radius=Math.hypot(nx,ny),eligible=true;masks[0][my*SIDE+mx]=1;masks[1][my*SIDE+mx]=1;}
  var STOPS = [[20,"sub"],[60,"bass"],[250,"low-mid"],[500,"mid"],[2000,"presence"],[6000,"high"],[12000,"air"],[22050,"ultra"]];
  // Same eight stops as the Spectrogram fill. Used only when the stylesheet is absent.
  var DARK = ["#f8b2c6","#f6b699","#e7c04a","#99d476","#2edcc3","#7ed1f1","#b3c5fa","#dfbaf0"];
  var LIGHT = ["#d16e8f","#d2764a","#b18e16","#6ea34e","#21a895","#1fa0c8","#768eda","#af78c8"];
  var PHASE_DARK = ["#E5484D","#8A8A8A","#3E8BFF"], PHASE_LIGHT = ["#E5484D","#8A8A8A","#3E8BFF"];
  var states = new Map(), bindings = new WeakMap(), reads = new Map(), layoutEditor = null, rampEditor = null, listening = false, styleObserver = null, styleVersion = 0;
  function normalizeBandId(bandId) { return typeof bandId === "string" && bandId !== "" ? bandId : ""; }
  function makeStateKey(nodeKey, bandId) { var b = normalizeBandId(bandId); return (b ? b + "::" : "") + String(nodeKey); }
  function lookupState(key, bandId) {
    if (key == null) return null;
    var raw = String(key);
    if (typeof bandId === "string" && bandId !== "") return states.get(makeStateKey(raw, bandId)) || null;
    return states.get(raw) || null;
  }
  function syncDetailOpenFlag() {
    if (typeof window !== "object" || !window) return;
    var open = false;
    states.forEach(function (s) { if (!s.disposed && detailsActive(s)) open = true; });
    window.__chloraNebulaDetailOpen = open;
  }
  syncDetailOpenFlag();
  function nowMs() { return window.performance ? window.performance.now() : Date.now(); }
  function attribute(el, name, value) { if(el.getAttribute(name)!==String(value))el.setAttribute(name,String(value)); }
  function assign(el, name, value) { if(el[name]!==value){el[name]=value;
    if(name==="checked" && el.type==="checkbox" && window.ChloraCheckboxUI)window.ChloraCheckboxUI.sync();
  } }
  function text(el, value) { if (el && el.textContent !== value) el.textContent = value; }
  function snapshot(helpers) { try { return JSON.parse(JSON.stringify(helpers.gestureContext ? helpers.gestureContext() : {})); } catch (_) { return null; } }
  function sameContext(s, context) {
    if (!context) return false;
    try { var match = s.helpers.contextMatches || s.helpers.gestureContextMatches;
      return match ? !!match(context) : JSON.stringify(snapshot(s.helpers)) === JSON.stringify(context);
    } catch (_) { return false; }
  }
  function captureKey(node) {var c=node.nebula||{};return JSON.stringify([String(c.inputSource||"graph"),String(c.captureIdentity||"")]);}
  function capturedNode(node) {return Object.assign({},node,{nebula:Object.assign({},node.nebula||{})});}
  function live(s) {
    if (s.disposed || states.get(s.key) !== s || !sameContext(s, s.context) || !s.helpers.nodeByIndex) return false;
    var node = s.helpers.nodeByIndex(s.index);
    return !!node && node.isNebula === true && String(node.nodeKey) === s.nodeKey && captureKey(node)===s.captureKey;
  }
  function listen(owner, target, name, fn, options) { target.addEventListener(name, fn, options); owner.listeners.push([target,name,fn,options]); }
  function unlisten(owner) { owner.listeners.forEach(function (v) { v[0].removeEventListener(v[1],v[2],v[3]); }); owner.listeners.length = 0; }
  var SMOOTH_CHOICES = [["0.35","Fast"],["0.65","Medium"],["1","Slow"]];
  var LINK_CHOICES = [["adjacent","Lite"],["all","All"]];
  function choiceMarkup(name,label,choices) {
    return '<span class="nebula-choice-control" '+name+' role="radiogroup" aria-label="'+label+'">'+choices.map(function(row){
      return '<button type="button" role="radio" aria-checked="false" tabindex="-1" data-nebula-choice="'+row[0]+'">'+row[1]+'</button>';
    }).join("")+'</span>';
  }
  function syncChoice(group,value,inactive) {
    var off=!!inactive;
    if(!group||group.getAttribute("data-nebula-choice-value")===value&&group.getAttribute("data-nebula-choice-inactive")===String(off))return;
    attribute(group,"data-nebula-choice-value",value);
    attribute(group,"data-nebula-choice-inactive",String(off));
    var buttons=Array.from(group.querySelectorAll("button")),known=buttons.some(function(button){return button.getAttribute("data-nebula-choice")===value;});
    buttons.forEach(function(button,i){var selected=button.getAttribute("data-nebula-choice")===value;
      attribute(button,"aria-checked",String(selected));attribute(button,"tabindex",!off&&(selected||!known&&i===0)?"0":"-1");
    });
  }
  function bindChoice(s,view,group,changed) {
    var buttons=Array.from(group.querySelectorAll("button"));
    function choose(index) {
      if(!live(s))return;
      var button=buttons[index],value=button.getAttribute("data-nebula-choice");button.focus({preventScroll:true});
      if(group.getAttribute("data-nebula-choice-value")===value)return;
      syncChoice(group,value);changed(value);
    }
    buttons.forEach(function(button,index){
      listen(view,button,"click",function(e){e.stopPropagation();choose(index);});
      listen(view,button,"keydown",function(e){
        if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
        var next=e.key==="Home"?0:e.key==="End"?buttons.length-1:
          e.key==="ArrowRight"||e.key==="ArrowDown"?(index+1)%buttons.length:
          e.key==="ArrowLeft"||e.key==="ArrowUp"?(index+buttons.length-1)%buttons.length:-1;
        if(next<0)return;e.preventDefault();e.stopPropagation();choose(next);
      });
    });
  }
  function chartMarkup() {
    return '<div class="nebula-plots" data-nebula-plots><figure class="nebula-projection"><canvas width="0" height="0" data-nebula-top data-nebula-phase-view="false" role="img" aria-label="Top spatial field; inner and outer reference rings"></canvas></figure>' +
      '<figure class="nebula-projection"><canvas width="0" height="0" data-nebula-front data-nebula-phase-view="false" role="img" aria-label="Front upper spatial field with closed inner and outer reference semicircles"></canvas></figure></div>' +
      '<div class="nebula-analysis" data-nebula-analysis hidden>' + detailMarkup() + '</div>' +
      '<div class="nebula-controls" data-graph-parameter-control><div class="nebula-controls-left"><button type="button" class="nebula-format-button" data-nebula-format data-nebula-input aria-haspopup="menu" aria-label="Channel format">Connect input</button><button type="button" class="nebula-angles-button" data-nebula-angles data-ui-action="momentary" aria-label="Edit Jelly speaker angles" aria-description="Calibrate speaker directions">Angles…</button></div>' +
      '<div class="nebula-controls-right"><label aria-description="Show the sustained field outline"><input type="checkbox" data-nebula-outline aria-label="Show Jelly outline">Outline</label><div class="nebula-smooth-label" aria-description="How quickly particles and the outline respond">'+choiceMarkup("data-nebula-smooth","Jelly response speed",SMOOTH_CHOICES)+'<output class="nebula-smooth-custom" data-nebula-smooth-custom hidden></output></div></div></div>' +
      '<div class="nebula-phase" data-nebula-phase role="img" aria-label="Phase correlation with 400 millisecond display smoothing; never used for position" aria-description="Pairs: magnitude-product-weighted phase cosine. All L/R: correlation of summed left and right non-LFE signals; center excluded. 400 ms display smoothing."></div>' +
      '<div class="nebula-bandpass" data-nebula-bandpass data-graph-parameter-control data-bp-enabled="false">' +
      '<button type="button" class="nebula-bp-toggle" data-nebula-bp-toggle aria-pressed="false" aria-label="Toggle Jelly band-pass filter" aria-description="24 dB/oct low-cut and high-cut frequency band-pass; also filters linked Level Meters sharing this signal source">BP</button>' +
      '<div class="nebula-bp-track" data-nebula-bp-track role="group" tabindex="0" aria-label="Jelly frequency band-pass range" aria-description="Drag window to slide frequency band, drag edges to adjust 24 dB/oct low-cut and high-cut, double-click to disable">' +
      '<div class="nebula-bp-bar"><div class="nebula-bp-gradient"></div><div class="nebula-bp-scrim nebula-bp-scrim-low" data-nebula-bp-scrim-low></div><div class="nebula-bp-scrim nebula-bp-scrim-high" data-nebula-bp-scrim-high></div></div>' +
      '<div class="nebula-bp-window" data-nebula-bp-window><span class="nebula-bp-handle nebula-bp-handle-low" data-nebula-bp-handle="low" aria-hidden="true"></span><span class="nebula-bp-handle nebula-bp-handle-high" data-nebula-bp-handle="high" aria-hidden="true"></span></div>' +
      '</div><span class="nebula-bp-readout" data-nebula-bp-readout aria-live="off">Full</span></div>' +
      '<div class="nebula-footer" data-nebula-footer hidden><span class="nebula-status" data-nebula-status></span></div>';
  }
  var DETAIL_NAMES=["Ground", "Height", "Front", "Mid", "Rear"];
  function detailMarkup(){
    function figure(i){return '<figure class="nebula-projection nebula-detail"><figcaption>'+DETAIL_NAMES[i]+'<span data-nebula-detail-count="'+i+'"></span><button type="button" class="nebula-solo" data-nebula-solo="'+i+'" aria-label="Solo '+DETAIL_NAMES[i]+' channels" aria-pressed="false">Solo</button></figcaption><canvas width="0" height="0" data-nebula-detail="'+i+'" data-nebula-phase-view="false" role="img"></canvas></figure>';}
    return '<section class="nebula-details" data-nebula-details aria-label="Independent channel groups" hidden><div class="nebula-detail-top">'+[0,1].map(figure).join("")+'</div><div class="nebula-detail-elevation">'+[2,3,4].map(figure).join("")+'</div></section>';
  }
  function markup() {
    return '<div class="graph-node-label"><strong data-graph-node-title>Jelly</strong>' +
      '<div class="nebula-node-header-controls" data-nebula-header-controls data-graph-parameter-control>' +
      '<div class="nebula-header-links" data-nebula-phase-links-wrap data-nebula-links-visible="false" aria-hidden="true" hidden>' + choiceMarkup("data-nebula-links","Phase link selection",LINK_CHOICES) + '</div>' +
      '<label class="nebula-details-toggle nebula-phase-toggle" data-nebula-phase-wrap aria-description="Overlay measured inter-channel correlation on detailed views" hidden><input type="checkbox" data-nebula-phase-mode aria-label="Jelly Phase mode"><span>Phase</span></label>' +
      '<button type="button" class="nebula-detail-toggle nebula-expand" data-nebula-expand data-nebula-detail-toggle data-graph-parameter-control aria-label="Toggle Jelly Detail view" aria-pressed="false" aria-expanded="false">Detail</button>' +
      '</div></div>' +
      '<div class="graph-nebula" data-graph-parameter-control>' + chartMarkup() + '</div>';
  }
  function compactHalfLut() {
    var lut = compactHalfLut._lut;
    if (lut) return lut;
    lut = compactHalfLut._lut = new Float32Array(0x7C00);
    for (var i = 0; i <= 0x7BFF; ++i) {
      var exp = (i >>> 10) & 0x1F, mant = i & 0x3FF;
      lut[i] = exp === 0 ? (mant * 5.960464477539063e-8) : Math.pow(2, exp - 15) * (1 + mant / 1024);
    }
    return lut;
  }
  function validCompactParticle(d, o) {
    var w0 = d.getUint32(o, true), w1 = d.getUint32(o + 4, true);
    var qx12 = w0 & 0xFFF, qy12 = (w0 >>> 12) & 0xFFF, qz12 = ((w1 & 0xF) << 8) | (w0 >>> 24);
    if (qx12 > 4094 || qy12 > 4094 || qz12 > 4094) return false;
    var band = (w1 >>> 13) & 7, f16 = w1 >>> 16;
    if (band > 6 || f16 > 0x7BFF) return false;
    var inv = 1 / 2047, qx = (qx12 - 2047) * inv, qy = (qy12 - 2047) * inv, qz = (qz12 - 2047) * inv;
    return qx * qx + qy * qy + qz * qz <= 1.002;
  }
  function validParticlesCompact(u32, count) {
    var inv = 1 / 2047;
    for (var p = 0, o = 0; p < count; ++p, o += 2) {
      var w0 = u32[o], w1 = u32[o + 1];
      var qx12 = w0 & 0xFFF, qy12 = (w0 >>> 12) & 0xFFF, qz12 = ((w1 & 0xF) << 8) | (w0 >>> 24);
      if (qx12 > 4094 || qy12 > 4094 || qz12 > 4094) return false;
      if (((w1 >>> 13) & 7) > 6 || (w1 >>> 16) > 0x7BFF) return false;
      var qx = (qx12 - 2047) * inv, qy = (qy12 - 2047) * inv, qz = (qz12 - 2047) * inv;
      if (qx * qx + qy * qy + qz * qz > 1.002) return false;
    }
    return true;
  }
  function validParticle(d,o,hasDirection,rate) {
    var x=d.getFloat32(o,true),y=d.getFloat32(o+4,true),z=d.getFloat32(o+8,true),hz=d.getFloat32(o+12,true),db=d.getFloat32(o+16,true),v=d.getFloat32(o+20,true);
    var qx=hasDirection?d.getFloat32(o+24,true):0,qy=hasDirection?d.getFloat32(o+28,true):0,qz=hasDirection?d.getFloat32(o+32,true):0;
    // Float32 sums cannot overflow a JS double; this rejects every NaN/Inf
    // without allocating short-lived arrays for each of the thousands of bins.
    return Number.isFinite(x+y+z+hz+db+v+qx+qy+qz)&&Math.abs(x)<=1.00001&&Math.abs(y)<=1.00001&&Math.abs(z)<=1.00001&&hz>0&&hz<=rate*.5+.01&&v>=0&&v<=1.00001&&qx*qx+qy*qy+qz*qz<=1.000002000001;
  }
  function validParticlesF32(fa,count,rate) {
    var maxHz=rate*.5+.01;
    for(var p=0,o=0;p<count;++p,o+=9){
      var x=fa[o],y=fa[o+1],z=fa[o+2],hz=fa[o+3],db=fa[o+4],v=fa[o+5],qx=fa[o+6],qy=fa[o+7],qz=fa[o+8];
      if(!(Number.isFinite(x+y+z+hz+db+v+qx+qy+qz)&&Math.abs(x)<=1.00001&&Math.abs(y)<=1.00001&&Math.abs(z)<=1.00001&&hz>0&&hz<=maxHz&&v>=0&&v<=1.00001&&qx*qx+qy*qy+qz*qz<=1.000002000001))return false;
    }
    return true;
  }
  function decode(buffer, verified, skipMeta) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 32 || buffer.byteLength > 8137696) return null;
    var d = new DataView(buffer), count = d.getUint32(16,true), version = d.getUint32(4,true);
    var isCompact = version === 7 || version === 8, isDetailed = version === 6 || version === 8;
    var stride = isCompact ? 8 : (version >= 3 ? 36 : 24);
    var header = isDetailed ? 104 : (version === 5 || version === 7 ? 96 : 80);
    var magic = d.getUint32(0,true);
    var validMagic = (version===8&&magic===0x384c424e)||(version===7&&magic===0x374c424e)||(version===6&&magic===0x364c424e)||(version===5&&magic===0x354c424e)||(version===4&&magic===0x344c424e)||(version===3&&magic===0x334c424e)||(version===2&&magic===0x324c424e);
    if (!isDetailed && buffer.byteLength > 2237632 || !validMagic || d.getUint32(8,true) !== 32 || d.getUint32(12,true) !== header || count > 8 || d.getUint32(24,true) || d.getUint32(28,true)) return null;
    var frames = [], at = 32, generations = new Set(), previous = null;
    for (var n = 0; n < count; ++n) {
      if (at + header > buffer.byteLength) return null;
      var f = { version:version,stride:stride,sequence:d.getBigUint64(at,true), endSample:d.getBigUint64(at+8,true), sampleRate:d.getFloat64(at+16,true), age:d.getFloat64(at+24,true),
        generation:d.getUint32(at+32,true), channels:d.getUint32(at+36,true), mapped:d.getUint32(at+40,true),
        particleCount:d.getUint32(at+44,true), phaseCount:d.getUint32(at+48,true), drops:d.getUint32(at+52,true), sanitized:d.getUint32(at+56,true),
        acquisitionMs:d.getFloat64(at+64,true), duration:d.getFloat64(at+72,true), offset:at+header, data:d,
        correlationCount:version>=5?d.getUint32(at+80,true):0,correlationEndSample:version>=5?d.getBigUint64(at+88,true):0n,detailCount:isDetailed?d.getUint32(at+96,true):0 };
      var pending = f.sequence === 0n && f.channels === 0 && !f.mapped && !f.particleCount && !f.phaseCount&&!f.correlationCount;
      if (d.getUint32(at+60,true) || f.mapped > 1 || f.channels > 128 || (!pending && (!f.channels || f.sequence === 0n)) ||
          !Number.isFinite(f.sampleRate) || (pending ? f.sampleRate < 0 : f.sampleRate <= 0) ||
          !Number.isFinite(f.age) || f.age < 0 || !Number.isFinite(f.age*1000) || !Number.isFinite(f.acquisitionMs) || f.acquisitionMs < 0 ||
          !Number.isFinite(f.duration) || f.duration < 0 || (!pending && (f.duration <= 0 || f.duration > 8)) || f.particleCount > 4097 || f.phaseCount > (version>=4?129:128) ||
          f.correlationCount>8128 || f.correlationCount&&f.correlationCount!==f.channels*(f.channels-1)/2 ||
          f.correlationEndSample>f.endSample || f.correlationCount&&f.correlationEndSample===0n || version>=5&&d.getUint32(at+84,true)||isDetailed&&(d.getUint32(at+100,true)||f.detailCount!==0&&f.detailCount!==5)||f.detailCount&&(!f.mapped||pending)) return null;
      if (previous && f.generation === previous.generation && f.sequence <= previous.sequence) return null;
      if (!previous || f.generation !== previous.generation) { if (generations.has(f.generation)) return null; generations.add(f.generation); }
      at += header;
      if (at + f.particleCount*stride + (f.phaseCount+f.correlationCount)*16 > buffer.byteLength) return null;
      var fastF32 = typeof IS_LE !== "undefined" && IS_LE && typeof validParticlesF32 === "function";
      f.f32 = null; f.u32 = null;
      if (isCompact) {
        if (fastF32 && f.particleCount > 0 && ((d.byteOffset + at) & 3) === 0) {
          f.u32 = new Uint32Array(d.buffer, d.byteOffset + at, f.particleCount * 2);
          if (!verified && !validParticlesCompact(f.u32, f.particleCount)) return null;
        } else {
          if (!verified) for (var pc = 0; pc < f.particleCount; ++pc) if (!validCompactParticle(d, at + pc * 8)) return null;
        }
      } else if (fastF32 && stride === 36 && f.particleCount > 0 && ((d.byteOffset + at) & 3) === 0) {
        f.f32 = new Float32Array(d.buffer, d.byteOffset + at, f.particleCount * 9);
        if (!verified && !validParticlesF32(f.f32, f.particleCount, f.sampleRate)) return null;
      } else {
        if (!verified) for(var p=0;p<f.particleCount;++p)if(!validParticle(d,at+p*stride,version>=3,f.sampleRate))return null;
      }
      at += f.particleCount*stride; f.phases=[]; f.correlations=[];
      if (skipMeta) {
        at += (f.phaseCount + f.correlationCount) * 16;
      } else {
        for (var q=0; q<f.phaseCount; ++q) {
          var a=d.getUint32(at,true), b=d.getUint32(at+4,true), valid=d.getUint32(at+8,true), correlation=d.getFloat32(at+12,true); at+=16;
          var aggregate=version>=4&&a===4294967295&&b===4294967295;
          if (!verified && ((!aggregate&&(a>=f.channels || b>=f.channels || a===b)) || valid>1 || !Number.isFinite(correlation) || Math.abs(correlation)>1.00001)) return null;
          f.phases.push({a:a,b:b,aggregate:aggregate,valid:!!valid,correlation:correlation});
        }
        var pairs=verified?null:new Set();
        for(var q=0;q<f.correlationCount;++q){var a=d.getUint32(at,true),b=d.getUint32(at+4,true),valid=d.getUint32(at+8,true),value=d.getFloat32(at+12,true);at+=16;
          if(!verified&&(a>=b||b>=f.channels||pairs.has(a*128+b)||valid>1||!Number.isFinite(value)||Math.abs(value)>1.00001))return null;
          if(pairs)pairs.add(a*128+b);f.correlations.push({a:a,b:b,valid:!!valid,correlation:Math.max(-1,Math.min(1,value))});}
      }
      f.details=[];
      var dStride = isCompact ? 8 : 36;
      for(var group=0;group<f.detailCount;++group){
        if(at+8>buffer.byteLength)return null;
        var id=d.getUint32(at,true),points=d.getUint32(at+4,true);at+=8;
        if(id!==group||points>4097||at+points*dStride>buffer.byteLength)return null;
        var detail={id:id,offset:at,particleCount:points,stride:dStride,data:d,f32:null,u32:null};
        if (isCompact) {
          if (fastF32 && points > 0 && ((d.byteOffset + at) & 3) === 0) {
            detail.u32 = new Uint32Array(d.buffer, d.byteOffset + at, points * 2);
            if (!verified && !validParticlesCompact(detail.u32, points)) return null;
          } else {
            if (!verified) for (var pd = 0; pd < points; ++pd) if (!validCompactParticle(d, at + pd * 8)) return null;
          }
        } else if (fastF32 && points > 0 && ((d.byteOffset + at) & 3) === 0) {
          detail.f32 = new Float32Array(d.buffer, d.byteOffset + at, points * 9);
          if (!verified && !validParticlesF32(detail.f32, points, f.sampleRate)) return null;
        } else {
          if(!verified)for(var p=0;p<points;++p)if(!validParticle(d,at+p*36,true,f.sampleRate))return null;
        }
        at+=points*dStride;f.details.push(detail);
      }
      frames.push(f); previous=f;
    }
    return at === buffer.byteLength ? {frames:frames,historyDrops:d.getUint32(20,true)} : null;
  }
  // Header-only packet layout validation for main-thread Worker dispatch.
  // Skips per-particle validParticle() loops and phase/correlation object
  // allocations on the main thread; each Worker validates its owned particles
  // and records on its own CPU thread before mutating any analysis state.
  function decodePacketLayout(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 32 || buffer.byteLength > 8137696) return null;
    var d = new DataView(buffer), count = d.getUint32(16,true), version = d.getUint32(4,true);
    var isCompact = version === 7 || version === 8, isDetailed = version === 6 || version === 8;
    var stride = isCompact ? 8 : (version >= 3 ? 36 : 24);
    var header = isDetailed ? 104 : (version === 5 || version === 7 ? 96 : 80);
    var magic = d.getUint32(0,true);
    var validMagic = (version===8&&magic===0x384c424e)||(version===7&&magic===0x374c424e)||(version===6&&magic===0x364c424e)||(version===5&&magic===0x354c424e)||(version===4&&magic===0x344c424e)||(version===3&&magic===0x334c424e)||(version===2&&magic===0x324c424e);
    if (!isDetailed && buffer.byteLength > 2237632 || !validMagic || d.getUint32(8,true) !== 32 || d.getUint32(12,true) !== header || count > 8 || d.getUint32(24,true) || d.getUint32(28,true)) return null;
    var frames = [], at = 32, generations = new Set(), previous = null;
    for (var n = 0; n < count; ++n) {
      if (at + header > buffer.byteLength) return null;
      var f = { version:version, stride:stride, sequence:d.getBigUint64(at,true), endSample:d.getBigUint64(at+8,true), sampleRate:d.getFloat64(at+16,true), age:d.getFloat64(at+24,true),
        generation:d.getUint32(at+32,true), channels:d.getUint32(at+36,true), mapped:d.getUint32(at+40,true),
        particleCount:d.getUint32(at+44,true), phaseCount:d.getUint32(at+48,true), drops:d.getUint32(at+52,true), sanitized:d.getUint32(at+56,true),
        acquisitionMs:d.getFloat64(at+64,true), duration:d.getFloat64(at+72,true), offset:at+header,
        correlationCount:version>=5?d.getUint32(at+80,true):0, correlationEndSample:version>=5?d.getBigUint64(at+88,true):0n, detailCount:isDetailed?d.getUint32(at+96,true):0, details:[] };
      var pending = f.sequence === 0n && f.channels === 0 && !f.mapped && !f.particleCount && !f.phaseCount && !f.correlationCount;
      if (d.getUint32(at+60,true) || f.mapped > 1 || f.channels > 128 || (!pending && (!f.channels || f.sequence === 0n)) ||
          !Number.isFinite(f.sampleRate) || (pending ? f.sampleRate < 0 : f.sampleRate <= 0) ||
          !Number.isFinite(f.age) || f.age < 0 || !Number.isFinite(f.age*1000) || !Number.isFinite(f.acquisitionMs) || f.acquisitionMs < 0 ||
          !Number.isFinite(f.duration) || f.duration < 0 || (!pending && (f.duration <= 0 || f.duration > 8)) || f.particleCount > 4097 || f.phaseCount > (version>=4?129:128) ||
          f.correlationCount > 8128 || f.correlationCount && f.correlationCount !== f.channels*(f.channels-1)/2 ||
          f.correlationEndSample > f.endSample || f.correlationCount && f.correlationEndSample === 0n || version>=5 && d.getUint32(at+84,true) || isDetailed && (d.getUint32(at+100,true) || f.detailCount!==0 && f.detailCount!==5) || f.detailCount && (!f.mapped || pending)) return null;
      if (previous && f.generation === previous.generation && f.sequence <= previous.sequence) return null;
      if (!previous || f.generation !== previous.generation) { if (generations.has(f.generation)) return null; generations.add(f.generation); }
      at += header;
      var bodyBytes = f.particleCount * stride + (f.phaseCount + f.correlationCount) * 16;
      if (at + bodyBytes > buffer.byteLength) return null;
      at += bodyBytes;
      var dStride = isCompact ? 8 : 36;
      for (var group = 0; group < f.detailCount; ++group) {
        if (at + 8 > buffer.byteLength) return null;
        var id = d.getUint32(at,true), points = d.getUint32(at+4,true); at += 8;
        if (id !== group || points > 4097 || at + points * dStride > buffer.byteLength) return null;
        f.details.push({ id:id, offset:at, particleCount:points, stride:dStride });
        at += points * dStride;
      }
      frames.push(f); previous = f;
    }
    return at === buffer.byteLength ? { frames:frames, historyDrops:d.getUint32(20,true) } : null;
  }

  function clearEnergy(s) { if(rasterAccumulator)rasterAccumulator.flush(); s.cloudInputPresent=[false,false];s.cloudPresentation=null;s.displayScaleBaseMs=null;s.displayFieldScale=s.displayContourScale=1;s.workerFieldScale=1;s.density=null;s.contourCache=null;s.contours=null;s.blockShapes=null;s.gpuCloud=null;s.gpuContour=null;s.blockField=null;s.workerMoments=null;(s.details||[]).forEach(clearEnergy);(s.fields||[]).forEach(function (f) { if(f.length)f.fill(0); }); s.energy=0;s.contourEnergy=0;s.contourAcquiredMs=null;s.contourEndSample=null;if(s.contourHistory)s.contourHistory.forEach(function(f){if(f.length)f.fill(0);});if(s.contourFields)s.contourFields.forEach(function(f){if(f.length)f.fill(0);});if(s.contourExposureFields)s.contourExposureFields.forEach(function(f){if(f.length)f.fill(0);});if(s.densityFine)s.densityFine.forEach(function(f){if(f.length&&f._peak!==0)f.fill(0);f._peak=undefined;});s.fieldsZero=true;s.withheldFront=0;s.exposureDirty=[true,true]; s.dirty=true; }
  // The outline represents sustained directional occupancy, independently of
  // the faster cloud. These are display averages, not calibrated audio RMS.
  // MiRA Blending measures the cloud response; it is not the outline window.
  // contourSmoothing is the persisted Response setting. Fast's .04 s reproduces the
  // click and burst fade measured from MiRA at its default Blending of 3%: one
  // transient is gone within about .4 s. The outline stays slower at every setting.
  function responseSeconds(config) {
    var amount=config&&Number.isFinite(config.contourSmoothing)?config.contourSmoothing:.65;
    return amount>0&&amount<=.35?TAU*.5:amount>.65?TAU*2:TAU;
  }
  function outlineShown(config) { return !!config.contourSmoothing&&!config.outlineHidden; }
  function contourResponse(config) {
    var amount=config&&Number.isFinite(config.contourSmoothing)?config.contourSmoothing:.65;
    var seconds=amount<=.35?.6:amount<=.65?1.2:2.4;
    return [seconds,seconds];
  }
  function contourSeconds(config) { return contourResponse(config)[1]; }
  function rasterProjectionPlane(s,projection,size) {
    if(s.skipRaster||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return new Float32Array(0);
    var plane=new Float32Array(size);
    if(s.projectionOnly!=null&&s.projectionOnly!==projection&&typeof verifiedZeroPlanes==="object"&&verifiedZeroPlanes)verifiedZeroPlanes.add(plane);
    return plane;
  }
  // Keep the acquisition history separate from its aged display snapshot.
  // This lets retained frames advance the envelope in source order, including
  // when the worker receives several frames in one packet after a UI stall.
  function beginContour(s) {
    var gSide = (s.gridSide === 96 || s.gridSide === 64) ? s.gridSide : SIDE;
    if(rasterAccumulator&&gSide===SIDE)rasterAccumulator.flush();
    s.cloudInputPresent=[false,false];
    if(s.fieldsZero&&s.densityFine)s.densityFine.forEach(function(f){if(f._peak===undefined)f._peak=0;});
    var cells=gSide*gSide,bandCells=cells*BANDS,fScanLen=frontScanLen(gSide);
    if(!s.contourExposureFields||!s.contourExposureFields.length)s.contourExposureFields=[rasterProjectionPlane(s,0,bandCells),rasterProjectionPlane(s,1,bandCells)];
    if(!s.contourFields||!s.contourFields.length)s.contourFields=[rasterProjectionPlane(s,0,cells),rasterProjectionPlane(s,1,cells)];
    s.contourFields.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;if(projection===1&&f.length>fScanLen)f.fill(0,0,fScanLen);else f.fill(0);});s.contourEnergy=0;s.contourCache=null;
    if(rasterAccumulator&&gSide===SIDE)rasterAccumulator.bindGroup(s);
  }
  function finishContour(s,frame,acquisition,time) {
    var gSide = (s.gridSide === 96 || s.gridSide === 64) ? s.gridSide : SIDE;
    var cells=gSide*gSide,fScanLen=frontScanLen(gSide);
    if(!s.contourHistory||!s.contourHistory.length)s.contourHistory=[rasterProjectionPlane(s,0,cells),rasterProjectionPlane(s,1,cells)];
    var response=contourResponse(s.config),attack=-Math.expm1(-frame.duration/response[0]),release=-Math.expm1(-frame.duration/response[1]);
    var sourceGap=s.contourEndSample==null?0:Math.max(0,Number(frame.endSample-s.contourEndSample)/frame.sampleRate-frame.duration);
    var wallGap=s.contourAcquiredMs==null?0:Math.max(0,(acquisition-s.contourAcquiredMs)/1000-frame.duration);
    // Native acquisition is a worker clock estimate and may jitter within an
    // audio block. Source samples own continuous time; only a wall gap beyond
    // the existing 250 ms display jitter allowance adds a suspended interval.
    var gap=Math.exp(-Math.max(sourceGap,wallGap>.25?wallGap:0)/response[1]),age=Math.exp(-Math.max(0,time-acquisition)/1000/response[1]),energy=0,FLUSH_EPS=1e-9;
    for(var projection=0;projection<2;++projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)continue;
      var history=s.contourHistory[projection],target=s.contourFields[projection];
      var len=projection===1&&target.length>fScanLen?fScanLen:target.length;
      for(var i=0;i<len;++i){var h=history[i],t=target[i];if(h===0&&t===0)continue;var old=h*gap,next=old+(t-old)*(t>old?attack:release);if(next<FLUSH_EPS)next=0;history[i]=next;var aged=next*age;if(aged<FLUSH_EPS)aged=0;target[i]=aged;energy+=aged;}
    }
    s.contourEnergy=energy;s.contourAcquiredMs=acquisition;s.contourEndSample=frame.endSample;s.contourCache=null;
  }
  function rebaseContour(s,time) {
    (s.details||[]).forEach(function(group){rebaseContour(group,time);});
    if(s.contourFields){s.contourHistory=s.contourFields.map(function(f){return f.slice();});s.contourAcquiredMs=time;s.contourEndSample=s.frame?s.frame.endSample:null;}
  }
  function frameMass(config,frame) {
    if(!config.autoscale)return 1;
    var sum=0,count=frame.particleCount,fa=frame.f32,u32=frame.u32;
    if(frame.stride===8){
      var hLut=compactHalfLut();
      if(u32){for(var pc=0,oc=1;pc<count;++pc,oc+=2)sum+=hLut[u32[oc]>>>16];}
      else{var dc=frame.data,bc=frame.offset;for(var pc2=0;pc2<count;++pc2)sum+=hLut[dc.getUint32(bc+pc2*8+4,true)>>>16];}
    }else if(fa){for(var p=0,o=5;p<count;++p,o+=9)sum+=fa[o];}
    else{var d=frame.data,base=frame.offset,stride=frame.stride;for(var p2=0;p2<count;++p2)sum+=d.getFloat32(base+p2*stride+20,true);}
    return sum>0?1/sum:0;
  }
  var cloudConfigKeyCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function cloudConfigKey(config) {
    if (!config) return "";
    if (cloudConfigKeyCache) {
      var hit = cloudConfigKeyCache.get(config);
      if (hit && hit.d === config.detailsEnabled && hit.dg === config.detailGroups && hit.cs === config.contourSmoothing && hit.oh === config.outlineHidden && hit.au === config.autoscale && hit.mp === config.mapping && hit.ch === config.channels && hit.sp === config.speakers && hit.is === config.inputSource && hit.ci === config.captureIdentity) {
        return hit.key;
      }
      var k = JSON.stringify([config.detailsEnabled,config.detailGroups,config.contourSmoothing,config.outlineHidden,config.autoscale,config.mapping,config.channels,config.speakers,config.inputSource,config.captureIdentity]);
      if (hit) {
        hit.d = config.detailsEnabled; hit.dg = config.detailGroups; hit.cs = config.contourSmoothing; hit.oh = config.outlineHidden; hit.au = config.autoscale; hit.mp = config.mapping; hit.ch = config.channels; hit.sp = config.speakers; hit.is = config.inputSource; hit.ci = config.captureIdentity; hit.key = k;
      } else {
        cloudConfigKeyCache.set(config, { d: config.detailsEnabled, dg: config.detailGroups, cs: config.contourSmoothing, oh: config.outlineHidden, au: config.autoscale, mp: config.mapping, ch: config.channels, sp: config.speakers, is: config.inputSource, ci: config.captureIdentity, key: k });
      }
      return k;
    }
    return JSON.stringify([config.detailsEnabled,config.detailGroups,config.contourSmoothing,config.outlineHidden,config.autoscale,config.mapping,config.channels,config.speakers,config.inputSource,config.captureIdentity]);
  }
  var renderedMetaMap=typeof WeakMap==="function"?new WeakMap():null;
  var reducedMotionQuery=null,reducedMotionCached=null,windowFocused=true;
  function onReducedMotionChange(ev){reducedMotionCached=!!(ev&&ev.matches);}
  function isReducedMotion(){
    if(reducedMotionQuery)return (reducedMotionCached=!!reducedMotionQuery.matches);
    if(reducedMotionCached!==null)return reducedMotionCached;
    if(typeof window!=="object"||!window||typeof window.matchMedia!=="function")return false;
    var mq=window.matchMedia("(prefers-reduced-motion: reduce)");
    var matched=!!(mq&&mq.matches);
    if(mq&&typeof mq.addEventListener==="function"){
      reducedMotionQuery=mq;reducedMotionCached=matched;
      mq.addEventListener("change",onReducedMotionChange);
    }
    return matched;
  }
  function advanceCorrelations(s, dt) {
    var targetReveal=s.config&&s.config.phaseMode?1:0;
    if(s.phaseReveal==null)s.phaseReveal=targetReveal;
    var targetAllMix=s.config&&s.config.phaseAllLinks?1:0;
    if(s.allLinksMix==null)s.allLinksMix=targetAllMix;
    var reduced=isReducedMotion();
    var animating=false,REVEAL_EPS=4e-3,CORR_EPS=2.5e-3,PRES_EPS=4e-3;
    if(s.phaseReveal!==targetReveal){
      if(reduced||dt>1.5)s.phaseReveal=targetReveal;
      else if(dt>0){
        s.phaseReveal+=(-Math.expm1(-dt/.10))*(targetReveal-s.phaseReveal);
        if(Math.abs(targetReveal-s.phaseReveal)<REVEAL_EPS)s.phaseReveal=targetReveal;
      }
      if(s.phaseReveal!==targetReveal)animating=true;
    }
    if(s.allLinksMix!==targetAllMix){
      if(reduced||dt>1.5||(!targetReveal&&s.phaseReveal===0))s.allLinksMix=targetAllMix;
      else if(dt>0){
        s.allLinksMix+=(-Math.expm1(-dt/.055))*(targetAllMix-s.allLinksMix);
        if(Math.abs(targetAllMix-s.allLinksMix)<REVEAL_EPS)s.allLinksMix=targetAllMix;
      }
      if(s.allLinksMix!==targetAllMix&&(targetReveal>0||s.phaseReveal>0))animating=true;
    }
    var fresh=!!(s.correlationAvailable&&mapped(s,s.frame)&&correlationAge(s)<=.35);
    var targets=s.displayCorrelations||[],map=s.renderedCorrelationMap;
    if(!map){
      if(!targets.length){s.phaseAnimating=animating;return;}
      map=s.renderedCorrelationMap=new Map();
    }
    var snapHidden=!targetReveal&&s.phaseReveal===0;
    var alphaVal=snapHidden||dt>1.5?1:(dt>0?-Math.expm1(-dt/.14):0);
    var alphaPres=snapHidden||dt>1.5?1:(dt>0?-Math.expm1(-dt/.12):0);
    var seenGen=(s._corrSeenGen=(s._corrSeenGen||0)+1),seenCount=0,list=[],changed=false,activeChanged=false;
    for(var i=0;i<targets.length;++i){
      var pair=targets[i],key=pairKey(pair.a,pair.b);
      var entry=map.get(key),wantValid=fresh&&!!pair.valid,targetPres=wantValid?1:0;
      if(!entry){
        entry={a:pair.a,b:pair.b,correlation:pair.correlation,presence:targetPres,valid:wantValid,_seenGen:seenGen};
        map.set(key,entry);
        changed=true;if(wantValid||targetPres>.05)activeChanged=true;
      }else{
        entry._seenGen=seenGen;
        var prevCorr=entry.correlation,prevPres=entry.presence,prevValid=entry.valid;
        var prevActive=!!(prevValid||prevPres>.05);
        if(wantValid){
          if(entry.presence<=PRES_EPS)entry.correlation=pair.correlation;
          else if(alphaVal>0){
            entry.correlation+=alphaVal*(pair.correlation-entry.correlation);
            if(Math.abs(pair.correlation-entry.correlation)<CORR_EPS)entry.correlation=pair.correlation;
          }
          if(Math.abs(pair.correlation-entry.correlation)>=CORR_EPS)animating=true;
        }
        if(entry.presence!==targetPres){
          if(alphaPres>0){
            entry.presence+=alphaPres*(targetPres-entry.presence);
            if(Math.abs(targetPres-entry.presence)<PRES_EPS)entry.presence=targetPres;
          }
          if(entry.presence!==targetPres)animating=true;
        }
        entry.valid=wantValid;
        if(entry.correlation!==prevCorr||entry.presence!==prevPres||entry.valid!==prevValid)changed=true;
        var nowActive=!!(entry.valid||entry.presence>.05);
        if(nowActive!==prevActive)activeChanged=true;
      }
      seenCount++;
      if(entry.presence>PRES_EPS)list.push(entry);
    }
    if(map.size>seenCount){
      map.forEach(function(entry,key){
        if(entry._seenGen===seenGen)return;
        var prevPres=entry.presence,prevActive=!!(entry.valid||prevPres>.05);
        if(alphaPres>0){
          entry.presence*=1-alphaPres;
          if(entry.presence<PRES_EPS)entry.presence=0;
        }
        if(entry.presence!==prevPres)changed=true;
        if(entry.presence>PRES_EPS){
          animating=true;list.push(entry);
          if((entry.presence>.05)!==prevActive)activeChanged=true;
        }else{
          map.delete(key);changed=true;if(prevActive)activeChanged=true;
        }
      });
    }
    if(!s.renderedCorrelations||list.length!==s.renderedCorrelations.length){changed=true;activeChanged=true;}
    if(activeChanged||!s.renderedActiveRev)s.renderedActiveRev=(s.renderedActiveRev||0)+1;
    if(changed||!s.renderedCorrelations){
      s.renderedCorrelations=list;
      s.renderedCorrRev=(s.renderedCorrRev||0)+1;
    }
    if(renderedMetaMap&&s.renderedCorrelations)renderedMetaMap.set(s.renderedCorrelations,{rev:s.renderedCorrRev||0,activeRev:s.renderedActiveRev||0});
    s.phaseAnimating=(targetReveal>0||s.phaseReveal>0)&&animating||s.phaseReveal!==targetReveal;
  }
  function advance(s, time) {
    var dets=s.details;
    if(dets&&dets.length){for(var di=0;di<dets.length;++di)advance(dets[di],time);}
    var seconds=Math.max(0,(time-s.advancedMs)/1000); s.advancedMs=time;
    if(s.key!=null&&typeof advanceCorrelations==="function")advanceCorrelations(s,seconds);
    if (s.skipOverviewOnly || !seconds || !(s.energy||s.contourEnergy)) return;
    if (seconds>HISTORY_SECONDS || s.energy<1e-7&&s.contourEnergy<1e-4) { clearEnergy(s); return; }
    var baseContourTau=contourSeconds(s.config);
    var targetReleaseTau=Math.min(baseContourTau,.22);
    var hasInput=!!(s.cloudInputPresent&&(s.cloudInputPresent[0]||s.cloudInputPresent[1]));
    var inputFresh=hasInput&&(s.acquiredMs==null||(time-s.acquiredMs)<=250);
    var energyBlend=s.energy>0?Math.min(1,s.energy/.15):0;
    var contourTau=inputFresh?baseContourTau:(targetReleaseTau+(baseContourTau-targetReleaseTau)*energyBlend);
    var gSide=(s.gridSide===96||s.gridSide===64)?s.gridSide:SIDE,fScanLen=frontScanLen(gSide),fScanBandLen=fScanLen*BANDS,FLUSH_EPS=1e-9;
    var slowFactor=Math.exp(-seconds/contourTau);(s.contourCache||[]).forEach(function(cache){if(cache)cache.factor*=slowFactor;});s.contourEnergy=(s.contourEnergy||0)*slowFactor;if(s.displayLazy)s.displayContourScale*=slowFactor;else if(s.contourFields)s.contourFields.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;var cLen=projection===1&&f.length>fScanLen?fScanLen:f.length;for(var i=0;i<cLen;++i){var cv=f[i];if(cv!==0){cv*=slowFactor;f[i]=cv<FLUSH_EPS?0:cv;}}});var factor=Math.exp(-seconds/responseSeconds(s.config)); s.energy*=factor;s.withheldFront*=factor;
    // The UI owns a read-only dated worker snapshot. Uniform display decay
    // can be represented by two scalars; only the worker accumulates bins.
    // Seed/fallback materializes these scalars before touching an accumulator.
    if(s.workerLazyDecay&&!s.displayLazy){
      s.workerFieldScale=(s.workerFieldScale||1)*factor;
      if(!s.fieldsZero&&s.workerFieldScale<1e-4){
        var renorm=s.workerFieldScale;
        if(s.contourExposureFields)s.contourExposureFields.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;var fl=projection===1&&f.length>fScanBandLen?fScanBandLen:f.length;for(var i=0;i<fl;++i){var fv=f[i];if(fv!==0){fv*=renorm;f[i]=fv<FLUSH_EPS?0:fv;}}});
        s.fields.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;var fl=projection===1&&f.length>fScanBandLen?fScanBandLen:f.length;for(var i=0;i<fl;++i){var fv=f[i];if(fv!==0){fv*=renorm;f[i]=fv<FLUSH_EPS?0:fv;}}});
        s.workerFieldScale=1;
      }
      s.dirty=true;
    }else{
      if(!s.displayLazy&&!s.fieldsZero){
        if(s.contourExposureFields)s.contourExposureFields.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;var fl=projection===1&&f.length>fScanBandLen?fScanBandLen:f.length;for(var i=0;i<fl;++i){var fv=f[i];if(fv!==0){fv*=factor;f[i]=fv<FLUSH_EPS?0:fv;}}});
        if(s.densityFine)s.densityFine.forEach(function(f,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;if(f._peak>0)f._peak=Math.fround(f._peak*factor);});
      }
      if(s.displayLazy)s.displayFieldScale*=factor;else if(!s.fieldsZero)s.fields.forEach(function (f,projection) { if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;var fl=projection===1&&f.length>fScanBandLen?fScanBandLen:f.length;for (var i=0; i<fl; ++i){var fv=f[i];if(fv!==0){fv*=factor;f[i]=fv<FLUSH_EPS?0:fv;}} }); s.dirty=true;
    }
    if(s.energy<1e-7){s.energy=0;s.workerFieldScale=1;if(!s.fieldsZero){(s.fields||[]).forEach(function(f){if(f.length)f.fill(0);});if(s.contourExposureFields)s.contourExposureFields.forEach(function(f){if(f.length)f.fill(0);});if(s.densityFine)s.densityFine.forEach(function(f){if(f.length&&f._peak)f.fill(0);f._peak=0;});s.fieldsZero=true;}s.density=null;}
    if (s.energy === 0 && s.contourEnergy < 1e-4) clearEnergy(s);
  }
  // Same scalar cloud/contour/fine additions, queued in source order.
  // Kernel source/build contract: tools/nebula_cloud_accumulator.c (with fineField != 0 guard for lean workers).
  // Embedded WASM SHA256: 9477bb9b35f0bf40cf6d15c08cbfd2c38e35f337c2335d1e101a45e357b3bbd8.
  var rasterAccumulator=null;
  // Coarse worker elapsed diagnostics only; failed reads never affect analysis.
  var rasterAcceptTiming=null;
  function startRasterParticles() {
    if(!rasterAcceptTiming)return null;
    try {var t=performance.now();if(Number.isFinite(t))return t;} catch(_) {}
    rasterAcceptTiming.timerFailures++;return null;
  }
  function finishRasterParticles(started) {
    if(!rasterAcceptTiming)return;
    rasterAcceptTiming.particleLoops++;var ended=startRasterParticles();
    if(started===null||ended===null)return;
    if(ended<started){rasterAcceptTiming.timerFailures++;return;}
    rasterAcceptTiming.particleMs+=ended-started;
  }
  function createCloudAccumulator(skipFine, slotCount) {
    try {
      if(SIDE!==192||FINE_SIDE!==768||BANDS!==8||typeof WebAssembly!=="object")return null;
      var lean=!!skipFine;
      var slots=lean?Math.max(1,Math.min(3,slotCount||1)):1;
      var pages=lean?(slots===1?127:slots===2?165:203):199;
      var bytes=new Uint8Array([0,97,115,109,1,0,0,0,1,145,128,128,128,0,1,96,12,127,127,127,127,127,127,127,127,124,124,127,127,1,124,2,186,128,128,128,0,2,3,101,110,118,15,95,95,108,105,110,101,97,114,95,109,101,109,111,114,121,2,0,0,3,101,110,118,25,95,95,105,110,100,105,114,101,99,116,95,102,117,110,99,116,105,111,110,95,116,97,98,108,101,1,112,0,0,3,130,128,128,128,0,1,0,7,146,128,128,128,0,1,14,97,99,99,117,109,117,108,97,116,101,95,97,108,108,0,0,10,180,164,128,128,0,1,177,36,11,7,127,9,124,1,127,2,124,1,127,3,124,1,127,6,124,1,127,1,124,10,127,2,64,32,7,69,13,0,32,11,65,128,2,106,33,12,32,11,65,128,1,106,33,13,32,10,65,128,5,106,33,14,32,10,65,128,2,106,33,15,32,10,65,128,4,106,33,16,65,0,33,17,3,64,32,6,32,17,65,208,0,108,106,34,18,43,3,72,33,19,32,18,43,3,64,33,20,32,18,43,3,56,33,21,32,18,43,3,48,33,22,32,18,43,3,40,33,23,32,18,43,3,8,33,24,32,18,43,3,0,33,25,2,64,2,64,2,64,32,18,43,3,32,34,26,68,0,0,0,0,0,0,0,0,100,69,13,0,32,18,43,3,24,33,27,32,18,43,3,16,252,2,33,28,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,240,191,68,0,0,0,0,0,0,240,63,32,24,32,24,68,0,0,0,0,0,0,240,63,100,27,32,24,68,0,0,0,0,0,0,240,191,99,27,34,29,68,32,148,220,41,90,56,243,63,163,161,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,103,64,162,34,30,68,0,0,0,0,0,0,224,63,160,156,252,2,34,31,183,32,30,161,33,32,68,0,0,0,0,0,0,240,191,68,0,0,0,0,0,0,240,63,32,25,32,25,68,0,0,0,0,0,0,240,63,100,27,32,25,68,0,0,0,0,0,0,240,191,99,27,34,33,68,32,148,220,41,90,56,243,63,163,68,0,0,0,0,0,0,240,63,160,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,103,64,162,34,34,68,0,0,0,0,0,0,224,63,160,156,252,2,34,35,183,32,34,161,34,24,32,24,162,33,36,32,24,68,0,0,0,0,0,0,0,64,160,34,25,32,25,162,33,37,32,24,68,0,0,0,0,0,0,240,63,160,34,25,32,25,162,33,38,32,24,68,0,0,0,0,0,0,240,191,160,34,25,32,25,162,33,39,68,0,0,0,0,0,0,0,192,33,40,32,24,68,0,0,0,0,0,0,0,192,160,34,24,32,24,162,33,41,68,0,0,0,0,0,0,0,0,33,24,65,0,33,18,65,240,103,33,42,3,64,2,64,32,41,32,32,32,40,160,34,25,32,25,162,34,25,160,34,43,68,0,0,0,0,0,0,25,64,99,69,13,0,32,11,32,18,65,2,116,106,32,42,54,2,0,32,10,32,18,65,3,116,106,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,4,64,32,43,159,161,32,43,68,0,0,0,0,0,0,2,64,101,27,34,43,57,3,0,32,24,32,43,160,33,24,32,18,65,1,106,33,18,11,2,64,32,39,32,25,160,34,43,68,0,0,0,0,0,0,25,64,99,69,13,0,32,11,32,18,65,2,116,106,32,42,65,8,106,54,2,0,32,10,32,18,65,3,116,106,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,4,64,32,43,159,161,32,43,68,0,0,0,0,0,0,2,64,101,27,34,43,57,3,0,32,43,32,24,160,33,24,32,18,65,1,106,33,18,11,2,64,32,36,32,25,160,34,43,68,0,0,0,0,0,0,25,64,99,69,13,0,32,11,32,18,65,2,116,106,32,42,65,16,106,54,2,0,32,10,32,18,65,3,116,106,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,4,64,32,43,159,161,32,43,68,0,0,0,0,0,0,2,64,101,27,34,43,57,3,0,32,43,32,24,160,33,24,32,18,65,1,106,33,18,11,2,64,32,38,32,25,160,34,43,68,0,0,0,0,0,0,25,64,99,69,13,0,32,11,32,18,65,2,116,106,32,42,65,24,106,54,2,0,32,10,32,18,65,3,116,106,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,4,64,32,43,159,161,32,43,68,0,0,0,0,0,0,2,64,101,27,34,43,57,3,0,32,43,32,24,160,33,24,32,18,65,1,106,33,18,11,2,64,32,37,32,25,160,34,25,68,0,0,0,0,0,0,25,64,99,69,13,0,32,11,32,18,65,2,116,106,32,42,65,32,106,54,2,0,32,10,32,18,65,3,116,106,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,4,64,32,25,159,161,32,25,68,0,0,0,0,0,0,2,64,101,27,34,25,57,3,0,32,25,32,24,160,33,24,32,18,65,1,106,33,18,11,32,40,68,0,0,0,0,0,0,240,63,160,33,40,32,42,65,128,12,106,34,42,65,240,35,71,13,0,11,32,24,68,0,0,0,0,0,0,0,0,97,13,2,65,0,33,42,3,64,32,10,32,42,106,34,44,65,128,5,106,32,21,57,3,0,32,44,65,128,4,106,32,22,57,3,0,32,19,32,21,162,33,21,32,20,32,22,162,33,22,32,8,32,20,162,33,20,32,8,32,19,162,33,19,32,42,65,8,106,34,42,65,200,0,71,13,0,11,2,64,2,64,32,5,68,0,0,0,0,0,0,240,63,32,29,161,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,99,64,162,68,0,0,0,0,0,0,224,63,160,156,252,2,34,45,65,160,1,108,106,32,33,68,0,0,0,0,0,0,240,63,160,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,99,64,162,68,0,0,0,0,0,0,224,63,160,156,252,2,34,46,106,45,0,0,69,13,0,32,10,43,3,192,4,33,40,32,10,43,3,184,4,33,43,32,10,43,3,176,4,33,32,32,10,43,3,168,4,33,36,32,10,43,3,160,4,33,37,32,10,43,3,152,4,33,38,32,10,43,3,144,4,33,39,32,10,43,3,136,4,33,41,32,10,43,3,128,4,33,29,68,0,0,0,0,0,0,0,0,33,20,65,0,33,42,3,64,32,20,32,40,32,14,32,42,106,43,3,0,34,25,162,32,43,32,25,162,32,32,32,25,162,32,36,32,25,162,32,37,32,25,162,32,38,32,25,162,32,39,32,25,162,32,29,32,25,162,32,41,32,25,162,160,160,160,160,160,160,160,160,160,33,20,32,42,65,8,106,34,42,65,200,0,71,13,0,11,32,20,68,0,0,0,0,0,0,0,0,97,13,1,32,1,32,45,65,128,6,108,32,46,65,2,116,106,106,33,44,32,2,32,45,65,128,48,108,32,46,65,5,116,106,32,28,65,2,116,106,106,33,47,32,23,32,20,163,33,25,32,27,32,26,162,32,20,163,33,19,32,26,68,0,0,0,0,0,0,240,63,32,27,161,162,32,20,163,33,20,65,0,33,48,32,14,33,49,3,64,32,44,65,176,200,0,106,34,42,32,25,32,29,32,49,43,3,0,34,21,162,34,22,162,32,42,42,2,0,187,160,182,56,2,0,32,47,32,48,106,34,42,65,132,195,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,128,195,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,180,200,0,106,34,46,32,25,32,41,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,164,195,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,160,195,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,184,200,0,106,34,46,32,25,32,39,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,196,195,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,192,195,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,188,200,0,106,34,46,32,25,32,38,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,228,195,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,224,195,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,192,200,0,106,34,46,32,25,32,37,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,132,196,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,128,196,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,196,200,0,106,34,46,32,25,32,36,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,164,196,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,160,196,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,200,200,0,106,34,46,32,25,32,32,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,196,196,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,192,196,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,204,200,0,106,34,46,32,25,32,43,32,21,162,34,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,228,196,4,106,34,46,32,19,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,224,196,4,106,34,46,32,20,32,22,162,32,46,42,2,0,187,160,182,56,2,0,32,44,65,208,200,0,106,34,46,32,25,32,40,32,21,162,34,21,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,132,197,4,106,34,46,32,19,32,21,162,32,46,42,2,0,187,160,182,56,2,0,32,42,65,128,197,4,106,34,42,32,20,32,21,162,32,42,42,2,0,187,160,182,56,2,0,32,44,65,128,6,106,33,44,32,49,65,8,106,33,49,32,48,65,128,48,106,34,48,65,128,176,3,71,13,0,12,2,11,11,65,4,32,45,107,34,42,65,0,32,42,65,0,74,27,34,47,65,163,1,32,45,107,34,42,65,8,32,42,65,8,72,27,34,50,74,13,0,65,163,1,32,46,107,33,51,65,4,32,46,107,33,52,68,0,0,0,0,0,0,0,0,33,25,32,47,33,49,3,64,32,12,32,49,65,3,116,34,53,106,34,44,32,51,32,4,32,49,32,45,106,65,2,116,106,34,42,65,114,106,46,1,0,32,46,107,65,4,106,34,48,32,51,32,48,72,27,34,48,65,8,32,48,65,8,72,27,34,48,54,2,4,32,44,32,52,32,42,65,112,106,46,1,0,32,46,107,65,4,106,34,42,32,52,32,42,74,27,34,42,65,0,32,42,65,0,74,27,34,42,54,2,0,2,64,32,42,32,48,74,13,0,32,14,32,53,106,43,3,0,33,19,32,42,65,127,106,33,44,32,16,32,42,65,3,116,106,33,42,3,64,32,25,32,19,32,42,43,3,0,162,160,33,25,32,42,65,8,106,33,42,32,44,65,1,106,34,44,32,48,72,13,0,11,11,32,49,32,50,72,33,42,32,49,65,1,106,33,49,32,42,13,0,11,32,25,68,0,0,0,0,0,0,0,0,97,13,0,32,23,32,25,163,33,20,32,2,32,28,65,2,116,106,33,52,32,27,32,26,162,32,25,163,33,21,32,26,68,0,0,0,0,0,0,240,63,32,27,161,162,32,25,163,33,22,32,46,32,45,32,47,106,65,192,1,108,106,65,140,18,106,33,51,3,64,2,64,32,12,32,47,65,3,116,34,48,106,34,44,40,2,0,34,42,32,44,40,2,4,34,44,74,13,0,32,14,32,48,106,43,3,0,33,19,32,16,32,42,65,3,116,106,33,48,32,44,32,42,107,65,1,106,33,49,32,52,32,42,32,51,106,34,44,65,5,116,106,33,42,32,1,32,44,65,2,116,106,33,44,3,64,32,44,32,20,32,19,32,48,43,3,0,162,34,25,162,32,44,42,2,0,187,160,182,56,2,0,32,42,65,4,106,34,46,32,21,32,25,162,32,46,42,2,0,187,160,182,56,2,0,32,42,32,22,32,25,162,32,42,42,2,0,187,160,182,56,2,0,32,48,65,8,106,33,48,32,42,65,32,106,33,42,32,44,65,4,106,33,44,32,49,65,127,106,34,49,13,0,11,11,32,51,65,192,1,106,33,51,32,47,32,50,72,33,42,32,47,65,1,106,33,47,32,42,13,0,11,11,2,64,32,18,65,1,72,13,0,32,27,32,26,162,32,24,163,33,25,32,26,68,0,0,0,0,0,0,240,63,32,27,161,162,32,24,163,33,19,32,0,32,28,65,2,116,106,32,31,65,192,1,108,32,35,106,65,5,116,106,33,49,32,10,33,42,32,11,33,44,3,64,32,49,32,44,40,2,0,65,2,116,106,34,48,32,19,32,42,43,3,0,34,24,162,32,48,42,2,0,187,160,182,56,2,0,32,48,65,4,106,34,48,32,25,32,24,162,32,48,42,2,0,187,160,182,56,2,0,32,42,65,8,106,33,42,32,44,65,4,106,33,44,32,18,65,127,106,34,18,13,0,11,11,32,3,69,13,2,32,34,68,0,0,0,0,0,0,16,64,162,68,0,0,0,0,0,0,248,63,160,34,24,68,0,0,0,0,0,0,224,63,160,156,252,2,34,49,65,125,106,65,249,5,75,13,2,32,30,68,0,0,0,0,0,0,16,64,162,68,0,0,0,0,0,0,248,63,160,34,25,68,0,0,0,0,0,0,224,63,160,156,252,2,34,46,65,125,106,65,249,5,75,13,2,32,46,184,32,25,161,33,21,32,49,184,32,24,161,34,24,32,24,162,33,22,32,24,68,0,0,0,0,0,0,0,64,160,34,25,32,25,162,33,32,32,24,68,0,0,0,0,0,0,240,63,160,34,25,32,25,162,33,40,32,24,68,0,0,0,0,0,0,240,191,160,34,25,32,25,162,33,43,68,0,0,0,0,0,0,0,192,33,19,32,24,68,0,0,0,0,0,0,0,192,160,34,24,32,24,162,33,36,65,126,33,44,65,0,33,18,68,0,0,0,0,0,0,0,0,33,25,65,254,115,33,42,3,64,32,21,32,19,160,34,24,32,24,162,33,24,2,64,2,64,32,44,65,2,106,34,48,14,5,1,0,0,0,1,0,11,32,36,32,24,160,34,20,68,0,0,0,0,0,0,2,64,99,69,13,0,32,13,32,18,65,2,116,106,32,42,54,2,0,32,15,32,18,65,3,116,106,32,20,68,0,0,0,0,0,0,2,192,163,68,0,0,0,0,0,0,240,63,160,34,20,32,20,162,34,20,57,3,0,32,18,65,1,106,33,18,32,25,32,20,160,33,25,11,2,64,32,43,32,24,160,34,20,68,0,0,0,0,0,0,2,64,99,69,13,0,32,13,32,18,65,2,116,106,32,42,65,1,106,54,2,0,32,15,32,18,65,3,116,106,32,20,68,0,0,0,0,0,0,2,192,163,68,0,0,0,0,0,0,240,63,160,34,20,32,20,162,34,20,57,3,0,32,18,65,1,106,33,18,32,20,32,25,160,33,25,11,2,64,32,22,32,24,160,34,20,68,0,0,0,0,0,0,2,64,99,69,13,0,32,13,32,18,65,2,116,106,32,42,65,2,106,54,2,0,32,15,32,18,65,3,116,106,32,20,68,0,0,0,0,0,0,2,192,163,68,0,0,0,0,0,0,240,63,160,34,20,32,20,162,34,20,57,3,0,32,18,65,1,106,33,18,32,20,32,25,160,33,25,11,2,64,32,40,32,24,160,34,20,68,0,0,0,0,0,0,2,64,99,69,13,0,32,13,32,18,65,2,116,106,32,42,65,3,106,54,2,0,32,15,32,18,65,3,116,106,32,20,68,0,0,0,0,0,0,2,192,163,68,0,0,0,0,0,0,240,63,160,34,20,32,20,162,34,20,57,3,0,32,18,65,1,106,33,18,32,20,32,25,160,33,25,11,2,64,2,64,32,48,14,5,1,0,0,0,1,0,11,32,32,32,24,160,34,24,68,0,0,0,0,0,0,2,64,99,69,13,0,32,13,32,18,65,2,116,106,32,42,65,4,106,54,2,0,32,15,32,18,65,3,116,106,32,24,68,0,0,0,0,0,0,2,192,163,68,0,0,0,0,0,0,240,63,160,34,24,32,24,162,34,24,57,3,0,32,18,65,1,106,33,18,32,24,32,25,160,33,25,11,32,42,65,128,6,106,33,42,32,19,68,0,0,0,0,0,0,240,63,160,33,19,32,44,65,1,106,34,44,65,3,70,13,2,12,0,11,11,32,23,68,0,0,0,0,0,0,0,0,100,69,13,1,65,0,33,18,3,64,32,10,32,18,106,34,42,65,128,5,106,32,21,57,3,0,32,42,65,128,4,106,32,22,57,3,0,32,19,32,21,162,33,21,32,20,32,22,162,33,22,32,8,32,20,162,33,20,32,8,32,19,162,33,19,32,18,65,8,106,34,18,65,200,0,71,13,0,11,65,4,68,0,0,0,0,0,224,99,64,68,0,0,0,0,0,0,240,63,68,0,0,0,0,0,0,240,63,32,24,32,24,68,0,0,0,0,0,0,240,63,100,27,161,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,99,64,162,68,0,0,0,0,0,0,224,63,160,156,32,24,68,0,0,0,0,0,0,240,191,99,27,252,2,34,53,107,34,18,65,0,32,18,65,0,74,27,34,49,65,163,1,32,53,107,34,18,65,8,32,18,65,8,72,27,34,52,74,13,1,65,163,1,68,0,0,0,0,0,0,0,0,68,0,0,0,0,0,0,240,63,32,25,32,25,68,0,0,0,0,0,0,240,63,100,27,68,0,0,0,0,0,0,240,63,160,68,0,0,0,0,0,0,224,63,162,68,0,0,0,0,0,224,99,64,162,68,0,0,0,0,0,0,224,63,160,156,32,25,68,0,0,0,0,0,0,240,191,99,27,252,2,34,46,107,33,47,65,4,32,46,107,33,51,68,0,0,0,0,0,0,0,0,33,24,32,49,33,48,3,64,32,12,32,48,65,3,116,34,50,106,34,42,32,47,32,4,32,48,32,53,106,65,2,116,106,34,18,65,114,106,46,1,0,32,46,107,65,4,106,34,44,32,47,32,44,72,27,34,44,65,8,32,44,65,8,72,27,34,44,54,2,4,32,42,32,51,32,18,65,112,106,46,1,0,32,46,107,65,4,106,34,18,32,51,32,18,74,27,34,18,65,0,32,18,65,0,74,27,34,18,54,2,0,2,64,32,18,32,44,74,13,0,32,14,32,50,106,43,3,0,33,25,32,18,65,127,106,33,42,32,16,32,18,65,3,116,106,33,18,3,64,32,24,32,25,32,18,43,3,0,162,160,33,24,32,18,65,8,106,33,18,32,42,65,1,106,34,42,32,44,72,13,0,11,11,32,48,32,52,72,33,18,32,48,65,1,106,33,48,32,18,13,0,11,32,24,68,0,0,0,0,0,0,0,0,97,13,1,32,23,32,24,163,33,25,32,46,32,53,32,49,106,65,192,1,108,106,65,140,18,106,33,48,3,64,2,64,32,12,32,49,65,3,116,34,44,106,34,42,40,2,0,34,18,32,42,40,2,4,34,46,74,13,0,32,14,32,44,106,43,3,0,33,24,32,16,32,18,65,3,116,106,33,42,32,46,32,18,107,65,1,106,33,44,32,1,32,18,32,48,106,65,2,116,106,33,18,3,64,32,18,32,25,32,24,32,42,43,3,0,162,162,32,18,42,2,0,187,160,182,56,2,0,32,18,65,4,106,33,18,32,42,65,8,106,33,42,32,44,65,127,106,34,44,13,0,11,11,32,48,65,192,1,106,33,48,32,49,32,52,72,33,18,32,49,65,1,106,33,49,32,18,13,0,12,2,11,11,32,25,68,0,0,0,0,0,0,0,0,97,13,0,32,18,65,1,72,13,0,32,26,68,0,0,0,0,0,0,16,64,162,32,25,163,33,25,32,3,32,49,65,2,116,106,32,46,65,128,24,108,106,33,49,32,13,33,42,32,15,33,44,3,64,32,49,32,42,40,2,0,65,2,116,106,34,48,32,25,32,44,43,3,0,162,32,48,42,2,0,187,160,34,24,182,56,2,0,32,24,32,9,32,24,32,9,100,27,33,9,32,42,65,4,106,33,42,32,44,65,8,106,33,44,32,18,65,127,106,34,18,13,0,11,11,32,17,65,1,106,34,17,32,7,71,13,0,11,11,32,9,11]),memory=new WebAssembly.Memory({initial:pages,maximum:pages});
      var module=new WebAssembly.Module(bytes),instance=new WebAssembly.Instance(module,{env:{__linear_memory:memory,__indirect_function_table:new WebAssembly.Table({initial:1,element:"anyfunc"})}});
      var f32=new Float32Array(memory.buffer),f64=new Float64Array(memory.buffer),field=null,contourField=null,exposureField=null,fineField=null,projection=0,count=0;
      var fieldPtr=0,contourPtr=1179648,exposurePtr=1327104,finePtr=lean?0:10641408,rowLimitsPtr=[3096576,3097216],fullInteriorPtr=[3097856,3123456],scratchDPtr=3149056,scratchIPtr=3150080,commandsPtr=3150592,capacity=32768;
      var slotStride=2506752,boundSlots=new Array(slots);
      for(var bsi=0;bsi<slots;++bsi){
        var baseOff=5775360+bsi*slotStride;
        boundSlots[bsi]={
          field:new Float32Array(memory.buffer,baseOff,SIDE*SIDE*BANDS),
          contour:new Float32Array(memory.buffer,baseOff+1179648,SIDE*SIDE),
          exposure:new Float32Array(memory.buffer,baseOff+1327104,SIDE*SIDE*BANDS)
        };
      }
      var boundFine=lean?null:new Float32Array(memory.buffer,8282112,FINE_SIDE*FINE_SIDE),ownerGroups=[],ownerProjs=[];
      for(var p=0;p<2;++p){var mask=contourMasks[p],rl=new Int16Array(memory.buffer,rowLimitsPtr[p],320),fi=new Uint8Array(memory.buffer,fullInteriorPtr[p],25600);for(var y0=0;y0<160;++y0){var lo=160,hi=-1;for(var x0=0;x0<160;++x0)if(mask[y0*160+x0]){if(lo===160)lo=x0;hi=x0;}rl[y0*2]=lo;rl[y0*2+1]=hi;}for(var y0=4;y0<=155;++y0)for(var x0=4;x0<=155;++x0){var ok=1;for(var yy=0;yy<9;++yy){if(rl[(y0+yy-4)*2]>x0-4||rl[(y0+yy-4)*2+1]<x0+4){ok=0;break;}}fi[y0*160+x0]=ok;}}
      var sigma=1.9117949180786433,invSigma2=1/(sigma*sigma),step=Math.exp(-invSigma2);
      var vxLut=new Float64Array(1026),rxLut=new Float64Array(1026);
      for(var li=0;li<=1024;++li){var lf=-.5+li/1024,ld=lf-4;vxLut[li]=Math.exp(-.5*ld*ld*invSigma2);rxLut[li]=Math.exp((3.5-lf)*invSigma2);}
      vxLut[1025]=vxLut[1024];rxLut[1025]=rxLut[1024];
      var stats={calls:0,particles:0,copiedBytes:0};
      function bindGroup(group){
        if(!group)return;
        var idx=-1;
        for(var oi=0;oi<ownerGroups.length;++oi)if(ownerGroups[oi]===group){idx=oi;break;}
        if(idx<0||idx>=slots)return;
        var p=ownerProjs[idx];
        if(p!==0&&p!==1)return;
        var bs=boundSlots[idx],bField=bs.field,bContour=bs.contour,bExposure=bs.exposure;
        if(!group.fields||group.fields.length<2)group.fields=[new Float32Array(0),new Float32Array(0)];
        if(group.fields[p]!==bField){if(group.fields[p]&&group.fields[p].length===bField.length)bField.set(group.fields[p]);else bField.fill(0);group.fields[p]=bField;}
        if(group.contourFields&&group.contourFields.length>p&&group.contourFields[p]!==bContour){if(group.contourFields[p]&&group.contourFields[p].length===bContour.length)bContour.set(group.contourFields[p]);else bContour.fill(0);group.contourFields[p]=bContour;}
        if(group.contourExposureFields&&group.contourExposureFields.length>p&&group.contourExposureFields[p]!==bExposure){if(group.contourExposureFields[p]&&group.contourExposureFields[p].length===bExposure.length)bExposure.set(group.contourExposureFields[p]);else bExposure.fill(0);group.contourExposureFields[p]=bExposure;}
        if(!lean&&idx===0){
          if(!group.densityFine||group.densityFine.length<2)group.densityFine=[new Float32Array(0),new Float32Array(0)];
          if(group.densityFine[p]!==boundFine){var pk=group.densityFine[p]?group.densityFine[p]._peak:0;if(group.densityFine[p]&&group.densityFine[p].length===boundFine.length)boundFine.set(group.densityFine[p]);else{boundFine.fill(0);pk=0;}boundFine._peak=pk;group.densityFine[p]=boundFine;}
        }
      }
      function bindOwner(state,partition,ownedList){
        ownerGroups=[];ownerProjs=[];
        if(!state||partition<0)return;
        if(Array.isArray(ownedList)){
          for(var i=0;i<ownedList.length&&i<slots;++i){
            var dg=state.details&&state.details[ownedList[i]];
            if(dg&&(dg.projectionOnly===0||dg.projectionOnly===1)){ownerGroups.push(dg);ownerProjs.push(dg.projectionOnly);bindGroup(dg);}
          }
          return;
        }
        var og=partition<2?state:state.details&&state.details[partition-2]||null;
        var op=partition<2?partition:og?og.projectionOnly:null;
        if(og&&(op===0||op===1)){ownerGroups.push(og);ownerProjs.push(op);bindGroup(og);}
      }
      function flush(){
        if(!count)return;
        var inPlace=field.buffer===memory.buffer&&contourField.buffer===memory.buffer&&exposureField.buffer===memory.buffer&&(lean||(fineField&&fineField.buffer===memory.buffer));
        var fp=inPlace?field.byteOffset:fieldPtr,cp=inPlace?contourField.byteOffset:contourPtr,ep=inPlace?exposureField.byteOffset:exposurePtr,fnp=lean?0:(inPlace?fineField.byteOffset:finePtr);
        if(!inPlace){f32.set(field,fp/4);f32.set(contourField,cp/4);f32.set(exposureField,ep/4);if(!lean)f32.set(fineField,fnp/4);stats.copiedBytes+=(field.byteLength+contourField.byteLength+exposureField.byteLength+(lean?0:fineField.byteLength))*2;}
        var peak=instance.exports.accumulate_all(fp,cp,ep,fnp,rowLimitsPtr[projection?1:0],fullInteriorPtr[projection?1:0],commandsPtr,count,step,lean?0:(fineField._peak||0),scratchDPtr,scratchIPtr);
        if(!inPlace){field.set(f32.subarray(fp/4,fp/4+field.length));contourField.set(f32.subarray(cp/4,cp/4+contourField.length));exposureField.set(f32.subarray(ep/4,ep/4+exposureField.length));if(!lean)fineField.set(f32.subarray(fnp/4,fnp/4+fineField.length));}
        if(!lean&&fineField)fineField._peak=peak;stats.calls++;stats.particles+=count;count=0;field=contourField=exposureField=fineField=null;
      }
      return {skipFine:lean,slots:slots,stats:stats,flush:flush,bindOwner:bindOwner,bindGroup:bindGroup,discard:function(){count=0;field=contourField=exposureField=fineField=null;},queue:function(tField,tContour,tExposure,tFine,proj,x,y,band,t,amount,contourAmount){
        if(field&&(field!==tField||contourField!==tContour||exposureField!==tExposure||fineField!==tFine||projection!==proj)||count===capacity)flush();
        field=tField;contourField=tContour;exposureField=tExposure;fineField=tFine;projection=proj;
        var cx=x<-1?-1:x>1?1:x,cy=y<-1?-1:y>1?1:y,cgx=(cx+1)*.5*159,cgy=(1-cy)*.5*159;
        var fx=(Math.round(cgx)-cgx+.5)*1024,ix=fx|0,tx=fx-ix;
        var fy=(Math.round(cgy)-cgy+.5)*1024,iy=fy|0,ty=fy-iy;
        var at=commandsPtr/8+count*10;
        f64[at]=x;f64[at+1]=y;f64[at+2]=band;f64[at+3]=t;f64[at+4]=amount;f64[at+5]=contourAmount;
        f64[at+6]=vxLut[ix]+(vxLut[ix+1]-vxLut[ix])*tx;f64[at+7]=vxLut[iy]+(vxLut[iy+1]-vxLut[iy])*ty;
        f64[at+8]=rxLut[ix]+(rxLut[ix+1]-rxLut[ix])*tx;f64[at+9]=rxLut[iy]+(rxLut[iy+1]-rxLut[iy])*ty;
        count++;
      }};
    } catch(_) {return null;}
  }

  var bandCache=new Map();
  function bandWeights(hz) {
    hz=Math.max(20,Math.min(22050,hz));
    var i=hz>500?(hz>6000?(hz>12000?6:5):(hz>2000?4:3)):(hz>60?(hz>250?2:1):0);
    var spans=bandWeights.spans||(bandWeights.spans=STOPS.slice(0,7).map(function(s,k){return Math.log(STOPS[k+1][0]/s[0]);}));
    var out=bandWeights.out||(bandWeights.out=[0,0]),t=Math.log(hz/STOPS[i][0])/spans[i];
    out[0]=i;out[1]=t<0?0:t>1?1:t;return out;
  }
  var kernelX=new Float64Array(23),kernelY=new Float64Array(23);
  var contourMasks=[new Uint8Array(160*160),new Uint8Array(160*160)],contourKernelX=new Float64Array(9),contourKernelY=new Float64Array(9);
  for(var y=0;y<160;++y)for(var x=0;x<160;++x){var nx=x*2/159-1,ny=1-y*2/159,ok=Math.hypot(nx,ny)<=1;contourMasks[0][y*160+x]=ok?1:0;contourMasks[1][y*160+x]=ok&&ny>=0?1:0;}
  function contourSplat(field,x,y,band,t,amount,projection,contourField,contourAmount,exposureField) {
    if(!(amount>0)&&!(contourAmount>0))return;
    var gx=(Math.max(-1,Math.min(1,x))+1)*.5*(160-1),gy=(1-Math.max(-1,Math.min(1,y)))*.5*(160-1),ix=Math.round(gx),iy=Math.round(gy),sum=0,mask=contourMasks[projection];
    var radius=4,size=9,sigma=1.9117949180786433,invSigma2=1/(sigma*sigma),step=contourSplat.step||(contourSplat.step=Math.exp(-invSigma2));
    var dx=ix-radius-gx,vx=Math.exp(-.5*dx*dx*invSigma2),rx=Math.exp((-dx-.5)*invSigma2);
    var dy=iy-radius-gy,vy=Math.exp(-.5*dy*dy*invSigma2),ry=Math.exp((-dy-.5)*invSigma2);
    for(var k=0;k<size;++k){contourKernelX[k]=vx;contourKernelY[k]=vy;vx*=rx;vy*=ry;rx*=step;ry*=step;}
    var rowLimits=mask.rowLimits,fullInterior=mask.fullInterior;
    if(!rowLimits){
      rowLimits=mask.rowLimits=new Int16Array(160*2);fullInterior=mask.fullInterior=new Uint8Array(160*160);
      for(var y0=0;y0<160;++y0){var lo=160,hi=-1;for(var x0=0;x0<160;++x0)if(mask[y0*160+x0]){lo=Math.min(lo,x0);hi=x0;}rowLimits[y0*2]=lo;rowLimits[y0*2+1]=hi;}
      for(var y0=4;y0<=155;++y0)for(var x0=4;x0<=155;++x0){var ok=1;for(var yy=0;yy<9;++yy){var rl=rowLimits[(y0+yy-4)*2],rh=rowLimits[(y0+yy-4)*2+1];if(rl>x0-4||rh<x0+4){ok=0;break;}}fullInterior[y0*160+x0]=ok;}
    }
    if(fullInterior[iy*160+ix]&&!field&&contourField&&exposureField){
      var kx0=contourKernelX[0],kx1=contourKernelX[1],kx2=contourKernelX[2],kx3=contourKernelX[3],kx4=contourKernelX[4],kx5=contourKernelX[5],kx6=contourKernelX[6],kx7=contourKernelX[7],kx8=contourKernelX[8];
      for(var yy=0;yy<9;++yy){var ky=contourKernelY[yy];sum+=kx0*ky+kx1*ky+kx2*ky+kx3*ky+kx4*ky+kx5*ky+kx6*ky+kx7*ky+kx8*ky;}
      if(!sum)return;
      var slow=contourAmount/sum,low=amount*(1-t)/sum,high=amount*t/sum,basePixel=(iy+12)*SIDE+ix+12;
      for(var yy=0;yy<9;++yy){
        var ky=contourKernelY[yy],pixel=basePixel+yy*SIDE,offset=pixel*BANDS+band;
        var v0=kx0*ky;contourField[pixel]+=v0*slow;exposureField[offset]+=v0*low;exposureField[offset+1]+=v0*high;
        var v1=kx1*ky;contourField[pixel+1]+=v1*slow;exposureField[offset+8]+=v1*low;exposureField[offset+9]+=v1*high;
        var v2=kx2*ky;contourField[pixel+2]+=v2*slow;exposureField[offset+16]+=v2*low;exposureField[offset+17]+=v2*high;
        var v3=kx3*ky;contourField[pixel+3]+=v3*slow;exposureField[offset+24]+=v3*low;exposureField[offset+25]+=v3*high;
        var v4=kx4*ky;contourField[pixel+4]+=v4*slow;exposureField[offset+32]+=v4*low;exposureField[offset+33]+=v4*high;
        var v5=kx5*ky;contourField[pixel+5]+=v5*slow;exposureField[offset+40]+=v5*low;exposureField[offset+41]+=v5*high;
        var v6=kx6*ky;contourField[pixel+6]+=v6*slow;exposureField[offset+48]+=v6*low;exposureField[offset+49]+=v6*high;
        var v7=kx7*ky;contourField[pixel+7]+=v7*slow;exposureField[offset+56]+=v7*low;exposureField[offset+57]+=v7*high;
        var v8=kx8*ky;contourField[pixel+8]+=v8*slow;exposureField[offset+64]+=v8*low;exposureField[offset+65]+=v8*high;
      }
      return;
    }
    var minX=Math.max(0,radius-ix),maxX=Math.min(size-1,160-1+radius-ix),minY=Math.max(0,radius-iy),maxY=Math.min(size-1,160-1+radius-iy);
    var bounds=contourSplat.bounds||(contourSplat.bounds=new Int16Array(18));
    for(var yy=minY;yy<=maxY;++yy){var row=iy+yy-radius,lo=Math.max(minX,rowLimits[row*2]-ix+radius),hi=Math.min(maxX,rowLimits[row*2+1]-ix+radius),ky=contourKernelY[yy];bounds[yy*2]=lo;bounds[yy*2+1]=hi;for(var xx=lo;xx<=hi;++xx)sum+=contourKernelX[xx]*ky;}
    if(!sum)return;
    var slow=contourAmount/sum,low=amount*(1-t)/sum,high=amount*t/sum,blend=t&&band+1<BANDS;
    for(var yy=minY;yy<=maxY;++yy){var row=iy+yy-radius,lo=bounds[yy*2],hi=bounds[yy*2+1],ky=contourKernelY[yy],pixel=(row+16)*SIDE+ix-radius+lo+16,offset=pixel*BANDS+band;
      for(var xx=lo;xx<=hi;++xx,++pixel,offset+=BANDS){var value=contourKernelX[xx]*ky;if(field){field[offset]+=value*low;if(blend)field[offset+1]+=value*high;}if(contourField)contourField[pixel]+=value*slow;if(exposureField){exposureField[offset+0]+=value*low;exposureField[offset+1]+=value*high;}}
    }
  }
  // bandWeights always returns 0..6: both adjacent-band stores are valid,
  // including t=0. Removing per-texel branches preserves accumulation order.
  function splat(field,x,y,band,t,amount,projection,contourField,contourAmount,exposureField,fineField) {
    if(typeof rasterAccumulator==="object"&&rasterAccumulator&&contourField&&exposureField&&(rasterAccumulator.skipFine||(fineField&&fineField.length===FINE_SIDE*FINE_SIDE))){
      if(amount>0||contourAmount>0)rasterAccumulator.queue(field,contourField,exposureField,rasterAccumulator.skipFine?null:fineField,projection,x,y,band,t,amount,contourAmount);
      return;
    }
    if(!(amount>0)){contourSplat(null,x,y,band,t,amount,projection,contourField,contourAmount,exposureField);return;}
    var gx=(Math.max(-1,Math.min(1,x))/DOMAIN+1)*.5*(SIDE-1),gy=(1-Math.max(-1,Math.min(1,y))/DOMAIN)*.5*(SIDE-1);
    // Actual analysis samples own the centres. A compact circular footprint
    // has a solid core and a one-cell coverage edge, without noise or jitter.
    // Normalization preserves each sample's total band energy as discs overlap.
    // Since |dx|,|dy|<=.5, cells with |xx|=3 or |yy|=3 have distance>=2.5 (weight 0).
    var weights=splat.weights||(splat.weights=new Float64Array(25)),relOffsets=splat.relOffsets||(splat.relOffsets=new Int16Array(25));
    var ix=Math.round(gx),iy=Math.round(gy),dx=ix-gx,dy=iy-gy,at=0,sum=0;
    for(var yy=-2;yy<=2;++yy){var ry=dy+yy,ry2=ry*ry,rowOff=yy*SIDE*BANDS;
      for(var xx=-2;xx<=2;++xx){var rx=dx+xx,d2=rx*rx+ry2;if(d2>=6.25)continue;var weight=d2<=2.25?1:2.5-Math.sqrt(d2);weights[at]=weight;relOffsets[at++]=rowOff+xx*BANDS;sum+=weight;}}
    if(!sum)return;
    contourSplat(null,x,y,band,t,amount,projection,contourField,contourAmount,exposureField);
    var low=amount*(1-t)/sum,high=amount*t/sum,base=(iy*SIDE+ix)*BANDS+band;
    for(var k=0;k<at;++k){var weight=weights[k],offset=base+relOffsets[k];field[offset]+=weight*low;field[offset+1]+=weight*high;}
    if(fineField&&fineField.length===FINE_SIDE*FINE_SIDE)fineSplat(fineField,gx,gy,amount);
  }
  function scaledContourMask(gridSide) {
    var cache = scaledContourMask._cache || (scaledContourMask._cache = Object.create(null));
    var entry = cache[gridSide];
    if (entry) return entry;
    var step = SIDE / gridSide, halfShift = (step - 1) * .5, radius = 2, size = 5;
    var rowLimits = [new Int16Array(gridSide * 2), new Int16Array(gridSide * 2)];
    var fullInterior = [new Uint8Array(gridSide * gridSide), new Uint8Array(gridSide * gridSide)];
    for (var p = 0; p < 2; ++p) {
      var rl = rowLimits[p], fi = fullInterior[p];
      for (var y0 = 0; y0 < gridSide; ++y0) {
        var y192 = y0 * step + halfShift, wy = (1 - y192 * 2 / (SIDE - 1)) * DOMAIN;
        var lo = gridSide, hi = -1;
        if (!p || wy >= -1e-6) {
          for (var x0 = 0; x0 < gridSide; ++x0) {
            var x192 = x0 * step + halfShift, wx = (x192 * 2 / (SIDE - 1) - 1) * DOMAIN;
            if (wx * wx + wy * wy <= 1.0000001) { if (lo === gridSide) lo = x0; hi = x0; }
          }
        }
        rl[y0 * 2] = lo; rl[y0 * 2 + 1] = hi;
      }
      for (var y1 = radius; y1 < gridSide - radius; ++y1) {
        for (var x1 = radius; x1 < gridSide - radius; ++x1) {
          var ok = 1;
          for (var yy = -radius; yy <= radius; ++yy) {
            if (rl[(y1 + yy) * 2] > x1 - radius || rl[(y1 + yy) * 2 + 1] < x1 + radius) { ok = 0; break; }
          }
          fi[y1 * gridSide + x1] = ok;
        }
      }
    }
    var sigma = 1.9117949180786433 / step, invSigma2 = 1 / (sigma * sigma), gStep = Math.exp(-invSigma2);
    var vxLut = new Float64Array(514), rxLut = new Float64Array(514);
    for (var li = 0; li <= 512; ++li) {
      var lf = -.5 + li / 512, ld = lf - radius;
      vxLut[li] = Math.exp(-.5 * ld * ld * invSigma2);
      rxLut[li] = Math.exp((radius - .5 - lf) * invSigma2);
    }
    vxLut[513] = vxLut[512]; rxLut[513] = rxLut[512];
    var rCore = 1.5 / step, rOuter = 2.5 / step;
    entry = cache[gridSide] = {
      step: step, invStep: 1 / step, halfShift: halfShift, radius: radius, size: size,
      rowLimits: rowLimits, fullInterior: fullInterior,
      gStep: gStep, vxLut: vxLut, rxLut: rxLut,
      rCore: rCore, rOuter: rOuter, rCore2: rCore * rCore, rOuter2: rOuter * rOuter, invRamp: 1 / (rOuter - rCore),
      kx: new Float64Array(5), ky: new Float64Array(5), bounds: new Int16Array(10),
      w9: new Float64Array(9), o9: new Int16Array(9)
    };
    return entry;
  }
  function contourSplatScaled(gx, gy, band, t, amount, projection, contourField, contourAmount, exposureField, gridSide, cfg) {
    if (!(amount > 0) && !(contourAmount > 0)) return;
    var ix = Math.round(gx), iy = Math.round(gy);
    if (ix < 0 || iy < 0 || ix >= gridSide || iy >= gridSide) return;
    var fx = (ix - gx + .5) * 512, fxi = fx | 0, tx = fx - fxi;
    var fy = (iy - gy + .5) * 512, fyi = fy | 0, ty = fy - fyi;
    var vxLut = cfg.vxLut, rxLut = cfg.rxLut, gStep = cfg.gStep;
    var vx = vxLut[fxi] + (vxLut[fxi + 1] - vxLut[fxi]) * tx;
    var rx = rxLut[fxi] + (rxLut[fxi + 1] - rxLut[fxi]) * tx;
    var vy = vxLut[fyi] + (vxLut[fyi + 1] - vxLut[fyi]) * ty;
    var ry = rxLut[fyi] + (rxLut[fyi + 1] - rxLut[fyi]) * ty;
    var kx0 = vx; vx *= rx; rx *= gStep;
    var kx1 = vx; vx *= rx; rx *= gStep;
    var kx2 = vx; vx *= rx; rx *= gStep;
    var kx3 = vx; vx *= rx; rx *= gStep;
    var kx4 = vx;
    var ky0 = vy; vy *= ry; ry *= gStep;
    var ky1 = vy; vy *= ry; ry *= gStep;
    var ky2 = vy; vy *= ry; ry *= gStep;
    var ky3 = vy; vy *= ry; ry *= gStep;
    var ky4 = vy;
    var pIdx = projection ? 1 : 0;
    if (cfg.fullInterior[pIdx][iy * gridSide + ix] && contourField && exposureField) {
      var sum = (kx0 + kx1 + kx2 + kx3 + kx4) * (ky0 + ky1 + ky2 + ky3 + ky4);
      if (!(sum > 0)) return;
      var invSum = 1 / sum, slow = contourAmount * invSum, low = amount * (1 - t) * invSum, high = amount * t * invSum;
      var basePixel = (iy - 2) * gridSide + (ix - 2), rowStep = gridSide, bandStep = gridSide * BANDS;
      var kY = cfg.ky; kY[0] = ky0; kY[1] = ky1; kY[2] = ky2; kY[3] = ky3; kY[4] = ky4;
      for (var yy = 0, px = basePixel, off = basePixel * BANDS + band; yy < 5; ++yy, px += rowStep, off += bandStep) {
        var kyv = kY[yy], kSlow = kyv * slow, kLow = kyv * low, kHigh = kyv * high;
        contourField[px]     += kx0 * kSlow; exposureField[off]      += kx0 * kLow; exposureField[off + 1]  += kx0 * kHigh;
        contourField[px + 1] += kx1 * kSlow; exposureField[off + 8]  += kx1 * kLow; exposureField[off + 9]  += kx1 * kHigh;
        contourField[px + 2] += kx2 * kSlow; exposureField[off + 16] += kx2 * kLow; exposureField[off + 17] += kx2 * kHigh;
        contourField[px + 3] += kx3 * kSlow; exposureField[off + 24] += kx3 * kLow; exposureField[off + 25] += kx3 * kHigh;
        contourField[px + 4] += kx4 * kSlow; exposureField[off + 32] += kx4 * kLow; exposureField[off + 33] += kx4 * kHigh;
      }
      return;
    }
    var kX = cfg.kx, kY2 = cfg.ky, rl = cfg.rowLimits[pIdx], bounds = cfg.bounds;
    kX[0] = kx0; kX[1] = kx1; kX[2] = kx2; kX[3] = kx3; kX[4] = kx4;
    kY2[0] = ky0; kY2[1] = ky1; kY2[2] = ky2; kY2[3] = ky3; kY2[4] = ky4;
    var minX = Math.max(0, 2 - ix), maxX = Math.min(4, gridSide - 1 + 2 - ix);
    var minY = Math.max(0, 2 - iy), maxY = Math.min(4, gridSide - 1 + 2 - iy);
    var sum2 = 0;
    for (var yy2 = minY; yy2 <= maxY; ++yy2) {
      var row = iy + yy2 - 2;
      var lo = Math.max(minX, rl[row * 2] - ix + 2), hi = Math.min(maxX, rl[row * 2 + 1] - ix + 2);
      bounds[yy2 * 2] = lo; bounds[yy2 * 2 + 1] = hi;
      if (lo <= hi) {
        var kyv2 = kY2[yy2], rowSum = 0;
        for (var xx2 = lo; xx2 <= hi; ++xx2) rowSum += kX[xx2];
        sum2 += rowSum * kyv2;
      }
    }
    if (!(sum2 > 0)) return;
    var invSum2 = 1 / sum2, slow2 = contourAmount * invSum2, low2 = amount * (1 - t) * invSum2, high2 = amount * t * invSum2;
    for (var yy3 = minY; yy3 <= maxY; ++yy3) {
      var lo3 = bounds[yy3 * 2], hi3 = bounds[yy3 * 2 + 1];
      if (lo3 > hi3) continue;
      var kyv3 = kY2[yy3], kSlow3 = kyv3 * slow2, kLow3 = kyv3 * low2, kHigh3 = kyv3 * high2;
      var pixel3 = (iy + yy3 - 2) * gridSide + ix - 2 + lo3, offset3 = pixel3 * BANDS + band;
      for (var xx3 = lo3; xx3 <= hi3; ++xx3, ++pixel3, offset3 += BANDS) {
        var kv = kX[xx3];
        if (contourField) contourField[pixel3] += kv * kSlow3;
        if (exposureField) { exposureField[offset3] += kv * kLow3; exposureField[offset3 + 1] += kv * kHigh3; }
      }
    }
  }
  function splatScaled(field, x, y, band, t, amount, projection, contourField, contourAmount, exposureField, gridSide) {
    var cfg = scaledContourMask(gridSide);
    var cx = x < -1 ? -1 : x > 1 ? 1 : x, cy = y < -1 ? -1 : y > 1 ? 1 : y;
    var gx = ((cx / DOMAIN + 1) * .5 * (SIDE - 1) - cfg.halfShift) * cfg.invStep;
    var gy = ((1 - cy / DOMAIN) * .5 * (SIDE - 1) - cfg.halfShift) * cfg.invStep;
    if (!(amount > 0)) {
      contourSplatScaled(gx, gy, band, t, amount, projection, contourField, contourAmount, exposureField, gridSide, cfg);
      return;
    }
    var ix = Math.round(gx), iy = Math.round(gy), dx = ix - gx, dy = iy - gy;
    var rCore2 = cfg.rCore2, rOuter = cfg.rOuter, rOuter2 = cfg.rOuter2, invRamp = cfg.invRamp;
    var weights = cfg.w9, relOffsets = cfg.o9, at = 0, sum = 0, rowStride = gridSide * BANDS;
    for (var yy = -1; yy <= 1; ++yy) {
      var ry = dy + yy, ry2 = ry * ry, rowOff = yy * rowStride;
      for (var xx = -1; xx <= 1; ++xx) {
        var rx = dx + xx, d2 = rx * rx + ry2;
        if (d2 >= rOuter2) continue;
        var w = d2 <= rCore2 ? 1 : (rOuter - Math.sqrt(d2)) * invRamp;
        weights[at] = w; relOffsets[at++] = rowOff + xx * BANDS; sum += w;
      }
    }
    if (!(sum > 0)) return;
    contourSplatScaled(gx, gy, band, t, amount, projection, contourField, contourAmount, exposureField, gridSide, cfg);
    var invSum = 1 / sum, low = amount * (1 - t) * invSum, high = amount * t * invSum;
    var base = (iy * gridSide + ix) * BANDS + band;
    for (var k = 0; k < at; ++k) {
      var wv = weights[k], offset = base + relOffsets[k];
      field[offset] += wv * low; field[offset + 1] += wv * high;
    }
  }
  // Opacity plane: quarter-size cells, smooth quartic bump of radius 1.5 cells. 4g+1.5
  // lands on the reconstruction's pixel centres. Weights sum to 4, the value from the
  // 384 plane, so one grain keeps its peak and fades on the same clock; a uniform field
  // lands at a quarter of the coarse density and the doubled haze glow fills the body.
  function fineSplat(fineField,gx,gy,amount) {
    if(!(amount>0))return;
    var fx=4*gx+1.5,fy=4*gy+1.5,jx=Math.round(fx),jy=Math.round(fy);
    if(jx<3||jy<3||jx>FINE_SIDE-4||jy>FINE_SIDE-4)return;
    var weights=fineSplat.weights||(fineSplat.weights=new Float64Array(25)),relOffsets=fineSplat.relOffsets||(fineSplat.relOffsets=new Int16Array(25));
    var dx=jx-fx,dy=jy-fy,at=0,sum=0;
    for(var yy=-2;yy<=2;++yy){var ry=dy+yy,ry2=ry*ry,rowOff=yy*FINE_SIDE,xLim=yy===-2||yy===2?1:2;
      for(var xx=-xLim;xx<=xLim;++xx){var rx=dx+xx,d2=rx*rx+ry2;if(d2>=2.25)continue;var q=1-d2/2.25,weight=q*q;weights[at]=weight;relOffsets[at++]=rowOff+xx;sum+=weight;}}
    if(!sum)return;var unit=amount*4/sum,base=jy*FINE_SIDE+jx,peak=fineField._peak||0;
    for(var k=0;k<at;++k){var o=base+relOffsets[k],v=fineField[o]+=weights[k]*unit;if(v>peak)peak=v;}
    fineField._peak=peak;
  }

  function depositDirection(s,qx,qy,qz,band,t,amount,contourAmount){
    s.cloudInputPresent=s.cloudInputPresent||[false,false];
    var gSide=(s.gridSide===96||s.gridSide===64)?s.gridSide:SIDE;
    var cells=gSide*gSide,bandCells=cells*BANDS;
    if(!s.fields||s.fields.length<2)s.fields=[rasterProjectionPlane(s,0,bandCells),rasterProjectionPlane(s,1,bandCells)];
    if(!s.contourExposureFields||s.contourExposureFields.length<2)s.contourExposureFields=[rasterProjectionPlane(s,0,bandCells),rasterProjectionPlane(s,1,bandCells)];
    if(!s.contourFields||s.contourFields.length<2)s.contourFields=[rasterProjectionPlane(s,0,cells),rasterProjectionPlane(s,1,cells)];s.contourEnergy=s.contourEnergy||0;
    if(!s.skipFine&&(!s.densityFine||s.densityFine.length<2))s.densityFine=[rasterProjectionPlane(s,0,FINE_SIDE*FINE_SIDE),rasterProjectionPlane(s,1,FINE_SIDE*FINE_SIDE)];
    if(amount>0||contourAmount>0)s.fieldsZero=false;
    var fieldAmt=(s.workerLazyDecay&&s.workerFieldScale>0&&s.workerFieldScale<1)?(amount/s.workerFieldScale):amount;
    if(gSide<SIDE){
      if(s.projectionOnly!==1){if(s.rasterProjectionOnly!==1)splatScaled(s.fields[0],qx,qy,band,t,fieldAmt,0,s.contourFields[0],contourAmount,s.contourExposureFields[0],gSide);s.energy+=amount;s.contourEnergy+=contourAmount;if(amount>0){s.exposureDirty[0]=true;s.cloudInputPresent[0]=true;}}
      if(s.projectionOnly===0)return;
      if(qz < -DIRECTION_EPSILON){s.withheldFront+=amount;return;}
      if(s.rasterProjectionOnly!==0)splatScaled(s.fields[1],qx,Math.max(0,qz),band,t,fieldAmt,1,s.contourFields[1],contourAmount,s.contourExposureFields[1],gSide);s.energy+=amount;s.contourEnergy+=contourAmount;if(amount>0){s.exposureDirty[1]=true;s.cloudInputPresent[1]=true;}
      return;
    }
    var fine0=s.skipFine?null:(s.densityFine&&s.densityFine[0]);
    var fine1=s.skipFine?null:(s.densityFine&&s.densityFine[1]);
    if(s.projectionOnly!==1){if(s.rasterProjectionOnly!==1)splat(s.fields[0],qx,qy,band,t,fieldAmt,0,s.contourFields[0],contourAmount,s.contourExposureFields[0],fine0);s.energy+=amount;s.contourEnergy+=contourAmount;if(amount>0){s.exposureDirty[0]=true;s.cloudInputPresent[0]=true;}}
    if(s.projectionOnly===0)return;
    if(qz < -DIRECTION_EPSILON){s.withheldFront+=amount;return;}
    if(s.rasterProjectionOnly!==0)splat(s.fields[1],qx,Math.max(0,qz),band,t,fieldAmt,1,s.contourFields[1],contourAmount,s.contourExposureFields[1],fine1);s.energy+=amount;s.contourEnergy+=contourAmount;if(amount>0){s.exposureDirty[1]=true;s.cloudInputPresent[1]=true;}
  }
  function mapped(s,frame) { return !!frame && !!frame.mapped && s.config.mapping!=="unmapped" && s.config.speakers.length===frame.channels && s.validLayout; }
  function materializeDisplay(s) {
    (s.details||[]).forEach(materializeDisplay);
    if(!s.displayLazy)return;
    if(s.leanSnapshot){
      s.fields=[new Float32Array(SIDE*SIDE*BANDS),new Float32Array(SIDE*SIDE*BANDS)];
      s.contourExposureFields=[new Float32Array(SIDE*SIDE*BANDS),new Float32Array(SIDE*SIDE*BANDS)];
      s.contourFields=[new Float32Array(SIDE*SIDE),new Float32Array(SIDE*SIDE)];
      s.contourHistory=[new Float32Array(SIDE*SIDE),new Float32Array(SIDE*SIDE)];
      s.densityFine=[new Float32Array(FINE_SIDE*FINE_SIDE),new Float32Array(FINE_SIDE*FINE_SIDE)];
      s.leanSnapshot=false;s.fieldsZero=true;
    }else{
      [["fields",s.displayFieldScale],["contourExposureFields",s.displayFieldScale],["densityFine",s.displayFieldScale],["contourFields",s.displayContourScale]].forEach(function(pair){(s[pair[0]]||[]).forEach(function(field){for(var i=0;i<field.length;++i)field[i]*=pair[1];if(pair[0]==="densityFine"&&field._peak>0)field._peak=Math.fround(field._peak*pair[1]);});});
    }
    s.displayLazy=false;s.displayScaleBaseMs=null;s.displayFieldScale=s.displayContourScale=1;s.density=null;s.dirty=true;
  }
  function accept(s,buffer,verified,particleStride) {
    materializeDisplay(s);
    var acceptStarted=nowMs();
    var skipMeta=!!(s.skipRaster||s.rasterProjectionOnly===1),eps2=DIRECTION_EPSILON*DIRECTION_EPSILON;
    var packet=decode(buffer,verified,skipMeta); if (!packet) { s.message="Invalid spatial data"; s.phaseOverlayPeriod=0; schedulePaint(s); return false; }
    var time=nowMs();
    // When live catch-up caps a single Detailed/Overview frame across a short
    // UI/IPC stall (sequence skipped > 1, fresh active audio), clamp the
    // pre-deposit advance delta so one skipped beat cannot collapse 85-98% of
    // accumulated cloud history into a single thin FFT hop ("visual reset").
    if (packet.frames.length === 1 && s.sequence > 0n) {
      var f0 = packet.frames[0];
      if (f0 && f0.generation === s.generation && f0.sequence > s.sequence + 1n && f0.age <= 0.35 && f0.duration > 0) {
        var f0Active = f0.particleCount > 0;
        if (!f0Active && f0.details && f0.details.length) {
          for (var dci0 = 0; dci0 < f0.details.length; ++dci0) {
            if (f0.details[dci0] && f0.details[dci0].particleCount > 0) { f0Active = true; break; }
          }
        }
        if (f0Active) {
          var maxGapMs = Math.max(f0.duration * 2000, 33.4);
          var minAdv = time - maxGapMs;
          if (Number.isFinite(s.advancedMs) && s.advancedMs < minAdv && (time - s.advancedMs) < 1000) s.advancedMs = minAdv;
          var dets0 = s.details;
          if (dets0 && dets0.length) {
            for (var dgi0 = 0; dgi0 < dets0.length; ++dgi0) {
              var dg0 = dets0[dgi0];
              if (dg0 && Number.isFinite(dg0.advancedMs) && dg0.advancedMs < minAdv && (time - dg0.advancedMs) < 1000) dg0.advancedMs = minAdv;
            }
          }
        }
      }
    }
    var prevAnyEnergySync=s.key!=null?hasAnyEnergy(s):false;
    var prevGenSync=s.generation,prevCorrUpdatesSync=s.correlationUpdates||0;
    var prevHasLinksSync=!!(s.renderedCorrelations&&s.renderedCorrelations.length);
    var prevStatusSync=s.key!=null&&s.paints&&typeof status==="function"?status(s):null;
    var prevWarnSync=s.key!=null&&s.paints&&typeof warningText==="function"?warningText(s):null;
    advance(s,time); var active=hasVisibleView(s,"accept"),changed=!!s.message||s.historyDrops!==packet.historyDrops;
    s.historyDrops=packet.historyDrops; s.message=""; s.consecutiveReadErrors=0;
    packet.frames.forEach(function (frame) {
      if (s.generation !== frame.generation || s.frame && (s.frame.channels !== frame.channels || s.frame.sampleRate !== frame.sampleRate)) { clearEnergy(s); s.generation=frame.generation; s.sequence=0n; s.frame=null; s.acquiredMs=null;s.displayPhases=null;s.displayCorrelations=null;s.renderedCorrelations=null;s.renderedCorrelationMap=null;s.renderedCorrRev=(s.renderedCorrRev||0)+1;s.renderedActiveRev=(s.renderedActiveRev||0)+1;s.correlationEndSample=0n;s.correlationAcquiredMs=null;s.correlationAvailable=false; changed=true; }
      if (frame.sequence < s.sequence || frame.sequence===0n && s.sequence>0n) return;
      var acquisition=time-frame.age*1000;
      var prevHasDetails = !!(s.frame && (s.frame.version === 6 || s.frame.version === 8) &&
        (s.frame.detailCount === 5 || (s.frame.details && s.frame.details.length === 5)));
      var allDetailsSeeded = !!(s.details && s.details.length === 5 &&
        s.details.every(function(g){return g.skipRaster || g.frame !== null;}));
      var upgradeDetailSameSeq = !!(s.frame && frame.sequence === s.sequence &&
        s.config && s.config.detailsEnabled && s.details && s.details.length &&
        frame.details && frame.details.length === 5 && !(prevHasDetails && allDetailsSeeded));
      if (frame.sequence === s.sequence && s.frame && !upgradeDetailSameSeq) { if(acquisition<s.acquiredMs){s.acquiredMs=acquisition;changed=true;}if(frame.version>=5&&!skipMeta){var stamp=s.correlationAcquiredMs,updates=s.correlationUpdates,available=s.correlationAvailable;acceptCorrelations(s,frame,acquisition);if(stamp!==s.correlationAcquiredMs||updates!==s.correlationUpdates||available!==s.correlationAvailable)changed=true;}return; }
      if(!skipMeta){
        if(!upgradeDetailSameSeq||(frame.phases&&frame.phases.length)){
          var previous=s.displayPhases||[],alpha=-Math.expm1(-frame.duration/.4);
          s.displayPhases=frame.phases.map(function(pair,i){var old=previous[i],value=pair.correlation;
            if(pair.valid&&old&&old.valid&&old.a===pair.a&&old.b===pair.b)value=old.correlation+alpha*(value-old.correlation);
            return {a:pair.a,b:pair.b,aggregate:pair.aggregate,valid:pair.valid,correlation:value};});
        }
        if(!upgradeDetailSameSeq||frame.correlationCount>0)acceptCorrelations(s,frame,acquisition);
      }
      var pp=typeof activePollPeriod==="function"?activePollPeriod(s):POLL_PERIOD;
      var frameHasSignal=frame.particleCount>0||
        (frame.details&&frame.details.some(function(dt){return dt&&dt.particleCount>0;}))||
        (frame.phases&&frame.phases.some(function(ph){return ph&&ph.valid;}))||
        (frame.correlations&&frame.correlations.some(function(cr){return cr&&cr.valid;}));
      if(frameHasSignal)s.lastActiveAudioMs=time;
      s.lastNewFrameMs=time;
      if(frameHasSignal||typeof isSilentAudioBackoff!=="function"||!isSilentAudioBackoff(s,time)){
        s.nextRequest=Math.min(s.nextRequest&&s.nextRequest>time?s.nextRequest:time+pp,time+pp);
      }
      changed=true;s.sequence=frame.sequence; s.frame=frame; s.acquiredMs=acquisition;
      if (!mapped(s,frame)) { clearEnergy(s); return; }
      if(frame.version<3){clearEnergy(s);s.message="Direction detail unavailable";return;}
      if (!active || frame.age>HISTORY_SECONDS) {
        // A skipped frame cannot leave old nonempty evidence behind when a
        // hidden synchronous view reappears, including its independent groups.
        [s].concat(s.details||[]).forEach(function(group){group.cloudInputPresent=[false,false];group.cloudPresentation=null;});
        return;
      }
      if(rasterAcceptTiming&&frame.details.length===5)rasterAcceptTiming.fiveDetailFrames++;
      s.frontBelowCount=0;s.frontDepthCount=0;var response=responseSeconds(s.config),scale=-Math.expm1(-frame.duration/response)*Math.exp(-frame.age/response),d=frame.data,mass=frameMass(s.config,frame);
      var skipRootRaster=!!(s.skipRaster||s.skipOverviewOnly||upgradeDetailSameSeq);
      if(!skipRootRaster)beginContour(s);
      var particleStarted=!skipRootRaster?startRasterParticles():null;
      var rootStride=(particleStride>1&&frame.particleCount>64)?particleStride:1;
      if(!skipRootRaster){
        var rfa=frame.f32,ru32=frame.u32,autoOn=!!s.config.autoscale,rOnly1=s.rasterProjectionOnly===1,rCount=frame.particleCount;
        if(frame.stride===8){
          var hLutR=compactHalfLut(),inv2047R=1/2047,inv511R=1/511;
          if(ru32){
            for(var p=0;p<rCount;p+=rootStride){
              var bo=p*2,w0=ru32[bo],w1=ru32[bo+1],intensity=hLutR[w1>>>16];if(autoOn)intensity=Math.fround(intensity*mass);
              var qx=((w0&0xFFF)-2047)*inv2047R,qy=(((w0>>>12)&0xFFF)-2047)*inv2047R,qz=((((w1&0xF)<<8)|(w0>>>24))-2047)*inv2047R,xz2=qx*qx+qz*qz;
              if(qz < -DIRECTION_EPSILON)++s.frontBelowCount;else if(xz2<=eps2&&xz2+qy*qy>eps2)++s.frontDepthCount;
              var bc=(w1>>>4)&0xFFF,bIdx=bc>>>9,bT=(bc&0x1FF)*inv511R;
              depositDirection(s,qx,qy,qz,bIdx,bT,intensity*scale*rootStride,intensity*rootStride);
            }
          }else{
            for(var p=0;p<rCount;p+=rootStride){
              var o=frame.offset+p*8,w0=d.getUint32(o,true),w1=d.getUint32(o+4,true),intensity=hLutR[w1>>>16];if(autoOn)intensity=Math.fround(intensity*mass);
              var qx=((w0&0xFFF)-2047)*inv2047R,qy=(((w0>>>12)&0xFFF)-2047)*inv2047R,qz=((((w1&0xF)<<8)|(w0>>>24))-2047)*inv2047R,xz2=qx*qx+qz*qz;
              if(qz < -DIRECTION_EPSILON)++s.frontBelowCount;else if(xz2<=eps2&&xz2+qy*qy>eps2)++s.frontDepthCount;
              var bc=(w1>>>4)&0xFFF,bIdx=bc>>>9,bT=(bc&0x1FF)*inv511R;
              depositDirection(s,qx,qy,qz,bIdx,bT,intensity*scale*rootStride,intensity*rootStride);
            }
          }
        }else if(rfa){
          for(var p=0;p<rCount;p+=rootStride){
            var bo=p*9,intensity=rfa[bo+5];if(autoOn)intensity=Math.fround(intensity*mass);
            var qx=rfa[bo+6],qy=rfa[bo+7],qz=rfa[bo+8],xz2=qx*qx+qz*qz;
            if(qz < -DIRECTION_EPSILON)++s.frontBelowCount;else if(xz2<=eps2&&xz2+qy*qy>eps2)++s.frontDepthCount;
            var w=intensity>0&&!(rOnly1&&qz<-DIRECTION_EPSILON)?bandWeights(rfa[bo+3]):[0,0];
            depositDirection(s,qx,qy,qz,w[0],w[1],intensity*scale*rootStride,intensity*rootStride);
          }
        }else{
          for(var p=0;p<rCount;p+=rootStride){
            var o=frame.offset+p*frame.stride,intensity=d.getFloat32(o+20,true);if(autoOn)intensity=Math.fround(intensity*mass);
            var qx=d.getFloat32(o+24,true),qy=d.getFloat32(o+28,true),qz=d.getFloat32(o+32,true),xz2=qx*qx+qz*qz;
            if(qz < -DIRECTION_EPSILON)++s.frontBelowCount;else if(xz2<=eps2&&xz2+qy*qy>eps2)++s.frontDepthCount;
            var w=intensity>0&&!(rOnly1&&qz<-DIRECTION_EPSILON)?bandWeights(d.getFloat32(o+12,true)):[0,0];
            depositDirection(s,qx,qy,qz,w[0],w[1],intensity*scale*rootStride,intensity*rootStride);
          }
        }
      }
      if(!skipRootRaster&&rasterAccumulator)rasterAccumulator.flush();
      if(!skipRootRaster)finishRasterParticles(particleStarted);
      if(!skipRootRaster)finishContour(s,frame,acquisition,time);
      var anyExplicitDetail = frame.details && frame.details.length === 5 &&
        frame.details.some(function(dt){return dt && dt.particleCount > 0;});
      var fallbackDetailFromOverview = !anyExplicitDetail && frame.details && frame.details.length === 5 && frame.particleCount > 0;
      (s.detailsIdle?[]:s.details||[]).forEach(function(group,i){if(group.skipRaster)return;var detail=frame.details[i];
        var grpDef=s.config&&s.config.detailGroups&&s.config.detailGroups[i];
        var grpHasMembers=!grpDef||!Array.isArray(grpDef.members)||grpDef.members.length>0;
        var useOverviewFallback=!!(fallbackDetailFromOverview&&detail&&detail.particleCount===0&&grpHasMembers);
        group.frame=detail?Object.assign({},frame,detail):null;group.acquiredMs=acquisition;
        if(!detail){clearEnergy(group);return;}
        beginContour(group);var mass=frameMass(s.config,useOverviewFallback?frame:group.frame);
        var detailParticleStarted=startRasterParticles();
        if(useOverviewFallback){
          var fbStride=(particleStride>1&&frame.particleCount>64)?particleStride:1;
          var fbF32=frame.f32,fbU32=frame.u32,fbCount=frame.particleCount,fbAuto=!!s.config.autoscale,fbProj1=group.projectionOnly===1,fbId=group.id;
          var matchDetailSlice=function(qx,qy,qz){
            if(fbId===0)return qz<=0.15;
            if(fbId===1)return qz>0.15;
            var rxy=Math.hypot(qx,qy),deg=rxy<=1e-5?90:Math.abs(Math.atan2(qx,qy)*180/Math.PI);
            return fbId===2?(deg<50):(fbId===3?(deg>=50&&deg<=130):(deg>130));
          };
          if(frame.stride===8){
            var hLutFb=compactHalfLut(),inv2047Fb=1/2047,inv511Fb=1/511;
            for(var fp=0;fp<fbCount;fp+=fbStride){
              var fw0,fw1;
              if(fbU32){var fbo=fp*2;fw0=fbU32[fbo];fw1=fbU32[fbo+1];}
              else{var fo=frame.offset+fp*8;fw0=d.getUint32(fo,true);fw1=d.getUint32(fo+4,true);}
              var fqx=((fw0&0xFFF)-2047)*inv2047Fb,fqy=(((fw0>>>12)&0xFFF)-2047)*inv2047Fb,fqz=((((fw1&0xF)<<8)|(fw0>>>24))-2047)*inv2047Fb;
              if(!matchDetailSlice(fqx,fqy,fqz))continue;
              var fint=hLutFb[fw1>>>16];if(fbAuto)fint=Math.fround(fint*mass);
              var fbc=(fw1>>>4)&0xFFF;
              depositDirection(group,fqx,fqy,fqz,fbc>>>9,(fbc&0x1FF)*inv511Fb,fint*scale*fbStride,fint*fbStride);
            }
          }else{
            for(var fp=0;fp<fbCount;fp+=fbStride){
              var fint,fqx,fqy,fqz,ffreq;
              if(fbF32){var fbo=fp*9;fint=fbF32[fbo+5];fqx=fbF32[fbo+6];fqy=fbF32[fbo+7];fqz=fbF32[fbo+8];ffreq=fbF32[fbo+3];}
              else{var fo=frame.offset+fp*frame.stride;fint=d.getFloat32(fo+20,true);fqx=d.getFloat32(fo+24,true);fqy=d.getFloat32(fo+28,true);fqz=d.getFloat32(fo+32,true);ffreq=d.getFloat32(fo+12,true);}
              if(!matchDetailSlice(fqx,fqy,fqz))continue;
              if(fbAuto)fint=Math.fround(fint*mass);
              var fw=fint>0&&!(fbProj1&&fqz<-DIRECTION_EPSILON)?bandWeights(ffreq):[0,0];
              depositDirection(group,fqx,fqy,fqz,fw[0],fw[1],fint*scale*fbStride,fint*fbStride);
            }
          }
          if(rasterAccumulator)rasterAccumulator.flush();
          finishRasterParticles(detailParticleStarted);
          finishContour(group,frame,acquisition,time);group.dirty=true;
          return;
        }
        var detStride=(particleStride>1&&detail.particleCount>64)?particleStride:1;
        var dfa=detail.f32,du32=detail.u32,dCount=detail.particleCount,dAuto=!!s.config.autoscale,dProj1=group.projectionOnly===1;
        if(detail.stride===8){
          var hLutD=compactHalfLut(),inv2047D=1/2047,inv511D=1/511;
          if(du32){
            for(var p=0;p<dCount;p+=detStride){
              var dbo=p*2,dw0=du32[dbo],dw1=du32[dbo+1],intensity=hLutD[dw1>>>16];if(dAuto)intensity=Math.fround(intensity*mass);
              var qx=((dw0&0xFFF)-2047)*inv2047D,qy=(((dw0>>>12)&0xFFF)-2047)*inv2047D,qz=((((dw1&0xF)<<8)|(dw0>>>24))-2047)*inv2047D;
              var dbc=(dw1>>>4)&0xFFF;
              depositDirection(group,qx,qy,qz,dbc>>>9,(dbc&0x1FF)*inv511D,intensity*scale*detStride,intensity*detStride);
            }
          }else{
            for(var p=0;p<dCount;p+=detStride){
              var o=detail.offset+p*8,dw0=d.getUint32(o,true),dw1=d.getUint32(o+4,true),intensity=hLutD[dw1>>>16];if(dAuto)intensity=Math.fround(intensity*mass);
              var qx=((dw0&0xFFF)-2047)*inv2047D,qy=(((dw0>>>12)&0xFFF)-2047)*inv2047D,qz=((((dw1&0xF)<<8)|(dw0>>>24))-2047)*inv2047D;
              var dbc=(dw1>>>4)&0xFFF;
              depositDirection(group,qx,qy,qz,dbc>>>9,(dbc&0x1FF)*inv511D,intensity*scale*detStride,intensity*detStride);
            }
          }
        }else if(dfa){
          for(var p=0;p<dCount;p+=detStride){
            var dbo=p*9,intensity=dfa[dbo+5];if(dAuto)intensity=Math.fround(intensity*mass);
            var qx=dfa[dbo+6],qy=dfa[dbo+7],qz=dfa[dbo+8];
            var w=intensity>0&&!(dProj1&&qz<-DIRECTION_EPSILON)?bandWeights(dfa[dbo+3]):[0,0];
            depositDirection(group,qx,qy,qz,w[0],w[1],intensity*scale*detStride,intensity*detStride);
          }
        }else{
          for(var p=0;p<dCount;p+=detStride){var o=detail.offset+p*36,intensity=d.getFloat32(o+20,true);if(dAuto)intensity=Math.fround(intensity*mass);var qx=d.getFloat32(o+24,true),qy=d.getFloat32(o+28,true),qz=d.getFloat32(o+32,true),w=intensity>0&&!(dProj1&&qz<-DIRECTION_EPSILON)?bandWeights(d.getFloat32(o+12,true)):[0,0];depositDirection(group,qx,qy,qz,w[0],w[1],intensity*scale*detStride,intensity*detStride);}
        }
        if(rasterAccumulator)rasterAccumulator.flush();
        finishRasterParticles(detailParticleStarted);
        finishContour(group,frame,acquisition,time);group.dirty=true;
      });
      s.deposits++;s.dirty=true;
    });
    s.acceptCalls=(s.acceptCalls||0)+1;s.acceptWorkMs=(s.acceptWorkMs||0)+nowMs()-acceptStarted;
    if(s.key!=null&&typeof advanceCorrelations==="function")advanceCorrelations(s,0);
    var hasEnergyAfterAccept=hasAnyEnergy(s);
    if(s.key!=null&&typeof nextPaint==="function"){
      var hasLinksSync=!!(s.renderedCorrelations&&s.renderedCorrelations.length);
      var corrUnchangedSync=((s.correlationUpdates||0)===prevCorrUpdatesSync)||(!prevHasLinksSync&&!hasLinksSync);
      var silentSteadySync=s.paints>0&&!prevAnyEnergySync&&!hasEnergyAfterAccept&&
        s.generation===prevGenSync&&!s.phaseAnimating&&corrUnchangedSync&&
        (typeof status!=="function"||status(s)===prevStatusSync)&&
        (typeof warningText!=="function"||warningText(s)===prevWarnSync)&&
        (!s.displayPhases||!s.displayPhases.some(function(p){return p&&p.valid;}));
      s.dirtySnapshot=!silentSteadySync;
      if(silentSteadySync){nextPaint(s);return true;}
    }
    if(changed||hasEnergyAfterAccept){s.phaseOverlayPeriod=0;schedulePaint(s);} return true;
  }
  // Independent 20 Hz..maxHz energy-normalized cross spectra. Only a new
  // measurement timestamp advances the 400 ms display filter, never polling/RAF.
  function acceptCorrelations(s,frame,acquisition){
    s.correlationAvailable=frame.version>=5&&frame.correlationCount>0&&frame.correlationEndSample>0n;
    if(!s.correlationAvailable)return;
    var measured=acquisition-Number(frame.endSample-frame.correlationEndSample)/frame.sampleRate*1000;
    if(s.correlationEndSample&&frame.correlationEndSample<=s.correlationEndSample){if(frame.correlationEndSample===s.correlationEndSample)s.correlationAcquiredMs=Math.min(s.correlationAcquiredMs,measured);return;}
    var prevList=s.displayCorrelations||[],prevMap=null,dt=s.correlationEndSample?Number(frame.correlationEndSample-s.correlationEndSample)/frame.sampleRate:0,alpha=-Math.expm1(-dt/.4);
    s.displayCorrelations=frame.correlations.map(function(pair,i){var old=prevList[i];
      if(!old||old.a!==pair.a||old.b!==pair.b){if(!prevMap)prevMap=new Map(prevList.map(function(p){return [p.a*128+p.b,p];}));old=prevMap.get(pair.a*128+pair.b);}
      var value=pair.correlation;if(pair.valid&&old&&old.valid)value=old.correlation+alpha*(value-old.correlation);
      return {a:pair.a,b:pair.b,valid:pair.valid,correlation:value};});
    s.correlationEndSample=frame.correlationEndSample;s.correlationAcquiredMs=measured;s.correlationUpdates=(s.correlationUpdates||0)+1;
  }
  function correlationAge(s){return s.correlationAcquiredMs==null?Infinity:Math.max(0,(nowMs()-s.correlationAcquiredMs)/1000);}
  function receiveFrame(key,buffer,context,bandId) { var s=lookupState(key,bandId!==undefined?bandId:(context&&context.bandId));if(!s||!live(s)||!sameContext(s,context))return false;var cur=peekPacketLatestCursor(buffer);if(cur&&cur.hasSignal){s.silentPacketStreak=0;s.emptyPollStreak=0;s._silentAudioBackoff=false;s.lastActiveAudioMs=nowMs();}s.detailsIdle=detailsIdle(s);var ok=accept(s,buffer);if(ok&&nebulaPerfEnabled())recordNebulaPerfData(s,nowMs());return ok; }
  // Each visible analyzer owns a bounded raster worker. DSP remains in the
  // native analyzer thread; bin validation and density accumulation no longer
  // block the shared WebView thread used by spectra, meters and interaction.
  // Use the very same pure functions for the worker and synchronous fallback.
  function rasterFrame(frame) {
    if(!frame)return null;
    return {
      version:frame.version,stride:frame.stride,sequence:frame.sequence,endSample:frame.endSample,
      sampleRate:frame.sampleRate,age:frame.age,generation:frame.generation,
      channels:frame.channels,mapped:frame.mapped,particleCount:frame.particleCount,
      phaseCount:frame.phaseCount,drops:frame.drops,sanitized:frame.sanitized,
      acquisitionMs:frame.acquisitionMs,duration:frame.duration,
      correlationCount:frame.correlationCount,correlationEndSample:frame.correlationEndSample,
      detailCount:frame.detailCount,id:frame.id
    };
  }
  // Lossless transport only: ownership permits a scan; raw bits decide zero.
  function rasterZeroBits(field) {
    if(typeof verifiedZeroPlanes==="object"&&verifiedZeroPlanes&&verifiedZeroPlanes.has(field))return true;
    var words=new Uint32Array(field.buffer,field.byteOffset,field.byteLength/4);
    for(var i=0;i<words.length;++i)if(words[i]!==0)return false;
    if(typeof verifiedZeroPlanes==="object"&&verifiedZeroPlanes)verifiedZeroPlanes.add(field);
    return true;
  }
  function rasterPlaneLength(key){return key==="densityFine"||key==="density"?FINE_SIDE*FINE_SIDE:SIDE*SIDE*((key==="fields"||key==="contourExposureFields")?BANDS:1);}
  function rasterPlaneCopy(s,field,projection,key,transfers) {
    var unowned=s.skipRaster||s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection;
    var length=rasterPlaneLength(key),Type=Float32Array;
    if(transfers&&!s.displayLazy&&unowned&&field.constructor===Type&&field.length===length&&rasterZeroBits(field))
      return {nebulaZeroPlane:1,type:"Float32Array",length:field.length};
    var copy=field.slice();
    if(s.displayLazy&&!unowned&&key!=="contourHistory"&&key!=="density"){var scale=(key==="fields"||key==="contourExposureFields"||key==="densityFine")?s.displayFieldScale:s.displayContourScale;for(var i=0;i<copy.length;++i)copy[i]*=scale;}
    if(transfers&&copy.byteLength)transfers.push(copy.buffer);return copy;
  }
  // Fixed byte counters measure explicit JS payloads, not engine/GPU copies.
  function transferCount(s,key,value) {
    try {var stats=s.transferStats||(s.transferStats={schema:"nebula-transfer-bytes-v1",scope:"successful explicit typed payloads; snapshot bytes only matched complete groups; not serializer, engine allocation or GPU bytes"});if(!Number.isFinite(value)||value<0){stats[key+"Unavailable"]=(stats[key+"Unavailable"]||0)+1;return;}stats[key]=(stats[key]||0)+value;}catch(_){}
  }
  function rasterPayloadBytes(state) {
    try {var seen=new Set(),bytes=0;
    function add(field){if(field&&field.buffer&&!seen.has(field.buffer)){seen.add(field.buffer);bytes+=field.buffer.byteLength;}}
    function visit(group){["fields","contourExposureFields","densityFine","contourFields","contourHistory","density"].forEach(function(key){(group[key]||[]).forEach(add);});(group.contourCache||[]).forEach(function(cache){if(cache){add(cache.blur);add(cache.cells);}});(group.details||[]).forEach(visit);}
    visit(state);return bytes;}catch(_){return null;}
  }
  // A detail's excluded projection remains positive zero for its lifetime.
  // Cache only that projection on its live detail identity, never root/owned
  // fields. Clear and display decay preserve zero; replacing a detail retires
  // its cache. Changing projection discards its cache rather than promoting it.
  var rasterZeroCaches=new WeakMap();
  function selectedZeroPlane(Type,length,key,projection,state,owner,statsOwner) {
    var eligible=owner&&owner!==statsOwner&&(owner.projectionOnly===0||owner.projectionOnly===1)&&state.projectionOnly===owner.projectionOnly&&projection===1-owner.projectionOnly;
    var cache=eligible?rasterZeroCaches.get(owner):null,plane=null;
    if(eligible){if(!cache||cache.projectionOnly!==owner.projectionOnly){cache={projectionOnly:owner.projectionOnly,planes:{}};rasterZeroCaches.set(owner,cache);}plane=cache.planes[key];if(plane&&plane.constructor===Type&&plane.length===length){if(statsOwner)transferCount(statsOwner,"zeroReusedBytes",plane.byteLength);return plane;}}
    plane=new Type(length);if(statsOwner)transferCount(statsOwner,"zeroExpandedBytes",plane.byteLength);if(eligible)cache.planes[key]=plane;return plane;
  }
  function expandRasterZeroPlanes(state, allocate, statsOwner, owner) {
    if(!state.leanSnapshot||state.fields||state.contourExposureFields||state.contourFields||state.contourHistory||state.density){
      ["fields","contourExposureFields","contourFields","contourHistory","density"].forEach(function(key){
        (state[key]||[]).forEach(function(field,projection){
          if(!field||field.nebulaZeroPlane!==1)return;
          var type="Float32Array",Type=Float32Array,length=rasterPlaneLength(key);
          if(field.type!==type||field.length!==length)throw new Error("Invalid zero-plane descriptor");
          // Validate every descriptor. Reuse only the trusted live detail's
          // excluded zero projection; owned/unknown states retain fresh storage.
          if(allocate!==false)state[key][projection]=selectedZeroPlane(Type,length,key,projection,state,owner,statsOwner);
        });
      });
      if(allocate!==false&&state.density)state.densityFine=state.density.slice();
    }
    var dets=state.details;
    if(dets){for(var di=0;di<dets.length;++di){var detail=dets[di];if(detail)expandRasterZeroPlanes(detail,allocate,statsOwner,owner&&owner.details&&owner.details[di]);}}
  }
  function rasterSnapshot(s, transfers, gpuLean, reuseCorrs) {
    if(transfers&&s.skipRaster&&s.projectionOnly!=null)return null;
    if(transfers&&gpuLean){
      if(s.skipRaster&&s.projectionOnly==null){
        return {details:(s.detailsIdle?[]:s.details||[]).map(function(group){return rasterSnapshot(group,transfers,true,false);})};
      }
      if(s.skipOverviewOnly){
        var rootOut={
          skippedOverview:true,leanSnapshot:true,
          sequence:s.sequence,generation:s.generation,
          acquiredMs:s.acquiredMs,advancedMs:s.advancedMs,lastNewFrameMs:s.lastNewFrameMs,
          deposits:s.deposits,historyDrops:s.historyDrops,message:s.message,
          displayPhases:s.displayPhases,
          correlationEndSample:s.correlationEndSample,correlationAcquiredMs:s.correlationAcquiredMs,
          correlationAvailable:s.correlationAvailable,correlationUpdates:s.correlationUpdates,
          frame:rasterFrame(s.frame),
          details:(s.detailsIdle?[]:s.details||[]).map(function(group){return rasterSnapshot(group,transfers,true,false);})
        };
        if(reuseCorrs)rootOut.reuseCorrelations=true;
        else if(s.displayCorrelations&&s.displayCorrelations.length){
          var dc=s.displayCorrelations,dcLen=dc.length,pc=new Float64Array(dcLen*2);
          for(var dci=0;dci<dcLen;++dci){var dp=dc[dci];pc[dci*2]=(dp.a&127)|((dp.b&127)<<8)|(dp.valid?65536:0);pc[dci*2+1]=dp.correlation;}
          transfers.push(pc.buffer);rootOut.packedCorrelations=pc;
        }else rootOut.displayCorrelations=s.displayCorrelations;
        return rootOut;
      }
      var gcOut=s.gpuCloud?s.gpuCloud.map(function(gc){
        if(!gc)return null;
        if(gc.tex0&&gc.tex0.buffer)transfers.push(gc.tex0.buffer);
        if(gc.tex1&&gc.tex1.buffer)transfers.push(gc.tex1.buffer);
        return gc;
      }):null;
      var gnOut=s.gpuContour?s.gpuContour.map(function(gn){
        if(!gn)return null;
        if(gn.tex&&gn.tex.buffer)transfers.push(gn.tex.buffer);
        return gn;
      }):null;
      if(s.projectionOnly!=null){
        return {
          leanSnapshot:true,projectionOnly:s.projectionOnly,
          energy:s.energy,contourEnergy:s.contourEnergy,
          acquiredMs:s.acquiredMs,advancedMs:s.advancedMs,
          cloudInputPresent:s.cloudInputPresent,
          gpuCloud:gcOut,gpuContour:gnOut,
          densityPeaks:s.densityPeaks?s.densityPeaks.slice():[0,0],
          exposures:(s.exposures||[]).slice(),contourExposures:(s.contourExposures||[]).slice(),
          frame:s.frame?{sequence:s.frame.sequence,generation:s.frame.generation,particleCount:s.frame.particleCount,mapped:s.frame.mapped,channels:s.frame.channels}:null
        };
      }
      var skipOvMeta=s.rasterProjectionOnly===1;
      var ovOut={
        leanSnapshot:true,
        energy:s.energy,contourEnergy:s.contourEnergy,withheldFront:s.withheldFront,
        frontBelowCount:s.frontBelowCount,frontDepthCount:s.frontDepthCount,
        acquiredMs:s.acquiredMs,advancedMs:s.advancedMs,lastNewFrameMs:s.lastNewFrameMs,
        cloudInputPresent:s.cloudInputPresent,
        gpuCloud:gcOut,gpuContour:gnOut,
        workerMoments:s.workerMoments?s.workerMoments.slice():null,
        densityPeaks:s.densityPeaks?s.densityPeaks.slice():[0,0],
        exposures:(s.exposures||[]).slice(),contourExposures:(s.contourExposures||[]).slice()
      };
      if(!skipOvMeta){
        ovOut.sequence=s.sequence;ovOut.generation=s.generation;ovOut.deposits=s.deposits;
        ovOut.historyDrops=s.historyDrops;ovOut.message=s.message;
        ovOut.displayPhases=s.displayPhases;
        ovOut.correlationEndSample=s.correlationEndSample;ovOut.correlationAcquiredMs=s.correlationAcquiredMs;
        ovOut.correlationAvailable=s.correlationAvailable;ovOut.correlationUpdates=s.correlationUpdates;
        ovOut.frame=rasterFrame(s.frame);
        if(reuseCorrs)ovOut.reuseCorrelations=true;
        else if(s.displayCorrelations&&s.displayCorrelations.length){
          var odc=s.displayCorrelations,odcLen=odc.length,opc=new Float64Array(odcLen*2);
          for(var odci=0;odci<odcLen;++odci){var odp=odc[odci];opc[odci*2]=(odp.a&127)|((odp.b&127)<<8)|(odp.valid?65536:0);opc[odci*2+1]=odp.correlation;}
          transfers.push(opc.buffer);ovOut.packedCorrelations=opc;
        }else ovOut.displayCorrelations=s.displayCorrelations;
      }
      return ovOut;
    }
    var out={},skipMeta=!!(transfers&&(s.skipRaster||s.rasterProjectionOnly===1));
    ["detailsIdle","cloudInputPresent","contourAcquiredMs","contourEndSample","sequence","generation","acquiredMs","advancedMs","energy","contourEnergy","withheldFront","frontBelowCount","frontDepthCount","deposits","displayPhases","displayCorrelations","correlationEndSample","correlationAcquiredMs","correlationAvailable","correlationUpdates","historyDrops","message","lastNewFrameMs","projectionOnly"].forEach(function(key){out[key]=s[key];});
    out.frame=skipMeta?null:rasterFrame(s.frame);
    if(skipMeta){out.displayPhases=null;out.displayCorrelations=null;}
    if(transfers&&(s.skipRaster||s.skipOverviewOnly)){
      out.leanSnapshot=true;out.fields=[];out.contourExposureFields=[];out.contourFields=null;out.contourHistory=null;out.exposureDirty=[false,false];out.dirty=true;
      if(s.skipOverviewOnly)out.skippedOverview=true;
      else out.contourCache=[];
    }else if(transfers){
      // Lean worker snapshot: skip dead full-grid float planes (fields, contourExposureFields,
      // contourFields, contourHistory, densityFine) and ship either zero-copy Float16 GPU
      // textures (gpuCloud / gpuContour) or vector fallback shapes/contours.
      out.leanSnapshot=true;
      out.fields=[];out.contourExposureFields=[];out.contourFields=null;out.contourHistory=null;
      if(s.gpuCloud){
        out.gpuCloud=s.gpuCloud.map(function(gc){
          if(!gc)return null;
          if(gc.tex0&&gc.tex0.buffer)transfers.push(gc.tex0.buffer);
          if(gc.tex1&&gc.tex1.buffer)transfers.push(gc.tex1.buffer);
          return gc;
        });
        out.gpuContour=s.gpuContour?s.gpuContour.map(function(gn){
          if(!gn)return null;
          if(gn.tex&&gn.tex.buffer)transfers.push(gn.tex.buffer);
          return gn;
        }):null;
        out.blockShapes=null;
        out.contourCache=null;
      }else{
        out.gpuCloud=null;
        out.gpuContour=null;
        out.blockShapes=s.blockShapes||null;
        out.contourCache=(s.contourCache||[]).map(function(cache){
          if(!cache)return null;
          return {amount:cache.amount,blur:null,peak:cache.peak,fieldPeak:cache.fieldPeak,mass:cache.mass,minY:cache.minY,maxY:cache.maxY,cells:null,factor:cache.factor,level:cache.level,segments:cache.segments,paths:cache.segments&&cache.segments.paths?cache.segments.paths:null};
        });
      }
      out.workerMoments=s.workerMoments?s.workerMoments.slice():null;
      out.densityPeaks=s.densityPeaks?s.densityPeaks.slice():[0,0];
      out.exposureDirty=s.exposureDirty.slice();out.exposures=(s.exposures||[]).slice();out.contourExposures=(s.contourExposures||[]).slice();out.dirty=true;
    }else{
      ["fields","contourExposureFields","contourFields","contourHistory"].forEach(function(key){out[key]=(s[key]||[]).map(function(field,projection){return rasterPlaneCopy(s,field,projection,key,transfers);});});out.blockShapes=s.blockShapes||null;
      if(!out.contourFields.length)out.contourFields=null;if(!out.contourHistory.length)out.contourHistory=null;
      out.contourCache=(s.contourCache||[]).map(function(cache){if(!cache)return null;var copy=Object.assign({},cache,{blur:cache.blur?cache.blur.slice():null,cells:cache.cells?cache.cells.slice():null});return copy;});
      var fineSource=s.density&&!s.displayLazy?s.density:s.densityFine?s.densityFine:null;
      if(fineSource){out.density=fineSource.map(function(field,projection){return rasterPlaneCopy(s,field,projection,s.density&&!s.displayLazy?"density":"densityFine",transfers);});if(s.density&&!s.displayLazy&&s.densityPeaks)out.densityPeaks=s.densityPeaks.slice();}
      out.exposureDirty=s.exposureDirty.slice();out.exposures=(s.exposures||[]).slice();out.contourExposures=(s.contourExposures||[]).slice();out.dirty=true;
    }
    out.details=(s.detailsIdle?[]:s.details||[]).map(function(group){return rasterSnapshot(group,transfers);});return out;
  }
  // Give each visible projection its own bounded worker; overview Top/Front
  // remain independent accumulators with identical per-cell operation order.
  function rasterOwner(index,count) { return count===2?0:index+1; }
  // Raw validation precedes partitioning. Retain every frame and every point
  // needed by this owner, copying their float bits without decoding/repacking.
  // Compact offsets and nonowned detail counts are transport-local metadata;
  // owned point counts and all semantic frame headers remain unchanged.
  // The last worker receives the original packet, preserving input detachment
  // and the existing full-packet validation/barrier/fallback contract.
  function rasterPartitionPacket(buffer,packet,partition,count,trimMeta,skipOverview,ownedDetails) {
    var hasOwnedList=Array.isArray(ownedDetails);
    if(!hasOwnedList&&partition===count-1)return buffer;
    if(count!==7||!packet||packet.frames.some(function(frame){return frame.version!==6&&frame.version!==8;}))return buffer.slice(0);
    var ownedMask=0;
    if(hasOwnedList){for(var oi=0;oi<ownedDetails.length;++oi)ownedMask|=(1<<ownedDetails[oi]);}
    var main=hasOwnedList?false:(partition<2&&!(skipOverview&&partition===0));
    var detailPartition=hasOwnedList||partition>=2;
    function frameKeepMain(frame){
      if(main)return true;
      if(!detailPartition||!(frame.particleCount>0)||!frame.details||frame.details.length!==5)return false;
      for(var di=0;di<frame.details.length;++di){if(frame.details[di]&&frame.details[di].particleCount>0)return false;}
      return true;
    }
    var dropMeta=hasOwnedList?!!trimMeta:!!(trimMeta&&partition>0),length=32;
    packet.frames.forEach(function(frame){var pStride=frame.stride||36,keepMain=frameKeepMain(frame);length+=104+(keepMain?frame.particleCount*pStride:0)+(dropMeta?0:(frame.phaseCount+frame.correlationCount)*16);
      frame.details.forEach(function(detail,index){var owned=hasOwnedList?!!(ownedMask&(1<<index)):(rasterOwner(index+1,count)===partition);length+=8+(owned?detail.particleCount*(detail.stride||pStride):0);});
    });
    var out=new ArrayBuffer(length),source=new Uint8Array(buffer),bytes=new Uint8Array(out),view=new DataView(out),at=32;
    bytes.set(source.subarray(0,32));
    packet.frames.forEach(function(frame){var pStride=frame.stride||36,keepMain=frameKeepMain(frame),header=frame.offset-104,pairs=frame.offset+frame.particleCount*pStride,end=pairs+(frame.phaseCount+frame.correlationCount)*16;
      if(keepMain){
        if(dropMeta){
          bytes.set(source.subarray(header,pairs),at);
          view.setUint32(at+48,0,true);view.setUint32(at+80,0,true);view.setBigUint64(at+88,0n,true);
          at+=pairs-header;
        }else{bytes.set(source.subarray(header,end),at);at+=end-header;}
      }else{
        bytes.set(source.subarray(header,frame.offset),at);view.setUint32(at+44,0,true);
        if(dropMeta){view.setUint32(at+48,0,true);view.setUint32(at+80,0,true);view.setBigUint64(at+88,0n,true);at+=104;}
        else{at+=104;bytes.set(source.subarray(pairs,end),at);at+=end-pairs;}
      }
      frame.details.forEach(function(detail,index){var owned=hasOwnedList?!!(ownedMask&(1<<index)):(rasterOwner(index+1,count)===partition),size=owned?detail.particleCount*(detail.stride||pStride):0;
        view.setUint32(at,detail.id,true);view.setUint32(at+4,owned?detail.particleCount:0,true);at+=8;
        if(size){bytes.set(source.subarray(detail.offset,detail.offset+size),at);at+=size;}
      });
    });
    return out;
  }
  function rasterWorkerMain() {
    var slots=new Map(),freeCloudBufs=[],freeContourBufs=[],lastGpuSide=SIDE;
    function getSlot(key){
      var k=key==null?"0":String(key);
      var slot=slots.get(k);
      if(!slot){
        slot={key:k,state:null,identity:null,accumulator:null,wGpuFields:false,wGpuSide:SIDE,wSkipOverview:false,wParticleStride:1,wOwnedDetails:null,wMetaOwner:false,wPartition:0,wPartitionCount:2,wValidLayout:false,wDetailsIdle:false,lastSentCorrUpdates:-1,lastSentCorrGen:-1,lastSentCorrRef:null};
        slots.set(k,slot);
      }
      return slot;
    }
    self.onmessage=function(event){
      var job=event.data;
      if(!job)return;
      if(job.type==="releaseSlots"){
        var rel=job.slotKeys||[];
        for(var ri0=0;ri0<rel.length;++ri0){
          var oldSlot=slots.get(String(rel[ri0]));
          if(oldSlot){if(oldSlot.accumulator)oldSlot.accumulator.discard();slots.delete(String(rel[ri0]));}
        }
        return;
      }
      var started=performance.now(),slot=getSlot(job.slotKey);
      var state=slot.state,identity=slot.identity;
      rasterAccumulator=slot.accumulator;
      try {
        logicalTime=job.time;
        if(job.gpuFields!==undefined)slot.wGpuFields=!!job.gpuFields;
        if(job.gpuSide!==undefined)slot.wGpuSide=(job.gpuSide===96||job.gpuSide===64)?job.gpuSide:SIDE;
        if(job.skipOverviewRaster!==undefined)slot.wSkipOverview=!!job.skipOverviewRaster;
        if(job.particleStride!==undefined)slot.wParticleStride=job.particleStride||1;
        if(job.ownedDetails!==undefined)slot.wOwnedDetails=Array.isArray(job.ownedDetails)?job.ownedDetails:null;
        if(job.partition!==undefined)slot.wPartition=job.partition;
        if(job.partitionCount!==undefined)slot.wPartitionCount=job.partitionCount;
        if(job.metaOwner!==undefined)slot.wMetaOwner=!!job.metaOwner;
        else if(job.seed)slot.wMetaOwner=(slot.wPartition===0);
        if(job.validLayout!==undefined)slot.wValidLayout=!!job.validLayout;
        if(job.detailsIdle!==undefined)slot.wDetailsIdle=!!job.detailsIdle;
        var wGpuFields=slot.wGpuFields,wGpuSide=slot.wGpuSide,wSkipOverview=slot.wSkipOverview,wParticleStride=slot.wParticleStride;
        var wOwnedDetails=slot.wOwnedDetails,wMetaOwner=slot.wMetaOwner,wPartition=slot.wPartition,wPartitionCount=slot.wPartitionCount;
        var wValidLayout=slot.wValidLayout,wDetailsIdle=slot.wDetailsIdle;
        var useGpu=wGpuFields,gpuSide=wGpuSide;
        var targetGridSide=(useGpu&&gpuSide<SIDE)?gpuSide:SIDE;
        var ownedList=wOwnedDetails,isMetaOwner=wMetaOwner;
        var needSlots=ownedList?ownedList.length:1;
        if(targetGridSide===SIDE&&(!rasterAccumulator||rasterAccumulator.slots<needSlots)){
          rasterAccumulator=createCloudAccumulator(true,needSlots);
          slot.accumulator=rasterAccumulator;
        }
        var useWasm=targetGridSide===SIDE&&!!rasterAccumulator;
        var wantDiag=!!(job.wantDiag||job.seed||!useGpu);
        var stages=wantDiag?{}:null,stageStart=0;
        var cloudBytes=gpuSide*gpuSide*4,contourBytes=gpuSide*gpuSide;
        if(gpuSide!==lastGpuSide){freeCloudBufs.length=0;freeContourBufs.length=0;lastGpuSide=gpuSide;}
        if(job.recycleBuffers&&job.recycleBuffers.length){
          for(var rbi=0;rbi<job.recycleBuffers.length;++rbi){
            var rb=job.recycleBuffers[rbi];
            if(!rb)continue;
            if(rb.byteLength===cloudBytes&&freeCloudBufs.length<8)freeCloudBufs.push(rb);
            else if(rb.byteLength===contourBytes&&freeContourBufs.length<4)freeContourBufs.push(rb);
          }
        }
        // An explicit seed also rebases a live Smooth time-window change.
        if(job.seed||identity!==job.identity){
          if(rasterAccumulator){rasterAccumulator.discard();if(!useWasm)rasterAccumulator.bindOwner(null,-1);}
          state=slot.state=job.seed;identity=slot.identity=job.identity;
          slot.lastSentCorrUpdates=-1;slot.lastSentCorrGen=-1;slot.lastSentCorrRef=null;
          var targetCells=targetGridSide*targetGridSide,targetBandCells=targetCells*BANDS;
          [state].concat(state.details||[]).forEach(function(group,index){
            group._lastContourPackMs=null;group._hadGpuContour=false;
            group.gridSide=targetGridSide;
            group.skipFine=true;
            group.workerLazyDecay=true;
            group.workerFieldScale=1;
            var rootSkipOverview=!!(index===0&&wSkipOverview&&(wPartition===0||(ownedList&&isMetaOwner)));
            group.skipRaster=index===0?(ownedList?!isMetaOwner:wPartition>1):(ownedList?ownedList.indexOf(index-1)<0:rasterOwner(index,wPartitionCount)!==wPartition);
            group.rasterProjectionOnly=index===0&&!group.skipRaster&&!rootSkipOverview?wPartition:null;
            if(group.skipRaster||rootSkipOverview){group.fields=[new Float32Array(0),new Float32Array(0)];group.densityFine=[new Float32Array(0),new Float32Array(0)];group.density=null;group.contourFields=[new Float32Array(0),new Float32Array(0)];group.contourHistory=[new Float32Array(0),new Float32Array(0)];group.contourExposureFields=[new Float32Array(0),new Float32Array(0)];group.energy=group.contourEnergy=group.withheldFront=0;group.contourCache=null;return;}
            var ownedProj=index===0?wPartition:group.projectionOnly,hasOwnedProj=ownedProj===0||ownedProj===1;
            if(!group.fields||group.fields.length<2){group.fields=hasOwnedProj?(ownedProj===0?[useWasm?new Float32Array(0):new Float32Array(targetBandCells),new Float32Array(0)]:[new Float32Array(0),useWasm?new Float32Array(0):new Float32Array(targetBandCells)]):[new Float32Array(targetBandCells),new Float32Array(targetBandCells)];}
            else if(!useWasm&&hasOwnedProj&&(!group.fields[ownedProj]||group.fields[ownedProj].length!==targetBandCells)){group.fields[ownedProj]=new Float32Array(targetBandCells);}
            if(targetGridSide<SIDE&&hasOwnedProj){
              if(!group.contourExposureFields||group.contourExposureFields.length<2||!group.contourExposureFields[ownedProj]||group.contourExposureFields[ownedProj].length!==targetBandCells){group.contourExposureFields=ownedProj===0?[new Float32Array(targetBandCells),new Float32Array(0)]:[new Float32Array(0),new Float32Array(targetBandCells)];}
              if(!group.contourFields||group.contourFields.length<2||!group.contourFields[ownedProj]||group.contourFields[ownedProj].length!==targetCells){group.contourFields=ownedProj===0?[new Float32Array(targetCells),new Float32Array(0)]:[new Float32Array(0),new Float32Array(targetCells)];}
              if(!group.contourHistory||group.contourHistory.length<2||!group.contourHistory[ownedProj]||group.contourHistory[ownedProj].length!==targetCells){group.contourHistory=ownedProj===0?[new Float32Array(targetCells),new Float32Array(0)]:[new Float32Array(0),new Float32Array(targetCells)];}
            }
            group.densityFine=[new Float32Array(0),new Float32Array(0)];
            group.density=null;
            if(hasOwnedProj){var excluded=1-ownedProj;["fields","contourExposureFields","densityFine","contourFields","contourHistory"].forEach(function(key){if(group[key]&&group[key].length>excluded)group[key][excluded]=new Float32Array(0);});}
            if(index===0){var contourEnergy=0,contourField=group.contourFields&&group.contourFields[wPartition];if(contourField)for(var i=0;i<contourField.length;++i)contourEnergy+=contourField[i];group.contourEnergy=contourEnergy;}
            if((group.projectionOnly===0||group.projectionOnly===1)&&typeof verifiedZeroPlanes==="object"&&verifiedZeroPlanes){var exP=1-group.projectionOnly;["fields","contourExposureFields","densityFine","contourFields","contourHistory"].forEach(function(key){var plane=group[key]&&group[key][exP];if(plane instanceof Float32Array&&plane.length===rasterPlaneLength(key))verifiedZeroPlanes.add(plane);});}
          });
          if(useWasm)rasterAccumulator.bindOwner(state,wPartition,ownedList);
        }
        state.skipOverviewOnly=!!((wPartition===0||(ownedList&&isMetaOwner))&&wSkipOverview);
        if(job.rebaseContour&&state&&!state.skipOverviewOnly){
          advance(state,logicalTime);rebaseContour(state,logicalTime);
          state._lastContourPackMs=null;state._hadGpuContour=false;
          if(state.details){for(var rci0=0;rci0<state.details.length;++rci0){state.details[rci0]._lastContourPackMs=null;state.details[rci0]._hadGpuContour=false;}}
        }
        if(job.config){
          state.config=job.config;
          (state.details||[]).forEach(function(group){group.config=job.config;});
        }
        state.validLayout=wValidLayout;state.detailsIdle=wDetailsIdle;
        (state.details||[]).forEach(function(group){group.validLayout=wValidLayout;});
        // Report new energy in this job, not the worker's unpainted history.
        // Duplicate/stopped packets must keep the main thread's held exposure.
        state.exposureDirty=[false,false];
        if(state.details){for(var edi=0;edi<state.details.length;++edi)state.details[edi].exposureDirty=[false,false];}
        rasterAcceptTiming=wantDiag?{particleMs:0,particleLoops:0,timerFailures:0,fiveDetailFrames:0}:null;
        if(wantDiag)stageStart=performance.now();
        var valid=accept(state,job.buffer,!!job.verified,wParticleStride),transfers=[];
        if(useWasm)rasterAccumulator.flush();
        if(wantDiag)stages.accept=performance.now()-stageStart;
        if(state.frame)state.frame=rasterFrame(state.frame);
        if(state.details){for(var fi=0;fi<state.details.length;++fi){var fg=state.details[fi];if(fg&&fg.frame)fg.frame=rasterFrame(fg.frame);}}
        var acceptTiming=rasterAcceptTiming;rasterAcceptTiming=null;
        if(wantDiag){stages.acceptParticles=acceptTiming.particleMs;stageStart=performance.now();}
        if(valid){
          var groupsToBuild=[state].concat(state.details||[]);
          for(var gi=0;gi<groupsToBuild.length;++gi){
            var group=groupsToBuild[gi];
            if(group.skipRaster||group.skipOverviewOnly)continue;
            group.exposures=group.exposures||[null,null];
            group.contourExposures=group.contourExposures||[null,null];
            buildImages(group);
            if(useGpu){
              group.gpuCloud=packOwnedGpuCloud(group,freeCloudBufs,gpuSide);
              var skipContourPack=!!(group._hadGpuContour&&group._lastContourPackMs!=null&&(logicalTime-group._lastContourPackMs)>=0&&(logicalTime-group._lastContourPackMs)<32);
              group.gpuContour=packOwnedGpuContour(group,freeContourBufs,gpuSide,skipContourPack);
              if(group.gpuContour){
                var packedNewC=false,anyHasC=false;
                for(var gci=0;gci<group.gpuContour.length;++gci){
                  var gnItem=group.gpuContour[gci];
                  if(gnItem&&gnItem.hasContour){anyHasC=true;if(gnItem.tex)packedNewC=true;}
                }
                if(packedNewC){group._lastContourPackMs=logicalTime;group._hadGpuContour=true;}
                else if(!anyHasC){group._hadGpuContour=false;}
              }else{
                group._hadGpuContour=false;
              }
              group.blockShapes=null;
            }else{
              group.gpuCloud=null;
              group.gpuContour=null;
              group.blockShapes=traceOwnedBlocks(group);
              if(group.skipFine&&group._bandCache){
                group.densityPeaks=group.densityPeaks||[0,0];
                group.rawDensityPeaks=group.rawDensityPeaks||[0,0];
                var peakScale=(group.displayLazy?group.displayFieldScale:1)*(group.workerLazyDecay?(group.workerFieldScale||1):1);
                for(var bp=0;bp<2;++bp){
                  var bc=group._bandCache[bp];
                  if(bc&&bc.peaks){var bMax=0;for(var bk=0;bk<8;++bk)if(bc.peaks[bk]>bMax)bMax=bc.peaks[bk];group.rawDensityPeaks[bp]=bMax;group.densityPeaks[bp]=bMax*peakScale;}
                }
              }
            }
          }
        }
        if(wantDiag){stages.images=performance.now()-stageStart;stageStart=performance.now();}
        if(valid&&!useGpu)[state].concat(state.details||[]).forEach(function(group){
          if(group.skipRaster||group.skipOverviewOnly||!outlineShown(group.config)||!group.contourEnergy)return;
          for(var projection=0;projection<2;++projection){
            if((group.projectionOnly==null||group.projectionOnly===projection)&&(group.rasterProjectionOnly==null||group.rasterProjectionOnly===projection)){
              prepareContour(group,projection);
              var segs=contoursFor(group,projection);
              if(segs&&segs.length)contourPaths(segs);
            }
          }
        });
        if(valid&&!state.skipRaster&&!state.skipOverviewOnly&&(state.rasterProjectionOnly===0||state.rasterProjectionOnly===1)){
          var mp=state.rasterProjectionOnly,mField=state.fields[mp],mSum=0,mX=0,mY=0,mR=0,mOut=0,mScale=state.workerLazyDecay?(state.workerFieldScale||1):1;
          var mSide=targetGridSide,mStep=SIDE/mSide,mHalf=(mStep-1)*.5;
          if(mField&&mField.length===mSide*mSide*BANDS){
            for(var mi=0;mi<mSide*mSide;++mi){
              var mo=mi*BANDS,mE=mField[mo]+mField[mo+1]+mField[mo+2]+mField[mo+3]+mField[mo+4]+mField[mo+5]+mField[mo+6]+mField[mo+7];
              if(!mE)continue;
              var mx192=(mi%mSide)*mStep+mHalf,my192=Math.floor(mi/mSide)*mStep+mHalf;
              var mnx=(mx192*2/(SIDE-1)-1)*DOMAIN,mny=(1-my192*2/(SIDE-1))*DOMAIN,mrad=Math.sqrt(mnx*mnx+mny*mny);
              mSum+=mE;mX+=mE*mnx;mY+=mE*mny;mR+=mE*mrad;
              if(mrad>1||(mp&&mny<0))mOut+=mE;
            }
          }
          state.workerMoments=state.workerMoments||[null,null];
          state.workerMoments[mp]={energy:mSum*mScale,x:mSum?mX/mSum:0,y:mSum?mY/mSum:0,radius:mSum?mR/mSum:0,outsideEnergy:mOut*mScale};
        }
        if(wantDiag){stages.prepare=performance.now()-stageStart;stageStart=performance.now();}
        var reuseCorrs=!!(valid&&useGpu&&!job.seed&&isMetaOwner&&state.displayCorrelations&&state.displayCorrelations===slot.lastSentCorrRef&&state.correlationUpdates===slot.lastSentCorrUpdates&&state.generation===slot.lastSentCorrGen);
        var result=valid?rasterSnapshot(state,transfers,useGpu,reuseCorrs):null;
        if(valid&&isMetaOwner&&!reuseCorrs){slot.lastSentCorrRef=state.displayCorrelations;slot.lastSentCorrUpdates=state.correlationUpdates;slot.lastSentCorrGen=state.generation;}
        if(wantDiag)stages.snapshot=performance.now()-stageStart;
        var snapshotBytes=0;try{for(var ti=0;ti<transfers.length;++ti){var tItem=transfers[ti];if(tItem&&typeof tItem.byteLength==="number")snapshotBytes+=tItem.byteLength;}}catch(_){snapshotBytes=null;}
        if(wantDiag){
          self.postMessage({id:job.id,poolJobId:job.poolJobId,valid:valid,state:result,snapshotBytes:snapshotBytes,snapshotBuffers:transfers.length,acceptParticleLoops:acceptTiming.particleLoops,acceptParticleTimingFailures:acceptTiming.timerFailures,acceptFiveDetailFrames:acceptTiming.fiveDetailFrames,workMs:performance.now()-started,stageMs:stages,cloudKernel:targetGridSide<SIDE?("javascript-native-grid-"+targetGridSide+"-v1"):(rasterAccumulator?"wasm-f64-f32-cloud-v1":"javascript-particle-discs-v1"),cloudAccumulator:useWasm&&rasterAccumulator?Object.assign({},rasterAccumulator.stats):null},transfers);
        }else{
          self.postMessage({id:job.id,poolJobId:job.poolJobId,valid:valid,state:result,workMs:performance.now()-started,snapshotBytes:snapshotBytes,snapshotBuffers:transfers.length},transfers);
        }
      } catch(error){rasterAcceptTiming=null;if(rasterAccumulator)rasterAccumulator.discard();slot.state=null;slot.identity=null;self.postMessage({id:job.id,poolJobId:job.poolJobId,error:String(error&&error.message||error)});}
      finally{rasterAccumulator=null;}
    };
  }
  function rasterWorkerSource() {
    return '"use strict";var SIDE='+SIDE+',FINE_SIDE='+FINE_SIDE+',DOMAIN='+DOMAIN+',BANDS='+BANDS+',TAU='+TAU+',HISTORY_SECONDS='+HISTORY_SECONDS+',POLL_PERIOD='+POLL_PERIOD+',DIRECTION_EPSILON='+DIRECTION_EPSILON+',IS_LE='+IS_LE+',FRONT_MAX_SCAN_Y='+FRONT_MAX_SCAN_Y+',FRONT_SCAN_LEN='+FRONT_SCAN_LEN+',STOPS='+JSON.stringify(STOPS)+';'+
      'var masks=[new Uint8Array(SIDE*SIDE),new Uint8Array(SIDE*SIDE)],bandCache=new Map(),kernelX=new Float64Array(23),kernelY=new Float64Array(23),logicalTime=0,rasterAccumulator=null,rasterAcceptTiming=null,verifiedZeroPlanes=typeof WeakSet==="function"?new WeakSet():null;'+
      'for(var y=0;y<SIDE;y++)for(var x=0;x<SIDE;x++){var nx=x*2/(SIDE-1)-1,ny=1-y*2/(SIDE-1),ok=true;masks[0][y*SIDE+x]=1;masks[1][y*SIDE+x]=1;}'+
      '  var contourMasks=[new Uint8Array(160*160),new Uint8Array(160*160)],contourKernelX=new Float64Array(9),contourKernelY=new Float64Array(9);\n  for(var y=0;y<160;++y)for(var x=0;x<160;++x){var nx=x*2/159-1,ny=1-y*2/159,ok=Math.hypot(nx,ny)<=1;contourMasks[0][y*160+x]=ok?1:0;contourMasks[1][y*160+x]=ok&&ny>=0?1:0;}\n'+
      'function nowMs(){return logicalTime;}function hasVisibleView(){return true;}function schedulePaint(){}\n'+
      [frontMaxScanY,frontScanLen,createCloudAccumulator,startRasterParticles,finishRasterParticles,compactHalfLut,validCompactParticle,validParticlesCompact,validParticle,validParticlesF32,decode,hasAnyEnergy,clearEnergy,responseSeconds,outlineShown,contourResponse,contourSeconds,rasterProjectionPlane,beginContour,finishContour,rebaseContour,frameMass,advance,bandWeights,contourSplat,splat,scaledContourMask,contourSplatScaled,splatScaled,fineSplat,depositDirection,mapped,materializeDisplay,accept,acceptCorrelations,pairKey,rasterFrame,rasterZeroBits,rasterPlaneLength,rasterPlaneCopy,rasterSnapshot,enclosedDensity,buildImages,extractBandPlanes,bandCloudAlpha,traceBlockContours,blockContourLevel,traceOwnedBlocks,gpuHalfLuts,packOwnedGpuCloud,packOwnedGpuContour,prepareContour,contoursFor,contourPaths,rasterOwner,rasterWorkerMain].map(function(fn){return fn.toString();}).join('\n')+'\nrasterWorkerMain();';
  }
  // Detailed projections are independent analyses. A bounded seven-worker
  // group distributes those fields while keeping each packet an atomic update.
  // Every frame is decoded and consumed in order; only the owning worker stores
  // a field. Unowned arrays are empty; the main thread combines owned views.
  // Coarse pipeline counters only: no per-particle/per-paint events or timers.
  // Fixed histograms retain the entire observation, unlike the recent-event tail.
  function pipelineSample(s,key,value,kind) {
    // Diagnostics must never reject a valid packet or leave its promise pending.
    try {
      var stats=s.pipelineStats||(s.pipelineStats={schema:"nebula-pipeline-v1",samples:{},backoffs:0,packets:0,bytes:0});
      if(kind==="resource"){stats.packets++;stats.bytes+=value||0;return;}
      if(kind==="backoff")stats.backoffs++;
      if(!Number.isFinite(value)||value<0)return;
      var sample=stats.samples[key];
      if(!sample)sample=stats.samples[key]={count:0,totalMs:0,maxMs:0,buckets:[0,0,0,0,0,0,0,0,0]};
      sample.count++;sample.totalMs+=value;sample.maxMs=Math.max(sample.maxMs,value);
      var bounds=[8,16,33,66,100,250,500,1000],i=0;while(i<bounds.length&&value>bounds[i])i++;sample.buckets[i]++;
    } catch(_) {}
  }
  // Detail slices run whenever inline Detail mode is toggled on.
  function detailsActive(s) { return !!(s && s.config && s.config.detailsEnabled && s.details && s.details.length); }
  function detailsIdle(s) { return false; }
  function computeNebulaPoolSize() {
    var hw=(typeof navigator!=="undefined"&&Number(navigator.hardwareConcurrency))||4;
    return Math.max(2,Math.min(6,Math.floor(hw)-1));
  }
  var nebulaRasterPoolUrl=null;
  var nebulaRasterShards=[];
  var nextNebulaRasterInstanceId=0;
  var nextNebulaPoolJobId=0;
  var nebulaPoolStats={rasterJobs:0,renderFrames:0,silentPollThrottles:0};
  function ensureNebulaRasterPoolUrl() {
    if(!nebulaRasterPoolUrl){
      nebulaRasterPoolUrl=window.URL.createObjectURL(new window.Blob([rasterWorkerSource()],{type:"application/javascript"}));
    }
    return nebulaRasterPoolUrl;
  }
  function maybeShutdownNebulaRasterPool() {
    for(var i=0;i<nebulaRasterShards.length;++i){
      if(nebulaRasterShards[i].refCount>0)return;
    }
    for(var j=0;j<nebulaRasterShards.length;++j){
      try{nebulaRasterShards[j].worker.terminate();}catch(_){}
    }
    nebulaRasterShards.length=0;
    if(nebulaRasterPoolUrl&&window.URL&&window.URL.revokeObjectURL){
      try{window.URL.revokeObjectURL(nebulaRasterPoolUrl);}catch(_){}
      nebulaRasterPoolUrl=null;
    }
  }
  function createNebulaRasterShard() {
    var w=new window.Worker(ensureNebulaRasterPoolUrl());
    var shard={index:nebulaRasterShards.length,worker:w,refCount:0,groups:new Set(),pendingJobs:new Map()};
    w.onmessage=function(event){
      var res=event&&event.data;
      if(!res)return;
      var entry=null;
      if(res.poolJobId!=null){
        entry=shard.pendingJobs.get(res.poolJobId);
        if(entry)shard.pendingJobs.delete(res.poolJobId);
      }else if(res.id!=null){
        shard.pendingJobs.forEach(function(cand,key){
          if(!entry&&cand&&cand.origId===res.id){entry=cand;shard.pendingJobs.delete(key);}
        });
      }
      if(entry&&entry.cb)entry.cb(event);
    };
    var failShard=function(event,isMsgError){
      var affected=Array.from(shard.groups);
      shard.groups.clear();
      shard.pendingJobs.clear();
      shard.refCount=0;
      try{shard.worker.terminate();}catch(_){}
      var idx=nebulaRasterShards.indexOf(shard);
      if(idx>=0)nebulaRasterShards.splice(idx,1);
      for(var ai=0;ai<affected.length;++ai){
        var g=affected[ai];
        if(isMsgError&&g&&g.onmessageerror)g.onmessageerror(event);
        else if(g&&g.onerror)g.onerror(event);
      }
      maybeShutdownNebulaRasterPool();
    };
    w.onerror=function(event){failShard(event,false);};
    w.onmessageerror=function(event){failShard(event,true);};
    nebulaRasterShards.push(shard);
    return shard;
  }
  function createRasterWorker(s, coalesced2) {
    var count=detailsActive(s)?7:2,poolCap=computeNebulaPoolSize(),instanceId=++nextNebulaRasterInstanceId;
    var useCoalesced2=!!(count===7&&coalesced2);
    var assignedShards=new Array(count).fill(null),slotKeys=new Array(count).fill(null),pending=null,sentConfigSigs=new Array(count),sentValidLayout=new Array(count),disposed=false;
    var activeJobRefs=[];
    var group={count:count,coalesced2:useCoalesced2,instanceId:instanceId,shardIndices:null,onmessage:null,onerror:null,onmessageerror:null,
      terminate:function(){
        if(disposed)return;
        disposed=true;
        pending=null;
        for(var aj=0;aj<activeJobRefs.length;++aj){
          var ref=activeJobRefs[aj];
          if(ref.shard)ref.shard.pendingJobs.delete(ref.jobId);
        }
        activeJobRefs.length=0;
        var byShard=new Map();
        for(var k=0;k<assignedShards.length;++k){
          var sh=assignedShards[k];
          if(!sh)continue;
          var list=byShard.get(sh);
          if(!list){list=[];byShard.set(sh,list);}
          list.push(slotKeys[k]);
        }
        byShard.forEach(function(keys,sh){
          sh.groups.delete(group);
          sh.refCount=Math.max(0,sh.refCount-keys.length);
          try{sh.worker.postMessage({type:"releaseSlots",slotKeys:keys});}catch(_){}
        });
        assignedShards.length=0;
        maybeShutdownNebulaRasterPool();
      },
      postMessage:function(job){if(pending)throw new Error("Raster group already busy");
        // Validate fixed packet/frame headers on the main thread (O(frames),
        // zero per-particle loops); each pooled Worker validates its owned
        // particles and records on its own CPU core before mutating any state.
        var started=nowMs(),packet=(typeof decodePacketLayout==="function"?decodePacketLayout:decode)(job.buffer,false);
        if(!packet){
          if(!s.workerFrames)s.rasterIdentity=null;
          if(group.onmessage)group.onmessage({data:{id:job.id,valid:false,workMs:0}});
          return;
        }
        var skipOverview=!!(count===7&&job.skipOverviewRaster);
        var coalesced2=!!(count===7&&skipOverview&&job.coalesced2);
        pending={id:job.id,results:new Array(count),remaining:coalesced2?2:(skipOverview?count-1:count),started:started,firstReceive:null,skipOverview:skipOverview,coalesced2:coalesced2};
        activeJobRefs.length=0;
        ++nebulaPoolStats.rasterJobs;
        var sourceBytes=job.buffer.byteLength;
        var seed=job.seed===true&&typeof rasterSnapshot==="function"?rasterSnapshot(s):job.seed,emptyPlane=seed?new Float32Array(0):null,emptyPair=seed?[emptyPlane,emptyPlane]:null,seedDetails=seed&&seed.details||[],emptyDetails=seed?seedDetails.map(function(d){return Object.assign({},d,{fields:emptyPair,contourExposureFields:emptyPair,density:emptyPair,contourFields:emptyPair,contourHistory:emptyPair,contourCache:null,energy:0,contourEnergy:0,withheldFront:0});}):null;
        var cfgSig=job.configSig!=null?job.configSig:(typeof cloudConfigKey==="function"?cloudConfigKey(job.config):null);
        var wantDiag=!!(typeof window==="object"&&window&&window.__chloraNebulaCadenceProbe);
        for(var i=0;i<count;++i){
          if((coalesced2&&i!==2&&i!==3)||(!coalesced2&&skipOverview&&i===1)){pending.results[i]={id:job.id,valid:true,workMs:0,snapshotBytes:0,snapshotBuffers:0,skippedOverview:true,state:null};continue;}
          var ownedDetails=coalesced2?(i===2?[0,2]:[1,3,4]):null;
          var isMetaOwner=coalesced2?(i===2):(i===0);
          var bytes=coalesced2?rasterPartitionPacket(job.buffer,packet,i,count,!isMetaOwner,true,ownedDetails):rasterPartitionPacket(job.buffer,packet,i,count,i>0,skipOverview&&i===0),length=bytes.byteLength,partitionSeed=seed;
          if(seed){
            var detailsFor=seedDetails.map(function(d,index){var owns=ownedDetails?ownedDetails.indexOf(index)>=0:(rasterOwner(index+1,count)===i);return owns?d:emptyDetails[index];});
            if(coalesced2||i>1||(skipOverview&&i===0))partitionSeed=Object.assign({},seed,{fields:emptyPair,contourExposureFields:emptyPair,density:emptyPair,contourFields:emptyPair,contourHistory:emptyPair,contourCache:null,energy:0,contourEnergy:0,withheldFront:0,details:detailsFor});
            else{partitionSeed=Object.assign({},seed,{details:detailsFor});["fields","contourExposureFields","density","contourFields","contourHistory"].forEach(function(key){if(seed[key]&&seed[key].length)partitionSeed[key]=i===0?[seed[key][0],emptyPlane]:[emptyPlane,seed[key][1]];});}
          }
          if(coalesced2||i!==count-1)transferCount(s,"packetSliceBytes",length);
          var recPool=s._gpuRecyclePools&&s._gpuRecyclePools[i],recList=null,wTransfers=[bytes];
          if(recPool&&recPool.length){
            recList=[];
            while(recPool.length){var rb=recPool.pop();if(rb&&rb.byteLength>0){recList.push(rb);wTransfers.push(rb);}}
          }
          var needCfg=!!seed||cfgSig==null||sentConfigSigs[i]!==cfgSig;
          if(needCfg)sentConfigSigs[i]=cfgSig;
          var layoutChanged=sentValidLayout[i]!==job.validLayout;
          if(layoutChanged)sentValidLayout[i]=job.validLayout;
          var pJobId=++nextNebulaPoolJobId;
          var shard=assignedShards[i];
          if(!shard)throw new Error("Raster shard unavailable for partition "+i);
          var wMsg;
          if(!seed&&job.gpuFields&&!needCfg&&!job.rebaseContour&&!job.detailsIdle&&!layoutChanged){
            wMsg={id:job.id,poolJobId:pJobId,slotKey:slotKeys[i],identity:job.identity,time:job.time,buffer:bytes};
            if(recList)wMsg.recycleBuffers=recList;
            if(wantDiag)wMsg.wantDiag=true;
          }else{
            wMsg={
              id:job.id,poolJobId:pJobId,slotKey:slotKeys[i],identity:job.identity,seed:seed?partitionSeed:null,rebaseContour:job.rebaseContour,
              skipOverviewRaster:job.skipOverviewRaster,gpuFields:job.gpuFields,gpuSide:job.gpuSide,
              particleStride:job.particleStride,config:needCfg?job.config:null,validLayout:job.validLayout,
              detailsIdle:job.detailsIdle,time:job.time,buffer:bytes,recycleBuffers:recList,
              verified:false,partition:i,partitionCount:count,ownedDetails:ownedDetails,metaOwner:isMetaOwner,coalesced2:coalesced2
            };
            if(wantDiag)wMsg.wantDiag=true;
          }
          (function(partition,sh,jobId){
            var onDone=function(event){
              var handlerStarted=nowMs();
              try {
                var result=event.data;
                cadenceProbeWorker(s,"partitionReceive",result,partition,!!pending&&result.id===pending.id&&!pending.results[partition],count);
                if(disposed||!pending||result.id!==pending.id||pending.results[partition])return;
                if(pending.firstReceive===null)pending.firstReceive=nowMs();
                pending.results[partition]=result;
                if(--pending.remaining)return;
                cadenceProbeWorker(s,"barrier",result,-1,true,count);
                var stageStart=nowMs(),results=pending.results,rLen=results.length,wasCoalesced2=!!pending.coalesced2,pendingId=pending.id;
                pipelineSample(s,"dispatchToBarrier",stageStart-pending.started);pipelineSample(s,"receiveSpread",stageStart-pending.firstReceive);
                var failure=null;
                for(var ri=0;ri<rLen;++ri){
                  var r=results[ri];
                  if(!failure&&(r.error||!r.valid))failure=r;
                  transferCount(s,"snapshotReceivedBytes",r.snapshotBytes);transferCount(s,"snapshotReceivedBuffers",r.snapshotBuffers);
                  var wName=RASTER_WORKER_NAMES[ri]||("worker"+ri);
                  pipelineSample(s,RASTER_WORKER_TOTALS[ri]||(wName+".total"),r.workMs);
                  var sm=r.stageMs;
                  if(sm){for(var smk in sm)if(Object.prototype.hasOwnProperty.call(sm,smk))pipelineSample(s,wName+"."+smk,sm[smk]);}
                  try{for(var rci=0;rci<RASTER_COUNT_KEYS.length;++rci){var rck=RASTER_COUNT_KEYS[rci],rcv=r[rck];if(Number.isInteger(rcv)&&rcv>=0){var counts=s.pipelineStats[rck]||(s.pipelineStats[rck]={});counts[wName]=(counts[wName]||0)+rcv;}}}catch(_){}
                }
                pending=null;
                activeJobRefs.length=0;
                if(failure){s.rasterIdentity=null;sentConfigSigs.fill(null);sentValidLayout.fill(undefined);if(group.onmessage)group.onmessage({data:failure});return;}
                stageStart=nowMs();try{for(var vi=0;vi<rLen;++vi){var vr=results[vi];if(vr&&vr.state)expandRasterZeroPlanes(vr.state,false);}}catch(error){if(group.onmessage)group.onmessage({data:{id:pendingId,error:String(error&&error.message||error)}});return;}
                pipelineSample(s,"validate",nowMs()-stageStart);stageStart=nowMs();
                var merged=wasCoalesced2?results[2]:results[0],front=wasCoalesced2?null:(results[1]&&results[1].state);
                if(front){
                  for(var mki=0;mki<RASTER_MERGE_KEYS.length;++mki){var mkey=RASTER_MERGE_KEYS[mki];if(merged.state[mkey]&&front[mkey]&&1 in front[mkey])merged.state[mkey][1]=front[mkey][1];}
                  merged.state.withheldFront=front.withheldFront;
                }
                var mDets=merged.state.details;
                if(mDets){for(var mdi=0;mdi<mDets.length;++mdi){var mOwner=wasCoalesced2?((mdi===0||mdi===2)?2:3):rasterOwner(mdi+1,count);mDets[mdi]=results[mOwner].state.details[mdi];}}
                merged.coalesced2=wasCoalesced2;
                if(merged.state)merged.state.coalesced2=wasCoalesced2;
                var mergeWork=nowMs()-stageStart;stageStart=nowMs();
                var activeJob=s.rasterJob,cacheCurrent=!!(activeJob&&activeJob.id===merged.id&&activeJob.revision===s.revision&&activeJob.config===cloudConfigKey(s.config)&&live(s));merged.cacheCurrent=cacheCurrent;
                try{expandRasterZeroPlanes(merged.state,true,s,cacheCurrent?s:null);}catch(error){if(group.onmessage)group.onmessage({data:{id:merged.id,error:String(error&&error.message||error)}});return;}
                pipelineSample(s,"expand",nowMs()-stageStart);stageStart=nowMs();
                if(front)merged.state.contourEnergy=(merged.state.contourEnergy||0)+(front.contourEnergy||0);
                pipelineSample(s,"merge",mergeWork+nowMs()-stageStart);
                var kernels=null,accs=null,maxWork=0;
                for(var ki=0;ki<rLen;++ki){var kr=results[ki];if(kr.cloudKernel!=null){if(!kernels)kernels=new Array(rLen).fill(null);kernels[ki]=kr.cloudKernel;}if(kr.cloudAccumulator!=null){if(!accs)accs=new Array(rLen).fill(null);accs[ki]=kr.cloudAccumulator;}if(kr.workMs>maxWork)maxWork=kr.workMs;}
                if(kernels)merged.cloudKernels=kernels;
                if(accs)merged.cloudAccumulators=accs;
                merged.workMs=maxWork;if(group.onmessage)group.onmessage({data:merged});
              } finally {mainOwnerSample(s,"result.analysis",handlerStarted);}
            };
            sh.pendingJobs.set(jobId,{origId:job.id,cb:onDone});
            activeJobRefs.push({shard:sh,jobId:jobId});
          })(i,shard,pJobId);
          shard.worker.postMessage(wMsg,wTransfers);
          if(length<sourceBytes)transferCount(s,"partitionedPacketPosts",1);
          transferCount(s,"packetTransferBytes",length);transferCount(s,"analysisPosts",1);if(partitionSeed&&typeof rasterPayloadBytes==="function")transferCount(s,"seedCloneBytes",rasterPayloadBytes(partitionSeed));
        }
        transferCount(s,"packetSourceBytes",sourceBytes);
        pipelineSample(s,"fanout",nowMs()-pending.started);
      }};
    try {
      // Reserve pool refCount ONLY for slots that actually execute raster work.
      // In coalesced2 GPU detail mode only slots [2, 3] run, so two simultaneous
      // Detailed Nebulas land on 4 disjoint shards ([0, 1] and [2, 3]) instead of
      // polluting all 6 shards and colliding on shard 3.
      var activeSlots=useCoalesced2?[2,3]:null;
      var slotCount=activeSlots?activeSlots.length:count;
      var chosenIndices=[];
      for(var ai=0;ai<slotCount;++ai){
        var pi=activeSlots?activeSlots[ai]:ai;
        var best=null;
        for(var si=0;si<nebulaRasterShards.length;++si){
          var cand=nebulaRasterShards[si];
          if(!best||cand.refCount<best.refCount)best=cand;
        }
        if(!best||(best.refCount>0&&nebulaRasterShards.length<poolCap)){
          best=createNebulaRasterShard();
        }
        best.refCount+=1;
        best.groups.add(group);
        assignedShards[pi]=best;
        slotKeys[pi]=instanceId+":"+pi;
        chosenIndices.push(best.index);
      }
      group.shardIndices=chosenIndices;
    } catch(error) {
      group.terminate();
      throw error;
    }
    return group;
  }
  function stopRasterWorker(s) {
    if(s.rasterWorker)s.rasterWorker.terminate();s.rasterWorker=null;s.rasterIdentity=null;
    s._gpuRecyclePools=null;s._overviewEverSeeded=false;s._overviewDecimCounter=0;s._coalesced2=false;
    s.rasterUrl=null;
    if(s.rasterJob){window.clearTimeout(s.rasterJob.timer);s.rasterJob.resolve(false);s.rasterJob=null;}
  }
  var IDLE_WORKER_RELEASE_MS = 2000;
  function cancelIdleWorkerRelease(s) {
    if(s&&s.idleWorkerTimer!=null){if(typeof window.clearTimeout==="function")window.clearTimeout(s.idleWorkerTimer);s.idleWorkerTimer=null;}
  }
  function releaseIdleWorker(s) {
    if(!s||s.disposed)return;
    if(!document.hidden&&hasVisibleView(s,"poll"))return;
    closeCloudPool(s);
    if(s.rasterWorker||s.rasterJob)stopRasterWorker(s);
    if(s.renderWorker)stopRenderWorker(s);
    var hasMountedView=false;
    if(s.views&&s.views.size){s.views.forEach(function(v){if(v&&v.root&&v.root.isConnected)hasMountedView=true;});}
    if(document.hidden||!hasMountedView){
      clearEnergy(s);
    }
    s.displayLazy=false;s.leanSnapshot=false;
    (s.details||[]).forEach(function(g){g.displayLazy=false;g.leanSnapshot=false;});
  }
  function scheduleIdleWorkerRelease(s) {
    if(!s||s.disposed||s.idleWorkerTimer!=null)return;
    if(!s.rasterWorker&&!s.rasterJob&&!s.renderWorker&&!s.cloudPool&&!s.gpuCloudPool)return;
    if(typeof window.setTimeout!=="function")return;
    s.idleWorkerTimer=window.setTimeout(function(){s.idleWorkerTimer=null;releaseIdleWorker(s);},IDLE_WORKER_RELEASE_MS);
  }
  var RASTER_MERGE_KEYS=["fields","contourExposureFields","contourFields","contourHistory","contourCache","density","densityPeaks","exposureDirty","cloudInputPresent","blockShapes","gpuCloud","gpuContour","exposures","contourExposures","workerMoments"];
  var RASTER_COUNT_KEYS=["acceptParticleLoops","acceptParticleTimingFailures","acceptFiveDetailFrames"];
  var RASTER_WORKER_NAMES=["worker0","worker1","worker2","worker3","worker4","worker5","worker6"];
  var RASTER_WORKER_TOTALS=["worker0.total","worker1.total","worker2.total","worker3.total","worker4.total","worker5.total","worker6.total"];
  function recycleUnusedGpuTarget(s,target,partitionBase){
    if(target.gpuCloud){
      for(var p=0;p<target.gpuCloud.length;++p){
        var gc=target.gpuCloud[p];if(!gc)continue;
        var part=partitionBase<0?p:partitionBase;
        if(gc.tex0&&gc.tex0.buffer&&gc.tex0.buffer.byteLength){recycleGpuBuffer(s,part,gc.tex0.buffer);gc.tex0=null;}
        if(gc.tex1&&gc.tex1.buffer&&gc.tex1.buffer.byteLength){recycleGpuBuffer(s,part,gc.tex1.buffer);gc.tex1=null;}
      }
    }
    if(target.gpuContour){
      for(var p2=0;p2<target.gpuContour.length;++p2){
        var gn=target.gpuContour[p2];if(!gn)continue;
        var part2=partitionBase<0?p2:partitionBase;
        if(gn.tex&&gn.tex.buffer&&gn.tex.buffer.byteLength){recycleGpuBuffer(s,part2,gn.tex.buffer);gn.tex=null;}
      }
    }
  }
  function applyRasterGroupSnapshot(s,target,next,partitionBase){
    if(next.reuseCorrelations)delete next.reuseCorrelations;
    if(next.packedCorrelations){
      var pc=next.packedCorrelations,pcLen=pc.length>>1,unpacked=new Array(pcLen);
      for(var pci=0;pci<pcLen;++pci){var hdr=pc[pci*2]|0;unpacked[pci]={a:hdr&127,b:(hdr>>8)&127,valid:!!(hdr&65536),correlation:pc[pci*2+1]};}
      next.displayCorrelations=unpacked;
      delete next.packedCorrelations;
    }
    if(next.skippedOverview){
      var keepGpuCloud=target.gpuCloud,keepGpuContour=target.gpuContour,keepBlockShapes=target.blockShapes,keepContourCache=target.contourCache,keepMoments=target.workerMoments,keepPeaks=target.densityPeaks,keepRawPeaks=target.rawDensityPeaks,keepExp=target.exposures,keepCExp=target.contourExposures,keepEnergy=target.energy,keepCEnergy=target.contourEnergy,keepWithheld=target.withheldFront,keepPresent=target.cloudInputPresent;
      Object.assign(target,next);
      delete target.skippedOverview;
      target.gpuCloud=keepGpuCloud;target.gpuContour=keepGpuContour;target.blockShapes=keepBlockShapes;target.contourCache=keepContourCache;target.workerMoments=keepMoments;target.densityPeaks=keepPeaks;target.rawDensityPeaks=keepRawPeaks;target.exposures=keepExp;target.contourExposures=keepCExp;target.energy=keepEnergy;target.contourEnergy=keepCEnergy;target.withheldFront=keepWithheld;target.cloudInputPresent=keepPresent;
      return;
    }
    recycleUnusedGpuTarget(s,target,partitionBase);
    var ed=next.exposureDirty,ted=target.exposureDirty,nex=next.exposures;
    if(ed&&ted){for(var ei=0;ei<ed.length;++ei)ed[ei]=ed[ei]||(ted[ei]&&!(nex&&nex[ei]!=null));}
    Object.assign(target,next);
    if(next.density){target.densityFine=next.densityFine||next.density.slice();if(next.densityPeaks)for(var p=0;p<2;++p)if(target.densityFine[p])target.densityFine[p]._peak=next.densityPeaks[p];}
    else if(next.leanSnapshot){target.densityFine=null;target.density=null;if(target.fields&&target.fields.length)target.fields=[];else if(!target.fields)target.fields=[];if(target.contourExposureFields&&target.contourExposureFields.length)target.contourExposureFields=[];else if(!target.contourExposureFields)target.contourExposureFields=[];target.contourFields=null;target.contourHistory=null;if(!next.blockShapes)target.blockShapes=null;}
    target.fieldsZero=false;target.displayLazy=true;target.displayScaleBaseMs=target.advancedMs;target.displayFieldScale=target.displayContourScale=1;target.densitySource=target.fields;target.rawDensityPeaks=next.densityPeaks;target.imageVersion++;target.colourVersion=(target.colourVersion||0)+1;target.dirty=true;
    target.contourCache=next.contourCache||null;
    if(target.contourCache)for(var cp=0;cp<target.contourCache.length;++cp){var cc=target.contourCache[cp];if(cc&&cc.segments&&cc.paths)cc.segments.paths=cc.paths;}
    target.blockField=target.fields;target.blockScale=1;
  }
  function applyRasterSnapshot(s,result) {
    var groups=result.details,prevGen=s.generation,prevAnyEnergy=hasAnyEnergy(s),prevCorrUpdates=s.correlationUpdates||0;
    var coalesced2=!!result.coalesced2;
    delete result.coalesced2;
    s._coalesced2=coalesced2;
    var prevHasLinks=!!(s.renderedCorrelations&&s.renderedCorrelations.length);
    var prevStatus=s.paints?status(s):null,prevWarn=s.paints?warningText(s):null;
    delete result.details;
    // Painting may have advanced/normalized the local image while the worker
    // ran. Replace its dated snapshot, then decay by the actual elapsed time.
    var rCount=s.rasterWorker?s.rasterWorker.count:2;
    applyRasterGroupSnapshot(s,s,result,-1);
    if(s.generation!==prevGen){s.renderedCorrelations=null;s.renderedCorrelationMap=null;s.renderedCorrRev=(s.renderedCorrRev||0)+1;s.renderedActiveRev=(s.renderedActiveRev||0)+1;}
    var dets=s.details;
    if(dets&&groups){for(var gi=0;gi<dets.length;++gi){var next=groups[gi];if(next){delete next.details;applyRasterGroupSnapshot(s,dets[gi],next,detailOwnerForMode(gi,rCount,coalesced2));}}}
    advance(s,nowMs());
    var hasLinks=!!(s.renderedCorrelations&&s.renderedCorrelations.length);
    var corrUnchanged=((s.correlationUpdates||0)===prevCorrUpdates)||(!prevHasLinks&&!hasLinks);
    var silentSteady=s.paints>0&&!prevAnyEnergy&&!hasAnyEnergy(s)&&
      s.generation===prevGen&&!s.phaseAnimating&&corrUnchanged&&
      status(s)===prevStatus&&warningText(s)===prevWarn&&
      (!s.displayPhases||!s.displayPhases.some(function(p){return p&&p.valid;}));
    s.dirtySnapshot=!silentSteady;
    if(silentSteady)nextPaint(s);
    else{
      s.phaseOverlayPeriod=0;
      if(s.nextPaintAt!=null&&s.lastPaint!=null&&s.nextPaintAt>s.lastPaint+PERIOD)s.nextPaintAt=s.lastPaint+PERIOD;
      schedulePaint(s);
    }
  }
  function isNebulaGraphGestureActive() {
    if (typeof document === "undefined") return false;
    var stage = document.getElementById ? document.getElementById("graphStage") : null;
    if (stage && stage.classList && (stage.classList.contains("graph-camera-panning") || stage.classList.contains("graph-camera-moving"))) {
      return true;
    }
    if (typeof window !== "undefined" && window.__chloraGraphGestureActive === true) return true;
    return false;
  }
  var NEBULA_CONCURRENT_60HZ_VISIBLE_THRESHOLD = 8;
  function isConcurrent60HzPacing(s) {
    if (detailsActive(s)) return true;
    var hub = typeof nebulaAnalyzerHub === "function" ? nebulaAnalyzerHub() : (typeof window !== "undefined" ? window.ChloraAnalyzerHub : null);
    if (!hub) return false;
    var activeCount = typeof hub.visibleCount === "function"
      ? hub.visibleCount()
      : (typeof hub.registeredCount === "function" ? hub.registeredCount() : 0);
    return activeCount >= NEBULA_CONCURRENT_60HZ_VISIBLE_THRESHOLD;
  }
  function activePollPeriod(s) {
    if (isFullyNativeOwned(s)) {
      return windowFocused ? OVERVIEW_PHASE_POLL_PERIOD : Math.max(OVERVIEW_PHASE_POLL_PERIOD, UNFOCUSED_PERIOD);
    }
    var base = isConcurrent60HzPacing(s) ? DETAIL_POLL_PERIOD : POLL_PERIOD;
    if (isNebulaGraphGestureActive()) base = Math.max(base, UNFOCUSED_PERIOD);
    return windowFocused ? base : Math.max(base, UNFOCUSED_PERIOD);
  }
  var NEBULA_PERF_DT_CAP = 256, nebulaPerfSortScratch = new Float64Array(NEBULA_PERF_DT_CAP);
  function nebulaPerfEnabled() {
    return typeof window !== "undefined" && typeof window.__chloraPerfProbe === "function";
  }
  function ensureNebulaPerfProbe(s, now) {
    var pr = s._perfProbe;
    if (!pr) {
      pr = s._perfProbe = {
        t0: now, polls: 0, newFrames: 0, unchanged: 0, paints: 0, vis: 0,
        fetchSum: 0, fetchMax: 0, inFlightDrop: 0,
        workerSum: 0, workerMax: 0, workerCount: 0,
        paintSum: 0, paintMax: 0, paintDurCount: 0,
        dtBuf: new Float64Array(NEBULA_PERF_DT_CAP), dtCount: 0, dtMax: 0,
        jank25: 0, jank50: 0, stall100: 0,
        lastPaintAt: 0, lastDataAt: 0, dataGapMax: 0
      };
    }
    return pr;
  }
  function resetNebulaPerfProbe(pr, now) {
    pr.t0 = now; pr.polls = 0; pr.newFrames = 0; pr.unchanged = 0; pr.paints = 0;
    pr.fetchSum = 0; pr.fetchMax = 0; pr.inFlightDrop = 0;
    pr.workerSum = 0; pr.workerMax = 0; pr.workerCount = 0;
    pr.paintSum = 0; pr.paintMax = 0; pr.paintDurCount = 0;
    pr.dtCount = 0; pr.dtMax = 0; pr.jank25 = 0; pr.jank50 = 0; pr.stall100 = 0;
    pr.dataGapMax = 0;
  }
  function detectNebulaTransport(s) {
    if (typeof window !== "undefined") {
      var rtWs = typeof window._chloraGetRtWs === "function" ? window._chloraGetRtWs() : null;
      if (rtWs && typeof rtWs.isOpen === "function" && rtWs.isOpen()) {
        var hasPrefix = !!(s && s.helpers && s.helpers.urlPrefix);
        if (!hasPrefix || window.__MC_HOST_CROSS_BAND_ANALYZER_BATCH__) return "ws";
      }
      if (window.__MC_HOST_ANALYZER_BATCH__) return "batch";
    }
    if (s && s.helpers && typeof s.helpers.requestBatchFrame === "function") return "batch";
    return "http";
  }
  function currentNebulaTargetMs(s) {
    var basePeriod = s.phaseOverlayPeriod || PERIOD;
    return (typeof windowFocused === "boolean" && !windowFocused)
      ? Math.max(basePeriod, typeof UNFOCUSED_PERIOD === "number" ? UNFOCUSED_PERIOD : 1000 / 30)
      : basePeriod;
  }
  function classifyNebulaThrottle(s, targetMs, now) {
    if (typeof document !== "undefined" && document.hidden) return "bg";
    if (isStackedCanvasHidden(s)) return "stacked";
    if (typeof windowFocused === "boolean" && !windowFocused) return "unfocused";
    if (s.phaseOverlayPeriod && s.phaseOverlayPeriod > PERIOD + 0.5) return "detailPhase";
    if (targetMs > PERIOD + 0.5) return "cap30";
    if (isPollIdleBackoff(s, now)) return "idleBackoff";
    if (s._vsyncMs && s._vsyncMs > 20) return "rafSlow";
    return "none";
  }
  function recordNebulaPerfData(s, now) {
    var pr = ensureNebulaPerfProbe(s, now);
    ++pr.newFrames;
    if (pr.lastDataAt > 0) {
      var dGap = now - pr.lastDataAt;
      if (dGap > pr.dataGapMax) pr.dataGapMax = dGap;
    }
    pr.lastDataAt = now;
  }
  function recordNebulaPerfPaint(s, visCount, paintDur, now) {
    var pr = ensureNebulaPerfProbe(s, now);
    pr.vis = visCount;
    ++pr.paints;
    if (paintDur >= 0) {
      pr.paintSum += paintDur;
      ++pr.paintDurCount;
      if (paintDur > pr.paintMax) pr.paintMax = paintDur;
    }
    if (pr.lastPaintAt > 0) {
      var paintDt = now - pr.lastPaintAt;
      if (paintDt >= 0) {
        if (pr.dtCount < pr.dtBuf.length) pr.dtBuf[pr.dtCount++] = paintDt;
        if (paintDt > pr.dtMax) pr.dtMax = paintDt;
        if (paintDt > 25) ++pr.jank25;
        if (paintDt > 50) ++pr.jank50;
        if (paintDt > 100) ++pr.stall100;
      }
    }
    pr.lastPaintAt = now;
    maybeFlushNebulaPerfProbe(s, now);
  }
  function maybeFlushNebulaPerfProbe(s, now) {
    if (!nebulaPerfEnabled() || !s._perfProbe) return;
    var pr = s._perfProbe;
    var dt = now - pr.t0;
    if (dt < 2000) return;
    var sec = dt / 1000;
    var n = pr.dtCount;
    var dtP50 = 0, dtP95 = 0;
    if (n > 0) {
      for (var i = 0; i < n; ++i) nebulaPerfSortScratch[i] = pr.dtBuf[i];
      for (var a = 1; a < n; ++a) {
        var v = nebulaPerfSortScratch[a], b = a - 1;
        while (b >= 0 && nebulaPerfSortScratch[b] > v) { nebulaPerfSortScratch[b + 1] = nebulaPerfSortScratch[b]; --b; }
        nebulaPerfSortScratch[b + 1] = v;
      }
      dtP50 = nebulaPerfSortScratch[Math.floor((n - 1) * 0.50)];
      dtP95 = nebulaPerfSortScratch[Math.floor((n - 1) * 0.95)];
    }
    var dataGapMax = pr.dataGapMax;
    if (dataGapMax === 0 && pr.lastDataAt > 0 && pr.newFrames === 0) {
      dataGapMax = Math.max(0, now - pr.lastDataAt);
    }
    var targetMs = currentNebulaTargetMs(s);
    window.__chloraPerfProbe("NEBULA_FPS",
      "key=" + s.key
      + " views=" + (s.views ? s.views.size : 0)
      + " vis=" + pr.vis
      + " mode=" + (isStackedModeActive() ? "stacked" : "single")
      + " transport=" + detectNebulaTransport(s)
      + " pollFps=" + (pr.polls / sec).toFixed(1)
      + " newFps=" + (pr.newFrames / sec).toFixed(1)
      + " unchanged=" + pr.unchanged
      + " paintFps=" + (pr.paints / sec).toFixed(1)
      + " dtP50Ms=" + dtP50.toFixed(2)
      + " dtP95Ms=" + dtP95.toFixed(2)
      + " dtMaxMs=" + pr.dtMax.toFixed(2)
      + " jank25=" + pr.jank25
      + " jank50=" + pr.jank50
      + " stall100=" + pr.stall100
      + " dataGapMaxMs=" + dataGapMax.toFixed(1)
      + " fetchAvgMs=" + (pr.polls ? (pr.fetchSum / pr.polls).toFixed(2) : "0.00")
      + " fetchMaxMs=" + pr.fetchMax.toFixed(2)
      + " inFlightDrop=" + pr.inFlightDrop
      + " workerAvgMs=" + (pr.workerCount ? (pr.workerSum / pr.workerCount).toFixed(2) : "0.00")
      + " workerMaxMs=" + pr.workerMax.toFixed(2)
      + " paintAvgMs=" + (pr.paintDurCount ? (pr.paintSum / pr.paintDurCount).toFixed(2) : "0.00")
      + " paintMaxMs=" + pr.paintMax.toFixed(2)
      + " targetMs=" + targetMs.toFixed(2)
      + " throttle=" + classifyNebulaThrottle(s, targetMs, now));
    resetNebulaPerfProbe(pr, now);
  }
  var webgl2SupportCache = null;
  function detectWebGL2Support() {
    if (typeof window === "object" && window && window.__chloraNebulaDisableWebGL2) {
      return { available: false, renderer: null, reason: "disabled-flag" };
    }
    if (webgl2SupportCache) return webgl2SupportCache;
    var res = { available: false, renderer: null, vendor: null, reason: "unsupported" };
    try {
      if (typeof document !== "object" || !document || typeof document.createElement !== "function") return (webgl2SupportCache = res);
      var probe = document.createElement("canvas");
      if (!probe || typeof probe.getContext !== "function") return (webgl2SupportCache = res);
      probe.width = 4; probe.height = 4;
      var gl = probe.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
      if (!gl) return (webgl2SupportCache = res);
      var dbg = gl.getExtension("WEBGL_debug_renderer_info");
      var renderer = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "");
      var vendor = String((dbg && gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) || gl.getParameter(gl.VENDOR) || "");
      res.renderer = renderer || null;
      res.vendor = vendor || null;
      if (/SwiftShader|llvmpipe|Software|Subzero/i.test(renderer)) {
        res.reason = "software-renderer";
      } else if (!gl.getExtension("EXT_color_buffer_float")) {
        res.reason = "no-ext-color-buffer-float";
      } else {
        var checkFbo = function (internalFmt) {
          var t = gl.createTexture(), f = gl.createFramebuffer();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texStorage2D(gl.TEXTURE_2D, 1, internalFmt, 4, 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, f);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
          var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.deleteFramebuffer(f);
          gl.deleteTexture(t);
          return ok;
        };
        if (checkFbo(gl.RGBA16F) && checkFbo(gl.R16F)) {
          res.available = true;
          res.reason = "ok";
        } else {
          res.reason = "fbo-incomplete";
        }
      }
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
      probe.width = 0; probe.height = 0;
    } catch (_) {
      res.reason = "exception";
    }
    webgl2SupportCache = res;
    return res;
  }
  function recycleGpuBuffer(s, partition, buf) {
    if (!s || !buf || !(buf.byteLength > 0) || partition < 0 || partition >= 7) return;
    var pools = s._gpuRecyclePools || (s._gpuRecyclePools = [[], [], [], [], [], [], []]);
    var pool = pools[partition];
    if (pool && pool.length < 12) pool.push(buf);
  }
  function nebulaAnalyzerHub() {
    return (typeof window === "object" && window && window.ChloraAnalyzerHub) || null;
  }
  function getNebulaWebGpuInfo() {
    if (typeof window === "object" && window && window.__chloraNebulaDisableWebGPU) return null;
    var hub = nebulaAnalyzerHub();
    if (!hub || typeof hub.getWebGpuDevice !== "function") return null;
    var info = hub.getWebGpuDevice();
    if (info && info.ready && info.device) return info;
    return null;
  }
  var GPU_STAGE_MAX_LOST_RETRIES = 3;
  var GPU_STAGE_RETRY_COOLDOWN_MS = 2000;
  function markGpuStageLost(owner) {
    if (!owner) return false;
    var retries = (owner._gpuStageLostCount || 0) + 1;
    owner._gpuStageLostCount = retries;
    if (retries > GPU_STAGE_MAX_LOST_RETRIES) {
      owner.gpuStageUnavailable = true;
      owner._gpuStageRetryAfterMs = 0;
      return false;
    }
    owner._gpuStageRetryAfterMs = nowMs() + GPU_STAGE_RETRY_COOLDOWN_MS;
    return true;
  }
  function isGpuStageCoolingDown(s) {
    return !!(s && s._gpuStageRetryAfterMs && nowMs() < s._gpuStageRetryAfterMs);
  }
  function canUseGpuStage(s) {
    if (!s || s.gpuStageUnavailable || isGpuStageCoolingDown(s)) return false;
    if (getNebulaWebGpuInfo()) return true;
    return !!detectWebGL2Support().available;
  }
  function acceptAsync(s,buffer) {
    cancelIdleWorkerRelease(s);
    if(s.rasterDisabled||!window.Worker||!window.Blob||!window.URL||!window.URL.createObjectURL)return cadenceProbeSync(s,buffer);
    if(s.rasterJob){cadenceProbeOutcome(s,null,"busy");return false;} // poll already serializes requests; no backlog.
    try {
      s.detailsIdle=detailsIdle(s);
      var desiredCount=detailsActive(s)?7:2;
      // Inline Detail mode hides Overview Top/Front completely, so skip W0/W1 Overview raster.
      var skipOverview = desiredCount === 7;
      var useGpuFields=canUseGpuStage(s);
      var coalesced2=!!(desiredCount===7&&skipOverview&&useGpuFields);
      if(s.rasterWorker&&(s.rasterWorker.count!==desiredCount||!!s.rasterWorker.coalesced2!==coalesced2))stopRasterWorker(s);
      if(!s.rasterWorker){
        s.rasterWorker=createRasterWorker(s,coalesced2);
        var fail=function(event){cadenceProbeOutcome(s,{error:event},"error");if(event&&event.preventDefault)event.preventDefault();s.rasterError=String(event&&event.message||"Raster worker unavailable");s.rasterDisabled=true;stopRasterWorker(s);};
        s.rasterWorker.onerror=fail;s.rasterWorker.onmessageerror=fail;
        s.rasterWorker.onmessage=function(event){var job=s.rasterJob,result=event.data;if(!job||result.id!==job.id){cadenceProbeOutcome(s,result,"unmatched");return;}
          window.clearTimeout(job.timer);s.rasterJob=null;
          if(result.error){cadenceProbeOutcome(s,result,"error");s.rasterError=result.error;s.rasterDisabled=true;stopRasterWorker(s);job.resolve(false);return;}
          if(result.cacheCurrent===true||(result.cacheCurrent===undefined&&live(s)&&job.revision===s.revision&&job.config===cloudConfigKey(s.config))){
            var started=nowMs(),previousDeposits=s.deposits,previousGeneration=s.generation;if(result.valid){s.consecutiveReadErrors=0;applyRasterSnapshot(s,result.state);}else{s.message="Invalid spatial data";schedulePaint(s);}
            pipelineSample(s,"apply",nowMs()-started);pipelineSample(s,"dispatchToApply",nowMs()-job.started);
            var productiveSignal=!!(hasAnyEnergy(s)||hasActiveCloudInput(s)||s.generation!==previousGeneration||!isSilentAudioBackoff(s,nowMs()));
            if(result.valid&&productiveSignal&&(s.deposits>previousDeposits||s.generation!==previousGeneration)){
              // A productive worker result resumes active polling. Keep an
              // earlier deadline, including one already overdue, unchanged.
              s.nextRequest=Math.min(s.nextRequest,nowMs()+activePollPeriod(s));
              if(s.pipelineLastApply!=null&&s.pipelineLastGeneration===s.generation)pipelineSample(s,"productiveGap",nowMs()-s.pipelineLastApply);
              s.pipelineLastApply=nowMs();s.pipelineLastGeneration=s.generation;pipelineSample(s,"productiveAge",Math.max(0,nowMs()-s.acquiredMs));
            }
            cadenceProbeOutcome(s,result,result.valid?"applied":"invalid");
            if(result.cloudKernel!==undefined)s.cloudKernel=result.cloudKernel;
            if(result.cloudKernels!==undefined)s.cloudKernels=result.cloudKernels;
            if(result.cloudAccumulators!==undefined)s.cloudAccumulators=result.cloudAccumulators;
            s.workerFrames=(s.workerFrames||0)+1;s.workerWorkMs=(s.workerWorkMs||0)+result.workMs;s.acceptCalls=(s.acceptCalls||0)+1;s.acceptWorkMs=(s.acceptWorkMs||0)+nowMs()-started;
            if(nebulaPerfEnabled()&&typeof result.workMs==="number"&&result.workMs>=0){var wpr=ensureNebulaPerfProbe(s,nowMs());wpr.workerSum+=result.workMs;++wpr.workerCount;if(result.workMs>wpr.workerMax)wpr.workerMax=result.workMs;}
          } else {s.rasterIdentity=null;cadenceProbeOutcome(s,result,"stale");}
          job.resolve(result.valid);
        };
      }
      if (!skipOverview && !s._overviewEverSeeded) { s.rasterIdentity = null; }
      var curRenderScale=renderDpr();
      var gpuSide=gpuGridSide(curRenderScale);
      var particleStride=gpuParticleStride(curRenderScale);
      var config=cloudConfigKey(s.config),identity=s.revision+":"+s.detailSignature+":"+(useGpuFields?gpuSide:SIDE)+":"+(coalesced2?2:desiredCount);
      var seed=s.rasterIdentity===identity?null:true;s.rasterIdentity=identity;
      if(seed)s._overviewEverSeeded=!skipOverview;
      var rebase=!!s.pendingContourRebase;s.pendingContourRebase=0;
      return new Promise(function(resolve){var job=s.rasterJob={id:(s.rasterSerial=(s.rasterSerial||0)+1),resolve:resolve,revision:s.revision,config:config,started:nowMs()};
        job.timer=window.setTimeout(function(){cadenceProbeOutcome(s,{id:job.id,error:"Raster worker timed out"},"timeout");s.rasterDisabled=true;s.rasterError="Raster worker timed out";stopRasterWorker(s);},2000);
        try{cadenceProbeDispatch(s,job,buffer);s.rasterWorker.postMessage({id:job.id,identity:identity,seed:seed,rebaseContour:rebase,skipOverviewRaster:skipOverview,coalesced2:coalesced2,gpuFields:useGpuFields,gpuSide:gpuSide,particleStride:particleStride,config:s.config,configSig:s._fullConfigSig||config,validLayout:s.validLayout,detailsIdle:s.detailsIdle,time:nowMs(),buffer:buffer},[buffer]);}
        catch(error){cadenceProbeOutcome(s,{id:job.id,error:error},"error");s.rasterDisabled=true;s.rasterError=String(error);stopRasterWorker(s);}
      });
    }catch(error){cadenceProbeOutcome(s,{error:error},"fallback");s.rasterDisabled=true;s.rasterError=String(error);stopRasterWorker(s);return cadenceProbeSync(s,buffer);}
  }
  function isNebulaElementCssHidden(el) {
    if (!el) return false;
    var hub = typeof nebulaAnalyzerHub === "function" ? nebulaAnalyzerHub() : (typeof window !== "undefined" ? window.ChloraAnalyzerHub : null);
    if (hub && typeof hub.isElementCssHiddenFast === "function") {
      return hub.isElementCssHiddenFast(el);
    }
    if (el.isConnected === false) return true;
    for (var cur = el; cur; cur = cur.parentElement) {
      if (cur.hidden) return true;
      var st = cur.style;
      if (st && (st.display === "none" || st.visibility === "hidden")) return true;
      if (cur.dataset && cur.dataset.stackedFrameHold === "1") return true;
      var cl = cur.classList;
      if (cl && typeof cl.contains === "function") {
        if (cl.contains("is-band-culled") || cl.contains("all-collapsed") || cl.contains("node-drawer-clock-suspended")) return true;
        if (cl.contains("collapsed") && (cur.id === "nodeBrowser" || cur.id === "libraryRail" || cl.contains("browser") || cl.contains("library-rail") || cl.contains("plugin-group"))) return true;
      }
    }
    return false;
  }
  function isWorkspaceHidden(v) {
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      var bcl = document.body.classList;
      if (bcl.contains("fg-repair-active") || bcl.contains("mode-repair") || bcl.contains("surface-repair") || bcl.contains("mode-strip")) return true;
    }
    if (v && v.root) {
      if (isNebulaElementCssHidden(v.root)) return true;
      var gv = v._graphView;
      if (gv === undefined) {
        gv = null;
        for (var cur = v.root; cur; cur = cur.parentElement) {
          if (cur.id === "graphView") { gv = cur; break; }
        }
        v._graphView = gv;
      }
      if (gv && gv.hidden) return true;
    }
    return false;
  }
  function isStackedModeActive() {
    if (typeof window !== "undefined" && window.ChloraStackedCanvas &&
        typeof window.ChloraStackedCanvas.isActive === "function" &&
        window.ChloraStackedCanvas.isActive()) return true;
    if (typeof document !== "undefined" && document.body && document.body.classList &&
        document.body.classList.contains("stacked-canvas-active")) return true;
    return false;
  }
  function isCaptureMirrorPage() {
    return typeof window !== "undefined" && window.__MC_HOST_CAPTURE_MIRROR__ === true;
  }
  function isStackedCanvasHidden(s) {
    if (s && s.bandId) return false;
    return isStackedModeActive() || (typeof window !== "undefined" && window.__chloraStackedActiveCanvasVisible === false);
  }
  function cachedCssWidth(el) {
    if (!el) return 0;
    if (el._nebulaCssMeasured && el._nebulaCssW > 0) return el._nebulaCssW;
    var w = el.clientWidth || 0;
    if (w > 0) { el._nebulaCssMeasured = true; el._nebulaCssW = w; }
    return w;
  }
  function cachedCssHeight(el) {
    if (!el) return 0;
    if (el._nebulaCssMeasured && el._nebulaCssH > 0) return el._nebulaCssH;
    var h = el.clientHeight || 0;
    if (h > 0) { el._nebulaCssMeasured = true; el._nebulaCssH = h; }
    return h;
  }
  function isElementInViewport(el, pad) {
    var hub = nebulaAnalyzerHub();
    if (hub && typeof hub.isElementInViewport === "function") {
      return hub.isElementInViewport(el, pad != null ? pad : 120);
    }
    if (!el || typeof el.getBoundingClientRect !== "function" || typeof window === "undefined") return null;
    var vw = Number(window.innerWidth) || 0, vh = Number(window.innerHeight) || 0;
    if (!(vw > 0 && vh > 0)) return null;
    try {
      var r = el.getBoundingClientRect();
      if (!r || !(r.width > 0 && r.height > 0)) return false;
      var margin = pad != null ? Number(pad) : 120;
      return r.right > -margin && r.bottom > -margin && r.left < vw + margin && r.top < vh + margin;
    } catch (_) { return null; }
  }
  function isGraphCameraMoving() {
    var hub = nebulaAnalyzerHub();
    if (hub && typeof hub.isGraphCameraMoving === "function") return hub.isGraphCameraMoving();
    if (typeof document === "undefined" || !document.getElementById) return false;
    var stage = document.getElementById("graphStage");
    return !!(stage && stage.classList && (stage.classList.contains("graph-camera-moving") || stage.classList.contains("graph-camera-panning")));
  }
  function bindNebulaIntersectionObserver(v, s) {
    if (!window.IntersectionObserver || !v || !v.root) return;
    if (v.intersectionObserver) v.intersectionObserver.disconnect();
    var ioStage = v.inline && v.root.closest ? v.root.closest(".graph-stage") : null;
    v._ioStageBound = !!ioStage;
    v.intersectionObserver = new window.IntersectionObserver(function(entries){
      if(!entries||!entries.length)return;
      var e=entries[entries.length-1],was=v._isIntersecting;
      v._hasIntersection=true;
      var hasBox=!!(e.boundingClientRect&&e.boundingClientRect.width>0&&e.boundingClientRect.height>0);
      var cssHidden=isNebulaElementCssHidden(v.root);
      var nowVis=!cssHidden&&!!(e.isIntersecting&&hasBox);
      var camMoving=isGraphCameraMoving();
      if(!nowVis&&!cssHidden&&was&&camMoving){v._ioDeferredWhileMoving=true;nowVis=true;}
      else{v._ioDeferredWhileMoving=false;if(!nowVis&&!cssHidden&&!camMoving&&isElementInViewport(v.root,120)===true)nowVis=true;}
      v._isIntersecting=nowVis;
      if(was!==v._isIntersecting){
        if(v._isIntersecting){
          cancelIdleWorkerRelease(s);s.nextRequest=0;s.dirtySnapshot=true;s.silentPacketStreak=0;s.emptyPollStreak=0;s._silentAudioBackoff=false;
          schedulePoll(s,0);schedulePaint(s);
        }else if(!hasVisibleView(s,"poll")){
          s.pendingFetchedBuffer=null;
          cancelPoll(s);cancelPaint(s);
          viewerChanged(s,false);
          scheduleIdleWorkerRelease(s);
        }
      }
    },{root:ioStage||null,rootMargin:"120px",threshold:0});
    v.intersectionObserver.observe(v.root);
  }
  function visible(v,site) {
    var started=nowMs();try {
    if (v._closing || !v.root.isConnected || document.hidden || isStackedCanvasHidden(v && v.state) || isWorkspaceHidden(v)) return false;
    if (window.IntersectionObserver && v.inline && !v._ioStageBound && v.root.closest && v.root.closest(".graph-stage")) {
      bindNebulaIntersectionObserver(v, v.state);
    }
    if (v._hasIntersection) {
      if (v._isIntersecting) return true;
      var camMoving = isGraphCameraMoving();
      var rectTtl = camMoving ? 32 : 200;
      if (!v._rectCheckMs || (started - v._rectCheckMs) >= rectTtl) {
        v._rectCheckMs = started;
        if (isElementInViewport(v.root, camMoving ? 900 : 120) === true) {
          v._isIntersecting = true;
          return true;
        }
      }
      return false;
    }
    if (v.intersectionObserver) return true;
    var r=v.root.getBoundingClientRect(), stage=v.root.closest(".graph-stage"), clip=stage?stage.getBoundingClientRect():{left:0,top:0,right:window.innerWidth,bottom:window.innerHeight};
    var left=Math.max(0,clip.left), top=Math.max(0,clip.top), right=Math.min(window.innerWidth,clip.right), bottom=Math.min(window.innerHeight,clip.bottom);
    return right>left && bottom>top && r.width>0 && r.height>0 && r.right>left && r.bottom>top && r.left<right && r.top<bottom;
    } finally {mainOwnerSample(v.state,"visibility."+site,started);}
  }
  function hasVisibleView(s,site) { var active=false; s.views.forEach(function(v){if(visible(v,site))active=true;}); return active; }
  function detailsShown(s){return !!(s&&s.config&&s.config.detailsEnabled);}
  function viewerChanged(s,active) {
    if(isCaptureMirrorPage())return;
    var details=active&&detailsShown(s);
    if(active)cancelIdleWorkerRelease(s); else if(!s.disposed)scheduleIdleWorkerRelease(s);
    if(s.viewerActive===active&&s.detailsVisibleReported===details)return;
    if(!active&&s.viewerActive){
      cancelPushStream(s);
      s.nextPushAttempt=0;
      ++s.revision;
      resetFetchPipeline(s);
      if(s.disposed||(typeof document!=="undefined"&&document.hidden)){
        s.frame=null;s.sequence=0n;s.generation=null;s.acquiredMs=null;
        s.lastNewFrameMs=null;s.lastFrameReceivedMs=null;
        s.displayCorrelations=null;s.renderedCorrelations=null;s.renderedCorrelationMap=null;
        clearEnergy(s);
      }
    }
    s.viewerActive=active;s.detailsVisibleReported=details;
    try{if(s.helpers.viewerChanged)s.helpers.viewerChanged(s.captureNode,active,details,s.context);}catch(_){}
  }
  var POLL_IDLE_BACKOFF_MS = 1500;
  var SILENT_POLL_BACKOFF_STREAK = 8;
  var SILENT_IDLE_POLL_MS = 333;
  var EMPTY_BOOT_BACKOFF_STREAK = 24;
  function cancelPushStream(s) {
    if (!s || !s.pushStream) return;
    var stream = s.pushStream;
    s.pushStream = null;
    if (stream.cancel) {
      try { stream.cancel(); } catch (_) {}
    }
  }
  function resetFetchPipeline(s) {
    if (!s) return;
    cancelPushStream(s);
    s.nextPushAttempt = 0;
    s.pendingFetchedBuffer = null;
    s.fetchedGeneration = null;
    s.fetchedSequence = 0n;
    s.fetchedDetailed = false;
  }
  function syncFetchedCursorToApplied(s) {
    if (!s) return;
    if (s.generation != null) {
      s.fetchedGeneration = s.generation;
      s.fetchedSequence = s.sequence || 0n;
      s.fetchedDetailed = !!(s.frame && (s.frame.version === 6 || s.frame.version === 8) &&
        (s.frame.detailCount === 5 || (s.frame.details && s.frame.details.length === 5)));
    } else {
      s.fetchedGeneration = null;
      s.fetchedSequence = 0n;
      s.fetchedDetailed = false;
    }
  }
  function packetHasActiveSignal(buffer, layout) {
    if (!layout || !layout.frames || !layout.frames.length) return false;
    var d = null;
    for (var fi = 0; fi < layout.frames.length; ++fi) {
      var f = layout.frames[fi];
      if (!f) continue;
      if (f.particleCount > 0) return true;
      if (f.details && f.details.length) {
        for (var di = 0; di < f.details.length; ++di) {
          if (f.details[di] && f.details[di].particleCount > 0) return true;
        }
      }
      if (f.phaseCount > 0 || f.correlationCount > 0) {
        if (!d) d = new DataView(buffer);
        var metaAt = f.offset + f.particleCount * f.stride;
        for (var pi = 0; pi < f.phaseCount; ++pi) {
          if (d.getUint32(metaAt + pi * 16 + 8, true) !== 0) return true;
        }
        var corrAt = metaAt + f.phaseCount * 16;
        for (var ci = 0; ci < f.correlationCount; ++ci) {
          if (d.getUint32(corrAt + ci * 16 + 8, true) !== 0) return true;
        }
      }
    }
    return false;
  }
  function peekPacketLatestCursor(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 32) return null;
    var layout = decodePacketLayout(buffer);
    if (!layout || !layout.frames || !layout.frames.length) return null;
    var last = layout.frames[layout.frames.length - 1];
    var pending = last.sequence === 0n && last.channels === 0 && !last.mapped && !last.particleCount && !last.phaseCount && !last.correlationCount;
    var detailed = (last.version === 6 || last.version === 8) && last.detailCount === 5;
    var hasSignal = !pending && packetHasActiveSignal(buffer, layout);
    return {
      version: last.version,
      generation: last.generation,
      sequence: last.sequence,
      endSample: last.endSample,
      sampleRate: last.sampleRate,
      age: last.age,
      channels: last.channels,
      drops: last.drops,
      sanitized: last.sanitized,
      correlationCount: last.correlationCount,
      correlationEndSample: last.correlationEndSample,
      historyDrops: layout.historyDrops,
      pending: pending,
      detailed: detailed,
      mapped: !!last.mapped,
      hasSignal: hasSignal
    };
  }
  function maybeResyncDetailLease(s, cursor) {
    if (!s || !cursor || cursor.pending || !cursor.mapped || cursor.detailed) return;
    if (!detailsActive(s) || !s.viewerActive || !live(s) || !s.helpers || !s.helpers.viewerChanged) return;
    var now = nowMs();
    if (s._lastDetailResyncMs && (now - s._lastDetailResyncMs) < 400) return;
    s._lastDetailResyncMs = now;
    s.detailsVisibleReported = true;
    try { s.helpers.viewerChanged(s.captureNode, true, true, s.context); } catch (_) {}
  }
  function nextRequestSequence(s) {
    var applied = s.sequence || 0n;
    if (s.fetchedGeneration != null) {
      var fetched = s.fetchedSequence || 0n;
      if (s.generation == null || s.fetchedGeneration !== s.generation) return fetched;
      return fetched > applied ? fetched : applied;
    }
    return applied;
  }
  function hasValidDisplayPhases(s) {
    if (!s || !s.displayPhases || !s.displayPhases.length) return false;
    if (typeof frameAge === "function" && frameAge(s) > 0.35) return false;
    for (var i = 0; i < s.displayPhases.length; ++i) {
      if (s.displayPhases[i] && s.displayPhases[i].valid) return true;
    }
    return false;
  }
  function hasValidDisplayCorrelations(s) {
    if (!s || !s.config || !s.config.phaseMode) return false;
    if (s.renderedCorrelations && s.renderedCorrelations.length) return true;
    if (typeof correlationAge === "function" && correlationAge(s) > 0.35) return false;
    if (s.displayCorrelations && s.displayCorrelations.length) {
      for (var i = 0; i < s.displayCorrelations.length; ++i) {
        if (s.displayCorrelations[i] && s.displayCorrelations[i].valid) return true;
      }
    }
    return false;
  }
  function isNebulaVisuallySettledSilent(s) {
    if (!s) return false;
    if (hasAnyEnergy(s) || hasActiveCloudInput(s)) return false;
    if (s.phaseAnimating || (typeof phaseNeedsPaint === "function" && phaseNeedsPaint(s))) return false;
    if (hasValidDisplayPhases(s) || hasValidDisplayCorrelations(s)) return false;
    if (s.dirtySnapshot || !(s.paints > 0)) return false;
    return true;
  }
  function isSilentAudioBackoff(s, now) {
    if (!s || !isNebulaVisuallySettledSilent(s)) return false;
    if ((s.silentPacketStreak || 0) >= SILENT_POLL_BACKOFF_STREAK) return true;
    if (s.lastActiveAudioMs != null && (now - s.lastActiveAudioMs) >= POLL_IDLE_BACKOFF_MS) return true;
    if (s.lastActiveAudioMs == null && (s.emptyPollStreak || 0) >= EMPTY_BOOT_BACKOFF_STREAK) return true;
    return false;
  }
  function latestActivityMs(s) {
    if (!s) return null;
    var a = s.lastNewFrameMs, b = s.lastFrameReceivedMs;
    if (a == null) return b != null ? b : null;
    if (b == null) return a;
    return a > b ? a : b;
  }
  function isPollIdleBackoff(s, now) {
    if (isSilentAudioBackoff(s, now)) return true;
    var lastAct = latestActivityMs(s);
    if (lastAct == null) {
      return (s.emptyPollStreak || 0) >= EMPTY_BOOT_BACKOFF_STREAK && !hasAnyEnergy(s) && !s.phaseAnimating;
    }
    var idleAge = now - lastAct;
    if (idleAge < POLL_IDLE_BACKOFF_MS) return false;
    return (s.emptyPollStreak || 0) >= 3 || (!hasAnyEnergy(s) && !s.phaseAnimating);
  }
  function tryConsumeSteadySilentPacket(s, cursor, doneAt) {
    if (!s || !cursor || cursor.pending || cursor.hasSignal) return false;
    if (s.config && s.config.phaseMode) return false;
    if (!isNebulaVisuallySettledSilent(s)) return false;
    if (s.acceptInFlight || s.pendingFetchedBuffer || s.rasterJob) return false;
    if (s.message !== "" || !s.frame || !(s.frame.sequence > 0n)) return false;
    if (s.frame.version !== cursor.version) return false;
    if (s.generation !== cursor.generation) return false;
    if (s.frame.channels !== cursor.channels || s.frame.sampleRate !== cursor.sampleRate) return false;
    if (!!s.frame.mapped !== cursor.mapped || s.frame.drops !== cursor.drops || s.frame.sanitized !== cursor.sanitized) return false;
    if (s.frame.particleCount > 0) return false;
    if (detailsActive(s)) {
      if (cursor.detailed && !s.fetchedDetailed) return false;
      if (s.details && s.details.length) {
        for (var di = 0; di < s.details.length; ++di) {
          var dg = s.details[di];
          if (dg && dg.frame && dg.frame.particleCount > 0) return false;
        }
      }
    }
    maybeResyncDetailLease(s, cursor);
    var highSeq = s.fetchedGeneration === cursor.generation ? (s.fetchedSequence || 0n) : (s.sequence || 0n);
    var wasPaintedStale = !!s._silentStalePainted;
    if (cursor.sequence <= highSeq) {
      if (!wasPaintedStale && typeof frameAge === "function" && frameAge(s) > 0.25) {
        schedulePaint(s);
      }
      return true;
    }
    var acq = doneAt - cursor.age * 1000;
    s.fetchedGeneration = cursor.generation;
    s.fetchedSequence = cursor.sequence;
    s.fetchedDetailed = !!cursor.detailed;
    s.sequence = cursor.sequence;
    s.frame.sequence = cursor.sequence;
    s.frame.endSample = cursor.endSample;
    s.frame.age = cursor.age;
    s.acquiredMs = acq;
    s.historyDrops = cursor.historyDrops;
    s.consecutiveReadErrors = 0;
    s.advancedMs = doneAt;
    if (s.details && s.details.length) {
      for (var d2 = 0; d2 < s.details.length; ++d2) {
        var g2 = s.details[d2];
        if (g2) { g2.acquiredMs = acq; g2.advancedMs = doneAt; }
      }
    }
    var nowStale = (doneAt - acq) > 250;
    if (wasPaintedStale !== nowStale) {
      if (!nowStale) s._silentStalePainted = false;
      schedulePaint(s);
    }
    return true;
  }
  function drainAcceptPipeline(s) {
    if (!s || s.acceptInFlight || !s.pendingFetchedBuffer) return;
    if (s.disposed || !live(s) || document.hidden || isStackedCanvasHidden(s)) {
      s.pendingFetchedBuffer = null;
      return;
    }
    var next = s.pendingFetchedBuffer;
    s.pendingFetchedBuffer = null;
    if (next.revision !== s.revision || next.index !== s.index) {
      if (!s.pendingFetchedBuffer) syncFetchedCursorToApplied(s);
      return;
    }
    startAcceptBuffer(s, next.buffer, next.revision, next.index);
  }
  function acceptPhaseOnly(s, buffer) {
    var packet = decode(buffer, true, false);
    if (!packet) return false;
    var time = nowMs(), changed = false;
    s.historyDrops = packet.historyDrops;
    s.message = "";
    s.consecutiveReadErrors = 0;
    for (var fi = 0; fi < packet.frames.length; ++fi) {
      var frame = packet.frames[fi];
      if (s.generation !== frame.generation || (s.frame && (s.frame.channels !== frame.channels || s.frame.sampleRate !== frame.sampleRate))) {
        s.generation = frame.generation;
        s.sequence = 0n;
        s.frame = null;
        s.acquiredMs = null;
        s.displayPhases = null;
        changed = true;
      }
      if (frame.sequence < s.sequence || (frame.sequence === 0n && s.sequence > 0n)) continue;
      var acquisition = time - frame.age * 1000;
      if (frame.sequence === s.sequence && s.frame) {
        if (acquisition < s.acquiredMs) { s.acquiredMs = acquisition; changed = true; }
        continue;
      }
      var previous = s.displayPhases || [], alpha = -Math.expm1(-frame.duration / .4);
      s.displayPhases = frame.phases.map(function (pair, i) {
        var old = previous[i], value = pair.correlation;
        if (pair.valid && old && old.valid && old.a === pair.a && old.b === pair.b)
          value = old.correlation + alpha * (value - old.correlation);
        return { a: pair.a, b: pair.b, aggregate: pair.aggregate, valid: pair.valid, correlation: value };
      });
      s.lastNewFrameMs = time;
      s.sequence = frame.sequence;
      s.frame = frame;
      s.acquiredMs = acquisition;
      changed = true;
    }
    if (changed && s.views && s.views.size) {
      var nowStatusMs = nowMs();
      var phaseFreshNow = !!(s.frame && frameAge(s) <= .35), phaseModeNow = !!s.config.phaseMode;
      s.views.forEach(function (vc) {
        if (!visible(vc, "paint")) return;
        syncPhase(s, vc);
        vc._phaseSyncAt = nowStatusMs;
        vc._phaseSyncGen = s.generation;
        vc._phaseSyncMode = phaseModeNow;
        vc._phaseSyncFresh = phaseFreshNow;
      });
    }
    return true;
  }
  function startAcceptBuffer(s, buffer, revision, index) {
    s.acceptInFlight = true;
    var result;
    try {
      result = isFullyNativeOwned(s) ? acceptPhaseOnly(s, buffer) : acceptAsync(s, buffer);
    } catch (_) {
      result = false;
    }
    Promise.resolve(result).then(function (ok) {
      s.acceptInFlight = false;
      if (!s.disposed && live(s) && s.revision === revision && s.index === index) {
        if (!ok && !s.pendingFetchedBuffer) syncFetchedCursorToApplied(s);
        drainAcceptPipeline(s);
      } else {
        s.pendingFetchedBuffer = null;
      }
    }, function () {
      s.acceptInFlight = false;
      if (!s.disposed && live(s) && !s.pendingFetchedBuffer) syncFetchedCursorToApplied(s);
      else if (s.disposed || !live(s)) s.pendingFetchedBuffer = null;
    });
  }
  function enqueueAcceptBuffer(s, buffer, pending, preCursor) {
    var cursor = preCursor !== undefined ? preCursor : peekPacketLatestCursor(buffer);
    if (cursor && !cursor.pending) {
      maybeResyncDetailLease(s, cursor);
      var hasHigh = s.fetchedGeneration != null;
      var highGen = hasHigh ? s.fetchedGeneration : s.generation;
      var highSeq = hasHigh ? (s.fetchedSequence || 0n) : (s.sequence || 0n);
      var upgradeDetailSameSeq = !!(detailsActive(s) && cursor.detailed &&
        highGen != null && cursor.generation === highGen && cursor.sequence === highSeq &&
        !s.fetchedDetailed);
      if (highGen != null && cursor.generation === highGen && cursor.sequence <= highSeq && !upgradeDetailSameSeq) {
        return false; // Monotonic sequence guard: never roll back on out-of-order frames.
      }
      s.fetchedGeneration = cursor.generation;
      s.fetchedSequence = cursor.sequence;
      s.fetchedDetailed = !!cursor.detailed;
    }
    if (!s.acceptInFlight) {
      startAcceptBuffer(s, buffer, pending.revision, pending.index);
    } else {
      // 1-slot latest-wins coalescing while raster workers are busy.
      s.pendingFetchedBuffer = { buffer: buffer, revision: pending.revision, index: pending.index };
    }
    return true;
  }
  function pruneDetachedViews(s) {
    if (!s || !s.views || s.views.size === 0) return;
    var hasConnected = false, detached = null;
    s.views.forEach(function (v) {
      if (v && v.root && v.root.isConnected) {
        v._everConnected = true;
        hasConnected = true;
      } else if (v && v._everConnected && v.root && !v.root.isConnected) {
        if (!detached) detached = [];
        detached.push(v);
      }
    });
    if (hasConnected && detached) {
      for (var i = 0; i < detached.length; ++i) disposeView(detached[i]);
    }
  }
  function queueSharedImmediatePoll(fn) {
    if (typeof window !== "object" || !window || typeof MessageChannel !== "function") return false;
    var q = window._chloraImmediatePollQueue;
    if (!q) {
      var mc = new MessageChannel();
      if (typeof mc.port1.unref === "function") mc.port1.unref();
      if (typeof mc.port2.unref === "function") mc.port2.unref();
      q = window._chloraImmediatePollQueue = { list: [], scheduled: false, port2: mc.port2 };
      mc.port1.onmessage = function () {
        q.scheduled = false;
        var batch = q.list;
        q.list = [];
        for (var i = 0; i < batch.length; ++i) {
          try { batch[i](); } catch (_) {}
        }
      };
    }
    q.list.push(fn);
    if (!q.scheduled) {
      q.scheduled = true;
      q.port2.postMessage(0);
    }
    return true;
  }
  function nebulaHub() {
    return typeof window !== "undefined" && window.ChloraAnalyzerHub && typeof window.ChloraAnalyzerHub.register === "function"
      ? window.ChloraAnalyzerHub : null;
  }
  function primaryNebulaHubElement(s) {
    var floating = null;
    var inline = null;
    if (s && s.views) {
      s.views.forEach(function (v) {
        if (!v || v._closing || !v.root) return;
        if (!v.inline) floating = v.root;
        else if (!inline) inline = v.root;
      });
    }
    return floating || inline;
  }
  function unregisterNebulaHub(s) {
    if (!s || !s._hubId) return;
    var hub = nebulaHub();
    if (hub) hub.unregister(s._hubId);
    s._hubId = null;
    s._hubElement = null;
    s._hubPollPending = false;
    s._hubPaintPending = false;
  }
  function ensureNebulaHub(s) {
    var hub = nebulaHub();
    if (!hub || !s || s.disposed) return null;
    var el = primaryNebulaHubElement(s);
    if (!el) return null;
    var id = "nebula:" + s.key;
    if (s._hubId === id && s._hubElement === el) return hub;
    if (s._hubId) hub.unregister(s._hubId);
    s._hubId = id;
    s._hubElement = el;
    hub.register(id, {
      element: el,
      onTick: function (ts) {
        if (s.disposed || document.hidden || isStackedCanvasHidden(s)) {
          s._hubPollPending = false;
          s._hubPaintPending = false;
          return;
        }
        if (!live(s)) { disposeNode(s.key); return; }
        var doPoll = !!s._hubPollPending;
        var doPaint = !!s._hubPaintPending;
        var reqAt = s._hubPaintRequestedAt || nowMs();
        s._hubPollPending = false;
        s._hubPaintPending = false;
        if (doPoll) runNebulaPollRafTick(s, ts);
        if (doPaint && !s.disposed) runNebulaPaintRafTick(s, ts, reqAt);
      },
      onVisibilityChange: function (vis) {
        if (s.disposed || !live(s)) return;
        s.views.forEach(function (v) {
          if (!v || !v._ioDeferredWhileMoving) return;
          v._ioDeferredWhileMoving = false;
          v._rectCheckMs = 0;
          if (v._hasIntersection && v._isIntersecting && isElementInViewport(v.root, 120) === false) {
            v._isIntersecting = false;
          }
        });
        var nowVis = hasVisibleView(s, "poll");
        viewerChanged(s, nowVis);
        if (vis && nowVis) {
          cancelIdleWorkerRelease(s);
          s.pollNextAt = null; s.nextPaintAt = null; s.nextRequest = 0; s.dirtySnapshot = true;
          s.silentPacketStreak = 0; s.emptyPollStreak = 0; s._silentAudioBackoff = false;
          schedulePoll(s, 0);
          schedulePaint(s);
        } else {
          s.pendingFetchedBuffer = null;
          cancelPoll(s); cancelPaint(s);
          scheduleIdleWorkerRelease(s);
        }
      },
      onCameraSettled: function () {
        if (s.disposed || !live(s)) return;
        s.views.forEach(function (v) {
          if (!v) return;
          v._rectCheckMs = 0;
          if (v._ioDeferredWhileMoving) {
            v._ioDeferredWhileMoving = false;
            if (v._hasIntersection && v._isIntersecting && isElementInViewport(v.root, 120) === false) {
              v._isIntersecting = false;
            }
          }
        });
        if (hasVisibleView(s, "poll")) {
          viewerChanged(s, true);
          cancelIdleWorkerRelease(s);
          s.silentPacketStreak = 0; s.emptyPollStreak = 0; s._silentAudioBackoff = false;
          schedulePoll(s, 0);
          schedulePaint(s);
        } else {
          s.pendingFetchedBuffer = null;
          cancelPoll(s); cancelPaint(s);
          viewerChanged(s, false);
          scheduleIdleWorkerRelease(s);
        }
      }
    });
    return hub;
  }
  var NEBULA_VSYNC_CAP = 16;
  var NEBULA_VSYNC_MIN_MS = 1000 / 240;
  var nebulaVsyncScratch = new Float64Array(NEBULA_VSYNC_CAP);
  function snapNebulaVsyncMs(ms) {
    if (!(ms > 0) || !Number.isFinite(ms)) return 0;
    if (ms >= 3.88 && ms <= 4.46) return 1000 / 240;
    if (ms >= 6.60 && ms <= 7.30) return 1000 / 144;
    if (ms >= 7.65 && ms <= 9.05) return 1000 / 120;
    if (ms >= 10.45 && ms <= 11.78) return 1000 / 90;
    if (ms >= 15.35 && ms <= 18.00) return 1000 / 60;
    return ms < NEBULA_VSYNC_MIN_MS ? NEBULA_VSYNC_MIN_MS : ms;
  }
  function recordNebulaVsyncSample(s, dt) {
    if (!s || !(dt >= 3.5 && dt <= 25)) return;
    if (!s._vsyncRing) {
      s._vsyncRing = new Float64Array(NEBULA_VSYNC_CAP);
      s._vsyncHead = 0;
      s._vsyncCount = 0;
    }
    s._vsyncRing[s._vsyncHead] = dt;
    s._vsyncHead = (s._vsyncHead + 1) % NEBULA_VSYNC_CAP;
    if (s._vsyncCount < NEBULA_VSYNC_CAP) ++s._vsyncCount;
    var n = s._vsyncCount;
    if (n < 4) return;
    for (var i = 0; i < n; ++i) nebulaVsyncScratch[i] = s._vsyncRing[i];
    for (var a = 1; a < n; ++a) {
      var v = nebulaVsyncScratch[a], b = a - 1;
      while (b >= 0 && nebulaVsyncScratch[b] > v) {
        nebulaVsyncScratch[b + 1] = nebulaVsyncScratch[b];
        --b;
      }
      nebulaVsyncScratch[b + 1] = v;
    }
    var trim = n >= 5 ? Math.floor(n * 0.2) : 0;
    var sum = 0, cnt = 0;
    for (var k = trim; k < n - trim; ++k) {
      sum += nebulaVsyncScratch[k];
      ++cnt;
    }
    s._vsyncMs = snapNebulaVsyncMs(cnt > 0 ? (sum / cnt) : dt);
  }
  function resetNebulaVsync(s) {
    if (!s) return;
    s._vsyncMs = null;
    s._vsyncHead = 0;
    s._vsyncCount = 0;
  }
  function resolveNebulaVsyncMs(s) {
    var hub = typeof window !== "undefined" ? window.ChloraAnalyzerHub : null;
    if (hub && typeof hub.observedRafPeriodMs === "function") {
      var hp = hub.observedRafPeriodMs();
      if (hp > 0) return hp;
    }
    return (s && s._vsyncMs > 0) ? s._vsyncMs : 0;
  }
  function cancelPoll(s) {
    s._immediatePollQueued = false;
    s._hubPollPending = false;
    s._pollTickMissedWhilePending = false;
    if(s.timer!==null){window.clearTimeout(s.timer);s.timer=null;}
    if(s.pollWakeTimer!=null){window.clearTimeout(s.pollWakeTimer);s.pollWakeTimer=null;}
    if(s.pollRaf!=null){window.cancelAnimationFrame(s.pollRaf);s.pollRaf=null;}
  }
  function cancelPaint(s) {
    if (!s) return;
    s._hubPaintPending = false;
    if (s.raf !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(s.raf);
    }
    s.raf = null;
    if (s.paintWakeTimer != null && typeof window !== "undefined" && typeof window.clearTimeout === "function") {
      window.clearTimeout(s.paintWakeTimer);
    }
    s.paintWakeTimer = null;
    cancelStalePaintTimer(s);
  }
  function isFullyNativeOwned(s) {
    if (!s || s.disposed || !s.views || !s.views.size) return false;
    var detailOn = !!(detailsActive(s) || detailsShown(s));
    var anyVisible = false, allOwned = true;
    s.views.forEach(function (v) {
      if (!visible(v, "poll")) return;
      anyVisible = true;
      if (v._transitionGhost || v._enterFade) {
        allOwned = false;
        return;
      }
      if (detailOn) {
        var dViews = v.detailViews || [];
        if (dViews.length < 5) { allOwned = false; return; }
        for (var di = 0; di < 5; ++di) {
          var dc = dViews[di] && dViews[di].canvas;
          if (!dc || !dc._nebulaInlinePlot || !dc._nebulaInlinePlot.owned) {
            allOwned = false;
            break;
          }
        }
      } else {
        var topOwned = !!(v.top && v.top._nebulaInlinePlot && v.top._nebulaInlinePlot.owned);
        var frontOwned = !!(v.front && v.front._nebulaInlinePlot && v.front._nebulaInlinePlot.owned);
        if (!topOwned || !frontOwned || (v.gpuStage && v.gpuStage.isExpanded)) {
          allOwned = false;
        }
      }
    });
    return anyVisible && allOwned;
  }
  function wakeNativeSuspendedPoll(s) {
    if (!s || s.disposed) return;
    var wasNative = !!(s._nativePollSuspended || s._nativePhaseOnly);
    s._nativePollSuspended = false;
    s._nativePhaseOnly = false;
    if (wasNative) {
      s.nextRequest = 0;
      s.pollNextAt = null;
      if (!s.pending && live(s) && !document.hidden && !isStackedCanvasHidden(s))
        schedulePoll(s, 0);
    }
  }
  function schedulePoll(s,delay) { cancelPoll(s); if(isCaptureMirrorPage()||s.disposed||document.hidden||isStackedCanvasHidden(s)||s.pending)return; var nativeOnly=isFullyNativeOwned(s); s._nativePollSuspended=false; s._nativePhaseOnly=nativeOnly; var effDelay=nativeOnly?Math.max(delay||0,activePollPeriod(s)):delay; s.timer=window.setTimeout(function(){s.timer=null;poll(s);},effDelay); }
  function scheduleImmediatePoll(s) {
    cancelPoll(s);
    if(isCaptureMirrorPage()||s.disposed||document.hidden||isStackedCanvasHidden(s)||s.pending)return;
    if(isFullyNativeOwned(s)){schedulePoll(s,activePollPeriod(s));return;}
    s._nativePollSuspended=false;
    s._nativePhaseOnly=false;
    // Use shared zero-clamp MessageChannel macrotask when the previous fetch was
    // genuinely async (>0.5ms) so WKWebView does not add a 4ms nested-timer clamp
    // and Nebula + Spectrogram coalesce into one WS op1 batch.
    if (s._lastFetchDurMs > 0.5 && queueSharedImmediatePoll(function () {
      if (!s._immediatePollQueued) return;
      s._immediatePollQueued = false;
      if (!isCaptureMirrorPage() && !s.disposed && !document.hidden && !isStackedCanvasHidden(s) && !s.pending) poll(s);
    })) {
      s._immediatePollQueued = true;
      return;
    }
    s.timer = window.setTimeout(function () { s.timer = null; poll(s); }, 0);
  }
  function armUpcomingPollRaf(s) {
    if(isCaptureMirrorPage()||s.disposed||document.hidden||isStackedCanvasHidden(s))return;
    if(isFullyNativeOwned(s))return;
    if(s._hubPollPending||s.pollRaf!=null)return;
    s._pollFromSleep = !s._inPollRafTick;
    var hub = ensureNebulaHub(s);
    if (hub) {
      s._hubPollPending = true;
      hub.requestTick(s._hubId);
      return;
    }
    if(typeof window.requestAnimationFrame==="function"){
      s.pollRaf=window.requestAnimationFrame(function(ts){
        s.pollRaf=null;
        runNebulaPollRafTick(s, ts);
      });
    }
  }
  function runNebulaPollRafTick(s, ts) {
    if(s.disposed||document.hidden||isStackedCanvasHidden(s))return;
    if(!live(s)){disposeNode(s.key);return;}
    s._inPollRafTick = true;
    try {
      var t=Number.isFinite(ts)?ts:nowMs(),prevPollRaf=s.pollPrevRafAt;
      if(!s._pollFromSleep&&prevPollRaf!=null){
        var pDt=t-prevPollRaf;
        recordNebulaVsyncSample(s, pDt);
      }
      var wokeFromPollSleep=!!s._pollFromSleep;
      s._pollFromSleep=false;
      if(wokeFromPollSleep&&s.pollNextAt!=null&&t>s.pollNextAt+6)resetNebulaVsync(s);
      if(s.pending){
        s._pollTickMissedWhilePending=true;
        s.pollPrevRafAt=t;
        return;
      }
      var now=nowMs();
      if(isPollIdleBackoff(s,now)){
        s.pollPrevRafAt=t;s.pollNextAt=null;s.nextRequest=now;poll(s);return;
      }
      var pp=activePollPeriod(s);
      if(pp>POLL_PERIOD+0.5){
        var ppAllow=pp*0.45;
        if(s.pollNextAt==null||(prevPollRaf!=null&&(t-prevPollRaf>250||t<prevPollRaf)))s.pollNextAt=t;
        if(s.pollNextAt>t+pp*1.5)s.pollNextAt=t;
        s.pollPrevRafAt=t;
        if(t+ppAllow<s.pollNextAt){schedulePollRaf(s);return;}
        s.pollNextAt+=Math.max(1,Math.floor((t-s.pollNextAt)/pp)+1)*pp;
      }else{
        var obsVsync=resolveNebulaVsyncMs(s);
        var obsHz=obsVsync>0?(1000/obsVsync):0;
        if(obsHz>144.5){
          var capP=POLL_PERIOD,capAllow=capP*0.45;
          if(s.pollNextAt==null||(prevPollRaf!=null&&(t-prevPollRaf>250||t<prevPollRaf)))s.pollNextAt=t;
          if(s.pollNextAt>t+capP*1.5)s.pollNextAt=t;
          s.pollPrevRafAt=t;
          if(t+capAllow<s.pollNextAt){schedulePollRaf(s);return;}
          s.pollNextAt+=Math.max(1,Math.floor((t-s.pollNextAt)/capP)+1)*capP;
        }else{
          s.pollPrevRafAt=t;
          s.pollNextAt=null;
        }
      }
      s.nextRequest=now;
      poll(s);
    } finally {
      s._inPollRafTick = false;
    }
  }
  function schedulePollRaf(s) {
    if(isCaptureMirrorPage()||s.disposed||document.hidden||isStackedCanvasHidden(s)||s.pending){
      cancelPoll(s);
      return;
    }
    if(isFullyNativeOwned(s)){cancelPoll(s);schedulePoll(s,activePollPeriod(s));return;}
    s._nativePollSuspended=false;
    s._nativePhaseOnly=false;
    // Keep pre-armed upcoming VSync rAF intact so near-VSync WS settlement never misses commit.
    if(s.pollNextAt==null&&(s._hubPollPending||s.pollRaf!=null)){
      s._immediatePollQueued=false;
      if(s.timer!==null){window.clearTimeout(s.timer);s.timer=null;}
      if(s.pollWakeTimer!=null){window.clearTimeout(s.pollWakeTimer);s.pollWakeTimer=null;}
      return;
    }
    cancelPoll(s);
    if(s.pollNextAt!=null&&typeof window.setTimeout==="function"){
      var pVsync=resolveNebulaVsyncMs(s)||16.67,remPoll=s.pollNextAt-nowMs();
      if(remPoll>Math.max(5,pVsync*1.35)&&remPoll<250){
        var pMargin=Math.max(4,Math.min(10,pVsync*.75));
        s._pollFromSleep=true;
        s.pollWakeTimer=window.setTimeout(function(){s.pollWakeTimer=null;schedulePollRaf(s);},Math.max(1,Math.floor(remPoll-pMargin)));
        return;
      }
    }
    s._pollFromSleep = !s._inPollRafTick;
    var hub = ensureNebulaHub(s);
    if (hub) {
      s._hubPollPending = true;
      hub.requestTick(s._hubId);
      return;
    }
    s.pollRaf=window.requestAnimationFrame(function(ts){
      s.pollRaf=null;
      runNebulaPollRafTick(s, ts);
    });
  }
  function scheduleNextPoll(s) {
    if(s.disposed||document.hidden||isStackedCanvasHidden(s)||s.pending)return;
    var missedWhilePending=!!s._pollTickMissedWhilePending;
    s._pollTickMissedWhilePending=false;
    if(isFullyNativeOwned(s)){
      s._nativePollSuspended=false;
      s._nativePhaseOnly=true;
      s.pollNextAt=null;s.pollPrevRafAt=null;
      schedulePoll(s,Math.max(activePollPeriod(s),(s.nextRequest||0)-nowMs()));
      return;
    }
    s._nativePollSuspended=false;
    s._nativePhaseOnly=false;
    var now=nowMs();
    var lastAct=latestActivityMs(s);
    if(lastAct!=null&&!isPollIdleBackoff(s,now)){
      s._silentAudioBackoff=false;
      // When an active fetch crossed the VSync boundary or took longer than a poll
      // period, launch the next fetch immediately instead of idling a full VSync.
      if((missedWhilePending&&(s.emptyPollStreak||0)<=1)||(!s.emptyPollStreak&&(
        (s.pollNextAt!=null&&now>=s.pollNextAt+1.0)||
        (s.pollNextAt==null&&s._lastPollStartMs!=null&&(now-s._lastPollStartMs)>=activePollPeriod(s)+1.0)
      ))){
        s.pollNextAt=activePollPeriod(s)>POLL_PERIOD+0.5?now:null;
        s.nextRequest=now;
        scheduleImmediatePoll(s);
        return;
      }
      if(typeof window.requestAnimationFrame==="function"){
        schedulePollRaf(s);return;
      }
    }
    s.pollNextAt=null;s.pollPrevRafAt=null;
    var nextDelay=Math.max(0,(s.nextRequest||0)-now);
    if(isSilentAudioBackoff(s,now)){
      s._silentAudioBackoff=true;
      if(nextDelay<SILENT_IDLE_POLL_MS){
        nextDelay=SILENT_IDLE_POLL_MS;
        s.nextRequest=now+SILENT_IDLE_POLL_MS;
      }
    }
    schedulePoll(s,nextDelay);
  }
  function poll(s) {
    if(isCaptureMirrorPage())return;
    if(!live(s)){disposeNode(s.key);return;}
    if(document.hidden||isStackedCanvasHidden(s)){viewerChanged(s,false);return;}
    pruneDetachedViews(s);
    var active=hasVisibleView(s,"poll"); viewerChanged(s,active);
    var nativeOnly = active && isFullyNativeOwned(s);
    s._nativePollSuspended = false;
    s._nativePhaseOnly = nativeOnly;
    if (nativeOnly) cancelPaint(s);
    var hasBatchRequester = typeof s.helpers.requestBatchFrame === "function";
    var hasRequester = hasBatchRequester || typeof s.helpers.requestFrame === "function";
    var time=nowMs();
    if(active && typeof s.helpers.subscribeFrame === "function" && !s.pushStream && time >= (s.nextPushAttempt || 0)){
      s.nextPushAttempt = time + 1000;
      var stream = { lastFrame: -Infinity, cancel: null };
      s.pushStream = stream;
      var subAfter = nextRequestSequence(s);
      var subCtx = s.context, subIdx = s.index, subRev = s.revision;
      stream.cancel = s.helpers.subscribeFrame(s.captureNode, s.context, subAfter.toString(), function (buffer) {
        if (s.pushStream !== stream || !s.viewerActive || !live(s) || document.hidden || isStackedCanvasHidden(s)) return;
        if (subIdx !== s.index || subRev !== s.revision) { cancelPushStream(s); return; }
        if (!(buffer instanceof ArrayBuffer) || buffer.byteLength === 0) return;
        var doneAt = nowMs();
        stream.lastFrame = doneAt;
        s.consecutiveReadErrors = 0;
        s.emptyPollStreak = 0;
        if (s.message === "Spatial data unavailable") { s.message = ""; schedulePaint(s); }
        var cursor = peekPacketLatestCursor(buffer);
        var hasSignal = !!(cursor && cursor.hasSignal);
        var pr = nebulaPerfEnabled() ? ensureNebulaPerfProbe(s, doneAt) : null;
        if (pr) ++pr.polls;
        if (hasSignal) {
          s.silentPacketStreak = 0;
          s._silentAudioBackoff = false;
          s._silentStalePainted = false;
          s.lastActiveAudioMs = doneAt;
          s.lastFrameReceivedMs = doneAt;
        } else {
          s.silentPacketStreak = (s.silentPacketStreak || 0) + 1;
          if (hasAnyEnergy(s) || s.silentPacketStreak < SILENT_POLL_BACKOFF_STREAK) s.lastFrameReceivedMs = doneAt;
          if (tryConsumeSteadySilentPacket(s, cursor, doneAt)) {
            s._silentAudioBackoff = isSilentAudioBackoff(s, doneAt);
            if (pr) { ++pr.unchanged; maybeFlushNebulaPerfProbe(s, doneAt); }
            return;
          }
          s._silentAudioBackoff = isSilentAudioBackoff(s, doneAt);
        }
        var pushMeta = { context: subCtx, index: subIdx, revision: subRev, started: doneAt };
        var enqueued = enqueueAcceptBuffer(s, buffer, pushMeta, cursor);
        if (pr) {
          if (enqueued) recordNebulaPerfData(s, doneAt);
          else ++pr.unchanged;
          maybeFlushNebulaPerfProbe(s, doneAt);
        }
      }, function () {
        if (s.pushStream !== stream) return;
        s.pushStream = null;
        s.nextPushAttempt = nowMs() + 1000;
        if (!s.disposed && s.viewerActive) schedulePoll(s, 0);
      });
      if (!stream.cancel) s.pushStream = null;
    }
    if(active && s.pushStream && time - s.pushStream.lastFrame < 350){
      var pushFallbackDelay = (s._silentAudioBackoff || isSilentAudioBackoff(s, time)) ? SILENT_IDLE_POLL_MS : 250;
      schedulePoll(s, pushFallbackDelay);
      return;
    }
    if(!active||!hasRequester||reads.has(s.key)){
      if(reads.has(s.key)){if(nebulaPerfEnabled())++ensureNebulaPerfProbe(s,nowMs()).inFlightDrop;schedulePoll(s,250);return;}
      if(!hasRequester){schedulePoll(s,250);return;}
      var allIoTracked=!!window.IntersectionObserver&&s.views.size>0;
      if(allIoTracked)s.views.forEach(function(v){if(!v._closing&&!v._hasIntersection)allIoTracked=false;});
      if(!allIoTracked)schedulePoll(s,250);
      return;
    }
    if(s.nextRequest>time+.01){schedulePoll(s,s.nextRequest-time);return;}
    var lastAct=latestActivityMs(s);
    var idleAge=lastAct!=null?(time-lastAct):0;
    var idleBackoff=isPollIdleBackoff(s,time);
    var silentAudioBackoff=isSilentAudioBackoff(s,time);
    var silentIdle=silentAudioBackoff||(idleAge>=POLL_IDLE_BACKOFF_MS&&!hasAnyEnergy(s)&&!s.phaseAnimating);
    s._silentAudioBackoff=silentIdle;
    var pp=activePollPeriod(s);
    var interval=silentIdle?SILENT_IDLE_POLL_MS:(idleBackoff?250:pp);
    if(silentIdle)++nebulaPoolStats.silentPollThrottles;
    if(interval>=250)pipelineSample(s,"backoffFrameAge",idleAge,"backoff");
    s._lastPollStartMs=time;
    if(!idleBackoff&&pp>POLL_PERIOD+0.5&&(s.pollNextAt==null||s.pollNextAt<=time+.01))s.pollNextAt=time+pp;
    else if(pp<=POLL_PERIOD+0.5)s.pollNextAt=null;
    if(!s.nextRequest||time-s.nextRequest>interval)s.nextRequest=time;
    s.nextRequest+=interval;
    var pending=s.pending=s.fetchPending={context:s.context,index:s.index,revision:s.revision,started:nowMs()}; reads.set(s.key,pending); s.requests++;cadenceProbeFlow(s,pending);
    s._pollTickMissedWhilePending=false;
    // Pre-arm the upcoming VSync frame while the active WS poll is in-flight so
    // settling near the 8.33ms commit deadline never skips a ProMotion VSync.
    var nearSilentBackoff=isNebulaVisuallySettledSilent(s)&&(s.silentPacketStreak||0)>=SILENT_POLL_BACKOFF_STREAK-1;
    if(!idleBackoff&&!silentIdle&&!nearSilentBackoff&&!nativeOnly&&pp<=POLL_PERIOD+0.5&&lastAct!=null&&typeof window.requestAnimationFrame==="function"){
      armUpcomingPollRaf(s);
    }
    var reqSeq = nextRequestSequence(s);
    if (s._detailResyncSeqOnce) {
      s._detailResyncSeqOnce = false;
      if (reqSeq > 0n) reqSeq = reqSeq - 1n;
    }
    var reqSeqStr=reqSeq.toString();
    var request; try { request=hasBatchRequester ? s.helpers.requestBatchFrame(s.captureNode,reqSeqStr,pending.context,s.helpers.urlPrefix||"") : s.helpers.requestFrame(s.captureNode,reqSeqStr,pending.context); } catch(_){request=Promise.reject(new Error("Spatial data unavailable"));}
    function settleNebulaPoll(){
      cadenceProbeSettle(s,pending);
      if(reads.get(s.key)===pending)reads.delete(s.key);
      if(s.pending===pending)s.pending=null;
      if(s.fetchPending===pending)s.fetchPending=null;
      var current=states.get(s.key);if(current&&!current.disposed)scheduleNextPoll(current);
    }
    Promise.resolve(request).then(function(buffer){
      try {
        var doneAt=nowMs(),fetchDur=doneAt-pending.started;
        s._lastFetchDurMs=fetchDur;
        pipelineSample(s,"resource",fetchDur);pipelineSample(s,"bytes",buffer&&buffer.byteLength||0,"resource");cadenceProbeResource(s,pending,buffer,null);
        if(live(s)&&s.pending===pending&&pending.index===s.index&&pending.revision===s.revision){
          var pr=nebulaPerfEnabled()?ensureNebulaPerfProbe(s,doneAt):null;
          if(pr){++pr.polls;pr.fetchSum+=fetchDur;if(fetchDur>pr.fetchMax)pr.fetchMax=fetchDur;}
          if(buffer instanceof ArrayBuffer&&buffer.byteLength===0){
            s.consecutiveReadErrors=0;
            s.emptyPollStreak=(s.emptyPollStreak||0)+1;
            if(pr){++pr.unchanged;maybeFlushNebulaPerfProbe(s,doneAt);}
            if(s.message==="Spatial data unavailable"){s.message="";schedulePaint(s);}
            else if(s._silentAudioBackoff&&!s._silentStalePainted&&s.frame&&frameAge(s)>0.25){schedulePaint(s);}
            return;
          }
          s.emptyPollStreak=0;
          var cursor=peekPacketLatestCursor(buffer);
          var hasSignal=!!(cursor&&cursor.hasSignal);
          if(hasSignal){
            var wasSilent=!!(s._silentAudioBackoff||(s.silentPacketStreak||0)>=SILENT_POLL_BACKOFF_STREAK);
            s.silentPacketStreak=0;
            s._silentAudioBackoff=false;
            s._silentStalePainted=false;
            s.lastActiveAudioMs=doneAt;
            s.lastFrameReceivedMs=doneAt;
            if(wasSilent||(s.nextRequest&&s.nextRequest>doneAt+activePollPeriod(s)))s.nextRequest=doneAt;
          }else{
            s.silentPacketStreak=(s.silentPacketStreak||0)+1;
            if(hasAnyEnergy(s)||s.silentPacketStreak<SILENT_POLL_BACKOFF_STREAK)s.lastFrameReceivedMs=doneAt;
            if(tryConsumeSteadySilentPacket(s,cursor,doneAt)){
              if(pr){++pr.unchanged;maybeFlushNebulaPerfProbe(s,doneAt);}
              return;
            }
          }
          var enqueued=enqueueAcceptBuffer(s,buffer,pending,cursor);
          if(pr){
            if(enqueued)recordNebulaPerfData(s,doneAt);
            else ++pr.unchanged;
            maybeFlushNebulaPerfProbe(s,doneAt);
          }
        }
      } finally {
        settleNebulaPoll();
      }
    },function(error){
      try {
        cadenceProbeResource(s,pending,null,error||"Spatial data unavailable");
        if(live(s)&&s.pending===pending&&pending.index===s.index&&pending.revision===s.revision){
          s.consecutiveReadErrors=(s.consecutiveReadErrors||0)+1;
          if(!(s.frame&&s.lastNewFrameMs!=null)||s.consecutiveReadErrors>=5){s.message="Spatial data unavailable";schedulePaint(s);}
        }
      } finally {
        settleNebulaPoll();
      }
    });
  }
  function property(root,name,fallback) { var value=window.getComputedStyle?window.getComputedStyle(root).getPropertyValue(name).trim():""; return value||fallback; }
  function rgb(value,fallback) {
    var hex=/^#([0-9a-f]{6})$/i.exec(value); if(hex)return [parseInt(hex[1].slice(0,2),16),parseInt(hex[1].slice(2,4),16),parseInt(hex[1].slice(4,6),16)];
    var channels=/^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/.exec(value); return channels?[+channels[1],+channels[2],+channels[3]]:rgb(fallback,"#c9c9c9");
  }
  var surfaceProbeCtx=null;
  function resolveSurfaceNorm(v,fallbackHex){
    var raw=window.getComputedStyle?String(window.getComputedStyle(v.root).backgroundColor||"").trim():"";
    if(!raw||raw==="transparent"||raw==="rgba(0, 0, 0, 0)"){
      var fb=rgb(v.colours?v.colours.surface:fallbackHex,fallbackHex);
      return {norm:[fb[0]/255,fb[1]/255,fb[2]/255],opaque:false};
    }
    var m=/^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[, /]+([\d.]+))?\s*\)$/i.exec(raw);
    if(m){
      var a=m[4]===undefined?1:parseFloat(m[4]);
      return {norm:[+m[1]/255,+m[2]/255,+m[3]/255],opaque:Number.isFinite(a)&&a>=0.999};
    }
    var srgb=/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/i.exec(raw);
    if(srgb){
      var sa=srgb[4]===undefined?1:parseFloat(srgb[4]);
      return {norm:[+srgb[1],+srgb[2],+srgb[3]],opaque:Number.isFinite(sa)&&sa>=0.999};
    }
    try{
      if(typeof document==="object"&&document&&typeof document.createElement==="function"){
        if(!surfaceProbeCtx){var pc=document.createElement("canvas");pc.width=1;pc.height=1;surfaceProbeCtx=pc.getContext("2d");}
        if(surfaceProbeCtx&&typeof surfaceProbeCtx.getImageData==="function"){
          surfaceProbeCtx.clearRect(0,0,1,1);surfaceProbeCtx.fillStyle=raw;surfaceProbeCtx.fillRect(0,0,1,1);
          var px=surfaceProbeCtx.getImageData(0,0,1,1).data;
          if(px[3]>=254)return {norm:[px[0]/255,px[1]/255,px[2]/255],opaque:true};
        }
      }
    }catch(_){}
    var fb2=rgb(v.colours?v.colours.surface:fallbackHex,fallbackHex);
    return {norm:[fb2[0]/255,fb2[1]/255,fb2[2]/255],opaque:false};
  }
  function colours(v) {
    if(v.colours&&v.styleVersion===styleVersion)return v.colours;
    var started=nowMs();try {
    var light=document.documentElement&&document.documentElement.getAttribute("data-theme")==="light", fallback=light?LIGHT:DARK,phaseFallback=light?PHASE_LIGHT:PHASE_DARK;
    v.colours={light:light,densityTone:light?0:.8,outlineCore:property(v.root,"--nebula-outline-core",light?"#fff9e7":"#f3eedf"),outlineCasing:property(v.root,"--nebula-outline-casing",light?"#575446":"#292622"),outlineFill:property(v.root,"--nebula-outline-fill",light?"#425d52":"#ede6d4"),outlineFillAlpha:parseFloat(property(v.root,"--nebula-outline-fill-alpha",light?".10":".065"))||0,font:property(v.root,"--font-detail","system-ui"),phaseOutline:property(v.root,light?"--nebula-ink":"--nebula-surface",light?"#303030":"#232323"),surface:property(v.root,"--nebula-surface",light?"#f0f0eb":"#232323"),ink:property(v.root,"--nebula-ink",light?"#303030":"#c9c9c9"),dim:property(v.root,"--nebula-dim",light?"#55554d":"#a5a5a5"),grid:property(v.root,"--nebula-grid",light?"#b8beab":"#484848"),links:[property(v.root,"--nebula-phase-negative",phaseFallback[0]),property(v.root,"--nebula-phase-neutral",phaseFallback[1]),property(v.root,"--nebula-phase-positive",phaseFallback[2])],bands:STOPS.map(function(stop,i){return rgb(property(v.root,"--nebula-band-"+stop[1],fallback[i]),fallback[i]);})};
    var surfInfo=resolveSurfaceNorm(v,light?"#e2dfd2":"#252525");
    v.colours.surfaceNorm=surfInfo.norm;
    v.colours.surfaceOpaque=surfInfo.opaque;
    v.colours.paletteKeyBands=v.colours.bands;v.colours.paletteKeyTone=v.colours.densityTone;v.colours.paletteKey=JSON.stringify([v.colours.bands,v.colours.densityTone]);
    v.colours.lutBands=v.colours.bands;v.colours.lut=cloudColourLut(v.colours.bands);
    v.colours.bandFillStyles=STOPS.map(function(_,b){var base=b*32*3;return "rgb("+Math.round(v.colours.lut[base])+","+Math.round(v.colours.lut[base+1])+","+Math.round(v.colours.lut[base+2])+")";});
    var bandsNorm=new Float32Array(BANDS*3);
    for(var bi=0;bi<BANDS;++bi){var bBase=bi*32*3;bandsNorm[bi*3]=Math.round(v.colours.lut[bBase])/255;bandsNorm[bi*3+1]=Math.round(v.colours.lut[bBase+1])/255;bandsNorm[bi*3+2]=Math.round(v.colours.lut[bBase+2])/255;}
    v.colours.bandsNorm=bandsNorm;
    var ofRgb=rgb(v.colours.outlineFill,light?"#425d52":"#ede6d4"),ocRgb=rgb(v.colours.outlineCasing,light?"#575446":"#292622"),okRgb=rgb(v.colours.outlineCore,light?"#fff9e7":"#f3eedf");
    v.colours.outlineFillNorm=[ofRgb[0]/255,ofRgb[1]/255,ofRgb[2]/255];
    v.colours.outlineCasingNorm=[ocRgb[0]/255,ocRgb[1]/255,ocRgb[2]/255];
    v.colours.outlineCoreNorm=[okRgb[0]/255,okRgb[1]/255,okRgb[2]/255];
    // Frequency hue is independent of density. Keep the existing energy/
    // exposure opacity instead of adding density-dependent colour darkening.
    v.styleVersion=styleVersion;return v.colours;
    } finally {mainOwnerSample(v.state,"style.coloursMiss",started);}
  }
  // Exposure follows the density that encloses 97% of the current mass, not the
  // peak: the image then shows the same share of the energy for one point source
  // and for a spread scene, so low-energy material stays out of the footprint.
  // Quarter-octave histogram across the active smooth outline field.
  function enclosedDensity(reference,projection,gridSide) {
    var enclosedBins=enclosedDensity.bins||(enclosedDensity.bins=new Float64Array(224));enclosedBins.fill(0);
    var f32Tmp=enclosedDensity.f32||(enclosedDensity.f32=new Float32Array(1));
    var u32Tmp=enclosedDensity.u32||(enclosedDensity.u32=new Uint32Array(f32Tmp.buffer));
    var gSide=(gridSide===96||gridSide===64)?gridSide:SIDE;
    var step=SIDE/gSide;
    var y0=gSide<SIDE?Math.floor(16/step):16,x0=y0;
    var x1=gSide<SIDE?Math.ceil(176/step):176;
    var rows=projection?(gSide<SIDE?Math.ceil(96/step):96):x1;
    var total=0;
    for(var y=y0;y<rows;++y)for(var x=x0;x<x1;++x){var o=(y*gSide+x)*BANDS,sum=reference[o]+reference[o+1]+reference[o+2]+reference[o+3]+reference[o+4]+reference[o+5]+reference[o+6]+reference[o+7];if(!(sum>0))continue;f32Tmp[0]=sum;var bits=u32Tmp[0],mant=bits&0x7fffff,q=mant<3474675?(mant<1587184?0:1):(mant<5719293?2:3);var bin=192+(((bits>>>23)&255)-127)*4+q;if(bin<0)bin=0;else if(bin>223)bin=223;enclosedBins[bin]+=sum;total+=sum;}
    if(!(total>0))return 0;
    for(var at=223,need=.97*total;at>0;--at){var held=enclosedBins[at];if(held>=need)return Math.pow(2,(at+1-need/held-192)/4);need-=held;}
    return Math.pow(2,-48);
  }
  function buildImages(s) {
    if(!s.dirty)return;
    if(s.leanSnapshot){
      s.densityPeaks=[0,0];
      if(s.rawDensityPeaks){var sc=s.displayLazy?s.displayFieldScale:1;s.densityPeaks[0]=(s.rawDensityPeaks[0]||0)*sc;s.densityPeaks[1]=(s.rawDensityPeaks[1]||0)*sc;}
      s.exposures=s.exposures||[null,null];s.contourExposures=s.contourExposures||[null,null];
      s.dirty=false;s.imageVersion++;return;
    }
    // Retain the exact JS sum for colour conversion as well as exposure. A
    // Float32 total would round differently from the previous per-pixel sum.
    // Worker-prepared density and frequency ratios survive uniform fading.
    // Exposure and opacity still use the current time on every display frame.
    var prepared=s.displayLazy&&s.density&&s.densitySource===s.fields;
    if(!s.skipFine){
      s.densityFine=s.densityFine||[new Float32Array(FINE_SIDE*FINE_SIDE),new Float32Array(FINE_SIDE*FINE_SIDE)];
      s.density=s.density||s.densityFine.slice();
    }
    var fScale=(s.displayLazy?s.displayFieldScale:1)*(s.workerLazyDecay?(s.workerFieldScale||1):1);
    var gSide=(s.gridSide===96||s.gridSide===64)?s.gridSide:SIDE;
    var gStep=SIDE/gSide,areaScale=gSide<SIDE?gStep*gStep:1;
    s.densityPeaks=[0,0];s.exposures=s.exposures||[null,null];s.contourExposures=s.contourExposures||[null,null];
    s.fields.forEach(function(field,projection){if(s.projectionOnly!=null&&s.projectionOnly!==projection||s.rasterProjectionOnly!=null&&s.rasterProjectionOnly!==projection)return;
      var maximum=0;if(s.skipFine){if(s.rawDensityPeaks&&s.rawDensityPeaks[projection])maximum=s.rawDensityPeaks[projection];}else if(prepared)maximum=s.rawDensityPeaks[projection];else{var plane=s.densityFine[projection];s.density[projection]=plane;if(plane._peak!==undefined)maximum=plane._peak;else for(var p=0;p<plane.length;++p)if(plane[p]>maximum)maximum=plane[p];}
      s.densityPeaks[projection]=maximum*fScale;
      if(s.exposureDirty[projection]||s.exposures[projection]==null){var reference=s.contourExposureFields&&s.contourExposureFields[projection],refSide=reference&&reference.length===gSide*gSide*BANDS?gSide:SIDE,refArea=refSide<SIDE?(SIDE/refSide)*(SIDE/refSide):1,referencePeak=0,enclosed=s.config.autoscale&&s.energy!==0&&reference?enclosedDensity(reference,projection,refSide):0;s.exposures[projection]=s.config.autoscale?2.5257286443082556/(4*Math.max(1e-9,enclosed*fScale)):(800/refArea);if(s.config.autoscale&&s.energy!==0&&reference){var rStep=SIDE/refSide,rStartY=refSide<SIDE?Math.floor(16/rStep):16,rEndY=projection?(refSide<SIDE?Math.ceil(96/rStep):96):(refSide<SIDE?Math.ceil(176/rStep):176),rEnd=rEndY*refSide*BANDS;for(var base=rStartY*refSide*BANDS;base<rEnd;base+=BANDS){var referenceSum=reference[base]+reference[base+1]+reference[base+2]+reference[base+3]+reference[base+4]+reference[base+5]+reference[base+6]+reference[base+7];if(referenceSum>referencePeak)referencePeak=referenceSum;}}s.contourExposures[projection]=s.config.autoscale?2.5257286443082556/Math.max(1e-9,referencePeak*fScale):(8/refArea);s.exposureDirty[projection]=false;}
    });
    if(s.displayLazy&&!prepared&&!s.skipFine){s.rawDensityPeaks=s.densityPeaks.map(function(value){return value/s.displayFieldScale;});s.densitySource=s.fields;}
    s.dirty=false; s.imageVersion++;
  }
  // The cloud image is the 768 density plane. Band colour is sampled from the
  // 192 grid bilinearly, weighted by each cell's own coverage, so the colour
  // stays smooth across neighbouring grains instead of following each one.
  var RASTER_SIDE=FINE_SIDE;
  // Colour is one palette stop per analysis cell. A 3x3 majority only
  // relabels cells that already have energy, so the footprint stays the splat.
  function blockEdge(level){var t=Math.max(0,Math.min(1,(level-.70)/.06));return t*t*(3-2*t);}
  function majorityLabels(label,mass){
    var next=new Int16Array(label),counts=new Int16Array(8);
    for(var y=0;y<SIDE;++y)for(var x=0;x<SIDE;++x){var self=y*SIDE+x;if(!(mass[self]>0))continue;counts.fill(0);
      for(var dy=-1;dy<=1;++dy)for(var dx=-1;dx<=1;++dx){var yy=y+dy,xx=x+dx;if(yy<0||xx<0||yy>=SIDE||xx>=SIDE)continue;var n=yy*SIDE+xx;if(mass[n]>0)counts[label[n]]++;}
      var mode=0;for(var k=1;k<8;++k)if(counts[k]>counts[mode])mode=k;if(counts[mode]>counts[label[self]])next[self]=mode;}
    return next;
  }
  function cloudLevel(x) { return x>0?Math.max(0,Math.min(1,1+Math.log10(x/10.102914577232223)/4.8)):0; }
  function cloudSmooth(haze) { return 4*Math.pow(10,4.8*(haze-1)); }
  function cloudBody(smooth) { var glow=Math.max(0,(Math.pow(Math.min(1,smooth*2),.8)-.22)/.78);return glow*glow*glow; }
  function cloudGrain(density) { return Math.min(1,Math.max(0,7.501*density/2.5257286443082556-.19)); }
  function cloudCover(density,smooth) { var body=cloudBody(smooth),grain=cloudGrain(density);return Math.min(1,body+grain-body*grain); }
  function opacityByte(ratio) { return Math.round(255*Math.max(0,(Math.sqrt(Math.min(1,ratio))-.02)/.98)); }
  function cloudCore(ratio) { var t=Math.max(0,Math.min(1,(Math.log10(ratio)-.5)/.6));return t*t*(3-2*t); }
  function cloudPresentationGain(s,projection) {
    if(!s.config.autoscale||!s.frame||!s.cloudInputPresent||!s.cloudInputPresent[projection])return 1;
    var holds=s.cloudPresentation||(s.cloudPresentation=[]),hold=holds[projection];
    if(!hold||hold.sequence!==s.frame.sequence||hold.generation!==s.frame.generation) {
      var baseStart=(s.displayLazy&&Number.isFinite(s.displayScaleBaseMs)&&s.displayScaleBaseMs<=s.advancedMs)?s.displayScaleBaseMs:s.advancedMs;
      hold=holds[projection]={sequence:s.frame.sequence,generation:s.frame.generation,start:baseStart,until:s.acquiredMs+250};
    }
    hold.until=Math.min(hold.until,s.acquiredMs+250);
    return Math.exp(Math.max(0,Math.min(s.advancedMs,hold.until)-hold.start)/1000/responseSeconds(s.config));
  }
  // Prototype only: same imageFor/reconstruction functions on private canvases.
  function cloudWorkerMain() {
    var state={fields:[],density:[],densityPeaks:[],exposures:[]},view={images:[]};
    self.onmessage=async function(event){
      var job=event.data,started=performance.now();
      try {
        var p=job.projection;
        if(job.field)state.fields[p]=job.field;
        if(job.density)state.density[p]=job.density;
        Object.assign(state,job.state);
        var oldColour=state.colourWorkMs||0,oldReconstruction=state.reconstructionWorkMs||0,oldReuses=state.cloudInputReuses||0;
        var canvas=imageFor(state,view,p,job.colours),bitmap=await createImageBitmap(canvas);
        self.postMessage({id:job.id,bitmap:bitmap,workMs:performance.now()-started,
          colourMs:(state.colourWorkMs||0)-oldColour,reconstructionMs:(state.reconstructionWorkMs||0)-oldReconstruction,reuses:(state.cloudInputReuses||0)-oldReuses},[bitmap]);
      } catch(error){self.postMessage({id:job.id,error:String(error&&error.stack||error)});}
    };
  }
  function cloudWorkerSource() {
    return '"use strict";var SIDE='+SIDE+',FINE_SIDE='+FINE_SIDE+',BANDS='+BANDS+',RASTER_SIDE='+RASTER_SIDE+';'+
      'var document={createElement:function(){return new OffscreenCanvas(1,1);}};'+
      'function nowMs(){return performance.now();}function cadenceProbeCloud(){}'+
      'function cloudPresentationGain(s){return s.presentation;}'+
      [cloudLevel,cloudSmooth,cloudCover,opacityByte,cloudCore,extractBandPlanes,bandCloudAlpha,traceBlockContours,blockContourLevel,paintBlockContours,cloudColourLut,imageFor,cloudWorkerMain].map(function(fn){return fn.toString();}).join('\n')+'\ncloudWorkerMain();';
  }
  function closeCloudPool(s) {
    closeGpuCloudPool(s);
    var pool=s.cloudPool;if(!pool)return;
    s.cloudPool=null;pool.closed=true;
    pool.entries.forEach(function(e){e.worker.terminate();var pending=e.pending;e.pending=null;if(pending){window.clearTimeout(pending.timer);var error=new Error('Cloud worker disposed');error.cloudCancelled=true;pending.reject(error);}});
    window.URL.revokeObjectURL(pool.url);
  }
  function releaseClouds(s) {
    var closed=new Set();[s].concat(s.details||[]).forEach(function(g){if(g.preparedClouds)g.preparedClouds.forEach(function(image){if(image&&image.bitmap&&!closed.has(image.bitmap)){closed.add(image.bitmap);image.bitmap.close();}});delete g.preparedClouds;});
  }
  async function prepareCpuClouds(s,palette,poolOwner) {
    var prepStart=performance.now(),root=poolOwner||s,pool=root.cloudPool,received=[],groupTiming={lastReceive:null};
    if(!pool)pool=root.cloudPool={url:window.URL.createObjectURL(new window.Blob([cloudWorkerSource()],{type:'application/javascript'})),entries:[],serial:0};
    var jobs=[{owner:s,projection:0},{owner:s,projection:1}];
    (s.detailsIdle?[]:s.details||[]).forEach(function(g){jobs.push({owner:g,projection:g.projectionOnly});});
    try {
      // Construct the complete group before any job is sent.
      jobs.forEach(function(_,index){if(pool.entries[index])return;
        var entry=pool.entries[index]={worker:new window.Worker(pool.url),field:null,density:null,pending:null};
        entry.worker.onmessage=function(event){var handlerStarted=nowMs();try {var result=event.data,next=entry.pending;if(!next||next.id!==result.id||pool.closed){if(result.bitmap)result.bitmap.close();return;}var receivedAt=performance.now(),roundTrip=receivedAt-next.sentAt;
          cloudDeadlineSample(root,"cloud"+index+".roundTripMs",roundTrip);cloudDeadlineSample(root,"cloud"+index+".workerMs",result.workMs);cloudDeadlineSample(root,"cloud"+index+".handoffResidualMs",roundTrip-result.workMs);
          next.groupTiming.lastReceive=receivedAt;entry.pending=null;window.clearTimeout(next.timer);if(result.error)next.reject(new Error(result.error));else next.resolve(result);
          } finally {mainOwnerSample(root,"result.cloud",handlerStarted);}};
        entry.worker.onerror=entry.worker.onmessageerror=function(event){var next=entry.pending;if(next){entry.pending=null;window.clearTimeout(next.timer);next.reject(new Error(event.message||'Cloud worker unavailable'));}};
      });
    } catch(error){closeCloudPool(root);throw error;}
    if(pool.entries.some(function(entry){return entry.pending;}))throw new Error('Cloud group already busy');
    var pending=jobs.map(function(job,index){
      var entry=pool.entries[index],owner=job.owner,p=job.projection;
      if(entry.pending)throw new Error('Cloud group already busy');
      var id=++pool.serial,presentation=cloudPresentationGain(owner,p);
      var srcPeaks=owner.densityPeaks,peaks=entry.peaksScratch||(entry.peaksScratch=[]);
      peaks.length=srcPeaks.length;for(var pki=0;pki<srcPeaks.length;++pki)peaks[pki]=srcPeaks[pki];
      var srcExps=owner.exposures,exps=entry.expScratch||(entry.expScratch=[]);
      exps.length=srcExps.length;for(var exi=0;exi<srcExps.length;++exi)exps[exi]=srcExps[exi];
      var message={id:id,projection:p,colours:palette,state:{
        imageVersion:owner.imageVersion,colourVersion:owner.colourVersion,displayLazy:owner.displayLazy,displayFieldScale:owner.displayFieldScale,
        densityPeaks:peaks,exposures:exps,presentation:presentation}};
      if(entry.field!==owner.fields[p])message.field=owner.fields[p];
      if(entry.density!==(owner.density&&owner.density[p]))message.density=owner.density&&owner.density[p];
      entry.field=owner.fields[p];entry.density=owner.density&&owner.density[p];
      return new Promise(function(resolve,reject){entry.pending={id:id,resolve:resolve,reject:reject,groupTiming:groupTiming,sentAt:null,
        timer:window.setTimeout(function(){var next=entry.pending;if(next&&next.id===id){entry.pending=null;next.reject(new Error('Cloud worker timed out'));}},2000)};
        try{var sentAt=performance.now();entry.pending.sentAt=sentAt;entry.worker.postMessage(message);
          cloudDeadlineSample(root,"cloud"+index+".postMs",performance.now()-sentAt);
          transferCount(root,"cloudPosts",1);transferCount(root,"cloudCloneBytes",(message.field?message.field.byteLength:0)+(message.density?message.density.byteLength:0));
          transferCount(root,message.field?"cloudFieldPosts":"cloudFieldReuses",1);transferCount(root,message.density?"cloudDensityPosts":"cloudDensityReuses",1);if(!message.field&&!message.density)transferCount(root,"cloudScalarPosts",1);
        }catch(error){var next=entry.pending;entry.pending=null;window.clearTimeout(next.timer);reject(error);}
      }).then(function(result){
        var accepted={owner:owner,projection:p,result:result};received.push(accepted);return accepted;
      });
    });
    var prepMs=performance.now()-prepStart,results;
    try{results=await Promise.all(pending);if(groupTiming.lastReceive!==null)cloudDeadlineSample(root,"groupContinuationMs",performance.now()-groupTiming.lastReceive);}catch(error){closeCloudPool(root);received.forEach(function(r){r.result.bitmap.close();});throw error;}
    if(pool.closed){results.forEach(function(r){r.result.bitmap.close();});var error=new Error('Obsolete cloud group');error.cloudCancelled=true;throw error;}
    var paletteKey=palette.paletteKey&&palette.paletteKeyBands===palette.bands&&palette.paletteKeyTone===palette.densityTone?palette.paletteKey:(palette.paletteKeyBands=palette.bands,palette.paletteKeyTone=palette.densityTone,palette.paletteKey=JSON.stringify([palette.bands,palette.densityTone]));
    results.forEach(function(r){var owner=r.owner,p=r.projection;owner.preparedClouds=owner.preparedClouds||[];var old=owner.preparedClouds[p];if(old)old.bitmap.close();
      owner.preparedClouds[p]={bitmap:r.result.bitmap,palette:paletteKey,
        version:owner.imageVersion,time:owner.advancedMs,field:owner.fields[p],density:owner.density&&owner.density[p]};
      owner.colourWorkMs=(owner.colourWorkMs||0)+r.result.colourMs;owner.reconstructionWorkMs=(owner.reconstructionWorkMs||0)+r.result.reconstructionMs;owner.cloudInputReuses=(owner.cloudInputReuses||0)+r.result.reuses;
    });
    return {prepMs:prepMs,workerMs:results.map(function(r){return r.result.workMs;})};
  }
  // One trace per frequency plane. Only cells near the level are visited.
  // Canonical integer grid-edge IDs guarantee closed loops with zero ULP split.
  function extractBandPlanes(field,cache,versionKey){
    if(cache&&cache.field===field&&cache.versionKey===versionKey)return cache;
    var planes=cache&&cache.planes||new Array(8),peaks=cache&&cache.peaks||new Float64Array(8),minYs=cache&&cache.minYs||new Int16Array(8),maxYs=cache&&cache.maxYs||new Int16Array(8),n=SIDE*SIDE;
    for(var b=0;b<8;++b){if(!planes[b])planes[b]=new Float32Array(n);peaks[b]=0;minYs[b]=SIDE;maxYs[b]=-1;}
    var p0=planes[0],p1=planes[1],p2=planes[2],p3=planes[3],p4=planes[4],p5=planes[5],p6=planes[6],p7=planes[7];
    var m0=0,m1=0,m2=0,m3=0,m4=0,m5=0,m6=0,m7=0;
    for(var y=0,p=0,o=0;y<SIDE;++y){
      var r0=0,r1=0,r2=0,r3=0,r4=0,r5=0,r6=0,r7=0;
      for(var x=0;x<SIDE;++x,++p,o+=8){
        var v0=field[o],v1=field[o+1],v2=field[o+2],v3=field[o+3],v4=field[o+4],v5=field[o+5],v6=field[o+6],v7=field[o+7];
        p0[p]=v0;if(v0>m0)m0=v0;if(v0>0)r0=1;
        p1[p]=v1;if(v1>m1)m1=v1;if(v1>0)r1=1;
        p2[p]=v2;if(v2>m2)m2=v2;if(v2>0)r2=1;
        p3[p]=v3;if(v3>m3)m3=v3;if(v3>0)r3=1;
        p4[p]=v4;if(v4>m4)m4=v4;if(v4>0)r4=1;
        p5[p]=v5;if(v5>m5)m5=v5;if(v5>0)r5=1;
        p6[p]=v6;if(v6>m6)m6=v6;if(v6>0)r6=1;
        p7[p]=v7;if(v7>m7)m7=v7;if(v7>0)r7=1;
      }
      if(r0){if(y<minYs[0])minYs[0]=y;maxYs[0]=y;}if(r1){if(y<minYs[1])minYs[1]=y;maxYs[1]=y;}
      if(r2){if(y<minYs[2])minYs[2]=y;maxYs[2]=y;}if(r3){if(y<minYs[3])minYs[3]=y;maxYs[3]=y;}
      if(r4){if(y<minYs[4])minYs[4]=y;maxYs[4]=y;}if(r5){if(y<minYs[5])minYs[5]=y;maxYs[5]=y;}
      if(r6){if(y<minYs[6])minYs[6]=y;maxYs[6]=y;}if(r7){if(y<minYs[7])minYs[7]=y;maxYs[7]=y;}
    }
    peaks[0]=m0;peaks[1]=m1;peaks[2]=m2;peaks[3]=m3;peaks[4]=m4;peaks[5]=m5;peaks[6]=m6;peaks[7]=m7;
    return {field:field,versionKey:versionKey,planes:planes,peaks:peaks,minYs:minYs,maxYs:maxYs};
  }
  function bandCloudAlpha(bandPeak,scaleExposure){
    if(!(bandPeak>0)||!(scaleExposure>0))return 0;
    var ratio=bandPeak*scaleExposure/2.5257286443082556*2.5;
    return ratio>0?Math.min(1,Math.max(0,(Math.sqrt(Math.min(1,ratio))-.02)/.98)):0;
  }
  function traceBlockContours(planes,level,peaks,scaleExposure,minYs,maxYs){
    var shapes=[];if(!(level>0)||!planes)return shapes;
    var active=traceBlockContours.rows||(traceBlockContours.rows=new Uint8Array(SIDE));
    var scratchA=traceBlockContours.scratchA||(traceBlockContours.scratchA=new Float64Array(8192));
    var scratchB=traceBlockContours.scratchB||(traceBlockContours.scratchB=new Float64Array(8192));
    var loopX=traceBlockContours.loopX||(traceBlockContours.loopX=new Float64Array(4096));
    var loopY=traceBlockContours.loopY||(traceBlockContours.loopY=new Float64Array(4096));
    var edgeSlotA=traceBlockContours.edgeSlotA||(traceBlockContours.edgeSlotA=new Int32Array(131072).fill(-1));
    var edgeSlotB=traceBlockContours.edgeSlotB||(traceBlockContours.edgeSlotB=new Int32Array(131072).fill(-1));
    function smoothLoop(xs,ys,count,length){
      var step=1.75,total=Math.max(8,Math.round(length/step)),spacing=length/total;
      var needed=total*2,even=needed<=scratchA.length?scratchA:new Float64Array(needed),nextEven=needed<=scratchB.length?scratchB:new Float64Array(needed);
      var walked=0,atPoint=0,ax=xs[0],ay=ys[0],bx=xs[1],by=ys[1],dx=bx-ax,dy=by-ay,span=Math.sqrt(dx*dx+dy*dy);
      for(var s=0;s<total;++s){var want=s*spacing;while(walked+span<want&&atPoint<count-1){walked+=span;atPoint++;ax=xs[atPoint];ay=ys[atPoint];var nx=atPoint+1<count?atPoint+1:0;bx=xs[nx];by=ys[nx];dx=bx-ax;dy=by-ay;span=Math.sqrt(dx*dx+dy*dy);}var u=span>0?Math.min(1,(want-walked)/span):0;even[s*2]=ax+dx*u;even[s*2+1]=ay+dy*u;}
      var passes=Math.round(Math.max(2,Math.min(4,length/20))),last=(total-1)*2;
      for(var pass=0;pass<passes;++pass){
        nextEven[0]=(even[last]+2*even[0]+even[2])*.25;
        nextEven[1]=(even[last+1]+2*even[1]+even[3])*.25;
        for(var o=2;o<last;o+=2){
          nextEven[o]=(even[o-2]+2*even[o]+even[o+2])*.25;
          nextEven[o+1]=(even[o-1]+2*even[o+1]+even[o+3])*.25;
        }
        nextEven[last]=(even[last-2]+2*even[last]+even[0])*.25;
        nextEven[last+1]=(even[last-1]+2*even[last+1]+even[1])*.25;
        var swap=even;even=nextEven;nextEven=swap;
      }
      var points=new Float32Array(total*2);for(var s=0;s<total*2;++s)points[s]=even[s];return points;
    }
    for(var band=0;band<8;++band){
      var mass=planes[band];if(!mass)continue;
      var peak=peaks?peaks[band]:-1;
      if(peak<0){peak=0;for(var q=0;q<SIDE*SIDE;++q)if(mass[q]>peak)peak=mass[q];}
      if(!(peak>0))continue;
      var alpha=scaleExposure>0?bandCloudAlpha(peak,scaleExposure):1;
      if(!(alpha>0))continue;
      var effLevel=scaleExposure>0?Math.max(1e-12,Math.min(level,peak*.42)):level;
      if(peak<effLevel)continue;
      var scanY0=minYs?minYs[band]:0,scanY1=maxYs?maxYs[band]:SIDE-1;
      if(scanY1<scanY0)continue;
      var minY=SIDE,maxY=-1;
      for(var ry=scanY0;ry<=scanY1;++ry){
        var rBase=ry*SIDE,hit=0;
        for(var rx=0;rx<SIDE;++rx)if(mass[rBase+rx]>=effLevel){hit=1;break;}
        active[ry]=hit;if(hit){if(ry<minY)minY=ry;maxY=ry;}
      }
      if(maxY<0)continue;
      if(minY>0)active[minY-1]=0;if(maxY+1<SIDE)active[maxY+1]=0;
      var loopY0=Math.max(-1,minY-1),loopY1=Math.min(SIDE-1,maxY);
      var segK0=traceBlockContours.k0||(traceBlockContours.k0=new Int32Array(16384));
      var segK1=traceBlockContours.k1||(traceBlockContours.k1=new Int32Array(16384));
      var segX0=traceBlockContours.x0||(traceBlockContours.x0=new Float64Array(16384));
      var segY0=traceBlockContours.y0||(traceBlockContours.y0=new Float64Array(16384));
      var segX1=traceBlockContours.x1||(traceBlockContours.x1=new Float64Array(16384));
      var segY1=traceBlockContours.y1||(traceBlockContours.y1=new Float64Array(16384));
      var segCount=0;
      for(var y=loopY0;y<=loopY1;++y){
        var rTop=y>=0&&y<SIDE?active[y]:0,rBot=y+1>=0&&y+1<SIDE?active[y+1]:0;
        if(!rTop&&!rBot)continue;
        var rowTopOff=y>=0&&y<SIDE?y*SIDE:-1,rowBotOff=y+1>=0&&y+1<SIDE?(y+1)*SIDE:-1;
        var a=0,d=0;
        for(var x=-1;x<SIDE;++x){
          var b=rowTopOff>=0&&x+1<SIDE?mass[rowTopOff+x+1]:0;
          var c=rowBotOff>=0&&x+1<SIDE?mass[rowBotOff+x+1]:0;
          var ha=a>=effLevel,hb=b>=effLevel,hc=c>=effLevel,hd=d>=effLevel;
          if(ha!==hb||hb!==hc||hc!==hd){
            var ek0=0,ex0=0,ey0=0,ek1=0,ex1=0,ey1=0,ek2=0,ex2=0,ey2=0,ek3=0,ex3=0,ey3=0,n=0;
            if(ha!==hb){ek0=((y+2)*256+(x+2))*2;ex0=x+(effLevel-a)/(b-a);ey0=y;n++;}
            if(hb!==hc){var tk=((y+2)*256+(x+3))*2+1,tx=x+1,ty=y+(effLevel-b)/(c-b);if(n++){ek1=tk;ex1=tx;ey1=ty;}else{ek0=tk;ex0=tx;ey0=ty;}}
            if(hc!==hd){var bk=((y+3)*256+(x+2))*2,bx=x+(effLevel-d)/(c-d),by=y+1;if(n===0){ek0=bk;ex0=bx;ey0=by;}else if(n===1){ek1=bk;ex1=bx;ey1=by;}else{ek2=bk;ex2=bx;ey2=by;}n++;}
            if(hd!==ha){var lk=((y+2)*256+(x+2))*2+1,lx=x,ly=y+(effLevel-a)/(d-a);if(n===1){ek1=lk;ex1=lx;ey1=ly;}else{ek3=lk;ex3=lx;ey3=ly;}n++;}
            if(n===2&&segCount<16384){segK0[segCount]=ek0;segX0[segCount]=ex0;segY0[segCount]=ey0;segK1[segCount]=ek1;segX1[segCount]=ex1;segY1[segCount]=ey1;segCount++;}
            else if(n===4&&segCount+1<16384){
              var center=(a+b+c+d)*.25;
              if(ha===(center>=effLevel)){
                segK0[segCount]=ek0;segX0[segCount]=ex0;segY0[segCount]=ey0;segK1[segCount]=ek1;segX1[segCount]=ex1;segY1[segCount]=ey1;segCount++;
                segK0[segCount]=ek2;segX0[segCount]=ex2;segY0[segCount]=ey2;segK1[segCount]=ek3;segX1[segCount]=ex3;segY1[segCount]=ey3;segCount++;
              }else{
                segK0[segCount]=ek0;segX0[segCount]=ex0;segY0[segCount]=ey0;segK1[segCount]=ek3;segX1[segCount]=ex3;segY1[segCount]=ey3;segCount++;
                segK0[segCount]=ek1;segX0[segCount]=ex1;segY0[segCount]=ey1;segK1[segCount]=ek2;segX1[segCount]=ex2;segY1[segCount]=ey2;segCount++;
              }
            }
          }
          a=b;d=c;
        }
      }
      if(!segCount)continue;
      var used=traceBlockContours.used&&traceBlockContours.used.length>=segCount?traceBlockContours.used:(traceBlockContours.used=new Uint8Array(Math.max(1024,segCount)));
      for(var si=0;si<segCount;++si){
        used[si]=0;
        var ka=segK0[si],kb=segK1[si];
        if(edgeSlotA[ka]<0)edgeSlotA[ka]=si;else edgeSlotB[ka]=si;
        if(edgeSlotA[kb]<0)edgeSlotA[kb]=si;else edgeSlotB[kb]=si;
      }
      for(var i=0;i<segCount;++i){
        if(used[i])continue;used[i]=1;
        var startKey=segK0[i],tailKey=segK1[i],closed=false;
        var px=segX1[i],py=segY1[i],dx0=segX0[i]-px,dy0=segY0[i]-py,length=Math.sqrt(dx0*dx0+dy0*dy0);
        loopX[0]=segX0[i];loopY[0]=segY0[i];loopX[1]=px;loopY[1]=py;var pCount=2;
        for(;;){
          var ca=edgeSlotA[tailKey],cb=edgeSlotB[tailKey],next=ca>=0&&!used[ca]?ca:(cb>=0&&!used[cb]?cb:-1);
          if(next<0){closed=tailKey===startKey;break;}
          used[next]=1;
          var fx,fy;
          if(segK0[next]===tailKey){tailKey=segK1[next];fx=segX1[next];fy=segY1[next];}
          else{tailKey=segK0[next];fx=segX0[next];fy=segY0[next];}
          var ddx=fx-px,ddy=fy-py;length+=Math.sqrt(ddx*ddx+ddy*ddy);
          if(pCount>=loopX.length){var growX=new Float64Array(loopX.length*2),growY=new Float64Array(loopY.length*2);growX.set(loopX);growY.set(loopY);loopX=traceBlockContours.loopX=growX;loopY=traceBlockContours.loopY=growY;}
          loopX[pCount]=fx;loopY[pCount]=fy;pCount++;px=fx;py=fy;
        }
        if(closed&&pCount>=4){pCount--;shapes.push({band:band,alpha:alpha,closed:true,points:smoothLoop(loopX,loopY,pCount,length)});}
        else if(pCount>=3){var flat=new Float32Array(pCount*2);for(var pi=0;pi<pCount;++pi){flat[pi*2]=loopX[pi];flat[pi*2+1]=loopY[pi];}shapes.push({band:band,alpha:alpha,closed:true,points:flat});}
      }
      for(var si=0;si<segCount;++si){var ka=segK0[si],kb=segK1[si];edgeSlotA[ka]=-1;edgeSlotB[ka]=-1;edgeSlotA[kb]=-1;edgeSlotB[kb]=-1;}
    }
    return shapes;
  }
  function blockContourLevel(scale,exposure){return Math.pow(10,4.8*(.73-1))/(Math.max(scale,1e-12)*(exposure||1));}
  function traceOwnedBlocks(group){
    var fScale=(group.displayLazy?group.displayFieldScale:1)*(group.workerLazyDecay?(group.workerFieldScale||1):1);
    return group.fields.map(function(field,projection){if(!field||!field.length||group.projectionOnly!=null&&group.projectionOnly!==projection||group.rasterProjectionOnly!=null&&group.rasterProjectionOnly!==projection)return null;var scale=fScale*(group.cloudPresentationGain||1),exposure=group.exposures[projection]||1,scaleExposure=Math.max(1e-12,scale*exposure),level=blockContourLevel(scale,exposure),vKey=group.displayLazy?-1:group.imageVersion,extracted=extractBandPlanes(field,group._bandCache&&(group._bandCache[projection])||(group._bandCache=group._bandCache||[],null),vKey);group._bandCache[projection]=extracted;return {level:level,scaleExposure:scaleExposure,traceScale:scale,shownScale:fScale,shapes:traceBlockContours(extracted.planes,level,extracted.peaks,scaleExposure,extracted.minYs,extracted.maxYs)};});
  }
  function gpuHalfLuts() {
    if (gpuHalfLuts._luts) return gpuHalfLuts._luts;
    // 8-bit UNORM [0..255] representing [0.0..2.0] (scaled *2.0 in GPU_BLUR_FS),
    // halving texSubImage2D cross-process IPC bytes while blur FBOs remain 16F.
    var cloud = new Uint8Array(4097), contour = new Uint8Array(4097);
    for (var k = 0; k <= 4096; ++k) {
      var t = k / 4096;
      cloud[k] = Math.min(255, Math.round(t * 255));
      contour[k] = Math.min(255, Math.round(t * t * (3 - 2 * t) * 255));
    }
    return (gpuHalfLuts._luts = { cloud: cloud, contour: contour });
  }
  function packOwnedGpuCloud(group, freeCloudBufs, gpuSide) {
    var dstSide = (gpuSide === 96 || gpuSide === 64) ? gpuSide : SIDE;
    var needBytes = dstSide * dstSide * 4;
    var luts = gpuHalfLuts(), lut = luts.cloud;
    var peaks = group._gpuPeaks || (group._gpuPeaks = new Float64Array(8));
    var invEff = group._gpuInvEff || (group._gpuInvEff = new Float32Array(8));
    group.densityPeaks = group.densityPeaks || [0, 0];
    group.rawDensityPeaks = group.rawDensityPeaks || [0, 0];
    var fScale = (group.displayLazy ? group.displayFieldScale : 1) * (group.workerLazyDecay ? (group.workerFieldScale || 1) : 1);
    var fields = group.fields;
    var nFields = fields ? fields.length : 0;
    var result = group._gpuCloudResult;
    if (!result || result.length !== nFields) result = group._gpuCloudResult = new Array(nFields);
    var slices = group._gpuCloudSlices;
    if (!slices || slices.length !== nFields) slices = group._gpuCloudSlices = new Array(nFields);
    var alphasPool = group._gpuCloudAlphas;
    if (!alphasPool || alphasPool.length !== nFields) alphasPool = group._gpuCloudAlphas = new Array(nFields);
    var tex0Pool = group._gpuCloudTex0;
    if (!tex0Pool || tex0Pool.length !== nFields) tex0Pool = group._gpuCloudTex0 = new Array(nFields);
    var tex1Pool = group._gpuCloudTex1;
    if (!tex1Pool || tex1Pool.length !== nFields) tex1Pool = group._gpuCloudTex1 = new Array(nFields);
    for (var projection = 0; projection < nFields; ++projection) {
      var field = fields[projection];
      if (!field || !field.length || group.projectionOnly != null && group.projectionOnly !== projection || group.rasterProjectionOnly != null && group.rasterProjectionOnly !== projection) {
        result[projection] = null;
        continue;
      }
      var srcSide = (field.length === dstSide * dstSide * BANDS) ? dstSide : SIDE;
      var step = (srcSide / dstSide) | 0;
      var areaScale = srcSide < SIDE ? (SIDE / srcSide) * (SIDE / srcSide) : 1;
      var scale = fScale * (group.cloudPresentationGain || 1), exposure = group.exposures[projection] || 1;
      var scaleExposure = Math.max(1e-12, scale * exposure), level = blockContourLevel(scale, exposure);
      var m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0;
      var minY = srcSide, maxY = -1, minX = srcSide, maxX = -1;
      var maxScanY = projection === 1 ? frontMaxScanY(srcSide) : srcSide - 1;
      for (var y = 0, o = 0; y <= maxScanY; ++y) {
        var rowMinX = srcSide, rowMaxX = -1;
        for (var x = 0; x < srcSide; ++x, o += 8) {
          var v0 = field[o], v1 = field[o + 1], v2 = field[o + 2], v3 = field[o + 3];
          var v4 = field[o + 4], v5 = field[o + 5], v6 = field[o + 6], v7 = field[o + 7];
          if ((v0 + v1 + v2 + v3 + v4 + v5 + v6 + v7) <= 0) continue;
          if (x < rowMinX) rowMinX = x; rowMaxX = x;
          if (v0 > m0) m0 = v0; if (v1 > m1) m1 = v1; if (v2 > m2) m2 = v2; if (v3 > m3) m3 = v3;
          if (v4 > m4) m4 = v4; if (v5 > m5) m5 = v5; if (v6 > m6) m6 = v6; if (v7 > m7) m7 = v7;
        }
        if (rowMaxX >= 0) { if (y < minY) minY = y; maxY = y; if (rowMinX < minX) minX = rowMinX; if (rowMaxX > maxX) maxX = rowMaxX; }
      }
      peaks[0] = m0; peaks[1] = m1; peaks[2] = m2; peaks[3] = m3;
      peaks[4] = m4; peaks[5] = m5; peaks[6] = m6; peaks[7] = m7;
      var bMax = 0; for (var bk = 0; bk < 8; ++bk) if (peaks[bk] > bMax) bMax = peaks[bk];
      var normPeak = bMax / areaScale;
      group.rawDensityPeaks[projection] = normPeak;
      group.densityPeaks[projection] = normPeak * fScale;
      var bandAlphas = alphasPool[projection] || (alphasPool[projection] = new Float32Array(8));
      bandAlphas.fill(0);
      var anyActive = false;
      invEff.fill(0);
      if (maxY >= 0 && level > 0) {
        for (var b = 0; b < 8; ++b) {
          var pk = peaks[b]; if (!(pk > 0)) continue;
          var ba = scaleExposure > 0 ? bandCloudAlpha(pk, scaleExposure) : 1; if (!(ba > 0)) continue;
          var eff = scaleExposure > 0 ? Math.max(1e-12, Math.min(level, pk * .42)) : level;
          if (pk < eff) continue;
          bandAlphas[b] = ba; invEff[b] = 2048 / eff; anyActive = true;
        }
      }
      var slotRes = slices[projection] || (slices[projection] = {
        hasCloud: false, texSide: dstSide, tex0: null, tex1: null,
        hasLow: false, hasHigh: false, minY: 0, maxY: -1,
        bandAlphas: bandAlphas, packRev: 0, _ownedBuffer: false
      });
      if (!anyActive) {
        slotRes.hasCloud = false; slotRes.texSide = dstSide;
        slotRes.tex0 = null; slotRes.tex1 = null;
        slotRes.hasLow = false; slotRes.hasHigh = false;
        slotRes.minY = 0; slotRes.maxY = -1;
        slotRes.bandAlphas = bandAlphas;
        slotRes.packRev = (slotRes.packRev || 0) + 1;
        slotRes._ownedBuffer = false;
        result[projection] = slotRes;
        continue;
      }
      var hasLow = !!(bandAlphas[0] > 0 || bandAlphas[1] > 0 || bandAlphas[2] > 0 || bandAlphas[3] > 0);
      var hasHigh = !!(bandAlphas[4] > 0 || bandAlphas[5] > 0 || bandAlphas[6] > 0 || bandAlphas[7] > 0);
      var dstMaxValidY = projection === 1 ? frontMaxScanY(dstSide) : dstSide - 1;
      var zeroEnd = (dstMaxValidY + 1) * dstSide * 4;
      var tex0 = null, tex1 = null;
      if (freeCloudBufs) {
        var buf0 = null, buf1 = null;
        if (hasLow) while (freeCloudBufs.length && !buf0) { var c0 = freeCloudBufs.pop(); if (c0 && c0.byteLength === needBytes) buf0 = c0; }
        if (hasHigh) while (freeCloudBufs.length && !buf1) { var c1 = freeCloudBufs.pop(); if (c1 && c1.byteLength === needBytes) buf1 = c1; }
        if (hasLow) {
          if (buf0) {
            tex0 = (buf0._u8 && buf0._u8.buffer === buf0 && buf0._u8.byteLength === needBytes) ? buf0._u8 : (buf0._u8 = new Uint8Array(buf0));
            tex0.fill(0, 0, zeroEnd);
          } else {
            tex0 = new Uint8Array(needBytes);
          }
        }
        if (hasHigh) {
          if (buf1) {
            tex1 = (buf1._u8 && buf1._u8.buffer === buf1 && buf1._u8.byteLength === needBytes) ? buf1._u8 : (buf1._u8 = new Uint8Array(buf1));
            tex1.fill(0, 0, zeroEnd);
          } else {
            tex1 = new Uint8Array(needBytes);
          }
        }
      } else {
        if (hasLow) {
          var cached0 = tex0Pool[projection];
          if (cached0 && cached0.byteLength === needBytes) { tex0 = cached0; tex0.fill(0, 0, zeroEnd); }
          else { tex0 = tex0Pool[projection] = new Uint8Array(needBytes); }
        }
        if (hasHigh) {
          var cached1 = tex1Pool[projection];
          if (cached1 && cached1.byteLength === needBytes) { tex1 = cached1; tex1.fill(0, 0, zeroEnd); }
          else { tex1 = tex1Pool[projection] = new Uint8Array(needBytes); }
        }
      }
      var i0 = invEff[0], i1 = invEff[1], i2 = invEff[2], i3 = invEff[3];
      var i4 = invEff[4], i5 = invEff[5], i6 = invEff[6], i7 = invEff[7];
      var outMinY = dstSide, outMaxY = -1;
      if (step === 1) {
        outMinY = minY; outMaxY = Math.min(dstMaxValidY, maxY);
        for (var py = minY; py <= outMaxY; ++py) {
          var rowBase = py * srcSide;
          for (var px = minX; px <= maxX; ++px) {
            var p = rowBase + px, bo = p * 8, q = p * 4;
            var u0 = field[bo], u1 = field[bo + 1], u2 = field[bo + 2], u3 = field[bo + 3];
            var u4 = field[bo + 4], u5 = field[bo + 5], u6 = field[bo + 6], u7 = field[bo + 7];
            if ((u0 + u1 + u2 + u3 + u4 + u5 + u6 + u7) <= 0) continue;
            if (tex0) {
              if (u0 > 0 && i0 > 0) { var s0 = u0 * i0; tex0[q]     = lut[s0 >= 4096 ? 4096 : (s0 + .5) | 0]; }
              if (u1 > 0 && i1 > 0) { var s1 = u1 * i1; tex0[q + 1] = lut[s1 >= 4096 ? 4096 : (s1 + .5) | 0]; }
              if (u2 > 0 && i2 > 0) { var s2 = u2 * i2; tex0[q + 2] = lut[s2 >= 4096 ? 4096 : (s2 + .5) | 0]; }
              if (u3 > 0 && i3 > 0) { var s3 = u3 * i3; tex0[q + 3] = lut[s3 >= 4096 ? 4096 : (s3 + .5) | 0]; }
            }
            if (tex1) {
              if (u4 > 0 && i4 > 0) { var s4 = u4 * i4; tex1[q]     = lut[s4 >= 4096 ? 4096 : (s4 + .5) | 0]; }
              if (u5 > 0 && i5 > 0) { var s5 = u5 * i5; tex1[q + 1] = lut[s5 >= 4096 ? 4096 : (s5 + .5) | 0]; }
              if (u6 > 0 && i6 > 0) { var s6 = u6 * i6; tex1[q + 2] = lut[s6 >= 4096 ? 4096 : (s6 + .5) | 0]; }
              if (u7 > 0 && i7 > 0) { var s7 = u7 * i7; tex1[q + 3] = lut[s7 >= 4096 ? 4096 : (s7 + .5) | 0]; }
            }
          }
        }
      } else if (step === 2) {
        var dMinY2 = minY >> 1, dMaxY2 = Math.min(dstMaxValidY, maxY >> 1), dMinX2 = minX >> 1, dMaxX2 = maxX >> 1, rowStride = SIDE * 8;
        outMinY = dMinY2; outMaxY = dMaxY2;
        for (var dy2 = dMinY2; dy2 <= dMaxY2; ++dy2) {
          var sRow0 = (dy2 << 1) * rowStride, sRow1 = sRow0 + rowStride, dstRow2 = dy2 * dstSide;
          for (var dx2 = dMinX2; dx2 <= dMaxX2; ++dx2) {
            var sxOff = dx2 << 4, o00 = sRow0 + sxOff, o01 = o00 + 8, o10 = sRow1 + sxOff, o11 = o10 + 8;
            var a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0, a6 = 0, a7 = 0;
            for (var ci = 0; ci < 4; ++ci) {
              var sOff2 = ci === 0 ? o00 : ci === 1 ? o01 : ci === 2 ? o10 : o11;
              var f0 = field[sOff2], f1 = field[sOff2 + 1], f2 = field[sOff2 + 2], f3 = field[sOff2 + 3];
              var f4 = field[sOff2 + 4], f5 = field[sOff2 + 5], f6 = field[sOff2 + 6], f7 = field[sOff2 + 7];
              if ((f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7) <= 0) continue;
              if (f0 > 0 && i0 > 0) { var c0 = f0 * i0; a0 += c0 >= 4096 ? 4096 : c0; }
              if (f1 > 0 && i1 > 0) { var c1 = f1 * i1; a1 += c1 >= 4096 ? 4096 : c1; }
              if (f2 > 0 && i2 > 0) { var c2 = f2 * i2; a2 += c2 >= 4096 ? 4096 : c2; }
              if (f3 > 0 && i3 > 0) { var c3 = f3 * i3; a3 += c3 >= 4096 ? 4096 : c3; }
              if (f4 > 0 && i4 > 0) { var c4 = f4 * i4; a4 += c4 >= 4096 ? 4096 : c4; }
              if (f5 > 0 && i5 > 0) { var c5 = f5 * i5; a5 += c5 >= 4096 ? 4096 : c5; }
              if (f6 > 0 && i6 > 0) { var c6 = f6 * i6; a6 += c6 >= 4096 ? 4096 : c6; }
              if (f7 > 0 && i7 > 0) { var c7 = f7 * i7; a7 += c7 >= 4096 ? 4096 : c7; }
            }
            if ((a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7) <= 0) continue;
            var dq2 = (dstRow2 + dx2) * 4;
            if (tex0) {
              if (a0 > 0) { var t0 = a0 * .25; tex0[dq2]     = lut[t0 >= 4096 ? 4096 : (t0 + .5) | 0]; }
              if (a1 > 0) { var t1 = a1 * .25; tex0[dq2 + 1] = lut[t1 >= 4096 ? 4096 : (t1 + .5) | 0]; }
              if (a2 > 0) { var t2 = a2 * .25; tex0[dq2 + 2] = lut[t2 >= 4096 ? 4096 : (t2 + .5) | 0]; }
              if (a3 > 0) { var t3 = a3 * .25; tex0[dq2 + 3] = lut[t3 >= 4096 ? 4096 : (t3 + .5) | 0]; }
            }
            if (tex1) {
              if (a4 > 0) { var t4 = a4 * .25; tex1[dq2]     = lut[t4 >= 4096 ? 4096 : (t4 + .5) | 0]; }
              if (a5 > 0) { var t5 = a5 * .25; tex1[dq2 + 1] = lut[t5 >= 4096 ? 4096 : (t5 + .5) | 0]; }
              if (a6 > 0) { var t6 = a6 * .25; tex1[dq2 + 2] = lut[t6 >= 4096 ? 4096 : (t6 + .5) | 0]; }
              if (a7 > 0) { var t7 = a7 * .25; tex1[dq2 + 3] = lut[t7 >= 4096 ? 4096 : (t7 + .5) | 0]; }
            }
          }
        }
      } else {
        var invArea = 1 / (step * step);
        var dMinY = (minY / step) | 0, dMaxY = Math.min(dstMaxValidY, (maxY / step) | 0);
        var dMinX = (minX / step) | 0, dMaxX = (maxX / step) | 0;
        outMinY = dMinY; outMaxY = dMaxY;
        // Clamped-first MBO downsampling: clamp each 192 sub-sample to [0, 4096]
        // before averaging so bright spikes never bloat coarse blocks and thin
        // clouds retain matching silhouette coverage across 96 and 64 grids.
        for (var dy = dMinY; dy <= dMaxY; ++dy) {
          var sy0 = dy * step, dstRow = dy * dstSide;
          for (var dx = dMinX; dx <= dMaxX; ++dx) {
            var sx0 = dx * step;
            var a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0, a6 = 0, a7 = 0;
            for (var ky = 0; ky < step; ++ky) {
              var sOff = ((sy0 + ky) * SIDE + sx0) * 8;
              for (var kx = 0; kx < step; ++kx, sOff += 8) {
                var f0 = field[sOff], f1 = field[sOff + 1], f2 = field[sOff + 2], f3 = field[sOff + 3];
                var f4 = field[sOff + 4], f5 = field[sOff + 5], f6 = field[sOff + 6], f7 = field[sOff + 7];
                if ((f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7) <= 0) continue;
                if (f0 > 0 && i0 > 0) { var c0 = f0 * i0; a0 += c0 >= 4096 ? 4096 : c0; }
                if (f1 > 0 && i1 > 0) { var c1 = f1 * i1; a1 += c1 >= 4096 ? 4096 : c1; }
                if (f2 > 0 && i2 > 0) { var c2 = f2 * i2; a2 += c2 >= 4096 ? 4096 : c2; }
                if (f3 > 0 && i3 > 0) { var c3 = f3 * i3; a3 += c3 >= 4096 ? 4096 : c3; }
                if (f4 > 0 && i4 > 0) { var c4 = f4 * i4; a4 += c4 >= 4096 ? 4096 : c4; }
                if (f5 > 0 && i5 > 0) { var c5 = f5 * i5; a5 += c5 >= 4096 ? 4096 : c5; }
                if (f6 > 0 && i6 > 0) { var c6 = f6 * i6; a6 += c6 >= 4096 ? 4096 : c6; }
                if (f7 > 0 && i7 > 0) { var c7 = f7 * i7; a7 += c7 >= 4096 ? 4096 : c7; }
              }
            }
            if ((a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7) <= 0) continue;
            var dq = (dstRow + dx) * 4;
            if (tex0) {
              if (a0 > 0) { var t0 = a0 * invArea; tex0[dq]     = lut[t0 >= 4096 ? 4096 : (t0 + .5) | 0]; }
              if (a1 > 0) { var t1 = a1 * invArea; tex0[dq + 1] = lut[t1 >= 4096 ? 4096 : (t1 + .5) | 0]; }
              if (a2 > 0) { var t2 = a2 * invArea; tex0[dq + 2] = lut[t2 >= 4096 ? 4096 : (t2 + .5) | 0]; }
              if (a3 > 0) { var t3 = a3 * invArea; tex0[dq + 3] = lut[t3 >= 4096 ? 4096 : (t3 + .5) | 0]; }
            }
            if (tex1) {
              if (a4 > 0) { var t4 = a4 * invArea; tex1[dq]     = lut[t4 >= 4096 ? 4096 : (t4 + .5) | 0]; }
              if (a5 > 0) { var t5 = a5 * invArea; tex1[dq + 1] = lut[t5 >= 4096 ? 4096 : (t5 + .5) | 0]; }
              if (a6 > 0) { var t6 = a6 * invArea; tex1[dq + 2] = lut[t6 >= 4096 ? 4096 : (t6 + .5) | 0]; }
              if (a7 > 0) { var t7 = a7 * invArea; tex1[dq + 3] = lut[t7 >= 4096 ? 4096 : (t7 + .5) | 0]; }
            }
          }
        }
      }
      slotRes.hasCloud = true;
      slotRes.texSide = dstSide;
      slotRes.tex0 = tex0;
      slotRes.tex1 = tex1;
      slotRes.hasLow = hasLow;
      slotRes.hasHigh = hasHigh;
      slotRes.minY = outMinY;
      slotRes.maxY = outMaxY;
      slotRes.bandAlphas = bandAlphas;
      slotRes.packRev = (slotRes.packRev || 0) + 1;
      slotRes._ownedBuffer = !freeCloudBufs;
      result[projection] = slotRes;
    }
    return result;
  }
  function packOwnedGpuContour(group, freeContourBufs, gpuSide, skipPack) {
    if (!outlineShown(group.config) || !group.contourEnergy || !group.contourFields) return null;
    var dstSide = (gpuSide === 96 || gpuSide === 64) ? gpuSide : SIDE;
    var needBytes = dstSide * dstSide;
    var lut = gpuHalfLuts().contour;
    return group.contourFields.map(function (cf, projection) {
      if (!cf || !cf.length || group.projectionOnly != null && group.projectionOnly !== projection || group.rasterProjectionOnly != null && group.rasterProjectionOnly !== projection) return null;
      var srcSide = (cf.length === dstSide * dstSide) ? dstSide : SIDE;
      var step = (srcSide / dstSide) | 0;
      var cPeak = 0, cMass = 0, minY = srcSide, maxY = -1, minX = srcSide, maxX = -1;
      var maxScanY = projection === 1 ? frontMaxScanY(srcSide) : srcSide - 1;
      for (var y = 0, p = 0; y <= maxScanY; ++y) {
        var rowMinX = srcSide, rowMaxX = -1;
        for (var x = 0; x < srcSide; ++x, ++p) {
          var v = cf[p];
          if (v > 0) {
            cMass += v; if (v > cPeak) cPeak = v;
            if (x < rowMinX) rowMinX = x; rowMaxX = x;
          }
        }
        if (rowMaxX >= 0) { if (y < minY) minY = y; maxY = y; if (rowMinX < minX) minX = rowMinX; if (rowMaxX > maxX) maxX = rowMaxX; }
      }
      var cExp = (group.contourExposures && group.contourExposures[projection]) || 8;
      var occupancy = Math.min(1, cMass), boundary = 0.1487829295872505;
      var cLevel = Math.max((cPeak * boundary) / Math.max(1e-9, occupancy), 0.06 / Math.max(1e-9, cExp));
      var cAlphaRaw = 0.48 * (-Math.expm1(-cPeak * cExp));
      var cOpacity = cAlphaRaw >= .01 && cPeak > cLevel ? Math.min(1, cAlphaRaw / .48) : 0;
      if (!(cOpacity > 0) || maxY < 0) return { hasContour: false, texSide: dstSide, tex: null, opacity: 0, fieldPeak: cPeak, exposure: cExp };
      if (skipPack) return { hasContour: true, reuseContour: true, texSide: dstSide, tex: null, opacity: cOpacity, fieldPeak: cPeak, exposure: cExp };
      var dstMaxValidY = projection === 1 ? frontMaxScanY(dstSide) : dstSide - 1;
      var zeroEnd = (dstMaxValidY + 1) * dstSide;
      var buf = null;
      if (freeContourBufs) {
        while (freeContourBufs.length && !buf) { var cb = freeContourBufs.pop(); if (cb && cb.byteLength === needBytes) buf = cb; }
      }
      var cTex = buf ? new Uint8Array(buf) : new Uint8Array(needBytes);
      if (buf) cTex.fill(0, 0, zeroEnd);
      var invC = 2048 / cLevel;
      var outMinY = dstSide, outMaxY = -1;
      if (step === 1) {
        outMinY = minY; outMaxY = Math.min(dstMaxValidY, maxY);
        for (var py = minY; py <= outMaxY; ++py) {
          var rowBase = py * srcSide;
          for (var px = minX; px <= maxX; ++px) {
            var idx = rowBase + px, cv = cf[idx];
            if (cv > 0) { var sc = cv * invC; cTex[idx] = lut[sc >= 4096 ? 4096 : (sc + .5) | 0]; }
          }
        }
      } else if (step === 2) {
        var dMinY2 = minY >> 1, dMaxY2 = Math.min(dstMaxValidY, maxY >> 1), dMinX2 = minX >> 1, dMaxX2 = maxX >> 1;
        outMinY = dMinY2; outMaxY = dMaxY2;
        for (var dy2 = dMinY2; dy2 <= dMaxY2; ++dy2) {
          var syOff = (dy2 << 1) * SIDE, dstRow2 = dy2 * dstSide;
          for (var dx2 = dMinX2; dx2 <= dMaxX2; ++dx2) {
            var p00 = syOff + (dx2 << 1);
            var v00 = cf[p00], v01 = cf[p00 + 1], v10 = cf[p00 + SIDE], v11 = cf[p00 + SIDE + 1];
            if (v00 === 0 && v01 === 0 && v10 === 0 && v11 === 0) continue;
            var s00 = v00 > 0 ? Math.min(4096, v00 * invC) : 0;
            var s01 = v01 > 0 ? Math.min(4096, v01 * invC) : 0;
            var s10 = v10 > 0 ? Math.min(4096, v10 * invC) : 0;
            var s11 = v11 > 0 ? Math.min(4096, v11 * invC) : 0;
            var mx2 = s00 > s01 ? s00 : s01;
            if (s10 > mx2) mx2 = s10;
            if (s11 > mx2) mx2 = s11;
            if (mx2 > 0) {
              var dsc2 = (s00 + s01 + s10 + s11) * .1375 + mx2 * .45;
              cTex[dstRow2 + dx2] = lut[dsc2 >= 4096 ? 4096 : (dsc2 + .5) | 0];
            }
          }
        }
      } else {
        var invCArea = 1 / (step * step);
        var maxBlend = step === 2 ? .45 : .60, meanBlend = 1 - maxBlend;
        var dMinY = (minY / step) | 0, dMaxY = Math.min(dstMaxValidY, (maxY / step) | 0);
        var dMinX = (minX / step) | 0, dMaxX = (maxX / step) | 0;
        outMinY = dMinY; outMaxY = dMaxY;
        for (var dy = dMinY; dy <= dMaxY; ++dy) {
          var sy0 = dy * step, dstRow = dy * dstSide;
          for (var dx = dMinX; dx <= dMaxX; ++dx) {
            var sx0 = dx * step, sum = 0, mx = 0;
            for (var ky = 0; ky < step; ++ky) {
              var sOff = (sy0 + ky) * SIDE + sx0;
              for (var kx = 0; kx < step; ++kx) {
                var cv2 = cf[sOff + kx];
                if (cv2 > 0) {
                  var sc2 = cv2 * invC;
                  if (sc2 > 4096) sc2 = 4096;
                  sum += sc2;
                  if (sc2 > mx) mx = sc2;
                }
              }
            }
            if (mx > 0) {
              var dsc = sum * invCArea * meanBlend + mx * maxBlend;
              cTex[dstRow + dx] = lut[dsc >= 4096 ? 4096 : (dsc + .5) | 0];
            }
          }
        }
      }
      return { hasContour: true, texSide: dstSide, tex: cTex, minY: outMinY, maxY: outMaxY, opacity: cOpacity, fieldPeak: cPeak, exposure: cExp };
    });
  }
  function gpuCloudWorkerMain() {
    var vectorCache=[],info={api:'cpu-vector-worker-v1',uniqueTiles:7,displayDensity:'Float32 display sum; Float64 circular-splat field sum owns exposure',particleStyle:'energy-normalized circular analysis samples',grain:'none',frames:0,uploads:0};
    self.onmessage=function(event){var job=event.data,started=performance.now();
      try{if(!Array.isArray(job.jobs)||job.jobs.length<2||job.jobs.length>7)throw new Error('Invalid cloud group');
        job.jobs.forEach(function(j){if(j.field){if(j.field.length!==SIDE*SIDE*8)throw new Error('Invalid field plane');info.uploads++;}if(j.fine){if(j.fine.length!==RASTER_SIDE*RASTER_SIDE)throw new Error('Invalid density plane');info.uploads++;}});
        var vectors=job.jobs.map(function(j,index){var cached=vectorCache[index],scaleExp=Math.max(1e-12,j.scale*(j.exposure||1)),level=Math.pow(10,4.8*(.73-1))/scaleExp;if(!j.field&&cached&&cached.level===level)return {shapes:cached.shapes};var extracted=j.field?extractBandPlanes(j.field,null,(cached&&cached.ver||0)+1):cached&&cached.extracted;var shapes=extracted?traceBlockContours(extracted.planes,level,extracted.peaks,scaleExp,extracted.minYs,extracted.maxYs):[];vectorCache[index]={extracted:extracted,ver:extracted?extracted.versionKey:0,level:level,shapes:shapes};return {shapes:shapes};});info.uniqueTiles=job.jobs.length;info.frames++;self.postMessage({id:job.id,vectors:vectors,info:info,workMs:performance.now()-started});
      }catch(error){self.postMessage({id:job.id,error:String(error&&error.stack||error)});}
    };
  }
  function closeGpuCloudPool(s){var p=s.gpuCloudPool;if(!p)return;s.gpuCloudPool=null;p.closed=true;p.worker.terminate();window.URL.revokeObjectURL(p.url);if(p.pending){var n=p.pending;p.pending=null;window.clearTimeout(n.timer);var e=new Error('GPU cloud disposed');e.cloudCancelled=true;n.reject(e);}}
  function drawCloud(ctx,image,x,y,size){if(image.bitmap&&image.rect){var r=image.rect;ctx.drawImage(image.bitmap,r[0],r[1],r[2],r[3],x,y,size,size);}else ctx.drawImage(image,x,y,size,size);}
  // Group all loops of each frequency band into one compound subpath and fill
  // with even-odd winding so surround annular rings keep their center hollow.
  function paintBlockContours(ctx,shapes,lut,originX,originY,pixel,fillStyles){
    if(!shapes||!shapes.length||(!lut&&!fillStyles))return;
    var prevAlpha=ctx.globalAlpha;
    for(var band=0;band<8;++band){
      var hasBand=false,bandAlpha=1;
      for(var si=0;si<shapes.length;++si)if(shapes[si].band===band){hasBand=true;if(shapes[si].alpha!==undefined)bandAlpha=shapes[si].alpha;break;}
      if(!hasBand||!(bandAlpha>0))continue;
      ctx.beginPath();
      for(var si=0;si<shapes.length;++si){
        var shape=shapes[si];if(shape.band!==band)continue;
        var points=shape.points,isFlat=points instanceof Float32Array,count=isFlat?(points.length>>1):points.length;if(count<3)continue;
        if(isFlat){
          if(!shape.closed||!ctx.quadraticCurveTo){
            for(var i=0;i<count;++i){var px=originX+points[i*2]*pixel,py=originY+points[i*2+1]*pixel;if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}
            ctx.closePath();
          }else{
            var lx=points[(count-1)*2],ly=points[(count-1)*2+1],fx=points[0],fy=points[1];
            ctx.moveTo(originX+(lx+fx)*.5*pixel,originY+(ly+fy)*.5*pixel);
            for(var i=0;i<count;++i){var px=points[i*2],py=points[i*2+1],ni=i+1<count?(i+1)*2:0,qx=points[ni],qy=points[ni+1];ctx.quadraticCurveTo(originX+px*pixel,originY+py*pixel,originX+(px+qx)*.5*pixel,originY+(py+qy)*.5*pixel);}
            ctx.closePath();
          }
        }else if(!shape.closed||!ctx.quadraticCurveTo){
          for(var i=0;i<count;++i){var p=points[i],px=originX+p[0]*pixel,py=originY+p[1]*pixel;if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}
          ctx.closePath();
        }else{
          var last=points[count-1],first=points[0];
          ctx.moveTo(originX+(last[0]+first[0])*.5*pixel,originY+(last[1]+first[1])*.5*pixel);
          for(var i=0;i<count;++i){var p=points[i],q=points[(i+1)%count];ctx.quadraticCurveTo(originX+p[0]*pixel,originY+p[1]*pixel,originX+(p[0]+q[0])*.5*pixel,originY+(p[1]+q[1])*.5*pixel);}
          ctx.closePath();
        }
      }
      var base=band*32*3;
      ctx.globalAlpha=prevAlpha*bandAlpha;
      ctx.fillStyle=fillStyles&&fillStyles[band]?fillStyles[band]:'rgb('+Math.round(lut[base])+','+Math.round(lut[base+1])+','+Math.round(lut[base+2])+')';
      ctx.fill("evenodd");
    }
    ctx.globalAlpha=prevAlpha;
  }

  async function prepareClouds(s,palette,poolOwner){
    var root=poolOwner||s;if(root.gpuCloudDisabled)return prepareCpuClouds(s,palette,poolOwner);
    try{return await prepareGpuClouds(s,palette,root);}catch(error){if(error.cloudCancelled)throw error;root.gpuCloudError=String(error&&error.message||error);root.gpuCloudDisabled=true;closeGpuCloudPool(root);return prepareCpuClouds(s,palette,poolOwner);}
  }
  async function prepareGpuClouds(s,palette,root){
    var start=performance.now(),pool=root.gpuCloudPool;
    if(!pool){var url=window.URL.createObjectURL(new window.Blob(['"use strict";var SIDE='+SIDE+',RASTER_SIDE='+RASTER_SIDE+';'+extractBandPlanes.toString()+';'+bandCloudAlpha.toString()+';'+traceBlockContours.toString()+';('+gpuCloudWorkerMain.toString()+')();'],{type:'application/javascript'}));
      var worker;try{worker=new window.Worker(url);}catch(e){window.URL.revokeObjectURL(url);throw e;}pool=root.gpuCloudPool={url:url,worker:worker,fields:[],fines:[],pending:null,serial:0,closed:false};
      pool.worker.onmessage=function(event){var t=nowMs();try{var r=event.data,n=pool.pending;if(pool.closed||!n||r.id!==n.id){if(r.error&&!pool.closed){root.gpuCloudDisabled=true;root.gpuCloudError=r.error;closeGpuCloudPool(root);}return;}pool.pending=null;window.clearTimeout(n.timer);if(r.error)n.reject(new Error(r.error));else n.resolve(r);}finally{mainOwnerSample(root,'result.cloud',t);}};
      pool.worker.onerror=pool.worker.onmessageerror=function(e){var n=pool.pending;if(n){pool.pending=null;window.clearTimeout(n.timer);n.reject(new Error(e.message||'GPU cloud worker unavailable'));}};
    }
    if(pool.pending)throw new Error('GPU cloud group already busy');
    var jobs=[{owner:s,projection:0},{owner:s,projection:1}];(s.detailsIdle?[]:s.details||[]).forEach(function(g){jobs.push({owner:g,projection:g.projectionOnly});});
    var message={id:++pool.serial,palette:palette.bands,tone:palette.densityTone||0,jobs:jobs.map(function(j,i){var o=j.owner,p=j.projection,gain=cloudPresentationGain(o,p),field=o.fields[p],v={scale:(o.displayLazy?o.displayFieldScale:1)*gain,exposure:o.exposures[p]};if(pool.fields[i]!==field)v.field=field;pool.fields[i]=field;var fine=o.density?o.density[p]:null;if(pool.fines[i]!==fine)v.fine=fine;pool.fines[i]=fine;return v;})};
    var prepMs=performance.now()-start,result=await new Promise(function(resolve,reject){pool.pending={id:message.id,resolve:resolve,reject:reject,timer:window.setTimeout(function(){var n=pool.pending;if(n&&n.id===message.id){pool.pending=null;n.reject(new Error('GPU cloud worker timed out'));}},2000)};try{pool.worker.postMessage(message);transferCount(root,'cloudPosts',1);transferCount(root,'cloudCloneBytes',message.jobs.reduce(function(n,j){return n+(j.field?j.field.byteLength:0)+(j.fine?j.fine.byteLength:0);},0));}catch(e){window.clearTimeout(pool.pending.timer);pool.pending=null;reject(e);}});
    if(pool.closed){var e=new Error('Obsolete GPU cloud group');e.cloudCancelled=true;throw e;}
    var paletteKey=palette.paletteKey&&palette.paletteKeyBands===palette.bands&&palette.paletteKeyTone===palette.densityTone?palette.paletteKey:(palette.paletteKeyBands=palette.bands,palette.paletteKeyTone=palette.densityTone,palette.paletteKey=JSON.stringify([palette.bands,palette.densityTone]));
    root.gpuCloudInfo=result.info;jobs.forEach(function(j,i){var o=j.owner,p=j.projection,vector=result.vectors[i];o.preparedClouds=o.preparedClouds||[];o.preparedClouds[p]={shapes:vector.shapes,vector:true,palette:paletteKey,version:o.imageVersion,time:o.advancedMs,field:o.fields[p],density:o.density?o.density[p]:null};});
    return {prepMs:prepMs,workerMs:[result.workMs]};
  }
  var CLOUD_COUNTER_KEYS=['colourWorkMs','reconstructionWorkMs','cloudWorkMs','contourWorkMs','projectionWorkMs','controlsWorkMs','cloudInputReuses','backingWrites','cloudBitmapUses'];
  function copyIntoFrozenShell(shell,owner) {
    var keys=Object.keys(owner);
    for(var ki=0;ki<keys.length;++ki){
      var k=keys[ki];
      if(k==='preparedClouds'||k==='cloudPool'||k==='gpuCloudPool'||k==='cloudPresentation'||k==='contourCache'||k==='_frozenPool'||k==='_counterBeforeBuf'||k==='_asyncOwnersBuf'||k==='_asyncCopiesBuf'||k==='_asyncViewsBuf')continue;
      shell[k]=owner[k];
    }
    delete shell.preparedClouds;delete shell.cloudPool;delete shell.gpuCloudPool;
    var srcPres=owner.cloudPresentation,dstPres=shell.cloudPresentation||(shell.cloudPresentation=[]);
    var pLen=srcPres?srcPres.length:0;
    dstPres.length=pLen;
    for(var pi=0;pi<pLen;++pi){
      var h=srcPres[pi];
      if(h){
        var dh=dstPres[pi];
        if(!dh||typeof dh!=='object')dh=dstPres[pi]={};
        var hKeys=Object.keys(h);
        for(var hi=0;hi<hKeys.length;++hi)dh[hKeys[hi]]=h[hKeys[hi]];
      }else{dstPres[pi]=h;}
    }
    var srcCont=owner.contourCache,dstCont=shell.contourCache||(shell.contourCache=[]);
    var cLen=srcCont?srcCont.length:0;
    dstCont.length=cLen;
    for(var ci=0;ci<cLen;++ci){
      var c=srcCont[ci];
      if(c){
        var dc=dstCont[ci];
        if(!dc||typeof dc!=='object')dc=dstCont[ci]={};
        var cKeys=Object.keys(c);
        for(var cki=0;cki<cKeys.length;++cki)dc[cKeys[cki]]=c[cKeys[cki]];
      }else{dstCont[ci]=c;}
    }
    return shell;
  }
  function frozenCloudState(s) {
    var pool=s._frozenPool||(s._frozenPool=[{_inFlight:false,root:{},details:[]},{_inFlight:false,root:{},details:[]}]);
    var slot=!pool[0]._inFlight?pool[0]:(!pool[1]._inFlight?pool[1]:{_inFlight:false,root:{},details:[]});
    slot._inFlight=true;
    var frozen=copyIntoFrozenShell(slot.root,s);
    frozen._frozenSlot=slot;
    frozen.paintOwner=s;
    var srcDetails=s.detailsIdle?[]:(s.details||[]);
    var dstDetails=slot.details;
    var fDetails=frozen.details||(frozen.details=[]);
    fDetails.length=srcDetails.length;
    for(var di=0;di<srcDetails.length;++di){
      var dShell=dstDetails[di]||(dstDetails[di]={});
      fDetails[di]=copyIntoFrozenShell(dShell,srcDetails[di]);
    }
    return frozen;
  }
  function cloudGeometry(s,views) {
    var started=nowMs();try {
    var canvases=[];
    views.forEach(function(v){if(v.top)canvases.push(v.top);if(v.front)canvases.push(v.front);(v.detailViews||[]).forEach(function(view){if(view.canvas)canvases.push(view.canvas);});});
    return canvases.map(function(canvas){return {canvas:canvas,width:cachedCssWidth(canvas),height:cachedCssHeight(canvas)};});
    } finally {mainOwnerSample(s,"geometry.capture",started);}
  }
  function cloudViewsMatch(s,views) {
    var current=[];s.views.forEach(function(v){if(visible(v,"validate"))current.push(v);});
    return current.length===views.length&&views.every(function(v){return current.includes(v);});
  }
  function cloudGeometryMatches(s,geometry) {
    var started=nowMs();try {return geometry.every(function(g){return g.canvas.isConnected&&g.width===cachedCssWidth(g.canvas)&&g.height===cachedCssHeight(g.canvas);});}
    finally {mainOwnerSample(s,"geometry.validate",started);}
  }

  function cloudColourLut(bands) {
    // Spectrogram's canvas fill blends these stops in encoded sRGB.
    var table=new Float32Array(225*3);
    for(var i=0;i<225;++i){var k=Math.min(6,Math.floor(i/32)),t=i/32-k,a=bands[k],b=bands[k+1];
      table[i*3]=a[0]+(b[0]-a[0])*t;table[i*3+1]=a[1]+(b[1]-a[1])*t;table[i*3+2]=a[2]+(b[2]-a[2])*t;}
    return table;
  }
  var CLOUD_SURFACE_SIDE=384;
  function imageFor(s,v,projection,c,shared) {
    var palette=c.paletteKey&&c.paletteKeyBands===c.bands&&c.paletteKeyTone===c.densityTone?c.paletteKey:(c.paletteKeyBands=c.bands,c.paletteKeyTone=c.densityTone,c.paletteKey=JSON.stringify([c.bands,c.densityTone]));
    var density=s.density?s.density[projection]:null;
    var prepared=s.preparedClouds&&s.preparedClouds[projection];if(prepared&&!s.dirty&&prepared.version===s.imageVersion&&prepared.time===s.advancedMs&&prepared.field===s.fields[projection]&&prepared.density===density&&prepared.palette===palette){s.cloudBitmapUses=(s.cloudBitmapUses||0)+1;if(prepared.vector)return prepared;return prepared.rect?prepared:prepared.bitmap;}
    // Inline and expanded views use identical density and frequency colours.
    // Reuse only within this paint, so view disposal retains its own ownership.
    var cached=shared&&shared[projection];
    if(cached&&cached.version===s.imageVersion&&cached.palette===palette){cadenceProbeCloud(s,projection,"sharedReuse",null,"reuse");return cached.canvas;}
    var image=v.images[projection];
    if(!image){
      var canvas=document.createElement("canvas"),ctx2d=canvas.getContext("2d"),surfaceSide=ctx2d&&typeof ctx2d.getImageData==="function"?CLOUD_SURFACE_SIDE:SIDE;
      canvas.width=surfaceSide;canvas.height=surfaceSide;
      image=v.images[projection]={canvas:canvas,ctx:ctx2d,side:surfaceSide,version:-1,style:-1};image.reconstructed=canvas;
    }
    if(image.version===s.imageVersion&&image.palette===palette){if(shared)shared[projection]={canvas:image.reconstructed,version:s.imageVersion,palette:palette};cadenceProbeCloud(s,projection,"versionReuse",null,"reuse");return image.reconstructed;}
    var colourStarted=nowMs();
    var lut=c.lut&&c.lutBands===c.bands?c.lut:(c.lutBands=c.bands,c.lut=cloudColourLut(c.bands)),field=s.fields[projection];
    var presentation=cloudPresentationGain(s,projection),scale=(s.displayLazy?s.displayFieldScale:1)*presentation;
    var exposure=s.exposures[projection],input=image.lastInput;
    // Exact immutable worker inputs only; evaluate hold state above on every paint.
    if(s.displayLazy&&input&&input.field===field&&input.density===density&&input.colourVersion===s.colourVersion&&input.palette===palette&&Number.isFinite(scale)&&Number.isFinite(exposure)&&Object.is(input.scale,scale)&&Object.is(input.exposure,exposure)){
      s.cloudInputReuses=(s.cloudInputReuses||0)+1;s.colourWorkMs=(s.colourWorkMs||0)+nowMs()-colourStarted;image.version=s.imageVersion;image.palette=palette;if(shared)shared[projection]={canvas:image.reconstructed,version:s.imageVersion,palette:palette};cadenceProbeCloud(s,projection,"inputReuse",null,"reuse");return image.reconstructed;
    }
    var scaleExposure=Math.max(1e-12,scale*(exposure||1)),level=blockContourLevel(scale,exposure),planeVersion=s.displayLazy?-1:s.imageVersion;
    var workerPrepared=s.blockShapes&&s.blockShapes[projection];
    var targetSide=image.side||CLOUD_SURFACE_SIDE;
    var workerHit=!!(s.displayLazy&&workerPrepared&&s.blockField===s.fields&&workerPrepared.shapes&&(Math.abs(level-workerPrepared.level)<=Math.max(1e-12,Math.abs(workerPrepared.level)*1e-6)||!field||!field.length));
    var shapes;
    if(workerHit){
      shapes=workerPrepared.shapes;
    }else if(!field||!field.length){
      shapes=[];
    }else{
      s._bandCache=s._bandCache||[];
      var extracted=extractBandPlanes(field,s._bandCache[projection],planeVersion);
      s._bandCache[projection]=extracted;
      if(image.bandField===field&&image.bandPlaneVersion===planeVersion&&image.bandLevel===level&&image.bandShapes){
        shapes=image.bandShapes;
      }else{
        shapes=traceBlockContours(extracted.planes,level,extracted.peaks,scaleExposure,extracted.minYs,extracted.maxYs);
        image.bandField=field;image.bandPlaneVersion=planeVersion;image.bandLevel=level;image.bandShapes=shapes;
      }
    }
    var emptyReuse=shapes.length===0&&image.renderedEmpty&&image.renderedSide===targetSide&&typeof image.ctx.getImageData==="function";
    if(image.reconstructed&&(emptyReuse||(image.renderedShapes===shapes&&image.renderedPalette===palette&&image.renderedSide===targetSide&&(typeof image.ctx.getImageData==="function"||image.renderedScaleExposure===scaleExposure)))){
      s.cloudInputReuses=(s.cloudInputReuses||0)+1;s.colourWorkMs=(s.colourWorkMs||0)+nowMs()-colourStarted;image.lastInput=s.displayLazy?{field:field,density:density,colourVersion:s.colourVersion,palette:palette,scale:scale,exposure:exposure}:null;image.version=s.imageVersion;image.palette=palette;if(shared)shared[projection]={canvas:image.reconstructed,version:s.imageVersion,palette:palette};cadenceProbeCloud(s,projection,"inputReuse",null,"reuse");return image.reconstructed;
    }
    image.ctx.clearRect(0,0,targetSide,targetSide);
    image.ctx.imageSmoothingEnabled=true;
    paintBlockContours(image.ctx,shapes,lut,0,0,targetSide/(SIDE-1),c.bandFillStyles);
    image.renderedShapes=shapes;image.renderedPalette=palette;image.renderedSide=targetSide;image.renderedScaleExposure=scaleExposure;image.renderedEmpty=shapes.length===0;
    if(typeof image.ctx.getImageData!=="function"&&typeof image.ctx.createImageData==="function"&&field&&field.length){
      s._bandCache=s._bandCache||[];
      var mockExtracted=extractBandPlanes(field,s._bandCache[projection],planeVersion);s._bandCache[projection]=mockExtracted;
      var pixels=image.pixels||(image.pixels=image.ctx.createImageData(targetSide,targetSide)),bytes=pixels.data;bytes.fill(0);
      var mPlanes=mockExtracted.planes,mPeaks=mockExtracted.peaks;
      for(var bIdx=0;bIdx<BANDS;++bIdx){
        var bAlpha=bandCloudAlpha(mPeaks[bIdx],scaleExposure);if(!(bAlpha>0))continue;
        var aByte=Math.round(255*bAlpha);if(!aByte)continue;
        var bEff=Math.max(1e-12,Math.min(level,mPeaks[bIdx]*.42)),bPlane=mPlanes[bIdx];
        var cr=Math.round(lut[bIdx*32*3]),cg=Math.round(lut[bIdx*32*3+1]),cb=Math.round(lut[bIdx*32*3+2]);
        for(var py=0;py<SIDE;++py)for(var px=0;px<SIDE;++px){
          var pv=bPlane[py*SIDE+px];if(!(pv>=bEff))continue;
          var po=(py*SIDE+px)*4;
          if(aByte>=bytes[po+3]){bytes[po]=cr;bytes[po+1]=cg;bytes[po+2]=cb;bytes[po+3]=aByte;}
        }
      }
      image.ctx.putImageData(pixels,0,0);
    }
    cadenceProbeCloud(s,projection,"scan",true,"run");
    s.colourWorkMs=(s.colourWorkMs||0)+nowMs()-colourStarted;image.lastInput=s.displayLazy?{field:field,density:density,colourVersion:s.colourVersion,palette:palette,scale:scale,exposure:exposure}:null;image.version=s.imageVersion;image.palette=palette;if(shared)shared[projection]={canvas:image.reconstructed,version:s.imageVersion,palette:palette};return image.reconstructed;
  }
  // Trace the independent slow mean on the same spatial footprint as the cloud.
  // A second Gaussian used to enlarge every settled island, increasingly with
  // Smooth. Temporal averaging removes fleeting detail without that dilation.
  // Marching squares retains separate islands and the closed projection border.
  function prepareContour(s,projection) {
    var amount=s.config.contourSmoothing;
    s.contourCache=s.contourCache||[];s.contours=s.contours||[];
    var cache=s.contourCache[projection];
    if(!cache||cache.amount!==amount){
      var n=SIDE*SIDE;
      var scratch=s._contourBlurScratch||(s._contourBlurScratch=[null,null]);
      var blur=scratch[projection];
      if(!blur||blur.length!==n){blur=new Float32Array(n);scratch[projection]=blur;}
      var field=s.contourFields[projection],mask=masks[projection],peak=0,fieldPeak=0,fieldMass=0,minY=SIDE,maxY=-1;
      for(var y=0,i=0;y<SIDE;++y){var rowActive=false;for(var x=0;x<SIDE;++x,++i){var raw=field[i];if(raw>0&&mask[i]){blur[i]=raw;fieldMass+=raw;if(raw>peak)peak=raw;rowActive=true;}else{blur[i]=0;}}if(rowActive){if(y<minY)minY=y;maxY=y;}}fieldPeak=peak;
      cache=s.contourCache[projection]={amount:amount,blur:blur,peak:peak,fieldPeak:fieldPeak,mass:fieldMass,minY:minY,maxY:maxY,cells:null,factor:s.displayLazy?s.displayContourScale:1,level:null,segments:[]};
    }
    // Every displayed threshold is at least 12% of this unscaled peak.
    // Cells below that bound cannot intersect the outline at any later fade.
    // Prepare this exact superset in the worker; retain raster-order traversal
    // and recompute endpoint interpolation for the current level on each paint.
    if(!cache.cells){
      var maxCells=(SIDE+1)*(SIDE+1);
      var cellScratch=prepareContour._cellScratch;
      if(!cellScratch||cellScratch.length<maxCells)cellScratch=prepareContour._cellScratch=new Uint16Array(maxCells);
      var cellCount=0,blur=cache.blur,minimum=cache.peak*.12,yStart=minimum>0?Math.max(-1,(cache.minY!==undefined?cache.minY:0)-1):-1,yEnd=minimum>0?Math.min(SIDE-1,cache.maxY!==undefined?cache.maxY:SIDE-1):SIDE-1;
      for(var y=yStart;y<=yEnd;++y){
        var row0=y>=0?y*SIDE:-1,row1=y+1<SIDE?(y+1)*SIDE:-1,a=0,d=0,baseCell=(y+1)*(SIDE+1);
        for(var x=-1;x<SIDE;++x){
          var b=row0>=0&&x+1<SIDE?blur[row0+x+1]:0,c=row1>=0&&x+1<SIDE?blur[row1+x+1]:0;
          if(a>=minimum||b>=minimum||c>=minimum||d>=minimum)cellScratch[cellCount++]=baseCell+x+1;
          a=b;d=c;
        }
      }
      cache.cells=cellScratch.slice(0,cellCount);
    }
    return cache;
  }
  function contoursFor(s,projection) {
    var segments=[],amount=s.config.contourSmoothing;if(!outlineShown(s.config)||!s.contourEnergy)return segments;
    var cache=s.contourCache&&s.contourCache[projection];
    if(!cache||cache.amount!==amount){
      if(!s.contourFields||!s.contourFields[projection]||!s.contourFields[projection].length)return segments;
      cache=prepareContour(s,projection);
    }
    // Uniform time decay preserves this cached mean field. Reuse it until
    // new bins arrive, and its contour while the relative threshold is stable.
    // The absolute fade floor still advances on every paint (including silence).
    // Auto deposits unit directional mass per valid frame. Retain its slow
    // occupancy during startup/silence: normalizing a tiny transient by its own
    // peak would otherwise immediately draw a full-size outline.
    var occupancy=s.config.autoscale?Math.min(1,cache.mass*cache.factor):1;
    // 16/255 cloud alpha defines the Auto visible boundary (inverse of its
    // existing opacity transfer). This is a display choice, not an audio level.
    // Keep the slow field's own peak: a new fast transient must not resize the
    // old mean boundary through the cloud's changing Auto exposure.
    var boundary=s.config.autoscale?.1487829295872505:.12;
    var blur=cache.blur,peak=cache.peak,level=Math.max(peak*boundary/Math.max(1e-9,occupancy),.06/Math.max(1e-9,s.contourExposures[projection])/cache.factor);
    if(peak<=0||peak<=level){cache.level=level;cache.segments=segments;s.contours=s.contours||[];s.contours[projection]=segments;return segments;}
    if(cache.level!=null&&(cache.level===level||(peak>cache.level&&Math.abs(level-cache.level)<=cache.level*1e-3))){s.contours=s.contours||[];s.contours[projection]=cache.segments;return cache.segments;}
    if(!blur){s.contours=s.contours||[];s.contours[projection]=cache.segments||segments;return s.contours[projection];}
    cache.level=level;cache.segments=segments;s.contours=s.contours||[];s.contours[projection]=segments;
    function at(x,y){return x<0||y<0||x>=SIDE||y>=SIDE?0:blur[y*SIDE+x];}
    function edge(x,y,n,a,b){var t=(level-a)/(b-a);return n===0?[x+t,y]:n===1?[x+1,y+t]:n===2?[x+1-t,y+1]:[x,y+1-t];}
    // The zero border closes contours at the outer circle and Front baseline.
    for(var cellIndex=0;cellIndex<cache.cells.length;++cellIndex){
      var cell=cache.cells[cellIndex],x=cell%(SIDE+1)-1,y=(cell/(SIDE+1)|0)-1,a,b,c,d;
      if(x>=0&&x+1<SIDE&&y>=0&&y+1<SIDE){var idx=y*SIDE+x;a=blur[idx];b=blur[idx+1];c=blur[idx+SIDE+1];d=blur[idx+SIDE];}
      else{a=at(x,y);b=at(x+1,y);c=at(x+1,y+1);d=at(x,y+1);}
      var ha=a>=level,hb=b>=level,hc=c>=level,hd=d>=level;
      // Most cells have no crossing. Keep them allocation-free; create only
      // actual boundary endpoints, in the same clockwise edge order.
      if(ha===hb&&hb===hc&&hc===hd)continue;
      var p0=null,p1=null,p2=null,p3=null,n=0;
      if(ha!==hb){p0=edge(x,y,0,a,b);n++;}
      if(hb!==hc){var p=edge(x,y,1,b,c);if(n++)p1=p;else p0=p;}
      if(hc!==hd){var p=edge(x,y,2,c,d);if(n===0)p0=p;else if(n===1)p1=p;else p2=p;n++;}
      if(hd!==ha){var p=edge(x,y,3,d,a);if(n===1)p1=p;else p3=p;n++;}
      if(n===2)segments.push([p0,p1]);
      else if(n===4){ // Ambiguous saddle: connect around the lower corners.
        var center=(a+b+c+d)*.25;
        if(ha===(center>=level)){segments.push([p0,p1],[p2,p3]);}else segments.push([p0,p3],[p1,p2]);
      }
    }
    s.contours[projection]=segments;return segments;
  }
  // Chain cell segments into loops for drawing. A loop shorter than one settled
  // source's outline is level-set ripple, not a source: about 20 cells around in the
  // open field and 16 at the rim, where the mask closes half of it with a chord.
  // Corner cutting removes the cell staircase; the contour itself is unchanged.
  function contourPaths(segments){
    if(segments.paths)return segments.paths;
    var segLen=segments.length;
    if(!segLen){segments.paths=[];return segments.paths;}
    function key(p){return (Math.round(p[0]*2048)+4096)*1048576+(Math.round(p[1]*2048)+4096);}
    var ends=new Map(),used=contourPaths._used;
    if(!used||used.length<segLen)used=contourPaths._used=new Uint8Array(Math.max(1024,segLen));
    else used.fill(0,0,segLen);
    var loops=[];
    var scratchA=contourPaths.scratchA||(contourPaths.scratchA=new Float64Array(8192));
    var scratchB=contourPaths.scratchB||(contourPaths.scratchB=new Float64Array(8192));
    var keys0=contourPaths._k0,keys1=contourPaths._k1;
    if(!keys0||keys0.length<segLen){keys0=contourPaths._k0=new Float64Array(Math.max(1024,segLen));keys1=contourPaths._k1=new Float64Array(Math.max(1024,segLen));}
    for(var si=0;si<segLen;++si){
      var pair=segments[si],k0=key(pair[0]),k1=key(pair[1]);
      keys0[si]=k0;keys1[si]=k1;
      var l0=ends.get(k0);if(l0)l0.push(si);else ends.set(k0,[si]);
      var l1=ends.get(k1);if(l1)l1.push(si);else ends.set(k1,[si]);
    }
    for(var i=0;i<segLen;++i){if(used[i])continue;used[i]=1;var p0=segments[i][0],p1=segments[i][1],startKey=keys0[i],tailKey=keys1[i],points=[p0,p1],closed=false,dx0=p0[0]-p1[0],dy0=p0[1]-p1[1],length=Math.sqrt(dx0*dx0+dy0*dy0);
      for(;;){var tail=points[points.length-1],next=-1,list=ends.get(tailKey);
        if(list)for(var n=0;n<list.length;++n)if(!used[list[n]]){next=list[n];break;}
        if(next<0){closed=tailKey===startKey;break;}
        used[next]=1;var segPair=segments[next],far;
        if(keys0[next]===tailKey){far=segPair[1];tailKey=keys1[next];}
        else{far=segPair[0];tailKey=keys0[next];}
        var ddx=far[0]-tail[0],ddy=far[1]-tail[1];length+=Math.sqrt(ddx*ddx+ddy*ddy);points.push(far);}
      if(closed)points.pop();loops.push({points:points,closed:closed,length:length});}
    var longest=0;for(var li=0;li<loops.length;++li)if(loops[li].length>longest)longest=loops[li].length;
    var paths=[];
    for(var li=0;li<loops.length;++li){
      var l=loops[li];if(!(l.length>=15||l.length===longest))continue;
      if(!l.closed||l.points.length<4){paths.push(l);continue;}
      // Resample by arc length, then low-pass around the loop. Cell-grid corners vanish
      // while a closed binomial filter keeps the shape; shrink stays well under a cell.
      var source=l.points,count=source.length,step=1.5,total=Math.max(8,Math.round(l.length/step)),spacing=l.length/total,needed=total*2;
      var even=needed<=scratchA.length?scratchA:new Float64Array(needed),nextBuf=needed<=scratchB.length?scratchB:new Float64Array(needed);
      var walked=0,at=0,a=source[0],b=source[1],dx=b[0]-a[0],dy=b[1]-a[1],span=Math.sqrt(dx*dx+dy*dy);
      for(var pi=0;pi<total;++pi){var want=pi*spacing;while(walked+span<want&&at<count-1){walked+=span;at++;a=source[at];b=source[(at+1)%count];dx=b[0]-a[0];dy=b[1]-a[1];span=Math.sqrt(dx*dx+dy*dy);}var t=span>0?Math.min(1,(want-walked)/span):0;even[pi*2]=a[0]+dx*t;even[pi*2+1]=a[1]+dy*t;}
      var passes=Math.round(Math.max(2,Math.min(4,l.length/20))),last=(total-1)*2;
      for(var pass=0;pass<passes;++pass){
        nextBuf[0]=(even[last]+2*even[0]+even[2])*.25;
        nextBuf[1]=(even[last+1]+2*even[1]+even[3])*.25;
        for(var o=2;o<last;o+=2){
          nextBuf[o]=(even[o-2]+2*even[o]+even[o+2])*.25;
          nextBuf[o+1]=(even[o-1]+2*even[o+1]+even[o+3])*.25;
        }
        nextBuf[last]=(even[last-2]+2*even[last]+even[0])*.25;
        nextBuf[last+1]=(even[last-1]+2*even[last+1]+even[1])*.25;
        var swap=even;even=nextBuf;nextBuf=swap;
      }
      var outPts=new Array(total);for(var pi=0;pi<total;++pi)outPts[pi]=[even[pi*2],even[pi*2+1]];
      paths.push({points:outPts,closed:true,length:l.length});
    }
    segments.paths=paths;return paths;
  }
  function paintContour(s,ctx,projection,c,cx,cy,radius){
    if(!outlineShown(s.config)||!s.contourEnergy)return;
    var segments=contoursFor(s,projection),cache=s.contourCache&&s.contourCache[projection],alpha=cache ? .48*(-Math.expm1(-cache.fieldPeak*cache.factor*s.contourExposures[projection])):0;if(alpha<.01)return;
    var scale=radius*DOMAIN*2/(SIDE-1),originX=cx-radius*DOMAIN,originY=cy-radius*DOMAIN,paths=contourPaths(segments),opacity=Math.min(1,alpha/.48);
    function traceInto(target){paths.forEach(function(path){var points=path.points,count=points.length;
      if(!path.closed||count<3||!target.quadraticCurveTo){points.forEach(function(p,i){var x=originX+p[0]*scale,y=originY+p[1]*scale;if(i)target.lineTo(x,y);else target.moveTo(x,y);});if(path.closed)target.closePath();return;}
      // Curves through segment midpoints keep the line smooth at any display size.
      var last=points[count-1],first=points[0];target.moveTo(originX+(last[0]+first[0])*.5*scale,originY+(last[1]+first[1])*.5*scale);
      for(var i=0;i<count;++i){var p=points[i],q=points[(i+1)%count];target.quadraticCurveTo(originX+p[0]*scale,originY+p[1]*scale,originX+(p[0]+q[0])*.5*scale,originY+(p[1]+q[1])*.5*scale);}
      target.closePath();});}
    // Same construction as the Spectrogram Smooth curve: faint area fill, dark
    // casing, bright core. Opacity still follows the slow field so silence fades it.
    ctx.save();ctx.lineCap="round";ctx.lineJoin="round";
    if(typeof window.Path2D==="function"&&typeof ctx.quadraticCurveTo==="function"){
      var pKey=originX+"|"+originY+"|"+scale,p2d=segments._path2dKey===pKey?segments._path2d:null;
      if(!p2d){p2d=new window.Path2D();traceInto(p2d);segments._path2dKey=pKey;segments._path2d=p2d;}
      ctx.globalAlpha=opacity*c.outlineFillAlpha;ctx.fillStyle=c.outlineFill;ctx.fill(p2d);
      ctx.globalAlpha=opacity;ctx.strokeStyle=c.outlineCasing;ctx.lineWidth=2.25;ctx.stroke(p2d);
      ctx.strokeStyle=c.outlineCore;ctx.lineWidth=1;ctx.stroke(p2d);ctx.restore();
      return;
    }
    ctx.beginPath();traceInto(ctx);ctx.globalAlpha=opacity*c.outlineFillAlpha;ctx.fillStyle=c.outlineFill;ctx.fill();
    ctx.globalAlpha=opacity;ctx.strokeStyle=c.outlineCasing;ctx.lineWidth=2.25;ctx.stroke();
    ctx.strokeStyle=c.outlineCore;ctx.lineWidth=1;ctx.stroke();ctx.restore();
  }
  function projectedSpeakers(s,projection){
    var liveOwner=s.paintOwner||s,cfg=liveOwner.config||s.config;
    if(!s.validLayout||cfg.mapping==="unmapped")return [];
    var isDetail=s.members!=null,allowOrigin=isDetail&&!!(cfg.phaseMode&&cfg.phaseAllLinks);
    var target=s.paintOwner&&s.members==null?s.paintOwner:s,cache=target._projSpeakerCache||(target._projSpeakerCache=[]),entry=cache[projection];
    if(entry&&entry.speakersRef===cfg.speakers&&entry.mapping===cfg.mapping&&entry.allowOrigin===allowOrigin&&entry.membersRef===s.members&&entry.adjSig===liveOwner.adjacencySignature)return entry.points;
    var members=isDetail?Array.from(s.members).join(","):"all";
    var coords=cfg.speakers.map(function(sp){return sp.name+":"+sp.x+","+sp.y+","+sp.z+","+(sp.lfe?1:0);}).join("|");
    var cacheKey=[projection,cfg.mapping,allowOrigin?1:0,members,coords].join(";");
    if(entry&&entry.key===cacheKey){entry.speakersRef=cfg.speakers;entry.mapping=cfg.mapping;entry.allowOrigin=allowOrigin;entry.membersRef=s.members;entry.adjSig=liveOwner.adjacencySignature;return entry.points;}
    var points=[],seen=new Map();
    cfg.speakers.forEach(function(sp,i){if(s.members&&!s.members.has(i))return;var length=Math.hypot(sp.x,sp.y,sp.z);if(sp.lfe||length<=DIRECTION_EPSILON&&!allowOrigin||projection&&sp.z < -DIRECTION_EPSILON)return;
      var x=length?sp.x/length:0,y=length?(projection?Math.max(0,sp.z):sp.y)/length:0,key=Math.round(x*1000)+":"+Math.round(y*1000),point=seen.get(key);if(point){point.channels.push(i);return;}point={x:x,y:y,channels:[i]};seen.set(key,point);points.push(point);});
    var rayMap=new Map();
    points.forEach(function(sp){var length=Math.hypot(sp.x,sp.y);if(length<=DIRECTION_EPSILON)return;var dx=sp.x/length,dy=-sp.y/length,rk=dx.toFixed(12)+":"+dy.toFixed(12),ray=rayMap.get(rk);if(ray)ray.length=Math.min(ray.length,length);else rayMap.set(rk,{dx:dx,dy:dy,length:length});});
    points.rays=Array.from(rayMap.values());
    cache[projection]={key:cacheKey,speakersRef:cfg.speakers,mapping:cfg.mapping,allowOrigin:allowOrigin,membersRef:s.members,adjSig:liveOwner.adjacencySignature,points:points};return points;
  }
  function unitSpeaker(sp){var length=Math.hypot(sp.x,sp.y,sp.z);return length>DIRECTION_EPSILON?{x:sp.x/length,y:sp.y/length,z:sp.z/length}:{x:0,y:0,z:0};}
  function pairKey(a,b){return Math.min(a,b)*128+Math.max(a,b);}
  function speakerNodes(speakers,members){
    var nodes=[];
    speakers.forEach(function(sp,i){
      if(!sp||sp.lfe||members&&!members.has(i))return;
      var p=unitSpeaker(sp);if(Math.hypot(p.x,p.y,p.z)<=DIRECTION_EPSILON)return;
      p.index=i;p.upper=p.z>DIRECTION_EPSILON;p.azimuth=Math.atan2(p.x,p.y);nodes.push(p);
    });
    return nodes;
  }
  function speakerDistance(a,b){return Math.acos(Math.max(-1,Math.min(1,a.x*b.x+a.y*b.y+a.z*b.z)));}
  function crossLayerPairs(nodes,out){
    var pairs=out||new Set(),cross=nodes.map(function(a){
      var minD=Infinity,list=[];
      nodes.forEach(function(b){if(a.upper!==b.upper){var d=speakerDistance(a,b);if(d<minD)minD=d;}});
      if(Number.isFinite(minD))nodes.forEach(function(b){if(a.upper!==b.upper&&speakerDistance(a,b)<=minD+1e-9)list.push(b);});
      return list;
    });
    nodes.forEach(function(a,ai){
      cross[ai].forEach(function(b){
        var bi=nodes.indexOf(b);
        if(bi>=0&&cross[bi].indexOf(a)>=0)pairs.add(pairKey(a.index,b.index));
      });
    });
    return pairs;
  }
  function sameLayerPairs(nodes,out,upperOnly){
    var pairs=out||new Set();
    nodes.forEach(function(a){
      if(upperOnly&&!a.upper||Math.hypot(a.x,a.y)<=DIRECTION_EPSILON)return;
      var minLeft=Infinity,minRight=Infinity;
      nodes.forEach(function(b){
        if(a===b||a.upper!==b.upper||Math.hypot(b.x,b.y)<=DIRECTION_EPSILON)return;
        var d=speakerDistance(a,b),delta=Math.atan2(Math.sin(b.azimuth-a.azimuth),Math.cos(b.azimuth-a.azimuth));
        if(delta>=-DIRECTION_EPSILON&&d<minLeft)minLeft=d;
        if(delta<=DIRECTION_EPSILON&&d<minRight)minRight=d;
      });
      nodes.forEach(function(b){
        if(a===b||a.upper!==b.upper||Math.hypot(b.x,b.y)<=DIRECTION_EPSILON)return;
        var d=speakerDistance(a,b),delta=Math.atan2(Math.sin(b.azimuth-a.azimuth),Math.cos(b.azimuth-a.azimuth));
        if(delta>=-DIRECTION_EPSILON&&d<=minLeft+1e-9||delta<=DIRECTION_EPSILON&&d<=minRight+1e-9)pairs.add(pairKey(a.index,b.index));
      });
    });
    return pairs;
  }
  function adjacentPairs(speakers,members,projectionOnly){
    var nodes=speakerNodes(speakers,members);
    return sameLayerPairs(nodes,crossLayerPairs(nodes),projectionOnly===1);
  }
  function correlationSourcePairs(owner){
    if(owner.renderedCorrelations!=null)return owner.renderedCorrelations;
    return owner.correlationAvailable&&correlationAge(owner)<=.35?owner.displayCorrelations||[]:[];
  }
  function effectiveAdjacency(slice,sourcePairs,configOverride){
    var owner=slice.paintOwner||slice,cfg=configOverride||owner.config||slice.config;
    if(!cfg||!Array.isArray(cfg.speakers))return slice.adjacency||new Set();
    var upperOnly=slice.projectionOnly===1,sig=(slice.adjacencySignature||"")+"|"+(upperOnly?1:0);
    if(slice._effStaticSig!==sig){
      var staticNodes=speakerNodes(cfg.speakers,slice.members);
      slice._effStaticSig=sig;
      slice._staticNodes=staticNodes;
      slice._crossPairs=crossLayerPairs(staticNodes);
      slice._staticPairs=sameLayerPairs(staticNodes,new Set(slice._crossPairs),upperOnly);
      slice._effM0=slice._effM1=slice._effM2=slice._effM3=0;
      slice._effHasActive=false;
      slice._effPairs=slice._staticPairs;
      slice._effGen=(slice._effGen||0)+1;
      slice._effCacheKey="";
    }
    var meta=sourcePairs&&renderedMetaMap?renderedMetaMap.get(sourcePairs):null;
    var activeKey=meta?("r:"+meta.activeRev):(!sourcePairs||!sourcePairs.length?"empty":("d:"+(owner.correlationUpdates||0)+":"+sourcePairs.length));
    if(slice._effCacheKey===activeKey&&slice._effCacheSpeakers===cfg.speakers&&(meta||slice._effCacheSource===sourcePairs))return slice._effPairs;
    var m0=0,m1=0,m2=0,m3=0,activeCount=0,members=slice.members,speakers=cfg.speakers;
    if(sourcePairs){
      for(var i=0;i<sourcePairs.length;++i){
        var pair=sourcePairs[i],pres=pair.presence;
        if(!(pair.valid||pres!=null&&pres>.05))continue;
        var a=pair.a,b=pair.b,aSp=speakers[a],bSp=speakers[b];
        if(!aSp||!bSp||aSp.lfe||bSp.lfe||members&&(!members.has(a)||!members.has(b)))continue;
        var wa=a>>5,ba=1<<(a&31);
        if(wa===0){if(!(m0&ba)){m0|=ba;activeCount++;}}
        else if(wa===1){if(!(m1&ba)){m1|=ba;activeCount++;}}
        else if(wa===2){if(!(m2&ba)){m2|=ba;activeCount++;}}
        else if(wa===3){if(!(m3&ba)){m3|=ba;activeCount++;}}
        var wb=b>>5,bb=1<<(b&31);
        if(wb===0){if(!(m0&bb)){m0|=bb;activeCount++;}}
        else if(wb===1){if(!(m1&bb)){m1|=bb;activeCount++;}}
        else if(wb===2){if(!(m2&bb)){m2|=bb;activeCount++;}}
        else if(wb===3){if(!(m3&bb)){m3|=bb;activeCount++;}}
      }
    }
    slice._effCacheKey=activeKey;slice._effCacheSpeakers=cfg.speakers;slice._effCacheSource=sourcePairs;
    if(activeCount<2){
      if(slice._effHasActive){slice._effHasActive=false;slice._effPairs=slice._staticPairs;slice._effGen=(slice._effGen||0)+1;}
      return slice._staticPairs;
    }
    if(slice._effHasActive&&slice._effM0===m0&&slice._effM1===m1&&slice._effM2===m2&&slice._effM3===m3)return slice._effPairs;
    var activeNodes=slice._staticNodes.filter(function(node){
      var c=node.index,w=c>>5,bit=1<<(c&31);
      return w===0?!!(m0&bit):w===1?!!(m1&bit):w===2?!!(m2&bit):w===3?!!(m3&bit):false;
    });
    slice._effM0=m0;slice._effM1=m1;slice._effM2=m2;slice._effM3=m3;slice._effHasActive=true;
    slice._effPairs=sameLayerPairs(activeNodes,new Set(slice._crossPairs),upperOnly);
    slice._effGen=(slice._effGen||0)+1;
    return slice._effPairs;
  }
  function selectedCorrelations(s){
    var owner=s.paintOwner||s,cfg=owner.config||s.config;
    if(!s.correlationAvailable||!mapped(s,s.frame)||correlationAge(s)>.35)return [];
    var adj=cfg.phaseAllLinks?null:effectiveAdjacency(s,correlationSourcePairs(owner),cfg);
    var signature=[s.correlationUpdates,s.adjacencySignature,cfg.phaseAllLinks?1:0,adj?s._effGen||0:0].join("|");
    if(s.linkSignature!==signature){s.linkSignature=signature;s.selectedLinks=(s.displayCorrelations||[]).filter(function(pair){var a=cfg.speakers[pair.a],b=cfg.speakers[pair.b];return pair.valid&&a&&b&&!a.lfe&&!b.lfe&&(!s.members||s.members.has(pair.a)&&s.members.has(pair.b))&&(cfg.phaseAllLinks||adj.has(pairKey(pair.a,pair.b)));});}
    return s.selectedLinks;
  }
  function factoryPhaseStops(){return [{value:-1,color:"#E5484D"},{value:-.65,color:"#E5484D"},{value:0,color:"#8A8A8A"},{value:.65,color:"#3E8BFF"},{value:1,color:"#3E8BFF"}];}
  function neutralPhaseStop(stops){var best=0;stops.forEach(function(stop,i){if(Math.abs(stop.value)<Math.abs(stops[best].value))best=i;});return best;}
  function boundaryPhaseStops(negative,positive){
    if(Math.abs(negative+.25)<=1e-9&&Math.abs(positive-.25)<=1e-9)return factoryPhaseStops();
    var stops=[{value:-1,color:"#E5484D"}];if(negative> -1)stops.push({value:negative,color:"#E5484D"});stops.push({value:0,color:"#8A8A8A"});if(positive<1)stops.push({value:positive,color:"#3E8BFF"});stops.push({value:1,color:"#3E8BFF"});return stops;
  }
  function samePhaseStops(a,b){
    if(!a||!b||a.length!==b.length)return false;
    for(var i=0;i<a.length;++i)if(Math.abs(a[i].value-b[i].value)>1e-9||a[i].color!==b[i].color)return false;
    return true;
  }
  function normalizePhaseStops(stops){
    if(!stops)return null;
    if(samePhaseStops(stops,[{value:-1,color:"#F02020"},{value:0,color:"#00B800"},{value:1,color:"#3030FF"}])
      ||samePhaseStops(stops,[{value:-1,color:"#E5484D"},{value:-.2,color:"#E5484D"},{value:0,color:"#8A8A8A"},{value:.2,color:"#3E8BFF"},{value:1,color:"#3E8BFF"}]))
      return factoryPhaseStops();
    return stops;
  }
  function phaseStops(value){
    if(!Array.isArray(value)||value.length<2||value.length>9)return null;var result=[];
    for(var i=0;i<value.length;++i){var row=value[i];if(!row||Object.keys(row).length!==2||typeof row.value!=="number"||!Number.isFinite(row.value)||row.value< -1||row.value>1||i&&row.value<=result[i-1].value||typeof row.color!=="string"||!/^#[0-9a-f]{6}$/i.test(row.color))return null;result.push({value:row.value===0?0:row.value,color:row.color.toUpperCase()});}
    return result[0].value===-1&&result[result.length-1].value===1?result:null;
  }
  var phaseStopRgbCache=typeof WeakMap==="function"?new WeakMap():null;
  function phaseStopRgb(stops){
    var entry=phaseStopRgbCache?phaseStopRgbCache.get(stops):null;
    if(entry&&entry.len===stops.length){
      var ok=true;for(var k=0;k<stops.length;++k)if(entry.colors[k]!==stops[k].color){ok=false;break;}
      if(ok)return entry.rgb;
    }
    var rgbArr=new Uint8Array(stops.length*3),colors=new Array(stops.length);
    for(var i=0;i<stops.length;++i){
      var col=stops[i].color;colors[i]=col;
      var n=parseInt(col.slice(1),16);
      rgbArr[i*3]=(n>>16)&255;rgbArr[i*3+1]=(n>>8)&255;rgbArr[i*3+2]=n&255;
    }
    if(phaseStopRgbCache)phaseStopRgbCache.set(stops,{len:stops.length,colors:colors,rgb:rgbArr});
    return rgbArr;
  }
  function phaseColour(stops,value){
    if(!stops||!Number.isFinite(value))return null;if(value<=stops[0].value)return stops[0].color;
    for(var i=1;i<stops.length;++i)if(value<=stops[i].value){
      var a=stops[i-1],b=stops[i],t=(value-a.value)/(b.value-a.value);
      if(t===1||a.color===b.color)return b.color;
      if(t===0)return a.color;
      var rgbArr=phaseStopRgb(stops),ai=(i-1)*3,bi=i*3;
      var r=Math.round(rgbArr[ai]+(rgbArr[bi]-rgbArr[ai])*t);
      var g=Math.round(rgbArr[ai+1]+(rgbArr[bi+1]-rgbArr[ai+1])*t);
      var bl=Math.round(rgbArr[ai+2]+(rgbArr[bi+2]-rgbArr[ai+2])*t);
      return "#"+((1<<24)|(r<<16)|(g<<8)|bl).toString(16).slice(1).toUpperCase();
    }
    return stops[stops.length-1].color;
  }
  function phaseFilamentColour(hex,light,isSelected){
    if(typeof hex!=="string"||hex.length!==7||hex.charCodeAt(0)!==35)return hex;
    var mode=(light?2:0)|(isSelected?1:0);
    var cache=phaseFilamentColour._cache||(phaseFilamentColour._cache=[Object.create(null),Object.create(null),Object.create(null),Object.create(null)]);
    var bucket=cache[mode],hit=bucket[hex];
    if(hit!==undefined)return hit;
    var n=parseInt(hex.slice(1),16);
    if(n!==n||!/^#[0-9a-f]{6}$/i.test(hex))return hex;
    var r=(n>>16)&255,g=(n>>8)&255,b=n&255;
    var mix=light?(isSelected?.45:.38):(isSelected?.54:.48);
    var tr=255,tg=light?252:250,tb=light?246:244;
    var nr=Math.round(Math.max(0,Math.min(255,r+(tr-r)*mix)));
    var ng=Math.round(Math.max(0,Math.min(255,g+(tg-g)*mix)));
    var nb=Math.round(Math.max(0,Math.min(255,b+(tb-b)*mix)));
    var out="#"+((1<<24)|(nr<<16)|(ng<<8)|nb).toString(16).slice(1).toUpperCase();
    var count=(bucket._count||0)+1;
    if(count>2048){bucket=cache[mode]=Object.create(null);count=1;}
    bucket._count=count;
    bucket[hex]=out;
    return out;
  }
  function phaseRgba(hex,alpha){
    var m=/^#([0-9a-f]{6})$/i.exec(hex);if(!m)return hex;
    var r=parseInt(m[1].slice(0,2),16),g=parseInt(m[1].slice(2,4),16),b=parseInt(m[1].slice(4,6),16),a=Math.round(Math.max(0,Math.min(1,alpha))*1000)/1000;
    return "rgba("+r+","+g+","+b+","+a+")";
  }
  function phaseGradient(stops){
    if(!stops)return "none";
    var points=[-1,-.65,-.45,-.25,0,.25,.45,.65,1].concat(stops.map(function(s){return s.value;})).sort(function(a,b){return a-b;}),unique=[];
    points.forEach(function(v){if(!unique.length||v-unique[unique.length-1]>1e-6)unique.push(v);});
    return "linear-gradient(to right, "+unique.map(function(v){
      var abs=Math.abs(v),s=Math.pow(Math.min(1,abs/.85),.82),alpha=.36+.64*s;
      return phaseRgba(phaseColour(stops,v),alpha)+" "+(Math.round((v+1)*5000)/100)+"%";
    }).join(", ")+")";
  }
  function correlationDescription(s){return "Energy-normalized cross spectra in the configured "+s.config.minimumHz+" Hz to "+s.config.maximumHz+" Hz band, limited by Nyquist; no mean subtraction. −1 opposed, 0 no net agreement, +1 aligned, not an angle. Near-zero coefficients render as subtle neutral gray; continuous editable color ramp; 400 ms measurement-time smoothing. Each link represents one channel pair's coefficient, not propagation. Hover a line or focus this plot and use Left/Right to inspect a pair; Escape clears inspection. "+(s.config.phaseAllLinks?"All valid non-LFE pairs; origin endpoints use the explicit center coordinate.":"Adjacent: horizontal slices link nearest active angular ring neighbors; elevation slices link mutual nearest floor-to-height neighbors and upper-arch neighbors without floor-to-floor baseline links; origin and LFE excluded.")+" "+selectedCorrelations(s).slice(0,16).map(function(pair){return s.config.speakers[pair.a].name+"/"+s.config.speakers[pair.b].name+" "+pair.correlation.toFixed(2);}).join("; ");}
  function correlationCurve(a,b,projection){
    var dx=b.x-a.x,dy=b.y-a.y,span=Math.hypot(dx,dy);
    if(span<1e-3)return null;
    var la=Math.hypot(a.x,a.y),lb=Math.hypot(b.x,b.y),mx=(a.x+b.x)*.5,my=(a.y+b.y)*.5,ml=Math.hypot(mx,my);
    if(projection){
      if(a.y<.08&&b.y<.08){
        var fcy=Math.max(.08,Math.min(.22,span*.18));
        var fmaxX=Math.sqrt(Math.max(0,1.02*1.02-fcy*fcy));
        return {x:Math.max(-fmaxX,Math.min(fmaxX,mx)),y:fcy};
      }
      if(la<.06||lb<.06){
        var sky=la>=lb?a:b,sLen=Math.hypot(sky.x,sky.y)||1,dir=Math.abs(sky.x)>1e-3?-Math.sign(sky.x):1;
        var nx=dir*(sky.y/sLen),ny=Math.abs(sky.x)/sLen,bow=.20*span;
        var ox=mx+nx*bow,oy=Math.max(.08,my+ny*bow+.03);
        var orad=Math.hypot(ox,oy),omax=Math.min(1.06,Math.max(ml+.02,1.98-ml));
        if(orad>omax){ox*=omax/orad;oy=Math.max(.08,oy*omax/orad);}
        return {x:ox,y:oy};
      }
      var ux=ml>1e-4?mx/ml:0,uy=ml>1e-4?my/ml:1,push=.30*span;
      var ecX=mx+ux*push,ecY=Math.max(.08,my+uy*push);
      var erad=Math.hypot(ecX,ecY),emax=Math.min(1.06,Math.max(ml+.02,1.98-ml));
      if(erad>emax){ecX*=emax/erad;ecY=Math.max(.08,ecY*emax/erad);}
      return {x:ecX,y:ecY};
    }
    if(la<.06||lb<.06)return null;
    var pull=.33,cx,cy;
    if(ml<.12){
      var nx=-dy/span,ny=dx/span;
      if(ny<0||Math.abs(ny)<=DIRECTION_EPSILON&&nx<0){nx=-nx;ny=-ny;}
      var lift=(.14-ml)*.95+.04;
      cx=mx*(1-pull)+nx*lift;
      cy=my*(1-pull)+ny*lift;
    }else{
      cx=mx*(1-pull);
      cy=my*(1-pull);
    }
    return {x:cx,y:cy};
  }
  function correlationArc(s,pair,a,b,projection,adjacencySet){
    var adj=adjacencySet||s.adjacency;
    if(!adj||!adj.has(pairKey(pair.a,pair.b)))return null;
    var x=unitSpeaker(s.config.speakers[pair.a]),y=unitSpeaker(s.config.speakers[pair.b]);
    if((x.z>DIRECTION_EPSILON)!==(y.z>DIRECTION_EPSILON))return null;
    var ra=Math.hypot(a.x,a.y),rb=Math.hypot(b.x,b.y),start=Math.atan2(-a.y,a.x),end=Math.atan2(-b.y,b.x),delta=Math.atan2(Math.sin(end-start),Math.cos(end-start));
    if(ra<.05||Math.abs(ra-rb)>.00001||Math.abs(delta)<.01||Math.abs(delta)>=Math.PI*.75)return null;
    if(projection&&Math.sin(start+delta*.5)>DIRECTION_EPSILON)return null;
    return {radius:ra,start:start,end:start+delta,anticlockwise:delta<0};
  }
  function phasePathPoint(path,t,projection){
    var a=path.from,b=path.to;
    if(path.coincident){
      var rNorm=(path.ringRadius||10)/Math.max(1,path.outer||100),angle=t*Math.PI*2-Math.PI*.5;
      return {x:a.x+Math.cos(angle)*rNorm,y:a.y-Math.sin(angle)*rNorm};
    }
    if(path.arc){var angle=path.arc.start+(path.arc.end-path.arc.start)*t;return {x:Math.cos(angle)*path.arc.radius,y:-Math.sin(angle)*path.arc.radius};}
    if(path.control)return {x:(1-t)*(1-t)*a.x+2*(1-t)*t*path.control.x+t*t*b.x,y:(1-t)*(1-t)*a.y+2*(1-t)*t*path.control.y+t*t*b.y};
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
  }
  function appendPhaseLinkSubpath(ctx,path,g){
    var ax=g.cx+path.from.x*g.outer,ay=g.cy-path.from.y*g.outer,bx=g.cx+path.to.x*g.outer,by=g.cy-path.to.y*g.outer;
    if(path.coincident){var rr=path.ringRadius||10;ctx.moveTo(ax+rr,ay);ctx.arc(ax,ay,rr,0,2*Math.PI);}
    else if(path.arc){var r=path.arc.radius*g.outer;ctx.moveTo(g.cx+Math.cos(path.arc.start)*r,g.cy+Math.sin(path.arc.start)*r);ctx.arc(g.cx,g.cy,r,path.arc.start,path.arc.end,path.arc.anticlockwise);}
    else if(path.control){ctx.moveTo(ax,ay);ctx.quadraticCurveTo(g.cx+path.control.x*g.outer,g.cy-path.control.y*g.outer,bx,by);}
    else{ctx.moveTo(ax,ay);ctx.lineTo(bx,by);}
  }
  function tracePhaseLinkPath(ctx,path,g){
    var ax=g.cx+path.from.x*g.outer,ay=g.cy-path.from.y*g.outer,bx=g.cx+path.to.x*g.outer,by=g.cy-path.to.y*g.outer;
    ctx.beginPath();
    if(path.coincident){ctx.arc(ax,ay,path.ringRadius||10,0,2*Math.PI);}
    else if(path.arc){ctx.arc(g.cx,g.cy,path.arc.radius*g.outer,path.arc.start,path.arc.end,path.arc.anticlockwise);}
    else if(path.control){ctx.moveTo(ax,ay);ctx.quadraticCurveTo(g.cx+path.control.x*g.outer,g.cy-path.control.y*g.outer,bx,by);}
    else{ctx.moveTo(ax,ay);ctx.lineTo(bx,by);}
  }
  function PhaseLinkPath(a,b,from,to,control,arc,coincident,ringRadius,outer,hex,value,strength,presence,projection){
    this.a=a;this.b=b;this.from=from;this.to=to;this.control=control;this.arc=arc;
    this.coincident=coincident;this.ringRadius=ringRadius;this.outer=outer;
    this.hex=hex;this.value=value;this.strength=strength;this.deadzoneFade=1;this.presence=presence;
    this._projection=projection;this._particles=null;
  }
  Object.defineProperty(PhaseLinkPath.prototype,"particles",{enumerable:true,configurable:true,get:function(){
    if(this._particles)return this._particles;
    var pts=[],length=0,proj=this._projection,previous=phasePathPoint(this,0,proj);
    for(var n=1;n<=16;++n){var point=phasePathPoint(this,n/16,proj),dx=point.x-previous.x,dy=point.y-previous.y;length+=Math.sqrt(dx*dx+dy*dy)*this.outer;previous=point;}
    var count=Math.max(4,Math.min(24,Math.round(length/10)));
    for(var n=0;n<count;++n)pts.push(phasePathPoint(this,(n+.5)/count,proj));
    this._particles=pts;
    return pts;
  }});
  PhaseLinkPath.prototype.toJSON=function(){
    return {a:this.a,b:this.b,from:this.from,to:this.to,control:this.control,arc:this.arc,
      coincident:this.coincident,ringRadius:this.ringRadius,outer:this.outer,
      hex:this.hex,value:this.value,strength:this.strength,deadzoneFade:this.deadzoneFade,
      presence:this.presence,particles:this.particles};
  };
  function inspectedPhasePath(s,v,projection,paths,g){
    var inspection=v.phaseInspection&&v.phaseInspection[projection];if(!inspection||!paths.length)return null;
    if(inspection.kind==="keyboard"){var selected=inspection.key==null?paths[0]:paths.find(function(p){return pairKey(p.a,p.b)===inspection.key;});if(selected)inspection.key=pairKey(selected.a,selected.b);return selected||null;}
    var signature=[s.correlationUpdates,s._effGen||0,paths.length,g.width,g.height,inspection.x,inspection.y].join("|");
    if(inspection.signature!==signature){inspection.signature=signature;inspection.key=null;var best=64,x=inspection.x*g.width,y=inspection.y*g.height;
      paths.forEach(function(path){
        var previous=path.coincident?phasePathPoint(path,0,projection):path.from;
        var lastPoint=path.coincident?phasePathPoint(path,1,projection):path.to;
        for(var i=0;i<=path.particles.length;++i){
          var point=i<path.particles.length?path.particles[i]:lastPoint,ax=g.cx+previous.x*g.outer,ay=g.cy-previous.y*g.outer,bx=g.cx+point.x*g.outer,by=g.cy-point.y*g.outer,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),ex=x-ax-t*dx,ey=y-ay-t*dy,distance=ex*ex+ey*ey;
          if(distance<best){best=distance;inspection.key=pairKey(path.a,path.b);}
          previous=point;
        }
      });
    }
    return paths.find(function(path){return pairKey(path.a,path.b)===inspection.key;})||null;
  }
  function phasePairText(s,path){return path?String(s.config.speakers[path.a].name||"Ch "+(path.a+1))+" ↔ "+String(s.config.speakers[path.b].name||"Ch "+(path.b+1))+"   "+(path.value>=0?"+":"")+path.value.toFixed(2):"";}
  function computeCorrelationLinks(s,v,projection,g,liveRoot,liveGroup){
    v.phaseGeometry=v.phaseGeometry||[];
    var owner=liveRoot||s,slice=liveGroup||s,cfg=owner.config||s.config;
    if(s.members==null||!cfg.phaseColorStops||!mapped(owner,owner.frame)||owner.frame&&owner.frame.version<5){
      v.phaseGeometry[projection]=[];v.phaseSelected=v.phaseSelected||[];v.phaseSelected[projection]=null;
      if(v._phaseLinksCache)v._phaseLinksCache[projection]=null;
      return {paths:[],selected:null,wLinks:null};
    }
    var sourcePairs=correlationSourcePairs(owner),adj=effectiveAdjacency(slice,sourcePairs,cfg);
    var stops=cfg.phaseColorStops;
    var meta=sourcePairs&&renderedMetaMap?renderedMetaMap.get(sourcePairs):null;
    var corrRev=meta?("r:"+meta.rev):("d:"+(owner.correlationUpdates||0)+":"+sourcePairs.length);
    var stopsSig=owner._phaseStopsSig||(owner._phaseStopsSig=JSON.stringify(stops));
    var allMix=owner.allLinksMix!=null?owner.allLinksMix:(cfg.phaseAllLinks?1:0);
    var showExtra=allMix>1e-3,allMixQ=Math.round(allMix*255);
    var linksKey=projection+"|"+corrRev+"|"+allMixQ+"|"+(slice._effGen||0)+"|"+g.outer+"|"+stopsSig;
    var cacheList=v._phaseLinksCache||(v._phaseLinksCache=[]),cached=cacheList[projection];
    var paths,wLinks;
    if(cached&&cached.key===linksKey&&cached.sourcePairs===sourcePairs&&cached.speakers===cfg.speakers&&cached.stops===stops&&cached.members===s.members){
      paths=cached.paths;wLinks=cached.wLinks;
    }else{
      var geomKey=projection+"|"+(slice._effGen||0)+"|"+(showExtra?1:0)+"|"+g.outer+"|"+(slice.adjacencySignature||"");
      var geomCache=slice._pairGeomCache;
      if(!geomCache||geomCache.key!==geomKey||geomCache.speakers!==cfg.speakers||geomCache.members!==s.members){
        geomCache=slice._pairGeomCache={key:geomKey,speakers:cfg.speakers,members:s.members,map:new Map(),coincidentCounts:new Map()};
      }
      var geomMap=geomCache.map,coincidentCounts=geomCache.coincidentCounts;
      paths=[];
      var members=s.members,speakers=cfg.speakers,outer=g.outer;
      for(var i=0;i<sourcePairs.length;++i){
        var pair=sourcePairs[i];
        var presence=pair.presence==null?(pair.valid?1:0):pair.presence;
        if(!(presence>1e-3)||!Number.isFinite(pair.correlation))continue;
        var aIdx=pair.a,bIdx=pair.b;
        var aSp=speakers[aIdx],bSp=speakers[bIdx];
        if(!aSp||!bSp||aSp.lfe||bSp.lfe||!members.has(aIdx)||!members.has(bIdx))continue;
        var pKey=pairKey(aIdx,bIdx);
        var isAdj=adj.has(pKey);
        if(!isAdj&&!showExtra)continue;
        var effPres=isAdj?presence:(presence*allMix);
        if(!(effPres>1e-3))continue;
        var geom=geomMap.get(pKey);
        if(geom===undefined){
          var a=unitSpeaker(aSp),b=unitSpeaker(bSp);
          if(projection&&(a.z< -DIRECTION_EPSILON||b.z< -DIRECTION_EPSILON)){geomMap.set(pKey,null);continue;}
          var from={x:a.x,y:projection?Math.max(0,a.z):a.y},to={x:b.x,y:projection?Math.max(0,b.z):b.y},coincident=Math.hypot(from.x-to.x,from.y-to.y)<1e-3;
          var arc=coincident?null:correlationArc(slice,pair,from,to,projection,adj),ringRadius=10;
          if(coincident){var cKey=Math.round(from.x*1000)+":"+Math.round(from.y*1000),cCount=coincidentCounts.get(cKey)||0;coincidentCounts.set(cKey,cCount+1);ringRadius=10+cCount*4.5;}
          geom={from:from,to:to,control:coincident||arc?null:correlationCurve(from,to,projection),arc:arc,coincident:coincident,ringRadius:ringRadius};
          geomMap.set(pKey,geom);
        }
        if(!geom)continue;
        var hex=phaseColour(stops,pair.correlation);if(!hex)continue;
        var absVal=Math.min(1,Math.abs(pair.correlation)),strength=Math.pow(absVal,.82);
        paths.push(new PhaseLinkPath(aIdx,bIdx,geom.from,geom.to,geom.control,geom.arc,geom.coincident,geom.ringRadius,outer,hex,pair.correlation,strength,effPres,projection));
      }
      wLinks=null;
      cached=cacheList[projection]={key:linksKey,sourcePairs:sourcePairs,speakers:speakers,stops:stops,members:members,paths:paths,wLinks:null};
    }
    v.phaseGeometry[projection]=paths;
    if(!cfg.phaseMode&&v.phaseInspection&&v.phaseInspection[projection])delete v.phaseInspection[projection];
    var selected=cfg.phaseMode?inspectedPhasePath(slice,v,projection,paths,g):null;
    v.phaseSelected=v.phaseSelected||[];v.phaseSelected[projection]=selected;
    return {paths:paths,selected:selected,cache:cached};
  }
  function paintCorrelationLinksFast(ctx,paths,selected,light,g,reveal){
    if(!(reveal>1e-3)||!paths||!paths.length)return;
    var hasSelection=!!selected;
    ctx.save();ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowBlur=0;
    var curStroke="",curWidth=-1,curAlpha=-1;
    function strokeStyled(style,width,alpha){
      if(curStroke!==style){ctx.strokeStyle=style;curStroke=style;}
      if(curWidth!==width){ctx.lineWidth=width;curWidth=width;}
      if(curAlpha!==alpha){ctx.globalAlpha=alpha;curAlpha=alpha;}
      ctx.stroke();
    }
    function drawOne(path,isSelected){
      var dim=!isSelected&&hasSelection?.18:1,strength=path.strength;
      var fade=path.presence*reveal*dim;
      if(!(fade>1e-4))return;
      var coreWidth=isSelected?6.4:2.1+3.3*strength;
      var haloWidth=coreWidth+(isSelected?10.5:8.5+1.4*strength);
      var haloAlpha=(isSelected?(light?.24:.28):(light?.065+.165*strength:.078+.195*strength))*fade;
      var coreAlpha=(isSelected?.98:(light?.33+.64*strength:.31+.66*strength))*fade;
      tracePhaseLinkPath(ctx,path,g);
      strokeStyled(path.hex,haloWidth,haloAlpha);
      strokeStyled(path.hex,coreWidth,coreAlpha);
      if(isSelected||strength>.25){
        var filMix=isSelected?1:Math.min(1,(strength-.25)/.75);
        var filAlpha=(isSelected?(light?.76:.88):(light?.22+.44*filMix:.28+.54*filMix))*fade;
        strokeStyled(phaseFilamentColour(path.hex,light,isSelected),Math.max(1.2,coreWidth*.36),filAlpha);
      }
    }
    if(paths.length>24){
      // Batch large link sets (e.g. All mode) into compound paths per (color, width, alpha) bucket.
      var dim=hasSelection?.18:1,halos=Object.create(null),haloKeys=[],cores=Object.create(null),coreKeys=[],fils=Object.create(null),filKeys=[];
      for(var i=0;i<paths.length;++i){
        var path=paths[i];if(path===selected)continue;
        var strength=path.strength,fade=path.presence*reveal*dim;
        if(!(fade>1e-4))continue;
        var coreWidth=Math.round((2.1+3.3*strength)*4)*.25;
        var haloWidth=Math.round((coreWidth+8.5+1.4*strength)*2)*.5;
        var haloAlpha=Math.round((light?.065+.165*strength:.078+.195*strength)*fade*50)*.02;
        var coreAlpha=Math.round((light?.33+.64*strength:.31+.66*strength)*fade*50)*.02;
        if(haloAlpha>0){
          var hk=path.hex+"|"+haloWidth+"|"+haloAlpha,hb=halos[hk];
          if(!hb){hb=halos[hk]={style:path.hex,w:haloWidth,a:haloAlpha,list:[]};haloKeys.push(hk);}
          hb.list.push(path);
        }
        if(coreAlpha>0){
          var ck=path.hex+"|"+coreWidth+"|"+coreAlpha,cb=cores[ck];
          if(!cb){cb=cores[ck]={style:path.hex,w:coreWidth,a:coreAlpha,list:[]};coreKeys.push(ck);}
          cb.list.push(path);
        }
        if(strength>.25){
          var filMix=Math.min(1,(strength-.25)/.75);
          var filAlpha=Math.round((light?.22+.44*filMix:.28+.54*filMix)*fade*50)*.02;
          if(filAlpha>0){
            var fHex=phaseFilamentColour(path.hex,light,false),fW=Math.round(Math.max(1.2,coreWidth*.36)*4)*.25;
            var fk=fHex+"|"+fW+"|"+filAlpha,fb=fils[fk];
            if(!fb){fb=fils[fk]={style:fHex,w:fW,a:filAlpha,list:[]};filKeys.push(fk);}
            fb.list.push(path);
          }
        }
      }
      function flushBuckets(map,keys){
        for(var bi=0;bi<keys.length;++bi){
          var bucket=map[keys[bi]],items=bucket.list;
          ctx.beginPath();
          for(var pi=0;pi<items.length;++pi)appendPhaseLinkSubpath(ctx,items[pi],g);
          strokeStyled(bucket.style,bucket.w,bucket.a);
        }
      }
      flushBuckets(halos,haloKeys);
      flushBuckets(cores,coreKeys);
      flushBuckets(fils,filKeys);
      if(selected)drawOne(selected,true);
      ctx.restore();
      return;
    }
    var orderedPaths=paths;
    if(paths.length>1){
      var sorted=true;
      for(var si=1;si<paths.length;++si){if(paths[si].strength<paths[si-1].strength){sorted=false;break;}}
      if(!sorted)orderedPaths=paths.slice().sort(function(a,b){return a.strength-b.strength;});
    }
    for(var i=0;i<orderedPaths.length;++i){var p=orderedPaths[i];if(p!==selected)drawOne(p,false);}
    if(selected)drawOne(selected,true);
    ctx.restore();
  }
  function paintCorrelationLinks(s,v,ctx,projection,c,g,liveRoot,liveGroup,reveal,precomputed){
    var computed=precomputed||computeCorrelationLinks(s,v,projection,g,liveRoot,liveGroup);
    var paths=computed.paths,selected=computed.selected;
    if(!(reveal>1e-3)||!paths.length)return selected;
    var light=c.light!=null?c.light:(document.documentElement&&document.documentElement.getAttribute("data-theme")==="light");
    if(typeof ctx.getImageData==="function"){
      paintCorrelationLinksFast(ctx,paths,selected,light,g,reveal);
      return selected;
    }
    var casingBase=light?"rgba(244,241,232,0.88)":"rgba(14,14,14,0.82)";
    var hasSelection=!!selected;
    ctx.save();ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowBlur=0;
    function draw(path,isSelected){
      var dim=!isSelected&&hasSelection?.18:1,strength=path.strength;
      var fade=path.presence*reveal*dim;
      if(!(fade>1e-4))return;
      var coreWidth=isSelected?6.4:2.1+3.3*strength;
      var casingWidth=coreWidth+(isSelected?2.4:1.2+1.2*strength);
      var casingAlpha=(isSelected?.64:(light?.08+.46*strength:.08+.50*strength))*fade;
      var mistWidth=coreWidth+(isSelected?17:14.5+2*strength);
      var mistAlpha=(isSelected?(light?.07:.085):(light?.018+.044*strength:.022+.055*strength))*fade;
      var bloomWidth=coreWidth+(isSelected?12:10+1.2*strength);
      var bloomAlpha=(isSelected?(light?.12:.145):(light?.030+.078*strength:.036+.094*strength))*fade;
      var haloWidth=coreWidth+(isSelected?7.4:6.2+.6*strength);
      var haloAlpha=(isSelected?(light?.20:.24):(light?.052+.135*strength:.062+.160*strength))*fade;
      var coronaWidth=coreWidth+(isSelected?3.4:2.8+.4*strength);
      var coronaAlpha=(isSelected?(light?.32:.36):(light?.08+.20*strength:.09+.23*strength))*fade;
      var coreAlpha=(isSelected?.98:(light?.33+.64*strength:.31+.66*strength))*fade;
      tracePhaseLinkPath(ctx,path,g);
      ctx.strokeStyle=casingBase;ctx.lineWidth=casingWidth;ctx.globalAlpha=casingAlpha;ctx.stroke();
      ctx.strokeStyle=path.hex;ctx.lineWidth=mistWidth;ctx.globalAlpha=mistAlpha;ctx.stroke();
      ctx.strokeStyle=path.hex;ctx.lineWidth=bloomWidth;ctx.globalAlpha=bloomAlpha;ctx.stroke();
      ctx.strokeStyle=path.hex;ctx.lineWidth=haloWidth;ctx.globalAlpha=haloAlpha;ctx.stroke();
      ctx.strokeStyle=path.hex;ctx.lineWidth=coronaWidth;ctx.globalAlpha=coronaAlpha;ctx.stroke();
      ctx.strokeStyle=path.hex;ctx.lineWidth=coreWidth;ctx.globalAlpha=coreAlpha;ctx.stroke();
      if(isSelected||strength>.25){
        var filMix=isSelected?1:Math.min(1,(strength-.25)/.75);
        var filAlpha=(isSelected?(light?.76:.88):(light?.22+.44*filMix:.28+.54*filMix))*fade;
        ctx.strokeStyle=phaseFilamentColour(path.hex,light,isSelected);
        ctx.lineWidth=Math.max(1.2,coreWidth*.36);
        ctx.globalAlpha=filAlpha;
        ctx.stroke();
      }
    }
    var orderedPaths=paths.length>1&&paths.length<=256?paths.slice().sort(function(a,b){return a.strength-b.strength;}):paths;
    orderedPaths.forEach(function(path){if(path!==selected)draw(path,false);});if(selected)draw(selected,true);ctx.restore();return selected;
  }
  function paintPhaseLabels(s,ctx,speakers,selected,c,g,reveal){
    var fade=reveal==null?1:Math.max(0,Math.min(1,reveal));if(!(fade>1e-3))return;
    var light=c.light!=null?c.light:(document.documentElement&&document.documentElement.getAttribute("data-theme")==="light");
    var haloColour=light?"rgba(244,241,232,0.88)":"rgba(18,18,18,0.84)";
    var selectedKey=selected?pairKey(selected.a,selected.b):-1;
    var cacheHost=ctx.canvas||s,labelCache=cacheHost._nebulaPhaseLabelCache;
    var layoutKey=g.width+"|"+g.height+"|"+g.outer+"|"+g.projection+"|"+selectedKey+"|"+c.font+"|"+styleVersion;
    var fontSpec="500 10px "+c.font,ctxFontReady=false;
    function ensureCtxFont(){if(!ctxFontReady){if(ctx._chloraFont!==fontSpec){ctx.font=fontSpec;ctx._chloraFont=fontSpec;}ctx.textAlign="left";ctx.textBaseline="middle";ctx.lineJoin="round";ctx.lineCap="round";ctx.miterLimit=2;ctxFontReady=true;}}
    ctx.save();ctx.shadowBlur=0;
    var placedLabels;
    if(labelCache&&labelCache.key===layoutKey&&labelCache.speakers===speakers){
      placedLabels=labelCache.items;
    }else{
      ensureCtxFont();
      var occupied=[],height=12,limit=Math.min(32,Math.max(4,Math.floor(g.outer/4))),ordered=speakers.slice();
      function active(point){return selected&&point.channels.some(function(i){return i===selected.a||i===selected.b;});}
      ordered.sort(function(a,b){return Number(!!active(b))-Number(!!active(a));});
      var bottomLimit=selected?g.height-21:g.height-2;
      placedLabels=[];
      ordered.forEach(function(point){if(occupied.length>=limit&&!active(point))return;var names=point.channels.map(function(i){return String(s.config.speakers[i].name||"Ch "+(i+1));}),label=names.length>3?names[0]+" +"+(names.length-1):names.join("/"),max=Math.max(32,Math.min(100,g.width*.34));
        while(label.length>2&&ctx.measureText(label).width>max)label=label.slice(0,-2)+"…";var textW=ctx.measureText(label).width,width=textW+4,x=g.cx+point.x*g.outer,y=g.cy-point.y*g.outer,rawLen=Math.hypot(point.x,point.y),nx=rawLen>1e-3?point.x/rawLen:0,ny=rawLen>1e-3?-point.y/rawLen:-1,placed=null;
        var offsets=g.projection&&point.y<.05?[[0,13],[0,11],[nx*10,13],[nx*14,-13],[0,-14],[-nx*14,-13],[14,-13],[-14,-13],[0,-22]]:[[nx*13,ny*13],[nx*10,ny*10],[-nx*14,-ny*14],[nx*20,ny*20],[-nx*17,-ny*17],[14,-14],[-14,-14],[14,14],[-14,14],[0,-22]];
        offsets.some(function(offset){var left=x+offset[0]-(offset[0]<-2?width:offset[0]>2?0:width/2),top=y+offset[1]-height/2,box={left:left,top:top,right:left+width,bottom:top+height};if(left<2||top<2||box.right>g.width-2||box.bottom>bottomLimit||occupied.some(function(other){return box.left<other.right+2&&box.right>other.left-2&&box.top<other.bottom+1&&box.bottom>other.top-1;}))return false;placed=box;return true;});
        if(!placed)return;occupied.push(placed);
        placedLabels.push({label:label,tx:placed.left+2,ty:placed.top+height/2,isActive:!!active(point)});
      });
      cacheHost._nebulaPhaseLabelCache={key:layoutKey,speakers:speakers,items:placedLabels};
    }
    var canCacheLayer=!!(ctx.canvas&&typeof HTMLCanvasElement!=="undefined"&&ctx.canvas instanceof HTMLCanvasElement&&typeof document==="object"&&document.createElement&&typeof ctx.drawImage==="function"&&g.backingWidth>0&&g.backingHeight>0);
    if(canCacheLayer&&placedLabels.length){
      var layerKey=layoutKey+"|"+g.backingWidth+"|"+g.backingHeight+"|"+haloColour+"|"+c.ink+"|"+(selected?1:0);
      var layer=cacheHost._nebulaPhaseLabelLayer;
      if(!layer||layer.key!==layerKey||layer.speakers!==speakers){
        var lc=layer&&layer.canvas||document.createElement("canvas");
        if(lc.width!==g.backingWidth)lc.width=g.backingWidth;
        if(lc.height!==g.backingHeight)lc.height=g.backingHeight;
        var lctx=lc.getContext("2d");
        if(lctx){
          lctx.setTransform(g.backingWidth/g.width,0,0,g.backingHeight/g.height,0,0);
          lctx.clearRect(0,0,g.width,g.height);
          lctx.shadowBlur=0;if(lctx._chloraFont!==fontSpec){lctx.font=fontSpec;lctx._chloraFont=fontSpec;}lctx.textAlign="left";lctx.textBaseline="middle";lctx.lineJoin="round";lctx.lineCap="round";lctx.miterLimit=2;
          for(var li=0;li<placedLabels.length;++li){
            var item=placedLabels[li],alpha=item.isActive?1:selected?.54:.88;
            lctx.globalAlpha=alpha;lctx.strokeStyle=haloColour;lctx.lineWidth=3;
            if(typeof lctx.strokeText==="function")lctx.strokeText(item.label,item.tx,item.ty);
            lctx.fillStyle=c.ink;lctx.fillText(item.label,item.tx,item.ty);
          }
          layer=cacheHost._nebulaPhaseLabelLayer={key:layerKey,speakers:speakers,canvas:lc};
        }else{layer=null;}
      }
      if(layer&&layer.canvas){
        ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fade;ctx.drawImage(layer.canvas,0,0);ctx.restore();
      }
    }else if(placedLabels.length){
      ensureCtxFont();
      for(var li=0;li<placedLabels.length;++li){
        var item=placedLabels[li],alpha=(item.isActive?1:selected?.54:.88)*fade;
        ctx.globalAlpha=alpha;ctx.strokeStyle=haloColour;ctx.lineWidth=3;
        if(typeof ctx.strokeText==="function")ctx.strokeText(item.label,item.tx,item.ty);
        ctx.fillStyle=c.ink;ctx.fillText(item.label,item.tx,item.ty);
      }
    }
    if(selected){
      ensureCtxFont();
      var a=String(s.config.speakers[selected.a].name||"Ch "+(selected.a+1)),b=String(s.config.speakers[selected.b].name||"Ch "+(selected.b+1)),value=(selected.value>=0?"+":"")+selected.value.toFixed(2),readout=a+" ↔ "+b+"   "+value;
      var padX=8,dotSpan=10,pillH=17,pillR=pillH*.5;
      while(ctx.measureText(readout).width+padX*2+dotSpan>g.width-8&&(a.length>3||b.length>3)){if(a.length>=b.length&&a.length>3)a=a.slice(0,-2)+"…";else b=b.slice(0,-2)+"…";readout=a+" ↔ "+b+"   "+value;}
      var pillW=Math.min(g.width-6,ctx.measureText(readout).width+padX*2+dotSpan),left=(g.width-pillW)*.5,top=g.height-pillH-2,cy=top+pillR;
      ctx.beginPath();ctx.moveTo(left+pillR,top);ctx.lineTo(left+pillW-pillR,top);ctx.arc(left+pillW-pillR,cy,pillR,-Math.PI*.5,Math.PI*.5);ctx.lineTo(left+pillR,top+pillH);ctx.arc(left+pillR,cy,pillR,Math.PI*.5,Math.PI*1.5);ctx.closePath();
      ctx.globalAlpha=.92*fade;ctx.fillStyle=light?"rgba(232,229,218,0.94)":"rgba(28,28,28,0.90)";ctx.fill();
      ctx.globalAlpha=.72*fade;ctx.strokeStyle=c.grid;ctx.lineWidth=.8;ctx.stroke();
      ctx.beginPath();ctx.arc(left+padX+3,cy,3,0,2*Math.PI);ctx.globalAlpha=fade;ctx.fillStyle=selected.hex;ctx.fill();
      ctx.fillStyle=c.ink;ctx.fillText(readout,left+padX+dotSpan,cy);
    }
    ctx.restore();ctx._chloraFont="";
  }
  // Dedicated per-Nebula OffscreenCanvas Render Worker + pan/zoom-invariant backing plan.
  // Moves 100% of Nebula Canvas2D rendering (cloud contours, outline, cached
  // static chrome layer, and 3-pass Phase links/labels) off the WebContent main
  // thread when transferControlToOffscreen() is supported, while keeping a full
  // main-thread fallback for mock DOM and older engines.
  var INLINE_PIXEL_BUDGET = 1500000;
  var EXPANDED_PIXEL_BUDGET = 3000000;
  var GPU_STAGE_INLINE_PIXEL_BUDGET = 500000;
  var GPU_STAGE_EXPANDED_PIXEL_BUDGET = 1000000;
  var EMPTY_CLOUD_SHAPES = [];

  // Single container-level WebGL2 GPU MBO-Gaussian + 4-Tap Cubic B-Spline
  // Cloud & Slow-Outline renderer. One WebGL2 context per .nebula-details (5
  // slices) or .nebula-plots (2 slices) renders all slices in a single pass via
  // gl.viewport + gl.scissor, eliminating Canvas2D PathFiller / OffscreenCanvas
  // IPC stalls while matching HEAD silhouette IoU > 0.96 at full Retina 60+ FPS.
  var GPU_FULLSCREEN_VS = "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}";
  var GPU_BLUR_FS = "#version 300 es\nprecision highp float;uniform sampler2D uSrc;uniform vec2 uDir;uniform int uRadius;uniform float uWeights[7];uniform float uTexSize;uniform float uScale;out vec4 fragColor;void main(){vec2 uv=gl_FragCoord.xy/uTexSize;vec4 sum=texture(uSrc,uv)*uWeights[0];for(int i=1;i<=6;++i){if(i>uRadius)break;vec2 off=uDir*float(i);sum+=(texture(uSrc,uv+off)+texture(uSrc,uv-off))*uWeights[i];}fragColor=sum*uScale;}";
  var GPU_COMPOSITE_FS = [
    "#version 300 es",
    "precision highp float;",
    "uniform sampler2D uBands0;",
    "uniform sampler2D uBands1;",
    "uniform sampler2D uContour;",
    "uniform vec4 uViewport;",
    "uniform vec2 uCssSize;",
    "uniform vec2 uOrigin;",
    "uniform float uPixel;",
    "uniform float uDpr;",
    "uniform vec2 uCenter;",
    "uniform float uOuter;",
    "uniform int uProjection;",
    "uniform int uDrawCloud;",
    "uniform int uDrawOutline;",
    "uniform int uHasBands0;",
    "uniform int uHasBands1;",
    "uniform float uMaxGridY;",
    "uniform vec3 uSurfaceColor;",
    "uniform int uOpaque;",
    "uniform vec3 uBandColors[8];",
    "uniform float uBandAlphas[8];",
    "uniform float uContourOpacity;",
    "uniform vec3 uOutlineFill;",
    "uniform float uOutlineFillAlpha;",
    "uniform vec3 uOutlineCasing;",
    "uniform vec3 uOutlineCore;",
    "uniform float uCloudThreshold;",
    "uniform float uContourThreshold;",
    "uniform float uTexSize;",
    "out vec4 fragColor;",
    "vec4 sampleBicubic(sampler2D tex, vec2 g){",
    "  vec2 i=floor(g),f=g-i,omf=1.0-f,f2=f*f,f3=f2*f;",
    "  vec2 w0=(omf*omf*omf)/6.0;",
    "  vec2 w1=(3.0*f3-6.0*f2+4.0)/6.0;",
    "  vec2 w2=(-3.0*f3+3.0*f2+3.0*f+1.0)/6.0;",
    "  vec2 w3=f3/6.0;",
    "  vec2 s0=w0+w1,s1=w2+w3;",
    "  vec2 uv0=(i-1.0+w1/s0+0.5)/uTexSize;",
    "  vec2 uv1=(i+1.0+w3/s1+0.5)/uTexSize;",
    "  vec4 t00=texture(tex,vec2(uv0.x,uv0.y));",
    "  vec4 t10=texture(tex,vec2(uv1.x,uv0.y));",
    "  vec4 t01=texture(tex,vec2(uv0.x,uv1.y));",
    "  vec4 t11=texture(tex,vec2(uv1.x,uv1.y));",
    "  return (t00*s0.x+t10*s1.x)*s0.y+(t01*s0.x+t11*s1.x)*s1.y;",
    "}",
    "float bandCoverage(float val, float thresh){",
    "  float d=val-thresh;",
    "  float fw=max(length(vec2(dFdx(val),dFdy(val))),1e-5);",
    "  return smoothstep(-0.5,0.5,d/fw);",
    "}",
    "vec4 blendOver(vec4 dst, vec3 col, float a){",
    "  return vec4(col*a,a)+dst*(1.0-a);",
    "}",
    "void main(){",
    "  vec2 localBack=gl_FragCoord.xy-uViewport.xy;",
    "  vec2 css=vec2((localBack.x/uViewport.z)*uCssSize.x,((uViewport.w-localBack.y)/uViewport.w)*uCssSize.y);",
    "  vec2 g=(css-uOrigin)/uPixel;",
    "  if(g.x<-1.0||g.x>uTexSize||g.y<-1.0||g.y>uMaxGridY){",
    "    fragColor=uOpaque!=0?vec4(uSurfaceColor,1.0):vec4(0.0);",
    "    return;",
    "  }",
    "  float rCss=length(css-uCenter);",
    "  if(rCss>uOuter*1.24){",
    "    fragColor=uOpaque!=0?vec4(uSurfaceColor,1.0):vec4(0.0);",
    "    return;",
    "  }",
    "  vec4 acc=vec4(0.0);",
    "  if(uDrawCloud!=0){",
    "    if(uHasBands0!=0){",
    "      vec4 b03=sampleBicubic(uBands0,g);",
    "      if(uBandAlphas[0]>0.0)acc=blendOver(acc,uBandColors[0],bandCoverage(b03.r,uCloudThreshold)*uBandAlphas[0]);",
    "      if(uBandAlphas[1]>0.0)acc=blendOver(acc,uBandColors[1],bandCoverage(b03.g,uCloudThreshold)*uBandAlphas[1]);",
    "      if(uBandAlphas[2]>0.0)acc=blendOver(acc,uBandColors[2],bandCoverage(b03.b,uCloudThreshold)*uBandAlphas[2]);",
    "      if(uBandAlphas[3]>0.0)acc=blendOver(acc,uBandColors[3],bandCoverage(b03.a,uCloudThreshold)*uBandAlphas[3]);",
    "    }",
    "    if(uHasBands1!=0){",
    "      vec4 b47=sampleBicubic(uBands1,g);",
    "      if(uBandAlphas[4]>0.0)acc=blendOver(acc,uBandColors[4],bandCoverage(b47.r,uCloudThreshold)*uBandAlphas[4]);",
    "      if(uBandAlphas[5]>0.0)acc=blendOver(acc,uBandColors[5],bandCoverage(b47.g,uCloudThreshold)*uBandAlphas[5]);",
    "      if(uBandAlphas[6]>0.0)acc=blendOver(acc,uBandColors[6],bandCoverage(b47.b,uCloudThreshold)*uBandAlphas[6]);",
    "      if(uBandAlphas[7]>0.0)acc=blendOver(acc,uBandColors[7],bandCoverage(b47.a,uCloudThreshold)*uBandAlphas[7]);",
    "    }",
    "  }",
    "  if(uDrawOutline!=0&&uContourOpacity>0.0){",
    "    float aaCss=0.5/uDpr;",
    "    float clipMask=1.0-smoothstep(uOuter-aaCss,uOuter+aaCss,rCss);",
    "    if(uProjection!=0)clipMask*=1.0-smoothstep(uCenter.y-aaCss,uCenter.y+aaCss,css.y);",
    "    if(clipMask>0.0){",
    "      float cVal=sampleBicubic(uContour,g).r;",
    "      float gradBack=length(vec2(dFdx(cVal),dFdy(cVal)));",
    "      float gradGrid=gradBack*(uPixel/uDpr);",
    "      float flatFade=smoothstep(0.015,0.06,gradGrid);",
    "      float distCss=(cVal-uContourThreshold)/max(gradBack*uDpr,1e-4);",
    "      float fillCov=smoothstep(-aaCss,aaCss,distCss)*clipMask;",
    "      if(fillCov>0.0)acc=blendOver(acc,uOutlineFill,fillCov*uContourOpacity*uOutlineFillAlpha);",
    "      float absD=abs(distCss);",
    "      float caseCov=(1.0-smoothstep(1.125-aaCss,1.125+aaCss,absD))*clipMask*flatFade;",
    "      if(caseCov>0.0)acc=blendOver(acc,uOutlineCasing,caseCov*uContourOpacity);",
    "      float coreCov=(1.0-smoothstep(0.5-aaCss,0.5+aaCss,absD))*clipMask*flatFade;",
    "      if(coreCov>0.0)acc=blendOver(acc,uOutlineCore,coreCov*uContourOpacity);",
    "    }",
    "  }",
    "  fragColor=uOpaque!=0?vec4(acc.rgb+uSurfaceColor*(1.0-acc.a),1.0):acc;",
    "}"
  ].join("\n");

  var GPU_WGSL_BLUR = [
    "struct BlurUniforms {",
    "  dirTexScale: vec4<f32>,",
    "  weights0: vec4<f32>,",
    "  weights1: vec4<f32>,",
    "};",
    "@group(0) @binding(0) var<uniform> u: BlurUniforms;",
    "@group(0) @binding(1) var uSamp: sampler;",
    "@group(0) @binding(2) var uSrc: texture_2d<f32>;",
    "@vertex",
    "fn vsMain(@builtin(vertex_index) vid: u32) -> @builtin(position) vec4<f32> {",
    "  let p = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));",
    "  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);",
    "}",
    "fn blurWeight(i: i32) -> f32 {",
    "  switch (i) {",
    "    case 0: { return u.weights0.x; }",
    "    case 1: { return u.weights0.y; }",
    "    case 2: { return u.weights0.z; }",
    "    case 3: { return u.weights0.w; }",
    "    case 4: { return u.weights1.x; }",
    "    case 5: { return u.weights1.y; }",
    "    case 6: { return u.weights1.z; }",
    "    default: { return 0.0; }",
    "  }",
    "}",
    "@fragment",
    "fn fsMain(@builtin(position) fragPos: vec4<f32>) -> @location(0) vec4<f32> {",
    "  let texSize = u.dirTexScale.z;",
    "  let dir = u.dirTexScale.xy;",
    "  let scale = u.dirTexScale.w;",
    "  let radius = i32(u.weights1.w + 0.5);",
    "  let uv = fragPos.xy / texSize;",
    "  var sum = textureSampleLevel(uSrc, uSamp, uv, 0.0) * u.weights0.x;",
    "  for (var i: i32 = 1; i <= 6; i = i + 1) {",
    "    if (i > radius) { break; }",
    "    let off = dir * f32(i);",
    "    let w = blurWeight(i);",
    "    sum = sum + (textureSampleLevel(uSrc, uSamp, uv + off, 0.0) + textureSampleLevel(uSrc, uSamp, uv - off, 0.0)) * w;",
    "  }",
    "  return sum * scale;",
    "}"
  ].join("\n");

  var GPU_WGSL_BLUR_DUAL = [
    "struct BlurUniforms {",
    "  dirTexScale: vec4<f32>,",
    "  weights0: vec4<f32>,",
    "  weights1: vec4<f32>,",
    "};",
    "@group(0) @binding(0) var<uniform> u: BlurUniforms;",
    "@group(0) @binding(1) var uSamp: sampler;",
    "@group(0) @binding(2) var uSrc0: texture_2d<f32>;",
    "@group(0) @binding(3) var uSrc1: texture_2d<f32>;",
    "struct DualOut {",
    "  @location(0) c0: vec4<f32>,",
    "  @location(1) c1: vec4<f32>,",
    "};",
    "@vertex",
    "fn vsMain(@builtin(vertex_index) vid: u32) -> @builtin(position) vec4<f32> {",
    "  let p = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));",
    "  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);",
    "}",
    "fn blurWeight(i: i32) -> f32 {",
    "  switch (i) {",
    "    case 0: { return u.weights0.x; }",
    "    case 1: { return u.weights0.y; }",
    "    case 2: { return u.weights0.z; }",
    "    case 3: { return u.weights0.w; }",
    "    case 4: { return u.weights1.x; }",
    "    case 5: { return u.weights1.y; }",
    "    case 6: { return u.weights1.z; }",
    "    default: { return 0.0; }",
    "  }",
    "}",
    "@fragment",
    "fn fsMain(@builtin(position) fragPos: vec4<f32>) -> DualOut {",
    "  let texSize = u.dirTexScale.z;",
    "  let dir = u.dirTexScale.xy;",
    "  let scale = u.dirTexScale.w;",
    "  let radius = i32(u.weights1.w + 0.5);",
    "  let uv = fragPos.xy / texSize;",
    "  var s0 = textureSampleLevel(uSrc0, uSamp, uv, 0.0) * u.weights0.x;",
    "  var s1 = textureSampleLevel(uSrc1, uSamp, uv, 0.0) * u.weights0.x;",
    "  for (var i: i32 = 1; i <= 6; i = i + 1) {",
    "    if (i > radius) { break; }",
    "    let off = dir * f32(i);",
    "    let w = blurWeight(i);",
    "    s0 = s0 + (textureSampleLevel(uSrc0, uSamp, uv + off, 0.0) + textureSampleLevel(uSrc0, uSamp, uv - off, 0.0)) * w;",
    "    s1 = s1 + (textureSampleLevel(uSrc1, uSamp, uv + off, 0.0) + textureSampleLevel(uSrc1, uSamp, uv - off, 0.0)) * w;",
    "  }",
    "  var out: DualOut;",
    "  out.c0 = s0 * scale;",
    "  out.c1 = s1 * scale;",
    "  return out;",
    "}"
  ].join("\n");

  var GPU_WGSL_COMPOSITE = [
    "struct CompositeUniforms {",
    "  viewport: vec4<f32>,",
    "  cssOrigin: vec4<f32>,",
    "  geom0: vec4<f32>,",
    "  geom1: vec4<f32>,",
    "  flags0: vec4<f32>,",
    "  flags1: vec4<f32>,",
    "  surfaceColor: vec4<f32>,",
    "  outlineFill: vec4<f32>,",
    "  outlineCasing: vec4<f32>,",
    "  outlineCore: vec4<f32>,",
    "  bandColors: array<vec4<f32>, 8>,",
    "};",
    "@group(0) @binding(0) var<uniform> u: CompositeUniforms;",
    "@group(0) @binding(1) var uSamp: sampler;",
    "@group(0) @binding(2) var uBands0: texture_2d<f32>;",
    "@group(0) @binding(3) var uBands1: texture_2d<f32>;",
    "@group(0) @binding(4) var uContour: texture_2d<f32>;",
    "@vertex",
    "fn vsMain(@builtin(vertex_index) vid: u32) -> @builtin(position) vec4<f32> {",
    "  let p = vec2<f32>(f32((vid << 1u) & 2u), f32(vid & 2u));",
    "  return vec4<f32>(p * 2.0 - 1.0, 0.0, 1.0);",
    "}",
    "fn sampleBicubic(tex: texture_2d<f32>, g: vec2<f32>, texSize: f32) -> vec4<f32> {",
    "  let i = floor(g);",
    "  let f = g - i;",
    "  let omf = 1.0 - f;",
    "  let f2 = f * f;",
    "  let f3 = f2 * f;",
    "  let w0 = (omf * omf * omf) / 6.0;",
    "  let w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;",
    "  let w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;",
    "  let w3 = f3 / 6.0;",
    "  let s0 = w0 + w1;",
    "  let s1 = w2 + w3;",
    "  let uv0 = (i - 1.0 + w1 / s0 + 0.5) / texSize;",
    "  let uv1 = (i + 1.0 + w3 / s1 + 0.5) / texSize;",
    "  let t00 = textureSampleLevel(tex, uSamp, vec2<f32>(uv0.x, uv0.y), 0.0);",
    "  let t10 = textureSampleLevel(tex, uSamp, vec2<f32>(uv1.x, uv0.y), 0.0);",
    "  let t01 = textureSampleLevel(tex, uSamp, vec2<f32>(uv0.x, uv1.y), 0.0);",
    "  let t11 = textureSampleLevel(tex, uSamp, vec2<f32>(uv1.x, uv1.y), 0.0);",
    "  return (t00 * s0.x + t10 * s1.x) * s0.y + (t01 * s0.x + t11 * s1.x) * s1.y;",
    "}",
    "fn bandCoverage(val: f32, thresh: f32) -> f32 {",
    "  let d = val - thresh;",
    "  let fw = max(length(vec2<f32>(dpdx(val), dpdy(val))), 1e-5);",
    "  return smoothstep(-0.5, 0.5, d / fw);",
    "}",
    "fn blendOver(dst: vec4<f32>, col: vec3<f32>, a: f32) -> vec4<f32> {",
    "  return vec4<f32>(col * a, a) + dst * (1.0 - a);",
    "}",
    "@fragment",
    "fn fsMain(@builtin(position) fragPos: vec4<f32>) -> @location(0) vec4<f32> {",
    "  let localBack = fragPos.xy - u.viewport.xy;",
    "  let css = vec2<f32>((localBack.x / u.viewport.z) * u.cssOrigin.x, (localBack.y / u.viewport.w) * u.cssOrigin.y);",
    "  let g = (css - u.cssOrigin.zw) / u.geom0.x;",
    "  let texSize = u.flags1.z;",
    "  let maxGridY = u.geom1.y;",
    "  let outer = u.geom1.x;",
    "  let center = u.geom0.zw;",
    "  let rCss = length(css - center);",
    "  let inBounds = !(g.x < -1.0 || g.x > texSize || g.y < -1.0 || g.y > maxGridY) && (rCss <= outer * 1.24);",
    "  let opaque = u.flags1.y > 0.5;",
    "  let drawCloud = u.flags0.y > 0.5;",
    "  let drawOutline = u.flags0.z > 0.5;",
    "  let hasBands0 = u.flags0.w > 0.5;",
    "  let hasBands1 = u.flags1.x > 0.5;",
    "  let projection = u.flags0.x > 0.5;",
    "  let cloudThreshold = u.geom1.z;",
    "  let contourThreshold = u.geom1.w;",
    "  let contourOpacity = u.flags1.w;",
    "  let dpr = u.geom0.y;",
    "  let pixel = u.geom0.x;",
    "  var acc = vec4<f32>(0.0);",
    "  if (drawCloud) {",
    "    if (hasBands0) {",
    "      let b03 = sampleBicubic(uBands0, g, texSize);",
    "      if (u.bandColors[0].w > 0.0) { acc = blendOver(acc, u.bandColors[0].rgb, bandCoverage(b03.r, cloudThreshold) * u.bandColors[0].w); }",
    "      if (u.bandColors[1].w > 0.0) { acc = blendOver(acc, u.bandColors[1].rgb, bandCoverage(b03.g, cloudThreshold) * u.bandColors[1].w); }",
    "      if (u.bandColors[2].w > 0.0) { acc = blendOver(acc, u.bandColors[2].rgb, bandCoverage(b03.b, cloudThreshold) * u.bandColors[2].w); }",
    "      if (u.bandColors[3].w > 0.0) { acc = blendOver(acc, u.bandColors[3].rgb, bandCoverage(b03.a, cloudThreshold) * u.bandColors[3].w); }",
    "    }",
    "    if (hasBands1) {",
    "      let b47 = sampleBicubic(uBands1, g, texSize);",
    "      if (u.bandColors[4].w > 0.0) { acc = blendOver(acc, u.bandColors[4].rgb, bandCoverage(b47.r, cloudThreshold) * u.bandColors[4].w); }",
    "      if (u.bandColors[5].w > 0.0) { acc = blendOver(acc, u.bandColors[5].rgb, bandCoverage(b47.g, cloudThreshold) * u.bandColors[5].w); }",
    "      if (u.bandColors[6].w > 0.0) { acc = blendOver(acc, u.bandColors[6].rgb, bandCoverage(b47.b, cloudThreshold) * u.bandColors[6].w); }",
    "      if (u.bandColors[7].w > 0.0) { acc = blendOver(acc, u.bandColors[7].rgb, bandCoverage(b47.a, cloudThreshold) * u.bandColors[7].w); }",
    "    }",
    "  }",
    "  if (drawOutline && contourOpacity > 0.0) {",
    "    let cVal = sampleBicubic(uContour, g, texSize).r;",
    "    let gradBack = length(vec2<f32>(dpdx(cVal), dpdy(cVal)));",
    "    let aaCss = 0.5 / dpr;",
    "    var clipMask = 1.0 - smoothstep(outer - aaCss, outer + aaCss, rCss);",
    "    if (projection) {",
    "      clipMask = clipMask * (1.0 - smoothstep(center.y - aaCss, center.y + aaCss, css.y));",
    "    }",
    "    if (inBounds && clipMask > 0.0) {",
    "      let gradGrid = gradBack * (pixel / dpr);",
    "      let flatFade = smoothstep(0.015, 0.06, gradGrid);",
    "      let distCss = (cVal - contourThreshold) / max(gradBack * dpr, 1e-4);",
    "      let fillCov = smoothstep(-aaCss, aaCss, distCss) * clipMask;",
    "      if (fillCov > 0.0) { acc = blendOver(acc, u.outlineFill.rgb, fillCov * contourOpacity * u.outlineFill.w); }",
    "      let absD = abs(distCss);",
    "      let caseCov = (1.0 - smoothstep(1.125 - aaCss, 1.125 + aaCss, absD)) * clipMask * flatFade;",
    "      if (caseCov > 0.0) { acc = blendOver(acc, u.outlineCasing.rgb, caseCov * contourOpacity); }",
    "      let coreCov = (1.0 - smoothstep(0.5 - aaCss, 0.5 + aaCss, absD)) * clipMask * flatFade;",
    "      if (coreCov > 0.0) { acc = blendOver(acc, u.outlineCore.rgb, coreCov * contourOpacity); }",
    "    }",
    "  }",
    "  let slotAlpha = u.surfaceColor.w;",
    "  if (!inBounds) {",
    "    return select(vec4<f32>(0.0), vec4<f32>(u.surfaceColor.rgb * slotAlpha, slotAlpha), opaque);",
    "  }",
    "  let outCol = select(acc, vec4<f32>(acc.rgb + u.surfaceColor.rgb * (1.0 - acc.a), 1.0), opaque);",
    "  return outCol * slotAlpha;",
    "}"
  ].join("\n");

  function gpuGaussianKernel(sigma) {
    var weights = new Float32Array(7);
    if (sigma <= .05) { weights[0] = 1; return { radius: 0, weights: weights }; }
    var radius = Math.min(6, Math.max(1, Math.ceil(sigma * 2.5))), sum = 1;
    weights[0] = 1;
    for (var i = 1; i <= radius; ++i) {
      var w = Math.exp(-.5 * (i * i) / (sigma * sigma));
      weights[i] = w; sum += 2 * w;
    }
    for (var j = 0; j <= radius; ++j) weights[j] /= sum;
    return { radius: radius, weights: weights };
  }
  var GPU_CLOUD_KERNEL = gpuGaussianKernel(0.95);
  var GPU_CONTOUR_KERNEL = gpuGaussianKernel(1.1);
  var GPU_CLOUD_KERNEL_96 = gpuGaussianKernel(0.45);
  var GPU_CONTOUR_KERNEL_96 = gpuGaussianKernel(0.55);
  var GPU_CLOUD_KERNEL_64 = gpuGaussianKernel(0.32);
  var GPU_CONTOUR_KERNEL_64 = gpuGaussianKernel(0.37);
  var GPU_CLOUD_THRESHOLD = 0.96;
  var GPU_CONTOUR_THRESHOLD = 1.03;
  function gpuKernelsForSide(texSide) {
    if (texSide === 64) return { cloud: GPU_CLOUD_KERNEL_64, contour: GPU_CONTOUR_KERNEL_64 };
    if (texSide === 96) return { cloud: GPU_CLOUD_KERNEL_96, contour: GPU_CONTOUR_KERNEL_96 };
    return { cloud: GPU_CLOUD_KERNEL, contour: GPU_CONTOUR_KERNEL };
  }

  var nebulaWgpuFallbackCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function getNebulaWgpuCached(hub, device, key, factory) {
    if (hub && typeof hub.createCachedWebGpuPipeline === "function") {
      return hub.createCachedWebGpuPipeline(key, factory);
    }
    if (nebulaWgpuFallbackCache && device) {
      var map = nebulaWgpuFallbackCache.get(device);
      if (!map) { map = Object.create(null); nebulaWgpuFallbackCache.set(device, map); }
      if (map[key]) return map[key];
      var created = factory(device);
      map[key] = created;
      return created;
    }
    return factory(device);
  }
  function mountGpuStageCanvas(container, canvas) {
    var host = null;
    if (typeof document.createElement === "function") {
      host = document.createElement("div");
      host.className = "nebula-gl-stage-host";
      host.setAttribute("aria-hidden", "true");
      if (typeof host.attachShadow === "function") {
        var sr = host.attachShadow({ mode: "closed" });
        var stEl = document.createElement("style");
        stEl.textContent = ":host{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;display:block;}canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;}";
        sr.appendChild(stEl);
        sr.appendChild(canvas);
        if (container.firstChild) container.insertBefore(host, container.firstChild);
        else container.appendChild(host);
      } else {
        host = null;
        if (container.firstChild) container.insertBefore(canvas, container.firstChild);
        else container.appendChild(canvas);
      }
    } else {
      if (container.firstChild) container.insertBefore(canvas, container.firstChild);
      else container.appendChild(canvas);
    }
    return host;
  }
  function queueWebGpuBlur(st, isR, slot, srcBgKey, pingView, dstView, kernel, minY, maxY, srcScale) {
    var tSide = st.texSide || SIDE;
    var rad = kernel.radius || 0;
    var bMinY = minY != null ? Math.max(0, (minY | 0) - rad) : 0;
    var bMaxY = maxY != null ? Math.min(tSide - 1, (maxY | 0) + rad) : tSide - 1;
    var pMinY = Math.max(0, bMinY - rad), pMaxY = Math.min(tSide - 1, bMaxY + rad);
    var idx = st._pendingBlurCount;
    var jobs = st._pendingBlurs;
    if (idx >= jobs.length) {
      jobs.push({ isR: false, slot: null, srcBgKey: "", pingView: null, dstView: null, kernel: null, pMinY: 0, pMaxY: 0, bMinY: 0, bMaxY: 0, srcScale: 1 });
    }
    var job = jobs[idx];
    job.isR = !!isR; job.slot = slot; job.srcBgKey = srcBgKey; job.pingView = pingView; job.dstView = dstView;
    job.kernel = kernel; job.pMinY = pMinY; job.pMaxY = pMaxY; job.bMinY = bMinY; job.bMaxY = bMaxY; job.srcScale = srcScale || 1.0;
    st._pendingBlurCount = idx + 1;
  }
  function acquireNebulaSwapView(st) {
    if (!st || !st.wgpuCtx || !st.device) return null;
    for (var attempt = 0; attempt < 2; ++attempt) {
      try {
        var tex = st.wgpuCtx.getCurrentTexture();
        if (tex && (tex.width == null || tex.width > 0) && (tex.height == null || tex.height > 0)) {
          return tex.createView();
        }
      } catch (_) {}
      if (attempt === 0) {
        try {
          st.wgpuCtx.configure({
            device: st.device,
            format: st.format,
            alphaMode: st.opaque ? "opaque" : "premultiplied"
          });
          st._primeRemaining = Math.max(st._primeRemaining || 0, 3);
        } catch (__) {
          return null;
        }
      }
    }
    return null;
  }

  function flushWebGpuBlurs(st, encoder) {
    var count = st._pendingBlurCount | 0;
    if (count <= 0) return false;
    st._pendingBlurCount = 0;
    var tSide = st.texSide || SIDE;
    var stride = st.blurStride, strideF = stride >> 2;
    var neededDraws = count * 2;
    if (neededDraws > st.maxBlurDraws) {
      // Grow dynamic blur uniform buffer cleanly if ever exceeded.
      var newMax = neededDraws;
      var newBuf = st.device.createBuffer({ size: newMax * stride, usage: st.uboUsage });
      try { st.blurUboBuf.destroy(); } catch (_) {}
      st.blurUboBuf = newBuf;
      st.blurCpuBuf = new Float32Array(newMax * strideF);
      st.maxBlurDraws = newMax;
      st._rebuildBlurBindGroups();
    }
    var cpu = st.blurCpuBuf;
    var jobs = st._pendingBlurs;
    var zeroClear = { r: 0, g: 0, b: 0, a: 0 };
    var canDual = !!(st.blurDualRgbaPipeline && st.pingDualBg);
    for (var ji = 0; ji < count; ++ji) {
      var jb = jobs[ji], w = jb.kernel.weights, rad = jb.kernel.radius || 0;
      var oH = (ji * 2) * strideF;
      cpu[oH] = 1 / tSide; cpu[oH + 1] = 0; cpu[oH + 2] = tSide; cpu[oH + 3] = jb.srcScale;
      cpu[oH + 4] = w[0]; cpu[oH + 5] = w[1]; cpu[oH + 6] = w[2]; cpu[oH + 7] = w[3];
      cpu[oH + 8] = w[4]; cpu[oH + 9] = w[5]; cpu[oH + 10] = w[6]; cpu[oH + 11] = rad;
      var oV = (ji * 2 + 1) * strideF;
      cpu[oV] = 0; cpu[oV + 1] = 1 / tSide; cpu[oV + 2] = tSide; cpu[oV + 3] = 1.0;
      cpu[oV + 4] = w[0]; cpu[oV + 5] = w[1]; cpu[oV + 6] = w[2]; cpu[oV + 7] = w[3];
      cpu[oV + 8] = w[4]; cpu[oV + 9] = w[5]; cpu[oV + 10] = w[6]; cpu[oV + 11] = rad;
    }
    st.device.queue.writeBuffer(st.blurUboBuf, 0, cpu.buffer, cpu.byteOffset, neededDraws * stride);
    for (var pj = 0; pj < count; ++pj) {
      var jb2 = jobs[pj];
      // Merge adjacent raw0 + raw1 RGBA cloud blurs for the same slot into one dual-MRT
      // H+V pass with loadOp:"clear" (50% fewer RenderPasses and zero TBDR tile loads).
      if (canDual && !jb2.isR && jb2.srcBgKey === "raw0Bg" && (pj + 1) < count) {
        var nextJb = jobs[pj + 1];
        if (!nextJb.isR && nextJb.slot === jb2.slot && nextJb.srcBgKey === "raw1Bg" && jb2.slot.rawDualBg) {
          var dpMin = Math.max(0, Math.min(tSide - 1, Math.min(jb2.pMinY | 0, nextJb.pMinY | 0)));
          var dpMax = Math.max(dpMin, Math.min(tSide - 1, Math.max(jb2.pMaxY | 0, nextJb.pMaxY | 0)));
          var dpH = Math.max(1, dpMax - dpMin + 1);
          var passDH = encoder.beginRenderPass({
            colorAttachments: [
              { view: st.pingRgbaView, clearValue: zeroClear, loadOp: "clear", storeOp: "store" },
              { view: st.pingRgba2View, clearValue: zeroClear, loadOp: "clear", storeOp: "store" }
            ]
          });
          passDH.setPipeline(st.blurDualRgbaPipeline);
          passDH.setViewport(0, 0, tSide, tSide, 0, 1);
          passDH.setScissorRect(0, dpMin, tSide, dpH);
          passDH.setBindGroup(0, jb2.slot.rawDualBg, [(pj * 2) * stride]);
          passDH.draw(3, 1, 0, 0);
          passDH.end();
          var dbMin = Math.max(0, Math.min(tSide - 1, Math.min(jb2.bMinY | 0, nextJb.bMinY | 0)));
          var dbMax = Math.max(dbMin, Math.min(tSide - 1, Math.max(jb2.bMaxY | 0, nextJb.bMaxY | 0)));
          var dbH = Math.max(1, dbMax - dbMin + 1);
          var passDV = encoder.beginRenderPass({
            colorAttachments: [
              { view: jb2.dstView, clearValue: zeroClear, loadOp: "clear", storeOp: "store" },
              { view: nextJb.dstView, clearValue: zeroClear, loadOp: "clear", storeOp: "store" }
            ]
          });
          passDV.setPipeline(st.blurDualRgbaPipeline);
          passDV.setViewport(0, 0, tSide, tSide, 0, 1);
          passDV.setScissorRect(0, dbMin, tSide, dbH);
          passDV.setBindGroup(0, st.pingDualBg, [(pj * 2 + 1) * stride]);
          passDV.draw(3, 1, 0, 0);
          passDV.end();
          ++pj;
          continue;
        }
      }
      var pipe = jb2.isR ? st.blurRPipeline : st.blurRgbaPipeline;
      var srcBg = jb2.slot[jb2.srcBgKey];
      var pingBg = jb2.isR ? st.pingRBg : st.pingRgbaBg;
      var pMin = Math.max(0, Math.min(tSide - 1, jb2.pMinY | 0));
      var pH = Math.max(1, Math.min(tSide - pMin, (jb2.pMaxY | 0) - pMin + 1));
      var passH = encoder.beginRenderPass({
        colorAttachments: [{ view: jb2.pingView, clearValue: zeroClear, loadOp: "clear", storeOp: "store" }]
      });
      passH.setPipeline(pipe);
      passH.setViewport(0, 0, tSide, tSide, 0, 1);
      passH.setScissorRect(0, pMin, tSide, pH);
      passH.setBindGroup(0, srcBg, [(pj * 2) * stride]);
      passH.draw(3, 1, 0, 0);
      passH.end();
      var bMin = Math.max(0, Math.min(tSide - 1, jb2.bMinY | 0));
      var bH = Math.max(1, Math.min(tSide - bMin, (jb2.bMaxY | 0) - bMin + 1));
      var passV = encoder.beginRenderPass({
        colorAttachments: [{ view: jb2.dstView, clearValue: zeroClear, loadOp: "clear", storeOp: "store" }]
      });
      passV.setPipeline(pipe);
      passV.setViewport(0, 0, tSide, tSide, 0, 1);
      passV.setScissorRect(0, bMin, tSide, bH);
      passV.setBindGroup(0, pingBg, [(pj * 2 + 1) * stride]);
      passV.draw(3, 1, 0, 0);
      passV.end();
    }
    return true;
  }
  function prepareWebGpuStageCompositeUbo(st, targetW, targetH, vpOffsetX, vpOffsetY, vpScaleX, vpScaleY, clipX0, clipY0, clipX1, clipY1, slotAlpha) {
    var drawCount = st._stagedDrawCount | 0;
    if (drawCount <= 0 || !st._stagedPalette || !st.viewportComposited) return;
    var cpu = st.compCpuBuf;
    var stride = st.compStride, strideF = stride >> 2;
    var drawList = st._compDrawList;
    var ox = vpOffsetX || 0, oy = vpOffsetY || 0;
    var sx = vpScaleX || 1, sy = vpScaleY || 1;
    var cMinX = clipX0 != null ? clipX0 : 0, cMinY = clipY0 != null ? clipY0 : 0;
    var cMaxX = clipX1 != null ? clipX1 : targetW, cMaxY = clipY1 != null ? clipY1 : targetH;
    var sa = (slotAlpha != null && Number.isFinite(slotAlpha)) ? Math.max(0, Math.min(1, slotAlpha)) : 1;
    var xformChanged = !!st._compUboDirty ||
      st._lastVpOx !== ox || st._lastVpOy !== oy ||
      st._lastVpSx !== sx || st._lastVpSy !== sy ||
      st._lastVpCMinX !== cMinX || st._lastVpCMinY !== cMinY ||
      st._lastVpCMaxX !== cMaxX || st._lastVpCMaxY !== cMaxY ||
      st._lastVpDrawCount !== drawCount ||
      st._lastVpAlpha !== sa;
    if (!xformChanged) return;
    for (var ui = 0; ui < drawCount; ++ui) {
      var itU = drawList[ui];
      var base = ui * strideF;
      var nvx = ox + itU.srcVpX * sx;
      var nvy = oy + itU.srcVpTop * sy;
      var nvw = Math.max(1, itU.srcVpW * sx);
      var nvh = Math.max(1, itU.srcVpH * sy);
      cpu[base] = nvx; cpu[base + 1] = nvy; cpu[base + 2] = nvw; cpu[base + 3] = nvh;
      cpu[base + 9] = nvw / Math.max(1, cpu[base + 4]);
      cpu[base + 21] = 0; // transparent premul over viewport SDF card
      cpu[base + 27] = sa;
      itU.vpScX = Math.max(cMinX, Math.min(cMaxX, Math.floor(nvx)));
      itU.vpScY = Math.max(cMinY, Math.min(cMaxY, Math.floor(nvy)));
      itU.vpScW = Math.max(0, Math.min(cMaxX, Math.ceil(nvx + nvw)) - itU.vpScX);
      itU.vpScH = Math.max(0, Math.min(cMaxY, Math.ceil(nvy + nvh)) - itU.vpScY);
    }
    st.device.queue.writeBuffer(st.compUboBuf, 0, cpu.buffer, cpu.byteOffset, drawCount * stride);
    st._compUboDirty = false;
    st._lastVpOx = ox; st._lastVpOy = oy;
    st._lastVpSx = sx; st._lastVpSy = sy;
    st._lastVpCMinX = cMinX; st._lastVpCMinY = cMinY;
    st._lastVpCMaxX = cMaxX; st._lastVpCMaxY = cMaxY;
    st._lastVpDrawCount = drawCount;
    st._lastVpAlpha = sa;
  }
  function encodeWebGpuStageCompositeToPass(st, pass, targetW, targetH, vpOffsetX, vpOffsetY, vpScaleX, vpScaleY, clipX0, clipY0, clipX1, clipY1) {
    var drawCount = st._stagedDrawCount | 0;
    if (drawCount <= 0 || !st._stagedPalette) return;
    var drawList = st._compDrawList;
    var usePremul = !!st.viewportComposited && !!st.compPipelinePremul;
    pass.setPipeline(usePremul ? st.compPipelinePremul : st.compPipeline);
    pass.setViewport(0, 0, targetW, targetH, 0, 1);
    for (var dr = 0; dr < drawCount; ++dr) {
      var it = drawList[dr];
      var scX = st.viewportComposited ? it.vpScX : it.scX;
      var scY = st.viewportComposited ? it.vpScY : it.scY;
      var scW = st.viewportComposited ? it.vpScW : it.scW;
      var scH = st.viewportComposited ? it.vpScH : it.scH;
      if (!(scW > 0 && scH > 0)) continue;
      pass.setScissorRect(scX, scY, scW, scH);
      pass.setBindGroup(0, it.compBg, [it.offset]);
      pass.draw(3, 1, 0, 0);
    }
  }
  function drawWebGpuStageComposite(st, c, activeCount, primeOnly) {
    if (!st || st.isLost() || !c || !(activeCount > 0) || !(st.stageBw > 0 && st.stageBh > 0)) return false;
    var prep = st.preparedSlots;
    var surf = c.surfaceNorm || [0, 0, 0];
    var drawSide = st.texSide || SIDE, drawStep = SIDE / drawSide;
    var stride = st.compStride, strideF = stride >> 2;
    var cpu = st.compCpuBuf;
    var drawList = st._compDrawList;
    var drawCount = 0;
    for (var di2 = 0; di2 < activeCount; ++di2) {
      var ps2 = prep[di2], dSlot = ps2 && ps2.slot;
      if (!ps2 || !dSlot) continue;
      dSlot.lastDrawnCloudRev = dSlot.cloudRev; dSlot.lastDrawnFadeQ = ps2.fadeQ; dSlot.lastDrawnContourRev = dSlot.contourRev; dSlot.lastDrawnOpQ = ps2.opQ;
      if (!ps2.drawCloud && !ps2.drawOutline) continue;
      var r = ps2.rect;
      if (!r) continue;
      var cw = r.cssW, ch = r.cssH, proj2 = ps2.projection;
      if (!(cw >= 1 && ch >= 1)) continue;
      var vpTop = r.vpTop != null ? r.vpTop : (st.stageBh - (r.vpY + r.vpH));
      var scX0 = Math.max(0, Math.min(st.stageBw, r.vpX | 0));
      var scY0 = Math.max(0, Math.min(st.stageBh, vpTop | 0));
      var scX1 = Math.max(scX0, Math.min(st.stageBw, (r.vpX + r.vpW) | 0));
      var scY1 = Math.max(scY0, Math.min(st.stageBh, (vpTop + r.vpH) | 0));
      var scW = scX1 - scX0, scH = scY1 - scY0;
      if (!(scW > 0 && scH > 0)) continue;
      var geom = computePlotGeometry(cw, ch, proj2), radius = geom.radius, cx = geom.cx, cy = geom.cy;
      var cell192 = radius * 2 * DOMAIN / (SIDE - 1), halfShift = (drawStep - 1) * .5 * cell192;
      var useB0 = !!(ps2.drawCloud && dSlot.hasBands0);
      var useB1 = !!(ps2.drawCloud && dSlot.hasBands1);
      var base = drawCount * strideF;
      cpu[base] = r.vpX; cpu[base + 1] = vpTop; cpu[base + 2] = r.vpW; cpu[base + 3] = r.vpH;
      cpu[base + 4] = cw; cpu[base + 5] = ch; cpu[base + 6] = cx - radius * DOMAIN + halfShift; cpu[base + 7] = cy - radius * DOMAIN + halfShift;
      cpu[base + 8] = cell192 * drawStep; cpu[base + 9] = r.dpr; cpu[base + 10] = cx; cpu[base + 11] = cy;
      cpu[base + 12] = radius; cpu[base + 13] = proj2 ? (frontMaxScanY(drawSide) + 4) : drawSide; cpu[base + 14] = GPU_CLOUD_THRESHOLD; cpu[base + 15] = GPU_CONTOUR_THRESHOLD;
      cpu[base + 16] = proj2 ? 1 : 0; cpu[base + 17] = (useB0 || useB1) ? 1 : 0; cpu[base + 18] = ps2.drawOutline ? 1 : 0; cpu[base + 19] = useB0 ? 1 : 0;
      cpu[base + 20] = useB1 ? 1 : 0; cpu[base + 21] = (st.opaque && !st.viewportComposited) ? 1 : 0; cpu[base + 22] = drawSide; cpu[base + 23] = ps2.contourOpacity;
      cpu[base + 24] = surf[0]; cpu[base + 25] = surf[1]; cpu[base + 26] = surf[2]; cpu[base + 27] = 1;
      cpu[base + 28] = c.outlineFillNorm[0]; cpu[base + 29] = c.outlineFillNorm[1]; cpu[base + 30] = c.outlineFillNorm[2]; cpu[base + 31] = c.outlineFillAlpha;
      cpu[base + 32] = c.outlineCasingNorm[0]; cpu[base + 33] = c.outlineCasingNorm[1]; cpu[base + 34] = c.outlineCasingNorm[2]; cpu[base + 35] = 0;
      cpu[base + 36] = c.outlineCoreNorm[0]; cpu[base + 37] = c.outlineCoreNorm[1]; cpu[base + 38] = c.outlineCoreNorm[2]; cpu[base + 39] = 0;
      var bc = c.bandsNorm, ba = ps2.bandAlphas, cf = ps2.cloudFade;
      for (var bi = 0; bi < 8; ++bi) {
        var bo = base + 40 + bi * 4;
        cpu[bo] = bc[bi * 3]; cpu[bo + 1] = bc[bi * 3 + 1]; cpu[bo + 2] = bc[bi * 3 + 2];
        cpu[bo + 3] = ((useB0 || useB1) && ba) ? (ba[bi] * cf) : 0;
      }
      var item = drawList[drawCount];
      item.compBg = dSlot.compBg; item.scX = scX0; item.scY = scY0; item.scW = scW; item.scH = scH; item.offset = drawCount * stride;
      item.srcVpX = r.vpX; item.srcVpTop = vpTop; item.srcVpW = r.vpW; item.srcVpH = r.vpH;
      drawCount++;
    }
    st._stagedDrawCount = drawCount;
    st._stagedPalette = c;
    st._compUboDirty = true;
    if (c && c.surface) st._stagedSurfaceCss = c.surface;
    if (st.viewportComposited) {
      var hub = nebulaAnalyzerHub();
      if (hub && typeof hub.requestViewportComposite === "function") {
        hub.requestViewportComposite();
      }
      st._primeRemaining = 0;
      return true;
    }
    try {
      if (drawCount > 0) {
        st.device.queue.writeBuffer(st.compUboBuf, 0, cpu.buffer, cpu.byteOffset, drawCount * stride);
      }
      var targetView = acquireNebulaSwapView(st);
      if (!targetView) {
        if (typeof st.markLost === "function") st.markLost();
        else st.lost = true;
        return false;
      }
      var encoder = st.device.createCommandEncoder();
      flushWebGpuBlurs(st, encoder);
      var pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: targetView,
          loadOp: "clear",
          storeOp: "store",
          clearValue: st.opaque ? { r: surf[0], g: surf[1], b: surf[2], a: 1 } : { r: 0, g: 0, b: 0, a: 0 }
        }]
      });
      encodeWebGpuStageCompositeToPass(st, pass, st.stageBw, st.stageBh, 0, 0, 1, 1, 0, 0, st.stageBw, st.stageBh);
      pass.end();
      st.device.queue.submit([encoder.finish()]);
      if (st._primeRemaining > 0) --st._primeRemaining;
      return true;
    } catch (_) {
      if (typeof st.markLost === "function") st.markLost();
      else st.lost = true;
      return false;
    }
  }
  function createWebGpuStage(container, slotCount, isExpanded, texSide, opaque, onLost) {
    var gpuInfo = getNebulaWebGpuInfo();
    if (!gpuInfo || !gpuInfo.device) return null;
    var hub = nebulaAnalyzerHub();
    var device = gpuInfo.device;
    var tSide = (texSide === 96 || texSide === 64) ? texSide : SIDE;
    var isOpaque = !!opaque;
    if (!container || typeof document !== "object" || !document.createElement) return null;
    var fmt = gpuInfo.format || (typeof navigator !== "undefined" && navigator.gpu && typeof navigator.gpu.getPreferredCanvasFormat === "function" ? navigator.gpu.getPreferredCanvasFormat() : "bgra8unorm");
    var inlineNodeEl = (container && typeof container.closest === "function")
      ? container.closest(".graph-node.is-nebula")
      : null;
    var inFloatingOverlay = !!(container && typeof container.closest === "function" && container.closest(".nebula-editor-overlay"));
    var useViewportCompositor = Boolean(
      inlineNodeEl && !inFloatingOverlay &&
      hub && typeof hub.shouldUseViewportCompositorForNode === "function" &&
      hub.shouldUseViewportCompositorForNode(inlineNodeEl) &&
      typeof hub.registerViewportAnalyzerSlot === "function"
    );
    var canvas = null;
    var wgpuCtx = null;
    if (!useViewportCompositor) {
      canvas = document.createElement("canvas");
      canvas.className = "nebula-gl-stage";
      canvas.setAttribute("aria-hidden", "true");
      try {
        wgpuCtx = canvas.getContext("webgpu");
        if (!wgpuCtx || typeof wgpuCtx.configure !== "function") return null;
        wgpuCtx.configure({
          device: device,
          format: fmt,
          alphaMode: isOpaque ? "opaque" : "premultiplied"
        });
      } catch (_) { return null; }
    }

    var STAGE_FRAG = typeof GPUShaderStage !== "undefined" ? GPUShaderStage.FRAGMENT : 2;
    var TEX_SAMPLED = (typeof GPUTextureUsage !== "undefined" ? (GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST) : (4 | 2));
    var TEX_TARGET = (typeof GPUTextureUsage !== "undefined" ? (GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT) : (4 | 16));
    var BUF_UBO = (typeof GPUBufferUsage !== "undefined" ? (GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST) : (64 | 8));

    var sampler, blurBgl, blurDualBgl, compBgl, blurRgbaPipeline, blurDualRgbaPipeline, blurRPipeline, compPipeline, compPipelinePremul;
    try {
      sampler = getNebulaWgpuCached(hub, device, "nebula-sampler-linear", function () {
        return device.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
      });
      blurBgl = getNebulaWgpuCached(hub, device, "nebula-bgl-blur", function () {
        return device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: STAGE_FRAG, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 48 } },
            { binding: 1, visibility: STAGE_FRAG, sampler: { type: "filtering" } },
            { binding: 2, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } }
          ]
        });
      });
      blurDualBgl = getNebulaWgpuCached(hub, device, "nebula-bgl-blur-dual", function () {
        return device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: STAGE_FRAG, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 48 } },
            { binding: 1, visibility: STAGE_FRAG, sampler: { type: "filtering" } },
            { binding: 2, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } },
            { binding: 3, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } }
          ]
        });
      });
      compBgl = getNebulaWgpuCached(hub, device, "nebula-bgl-comp", function () {
        return device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: STAGE_FRAG, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 288 } },
            { binding: 1, visibility: STAGE_FRAG, sampler: { type: "filtering" } },
            { binding: 2, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } },
            { binding: 3, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } },
            { binding: 4, visibility: STAGE_FRAG, texture: { sampleType: "float", viewDimension: "2d" } }
          ]
        });
      });
      blurRgbaPipeline = getNebulaWgpuCached(hub, device, "nebula-blur:rgba16float", function () {
        var mod = device.createShaderModule({ code: GPU_WGSL_BLUR });
        var layout = device.createPipelineLayout({ bindGroupLayouts: [blurBgl] });
        return device.createRenderPipeline({
          layout: layout,
          vertex: { module: mod, entryPoint: "vsMain" },
          fragment: { module: mod, entryPoint: "fsMain", targets: [{ format: "rgba16float" }] },
          primitive: { topology: "triangle-list" }
        });
      });
      blurDualRgbaPipeline = getNebulaWgpuCached(hub, device, "nebula-blur-dual:rgba16float", function () {
        var mod = device.createShaderModule({ code: GPU_WGSL_BLUR_DUAL });
        var layout = device.createPipelineLayout({ bindGroupLayouts: [blurDualBgl] });
        return device.createRenderPipeline({
          layout: layout,
          vertex: { module: mod, entryPoint: "vsMain" },
          fragment: { module: mod, entryPoint: "fsMain", targets: [{ format: "rgba16float" }, { format: "rgba16float" }] },
          primitive: { topology: "triangle-list" }
        });
      });
      blurRPipeline = getNebulaWgpuCached(hub, device, "nebula-blur:r16float", function () {
        var mod = device.createShaderModule({ code: GPU_WGSL_BLUR });
        var layout = device.createPipelineLayout({ bindGroupLayouts: [blurBgl] });
        return device.createRenderPipeline({
          layout: layout,
          vertex: { module: mod, entryPoint: "vsMain" },
          fragment: { module: mod, entryPoint: "fsMain", targets: [{ format: "r16float" }] },
          primitive: { topology: "triangle-list" }
        });
      });
      compPipeline = getNebulaWgpuCached(hub, device, "nebula-composite:" + fmt, function () {
        var mod = device.createShaderModule({ code: GPU_WGSL_COMPOSITE });
        var layout = device.createPipelineLayout({ bindGroupLayouts: [compBgl] });
        return device.createRenderPipeline({
          layout: layout,
          vertex: { module: mod, entryPoint: "vsMain" },
          fragment: { module: mod, entryPoint: "fsMain", targets: [{ format: fmt }] },
          primitive: { topology: "triangle-list" }
        });
      });
      compPipelinePremul = getNebulaWgpuCached(hub, device, "nebula-composite-premul:" + fmt, function () {
        var mod = device.createShaderModule({ code: GPU_WGSL_COMPOSITE });
        var layout = device.createPipelineLayout({ bindGroupLayouts: [compBgl] });
        return device.createRenderPipeline({
          layout: layout,
          vertex: { module: mod, entryPoint: "vsMain" },
          fragment: {
            module: mod,
            entryPoint: "fsMain",
            targets: [{
              format: fmt,
              blend: {
                color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
                alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" }
              }
            }]
          },
          primitive: { topology: "triangle-list" }
        });
      });
    } catch (_) {
      return null;
    }
    if (!sampler || !blurBgl || !compBgl || !blurRgbaPipeline || !blurRPipeline || !compPipeline) {
      return null;
    }

    var allTextures = [];
    function makeWgpuTex(format, usage) {
      var t = device.createTexture({ size: { width: tSide, height: tSide, depthOrArrayLayers: 1 }, format: format, usage: usage });
      allTextures.push(t);
      return t;
    }

    var align = (device.limits && device.limits.minUniformBufferOffsetAlignment) || 256;
    var blurStride = Math.max(align, Math.ceil(48 / align) * align);
    var compStride = Math.max(align, Math.ceil(288 / align) * align);
    var maxBlurDraws = Math.max(1, slotCount) * 6;
    var maxCompDraws = Math.max(1, slotCount);
    var blurUboBuf = null, compUboBuf = null;
    var pingRgba, pingRgbaView, pingRgba2, pingRgba2View, pingR, pingRView;
    var slots = [], preparedSlots = new Array(slotCount), slotRects = new Array(slotCount), compDrawList = new Array(slotCount);
    try {
      blurUboBuf = device.createBuffer({ size: maxBlurDraws * blurStride, usage: BUF_UBO });
      compUboBuf = device.createBuffer({ size: maxCompDraws * compStride, usage: BUF_UBO });
      pingRgba = makeWgpuTex("rgba16float", TEX_TARGET); pingRgbaView = pingRgba.createView();
      pingRgba2 = makeWgpuTex("rgba16float", TEX_TARGET); pingRgba2View = pingRgba2.createView();
      pingR = makeWgpuTex("r16float", TEX_TARGET); pingRView = pingR.createView();
      var zeroRgba = new Uint8Array(tSide * tSide * 4), zeroR = zeroRgba.subarray(0, tSide * tSide);
      var initEnc = device.createCommandEncoder();
      function clearTarget(view) {
        var p = initEnc.beginRenderPass({ colorAttachments: [{ view: view, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
        p.end();
      }
      clearTarget(pingRgbaView);
      clearTarget(pingRgba2View);
      clearTarget(pingRView);
      for (var si = 0; si < slotCount; ++si) {
        var raw0 = makeWgpuTex("rgba8unorm", TEX_SAMPLED), raw0View = raw0.createView();
        var raw1 = makeWgpuTex("rgba8unorm", TEX_SAMPLED), raw1View = raw1.createView();
        var rawC = makeWgpuTex("r8unorm", TEX_SAMPLED), rawCView = rawC.createView();
        device.queue.writeTexture({ texture: raw0 }, zeroRgba, { bytesPerRow: tSide * 4, rowsPerImage: tSide }, { width: tSide, height: tSide, depthOrArrayLayers: 1 });
        device.queue.writeTexture({ texture: raw1 }, zeroRgba, { bytesPerRow: tSide * 4, rowsPerImage: tSide }, { width: tSide, height: tSide, depthOrArrayLayers: 1 });
        device.queue.writeTexture({ texture: rawC }, zeroR, { bytesPerRow: tSide, rowsPerImage: tSide }, { width: tSide, height: tSide, depthOrArrayLayers: 1 });
        var blur0 = makeWgpuTex("rgba16float", TEX_TARGET), blur0View = blur0.createView();
        var blur1 = makeWgpuTex("rgba16float", TEX_TARGET), blur1View = blur1.createView();
        var blurC = makeWgpuTex("r16float", TEX_TARGET), blurCView = blurC.createView();
        clearTarget(blur0View); clearTarget(blur1View); clearTarget(blurCView);
        var compBg = device.createBindGroup({
          layout: compBgl,
          entries: [
            { binding: 0, resource: { buffer: compUboBuf, offset: 0, size: 288 } },
            { binding: 1, resource: sampler },
            { binding: 2, resource: blur0View },
            { binding: 3, resource: blur1View },
            { binding: 4, resource: blurCView }
          ]
        });
        slots.push({
          raw0: raw0, raw0View: raw0View, raw1: raw1, raw1View: raw1View, rawC: rawC, rawCView: rawCView,
          blur0: blur0, blur0View: blur0View, blur1: blur1, blur1View: blur1View, blurC: blurC, blurCView: blurCView,
          raw0Bg: null, raw1Bg: null, rawCBg: null, compBg: compBg,
          uploadedCloudRef: null, uploadedContourRef: null, hasCloud: false, hasBands0: false, hasBands1: false, hasContour: false,
          prevMinY0: tSide, prevMaxY0: -1, prevMinY1: tSide, prevMaxY1: -1, prevMinYC: tSide, prevMaxYC: -1,
          blurredSig0: "", blurredSig1: "", blurredSigC: "",
          cloudRev: 0, contourRev: 0, lastDrawnCloudRev: -1, lastDrawnFadeQ: -1, lastDrawnContourRev: -1, lastDrawnOpQ: -1
        });
        preparedSlots[si] = { slot: null, rect: null, projection: 0, drawCloud: false, bandAlphas: null, cloudFade: 0, drawOutline: false, contourOpacity: 0, group: null, canvas: null, partition: 0 };
        slotRects[si] = { vpX: 0, vpY: 0, vpTop: 0, vpW: 0, vpH: 0, cssW: 0, cssH: 0, dpr: 1 };
        compDrawList[si] = { compBg: null, scX: 0, scY: 0, scW: 0, scH: 0, offset: 0 };
      }
      device.queue.submit([initEnc.finish()]);
    } catch (_) {
      allTextures.forEach(function (t) { try { t.destroy(); } catch (__) {} });
      try { if (blurUboBuf) blurUboBuf.destroy(); } catch (__) {}
      try { if (compUboBuf) compUboBuf.destroy(); } catch (__) {}
      return null;
    }

    var host = useViewportCompositor ? null : mountGpuStageCanvas(container, canvas);
    var kernels = gpuKernelsForSide(tSide);
    var surfaceRegistered = false;
    if (hub && typeof hub.registerWebGpuSurface === "function") {
      try { hub.registerWebGpuSurface("nebula", 1); surfaceRegistered = true; } catch (_) {}
    }
    function unregisterSurface() {
      if (!surfaceRegistered) return;
      surfaceRegistered = false;
      if (hub && typeof hub.registerWebGpuSurface === "function") {
        try { hub.registerWebGpuSurface("nebula", -1); } catch (_) {}
      }
    }

    var initSurfaceCss = (hub && typeof hub.resolveNodeSurfaceCss === "function")
      ? hub.resolveNodeSurfaceCss(inlineNodeEl)
      : ((typeof document !== "undefined" && document.documentElement &&
          typeof document.documentElement.getAttribute === "function" &&
          document.documentElement.getAttribute("data-theme") === "light") ? "#e2dfd2" : "#252525");
    var stage = {
      backend: "webgpu",
      viewportComposited: useViewportCompositor,
      inlineNodeEl: inlineNodeEl,
      container: container, host: host, canvas: canvas, gl: null, wgpuCtx: wgpuCtx, device: device, format: fmt,
      renderer: useViewportCompositor ? "WebGPU (Shared Viewport)" : "WebGPU (Shared Device)",
      isExpanded: !!isExpanded, slotCount: slotCount, texSide: tSide, opaque: isOpaque,
      cloudKernel: kernels.cloud, contourKernel: kernels.contour,
      sampler: sampler, blurBgl: blurBgl, blurDualBgl: blurDualBgl, compBgl: compBgl,
      blurRgbaPipeline: blurRgbaPipeline, blurDualRgbaPipeline: blurDualRgbaPipeline, blurRPipeline: blurRPipeline,
      compPipeline: compPipeline, compPipelinePremul: compPipelinePremul,
      pingRgba: pingRgba, pingRgbaView: pingRgbaView, pingRgbaBg: null,
      pingRgba2: pingRgba2, pingRgba2View: pingRgba2View, pingDualBg: null,
      pingR: pingR, pingRView: pingRView, pingRBg: null,
      blurStride: blurStride, compStride: compStride, maxBlurDraws: maxBlurDraws, uboUsage: BUF_UBO,
      blurUboBuf: blurUboBuf, blurCpuBuf: new Float32Array((maxBlurDraws * blurStride) >> 2),
      compUboBuf: compUboBuf, compCpuBuf: new Float32Array((maxCompDraws * compStride) >> 2),
      _pendingBlurs: [], _pendingBlurCount: 0, _compDrawList: compDrawList,
      _stagedDrawCount: 0, _stagedPalette: null, _stagedSurfaceCss: initSurfaceCss, _unregViewportSlot: null,
      slots: slots, preparedSlots: preparedSlots, slotRects: slotRects, activeRectCount: 0, allTex: allTextures, allFbo: [],
      scaledAlphas: new Float32Array(8),
      lost: false, _disposed: false, _primeRemaining: useViewportCompositor ? 0 : 3, isCleared: false, hasDrawn: false, lastDrawMs: 0, lastPaletteRef: null, lastDrawnCount: -1,
      stageW: 0, stageH: 0, stageBw: 0, stageBh: 0, stageScale: 1, stageBaseDpr: 0
    };
    stage.needsPrime = function () { return !stage._disposed && !stage.lost && !stage.viewportComposited && stage._primeRemaining > 0; };
    stage._rebuildBlurBindGroups = function () {
      function mkBlurBg(texView) {
        return device.createBindGroup({
          layout: blurBgl,
          entries: [
            { binding: 0, resource: { buffer: stage.blurUboBuf, offset: 0, size: 48 } },
            { binding: 1, resource: sampler },
            { binding: 2, resource: texView }
          ]
        });
      }
      function mkDualBlurBg(view0, view1) {
        if (!blurDualBgl) return null;
        return device.createBindGroup({
          layout: blurDualBgl,
          entries: [
            { binding: 0, resource: { buffer: stage.blurUboBuf, offset: 0, size: 48 } },
            { binding: 1, resource: sampler },
            { binding: 2, resource: view0 },
            { binding: 3, resource: view1 }
          ]
        });
      }
      stage.pingRgbaBg = mkBlurBg(stage.pingRgbaView);
      stage.pingDualBg = mkDualBlurBg(stage.pingRgbaView, stage.pingRgba2View);
      stage.pingRBg = mkBlurBg(stage.pingRView);
      for (var bi = 0; bi < stage.slots.length; ++bi) {
        var sl = stage.slots[bi];
        sl.raw0Bg = mkBlurBg(sl.raw0View);
        sl.raw1Bg = mkBlurBg(sl.raw1View);
        sl.rawDualBg = mkDualBlurBg(sl.raw0View, sl.raw1View);
        sl.rawCBg = mkBlurBg(sl.rawCView);
      }
    };
    stage._rebuildBlurBindGroups();
    if (useViewportCompositor) {
      var vpSlotId = "nebula-vp:" + (++nextNebulaVpSlotId);
      if (inlineNodeEl && inlineNodeEl.setAttribute) {
        inlineNodeEl.setAttribute("data-viewport-composited", "true");
      }
      stage._unregViewportSlot = hub.registerViewportAnalyzerSlot(vpSlotId, {
        nodeEl: inlineNodeEl,
        plotEl: container,
        drawCardSurface: true,
        getSurfaceColor: function () { return stage._stagedSurfaceCss || "#252525"; },
        prepare: function (ctx, rect) {
          if (stage._disposed || stage.lost) return false;
          if (stage._pendingBlurCount > 0) flushWebGpuBlurs(stage, ctx.encoder);
          if (stage._stagedDrawCount > 0 && rect && rect.pw > 0 && rect.ph > 0 && stage.stageBw > 0 && stage.stageBh > 0) {
            prepareWebGpuStageCompositeUbo(
              stage, ctx.width, ctx.height,
              rect.px, rect.py,
              rect.pw / stage.stageBw, rect.ph / stage.stageBh,
              rect.scX, rect.scY, rect.scX + rect.scW, rect.scY + rect.scH,
              rect.alpha
            );
          }
          return true;
        },
        encode: function (pass, ctx, rect) {
          if (stage._disposed || stage.lost || !(stage._stagedDrawCount > 0)) return;
          if (!rect || rect.pw <= 0 || rect.ph <= 0 || !(stage.stageBw > 0 && stage.stageBh > 0)) return;
          encodeWebGpuStageCompositeToPass(
            stage, pass, ctx.width, ctx.height,
            rect.px, rect.py,
            rect.pw / stage.stageBw, rect.ph / stage.stageBh,
            rect.scX, rect.scY, rect.scX + rect.scW, rect.scY + rect.scH
          );
        }
      });
    }
    stage.markLost = function () {
      stage.lost = true;
      unregisterSurface();
    };
    stage.isLost = function () {
      if (stage.lost || stage._disposed) return true;
      var cur = getNebulaWebGpuInfo();
      if (!cur || cur.device !== device) {
        stage.markLost();
        return true;
      }
      if (stage.viewportComposited && (!hub || typeof hub.shouldUseViewportCompositorForNode !== "function" || !hub.shouldUseViewportCompositorForNode(inlineNodeEl))) {
        if (inlineNodeEl && inlineNodeEl.removeAttribute) inlineNodeEl.removeAttribute("data-viewport-composited");
        stage.markLost();
        return true;
      }
      return false;
    };
    stage.resize = function (bw, bh) {
      var nw = Math.max(1, bw | 0), nh = Math.max(1, bh | 0);
      if (stage.viewportComposited) {
        if (stage.stageBw === nw && stage.stageBh === nh) return false;
        stage.stageBw = nw;
        stage.stageBh = nh;
        return true;
      }
      if (stage.canvas.width === nw && stage.canvas.height === nh) return false;
      stage.canvas.width = nw;
      stage.canvas.height = nh;
      stage.stageBw = nw;
      stage.stageBh = nh;
      stage._primeRemaining = 3;
      return true;
    };
    stage.renderSlot = function (slotIndex, raw0Data, raw1Data, rawCData, opts) {
      if (stage.isLost()) return false;
      var sl = stage.slots[slotIndex];
      if (!sl) return false;
      var minY = opts && opts.minY != null ? Math.max(0, opts.minY | 0) : 0;
      var maxY = opts && opts.maxY != null ? Math.min(tSide - 1, opts.maxY | 0) : (tSide - 1);
      var upH = Math.max(1, maxY - minY + 1);
      var rowBytes = tSide * 4;
      if (raw0Data) {
        device.queue.writeTexture({ texture: sl.raw0, origin: { x: 0, y: minY, z: 0 } }, raw0Data, { bytesPerRow: rowBytes, rowsPerImage: upH }, { width: tSide, height: upH, depthOrArrayLayers: 1 });
        queueWebGpuBlur(stage, false, sl, "raw0Bg", stage.pingRgbaView, sl.blur0View, stage.cloudKernel, minY, maxY, 2.0);
        sl.hasBands0 = true; sl.hasCloud = true; sl.cloudRev++;
      }
      if (raw1Data) {
        device.queue.writeTexture({ texture: sl.raw1, origin: { x: 0, y: minY, z: 0 } }, raw1Data, { bytesPerRow: rowBytes, rowsPerImage: upH }, { width: tSide, height: upH, depthOrArrayLayers: 1 });
        queueWebGpuBlur(stage, false, sl, "raw1Bg", stage.pingRgbaView, sl.blur1View, stage.cloudKernel, minY, maxY, 2.0);
        sl.hasBands1 = true; sl.hasCloud = true; sl.cloudRev++;
      }
      if (rawCData) {
        device.queue.writeTexture({ texture: sl.rawC, origin: { x: 0, y: minY, z: 0 } }, rawCData, { bytesPerRow: tSide, rowsPerImage: upH }, { width: tSide, height: upH, depthOrArrayLayers: 1 });
        queueWebGpuBlur(stage, true, sl, "rawCBg", stage.pingRView, sl.blurCView, stage.contourKernel, minY, maxY, 2.0);
        sl.hasContour = true; sl.contourRev++;
      }
      if (opts && opts.flush && stage._pendingBlurCount > 0) {
        var enc = device.createCommandEncoder();
        flushWebGpuBlurs(stage, enc);
        device.queue.submit([enc.finish()]);
      }
      return true;
    };
    stage.present = function (palette, activeCount) {
      return drawWebGpuStageComposite(stage, palette, activeCount != null ? activeCount : stage.activeRectCount);
    };
    var unsubDeviceLost = null;
    function handleDeviceLost() {
      if (stage._disposed || stage.lost) return;
      stage.lost = true;
      unregisterSurface();
      if (unsubDeviceLost) { try { unsubDeviceLost(); } catch (_) {} unsubDeviceLost = null; }
      if (typeof onLost === "function") onLost(stage);
    }
    stage.dispose = function () {
      if (stage._disposed) return;
      stage._disposed = true;
      stage.lost = true;
      if (stage._unregViewportSlot) { try { stage._unregViewportSlot(); } catch (_) {} stage._unregViewportSlot = null; }
      if (stage.viewportComposited && stage.inlineNodeEl && stage.inlineNodeEl.removeAttribute) {
        stage.inlineNodeEl.removeAttribute("data-viewport-composited");
      }
      if (unsubDeviceLost) { try { unsubDeviceLost(); } catch (_) {} unsubDeviceLost = null; }
      unregisterSurface();
      try {
        try { if (stage.wgpuCtx && typeof stage.wgpuCtx.unconfigure === "function") stage.wgpuCtx.unconfigure(); } catch (__) {}
        stage.allTex.forEach(function (t) { try { t.destroy(); } catch (__) {} });
        try { if (stage.blurUboBuf) stage.blurUboBuf.destroy(); } catch (__) {}
        try { if (stage.compUboBuf) stage.compUboBuf.destroy(); } catch (__) {}
        if (stage.canvas) {
          stage.canvas.width = 0; stage.canvas.height = 0;
          if (stage.canvas.parentNode) stage.canvas.parentNode.removeChild(stage.canvas);
        }
        if (stage.host && stage.host.parentNode) stage.host.parentNode.removeChild(stage.host);
      } catch (_) {}
    };
    if (hub && typeof hub.onWebGpuDeviceLost === "function") {
      unsubDeviceLost = hub.onWebGpuDeviceLost(handleDeviceLost);
    } else if (device.lost && typeof device.lost.then === "function") {
      device.lost.then(handleDeviceLost);
    }
    return stage;
  }

  function createGpuStage(container, slotCount, isExpanded, texSide, opaque, onLost, onRestored) {
    var wgpuStage = createWebGpuStage(container, slotCount, isExpanded, texSide, opaque, onLost);
    if (wgpuStage) return wgpuStage;
    var tSide = (texSide === 96 || texSide === 64) ? texSide : SIDE;
    var isOpaque = !!opaque;
    if (!container || typeof document !== "object" || !document.createElement) return null;
    var canvas = document.createElement("canvas");
    canvas.className = "nebula-gl-stage";
    canvas.setAttribute("aria-hidden", "true");
    var gl = null;
    try {
      gl = canvas.getContext("webgl2", { alpha: !isOpaque, premultipliedAlpha: !isOpaque, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    } catch (_) { return null; }
    if (!gl || (typeof gl.isContextLost === "function" && gl.isContextLost()) || !gl.getExtension("EXT_color_buffer_float")) return null;
    var dbg = gl.getExtension("WEBGL_debug_renderer_info");
    var renderer = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "");
    if (/SwiftShader|llvmpipe|Software|Subzero/i.test(renderer)) {
      var loseSw = gl.getExtension("WEBGL_lose_context"); if (loseSw) loseSw.loseContext();
      return null;
    }
    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    }
    function link(vsSrc, fsSrc) {
      var v = compile(gl.VERTEX_SHADER, vsSrc), f = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!v || !f) { if (v) gl.deleteShader(v); if (f) gl.deleteShader(f); return null; }
      var p = gl.createProgram();
      gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      gl.deleteShader(v); gl.deleteShader(f);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
      return p;
    }
    var blurProg = link(GPU_FULLSCREEN_VS, GPU_BLUR_FS);
    var compProg = link(GPU_FULLSCREEN_VS, GPU_COMPOSITE_FS);
    if (!blurProg || !compProg) {
      if (blurProg) gl.deleteProgram(blurProg);
      if (compProg) gl.deleteProgram(compProg);
      var loseFail = gl.getExtension("WEBGL_lose_context"); if (loseFail) loseFail.loseContext();
      return null;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    var allTex = [], allFbo = [];
    function makeTex(internalFmt) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texStorage2D(gl.TEXTURE_2D, 1, internalFmt, tSide, tSide);
      allTex.push(t);
      return t;
    }
    function makeFbo(tex) {
      var f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) {
        gl.disable(gl.SCISSOR_TEST);
        gl.viewport(0, 0, tSide, tSide);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      allFbo.push(f);
      return { fbo: f, ok: ok };
    }
    var pingRgba = makeTex(gl.RGBA16F), pingRgbaFbo = makeFbo(pingRgba);
    var pingR = makeTex(gl.R16F), pingRFbo = makeFbo(pingR);
    var ok = pingRgbaFbo.ok && pingRFbo.ok;
    var zeroRgba = new Uint8Array(tSide * tSide * 4), zeroR = zeroRgba.subarray(0, tSide * tSide);
    var slots = [], preparedSlots = new Array(slotCount), slotRects = new Array(slotCount);
    for (var si = 0; ok && si < slotCount; ++si) {
      var raw0 = makeTex(gl.RGBA8), raw1 = makeTex(gl.RGBA8), rawC = makeTex(gl.R8);
      gl.bindTexture(gl.TEXTURE_2D, raw0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tSide, tSide, gl.RGBA, gl.UNSIGNED_BYTE, zeroRgba);
      gl.bindTexture(gl.TEXTURE_2D, raw1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tSide, tSide, gl.RGBA, gl.UNSIGNED_BYTE, zeroRgba);
      gl.bindTexture(gl.TEXTURE_2D, rawC); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tSide, tSide, gl.RED, gl.UNSIGNED_BYTE, zeroR);
      var blur0 = makeTex(gl.RGBA16F), blur1 = makeTex(gl.RGBA16F), blurC = makeTex(gl.R16F);
      var f0 = makeFbo(blur0), f1 = makeFbo(blur1), fc = makeFbo(blurC);
      if (!f0.ok || !f1.ok || !fc.ok) { ok = false; break; }
      slots.push({ raw0: raw0, raw1: raw1, rawC: rawC, blur0: blur0, blur1: blur1, blurC: blurC, blur0Fbo: f0.fbo, blur1Fbo: f1.fbo, blurCFbo: fc.fbo, uploadedCloudRef: null, uploadedContourRef: null, hasCloud: false, hasBands0: false, hasBands1: false, hasContour: false, prevMinY0: tSide, prevMaxY0: -1, prevMinY1: tSide, prevMaxY1: -1, prevMinYC: tSide, prevMaxYC: -1, blurredSig0: "", blurredSig1: "", blurredSigC: "", cloudRev: 0, contourRev: 0, lastDrawnCloudRev: -1, lastDrawnFadeQ: -1, lastDrawnContourRev: -1, lastDrawnOpQ: -1 });
      preparedSlots[si] = { slot: null, rect: null, projection: 0, drawCloud: false, bandAlphas: null, cloudFade: 0, drawOutline: false, contourOpacity: 0, group: null, canvas: null, partition: 0 };
      slotRects[si] = { vpX: 0, vpY: 0, vpTop: 0, vpW: 0, vpH: 0, cssW: 0, cssH: 0, dpr: 1 };
    }
    if (!ok) {
      allFbo.forEach(function (f) { gl.deleteFramebuffer(f); });
      allTex.forEach(function (t) { gl.deleteTexture(t); });
      gl.deleteProgram(blurProg); gl.deleteProgram(compProg);
      var loseInc = gl.getExtension("WEBGL_lose_context"); if (loseInc) loseInc.loseContext();
      return null;
    }
    var blurLoc = { uSrc: gl.getUniformLocation(blurProg, "uSrc"), uDir: gl.getUniformLocation(blurProg, "uDir"), uRadius: gl.getUniformLocation(blurProg, "uRadius"), uWeights: gl.getUniformLocation(blurProg, "uWeights"), uTexSize: gl.getUniformLocation(blurProg, "uTexSize"), uScale: gl.getUniformLocation(blurProg, "uScale") };
    var compLoc = {};
    ["uBands0","uBands1","uContour","uViewport","uCssSize","uOrigin","uPixel","uDpr","uCenter","uOuter","uProjection","uDrawCloud","uDrawOutline","uHasBands0","uHasBands1","uMaxGridY","uSurfaceColor","uOpaque","uBandColors","uBandAlphas","uContourOpacity","uOutlineFill","uOutlineFillAlpha","uOutlineCasing","uOutlineCore","uCloudThreshold","uContourThreshold","uTexSize"].forEach(function (k) { compLoc[k] = gl.getUniformLocation(compProg, k); });
    var host = mountGpuStageCanvas(container, canvas);
    var kernels = gpuKernelsForSide(tSide);
    var stage = {
      backend: "webgl2",
      container: container, host: host, canvas: canvas, gl: gl, renderer: renderer || "WebGL2",
      isExpanded: !!isExpanded, slotCount: slotCount, texSide: tSide, opaque: isOpaque,
      cloudKernel: kernels.cloud, contourKernel: kernels.contour,
      blurProg: blurProg, compProg: compProg, blurLoc: blurLoc, compLoc: compLoc,
      pingRgba: pingRgba, pingRgbaFbo: pingRgbaFbo.fbo, pingR: pingR, pingRFbo: pingRFbo.fbo,
      slots: slots, preparedSlots: preparedSlots, slotRects: slotRects, activeRectCount: 0, allTex: allTex, allFbo: allFbo,
      scaledAlphas: new Float32Array(8),
      lost: false, restored: false, _disposed: false, _primeRemaining: 0, isCleared: false, hasDrawn: false, lastDrawMs: 0, lastPaletteRef: null, lastDrawnCount: -1,
      stageW: 0, stageH: 0, stageBw: 0, stageBh: 0, stageScale: 1, stageBaseDpr: 0
    };
    stage.needsPrime = function () { return false; };
    stage.isLost = function () { return !!(stage.lost || stage._disposed); };
    stage.resize = function (bw, bh) {
      var nw = Math.max(1, bw | 0), nh = Math.max(1, bh | 0);
      if (stage.canvas.width === nw && stage.canvas.height === nh) return false;
      stage.canvas.width = nw;
      stage.canvas.height = nh;
      stage.stageBw = nw;
      stage.stageBh = nh;
      return true;
    };
    stage.renderSlot = function (slotIndex, raw0Data, raw1Data, rawCData, opts) {
      if (stage.isLost()) return false;
      var sl = stage.slots[slotIndex];
      if (!sl) return false;
      var minY = opts && opts.minY != null ? Math.max(0, opts.minY | 0) : 0;
      var maxY = opts && opts.maxY != null ? Math.min(tSide - 1, opts.maxY | 0) : (tSide - 1);
      var upH = Math.max(1, maxY - minY + 1);
      gl.activeTexture(gl.TEXTURE0);
      if (raw0Data) {
        gl.bindTexture(gl.TEXTURE_2D, sl.raw0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, minY, tSide, upH, gl.RGBA, gl.UNSIGNED_BYTE, raw0Data);
        runGpuBlur(stage, sl.raw0, stage.pingRgbaFbo, stage.pingRgba, sl.blur0Fbo, stage.cloudKernel, minY, maxY, 2.0);
        sl.hasBands0 = true; sl.hasCloud = true; sl.cloudRev++;
      }
      if (raw1Data) {
        gl.bindTexture(gl.TEXTURE_2D, sl.raw1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, minY, tSide, upH, gl.RGBA, gl.UNSIGNED_BYTE, raw1Data);
        runGpuBlur(stage, sl.raw1, stage.pingRgbaFbo, stage.pingRgba, sl.blur1Fbo, stage.cloudKernel, minY, maxY, 2.0);
        sl.hasBands1 = true; sl.hasCloud = true; sl.cloudRev++;
      }
      if (rawCData) {
        gl.bindTexture(gl.TEXTURE_2D, sl.rawC);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, minY, tSide, upH, gl.RED, gl.UNSIGNED_BYTE, rawCData);
        runGpuBlur(stage, sl.rawC, stage.pingRFbo, stage.pingR, sl.blurCFbo, stage.contourKernel, minY, maxY, 2.0);
        sl.hasContour = true; sl.contourRev++;
      }
      return true;
    };
    stage.present = function (palette, activeCount) {
      return drawGpuStageComposite(stage, palette, activeCount != null ? activeCount : stage.activeRectCount);
    };
    stage.dispose = function () {
      if (stage._disposed) return;
      stage._disposed = true;
      try {
        if (stage._onLost && stage.canvas) stage.canvas.removeEventListener("webglcontextlost", stage._onLost, false);
        if (stage._onRestored && stage.canvas) stage.canvas.removeEventListener("webglcontextrestored", stage._onRestored, false);
        if (gl && !stage.lost) {
          stage.allFbo.forEach(function (f) { gl.deleteFramebuffer(f); });
          stage.allTex.forEach(function (t) { gl.deleteTexture(t); });
          gl.deleteProgram(stage.blurProg);
          gl.deleteProgram(stage.compProg);
          var lose = gl.getExtension("WEBGL_lose_context");
          if (lose) lose.loseContext();
        }
        if (stage.canvas) {
          stage.canvas.width = 0; stage.canvas.height = 0;
          if (stage.canvas.parentNode) stage.canvas.parentNode.removeChild(stage.canvas);
        }
        if (stage.host && stage.host.parentNode) stage.host.parentNode.removeChild(stage.host);
      } catch (_) {}
      stage.lost = true;
    };
    stage._onLost = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      stage.lost = true;
      stage.restored = false;
      if (typeof onLost === "function") onLost(stage);
    };
    stage._onRestored = function () {
      if (stage._disposed) return;
      stage.restored = true;
      if (typeof onRestored === "function") onRestored(stage);
    };
    canvas.addEventListener("webglcontextlost", stage._onLost, false);
    canvas.addEventListener("webglcontextrestored", stage._onRestored, false);
    return stage;
  }
  function disposeGpuStageObject(st) {
    if (!st) return;
    if (typeof st.dispose === "function") {
      try { st.dispose(); } catch (_) {}
      return;
    }
    try {
      if (st._onLost && st.canvas) st.canvas.removeEventListener("webglcontextlost", st._onLost, false);
      if (st._onRestored && st.canvas) st.canvas.removeEventListener("webglcontextrestored", st._onRestored, false);
      var gl = st.gl;
      if (gl && !st.lost) {
        st.allFbo.forEach(function (f) { gl.deleteFramebuffer(f); });
        st.allTex.forEach(function (t) { gl.deleteTexture(t); });
        gl.deleteProgram(st.blurProg);
        gl.deleteProgram(st.compProg);
        var lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      }
      if (st.canvas) {
        st.canvas.width = 0; st.canvas.height = 0;
        if (st.canvas.parentNode) st.canvas.parentNode.removeChild(st.canvas);
      }
      if (st.host && st.host.parentNode) st.host.parentNode.removeChild(st.host);
    } catch (_) {}
  }
  function disposeGpuStage(v) {
    var st = v && v.gpuStage;
    if (v) {
      v._gpuStageEpoch = (v._gpuStageEpoch || 0) + 1;
      v._webGpuUpgradeHooked = false;
      v._webGpuUpgradePending = false;
      if (v._unsubVpReady) { try { v._unsubVpReady(); } catch (_) {} v._unsubVpReady = null; }
    }
    if (!st) return;
    v.gpuStage = null;
    invalidateOverviewPlots(v);
    disposeGpuStageObject(st);
  }
  function hookNebulaViewportCompositorReady(owner, v) {
    if (!owner || !v || v._unsubVpReady || !v.gpuStage || v.gpuStage.viewportComposited) return;
    var hub = nebulaAnalyzerHub();
    if (!hub || typeof hub.onViewportCompositorReady !== "function") return;
    var epoch = v._gpuStageEpoch || 0;
    v._unsubVpReady = hub.onViewportCompositorReady(function () {
      if (owner.disposed || (v._gpuStageEpoch || 0) !== epoch) return;
      if (!v.gpuStage || v.gpuStage.viewportComposited) return;
      var cEl = v.gpuStage.container;
      var inlineNodeEl = (cEl && typeof cEl.closest === "function") ? cEl.closest(".graph-node.is-nebula") : null;
      var inOverlay = !!(cEl && typeof cEl.closest === "function" && cEl.closest(".nebula-editor-overlay"));
      if (inlineNodeEl && !inOverlay && typeof hub.shouldUseViewportCompositorForNode === "function" &&
          hub.shouldUseViewportCompositorForNode(inlineNodeEl)) {
        v._webGpuUpgradePending = true;
        schedulePaint(owner);
      }
    });
  }
  function hookNebulaWebGpuUpgrade(owner, v) {
    if (!owner || !v || v._webGpuUpgradeHooked || !v.gpuStage || v.gpuStage.backend === "webgpu") return;
    var hub = nebulaAnalyzerHub();
    if (!hub || typeof hub.whenWebGpuReady !== "function") return;
    v._webGpuUpgradeHooked = true;
    var epoch = v._gpuStageEpoch || 0;
    hub.whenWebGpuReady(function (info) {
      if (!info || !info.ready || !info.device) return;
      if (owner.disposed || (v._gpuStageEpoch || 0) !== epoch) return;
      if (!v.gpuStage || v.gpuStage.backend === "webgpu") return;
      v._webGpuUpgradePending = true;
      schedulePaint(owner);
    });
  }
  function makeGpuStageLostHandler(owner, v) {
    return function (lostStage) {
      var wasWebGpu = !!(lostStage && lostStage.backend === "webgpu");
      if (wasWebGpu) {
        if (!detectWebGL2Support().available) {
          owner.gpuStageUnavailable = true;
        }
        if (v.gpuStage === lostStage) disposeGpuStage(v);
      } else {
        if (!detectWebGL2Support().available) {
          owner.gpuStageUnavailable = true;
          if (v.gpuStage === lostStage) disposeGpuStage(v);
        } else {
          if (lostStage && lostStage.host && lostStage.host.style) lostStage.host.style.visibility = "hidden";
          if (lostStage && !lostStage._lossRecorded) {
            lostStage._lossRecorded = true;
            if (!markGpuStageLost(owner) && v.gpuStage === lostStage) disposeGpuStage(v);
          }
        }
      }
      owner.views.forEach(function (vw) {
        if (vw.top) vw.top._gpuOverlayKey = "";
        if (vw.front) vw.front._gpuOverlayKey = "";
        (vw.detailViews || []).forEach(function (dv) { if (dv.canvas) dv.canvas._gpuOverlayKey = ""; });
      });
      if (!owner.disposed) schedulePaint(owner);
    };
  }
  function makeGpuStageRestoredHandler(owner, v) {
    return function (restoredStage) {
      if (owner.disposed || v.gpuStage !== restoredStage) return;
      owner._gpuStageRetryAfterMs = 0;
      owner.gpuStageUnavailable = false;
      owner.views.forEach(function (vw) {
        if (vw.top) vw.top._gpuOverlayKey = "";
        if (vw.front) vw.front._gpuOverlayKey = "";
        (vw.detailViews || []).forEach(function (dv) { if (dv.canvas) dv.canvas._gpuOverlayKey = ""; });
      });
      schedulePaint(owner);
    };
  }
  function ensureViewGpuStage(owner, v, c) {
    if (!canUseGpuStage(owner)) {
      if (v.gpuStage && !(v.gpuStage.lost && isGpuStageCoolingDown(owner))) disposeGpuStage(v);
      return null;
    }
    var detailOn = !!(v.detailSection && detailsActive(owner));
    var desiredTexSide = gpuGridSide(renderDpr());
    var wantOpaque = !!(c && c.surfaceOpaque);
    if (v.gpuStage) {
      if (v.gpuStage.lost || (v.gpuStage.isLost && v.gpuStage.isLost())) {
        var wasWebGpu = v.gpuStage.backend === "webgpu";
        var wasRestored = !!v.gpuStage.restored;
        var alreadyMarked = !!v.gpuStage._lossRecorded;
        if (!wasWebGpu && !wasRestored && !alreadyMarked) {
          v.gpuStage._lossRecorded = true;
          if (v.gpuStage.host && v.gpuStage.host.style) v.gpuStage.host.style.visibility = "hidden";
          if (!detectWebGL2Support().available || !markGpuStageLost(owner)) {
            owner.gpuStageUnavailable = true;
            disposeGpuStage(v);
          }
          return null;
        }
        disposeGpuStage(v);
        if (wasWebGpu && !detectWebGL2Support().available) {
          owner.gpuStageUnavailable = true;
          return null;
        }
      } else if (v.gpuStage.isExpanded !== detailOn || v.gpuStage.texSide !== desiredTexSide || v.gpuStage.opaque !== wantOpaque) {
        disposeGpuStage(v);
      } else {
        if (v.gpuStage.backend !== "webgpu") hookNebulaWebGpuUpgrade(owner, v);
        return v.gpuStage;
      }
    }
    var container = detailOn ? v.detailSection : (v.plotsSection || (v.root && v.root.querySelector ? v.root.querySelector(".nebula-plots") : null));
    var slotCount = detailOn ? 5 : 2;
    if (!container) return null;
    var stage = createGpuStage(container, slotCount, detailOn, desiredTexSide, wantOpaque, makeGpuStageLostHandler(owner, v), makeGpuStageRestoredHandler(owner, v));
    if (!stage) {
      if (owner._gpuStageLostCount > 0) markGpuStageLost(owner);
      else owner.gpuStageUnavailable = true;
      return null;
    }
    owner._gpuStageRetryAfterMs = 0;
    v.gpuStage = stage;
    owner._gpuRenderer = stage.renderer;
    v._webGpuUpgradeHooked = false;
    v._webGpuUpgradePending = false;
    if (stage.backend !== "webgpu") hookNebulaWebGpuUpgrade(owner, v);
    else if (!stage.viewportComposited) hookNebulaViewportCompositorReady(owner, v);
    return stage;
  }
  function runGpuBlur(st, srcTex, pingFbo, pingTex, dstFbo, kernel, minY, maxY, srcScale) {
    var gl = st.gl, loc = st.blurLoc, tSide = st.texSide || SIDE;
    var rad = kernel.radius || 0;
    var bMinY = minY != null ? Math.max(0, (minY | 0) - rad) : 0;
    var bMaxY = maxY != null ? Math.min(tSide - 1, (maxY | 0) + rad) : tSide - 1;
    var pMinY = Math.max(0, bMinY - rad), pMaxY = Math.min(tSide - 1, bMaxY + rad);
    gl.useProgram(st.blurProg);
    gl.viewport(0, 0, tSide, tSide);
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform1i(loc.uSrc, 0);
    gl.uniform1i(loc.uRadius, rad);
    gl.uniform1fv(loc.uWeights, kernel.weights);
    gl.uniform1f(loc.uTexSize, tSide);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pingFbo);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.scissor(0, pMinY, tSide, Math.max(1, pMaxY - pMinY + 1));
    gl.uniform2f(loc.uDir, 1 / tSide, 0);
    gl.uniform1f(loc.uScale, srcScale || 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.bindTexture(gl.TEXTURE_2D, pingTex);
    gl.scissor(0, bMinY, tSide, Math.max(1, bMaxY - bMinY + 1));
    gl.uniform2f(loc.uDir, 0, 1 / tSide);
    gl.uniform1f(loc.uScale, 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  function drawGpuStageComposite(st, c, activeCount, primeOnly) {
    if (st && st.backend === "webgpu") return drawWebGpuStageComposite(st, c, activeCount, primeOnly);
    if (!st || st.lost || !c || !(activeCount > 0) || !(st.stageBw > 0 && st.stageBh > 0)) return false;
    var gl = st.gl, loc = st.compLoc, prep = st.preparedSlots;
    var surf = c.surfaceNorm || [0, 0, 0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, st.stageBw, st.stageBh);
    if (st.opaque) gl.clearColor(surf[0], surf[1], surf[2], 1);
    else gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(st.compProg);
    gl.uniform1i(loc.uBands0, 0);
    gl.uniform1i(loc.uBands1, 1);
    gl.uniform1i(loc.uContour, 2);
    gl.uniform3fv(loc.uSurfaceColor, surf);
    gl.uniform1i(loc.uOpaque, st.opaque ? 1 : 0);
    gl.uniform3fv(loc.uBandColors, c.bandsNorm);
    gl.uniform3fv(loc.uOutlineFill, c.outlineFillNorm);
    gl.uniform1f(loc.uOutlineFillAlpha, c.outlineFillAlpha);
    gl.uniform3fv(loc.uOutlineCasing, c.outlineCasingNorm);
    gl.uniform3fv(loc.uOutlineCore, c.outlineCoreNorm);
    var drawSide = st.texSide || SIDE, drawStep = SIDE / drawSide;
    gl.uniform1f(loc.uCloudThreshold, GPU_CLOUD_THRESHOLD);
    gl.uniform1f(loc.uContourThreshold, GPU_CONTOUR_THRESHOLD);
    gl.uniform1f(loc.uTexSize, drawSide);
    gl.enable(gl.SCISSOR_TEST);
    var scaledAlphas = st.scaledAlphas;
    for (var di2 = 0; di2 < activeCount; ++di2) {
      var ps2 = prep[di2], dSlot = ps2 && ps2.slot;
      if (!ps2 || !dSlot) continue;
      dSlot.lastDrawnCloudRev = dSlot.cloudRev; dSlot.lastDrawnFadeQ = ps2.fadeQ; dSlot.lastDrawnContourRev = dSlot.contourRev; dSlot.lastDrawnOpQ = ps2.opQ;
      if (!ps2.drawCloud && !ps2.drawOutline) continue;
      var r = ps2.rect;
      if (!r) continue;
      var cw = r.cssW, ch = r.cssH, proj2 = ps2.projection;
      if (!(cw >= 1 && ch >= 1)) continue;
      var geom = computePlotGeometry(cw, ch, proj2), radius = geom.radius, cx = geom.cx, cy = geom.cy;
      var cell192 = radius * 2 * DOMAIN / (SIDE - 1), halfShift = (drawStep - 1) * .5 * cell192;
      gl.viewport(r.vpX, r.vpY, r.vpW, r.vpH);
      gl.scissor(r.vpX, r.vpY, r.vpW, r.vpH);
      var useB0 = !!(ps2.drawCloud && dSlot.hasBands0);
      var useB1 = !!(ps2.drawCloud && dSlot.hasBands1);
      if (useB0) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dSlot.blur0); }
      if (useB1) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dSlot.blur1); }
      if (ps2.drawOutline) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, dSlot.blurC); }
      gl.uniform4f(loc.uViewport, r.vpX, r.vpY, r.vpW, r.vpH);
      gl.uniform2f(loc.uCssSize, cw, ch);
      gl.uniform2f(loc.uOrigin, cx - radius * DOMAIN + halfShift, cy - radius * DOMAIN + halfShift);
      gl.uniform1f(loc.uPixel, cell192 * drawStep);
      gl.uniform1f(loc.uDpr, r.dpr);
      gl.uniform2f(loc.uCenter, cx, cy);
      gl.uniform1f(loc.uOuter, radius);
      gl.uniform1i(loc.uProjection, proj2 ? 1 : 0);
      gl.uniform1i(loc.uDrawCloud, (useB0 || useB1) ? 1 : 0);
      gl.uniform1i(loc.uDrawOutline, ps2.drawOutline ? 1 : 0);
      gl.uniform1i(loc.uHasBands0, useB0 ? 1 : 0);
      gl.uniform1i(loc.uHasBands1, useB1 ? 1 : 0);
      gl.uniform1f(loc.uMaxGridY, proj2 ? (frontMaxScanY(drawSide) + 4) : drawSide);
      if ((useB0 || useB1) && ps2.bandAlphas) {
        var ba = ps2.bandAlphas, cf = ps2.cloudFade;
        for (var bi = 0; bi < 8; ++bi) scaledAlphas[bi] = ba[bi] * cf;
        gl.uniform1fv(loc.uBandAlphas, scaledAlphas);
      }
      gl.uniform1f(loc.uContourOpacity, ps2.contourOpacity);
      // Keep the complete WebGL cloud intact underneath opaque Metal overlays instead of
      // punching a blank scissor hole (prevents empty-disc flashes on handoff/withdrawal).
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.SCISSOR_TEST);
    return true;
  }
  function canUpgradeNebulaToWebGpuNow(s, v, st) {
    if (!st || !v._webGpuUpgradePending) return false;
    if (st.backend === "webgpu" && st.viewportComposited) return false;
    if (!getNebulaWebGpuInfo()) return false;
    if (st.isExpanded) {
      var details = s.details, dLen = details ? Math.min(st.slotCount, details.length) : 0;
      for (var di = 0; di < dLen; ++di) {
        var grpD = details[di], projD = grpD ? grpD.projectionOnly : 0;
        if (!grpD) continue;
        var gcD = grpD.gpuCloud && grpD.gpuCloud[projD];
        if (grpD.energy > 0 && gcD && gcD.hasCloud && !gcD.tex0 && !gcD.tex1 && !(grpD.fields && grpD.fields[projD] && grpD.fields[projD].length)) {
          return false;
        }
      }
      return true;
    }
    for (var pi = 0; pi < 2; ++pi) {
      var gcO = s.gpuCloud && s.gpuCloud[pi];
      if (s.energy > 0 && gcO && gcO.hasCloud && !gcO.tex0 && !gcO.tex1 && !(s.fields && s.fields[pi] && s.fields[pi].length)) {
        return false;
      }
    }
    return true;
  }
  var nextNebulaVpSlotId = 0;
  function hashTexSubarray(u8, minY, maxY, seqHint) {
    var len = u8.byteLength;
    if (seqHint) return "seq:" + seqHint + ":" + minY + ":" + maxY + ":" + len;
    var h1 = (2166136261 ^ minY) >>> 0;
    var h2 = (0x9e3779b9 ^ maxY ^ len) >>> 0;
    if ((u8.byteOffset & 3) === 0 && (len & 3) === 0) {
      var u32 = new Uint32Array(u8.buffer, u8.byteOffset, len >>> 2);
      for (var i = 0, n = u32.length; i < n; ++i) {
        var w = u32[i];
        h1 = Math.imul(h1 ^ w, 16777619) >>> 0;
        h2 = Math.imul(h2 ^ ((w >>> 16) | (w << 16)), 2246822519) >>> 0;
      }
    } else {
      for (var j = 0; j < len; ++j) {
        var b = u8[j];
        h1 = Math.imul(h1 ^ b, 16777619) >>> 0;
        h2 = Math.imul(h2 ^ (b + j), 2246822519) >>> 0;
      }
    }
    return h1 + ":" + h2 + ":" + minY + ":" + maxY + ":" + len;
  }
  function renderViewGpuStage(s, owner, v, c, backing) {
    var st = ensureViewGpuStage(owner, v, c);
    if (!st || st.lost || (st.isLost && st.isLost())) return false;
    var upgradedPrevStage = null;
    if (v._webGpuUpgradePending && (st.backend !== "webgpu" || !st.viewportComposited) && canUpgradeNebulaToWebGpuNow(s, v, st)) {
      v._webGpuUpgradePending = false;
      var nextStage = createWebGpuStage(st.container, st.slotCount, st.isExpanded, st.texSide, st.opaque, makeGpuStageLostHandler(owner, v));
      if (nextStage && (st.backend !== "webgpu" || nextStage.viewportComposited)) {
        upgradedPrevStage = st;
        v.gpuStage = nextStage;
        owner._gpuRenderer = nextStage.renderer;
        if (nextStage.viewportComposited && v._unsubVpReady) {
          try { v._unsubVpReady(); } catch (_) {}
          v._unsubVpReady = null;
        }
        st = nextStage;
      } else if (nextStage) {
        disposeGpuStageObject(nextStage);
      }
    }
    var started = nowMs();
    var isWebGpu = st.backend === "webgpu";
    var gl = st.gl, container = st.container;
    var baseDpr = renderDpr();
    var prep = st.preparedSlots, activeCount = 0;
    var topOwned = !!(v.top && v.top._nebulaInlinePlot && v.top._nebulaInlinePlot.owned);
    var frontOwned = !!(v.front && v.front._nebulaInlinePlot && v.front._nebulaInlinePlot.owned);
    var ownershipMask = 0;
    if (st.isExpanded) {
      var dViewsMask = v.detailViews || [];
      for (var dmi = 0; dmi < dViewsMask.length && dmi < 5; ++dmi) {
        if (dViewsMask[dmi] && dViewsMask[dmi].canvas && dViewsMask[dmi].canvas._nebulaInlinePlot && dViewsMask[dmi].canvas._nebulaInlinePlot.owned)
          ownershipMask |= (1 << dmi);
      }
    } else {
      ownershipMask = (topOwned ? 1 : 0) + (frontOwned ? 2 : 0);
    }
    var ownershipChanged = st.ownershipMask !== ownershipMask;
    st.ownershipMask = ownershipMask;
    var rCount = owner.rasterWorker ? owner.rasterWorker.count : 2;
    var isCoalesced2 = !!owner._coalesced2;
    if (st.isExpanded) {
      var details = s.details, dLen = details ? Math.min(st.slotCount, details.length) : 0;
      for (var di = 0; di < dLen; ++di) {
        var dv = v.detailViews && v.detailViews[di];
        if (!dv || !dv.canvas) continue;
        var ps0 = prep[activeCount++];
        ps0.slot = st.slots[di]; ps0.group = details[di]; ps0.projection = details[di].projectionOnly; ps0.canvas = dv.canvas; ps0.partition = detailOwnerForMode(di, rCount, isCoalesced2);
      }
    } else {
      if (v.top) { var psT = prep[activeCount++]; psT.slot = st.slots[0]; psT.group = s; psT.projection = 0; psT.canvas = v.top; psT.partition = 0; }
      if (v.front) { var psF = prep[activeCount++]; psF.slot = st.slots[1]; psF.group = s; psF.projection = 1; psF.canvas = v.front; psF.partition = 1; }
    }
    var stageW, stageH, stageScale, stageBw, stageBh;
    var canReuseStageLayout = !v._gpuLayoutDirty && !!v.observer && st.stageW > 0 && st.stageH > 0 && st.stageBaseDpr === baseDpr && st.activeRectCount === activeCount;
    if (canReuseStageLayout) {
      stageW = st.stageW; stageH = st.stageH; stageScale = st.stageScale; stageBw = st.stageBw; stageBh = st.stageBh;
    } else {
      stageW = cachedCssWidth(container); stageH = cachedCssHeight(container);
      if (!(stageW > 0 && stageH > 0)) {
        if (upgradedPrevStage) { v.gpuStage = upgradedPrevStage; disposeGpuStageObject(st); }
        v._gpuLayoutDirty = true;
        return false;
      }
      var budget = scaledPixelBudget(st.isExpanded ? GPU_STAGE_EXPANDED_PIXEL_BUDGET : GPU_STAGE_INLINE_PIXEL_BUDGET, baseDpr);
      stageScale = Math.min(baseDpr, Math.sqrt(budget / Math.max(1, stageW * stageH)));
      stageBw = Math.max(1, Math.round(stageW * stageScale));
      stageBh = Math.max(1, Math.round(stageH * stageScale));
    }
    var layoutChanged = false;
    if (st.resize ? st.resize(stageBw, stageBh) : (st.canvas.width !== stageBw || st.canvas.height !== stageBh ? (st.canvas.width = stageBw, st.canvas.height = stageBh, true) : false)) {
      layoutChanged = true;
    }
    if (!canReuseStageLayout || layoutChanged || st.stageW !== stageW || st.stageH !== stageH || st.stageBw !== stageBw || st.stageBh !== stageBh || st.activeRectCount !== activeCount) {
      var sr = container.getBoundingClientRect();
      var scaleX = stageW > 0 && sr.width > 0 ? sr.width / stageW : 1;
      var scaleY = stageH > 0 && sr.height > 0 ? sr.height / stageH : 1;
      for (var ri = 0; ri < activeCount; ++ri) {
        var cEl = prep[ri].canvas;
        var cr = cEl.getBoundingClientRect();
        var bk = backing && backing.get(cEl);
        var cw = (bk && bk.width > 0) ? bk.width : (cachedCssWidth(cEl) || cr.width / scaleX);
        var ch = (bk && bk.height > 0) ? bk.height : (cachedCssHeight(cEl) || cr.height / scaleY);
        var relX = (cr.left - sr.left) / scaleX;
        var relY = (cr.top - sr.top) / scaleY;
        var vpX = Math.round(relX * stageBw / stageW);
        var vpW = Math.max(1, Math.round((relX + cw) * stageBw / stageW) - vpX);
        var vpTop = Math.round(relY * stageBh / stageH);
        var vpBot = Math.round((relY + ch) * stageBh / stageH);
        var vpH = Math.max(1, vpBot - vpTop);
        var vpY = stageBh - vpBot;
        var rectObj = st.slotRects[ri];
        var binding = cEl._nebulaInlinePlot && cEl._nebulaInlinePlot.binding;
        if (binding && (rectObj.cssW !== cw || rectObj.cssH !== ch || rectObj.vpW !== vpW || rectObj.vpH !== vpH || st.stageBaseDpr !== baseDpr)) binding.invalidate();
        rectObj.vpX = vpX; rectObj.vpY = vpY; rectObj.vpTop = vpTop; rectObj.vpW = vpW; rectObj.vpH = vpH; rectObj.cssW = cw; rectObj.cssH = ch; rectObj.dpr = vpW / Math.max(1, cw);
      }
      st.activeRectCount = activeCount;
      st.stageW = stageW; st.stageH = stageH; st.stageBw = stageBw; st.stageBh = stageBh; st.stageScale = stageScale; st.stageBaseDpr = baseDpr;
      v._gpuLayoutDirty = false;
      layoutChanged = true;
    }
    if (activeCount > 0 && ownershipMask === ((1 << activeCount) - 1)) {
      if (upgradedPrevStage) disposeGpuStageObject(upgradedPrevStage);
      return true;
    }
    var anyUpload = false, anyVisible = false, slotDrawChanged = ownershipChanged || st.lastDrawnCount !== activeCount;
    var styleChanged = (st.lastPaletteRef !== c);
    for (var si = 0; si < activeCount; ++si) {
      var ps = prep[si], grp = ps.group, proj = ps.projection, slot = ps.slot;
      if (ps.canvas._nebulaInlinePlot && ps.canvas._nebulaInlinePlot.owned) {
        // Keep the last uploaded cloud/outline intact when the sibling slot triggers
        // a stage composite clear, without uploading fresh frames for the owned slot.
        ps.drawCloud = !!(slot.hasBands0 || slot.hasBands1);
        ps.drawOutline = !!slot.hasContour;
        if (ps.drawCloud || ps.drawOutline) anyVisible = true;
        continue;
      }
      // Synchronous fallback packing (e.g. direct receiveFrame without worker)
      var tSide = st.texSide || SIDE;
      var maxValidY = proj === 1 ? frontMaxScanY(tSide) : tSide - 1;
      if ((!grp.gpuCloud || (upgradedPrevStage && grp.gpuCloud[proj] && grp.gpuCloud[proj].hasCloud && !grp.gpuCloud[proj].tex0 && !grp.gpuCloud[proj].tex1)) && grp.fields && grp.fields[proj] && grp.fields[proj].length && grp.energy > 0) {
        grp.gpuCloud = packOwnedGpuCloud(grp, null, tSide);
      }
      if ((!grp.gpuContour || (upgradedPrevStage && grp.gpuContour[proj] && grp.gpuContour[proj].hasContour && !grp.gpuContour[proj].tex)) && outlineShown(grp.config) && grp.contourEnergy > 0 && grp.contourFields && grp.contourFields[proj] && grp.contourFields[proj].length) {
        grp.gpuContour = packOwnedGpuContour(grp, null, tSide, false);
      }
      var gc = grp.gpuCloud && grp.gpuCloud[proj] || null;
      var gn = outlineShown(grp.config) && grp.contourEnergy > 0 && grp.gpuContour && grp.gpuContour[proj] || null;
      if (gc !== slot.uploadedCloudRef || (gc && gc.packRev !== slot.uploadedCloudRev)) {
        slot.uploadedCloudRef = gc;
        slot.uploadedCloudRev = gc ? gc.packRev : 0;
        if (gc && gc.hasCloud && (gc.tex0 || gc.tex1)) {
          if ((gc.texSide || SIDE) === tSide) {
            var curMinY = Math.max(0, Math.min(maxValidY, gc.minY != null ? gc.minY : 0));
            var curMaxY = Math.max(curMinY, Math.min(maxValidY, gc.maxY != null ? gc.maxY : maxValidY));
            var rowBytes = tSide * 4;
            var slotCloudChanged = false;
            var cloudSeqHint = (s.sequence && s.sequence > 0n)
              ? ((s.generation || 0) + ":" + s.sequence + ":" + (grp.deposits || 0) + ":" + Math.round((grp.energy || 0) * 1e4) + ":" + (gc.fieldPeak ? Math.round(gc.fieldPeak * 1e4) : 0) + ":" + Math.round((gc.exposure || 0) * 1e4))
              : null;
            if (!isWebGpu) gl.activeTexture(gl.TEXTURE0);
            if (gc.hasLow !== false && gc.tex0) {
              var upMin0 = slot.prevMaxY0 >= 0 ? Math.min(curMinY, slot.prevMinY0) : curMinY;
              var upMax0 = slot.prevMaxY0 >= 0 ? Math.max(curMaxY, slot.prevMaxY0) : curMaxY;
              upMin0 = Math.max(0, upMin0); upMax0 = Math.min(maxValidY, upMax0);
              var upH0 = upMax0 - upMin0 + 1;
              var sub0 = gc.tex0.subarray(upMin0 * rowBytes, (upMax0 + 1) * rowBytes);
              var sig0 = hashTexSubarray(sub0, upMin0, upMax0, cloudSeqHint ? (cloudSeqHint + ":0") : null);
              if (!slot.hasBands0 || slot.blurredSig0 !== sig0) {
                if (isWebGpu) {
                  st.device.queue.writeTexture({ texture: slot.raw0, origin: { x: 0, y: upMin0, z: 0 } }, sub0, { bytesPerRow: rowBytes, rowsPerImage: upH0 }, { width: tSide, height: upH0, depthOrArrayLayers: 1 });
                  queueWebGpuBlur(st, false, slot, "raw0Bg", st.pingRgbaView, slot.blur0View, st.cloudKernel, upMin0, upMax0, 2.0);
                } else {
                  gl.bindTexture(gl.TEXTURE_2D, slot.raw0);
                  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, upMin0, tSide, upH0, gl.RGBA, gl.UNSIGNED_BYTE, sub0);
                  runGpuBlur(st, slot.raw0, st.pingRgbaFbo, st.pingRgba, slot.blur0Fbo, st.cloudKernel, upMin0, upMax0, 2.0);
                }
                slot.blurredSig0 = sig0;
                slotCloudChanged = true;
              }
              slot.prevMinY0 = curMinY; slot.prevMaxY0 = curMaxY; slot.hasBands0 = true;
            } else if (slot.hasBands0) {
              slot.hasBands0 = false;
              slot.blurredSig0 = "";
              slotCloudChanged = true;
            }
            if (gc.hasHigh !== false && gc.tex1) {
              var upMin1 = slot.prevMaxY1 >= 0 ? Math.min(curMinY, slot.prevMinY1) : curMinY;
              var upMax1 = slot.prevMaxY1 >= 0 ? Math.max(curMaxY, slot.prevMaxY1) : curMaxY;
              upMin1 = Math.max(0, upMin1); upMax1 = Math.min(maxValidY, upMax1);
              var upH1 = upMax1 - upMin1 + 1;
              var sub1 = gc.tex1.subarray(upMin1 * rowBytes, (upMax1 + 1) * rowBytes);
              var sig1 = hashTexSubarray(sub1, upMin1, upMax1, cloudSeqHint ? (cloudSeqHint + ":1") : null);
              if (!slot.hasBands1 || slot.blurredSig1 !== sig1) {
                if (isWebGpu) {
                  st.device.queue.writeTexture({ texture: slot.raw1, origin: { x: 0, y: upMin1, z: 0 } }, sub1, { bytesPerRow: rowBytes, rowsPerImage: upH1 }, { width: tSide, height: upH1, depthOrArrayLayers: 1 });
                  queueWebGpuBlur(st, false, slot, "raw1Bg", st.pingRgbaView, slot.blur1View, st.cloudKernel, upMin1, upMax1, 2.0);
                } else {
                  gl.bindTexture(gl.TEXTURE_2D, slot.raw1);
                  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, upMin1, tSide, upH1, gl.RGBA, gl.UNSIGNED_BYTE, sub1);
                  runGpuBlur(st, slot.raw1, st.pingRgbaFbo, st.pingRgba, slot.blur1Fbo, st.cloudKernel, upMin1, upMax1, 2.0);
                }
                slot.blurredSig1 = sig1;
                slotCloudChanged = true;
              }
              slot.prevMinY1 = curMinY; slot.prevMaxY1 = curMaxY; slot.hasBands1 = true;
            } else if (slot.hasBands1) {
              slot.hasBands1 = false;
              slot.blurredSig1 = "";
              slotCloudChanged = true;
            }
            slot.hasCloud = slot.hasBands0 || slot.hasBands1;
            if (slotCloudChanged) {
              slot.cloudRev++; anyUpload = true;
            }
          }
          if (!gc._ownedBuffer) {
            if (gc.tex0 && gc.tex0.buffer) recycleGpuBuffer(owner, ps.partition, gc.tex0.buffer);
            if (gc.tex1 && gc.tex1.buffer) recycleGpuBuffer(owner, ps.partition, gc.tex1.buffer);
          }
          gc.tex0 = null; gc.tex1 = null;
        } else if (!gc || !gc.hasCloud) {
          if (slot.hasCloud || slot.hasBands0 || slot.hasBands1) { slot.hasCloud = false; slot.hasBands0 = false; slot.hasBands1 = false; slot.blurredSig0 = ""; slot.blurredSig1 = ""; slot.cloudRev++; anyUpload = true; }
        }
      }
      if (gn !== slot.uploadedContourRef) {
        slot.uploadedContourRef = gn;
        if (gn && gn.hasContour && gn.tex) {
          if ((gn.texSide || SIDE) === tSide) {
            var cMinY = Math.max(0, Math.min(maxValidY, gn.minY != null ? gn.minY : 0));
            var cMaxY = Math.max(cMinY, Math.min(maxValidY, gn.maxY != null ? gn.maxY : maxValidY));
            var upMinC = slot.prevMaxYC >= 0 ? Math.min(cMinY, slot.prevMinYC) : cMinY;
            var upMaxC = slot.prevMaxYC >= 0 ? Math.max(cMaxY, slot.prevMaxYC) : cMaxY;
            upMinC = Math.max(0, upMinC); upMaxC = Math.min(maxValidY, upMaxC);
            var upHC = upMaxC - upMinC + 1;
            var subC = gn.tex.subarray(upMinC * tSide, (upMaxC + 1) * tSide);
            var contourSeqHint = (s.sequence && s.sequence > 0n)
              ? ((s.generation || 0) + ":" + s.sequence + ":" + Math.round((grp.contourEnergy || 0) * 1e4) + ":" + (gn.fieldPeak ? Math.round(gn.fieldPeak * 1e4) : 0) + ":" + Math.round((gn.exposure || 0) * 1e4) + ":" + Math.round((gn.opacity || 0) * 1e4) + ":c")
              : null;
            var sigC = hashTexSubarray(subC, upMinC, upMaxC, contourSeqHint);
            if (!slot.hasContour || slot.blurredSigC !== sigC) {
              if (isWebGpu) {
                st.device.queue.writeTexture({ texture: slot.rawC, origin: { x: 0, y: upMinC, z: 0 } }, subC, { bytesPerRow: tSide, rowsPerImage: upHC }, { width: tSide, height: upHC, depthOrArrayLayers: 1 });
                queueWebGpuBlur(st, true, slot, "rawCBg", st.pingRView, slot.blurCView, st.contourKernel, upMinC, upMaxC, 2.0);
              } else {
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, slot.rawC);
                gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, upMinC, tSide, upHC, gl.RED, gl.UNSIGNED_BYTE, subC);
                runGpuBlur(st, slot.rawC, st.pingRFbo, st.pingR, slot.blurCFbo, st.contourKernel, upMinC, upMaxC, 2.0);
              }
              slot.blurredSigC = sigC;
              slot.hasContour = true; slot.contourRev++; anyUpload = true;
            }
            slot.prevMinYC = cMinY; slot.prevMaxYC = cMaxY;
          }
          if (gn.tex.buffer) recycleGpuBuffer(owner, ps.partition, gn.tex.buffer);
          gn.tex = null;
        } else if (gn && gn.reuseContour && gn.hasContour) {
          // Retain previously uploaded & blurred slow contour texture between 30 Hz contour packs.
        } else if (!gn || !gn.hasContour) {
          if (slot.hasContour) { slot.hasContour = false; slot.blurredSigC = ""; slot.contourRev++; anyUpload = true; }
        }
      }
      var cpPres = cloudPresentationGain(grp, proj), cpScale = (grp.displayLazy ? grp.displayFieldScale : 1) * cpPres;
      var cloudFade = grp.energy > 0 ? (cpScale >= .999 ? 1 : Math.max(0, Math.min(1, Math.sqrt(Math.max(0, cpScale))))) : 0;
      var drawCloud = !!(slot.hasCloud && gc && gc.bandAlphas && cloudFade > 1e-3);
      var contourOpacity = 0;
      if (slot.hasContour && gn && outlineShown(grp.config) && grp.contourEnergy > 0) {
        var cScale = grp.displayLazy ? grp.displayContourScale : 1;
        var cAlphaRaw = .48 * (-Math.expm1(-gn.fieldPeak * cScale * gn.exposure));
        contourOpacity = Math.min(1, cAlphaRaw / .48);
      }
      var drawOutline = contourOpacity > 1e-3;
      if (drawCloud || drawOutline) anyVisible = true;
      var fadeQ = drawCloud ? Math.round(cloudFade * 255) : 0;
      var opQ = drawOutline ? Math.round(contourOpacity * 255) : 0;
      if (slot.lastDrawnCloudRev !== slot.cloudRev || slot.lastDrawnFadeQ !== fadeQ || slot.lastDrawnContourRev !== slot.contourRev || slot.lastDrawnOpQ !== opQ) {
        slotDrawChanged = true;
      }
      ps.rect = st.slotRects[si]; ps.drawCloud = drawCloud; ps.bandAlphas = gc && gc.bandAlphas; ps.cloudFade = cloudFade; ps.drawOutline = drawOutline; ps.contourOpacity = contourOpacity; ps.fadeQ = fadeQ; ps.opQ = opQ;
    }
    if (!anyVisible) {
      var needsClearPrime = !!(isWebGpu && st._primeRemaining > 0);
      if (!st.isCleared || layoutChanged || ((st.opaque || st.viewportComposited) && styleChanged) || needsClearPrime) {
        var cSurf = c && c.surfaceNorm || [0, 0, 0];
        if (isWebGpu) {
          if (st.viewportComposited) {
            st._stagedDrawCount = 0;
            if (c && c.surface) st._stagedSurfaceCss = c.surface;
            var vpHub = nebulaAnalyzerHub();
            if (vpHub && typeof vpHub.requestViewportComposite === "function") {
              vpHub.requestViewportComposite();
            }
          } else {
            try {
              var clrView = acquireNebulaSwapView(st);
              if (!clrView) throw new Error("swapchain unavailable");
              var clrEnc = st.device.createCommandEncoder();
              flushWebGpuBlurs(st, clrEnc);
              var clrPass = clrEnc.beginRenderPass({
                colorAttachments: [{
                  view: clrView,
                  loadOp: "clear",
                  storeOp: "store",
                  clearValue: st.opaque ? { r: cSurf[0], g: cSurf[1], b: cSurf[2], a: 1 } : { r: 0, g: 0, b: 0, a: 0 }
                }]
              });
              clrPass.end();
              st.device.queue.submit([clrEnc.finish()]);
              if (st._primeRemaining > 0) --st._primeRemaining;
            } catch (_) {
              if (typeof st.markLost === "function") st.markLost();
              else st.lost = true;
            }
          }
        } else {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.disable(gl.SCISSOR_TEST);
          gl.viewport(0, 0, stageBw, stageBh);
          if (st.opaque) gl.clearColor(cSurf[0], cSurf[1], cSurf[2], 1);
          else gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        st.isCleared = true;
        st.hasDrawn = true;
        st.lastDrawMs = started;
        st.lastPaletteRef = c;
        st.lastDrawnCount = activeCount;
        for (var ci0 = 0; ci0 < activeCount; ++ci0) {
          var cs0 = prep[ci0].slot;
          cs0.lastDrawnCloudRev = cs0.cloudRev; cs0.lastDrawnFadeQ = 0; cs0.lastDrawnContourRev = cs0.contourRev; cs0.lastDrawnOpQ = 0;
        }
        owner.gpuStageDrawCount = (owner.gpuStageDrawCount || 0) + 1;
        if (isWebGpu && !st.lost && st._primeRemaining > 0 && !owner.disposed) schedulePaint(owner);
      } else {
        if (isWebGpu && st._pendingBlurCount > 0) {
          try {
            var bOnlyEnc = st.device.createCommandEncoder();
            flushWebGpuBlurs(st, bOnlyEnc);
            st.device.queue.submit([bOnlyEnc.finish()]);
          } catch (_) {
            if (typeof st.markLost === "function") st.markLost();
            else st.lost = true;
          }
        }
        owner.gpuStageSkipCount = (owner.gpuStageSkipCount || 0) + 1;
      }
      if (upgradedPrevStage) disposeGpuStageObject(upgradedPrevStage);
      return true;
    }
    // Strict prepareForDisplay() dirty-gating: when no slot uploaded, layout/theme/fade/outline
    // are unchanged, and the stage has already presented this exact buffer, skip ALL WebGPU/WebGL2
    // presentation calls (never calling getCurrentTexture()/bindFramebuffer(null)) so WebKit
    // preserves the composited IOSurface with zero flicker.
    if (!anyUpload && !layoutChanged && !styleChanged && !(isWebGpu && st._primeRemaining > 0) && st.hasDrawn && !st.isCleared) {
      if (!slotDrawChanged || (!st.isExpanded && detailsActive(owner) && (started - st.lastDrawMs) < 31)) {
        owner.gpuStageSkipCount = (owner.gpuStageSkipCount || 0) + 1;
        if (upgradedPrevStage) disposeGpuStageObject(upgradedPrevStage);
        return true;
      }
    }
    var isPrimeOnly = !anyUpload && !layoutChanged && !styleChanged && !slotDrawChanged && isWebGpu && st._primeRemaining > 0;
    var drewOk = drawGpuStageComposite(st, c, activeCount, isPrimeOnly);
    if (!drewOk && upgradedPrevStage) {
      v.gpuStage = upgradedPrevStage;
      owner._gpuRenderer = upgradedPrevStage.renderer;
      disposeGpuStageObject(st);
      return true;
    }
    if (upgradedPrevStage) disposeGpuStageObject(upgradedPrevStage);
    st.isCleared = false;
    st.hasDrawn = true;
    st.lastDrawMs = started;
    st.lastPaletteRef = c;
    st.lastDrawnCount = activeCount;
    var elapsed = nowMs() - started;
    owner.gpuPaintTotalMs = (owner.gpuPaintTotalMs || 0) + elapsed;
    owner.gpuPaintCount = (owner.gpuPaintCount || 0) + 1;
    owner.gpuStageDrawCount = (owner.gpuStageDrawCount || 0) + 1;
    if (isWebGpu && drewOk && !st.lost && st._primeRemaining > 0 && !owner.disposed) schedulePaint(owner);
    return true;
  }
  function recordPaintFps(s, now) {
    if (!s._paintStamps) { s._paintStamps = new Float64Array(128); s._paintStampCount = 0; s._paintStampHead = 0; }
    s._paintStamps[s._paintStampHead] = now;
    s._paintStampHead = (s._paintStampHead + 1) & 127;
    if (s._paintStampCount < 128) s._paintStampCount++;
  }
  function computePaintFps(s, now) {
    if (!s || !s._paintStamps || !s._paintStampCount) return 0;
    var cutoff = now - 1000, count = 0, oldest = now;
    for (var i = 0; i < s._paintStampCount; ++i) {
      var ts = s._paintStamps[i];
      if (ts >= cutoff) { count++; if (ts < oldest) oldest = ts; }
    }
    if (count < 2) return count;
    var span = now - oldest;
    return span > 50 ? Math.round((count - 1) * 1000 / span * 10) / 10 : count;
  }
  function syncPerfTelemetry(s) {
    if (typeof window !== "object" || !window) return;
    var gpuActive = false, gpuRenderer = s._gpuRenderer || null, gpuBackend = null, allowed = canUseGpuStage(s);
    if (allowed) s.views.forEach(function (v) { if (v.gpuStage && !v.gpuStage.lost) { gpuActive = true; gpuRenderer = v.gpuStage.renderer; gpuBackend = v.gpuStage.backend || "webgl2"; } });
    var gpuAvg = s.gpuPaintCount ? Math.round((s.gpuPaintTotalMs / s.gpuPaintCount) * 100) / 100 : 0;
    var perf = window.__chloraNebulaPerf;
    if (!perf) perf = window.__chloraNebulaPerf = {};
    perf.gpuStageActive = gpuActive;
    perf.gpuRenderer = gpuActive ? gpuRenderer : null;
    perf.gpuBackend = gpuActive ? gpuBackend : null;
    perf.gpuPaintAvgMs = gpuAvg;
    perf.paintFps = computePaintFps(s, nowMs());
    perf.expandedPixelBudget = EXPANDED_PIXEL_BUDGET;
    perf.renderScale = renderDpr();
    perf.gpuSide = gpuGridSide(perf.renderScale);
    perf.gpuStageDraws = s.gpuStageDrawCount || 0;
    perf.gpuStageSkips = s.gpuStageSkipCount || 0;
  }

  function canTransferOffscreen(canvas) {
    // On macOS WKWebView, transferControlToOffscreen() forces per-canvas
    // PlaceholderRenderingContext semaphore waits and IOSurfaceDrawable destroy
    // churn across all 5-7 Nebula canvases. Direct main-thread 2D canvas painting
    // using worker-shaded 192x192 RGBA + cached Path2D/layers batches all canvases
    // into one compositor commit per frame.
    if (!window.__chloraNebulaForceOffscreen) return false;
    return !!(canvas &&
      typeof canvas.transferControlToOffscreen === "function" &&
      typeof window.OffscreenCanvas === "function" &&
      typeof window.Worker === "function" &&
      typeof window.Blob === "function" &&
      window.URL && typeof window.URL.createObjectURL === "function" &&
      !window.__chloraNebulaDisableOffscreen);
  }
  function renderWorkerMain() {
    var surfaces = new Map();
    function freeLayer(surf, prop) {
      var layer = surf[prop];
      if (layer) {
        if (layer.canvas) { layer.canvas.width = 0; layer.canvas.height = 0; }
        surf[prop] = null;
      }
    }
    function traceContourPaths(target, paths, originX, originY, scale, cx, cy, maxR, isFront, maxY) {
      var maxR2 = maxR * maxR;
      var clampedX = traceContourPaths._cx || (traceContourPaths._cx = new Float64Array(512));
      var clampedY = traceContourPaths._cy || (traceContourPaths._cy = new Float64Array(512));
      for (var pi = 0; pi < paths.length; ++pi) {
        var path = paths[pi], points = path.points, count = points.length;
        if (!count) continue;
        if (count > clampedX.length) {
          clampedX = traceContourPaths._cx = new Float64Array(count * 2);
          clampedY = traceContourPaths._cy = new Float64Array(count * 2);
        }
        for (var ci = 0; ci < count; ++ci) {
          var px = originX + points[ci][0] * scale, py = originY + points[ci][1] * scale;
          if (isFront && py > maxY) py = maxY;
          var dx = px - cx, dy = py - cy, d2 = dx * dx + dy * dy;
          if (d2 > maxR2) {
            var inv = maxR / Math.sqrt(d2);
            px = cx + dx * inv;
            py = cy + dy * inv;
          }
          clampedX[ci] = px;
          clampedY[ci] = py;
        }
        if (!path.closed || count < 3 || !target.quadraticCurveTo) {
          for (var i = 0; i < count; ++i) {
            if (i) target.lineTo(clampedX[i], clampedY[i]); else target.moveTo(clampedX[i], clampedY[i]);
          }
          if (path.closed) target.closePath();
          continue;
        }
        var lx = clampedX[count - 1], ly = clampedY[count - 1], fx = clampedX[0], fy = clampedY[0];
        target.moveTo((lx + fx) * .5, (ly + fy) * .5);
        for (var j = 0; j < count; ++j) {
          var nj = j + 1 < count ? j + 1 : 0;
          var ax = clampedX[j], ay = clampedY[j];
          target.quadraticCurveTo(ax, ay, (ax + clampedX[nj]) * .5, (ay + clampedY[nj]) * .5);
        }
        target.closePath();
      }
    }
    function paintContourInWorker(ctx, surf, cmd, pal) {
      var contour = cmd.contour;
      if (!contour) return;
      var paths = surf.lastContourPaths;
      if (!paths || !paths.length) return;
      var scale = cmd.outer * DOMAIN * 2 / (SIDE - 1), originX = cmd.cx - cmd.outer * DOMAIN, originY = cmd.cy - cmd.outer * DOMAIN;
      var maxR = Math.max(1, cmd.outer - 1.15), isFront = !!cmd.projection, maxY = cmd.cy - 1.15;
      var opacity = contour.opacity;
      ctx.save();
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (typeof Path2D === "function" && typeof ctx.quadraticCurveTo === "function") {
        var pKey = originX + "|" + originY + "|" + scale + "|" + cmd.cx + "|" + cmd.cy + "|" + cmd.outer + "|" + cmd.projection;
        var p2d = surf.contourPathKey === pKey ? surf.contourPath2D : null;
        if (!p2d) {
          p2d = new Path2D();
          traceContourPaths(p2d, paths, originX, originY, scale, cmd.cx, cmd.cy, maxR, isFront, maxY);
          surf.contourPathKey = pKey;
          surf.contourPath2D = p2d;
        }
        ctx.globalAlpha = opacity * pal.outlineFillAlpha; ctx.fillStyle = pal.outlineFill; ctx.fill(p2d);
        ctx.globalAlpha = opacity; ctx.strokeStyle = pal.outlineCasing; ctx.lineWidth = 2.25; ctx.stroke(p2d);
        ctx.strokeStyle = pal.outlineCore; ctx.lineWidth = 1; ctx.stroke(p2d);
      } else {
        ctx.beginPath(); traceContourPaths(ctx, paths, originX, originY, scale, cmd.cx, cmd.cy, maxR, isFront, maxY);
        ctx.globalAlpha = opacity * pal.outlineFillAlpha; ctx.fillStyle = pal.outlineFill; ctx.fill();
        ctx.globalAlpha = opacity; ctx.strokeStyle = pal.outlineCasing; ctx.lineWidth = 2.25; ctx.stroke();
        ctx.strokeStyle = pal.outlineCore; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
    }
    function paintGuidesDirect(ctx, cmd, pal, rays, fade) {
      if (!(fade > 1e-3)) return;
      var cx = cmd.cx, cy = cmd.cy, radius = cmd.outer, inner = cmd.inner;
      ctx.strokeStyle = pal.grid; ctx.globalAlpha = fade; ctx.lineWidth = .65; ctx.beginPath();
      for (var ri = 0; ri < rays.length; ++ri) {
        var ray = rays[ri], start = Math.min(inner, ray.length * radius);
        ctx.moveTo(cx + ray.dx * start, cy + ray.dy * start);
        ctx.lineTo(cx + ray.dx * radius, cy + ray.dy * radius);
      }
      ctx.stroke();
      ctx.strokeStyle = pal.dim; ctx.globalAlpha = .65 * fade; ctx.lineWidth = .8;
      ctx.beginPath(); ctx.arc(cx, cy, radius, cmd.projection ? Math.PI : 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, inner, cmd.projection ? Math.PI : 0, 2 * Math.PI); ctx.stroke();
      if (cmd.projection) { ctx.beginPath(); ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    function blitGuideLayerInWorker(ctx, surf, cmd, pal, rays, fade) {
      if (!(fade > 1e-3)) return;
      var guideKey = cmd.bw + "|" + cmd.bh + "|" + cmd.width + "|" + cmd.height + "|" + cmd.cx + "|" + cmd.cy + "|" + cmd.outer + "|" + cmd.projection + "|" + pal.grid + "|" + pal.dim + "|" + surf.speakersRev;
      var layer = surf.guideLayer;
      if (!layer || layer.key !== guideKey) {
        var lc = layer && layer.canvas || new OffscreenCanvas(cmd.bw, cmd.bh);
        if (lc.width !== cmd.bw) lc.width = cmd.bw;
        if (lc.height !== cmd.bh) lc.height = cmd.bh;
        var lctx = lc.getContext("2d");
        if (lctx) {
          lctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
          lctx.clearRect(0, 0, cmd.width, cmd.height);
          paintGuidesDirect(lctx, cmd, pal, rays, 1);
          layer = surf.guideLayer = { key: guideKey, canvas: lc };
        }
      }
      if (layer && layer.canvas) {
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = fade;
        ctx.drawImage(layer.canvas, 0, 0);
        ctx.restore();
      }
    }
    function paintPhaseSpeakersBatched(ctx, cmd, pal, speakers, selected) {
      if (!speakers.length) return;
      var cx = cmd.cx, cy = cmd.cy, radius = cmd.outer;
      var selA = selected ? selected.a : -1, selB = selected ? selected.b : -1;
      var activeCoords = null, inactiveCoords = [];
      for (var si = 0; si < speakers.length; ++si) {
        var sp = speakers[si], sx0 = cx + radius * sp.x, sy0 = cy - radius * sp.y, isAct = false;
        if (selected) {
          var chs = sp.channels;
          for (var ci = 0; ci < chs.length; ++ci) {
            if (chs[ci] === selA || chs[ci] === selB) { isAct = true; break; }
          }
        }
        if (isAct) {
          if (!activeCoords) activeCoords = [];
          activeCoords.push(sx0, sy0);
        } else {
          inactiveCoords.push(sx0, sy0);
        }
      }
      if (inactiveCoords.length) {
        ctx.fillStyle = pal.surface; ctx.globalAlpha = .84; ctx.beginPath();
        for (var ii = 0; ii < inactiveCoords.length; ii += 2) {
          var ix = inactiveCoords[ii], iy = inactiveCoords[ii + 1];
          ctx.moveTo(ix + 5, iy); ctx.arc(ix, iy, 5, 0, 2 * Math.PI);
        }
        ctx.fill();
        ctx.fillStyle = pal.ink; ctx.globalAlpha = 1; ctx.beginPath();
        for (var ii2 = 0; ii2 < inactiveCoords.length; ii2 += 2) {
          var ix2 = inactiveCoords[ii2], iy2 = inactiveCoords[ii2 + 1];
          ctx.moveTo(ix2 + 3.8, iy2); ctx.arc(ix2, iy2, 3.8, 0, 2 * Math.PI);
        }
        ctx.fill();
        ctx.strokeStyle = pal.ink; ctx.globalAlpha = .34; ctx.lineWidth = 1; ctx.beginPath();
        for (var ii3 = 0; ii3 < inactiveCoords.length; ii3 += 2) {
          var ix3 = inactiveCoords[ii3], iy3 = inactiveCoords[ii3 + 1];
          ctx.moveTo(ix3 + 5.6, iy3); ctx.arc(ix3, iy3, 5.6, 0, 2 * Math.PI);
        }
        ctx.stroke();
      }
      if (activeCoords) {
        ctx.fillStyle = pal.surface; ctx.globalAlpha = .84; ctx.beginPath();
        for (var ai = 0; ai < activeCoords.length; ai += 2) {
          var ax0 = activeCoords[ai], ay0 = activeCoords[ai + 1];
          ctx.moveTo(ax0 + 6.2, ay0); ctx.arc(ax0, ay0, 6.2, 0, 2 * Math.PI);
        }
        ctx.fill();
        ctx.fillStyle = selected.hex; ctx.globalAlpha = 1; ctx.beginPath();
        for (var ai2 = 0; ai2 < activeCoords.length; ai2 += 2) {
          var ax1 = activeCoords[ai2], ay1 = activeCoords[ai2 + 1];
          ctx.moveTo(ax1 + 5, ay1); ctx.arc(ax1, ay1, 5, 0, 2 * Math.PI);
        }
        ctx.fill();
        ctx.strokeStyle = selected.hex; ctx.globalAlpha = .76; ctx.lineWidth = 1.45; ctx.beginPath();
        for (var ai3 = 0; ai3 < activeCoords.length; ai3 += 2) {
          var ax2 = activeCoords[ai3], ay2 = activeCoords[ai3 + 1];
          ctx.moveTo(ax2 + 6.8, ay2); ctx.arc(ax2, ay2, 6.8, 0, 2 * Math.PI);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function blitStaticChromeInWorker(ctx, surf, cmd, pal, speakers, rays) {
      var staticKey = cmd.bw + "|" + cmd.bh + "|" + cmd.width + "|" + cmd.height + "|" + cmd.cx + "|" + cmd.cy + "|" + cmd.outer + "|" + cmd.projection + "|" + cmd.paletteKey + "|" + surf.speakersRev;
      var layer = surf.staticLayer;
      if (!layer || layer.key !== staticKey) {
        var lc = layer && layer.canvas || new OffscreenCanvas(cmd.bw, cmd.bh);
        if (lc.width !== cmd.bw) lc.width = cmd.bw;
        if (lc.height !== cmd.bh) lc.height = cmd.bh;
        var lctx = lc.getContext("2d");
        if (lctx) {
          lctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
          lctx.clearRect(0, 0, cmd.width, cmd.height);
          paintGuidesDirect(lctx, cmd, pal, rays, 1);
          if (speakers.length) {
            var cx = cmd.cx, cy = cmd.cy, radius = cmd.outer;
            lctx.fillStyle = pal.ink; lctx.globalAlpha = 1; lctx.beginPath();
            for (var si = 0; si < speakers.length; ++si) {
              var sp = speakers[si], sx0 = cx + radius * sp.x, sy0 = cy - radius * sp.y;
              lctx.moveTo(sx0 + 3.8, sy0); lctx.arc(sx0, sy0, 3.8, 0, 2 * Math.PI);
            }
            lctx.fill();
            lctx.strokeStyle = pal.ink; lctx.globalAlpha = .34; lctx.lineWidth = 1; lctx.beginPath();
            for (var si2 = 0; si2 < speakers.length; ++si2) {
              var sp2 = speakers[si2], sx1 = cx + radius * sp2.x, sy1 = cy - radius * sp2.y;
              lctx.moveTo(sx1 + 5.6, sy1); lctx.arc(sx1, sy1, 5.6, 0, 2 * Math.PI);
            }
            lctx.stroke(); lctx.globalAlpha = 1;
          }
          layer = surf.staticLayer = { key: staticKey, canvas: lc };
        }
      }
      if (layer && layer.canvas) {
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
        ctx.drawImage(layer.canvas, 0, 0);
        ctx.restore();
      }
    }
    function paintPhaseLabelsInWorker(ctx, surf, cmd, pal, speakers, selected) {
      var fade = Math.max(0, Math.min(1, cmd.reveal));
      if (!(fade > 1e-3)) return;
      var light = !!pal.light;
      var haloColour = light ? "rgba(244,241,232,0.88)" : "rgba(18,18,18,0.84)";
      var selectedKey = selected ? pairKey(selected.a, selected.b) : -1;
      var layoutKey = cmd.width + "|" + cmd.height + "|" + cmd.outer + "|" + cmd.projection + "|" + selectedKey + "|" + pal.font + "|" + cmd.paletteKey + "|" + surf.speakersRev;
      ctx.save();
      ctx.shadowBlur = 0; ctx.font = "500 10px " + pal.font; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.miterLimit = 2;
      var placedLabels;
      if (surf.phaseLabelCache && surf.phaseLabelCache.key === layoutKey) {
        placedLabels = surf.phaseLabelCache.items;
      } else {
        var occupied = [], height = 12, limit = Math.min(32, Math.max(4, Math.floor(cmd.outer / 4))), ordered = speakers.slice();
        function active(point) { return selected && point.channels.some(function (i) { return i === selected.a || i === selected.b; }); }
        ordered.sort(function (a, b) { return Number(!!active(b)) - Number(!!active(a)); });
        var bottomLimit = selected ? cmd.height - 21 : cmd.height - 2;
        placedLabels = [];
        for (var oi = 0; oi < ordered.length; ++oi) {
          var point = ordered[oi];
          if (occupied.length >= limit && !active(point)) continue;
          var names = point.names || [], label = names.length > 3 ? names[0] + " +" + (names.length - 1) : names.join("/");
          var max = Math.max(32, Math.min(100, cmd.width * .34));
          while (label.length > 2 && ctx.measureText(label).width > max) label = label.slice(0, -2) + "…";
          var textW = ctx.measureText(label).width, lw = textW + 4, x = cmd.cx + point.x * cmd.outer, y = cmd.cy - point.y * cmd.outer;
          var rawLen = Math.hypot(point.x, point.y), nx = rawLen > 1e-3 ? point.x / rawLen : 0, ny = rawLen > 1e-3 ? -point.y / rawLen : -1, placed = null;
          var offsets = cmd.projection && point.y < .05 ? [[0, 15], [nx * 10, 15], [nx * 14, -14], [0, -16], [-nx * 14, -14], [14, -14], [-14, -14], [0, -24]] : [[nx * 14, ny * 14], [nx * 22, ny * 22], [-nx * 17, -ny * 17], [14, -14], [-14, -14], [14, 14], [-14, 14], [0, -24]];
          for (var ofi = 0; ofi < offsets.length; ++ofi) {
            var off = offsets[ofi], left = x + off[0] - (off[0] < -2 ? lw : off[0] > 2 ? 0 : lw / 2), top = y + off[1] - height / 2;
            var box = { left: left, top: top, right: left + lw, bottom: top + height };
            if (left < 2 || top < 2 || box.right > cmd.width - 2 || box.bottom > bottomLimit) continue;
            var hit = false;
            for (var k = 0; k < occupied.length; ++k) {
              var other = occupied[k];
              if (box.left < other.right + 2 && box.right > other.left - 2 && box.top < other.bottom + 1 && box.bottom > other.top - 1) { hit = true; break; }
            }
            if (!hit) { placed = box; break; }
          }
          if (!placed) continue;
          occupied.push(placed);
          placedLabels.push({ label: label, tx: placed.left + 2, ty: placed.top + height / 2, isActive: !!active(point) });
        }
        surf.phaseLabelCache = { key: layoutKey, items: placedLabels };
      }
      if (placedLabels.length && cmd.bw > 0 && cmd.bh > 0) {
        var layerKey = layoutKey + "|" + cmd.bw + "|" + cmd.bh + "|" + haloColour + "|" + pal.ink + "|" + (selected ? 1 : 0);
        var layer = surf.phaseLabelLayer;
        if (!layer || layer.key !== layerKey) {
          var lc = layer && layer.canvas || new OffscreenCanvas(cmd.bw, cmd.bh);
          if (lc.width !== cmd.bw) lc.width = cmd.bw;
          if (lc.height !== cmd.bh) lc.height = cmd.bh;
          var lctx = lc.getContext("2d");
          if (lctx) {
            lctx.setTransform(cmd.bw / cmd.width, 0, 0, cmd.bh / cmd.height, 0, 0);
            lctx.clearRect(0, 0, cmd.width, cmd.height);
            lctx.shadowBlur = 0; lctx.font = "500 10px " + pal.font; lctx.textAlign = "left"; lctx.textBaseline = "middle"; lctx.lineJoin = "round"; lctx.lineCap = "round"; lctx.miterLimit = 2;
            for (var li = 0; li < placedLabels.length; ++li) {
              var item = placedLabels[li], alpha = item.isActive ? 1 : selected ? .54 : .88;
              lctx.globalAlpha = alpha; lctx.strokeStyle = haloColour; lctx.lineWidth = 3;
              if (typeof lctx.strokeText === "function") lctx.strokeText(item.label, item.tx, item.ty);
              lctx.fillStyle = pal.ink; lctx.fillText(item.label, item.tx, item.ty);
            }
            layer = surf.phaseLabelLayer = { key: layerKey, canvas: lc };
          }
        }
        if (layer && layer.canvas) {
          ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = fade;
          ctx.drawImage(layer.canvas, 0, 0);
          ctx.restore();
        }
      }
      if (selected && cmd.selectedReadout) {
        var aName = cmd.selectedAName || "", bName = cmd.selectedBName || "", valStr = (selected.value >= 0 ? "+" : "") + selected.value.toFixed(2);
        var readout = cmd.selectedReadout, padX = 8, dotSpan = 10, pillH = 17, pillR = pillH * .5;
        while (ctx.measureText(readout).width + padX * 2 + dotSpan > cmd.width - 8 && (aName.length > 3 || bName.length > 3)) {
          if (aName.length >= bName.length && aName.length > 3) aName = aName.slice(0, -2) + "…";
          else bName = bName.slice(0, -2) + "…";
          readout = aName + " ↔ " + bName + "   " + valStr;
        }
        var pillW = Math.min(cmd.width - 6, ctx.measureText(readout).width + padX * 2 + dotSpan), left = (cmd.width - pillW) * .5, top = cmd.height - pillH - 2, pcy = top + pillR;
        ctx.beginPath(); ctx.moveTo(left + pillR, top); ctx.lineTo(left + pillW - pillR, top); ctx.arc(left + pillW - pillR, pcy, pillR, -Math.PI * .5, Math.PI * .5); ctx.lineTo(left + pillR, top + pillH); ctx.arc(left + pillR, pcy, pillR, Math.PI * .5, Math.PI * 1.5); ctx.closePath();
        ctx.globalAlpha = .92 * fade; ctx.fillStyle = light ? "rgba(232,229,218,0.94)" : "rgba(28,28,28,0.90)"; ctx.fill();
        ctx.globalAlpha = .72 * fade; ctx.strokeStyle = pal.grid; ctx.lineWidth = .8; ctx.stroke();
        ctx.beginPath(); ctx.arc(left + padX + 3, pcy, 3, 0, 2 * Math.PI); ctx.globalAlpha = fade; ctx.fillStyle = selected.hex; ctx.fill();
        ctx.fillStyle = pal.ink; ctx.fillText(readout, left + padX + dotSpan, pcy);
      }
      ctx.restore();
    }
    self.onmessage = function (event) {
      var msg = event.data;
      if (!msg) return;
      try {
        if (msg.type === "attach") {
          var ctx = msg.canvas.getContext("2d");
          surfaces.set(msg.id, { canvas: msg.canvas, ctx: ctx, staticLayer: null, guideLayer: null, cloudLayer: null, lastCloudKey: "", cloudKeyHits: 0, cloudMissStreak: 0, cloudPixCanvas: null, cloudPixCtx: null, cloudPixData: null, hasCloudPix: false, phaseLabelLayer: null, phaseLabelCache: null, lastShapes: null, shapesRev: 0, lastContourPaths: null, contourRev: 0, contourPath2D: null, contourPathKey: "", lastLinks: null, speakers: [], rays: [], speakersRev: 0, palette: null });
          return;
        }
        if (msg.type === "release") {
          var old = surfaces.get(msg.id);
          if (old) {
            freeLayer(old, "staticLayer");
            freeLayer(old, "guideLayer");
            freeLayer(old, "cloudLayer");
            freeLayer(old, "phaseLabelLayer");
            surfaces.delete(msg.id);
          }
          return;
        }
        if (msg.type === "frame") {
          var list = msg.surfaces || [];
          for (var i = 0; i < list.length; ++i) {
            var cmd = list[i], surf = surfaces.get(cmd.id);
            if (!surf || !surf.ctx) continue;
            if (cmd.palette) surf.palette = cmd.palette;
            if (cmd.speakers) { surf.speakers = cmd.speakers; surf.rays = cmd.rays || []; surf.speakersRev++; }
            if (!cmd.shapesReuse) {
              surf.lastShapes = cmd.shapes || null;
              surf.shapesRev++;
            }
            if (cmd.contour) {
              if (!cmd.contour.reuse) {
                surf.lastContourPaths = cmd.contour.paths || null;
                surf.contourRev++;
                surf.contourPath2D = null;
                surf.contourPathKey = "";
              }
            } else if (surf.lastContourPaths !== null) {
              surf.lastContourPaths = null;
              surf.contourRev++;
              surf.contourPath2D = null;
              surf.contourPathKey = "";
            }
            if (!cmd.linksReuse) surf.lastLinks = cmd.links || null;
            var pal = surf.palette;
            if (!pal) continue;
            var canvas = surf.canvas, ctx = surf.ctx;
            if (canvas.width !== cmd.bw) canvas.width = cmd.bw;
            if (canvas.height !== cmd.bh) canvas.height = cmd.bh;
            var shapes = surf.lastShapes, speakers = surf.speakers, rays = surf.rays;
            if (!cmd.phaseVisible) {
              freeLayer(surf, "cloudLayer");
              surf.lastCloudKey = "";
              surf.cloudKeyHits = 0;
              surf.cloudMissStreak = 0;
              freeLayer(surf, "guideLayer");
              freeLayer(surf, "phaseLabelLayer");
              surf.phaseLabelCache = null;
              ctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
              ctx.clearRect(0, 0, cmd.width, cmd.height);
              if (shapes && shapes.length) {
                ctx.imageSmoothingEnabled = true;
                paintBlockContours(ctx, shapes, null, cmd.cx - cmd.outer * DOMAIN, cmd.cy - cmd.outer * DOMAIN, cmd.outer * 2 * DOMAIN / (SIDE - 1), pal.bandFills);
              }
              if (cmd.contour) paintContourInWorker(ctx, surf, cmd, pal);
              blitStaticChromeInWorker(ctx, surf, cmd, pal, speakers, rays);
            } else {
              freeLayer(surf, "staticLayer");
              var hasCloud = !!(shapes && shapes.length);
              var hasContour = !!(cmd.contour && surf.lastContourPaths && surf.lastContourPaths.length);
              if (!hasCloud && !hasContour) {
                freeLayer(surf, "cloudLayer");
                surf.lastCloudKey = "";
                surf.cloudKeyHits = 0;
                surf.cloudMissStreak = 0;
                ctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
                ctx.clearRect(0, 0, cmd.width, cmd.height);
              } else {
                var cloudKey = cmd.bw + "|" + cmd.bh + "|" + cmd.width + "|" + cmd.height + "|" + cmd.cx + "|" + cmd.cy + "|" + cmd.outer + "|" + cmd.projection + "|" + cmd.paletteKey + "|" + (hasCloud ? surf.shapesRev : "n") + "|" + (hasContour ? (surf.contourRev + ":" + Math.round(cmd.contour.opacity * 255)) : "n");
                var cl = surf.cloudLayer;
                if (cl && cl.key === cloudKey) {
                  surf.cloudMissStreak = 0;
                  surf.cloudKeyHits++;
                  ctx.setTransform(1, 0, 0, 1, 0, 0);
                  ctx.globalAlpha = 1;
                  ctx.clearRect(0, 0, cmd.bw, cmd.bh);
                  ctx.drawImage(cl.canvas, 0, 0);
                  ctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
                } else if (surf.lastCloudKey === cloudKey) {
                  surf.cloudMissStreak = 0;
                  surf.cloudKeyHits++;
                  var clc = cl && cl.canvas || new OffscreenCanvas(cmd.bw, cmd.bh);
                  if (clc.width !== cmd.bw) clc.width = cmd.bw;
                  if (clc.height !== cmd.bh) clc.height = cmd.bh;
                  var clctx = clc.getContext("2d");
                  if (clctx) {
                    clctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
                    clctx.clearRect(0, 0, cmd.width, cmd.height);
                    if (hasCloud) {
                      clctx.imageSmoothingEnabled = true;
                      paintBlockContours(clctx, shapes, null, cmd.cx - cmd.outer * DOMAIN, cmd.cy - cmd.outer * DOMAIN, cmd.outer * 2 * DOMAIN / (SIDE - 1), pal.bandFills);
                    }
                    if (hasContour) paintContourInWorker(clctx, surf, cmd, pal);
                    cl = surf.cloudLayer = { key: cloudKey, canvas: clc };
                  }
                  ctx.setTransform(1, 0, 0, 1, 0, 0);
                  ctx.globalAlpha = 1;
                  ctx.clearRect(0, 0, cmd.bw, cmd.bh);
                  if (cl && cl.canvas) ctx.drawImage(cl.canvas, 0, 0);
                  ctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
                } else {
                  surf.lastCloudKey = cloudKey;
                  surf.cloudKeyHits = 1;
                  surf.cloudMissStreak++;
                  if (cl && surf.cloudMissStreak >= 4) freeLayer(surf, "cloudLayer");
                  ctx.setTransform(cmd.sx, 0, 0, cmd.sy, 0, 0);
                  ctx.globalAlpha = 1;
                  ctx.clearRect(0, 0, cmd.width, cmd.height);
                  if (hasCloud) {
                    ctx.imageSmoothingEnabled = true;
                    paintBlockContours(ctx, shapes, null, cmd.cx - cmd.outer * DOMAIN, cmd.cy - cmd.outer * DOMAIN, cmd.outer * 2 * DOMAIN / (SIDE - 1), pal.bandFills);
                  }
                  if (hasContour) paintContourInWorker(ctx, surf, cmd, pal);
                }
              }
              if (cmd.guideFade > 1e-3) blitGuideLayerInWorker(ctx, surf, cmd, pal, rays, cmd.guideFade);
              else freeLayer(surf, "guideLayer");
              var links = surf.lastLinks || [], selected = cmd.selectedIndex >= 0 ? links[cmd.selectedIndex] : null;
              var g = { width: cmd.width, height: cmd.height, cx: cmd.cx, cy: cmd.cy, outer: cmd.outer, inner: cmd.inner, projection: cmd.projection };
              paintCorrelationLinksFast(ctx, links, selected, !!pal.light, g, cmd.reveal);
              paintPhaseSpeakersBatched(ctx, cmd, pal, speakers, selected);
              if (cmd.reveal > 1e-3) paintPhaseLabelsInWorker(ctx, surf, cmd, pal, speakers, selected);
              else { freeLayer(surf, "phaseLabelLayer"); surf.phaseLabelCache = null; }
            }
          }
          self.postMessage({ type: "done", instanceId: msg.instanceId, frameId: msg.frameId });
        }
      } catch (error) {
        self.postMessage({ type: "error", instanceId: msg.instanceId, error: String(error && error.message || error) });
      }
    };
  }
  function renderWorkerSource() {
    return '"use strict";var SIDE=' + SIDE + ',DOMAIN=' + DOMAIN + ',INNER=' + INNER + ';\n' +
      [paintBlockContours, phaseFilamentColour, pairKey, appendPhaseLinkSubpath, tracePhaseLinkPath, paintCorrelationLinksFast, renderWorkerMain].map(function (fn) { return fn.toString(); }).join("\n") +
      "\nrenderWorkerMain();";
  }
  var nebulaRenderPoolUrl = null;
  var nebulaRenderShards = [];
  var nextNebulaRenderInstanceId = 0;
  function ensureNebulaRenderPoolUrl() {
    if (!nebulaRenderPoolUrl) {
      nebulaRenderPoolUrl = window.URL.createObjectURL(new window.Blob([renderWorkerSource()], { type: "application/javascript" }));
    }
    return nebulaRenderPoolUrl;
  }
  function maybeShutdownNebulaRenderPool() {
    for (var i = 0; i < nebulaRenderShards.length; ++i) {
      if (nebulaRenderShards[i].refCount > 0) return;
    }
    for (var j = 0; j < nebulaRenderShards.length; ++j) {
      try { nebulaRenderShards[j].worker.terminate(); } catch (_) {}
    }
    nebulaRenderShards.length = 0;
    if (nebulaRenderPoolUrl && window.URL && window.URL.revokeObjectURL) {
      try { window.URL.revokeObjectURL(nebulaRenderPoolUrl); } catch (_) {}
      nebulaRenderPoolUrl = null;
    }
  }
  function ensureRenderWorker(s) {
    if (s.renderWorkerDisabled) return null;
    if (s.renderWorker && s.renderWorkerShard) return s.renderWorker;
    try {
      var poolCap = computeNebulaPoolSize();
      var chosen = null;
      for (var i = 0; i < nebulaRenderShards.length; ++i) {
        if (!chosen || nebulaRenderShards[i].refCount < chosen.refCount) chosen = nebulaRenderShards[i];
      }
      if (!chosen || (chosen.refCount > 0 && nebulaRenderShards.length < poolCap)) {
        var worker = new window.Worker(ensureNebulaRenderPoolUrl());
        chosen = { index: nebulaRenderShards.length, worker: worker, refCount: 0, owners: new Map() };
        worker.onmessage = function (event) {
          var data = event.data;
          if (!data) return;
          var owner = chosen.owners.get(data.instanceId);
          if (!owner || owner.renderWorkerShard !== chosen) return;
          if (data.type === "error") {
            owner.renderWorkerError = data.error;
            owner.renderWorkerDisabled = true;
            stopRenderWorker(owner);
            if (!owner.disposed) schedulePaint(owner);
            return;
          }
          if (data.type === "done") {
            owner.renderInFlight = false;
            if (owner.renderPendingBatch && owner.renderWorker === worker && !owner.disposed) {
              var next = owner.renderPendingBatch;
              owner.renderPendingBatch = null;
              flushRenderBatch(owner, next);
            }
          }
        };
        worker.onerror = worker.onmessageerror = function (event) {
          if (event && event.preventDefault) event.preventDefault();
          var errMsg = String(event && event.message || "Render worker unavailable");
          var affected = Array.from(chosen.owners.values());
          chosen.owners.clear();
          chosen.refCount = 0;
          try { chosen.worker.terminate(); } catch (_) {}
          var idx = nebulaRenderShards.indexOf(chosen);
          if (idx >= 0) nebulaRenderShards.splice(idx, 1);
          for (var ai = 0; ai < affected.length; ++ai) {
            var ow = affected[ai];
            ow.renderWorker = null;
            ow.renderWorkerShard = null;
            ow.renderWorkerError = errMsg;
            ow.renderWorkerDisabled = true;
            stopRenderWorker(ow);
            if (!ow.disposed) schedulePaint(ow);
          }
          maybeShutdownNebulaRenderPool();
        };
        nebulaRenderShards.push(chosen);
      }
      if (!s._renderInstanceId) s._renderInstanceId = ++nextNebulaRenderInstanceId;
      chosen.owners.set(s._renderInstanceId, s);
      chosen.refCount += 1;
      s.renderWorkerShard = chosen;
      s.renderWorker = chosen.worker;
      s.renderSurfaces = s.renderSurfaces || new Map();
      s.renderInFlight = false;
      s.renderPendingBatch = null;
      s.renderFrameSerial = 0;
      return chosen.worker;
    } catch (error) {
      s.renderWorkerError = String(error && error.message || error);
      s.renderWorkerDisabled = true;
      stopRenderWorker(s);
      return null;
    }
  }
  function stopRenderWorker(s) {
    if (s.renderWorkerShard) {
      var shard = s.renderWorkerShard;
      s.renderWorkerShard = null;
      if (s.renderSurfaces) {
        s.renderSurfaces.forEach(function (_, id) {
          try { shard.worker.postMessage({ type: "release", id: id }); } catch (_) {}
        });
      }
      if (shard.owners.delete(s._renderInstanceId)) {
        shard.refCount = Math.max(0, shard.refCount - 1);
      }
      s.renderWorker = null;
      maybeShutdownNebulaRenderPool();
    } else if (s.renderWorker) {
      try { s.renderWorker.terminate(); } catch (_) {}
      s.renderWorker = null;
    }
    s.renderWorkerUrl = null;
    s.renderInFlight = false;
    s.renderPendingBatch = null;
    if (s.renderSurfaces) s.renderSurfaces.clear();
    if (s.views) {
      s.views.forEach(function (v) {
        if (v.top && v.top._nebulaTransferred) { v.top._nebulaDetached = true; v.top._nebulaSurfaceId = null; }
        if (v.front && v.front._nebulaTransferred) { v.front._nebulaDetached = true; v.front._nebulaSurfaceId = null; }
        (v.detailViews || []).forEach(function (dv) {
          if (dv.canvas && dv.canvas._nebulaTransferred) { dv.canvas._nebulaDetached = true; dv.canvas._nebulaSurfaceId = null; }
        });
      });
    }
  }
  function replaceTransferredCanvas(s, v, oldCanvas, detailIndex) {
    if (!oldCanvas || !oldCanvas.parentNode) return oldCanvas;
    var fresh = document.createElement("canvas");
    if (oldCanvas.attributes) {
      for (var i = 0; i < oldCanvas.attributes.length; ++i) {
        var attr = oldCanvas.attributes[i];
        if (attr && attr.name) fresh.setAttribute(attr.name, attr.value);
      }
    }
    if (oldCanvas.style && oldCanvas.style.cssText) fresh.style.cssText = oldCanvas.style.cssText;
    if (detailIndex >= 0 && v.listeners && v.listeners.length) {
      var kept = [];
      for (var li = 0; li < v.listeners.length; ++li) {
        var entry = v.listeners[li];
        if (entry[0] === oldCanvas) oldCanvas.removeEventListener(entry[1], entry[2], entry[3]);
        else kept.push(entry);
      }
      v.listeners = kept;
    }
    oldCanvas.parentNode.replaceChild(fresh, oldCanvas);
    if (detailIndex >= 0 && v.detailViews && v.detailViews[detailIndex]) {
      disposeOverviewPlot(oldCanvas);
      v.detailViews[detailIndex].canvas = fresh;
      bindPhaseInspection(s, v.detailViews[detailIndex], fresh, detailIndex < 2 ? 0 : 1, v, detailIndex);
      bindOverviewPlot(v, fresh, detailIndex < 2 ? 0 : 1, detailIndex);
    } else if (v.top === oldCanvas || v.front === oldCanvas) {
      var projection = v.top === oldCanvas ? 0 : 1;
      disposeOverviewPlot(oldCanvas);
      if (projection === 0) v.top = fresh;
      else v.front = fresh;
      bindOverviewPlot(v, fresh, projection);
    }
    if (v.observer) {
      v.observer.unobserve(oldCanvas);
      v.observer.observe(fresh);
    }
    v._backingPlan = null;
    return fresh;
  }
  function ensureViewCanvasesReady(s, v) {
    if (v.top && v.top._nebulaDetached) replaceTransferredCanvas(s, v, v.top, -1);
    if (v.front && v.front._nebulaDetached) replaceTransferredCanvas(s, v, v.front, -1);
    (v.detailViews || []).forEach(function (dv, idx) {
      if (dv.canvas && dv.canvas._nebulaDetached) replaceTransferredCanvas(s, v, dv.canvas, idx);
    });
  }
  function replaceTransferredCanvasInViews(liveRoot, canvas) {
    if (!liveRoot || !canvas || !liveRoot.views) return canvas;
    var replaced = canvas;
    liveRoot.views.forEach(function (outerView) {
      if (replaced !== canvas) return;
      if (outerView.top === canvas || outerView.front === canvas) {
        replaced = replaceTransferredCanvas(liveRoot, outerView, canvas, -1);
        return;
      }
      var dvs = outerView.detailViews || [];
      for (var i = 0; i < dvs.length; ++i) {
        if (dvs[i] && dvs[i].canvas === canvas) {
          replaced = replaceTransferredCanvas(liveRoot, outerView, canvas, i);
          return;
        }
      }
    });
    return replaced;
  }
  function ensureRenderSurface(liveRoot, canvas, surfaceId) {
    if (liveRoot.renderWorkerDisabled || !canTransferOffscreen(canvas)) return null;
    var worker = ensureRenderWorker(liveRoot);
    if (!worker) return null;
    liveRoot.renderSurfaces = liveRoot.renderSurfaces || new Map();
    if (canvas._nebulaTransferred && canvas._nebulaSurfaceId && liveRoot.renderSurfaces.has(canvas._nebulaSurfaceId)) {
      return liveRoot.renderSurfaces.get(canvas._nebulaSurfaceId);
    }
    if (canvas._nebulaTransferred) return null;
    try {
      var offscreen = canvas.transferControlToOffscreen();
      var id = (liveRoot._renderInstanceId || 0) + ":" + surfaceId + ":" + (liveRoot._surfaceSerial = (liveRoot._surfaceSerial || 0) + 1);
      canvas._nebulaTransferred = true;
      canvas._nebulaDetached = false;
      canvas._nebulaSurfaceId = id;
      canvas._nebulaRenderOwner = liveRoot;
      var handle = { id: id, lastPaletteKey: "", lastSpeakersRef: null, lastShapes: null, lastCloudPix: null, lastContourPaths: null, lastLinks: null };
      liveRoot.renderSurfaces.set(id, handle);
      worker.postMessage({ type: "attach", id: id, canvas: offscreen }, [offscreen]);
      return handle;
    } catch (error) {
      liveRoot.renderWorkerError = String(error && error.message || error);
      liveRoot.renderWorkerDisabled = true;
      stopRenderWorker(liveRoot);
      return null;
    }
  }
  function mergePendingRenderBatch(liveRoot, prevBatch, nextBatch) {
    if (!prevBatch || !prevBatch.length) return nextBatch;
    var prevById = Object.create(null);
    for (var i = 0; i < prevBatch.length; ++i) prevById[prevBatch[i].id] = prevBatch[i];
    var seenIds = Object.create(null);
    for (var j = 0; j < nextBatch.length; ++j) {
      var nextCmd = nextBatch[j], prevCmd = prevById[nextCmd.id];
      seenIds[nextCmd.id] = 1;
      if (!prevCmd) continue;
      if (nextCmd.shapesReuse && !prevCmd.shapesReuse) {
        nextCmd.shapesReuse = false;
        nextCmd.shapes = prevCmd.shapes;
      }
      if (nextCmd.contour && nextCmd.contour.reuse && prevCmd.contour && !prevCmd.contour.reuse) {
        nextCmd.contour = { reuse: false, paths: prevCmd.contour.paths, opacity: nextCmd.contour.opacity };
      }
      if (nextCmd.linksReuse && !prevCmd.linksReuse) {
        nextCmd.linksReuse = false;
        nextCmd.links = prevCmd.links;
      }
      if (!nextCmd.palette && prevCmd.palette) nextCmd.palette = prevCmd.palette;
      if (!nextCmd.speakers && prevCmd.speakers) {
        nextCmd.speakers = prevCmd.speakers;
        nextCmd.rays = prevCmd.rays;
      }
    }
    if (liveRoot && liveRoot.renderSurfaces) {
      for (var k = 0; k < prevBatch.length; ++k) {
        var dropped = prevBatch[k];
        if (seenIds[dropped.id]) continue;
        var handle = liveRoot.renderSurfaces.get(dropped.id);
        if (handle) {
          if (!dropped.shapesReuse) handle.lastShapes = null;
          if (dropped.contour && !dropped.contour.reuse) handle.lastContourPaths = null;
          if (!dropped.linksReuse) handle.lastLinks = null;
          if (dropped.palette) handle.lastPaletteKey = "";
          if (dropped.speakers) handle.lastSpeakersRef = null;
        }
      }
    }
    return nextBatch;
  }
  function flushRenderBatch(liveRoot, batch) {
    if (!batch || !batch.length || !liveRoot.renderWorker) return;
    if (liveRoot.renderInFlight) {
      liveRoot.renderPendingBatch = mergePendingRenderBatch(liveRoot, liveRoot.renderPendingBatch, batch);
      return;
    }
    liveRoot.renderInFlight = true;
    var frameId = ++liveRoot.renderFrameSerial;
    ++nebulaPoolStats.renderFrames;
    try {
      liveRoot.renderWorker.postMessage({ type: "frame", instanceId: liveRoot._renderInstanceId, frameId: frameId, surfaces: batch });
    } catch (error) {
      liveRoot.renderInFlight = false;
      liveRoot.renderWorkerError = String(error && error.message || error);
      liveRoot.renderWorkerDisabled = true;
      stopRenderWorker(liveRoot);
      if (!liveRoot.disposed) schedulePaint(liveRoot);
    }
  }
  function resolveCloudShapes(s, v, projection) {
    var field = s.fields[projection];
    var presentation = cloudPresentationGain(s, projection), scale = (s.displayLazy ? s.displayFieldScale : 1) * presentation;
    var exposure = s.exposures[projection];
    var scaleExposure = Math.max(1e-12, scale * (exposure || 1)), level = blockContourLevel(scale, exposure), planeVersion = s.displayLazy ? -1 : s.imageVersion;
    var workerPrepared = s.blockShapes && s.blockShapes[projection];
    var workerHit = !!(s.displayLazy && workerPrepared && s.blockField === s.fields && workerPrepared.shapes && (Math.abs(level - workerPrepared.level) <= Math.max(1e-12, Math.abs(workerPrepared.level) * 1e-6) || !field || !field.length));
    if (workerHit) return workerPrepared.shapes;
    if (!field || !field.length) return EMPTY_CLOUD_SHAPES;
    s._bandCache = s._bandCache || [];
    var extracted = extractBandPlanes(field, s._bandCache[projection], planeVersion);
    s._bandCache[projection] = extracted;
    v._shapeCache = v._shapeCache || [];
    var cached = v._shapeCache[projection];
    if (cached && cached.field === field && cached.planeVersion === planeVersion && cached.level === level) return cached.shapes;
    var shapes = traceBlockContours(extracted.planes, level, extracted.peaks, scaleExposure, extracted.minYs, extracted.maxYs);
    v._shapeCache[projection] = { field: field, planeVersion: planeVersion, level: level, shapes: shapes };
    return shapes;
  }
  function freeCanvasLayer(canvas, prop) {
    var layer = canvas && canvas[prop];
    if (layer) {
      if (layer.canvas) { layer.canvas.width = 0; layer.canvas.height = 0; }
      canvas[prop] = null;
    }
  }
  function traceClampedContourMain(target, paths, originX, originY, scale, cx, cy, maxR, isFront, maxY) {
    var maxR2 = maxR * maxR;
    var clampedX = traceClampedContourMain._cx || (traceClampedContourMain._cx = new Float64Array(512));
    var clampedY = traceClampedContourMain._cy || (traceClampedContourMain._cy = new Float64Array(512));
    for (var pi = 0; pi < paths.length; ++pi) {
      var path = paths[pi], points = path.points, count = points.length;
      if (!count) continue;
      if (count > clampedX.length) {
        clampedX = traceClampedContourMain._cx = new Float64Array(count * 2);
        clampedY = traceClampedContourMain._cy = new Float64Array(count * 2);
      }
      for (var ci = 0; ci < count; ++ci) {
        var px = originX + points[ci][0] * scale, py = originY + points[ci][1] * scale;
        if (isFront && py > maxY) py = maxY;
        var dx = px - cx, dy = py - cy, d2 = dx * dx + dy * dy;
        if (d2 > maxR2) {
          var inv = maxR / Math.sqrt(d2);
          px = cx + dx * inv;
          py = cy + dy * inv;
        }
        clampedX[ci] = px;
        clampedY[ci] = py;
      }
      if (!path.closed || count < 3 || !target.quadraticCurveTo) {
        for (var i = 0; i < count; ++i) {
          if (i) target.lineTo(clampedX[i], clampedY[i]); else target.moveTo(clampedX[i], clampedY[i]);
        }
        if (path.closed) target.closePath();
        continue;
      }
      var lx = clampedX[count - 1], ly = clampedY[count - 1], fx = clampedX[0], fy = clampedY[0];
      target.moveTo((lx + fx) * .5, (ly + fy) * .5);
      for (var j = 0; j < count; ++j) {
        var nj = j + 1 < count ? j + 1 : 0;
        var ax = clampedX[j], ay = clampedY[j];
        target.quadraticCurveTo(ax, ay, (ax + clampedX[nj]) * .5, (ay + clampedY[nj]) * .5);
      }
      target.closePath();
    }
  }
  function paintContourMainFast(s, canvas, ctx, projection, c, cx, cy, radius) {
    var segments = contoursFor(s, projection), cache = s.contourCache && s.contourCache[projection];
    var alpha = cache ? .48 * (-Math.expm1(-cache.fieldPeak * cache.factor * s.contourExposures[projection])) : 0;
    if (alpha < .01 || !segments.length) return;
    var paths = contourPaths(segments);
    if (!paths.length) return;
    var scale = radius * DOMAIN * 2 / (SIDE - 1), originX = cx - radius * DOMAIN, originY = cy - radius * DOMAIN;
    var maxR = Math.max(1, radius - 1.15), isFront = !!projection, maxY = cy - 1.15;
    var opacity = Math.min(1, alpha / .48);
    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (typeof Path2D === "function" && typeof ctx.quadraticCurveTo === "function") {
      var pKey = originX + "|" + originY + "|" + scale + "|" + cx + "|" + cy + "|" + radius + "|" + projection;
      var p2d = canvas._contourPathRef === paths && canvas._contourPathKey === pKey ? canvas._contourPath2D : null;
      if (!p2d) {
        p2d = new Path2D();
        traceClampedContourMain(p2d, paths, originX, originY, scale, cx, cy, maxR, isFront, maxY);
        canvas._contourPathRef = paths;
        canvas._contourPathKey = pKey;
        canvas._contourPath2D = p2d;
      }
      ctx.globalAlpha = opacity * c.outlineFillAlpha; ctx.fillStyle = c.outlineFill; ctx.fill(p2d);
      ctx.globalAlpha = opacity; ctx.strokeStyle = c.outlineCasing; ctx.lineWidth = 2.25; ctx.stroke(p2d);
      ctx.strokeStyle = c.outlineCore; ctx.lineWidth = 1; ctx.stroke(p2d);
    } else {
      ctx.beginPath(); traceClampedContourMain(ctx, paths, originX, originY, scale, cx, cy, maxR, isFront, maxY);
      ctx.globalAlpha = opacity * c.outlineFillAlpha; ctx.fillStyle = c.outlineFill; ctx.fill();
      ctx.globalAlpha = opacity; ctx.strokeStyle = c.outlineCasing; ctx.lineWidth = 2.25; ctx.stroke();
      ctx.strokeStyle = c.outlineCore; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  }
  function blitGuideLayerMain(canvas, ctx, g, sx, sy, c, rays, projection, fade) {
    if (typeof document !== "object" || !document.createElement) return false;
    var key = g.backingWidth + "|" + g.backingHeight + "|" + g.width + "|" + g.height + "|" + g.cx + "|" + g.cy + "|" + g.outer + "|" + projection + "|" + c.grid + "|" + c.dim + "|" + styleVersion;
    var layer = canvas._nebulaGuideLayer;
    if (!layer || layer.key !== key || layer.rays !== rays) {
      var lc = layer && layer.canvas || document.createElement("canvas");
      if (lc.width !== g.backingWidth) lc.width = g.backingWidth;
      if (lc.height !== g.backingHeight) lc.height = g.backingHeight;
      var lctx = lc.getContext("2d");
      if (!lctx) return false;
      lctx.setTransform(sx, 0, 0, sy, 0, 0);
      lctx.clearRect(0, 0, g.width, g.height);
      lctx.strokeStyle = c.grid; lctx.globalAlpha = 1; lctx.lineWidth = .65; lctx.beginPath();
      for (var ri = 0; ri < rays.length; ++ri) { var ray = rays[ri], start = Math.min(g.inner, ray.length * g.outer); lctx.moveTo(g.cx + ray.dx * start, g.cy + ray.dy * start); lctx.lineTo(g.cx + ray.dx * g.outer, g.cy + ray.dy * g.outer); }
      lctx.stroke();
      lctx.strokeStyle = c.dim; lctx.globalAlpha = .65; lctx.lineWidth = .8;
      lctx.beginPath(); lctx.arc(g.cx, g.cy, g.outer, projection ? Math.PI : 0, 2 * Math.PI); lctx.stroke();
      lctx.beginPath(); lctx.arc(g.cx, g.cy, g.inner, projection ? Math.PI : 0, 2 * Math.PI); lctx.stroke();
      if (projection) { lctx.beginPath(); lctx.moveTo(g.cx - g.outer, g.cy); lctx.lineTo(g.cx + g.outer, g.cy); lctx.stroke(); }
      lctx.globalAlpha = 1;
      layer = canvas._nebulaGuideLayer = { key: key, rays: rays, canvas: lc };
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = fade;
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
    return true;
  }
  function blitStaticChromeMain(canvas, ctx, g, sx, sy, c, speakers, rays, projection) {
    if (typeof document !== "object" || !document.createElement) return false;
    var key = g.backingWidth + "|" + g.backingHeight + "|" + g.width + "|" + g.height + "|" + g.cx + "|" + g.cy + "|" + g.outer + "|" + projection + "|" + c.grid + "|" + c.dim + "|" + c.ink + "|" + styleVersion;
    var layer = canvas._nebulaStaticLayer;
    if (!layer || layer.key !== key || layer.speakers !== speakers) {
      var lc = layer && layer.canvas || document.createElement("canvas");
      if (lc.width !== g.backingWidth) lc.width = g.backingWidth;
      if (lc.height !== g.backingHeight) lc.height = g.backingHeight;
      var lctx = lc.getContext("2d");
      if (!lctx) return false;
      lctx.setTransform(sx, 0, 0, sy, 0, 0);
      lctx.clearRect(0, 0, g.width, g.height);
      lctx.strokeStyle = c.grid; lctx.globalAlpha = 1; lctx.lineWidth = .65; lctx.beginPath();
      rays.forEach(function (ray) { var start = Math.min(g.inner, ray.length * g.outer); lctx.moveTo(g.cx + ray.dx * start, g.cy + ray.dy * start); lctx.lineTo(g.cx + ray.dx * g.outer, g.cy + ray.dy * g.outer); });
      lctx.stroke();
      lctx.strokeStyle = c.dim; lctx.globalAlpha = .65; lctx.lineWidth = .8;
      lctx.beginPath(); lctx.arc(g.cx, g.cy, g.outer, projection ? Math.PI : 0, 2 * Math.PI); lctx.stroke();
      lctx.beginPath(); lctx.arc(g.cx, g.cy, g.inner, projection ? Math.PI : 0, 2 * Math.PI); lctx.stroke();
      if (projection) { lctx.beginPath(); lctx.moveTo(g.cx - g.outer, g.cy); lctx.lineTo(g.cx + g.outer, g.cy); lctx.stroke(); }
      lctx.globalAlpha = 1;
      if (speakers.length) {
        lctx.fillStyle = c.ink; lctx.globalAlpha = 1; lctx.beginPath();
        for (var si = 0; si < speakers.length; ++si) { var sp = speakers[si], sx0 = g.cx + g.outer * sp.x, sy0 = g.cy - g.outer * sp.y; lctx.moveTo(sx0 + 3.8, sy0); lctx.arc(sx0, sy0, 3.8, 0, 2 * Math.PI); }
        lctx.fill();
        lctx.strokeStyle = c.ink; lctx.globalAlpha = .34; lctx.lineWidth = 1; lctx.beginPath();
        for (var si2 = 0; si2 < speakers.length; ++si2) { var sp2 = speakers[si2], sx1 = g.cx + g.outer * sp2.x, sy1 = g.cy - g.outer * sp2.y; lctx.moveTo(sx1 + 5.6, sy1); lctx.arc(sx1, sy1, 5.6, 0, 2 * Math.PI); }
        lctx.stroke(); lctx.globalAlpha = 1;
      }
      layer = canvas._nebulaStaticLayer = { key: key, speakers: speakers, canvas: lc };
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
    return true;
  }
  // Bound both inline (<= 1.5M px) and expanded (<= 3M px) final display
  // surfaces from CSS layout size x capped DPR (<= 2), independent of #graphWorld
  // pan/zoom so the GPU compositor scales OffscreenCanvases with zero wipe/refresh.
  function paintBackingPlan(s,v) {
    var base=renderDpr(),detailsOpen=!!(v.detailSection&&detailsActive(s));
    if(v._backingPlan&&v._backingPlanBase===base&&v._backingPlanDetails===detailsOpen&&!v._gpuLayoutDirty&&v.observer)return v._backingPlan;
    var box=detailsOpen?v.detailSection:v.plotsSection;
    var boxW=cachedCssWidth(box),boxH=cachedCssHeight(box);
    if(v._backingPlan&&v._backingPlanBase===base&&v._backingPlanDetails===detailsOpen&&v._backingPlanW===boxW&&v._backingPlanH===boxH)return v._backingPlan;
    v._gpuLayoutDirty=true;
    var canvases=[],plan=new Map(),area=0,fullPixels=0,limit=scaledPixelBudget(detailsOpen?EXPANDED_PIXEL_BUDGET:INLINE_PIXEL_BUDGET,base),allValid=true;
    if(detailsOpen){(v.detailViews||[]).forEach(function(view){if(view.canvas)canvases.push(view.canvas);});}
    else{if(v.top)canvases.push(v.top);if(v.front)canvases.push(v.front);}
    canvases.forEach(function(canvas){
      var started=nowMs(),width=cachedCssWidth(canvas),height=cachedCssHeight(canvas);
      if(!(width>0&&height>0))allValid=false;
      plan.set(canvas,{width:width,height:height});
      if(width>0&&height>0){area+=width*height;fullPixels+=Math.round(width*base)*Math.round(height*base);}
      mainOwnerSample(s.paintOwner||s,"geometry.projection",started);
    });
    var capped=fullPixels>limit,ratio=capped?Math.min(base,Math.sqrt(limit/Math.max(1,area))):base;
    function size(scale){var pixels=0;plan.forEach(function(g){g.backingWidth=capped?Math.max(1,Math.floor(g.width*scale)):Math.round(g.width*scale);g.backingHeight=capped?Math.max(1,Math.floor(g.height*scale)):Math.round(g.height*scale);g.capped=capped;if(g.width>0&&g.height>0)pixels+=g.backingWidth*g.backingHeight;});return pixels;}
    // A one-pixel minimum can matter for extremely thin surfaces below DPR 1.
    // Keep the aggregate bound even in that case, without upscaling other views.
    if(size(ratio)>limit&&capped){var low=0,high=ratio;for(var i=0;i<32;++i){var mid=(low+high)*.5;if(size(mid)<=limit)low=mid;else high=mid;}size(low);}
    if(allValid){v._backingPlan=plan;v._backingPlanBase=base;v._backingPlanDetails=detailsOpen;v._backingPlanW=boxW;v._backingPlanH=boxH;}
    return plan;
  }
  var phaseInactivePtsScratch=[],phaseActivePtsScratch=[];
  function paintProjection(s,v,canvas,projection,c,shared,diagnosticOwner,backing,liveGroup,renderBatch,surfaceId,paintStatus,gpuStageActive) {
    var projectionStarted=nowMs(),liveRoot=diagnosticOwner||s.paintOwner||s;
    var width=backing?backing.width:cachedCssWidth(canvas),height=backing?backing.height:cachedCssHeight(canvas);if(!backing)mainOwnerSample(liveRoot,"geometry.projection",projectionStarted);if(width<1||height<1)return;
    var ratio=renderDpr(),bw=backing?backing.backingWidth:Math.round(width*ratio),bh=backing?backing.backingHeight:Math.round(height*ratio);
    var sx=backing&&backing.capped?bw/width:ratio,sy=backing&&backing.capped?bh/height:ratio;
    var plotGeom=computePlotGeometry(width,height,projection),radius=plotGeom.radius,cx=plotGeom.cx,cy=plotGeom.cy,inner=plotGeom.inner;
    var speakers=projectedSpeakers(s,projection),rays=speakers.rays||[];
    // Phase links, labels and hover/keyboard inspection belong exclusively to the 5 Details slices.
    // On Details slices, reference rings/rays/baseline smoothly fade out as Phase activates, leaving only speaker dots.
    var isDetailSlice=s.members!=null,liveCfg=liveRoot.config||s.config;
    var phaseInteractive=isDetailSlice&&!!liveCfg.phaseMode;
    var reveal=isDetailSlice?(liveRoot.phaseReveal!=null?liveRoot.phaseReveal:(phaseInteractive?1:0)):0;
    var phaseVisible=isDetailSlice&&(phaseInteractive||reveal>1e-3);
    var guideFade=isDetailSlice?Math.max(0,1-reveal):1;
    var selected=null;
    var nativeOwned=!!(canvas._nebulaInlinePlot && canvas._nebulaInlinePlot.owned);
    var surfaceHandle=!nativeOwned&&renderBatch&&surfaceId&&!liveRoot.renderWorkerDisabled?ensureRenderSurface(liveRoot,canvas,surfaceId):null;
    if(surfaceHandle){
      if(canvas._nebulaBackingW!==bw){canvas._nebulaBackingW=bw;s.backingWrites=(s.backingWrites||0)+1;}
      if(canvas._nebulaBackingH!==bh){canvas._nebulaBackingH=bh;s.backingWrites=(s.backingWrites||0)+1;}
      var prevWGeo=v.geometry&&v.geometry[projection];
      var wGeometry=(prevWGeo&&prevWGeo.width===width&&prevWGeo.height===height&&prevWGeo.cx===cx&&prevWGeo.cy===cy&&prevWGeo.outer===radius&&prevWGeo.inner===inner&&prevWGeo.projection===projection&&prevWGeo.backingWidth===bw&&prevWGeo.backingHeight===bh)?prevWGeo:{width:width,height:height,cx:cx,cy:cy,outer:radius,inner:inner,projection:projection,backingWidth:bw,backingHeight:bh};
      if(!v.geometry)v.geometry=[];
      if(prevWGeo!==wGeometry)v.geometry[projection]=wGeometry;
      var cloudStartedW=nowMs(),wShapes=null,wShapesReuse=true;
      try{wShapes=resolveCloudShapes(s,v,projection);}catch(error){s.blockShapes=null;s.blockField=null;wShapes=EMPTY_CLOUD_SHAPES;}
      wShapesReuse=wShapes===surfaceHandle.lastShapes;
      if(!wShapesReuse)surfaceHandle.lastShapes=wShapes;
      s.cloudWorkMs=(s.cloudWorkMs||0)+nowMs()-cloudStartedW;
      var wContour=null;
      if(outlineShown(s.config)&&s.contourEnergy){
        var contourStartedW=nowMs();
        var wSegments=contoursFor(s,projection),wCache=s.contourCache&&s.contourCache[projection];
        var wAlpha=wCache?.48*(-Math.expm1(-wCache.fieldPeak*wCache.factor*s.contourExposures[projection])):0;
        if(wAlpha>=.01){
          var wPaths=contourPaths(wSegments),wOpacity=Math.min(1,wAlpha/.48);
          var cSlot=surfaceHandle.contourSlot||(surfaceHandle.contourSlot={reuse:false,paths:null,opacity:0});
          if(wPaths===surfaceHandle.lastContourPaths){cSlot.reuse=true;cSlot.paths=null;cSlot.opacity=wOpacity;}
          else{surfaceHandle.lastContourPaths=wPaths;cSlot.reuse=false;cSlot.paths=wPaths;cSlot.opacity=wOpacity;}
          wContour=cSlot;
        }else{surfaceHandle.lastContourPaths=null;}
        s.contourWorkMs=(s.contourWorkMs||0)+nowMs()-contourStartedW;
      }else{surfaceHandle.lastContourPaths=null;}
      var wLinks=null,wLinksReuse=false,wSelectedIndex=-1,wSelectedReadout="",wSelectedAName="",wSelectedBName="";
      if(phaseVisible){
        var comp=computeCorrelationLinks(s,v,projection,wGeometry,liveRoot,liveGroup||s);
        selected=comp.selected;
        if(reveal>1e-3&&comp.paths.length){
          var cachedComp=comp.cache;
          wLinks=cachedComp&&cachedComp.wLinks;
          if(!wLinks){
            wLinks=new Array(comp.paths.length);
            for(var li=0;li<comp.paths.length;++li){
              var lp=comp.paths[li];
              wLinks[li]={a:lp.a,b:lp.b,from:lp.from,to:lp.to,control:lp.control,arc:lp.arc,coincident:lp.coincident,ringRadius:lp.ringRadius,hex:lp.hex,value:lp.value,strength:lp.strength,presence:lp.presence};
            }
            if(cachedComp)cachedComp.wLinks=wLinks;
          }
          if(selected){
            wSelectedIndex=comp.paths.indexOf(selected);
            wSelectedAName=String(liveCfg.speakers[selected.a].name||"Ch "+(selected.a+1));
            wSelectedBName=String(liveCfg.speakers[selected.b].name||"Ch "+(selected.b+1));
            wSelectedReadout=phasePairText(liveRoot,selected);
          }
          wLinksReuse=wLinks===surfaceHandle.lastLinks;
          if(!wLinksReuse)surfaceHandle.lastLinks=wLinks;
        }else{
          surfaceHandle.lastLinks=null;
        }
      }else{
        surfaceHandle.lastLinks=null;
        v.phaseGeometry=v.phaseGeometry||[];
        if(!Array.isArray(v.phaseGeometry[projection])||v.phaseGeometry[projection].length)v.phaseGeometry[projection]=[];
        v.phaseSelected=v.phaseSelected||[];v.phaseSelected[projection]=null;
        if(v.phaseInspection&&v.phaseInspection[projection])delete v.phaseInspection[projection];
      }
      var palKey=c.paletteKey+"|"+c.grid+"|"+c.dim+"|"+c.ink+"|"+c.surface+"|"+c.outlineCore+"|"+c.outlineCasing+"|"+c.outlineFill+"|"+c.outlineFillAlpha+"|"+c.font+"|"+(c.light?1:0);
      var sendPal=surfaceHandle.lastPaletteKey!==palKey;
      if(sendPal)surfaceHandle.lastPaletteKey=palKey;
      var sendSpeakers=surfaceHandle.lastSpeakersRef!==speakers;
      if(sendSpeakers)surfaceHandle.lastSpeakersRef=speakers;
      var cmdSlot=surfaceHandle.cmdSlot||(surfaceHandle.cmdSlot={
        id:surfaceHandle.id,bw:0,bh:0,sx:1,sy:1,width:0,height:0,cx:0,cy:0,outer:0,inner:0,projection:0,
        shapesReuse:true,shapes:null,contour:null,phaseVisible:false,guideFade:1,reveal:0,
        linksReuse:false,links:null,selectedIndex:-1,selectedReadout:"",selectedAName:"",selectedBName:"",
        paletteKey:"",palette:null,speakers:null,rays:null
      });
      cmdSlot.id=surfaceHandle.id;cmdSlot.bw=bw;cmdSlot.bh=bh;cmdSlot.sx=sx;cmdSlot.sy=sy;cmdSlot.width=width;cmdSlot.height=height;
      cmdSlot.cx=cx;cmdSlot.cy=cy;cmdSlot.outer=radius;cmdSlot.inner=inner;cmdSlot.projection=projection;
      cmdSlot.shapesReuse=wShapesReuse;cmdSlot.shapes=wShapesReuse?null:wShapes;
      cmdSlot.contour=wContour;
      cmdSlot.phaseVisible=phaseVisible;cmdSlot.guideFade=guideFade;cmdSlot.reveal=reveal;
      cmdSlot.linksReuse=wLinksReuse;cmdSlot.links=wLinksReuse?null:wLinks;
      cmdSlot.selectedIndex=wSelectedIndex;cmdSlot.selectedReadout=wSelectedReadout;cmdSlot.selectedAName=wSelectedAName;cmdSlot.selectedBName=wSelectedBName;
      cmdSlot.paletteKey=palKey;
      cmdSlot.palette=sendPal?{light:!!c.light,grid:c.grid,dim:c.dim,ink:c.ink,surface:c.surface,font:c.font,outlineCore:c.outlineCore,outlineCasing:c.outlineCasing,outlineFill:c.outlineFill,outlineFillAlpha:c.outlineFillAlpha,bandFills:c.bandFillStyles}:null;
      cmdSlot.speakers=sendSpeakers?speakers.map(function(sp){return {x:sp.x,y:sp.y,channels:sp.channels,names:sp.channels.map(function(ci){return String(liveCfg.speakers[ci].name||"Ch "+(ci+1));})};}):null;
      cmdSlot.rays=sendSpeakers?rays:null;
      renderBatch.push(cmdSlot);
    }else if(!nativeOwned){
      if(renderBatch&&renderBatch.length&&liveRoot.renderWorkerDisabled){renderBatch.length=0;if(!liveRoot.disposed)schedulePaint(liveRoot);}
      if(canvas._nebulaTransferred){
        canvas=replaceTransferredCanvasInViews(liveRoot,canvas);
        if(!canvas||canvas._nebulaTransferred)return;
      }
      var resized=false;
      if(canvas.width!==bw){canvas.width=bw;s.backingWrites=(s.backingWrites||0)+1;resized=true;}
      if(canvas.height!==bh){canvas.height=bh;s.backingWrites=(s.backingWrites||0)+1;resized=true;}
      var ctx=canvas.getContext("2d");
      if(!ctx)return;
      var isRealCanvas2D=typeof ctx.getImageData==="function";
      var prevGeo=v.geometry&&v.geometry[projection];
      var geometry=(prevGeo&&prevGeo.width===width&&prevGeo.height===height&&prevGeo.cx===cx&&prevGeo.cy===cy&&prevGeo.outer===radius&&prevGeo.inner===inner&&prevGeo.projection===projection&&prevGeo.backingWidth===canvas.width&&prevGeo.backingHeight===canvas.height)?prevGeo:{width:width,height:height,cx:cx,cy:cy,outer:radius,inner:inner,projection:projection,backingWidth:canvas.width,backingHeight:canvas.height};
      if(!v.geometry)v.geometry=[];
      if(prevGeo!==geometry)v.geometry[projection]=geometry;
      var gpuHandled=!!(gpuStageActive&&isRealCanvas2D);
      var skipCanvasRedraw=false;
      var precomputedPhase=null;
      if(gpuHandled&&!phaseVisible){
        var guideFadeQ=Math.round(guideFade*1000);
        if(!resized&&canvas._gpuOverlayKey==="ok"&&canvas._gpuOvBw===bw&&canvas._gpuOvBh===bh&&canvas._gpuOvSx===sx&&canvas._gpuOvSy===sy&&canvas._gpuOvW===width&&canvas._gpuOvH===height&&canvas._gpuOvPal===c&&canvas._gpuOvPalRev===styleVersion&&canvas._gpuOvProj===projection&&canvas._gpuOvFade===guideFadeQ&&canvas._gpuOverlaySpeakers===speakers&&canvas._gpuOverlayRays===rays){
          skipCanvasRedraw=true;
        }else{
          canvas._gpuOverlayKey="ok";
          canvas._gpuOvBw=bw;canvas._gpuOvBh=bh;canvas._gpuOvSx=sx;canvas._gpuOvSy=sy;canvas._gpuOvW=width;canvas._gpuOvH=height;canvas._gpuOvPal=c;canvas._gpuOvPalRev=styleVersion;canvas._gpuOvProj=projection;canvas._gpuOvFade=guideFadeQ;
          canvas._gpuOverlaySpeakers=speakers;
          canvas._gpuOverlayRays=rays;
        }
      }else if(gpuHandled&&phaseVisible){
        precomputedPhase=computeCorrelationLinks(s,v,projection,geometry,liveRoot,liveGroup||s);
        selected=precomputedPhase.selected;
        var phaseGuideFadeQ=Math.round(guideFade*1000);
        var phaseRevealQ=Math.round(reveal*1000);
        var phaseLinksKey=precomputedPhase.cache?precomputedPhase.cache.key:"";
        var phaseSelectedKey=selected?pairKey(selected.a,selected.b):-1;
        var phaseSelectedVal=selected?Math.round(selected.value*100):0;
        var phaseSelectedHex=selected?selected.hex:"";
        var phasePathsLen=precomputedPhase.paths?precomputedPhase.paths.length:0;
        var phasePathsSame=phasePathsLen===0?(canvas._gpuOvPathsLen===0):(canvas._gpuOvPaths===precomputedPhase.paths);
        if(!resized&&canvas._gpuOverlayKey==="phase"&&canvas._gpuOvBw===bw&&canvas._gpuOvBh===bh&&canvas._gpuOvSx===sx&&canvas._gpuOvSy===sy&&canvas._gpuOvW===width&&canvas._gpuOvH===height&&canvas._gpuOvPal===c&&canvas._gpuOvPalRev===styleVersion&&canvas._gpuOvProj===projection&&canvas._gpuOvFade===phaseGuideFadeQ&&canvas._gpuOvReveal===phaseRevealQ&&canvas._gpuOvPhaseLinksKey===phaseLinksKey&&phasePathsSame&&canvas._gpuOvSelectedKey===phaseSelectedKey&&canvas._gpuOvSelectedVal===phaseSelectedVal&&canvas._gpuOvSelectedHex===phaseSelectedHex&&canvas._gpuOverlaySpeakers===speakers&&canvas._gpuOverlayRays===rays){
          skipCanvasRedraw=true;
        }else{
          canvas._gpuOverlayKey="phase";
          canvas._gpuOvBw=bw;canvas._gpuOvBh=bh;canvas._gpuOvSx=sx;canvas._gpuOvSy=sy;canvas._gpuOvW=width;canvas._gpuOvH=height;canvas._gpuOvPal=c;canvas._gpuOvPalRev=styleVersion;canvas._gpuOvProj=projection;canvas._gpuOvFade=phaseGuideFadeQ;canvas._gpuOvReveal=phaseRevealQ;
          canvas._gpuOvPhaseLinksKey=phaseLinksKey;canvas._gpuOvPaths=precomputedPhase.paths;canvas._gpuOvPathsLen=phasePathsLen;
          canvas._gpuOvSelectedKey=phaseSelectedKey;canvas._gpuOvSelectedVal=phaseSelectedVal;canvas._gpuOvSelectedHex=phaseSelectedHex;
          canvas._gpuOverlaySpeakers=speakers;
          canvas._gpuOverlayRays=rays;
        }
      }else{
        canvas._gpuOverlayKey="";
      }
      if(!skipCanvasRedraw){
        ctx.setTransform(sx,0,0,sy,0,0);ctx.clearRect(0,0,width,height);
        if(!gpuHandled){
          var cloudStarted=nowMs();
          try{
            if(isRealCanvas2D){
              var directShapes=resolveCloudShapes(s,v,projection);
              if(directShapes&&directShapes.length){ctx.imageSmoothingEnabled=true;paintBlockContours(ctx,directShapes,c.lut||cloudColourLut(c.bands),cx-radius*DOMAIN,cy-radius*DOMAIN,radius*2*DOMAIN/(SIDE-1),c.bandFillStyles);}
            }else{
              var cloud=imageFor(s,v,projection,c,shared);
              if(cloud&&cloud.vector){ctx.imageSmoothingEnabled=true;paintBlockContours(ctx,cloud.shapes,c.lut||cloudColourLut(c.bands),cx-radius*DOMAIN,cy-radius*DOMAIN,radius*2*DOMAIN/(SIDE-1),c.bandFillStyles);}
              else if(cloud){ctx.imageSmoothingEnabled=true;drawCloud(ctx,cloud,cx-radius*DOMAIN,cy-radius*DOMAIN,radius*2*DOMAIN);}
            }
          }catch(error){s.blockShapes=null;s.blockField=null;}
          s.cloudWorkMs=(s.cloudWorkMs||0)+nowMs()-cloudStarted;
          if(outlineShown(s.config)&&s.contourEnergy){
            var contourStarted=nowMs();
            if(isRealCanvas2D){paintContourMainFast(s,canvas,ctx,projection,c,cx,cy,radius);}
            else{ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,projection?Math.PI:0,2*Math.PI);ctx.closePath();ctx.clip("evenodd");paintContour(s,ctx,projection,c,cx,cy,radius);ctx.restore();}
            s.contourWorkMs=(s.contourWorkMs||0)+nowMs()-contourStarted;
          }
        }
        if(isRealCanvas2D){
          if(phaseVisible){freeCanvasLayer(canvas,"_nebulaStaticLayer");if(!(guideFade>1e-3))freeCanvasLayer(canvas,"_nebulaGuideLayer");}
          else{freeCanvasLayer(canvas,"_nebulaGuideLayer");freeCanvasLayer(canvas,"_nebulaPhaseLabelLayer");canvas._nebulaPhaseLabelCache=null;}
        }
        var staticBlitted=!phaseVisible&&isRealCanvas2D&&blitStaticChromeMain(canvas,ctx,geometry,sx,sy,c,speakers,rays,projection);
        var guideBlitted=!staticBlitted&&phaseVisible&&isRealCanvas2D&&guideFade>1e-3&&blitGuideLayerMain(canvas,ctx,geometry,sx,sy,c,rays,projection,guideFade);
        if(!staticBlitted&&!guideBlitted&&guideFade>1e-3){
          ctx.strokeStyle=c.grid;ctx.globalAlpha=guideFade;ctx.lineWidth=.65;ctx.beginPath();
          // A custom elevation can project inside the inner reference circle. Extend
          // each shared bearing to its nearest speaker, independent of lane order.
          rays.forEach(function(ray){var start=Math.min(inner,ray.length*radius);ctx.moveTo(cx+ray.dx*start,cy+ray.dy*start);ctx.lineTo(cx+ray.dx*radius,cy+ray.dy*radius);});
          ctx.stroke();ctx.strokeStyle=c.dim;ctx.globalAlpha=.65*guideFade;ctx.lineWidth=.8;ctx.beginPath();ctx.arc(cx,cy,radius,projection?Math.PI:0,2*Math.PI);ctx.stroke();ctx.beginPath();ctx.arc(cx,cy,inner,projection?Math.PI:0,2*Math.PI);ctx.stroke();
          if(projection){ctx.beginPath();ctx.moveTo(cx-radius,cy);ctx.lineTo(cx+radius,cy);ctx.stroke();}ctx.globalAlpha=1;
        }
        if(phaseVisible){
          selected=paintCorrelationLinks(s,v,ctx,projection,c,geometry,liveRoot,liveGroup||s,reveal,precomputedPhase);
          if(speakers.length){
            var selA=selected?selected.a:-1,selB=selected?selected.b:-1;
            var activePts=phaseActivePtsScratch,inactivePts=phaseInactivePtsScratch;
            activePts.length=0;inactivePts.length=0;
            for(var psi=0;psi<speakers.length;++psi){
              var psp=speakers[psi],px0=cx+radius*psp.x,py0=cy-radius*psp.y,pAct=false;
              if(selected){var pchs=psp.channels;for(var pci=0;pci<pchs.length;++pci)if(pchs[pci]===selA||pchs[pci]===selB){pAct=true;break;}}
              if(pAct)activePts.push(px0,py0);else inactivePts.push(px0,py0);
            }
            if(inactivePts.length){
              ctx.fillStyle=c.surface;ctx.globalAlpha=.84;ctx.beginPath();
              for(var ii=0;ii<inactivePts.length;ii+=2){ctx.moveTo(inactivePts[ii]+5,inactivePts[ii+1]);ctx.arc(inactivePts[ii],inactivePts[ii+1],5,0,2*Math.PI);}
              ctx.fill();
              ctx.fillStyle=c.ink;ctx.globalAlpha=1;ctx.beginPath();
              for(var ii2=0;ii2<inactivePts.length;ii2+=2){ctx.moveTo(inactivePts[ii2]+3.8,inactivePts[ii2+1]);ctx.arc(inactivePts[ii2],inactivePts[ii2+1],3.8,0,2*Math.PI);}
              ctx.fill();
              ctx.strokeStyle=c.ink;ctx.globalAlpha=.34;ctx.lineWidth=1;ctx.beginPath();
              for(var ii3=0;ii3<inactivePts.length;ii3+=2){ctx.moveTo(inactivePts[ii3]+5.6,inactivePts[ii3+1]);ctx.arc(inactivePts[ii3],inactivePts[ii3+1],5.6,0,2*Math.PI);}
              ctx.stroke();
            }
            if(activePts.length){
              ctx.fillStyle=c.surface;ctx.globalAlpha=.84;ctx.beginPath();
              for(var ai=0;ai<activePts.length;ai+=2){ctx.moveTo(activePts[ai]+6.2,activePts[ai+1]);ctx.arc(activePts[ai],activePts[ai+1],6.2,0,2*Math.PI);}
              ctx.fill();
              ctx.fillStyle=selected.hex;ctx.globalAlpha=1;ctx.beginPath();
              for(var ai2=0;ai2<activePts.length;ai2+=2){ctx.moveTo(activePts[ai2]+5,activePts[ai2+1]);ctx.arc(activePts[ai2],activePts[ai2+1],5,0,2*Math.PI);}
              ctx.fill();
              ctx.strokeStyle=selected.hex;ctx.globalAlpha=.76;ctx.lineWidth=1.45;ctx.beginPath();
              for(var ai3=0;ai3<activePts.length;ai3+=2){ctx.moveTo(activePts[ai3]+6.8,activePts[ai3+1]);ctx.arc(activePts[ai3],activePts[ai3+1],6.8,0,2*Math.PI);}
              ctx.stroke();
            }
            ctx.globalAlpha=1;
          }
          if(reveal>1e-3)paintPhaseLabels(liveRoot,ctx,speakers,selected,c,geometry,reveal);
        }else{
          v.phaseGeometry=v.phaseGeometry||[];
          if(!Array.isArray(v.phaseGeometry[projection])||v.phaseGeometry[projection].length)v.phaseGeometry[projection]=[];
          v.phaseSelected=v.phaseSelected||[];
          v.phaseSelected[projection]=null;
          if(v.phaseInspection&&v.phaseInspection[projection])delete v.phaseInspection[projection];
          if(!staticBlitted&&speakers.length){
            ctx.fillStyle=c.ink;ctx.globalAlpha=1;ctx.beginPath();
            for(var si=0;si<speakers.length;++si){var sp=speakers[si],sx0=cx+radius*sp.x,sy0=cy-radius*sp.y;ctx.moveTo(sx0+3.8,sy0);ctx.arc(sx0,sy0,3.8,0,2*Math.PI);}
            ctx.fill();
            ctx.strokeStyle=c.ink;ctx.globalAlpha=.34;ctx.lineWidth=1;ctx.beginPath();
            for(var si2=0;si2<speakers.length;++si2){var sp2=speakers[si2],sx1=cx+radius*sp2.x,sy1=cy-radius*sp2.y;ctx.moveTo(sx1+5.6,sy1);ctx.arc(sx1,sy1,5.6,0,2*Math.PI);}
            ctx.stroke();ctx.globalAlpha=1;
          }
        }
      }
    }
    attribute(canvas,"data-nebula-phase-view",String(phaseInteractive));
    if(phaseInteractive){attribute(canvas,"tabindex","0");attribute(canvas,"aria-keyshortcuts","ArrowLeft ArrowRight Home End Escape");attribute(canvas,"aria-description","Hover a Phase line · Left/Right selects a pair · Escape clears selection");}
    else{canvas.removeAttribute("tabindex");canvas.removeAttribute("aria-keyshortcuts");canvas.removeAttribute("aria-description");canvas.removeAttribute("data-pointer-focus");}
    var ariaOwner=isDetailSlice?(liveGroup||s):liveRoot;
    var statusNow=paintStatus!=null?paintStatus:status(liveRoot),selectedText=selected?phasePairText(liveRoot,selected):"",ariaNow=nowMs();
    var ariaConfigSig=(phaseInteractive?1:0)+"|"+liveCfg.minimumHz+"|"+liveCfg.maximumHz+"|"+(liveCfg.phaseAllLinks?1:0);
    var ariaKey=ariaConfigSig+"|"+statusNow+"|"+selectedText+"|"+(ariaOwner.adjacencySignature||"")+"|"+(ariaOwner._effGen||0);
    if(canvas._nebulaAriaKey!==ariaKey&&(phaseInteractive&&canvas._nebulaAriaSel!==selectedText||!canvas._nebulaAriaAt||ariaNow-canvas._nebulaAriaAt>=100||!canvas._nebulaAriaKey||canvas._nebulaAriaCfg!==ariaConfigSig)){
      canvas._nebulaAriaKey=ariaKey;canvas._nebulaAriaSel=selectedText;canvas._nebulaAriaCfg=ariaConfigSig;canvas._nebulaAriaAt=ariaNow;
      attribute(canvas,"aria-label",(s.members?s.name+" · "+(projection?"elevation":"top")+" · "+s.members.size+" channels. ":"")+(phaseInteractive?(projection?"Front":"Top")+" measured channel correlation overlaid on frequency cloud. "+correlationDescription(ariaOwner)+". "+statusNow+(selected?". Selected pair: "+selectedText:"")+". Channels: "+speakers.map(function(point){return point.channels.map(function(i){return liveCfg.speakers[i].name||"Ch "+(i+1);}).join(" / ");}).join("; "):(projection?"Front upper spatial field. ":"Top spatial field. ")+"Inner radius 0.5 and outer radius 1 are reference lines. Circular particles mark analyzed directional samples; dense overlaps merge naturally. They do not represent tracked sources or propagation. Center remains visible; orthographic projection of the amplitude-weighted directional resultant, not physical diffuseness. "+statusNow+". Speakers: "+liveCfg.speakers.filter(function(sp,i){return !sp.lfe&&(!s.members||s.members.has(i));}).map(function(sp){return sp.name+" ("+sp.x+", "+sp.y+", "+sp.z+")";}).join("; ")));
    }
    s.projectionWorkMs=(s.projectionWorkMs||0)+nowMs()-projectionStarted;
  }
  function frameAge(s) { return s.acquiredMs==null?Infinity:Math.max(0,(nowMs()-s.acquiredMs)/1000); }
  function fieldStatus(s) {
    if(s.message&&!(s.config.phaseMode&&s.message==="Direction detail unavailable"))return s.message;
    if(s.config.mapping==="unmapped"||!s.validLayout)return s.config.inputStatus||"Speaker roles unspecified";
    if(!s.frame||s.frame.sequence===0n)return "Waiting for audio";
    if(s.config.phaseMode){if(!s.config.phaseColorStops)return "Phase colors unavailable";if(s.frame.version<5)return "Phase data unavailable · requires correlation matrix";if(!s.correlationAvailable)return "Phase data unavailable";if(correlationAge(s)>.35)return "No new correlation data";var pairs=selectedCorrelations(s);return pairs.length?"Phase · "+pairs.length+" "+(s.config.phaseAllLinks?"valid links":"adjacent links"):"Phase · no valid links";}
    if(s.frame.version<3)return "Direction detail unavailable";
    if(!mapped(s,s.frame))return "Layout inactive · check input lanes";
    if(frameAge(s)>.25)return hasAnyEnergy(s)?"No new audio · history fading":"No new audio";
    var hasFrameParticles = !!(s.frame.particleCount > 0);
    if (!hasFrameParticles && detailsActive(s) && s.details && s.details.length) {
      for (var fdi = 0; fdi < s.details.length; ++fdi) {
        var fdg = s.details[fdi];
        if (fdg && fdg.frame && fdg.frame.particleCount > 0) { hasFrameParticles = true; break; }
      }
    }
    var result=hasFrameParticles?"Active · "+s.frame.channels+" ch":"Silence · no frequency points";
    // historyDrops counts normal retirement from the bounded native history,
    // including frames this viewer already received. Only drops describes
    // lost analysis-input chunks; it does not imply loss in the audio output.
    if(s.frame.drops)result+=" · capture drops "+s.frame.drops;
    if(s.frame.sanitized)result+=" · invalid samples cleared";if(s.frontBelowCount)result+=" · Front: "+s.frontBelowCount+" below-horizon bins withheld";;
    return result;
  }
  function status(s){
    var result=fieldStatus(s);if(!s.config.phaseMode)return result;
    var aggregate=(s.displayPhases||[]).find(function(pair){return pair.aggregate;}),fresh=mapped(s,s.frame)&&frameAge(s)<=.35;
    return "All L/R "+(aggregate&&aggregate.valid&&fresh?aggregate.correlation.toFixed(2):"—")+" · "+result;
  }
  function warningText(s) {
    if(s.message&&!(s.config.phaseMode&&s.message==="Direction detail unavailable"))return s.message;
    if(s.frame&&s.frame.drops)return "Capture drops: "+s.frame.drops;
    if(s.frame&&s.frame.sequence>0n&&!mapped(s,s.frame))return "Layout inactive · check input lanes";
    return "";
  }
  function formatMenuItems(node, emitSettings) {
    var neb = (node && node.nebula) || {};
    var current = Number.isInteger(neb.formatPreference) ? neb.formatPreference : 0;
    var available = Array.isArray(neb.availableFormats) ? neb.availableFormats : [];
    var items = [];
    if (available.length) {
      items = available.map(function (item) {
        return {
          key: Number(item.key),
          name: String(item.name || ("Format " + item.key)),
          channels: item.channels
        };
      });
      if (!items.some(function (it) { return it.key === 0; })) {
        items.unshift({ key: 0, name: "Auto" });
      }
    } else {
      items = [
        { key: 0, name: "Auto" },
        { key: 1, name: "Unassigned" }
      ];
    }
    return items.map(function (it) {
      return {
        key: it.key,
        name: it.name,
        label: it.name,
        on: it.key === current,
        channels: it.channels,
        run: function () {
          if (typeof emitSettings === "function") emitSettings(it.key);
        }
      };
    });
  }
  var phaseTransform=!!(window.CSS&&window.CSS.supports&&window.CSS.supports("width","1cqw"));
  function phaseDotPosition(pair){var percent=Math.round((pair.correlation+1)*2500)/50;return phaseTransform?"translateX(calc("+percent+"cqw - 50%))":percent+"%";}
  function phaseDisplayPairs(s){
    if(mapped(s,s.frame)&&((s.displayPhases&&s.displayPhases.length)||(s.frame.phases&&s.frame.phases.length)))return s.displayPhases||s.frame.phases;
    // Explicit layout pairs remain visible while stopped or awaiting a frame.
    // A dash means unavailable; no coefficient is inferred from positions.
    var pairs=(s.config.phasePairs||[]).filter(function(p){return p&&Number.isInteger(p.a)&&Number.isInteger(p.b)&&p.a!==p.b&&p.a>=0&&p.b>=0&&p.a<s.config.speakers.length&&p.b<s.config.speakers.length;}).map(function(p){return {a:p.a,b:p.b,valid:false,correlation:0};});
    if(pairs.length)pairs.push({a:0,b:0,aggregate:true,valid:false,correlation:0});return pairs;
  }
  function phaseMarkup(s) {
    var frame=s.frame,pairs=phaseDisplayPairs(s),fresh=mapped(s,frame)&&frameAge(s)<=.25;
    if(!pairs.length)return '<span>Phase agreement — explicit pairs required</span>';
    return '<span class="nebula-phase-title">Phase</span>' + pairs.map(function(pair){
      var a=s.config.speakers[pair.a],b=s.config.speakers[pair.b],valid=fresh&&pair.valid,name=pair.aggregate?"All L/R":(a?a.name:String(pair.a+1))+"/"+(b?b.name:String(pair.b+1));
      return '<span class="nebula-phase-pair"><span>'+escapeHtml(name)+' '+(valid?pair.correlation.toFixed(2):"—")+'</span><i class="nebula-phase-rail">'+(valid?'<b style="'+(phaseTransform?'transform:':'left:')+phaseDotPosition(pair)+'"></b>':"")+'</i></span>';
    }).join("");
  }
  function syncPhase(s,v) {
    var frame=s.frame,pairs=phaseDisplayPairs(s),fresh=mapped(s,frame)&&frameAge(s)<=.25;
    var time=nowMs(),generation=frame?frame.generation:null,readoutDue=v.phaseReadoutAt==null||time-v.phaseReadoutAt>=100||v.phaseReadoutGeneration!==generation,readoutChanged=false;
    var owner=s.paintOwner||s,cache=owner.phaseIdentityCache,speakers=s.config.speakers,cacheHit=!!(cache&&cache.speakers===speakers&&cache.a.length===pairs.length);
    if(cacheHit){for(var ci=0;ci<pairs.length;++ci){var cp=pairs[ci],sa=speakers[cp.a],sb=speakers[cp.b];if(cp.a!==cache.a[ci]||cp.b!==cache.b[ci]||!!cp.aggregate!==cache.agg[ci]||(sa?sa.name:null)!==cache.nameA[ci]||(sb?sb.name:null)!==cache.nameB[ci]){cacheHit=false;break;}}}
    if(!cacheHit){
      var builtNames=pairs.map(function(pair){var a=speakers[pair.a],b=speakers[pair.b];return pair.aggregate?"All L/R":(a?a.name:String(pair.a+1))+"/"+(b?b.name:String(pair.b+1));});
      var builtIdentity=JSON.stringify(pairs.map(function(pair,i){return [pair.a,pair.b,!!pair.aggregate,builtNames[i]];}));
      cache=owner.phaseIdentityCache={speakers:speakers,a:pairs.map(function(p){return p.a;}),b:pairs.map(function(p){return p.b;}),agg:pairs.map(function(p){return !!p.aggregate;}),nameA:pairs.map(function(p){var sp=speakers[p.a];return sp?sp.name:null;}),nameB:pairs.map(function(p){var sp=speakers[p.b];return sp?sp.name:null;}),names:builtNames,identity:builtIdentity};
    }
    var names=cache.names,identity=cache.identity;
    // Keep coefficient changes from replacing the entire phase subtree in both
    // views. Layout/name changes still rebuild the exact original markup.
    if(v.phaseIdentity!==identity){v.phase.innerHTML=phaseMarkup(s);v.phaseIdentity=identity;readoutDue=true;readoutChanged=true;v.phaseCells=Array.from(v.phase.querySelectorAll('.nebula-phase-pair')).map(function(root){return {label:root.querySelector('span'),rail:root.querySelector('i'),dot:root.querySelector('b')};});}
    pairs.forEach(function(pair,i){var cell=v.phaseCells[i],valid=fresh&&pair.valid;
      // Digits are read at 10 Hz; markers below still follow every paint.
      // Validity and generation changes bypass the hold, including silence.
      if(readoutDue||cell.valid!==valid){text(cell.label,names[i]+" "+(valid?pair.correlation.toFixed(2):"—"));cell.readout=valid?pair.correlation.toFixed(2):"pending";cell.valid=valid;readoutChanged=true;}
      // Rail-relative transforms move only the five-pixel marker, without
      // layout invalidation or a wider invisible box affecting overflow. Older
      // WebViews retain the percentage-left path when query units are absent.
      if(valid){if(!cell.dot){cell.dot=document.createElement('b');cell.rail.appendChild(cell.dot);}var color=phaseColour(s.config.phaseColorStops,pair.correlation);if(cell.color!==color){cell.dot.style.background=color||"var(--nebula-ink)";cell.color=color;}var position=phaseDotPosition(pair);if(cell.position!==position){cell.dot.style[phaseTransform?"transform":"left"]=position;cell.position=position;}}
      else if(cell.dot){cell.dot.remove();cell.dot=null;cell.position=null;cell.color=null;}
    });
    if(readoutDue){v.phaseReadoutAt=time;v.phaseReadoutGeneration=generation;}
    if(readoutChanged)attribute(v.phase,"aria-label","Phase, 400 ms display smoothing. Pairs: magnitude-product-weighted phase cosine. All L/R: energy-normalized correlation of summed left and right fields, center and LFE excluded. "+(pairs.length?pairs.map(function(pair,i){return names[i]+": "+v.phaseCells[i].readout;}).join("; "):"Explicit pairs required"));
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  function syncDetails(s){
    var enabled=!!(s.config.detailsEnabled||detailsShown(s));
    if(enabled&&!isFullyNativeOwned(s))wakeNativeSuspendedPoll(s);
    var signature=JSON.stringify([enabled,s.config.detailGroups,s.config.speakers]);
    if(s.detailSignature!==signature){closeCloudPool(s);s.detailSignature=signature;s.details=[];
      if(enabled)s.config.detailGroups.forEach(function(def){var members=new Set(def.members);
        s.details.push({id:def.id,name:def.name,projectionOnly:def.projection,members:members,fields:[],densityFine:null,energy:0,withheldFront:0,advancedMs:nowMs(),imageVersion:0,dirty:true,exposureDirty:[true,true],frame:null,acquiredMs:null,message:"",adjacency:adjacentPairs(s.config.speakers,members,def.projection),adjacencySignature:signature+def.id});
      });
      s.views.forEach(function(v){(v.detailViews||[]).forEach(function(view){view.images.forEach(function(image){image.canvas.width=0;image.canvas.height=0;});view.images=[];});});
    }
    (s.details||[]).forEach(function(group){group.config=s.config;group.validLayout=s.validLayout;});
  }
  function paintDetails(s,v,c,backing,renderBatch,paintStatus,gpuActive){
    var owner=s.paintOwner||s;
    if(!v.detailSection||(!s.config.detailsEnabled&&!detailsShown(owner)))return;
    var dets=s.details,dViews=v.detailViews;
    if(!dets||!dViews){
      if(dViews)for(var ui=0;ui<dViews.length;++ui)if(dViews[ui]&&dViews[ui].canvas&&(dViews[ui].canvas.width>0||dViews[ui].canvas.height>0))clearCanvasSurface(dViews[ui].canvas);
      return;
    }
    for(var i=0;i<dets.length;++i){
      var group=dets[i],view=dViews[i];if(!view)continue;
      var liveGroup=owner.details&&owner.details[i]||group;
      group.config=owner.config;
      group.correlationAvailable=owner.correlationAvailable;group.correlationAcquiredMs=owner.correlationAcquiredMs;group.correlationEndSample=owner.correlationEndSample;group.correlationUpdates=owner.correlationUpdates;group.displayCorrelations=owner.displayCorrelations;group.renderedCorrelations=owner.renderedCorrelations;group.displayPhases=owner.displayPhases;group.phaseReveal=owner.phaseReveal;
      if(liveGroup!==group){
        liveGroup.config=owner.config;
        liveGroup.correlationAvailable=owner.correlationAvailable;liveGroup.correlationAcquiredMs=owner.correlationAcquiredMs;liveGroup.correlationEndSample=owner.correlationEndSample;liveGroup.correlationUpdates=owner.correlationUpdates;liveGroup.displayCorrelations=owner.displayCorrelations;liveGroup.renderedCorrelations=owner.renderedCorrelations;liveGroup.displayPhases=owner.displayPhases;liveGroup.phaseReveal=owner.phaseReveal;
        if(!liveGroup.frame&&owner.frame)liveGroup.frame=owner.frame;
      }
      if(!group.frame&&owner.frame)group.frame=owner.frame;
      buildImages(group);
      paintProjection(group,view,view.canvas,group.projectionOnly,c,null,owner,backing&&backing.get(view.canvas),liveGroup,renderBatch,"detail:"+i,paintStatus,gpuActive);
      text(view.count,group.members.size?group.members.size+" ch":"No channels");
    }
    for(var ri=dets.length;ri<dViews.length;++ri){
      if(dViews[ri]&&dViews[ri].canvas&&(dViews[ri].canvas.width>0||dViews[ri].canvas.height>0))clearCanvasSurface(dViews[ri].canvas);
    }
  }
  function drawPaintViews(s,views) {
    var owner=s.paintOwner||s,renderBatch=owner.renderWorker?[]:null;
    if(!canUseGpuStage(owner)){for(var gi=0;gi<views.length;++gi){if(views[gi].gpuStage&&!(views[gi].gpuStage.lost&&isGpuStageCoolingDown(owner)))disposeGpuStage(views[gi]);}}
    var detailOn=detailsActive(owner);
    var shared=null;
    var paintStatus=status(owner),warn=warningText(owner),statusText=warn||paintStatus;
    owner._silentStalePainted=!!(owner.frame&&typeof frameAge==="function"&&frameAge(owner)>0.25);
    for(var ai=0;ai<views.length;++ai){
      var v=views[ai];
      ensureViewCanvasesReady(owner,v);var c=colours(v),backing=paintBackingPlan(s,v);var gpuActive=renderViewGpuStage(s,owner,v,c,backing);
      if(!gpuActive&&v._backingPlan)v._gpuLayoutDirty=false;
      if(!gpuActive&&!shared)shared=[];
      if(detailOn&&v.detailSection){
        if(v.top&&(v.top.width>0||v.top.height>0))clearCanvasSurface(v.top);
        if(v.front&&(v.front.width>0||v.front.height>0))clearCanvasSurface(v.front);
        paintDetails(s,v,c,backing,renderBatch,paintStatus,gpuActive);
      }else{
        if(v.detailViews){for(var dvi=0;dvi<v.detailViews.length;++dvi){var dv0=v.detailViews[dvi];if(dv0&&dv0.canvas&&(dv0.canvas.width>0||dv0.canvas.height>0))clearCanvasSurface(dv0.canvas);}}
        if(v.top)paintProjection(s,v,v.top,0,c,shared,owner,backing.get(v.top),null,renderBatch,"inline:0",paintStatus,gpuActive);
        if(v.front)paintProjection(s,v,v.front,1,c,shared,owner,backing.get(v.front),null,renderBatch,"inline:1",paintStatus,gpuActive);
      }
    }
    if(renderBatch&&renderBatch.length)flushRenderBatch(owner,renderBatch);
    recordPaintFps(owner,nowMs());
    syncPerfTelemetry(owner);
    var controlsStarted=nowMs(),nowStatusMs=controlsStarted;
    var phaseDesc=owner.config.phaseMode?"All L/R: energy-normalized correlation of summed left and right non-LFE fields; center excluded. 400 ms display smoothing, fresh for 350 ms. Separate from channel-pair phase agreement.":"";
    var phaseFreshNow=!!(owner.frame&&frameAge(owner)<=.35),phaseModeNow=!!owner.config.phaseMode;
    for(var ci=0;ci<views.length;++ci){
      var vc=views[ci];
      if(vc.footer){var prevFooterHidden=vc.footer.hidden;assign(vc.footer,"hidden",!warn);if(vc.footer.hidden!==prevFooterHidden){vc._backingPlan=null;vc._gpuLayoutDirty=true;}}
      if(warn||!vc.footer||!vc.footer.hidden||vc._statusTextAt==null||nowStatusMs-vc._statusTextAt>=100||(vc.status&&vc.status.textContent!==statusText)){
        text(vc.status,statusText);
        vc._statusTextAt=nowStatusMs;
      }
      attribute(vc.status,"aria-description",phaseDesc);
      if(vc._phaseSyncAt==null||vc._phaseSyncGen!==owner.generation||vc._phaseSyncMode!==phaseModeNow||vc._phaseSyncFresh!==phaseFreshNow||vc.phaseIdentity==null||nowStatusMs-vc._phaseSyncAt>=32||vc.phaseReadoutAt==null||nowStatusMs-vc.phaseReadoutAt>=100){
        var phaseStarted=nowMs();try {syncPhase(owner,vc);} finally {mainOwnerSample(owner,"dom.phase",phaseStarted);}
        vc._phaseSyncAt=nowStatusMs;vc._phaseSyncGen=owner.generation;vc._phaseSyncMode=phaseModeNow;vc._phaseSyncFresh=phaseFreshNow;
      }
      var controlStarted=nowMs();try {syncControls(owner,vc);} finally {mainOwnerSample(owner,"dom.controls",controlStarted);}s.paints++;
    }
    s.controlsWorkMs=(s.controlsWorkMs||0)+nowMs()-controlsStarted;
  }
  // Fixed cumulative deadline histograms, read through the ordinary observer.
  // No calibration, high-event recorder, timer, worker message or scheduling change.
  // Each metric allocates once; all later samples use constant memory.
  function cloudDeadlineSample(s,key,value) {
    try {
      var stats=s.cloudDeadlineStats;
      if(!stats)stats=s.cloudDeadlineStats={schema:"nebula-cloud-deadlines-v1",scope:"node lifetime; use snapshot differences",boundsMs:[.25,.5,1,2,4,1000/120,12.5,1000/60,25,50,100],samples:{}};
      var sample=stats.samples[key];
      if(!sample)sample=stats.samples[key]={observations:0,count:0,rejected:0,nonFinite:0,minRejectedMs:null,totalMs:0,maxMs:0,buckets:new Array(stats.boundsMs.length+1).fill(0)};
      sample.observations++;
      if(!Number.isFinite(value)||value<0){sample.rejected++;if(!Number.isFinite(value))sample.nonFinite++;else sample.minRejectedMs=sample.minRejectedMs===null?value:Math.min(sample.minRejectedMs,value);return;}
      sample.count++;sample.totalMs+=value;sample.maxMs=Math.max(sample.maxMs,value);
      var index=0;while(index<stats.boundsMs.length&&value>stats.boundsMs[index])index++;sample.buckets[index]++;
    } catch(_) {} // A diagnostic failure must not affect a paint or pending job.
  }
  // Fixed attribution counters around existing main-thread work. Leaf scopes
  // are nested in existing paint/pipeline parents, not additional CPU work.
  // Natural entry-to-entry RAF classes retain aggregates only, never events.
  var MAIN_OWNER_KEYS=["visibility.accept","visibility.poll","visibility.paint","visibility.validate","geometry.capture","geometry.validate","geometry.projection","style.coloursMiss","dom.phase","dom.controls","result.cloud","result.analysis"];
  var MAIN_OWNER_INDEX=Object.create(null);MAIN_OWNER_KEYS.forEach(function(k,i){MAIN_OWNER_INDEX[k]=i;});
  function mainOwnerWork(s) {
    if(!s)return null;s=s.paintOwner||s;
    return s.mainOwnerWork||(s.mainOwnerWork={schema:"nebula-main-owner-v1",scope:"node lifetime; synchronous elapsed time, including preemption; not forced-layout or queue timing",keys:MAIN_OWNER_KEYS.slice(),boundsMs:[.25,.5,1,2,4,1000/120,12.5,1000/60,25,50,100],samples:MAIN_OWNER_KEYS.map(function(){return {count:0,totalMs:0,maxMs:0,rejected:0,buckets:new Array(12).fill(0)};}),windowTotals:new Array(MAIN_OWNER_KEYS.length).fill(0),windowCounts:new Array(MAIN_OWNER_KEYS.length).fill(0),windowMax:new Array(MAIN_OWNER_KEYS.length).fill(0),lastEntryMs:null,rafClasses:[1000/120,12.5,null].map(function(upper){return {upperMs:upper,intervals:0,totalSpanMs:0,maxSpanMs:0,scopeTotalMs:new Array(MAIN_OWNER_KEYS.length).fill(0),scopeCalls:new Array(MAIN_OWNER_KEYS.length).fill(0),scopeMaxMs:new Array(MAIN_OWNER_KEYS.length).fill(0)};})});
  }
  function mainOwnerSample(s,key,started) {
    try {var index=MAIN_OWNER_INDEX[key];if(index===undefined)return;var work=mainOwnerWork(s);if(!work)return;var duration=nowMs()-started,sample=work.samples[index];if(!Number.isFinite(duration)||duration<0){sample.rejected++;return;}sample.count++;sample.totalMs+=duration;sample.maxMs=Math.max(sample.maxMs,duration);var bin=0;while(bin<work.boundsMs.length&&duration>work.boundsMs[bin])bin++;sample.buckets[bin]++;work.windowTotals[index]+=duration;work.windowCounts[index]++;work.windowMax[index]=Math.max(work.windowMax[index],duration);}catch(_){}
  }
  function mainOwnerRaf(s,enteredAt) {
    try {var work=mainOwnerWork(s),span=work.lastEntryMs===null?null:enteredAt-work.lastEntryMs;if(span!==null&&Number.isFinite(span)&&span>=0){var group=work.rafClasses[span<=1000/120?0:span<=12.5?1:2];group.intervals++;group.totalSpanMs+=span;group.maxSpanMs=Math.max(group.maxSpanMs,span);for(var mi=0;mi<MAIN_OWNER_KEYS.length;++mi){group.scopeTotalMs[mi]+=work.windowTotals[mi];group.scopeCalls[mi]+=work.windowCounts[mi];group.scopeMaxMs[mi]=Math.max(group.scopeMaxMs[mi],work.windowMax[mi]);}}work.lastEntryMs=enteredAt;work.windowTotals.fill(0);work.windowCounts.fill(0);work.windowMax.fill(0);}catch(_){}
  }
  function cancelStalePaintTimer(s) {
    if(s.stalePaintTimer!=null&&typeof window.clearTimeout==="function"){window.clearTimeout(s.stalePaintTimer);s.stalePaintTimer=null;}
    if(s.paintWakeTimer!=null&&typeof window.clearTimeout==="function"){window.clearTimeout(s.paintWakeTimer);s.paintWakeTimer=null;}
  }
  function phaseNeedsPaint(s) {
    var targetReveal=s.config&&s.config.phaseMode?1:0,reveal=s.phaseReveal==null?targetReveal:s.phaseReveal;
    var targetAll=s.config&&s.config.phaseAllLinks?1:0,allMix=s.allLinksMix==null?targetAll:s.allLinksMix;
    return reveal!==targetReveal||(allMix!==targetAll&&(targetReveal>0||reveal>1e-3))||!!s.phaseAnimating;
  }
  function nextPaint(s) {
    if(s.stalePaintTimer!=null&&typeof window.clearTimeout==="function"){window.clearTimeout(s.stalePaintTimer);s.stalePaintTimer=null;}
    if(typeof isFullyNativeOwned==="function"&&isFullyNativeOwned(s))return;
    var phaseBusy=typeof phaseNeedsPaint==="function"&&phaseNeedsPaint(s);
    if(phaseBusy){
      var detailPhaseOnly=typeof detailsActive==="function"&&detailsActive(s)&&!s.dirtySnapshot;
      s.phaseOverlayPeriod=detailPhaseOnly?DETAIL_PHASE_PERIOD:0;
      schedulePaint(s);return;
    }
    s.phaseOverlayPeriod=0;
    if(typeof hasAnyEnergy==="function"?hasAnyEnergy(s):(s.energy>0||s.contourEnergy>0)){
      // Keep Nebula's 120 Hz paint tick continuously armed on every ProMotion VSync
      // while clouds/contours are active or decaying, decoupled from WS reply latency.
      schedulePaint(s);return;
    }
    var anyStageNeedsPrime = false;
    if (s.views && s.views.size) {
      s.views.forEach(function (v) {
        if (v && v.gpuStage && typeof v.gpuStage.needsPrime === "function" && v.gpuStage.needsPrime() && visible(v, "paint")) {
          anyStageNeedsPrime = true;
        }
      });
    }
    if (anyStageNeedsPrime) { schedulePaint(s); return; }
    // During settled silent audio backoff (333 ms live silence polling), avoid
    // firing a 255 ms stale timer that flaps status right before the next poll.
    if (typeof isSilentAudioBackoff === "function" && isSilentAudioBackoff(s, nowMs()) && !(s.emptyPollStreak > 0) && !(s.config && s.config.phaseMode)) {
      return;
    }
    // Idle/silence: avoid spinning RAF at 60 Hz just to wait for the 250ms/350ms
    // status or correlation-timeout transitions. Arm a single one-shot timer instead.
    var delay=Infinity;
    if(s.frame&&typeof frameAge==="function"){
      var fAge=frameAge(s);
      if(fAge<=.25)delay=Math.min(delay,Math.max(16,(.255-fAge)*1000));
      else if(fAge<=.35)delay=Math.min(delay,Math.max(16,(.355-fAge)*1000));
    }
    var targetReveal=s.config&&s.config.phaseMode?1:0,reveal=s.phaseReveal==null?targetReveal:s.phaseReveal;
    if((targetReveal>0||reveal>1e-3)&&s.correlationAvailable&&typeof mapped==="function"&&mapped(s,s.frame)&&typeof correlationAge==="function"){
      var cAge=correlationAge(s);
      if(cAge<=.35)delay=Math.min(delay,Math.max(16,(.355-cAge)*1000));
    }
    if(Number.isFinite(delay)&&!s.disposed&&typeof window.setTimeout==="function"&&!(typeof document==="object"&&document.hidden)&&!isStackedCanvasHidden(s)&&s.views&&s.views.size){
      s.stalePaintTimer=window.setTimeout(function(){s.stalePaintTimer=null;if(!s.disposed&&!(typeof document==="object"&&document.hidden)&&!isStackedCanvasHidden(s)&&s.views&&s.views.size)schedulePaint(s);},delay);
    }
  }
  function paint(s, maxVisualDtMs) {
    if(s.cloudPaint){cloudDeadlineSample(s,"busyRafAgeMs",nowMs()-s.cloudPaint.started);nextPaint(s);return;}
    var visibilityStarted=nowMs();
    if(!live(s)){disposeNode(s.key);return;}
    pruneDetachedViews(s);
    var views=s._paintViewsBuf||(s._paintViewsBuf=[]);views.length=0;
    s.views.forEach(function(v){if(visible(v,"paint"))views.push(v);});
    s.visibilityWorkMs=(s.visibilityWorkMs||0)+nowMs()-visibilityStarted;
    var active=views.length>0;viewerChanged(s,active);if(!active)return;
    if(isFullyNativeOwned(s)){
      var nowStatusMs=nowMs(),phaseFreshNow=!!(s.frame&&frameAge(s)<=.35),phaseModeNow=!!s.config.phaseMode,detailOnNative=!!detailsActive(s);
      for(var ni=0;ni<views.length;++ni){
        var nv=views[ni];
        syncPhase(s,nv);
        nv._phaseSyncAt=nowStatusMs;nv._phaseSyncGen=s.generation;nv._phaseSyncMode=phaseModeNow;nv._phaseSyncFresh=phaseFreshNow;
        syncControls(s,nv);
        if(detailOnNative&&nv.detailViews){
          for(var dci=0;dci<nv.detailViews.length;++dci){
            var dView=nv.detailViews[dci],dGrp=s.details&&s.details[dci],cfgGrp=s.config&&s.config.detailGroups&&s.config.detailGroups[dci];
            var memberCount=dGrp&&dGrp.members?dGrp.members.size:(cfgGrp&&cfgGrp.members?cfgGrp.members.length:0);
            if(dView&&dView.count)text(dView.count,memberCount?memberCount+" ch":"No channels");
            if(dView&&dView.canvas){
              attribute(dView.canvas,"data-nebula-phase-view",String(phaseModeNow));
              if(phaseModeNow){attribute(dView.canvas,"tabindex","0");attribute(dView.canvas,"aria-keyshortcuts","ArrowLeft ArrowRight Home End Escape");}
              else{dView.canvas.removeAttribute("tabindex");dView.canvas.removeAttribute("aria-keyshortcuts");dView.canvas.removeAttribute("data-pointer-focus");}
            }
          }
        }
      }
      return;
    }
    var time=nowMs(),advTime=time;
    if(maxVisualDtMs>0&&s.leanSnapshot){
      var refAdv=detailsActive(s)&&s.details&&s.details.length&&Number.isFinite(s.details[0].advancedMs)?s.details[0].advancedMs:s.advancedMs;
      if(Number.isFinite(refAdv)){
        var visualGap=time-refAdv;
        if(visualGap>maxVisualDtMs&&visualGap<1000)advTime=refAdv+maxVisualDtMs;
      }
    }
    advance(s,advTime);var activeDetails=(typeof detailsIdle==="function"?detailsIdle(s):s.detailsIdle)?null:s.details;buildImages(s);
    if(activeDetails&&activeDetails.length){for(var bdi=0;bdi<activeDetails.length;++bdi)buildImages(activeDetails[bdi]);}
    var asynchronous=false,owners=null;
    if(!s.leanSnapshot&&!s.cloudRenderDisabled&&s.displayLazy&&window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
      owners=s._asyncOwnersBuf||(s._asyncOwnersBuf=[]);
      owners.length=0;owners.push(s);
      if(activeDetails&&activeDetails.length){for(var oi=0;oi<activeDetails.length;++oi)owners.push(activeDetails[oi]);}
      var palette=colours(views[0]),paletteKey=palette.paletteKey&&palette.paletteKeyBands===palette.bands&&palette.paletteKeyTone===palette.densityTone?palette.paletteKey:(palette.paletteKeyBands=palette.bands,palette.paletteKeyTone=palette.densityTone,palette.paletteKey=JSON.stringify([palette.bands,palette.densityTone]));
      var traced=owners.every(function(g){return g.blockShapes&&g.blockField===g.fields&&[0,1].every(function(p){return g.projectionOnly!=null&&g.projectionOnly!==p||g.blockShapes[p]&&g.blockShapes[p].shapes;});});
      asynchronous=!traced&&owners.every(function(g){return g.displayLazy&&!g.leanSnapshot;})&&views.every(function(v){var c=colours(v),ck=c.paletteKey&&c.paletteKeyBands===c.bands&&c.paletteKeyTone===c.densityTone?c.paletteKey:(c.paletteKeyBands=c.bands,c.paletteKeyTone=c.densityTone,c.paletteKey=JSON.stringify([c.bands,c.densityTone]));return ck===paletteKey;});
    }
    if(asynchronous){
      var asyncViews=s._asyncViewsBuf||(s._asyncViewsBuf=[]);
      asyncViews.length=views.length;for(var avi=0;avi<views.length;++avi)asyncViews[avi]=views[avi];
      var cfgKeyFn=typeof cloudConfigKey==="function"?cloudConfigKey:function(cfg){return JSON.stringify(cfg||null);};
      var frozen=frozenCloudState(s),job=s.cloudPaint={revision:s.revision,generation:s.generation,config:cfgKeyFn(s.config),style:styleVersion,ratio:window.devicePixelRatio,geometry:cloudGeometry(s,asyncViews),started:nowMs()};
      var copies=s._asyncCopiesBuf||(s._asyncCopiesBuf=[]);
      copies.length=0;copies.push(frozen);
      if(frozen.details&&frozen.details.length){for(var cpi=0;cpi<frozen.details.length;++cpi)copies.push(frozen.details[cpi]);}
      var keyCount=CLOUD_COUNTER_KEYS.length,needFlat=copies.length*keyCount;
      var beforeFlat=s._counterBeforeBuf;
      if(!beforeFlat||beforeFlat.length<needFlat)beforeFlat=s._counterBeforeBuf=new Float64Array(needFlat);
      for(var ci0=0;ci0<copies.length;++ci0){
        var cg=copies[ci0],baseOff=ci0*keyCount;
        for(var kj0=0;kj0<keyCount;++kj0)beforeFlat[baseOff+kj0]=cg[CLOUD_COUNTER_KEYS[kj0]]||0;
      }
      var prepBusy=nowMs()-time;
      // Arm the next display callback before asynchronous cloud work begins.
      // Completed presentations alone increment paintTicks.
      nextPaint(s);
      return prepareClouds(frozen,palette,s).then(function(result){
        var finished=nowMs(),valid=s.cloudPaint===job&&s.revision===job.revision&&s.generation===job.generation&&styleVersion===job.style&&window.devicePixelRatio===job.ratio&&!document.hidden&&!isStackedCanvasHidden(s)&&owners.every(function(owner){return owner.displayLazy;})&&live(s)&&cfgKeyFn(s.config)===job.config&&cloudViewsMatch(s,asyncViews)&&cloudGeometryMatches(s,job.geometry);
        s.cloudPaintJobs=(s.cloudPaintJobs||0)+1;s.cloudBitmapReadyMs=(s.cloudBitmapReadyMs||0)+finished-job.started;
        cloudDeadlineSample(s,"bitmapReadyMs",finished-job.started);cloudDeadlineSample(s,"workerMaxMs",Math.max.apply(Math,result.workerMs));cloudDeadlineSample(s,"postGroupMs",result.prepMs);
        if(valid){
          s.dirtySnapshot=false;
          drawPaintViews(frozen,asyncViews);s.paintTicks=(s.paintTicks||0)+1;cadenceProbePaintTick(s);s.cloudPresentations=(s.cloudPresentations||0)+1;s.paints+=asyncViews.length;
          var composedAt=nowMs(),composeDur=composedAt-finished;
          cloudDeadlineSample(s,"composeMs",composeDur);
          if(nebulaPerfEnabled()){
            if(!s.rasterWorker&&result.workerMs&&result.workerMs.length){
              var cwMax=0;for(var cwi=0;cwi<result.workerMs.length;++cwi){if(result.workerMs[cwi]>cwMax)cwMax=result.workerMs[cwi];}
              var cwPr=ensureNebulaPerfProbe(s,composedAt);cwPr.workerSum+=cwMax;++cwPr.workerCount;if(cwMax>cwPr.workerMax)cwPr.workerMax=cwMax;
            }
            recordNebulaPerfPaint(s,asyncViews.length,prepBusy+(result.prepMs||0)+composeDur,composedAt);
          }
          for(var ci1=0;ci1<copies.length;++ci1){
            var g=copies[ci1],owner=owners[ci1],bOff=ci1*keyCount;
            for(var kj1=0;kj1<keyCount;++kj1){var ck1=CLOUD_COUNTER_KEYS[kj1];owner[ck1]=(owner[ck1]||0)+(g[ck1]||0)-beforeFlat[bOff+kj1];}
            if(g.cloudPresentation){
              var oPres=owner.cloudPresentation||(owner.cloudPresentation=[]);
              oPres.length=g.cloudPresentation.length;
              for(var opi=0;opi<g.cloudPresentation.length;++opi){var gh=g.cloudPresentation[opi];oPres[opi]=gh?Object.assign(oPres[opi]||{},gh):gh;}
            }
            if(owner.contourCache&&g.contourCache){
              for(var cp=0;cp<owner.contourCache.length;++cp){var cc=owner.contourCache[cp],fc=g.contourCache[cp];if(cc&&fc&&cc.blur===fc.blur){cc.level=fc.level;cc.segments=fc.segments;}}
            }
          }
        }else{job.invalidated=true;s.cloudPaintObsolete=(s.cloudPaintObsolete||0)+1;}
        s.paintWorkMs=(s.paintWorkMs||0)+prepBusy+result.prepMs+nowMs()-finished;
      }).catch(function(error){
        job.invalidated=true;if(!s.disposed&&!error.cloudCancelled){s.cloudRenderError=String(error&&error.message||error);s.cloudRenderDisabled=true;}closeCloudPool(s);
      }).finally(function(){var cleanup=nowMs();releaseClouds(frozen);if(frozen._frozenSlot)frozen._frozenSlot._inFlight=false;s.paintWorkMs=(s.paintWorkMs||0)+nowMs()-cleanup;s.cloudPaintWallMs=(s.cloudPaintWallMs||0)+nowMs()-job.started;s.cloudPaintWallMaxMs=Math.max(s.cloudPaintWallMaxMs||0,nowMs()-job.started);cloudDeadlineSample(s,"jobWallMs",nowMs()-job.started);if(s.cloudPaint===job)s.cloudPaint=null;if(!s.disposed){if(job.invalidated)schedulePaint(s);else nextPaint(s);}});
    }
    s.dirtySnapshot=false;
    s.paintTicks=(s.paintTicks||0)+1;cadenceProbePaintTick(s);drawPaintViews(s,views);var syncDoneAt=nowMs(),syncPaintDur=syncDoneAt-time;s.paintWorkMs=(s.paintWorkMs||0)+syncPaintDur;if(nebulaPerfEnabled())recordNebulaPerfPaint(s,views.length,syncPaintDur,syncDoneAt);nextPaint(s);
  }
  function runNebulaPaintRafTick(s, time, requestedAt) {
    var enteredAt=nowMs(),previousRafAt=s.lastRafAt;mainOwnerRaf(s,enteredAt);cloudDeadlineSample(s,"rafCallbackDelayMs",enteredAt-time);cloudDeadlineSample(s,"rafRequestLeadMs",time-requestedAt);cloudDeadlineSample(s,"rafRequestToCallbackMs",enteredAt-requestedAt);if(s.lastRafAt!=null)cloudDeadlineSample(s,"rafIntervalMs",time-s.lastRafAt);
    if(s.disposed||document.hidden||isStackedCanvasHidden(s))return;
    s._inPaintRafTick = true;
    try {
      if(!s._paintFromSleep&&previousRafAt!=null){
        var rawDt=time-previousRafAt;
        recordNebulaVsyncSample(s, rawDt);
      }
      var wokeFromSleep=!!s._paintFromSleep;
      s._paintFromSleep=false;
      if(wokeFromSleep&&s.nextPaintAt!=null&&time>s.nextPaintAt+6)resetNebulaVsync(s);
      s.rafTicks=(s.rafTicks||0)+1;
      if(!s.rafTrace)s.rafTrace=new Float64Array(4096);
      s.rafTrace[(s.rafTicks-1)%s.rafTrace.length]=time;
      if(!s.rafIntervals)s.rafIntervals=new Uint32Array(33);
      if(s.lastRafAt!=null)++s.rafIntervals[Math.min(32,Math.max(0,Math.round(time-s.lastRafAt)))];
      s.lastRafAt=time;
      // Preserve display cadence through short bursts of late/early WebView
      // callbacks. Rebase after an actual callback gap exceeding a quarter second,
      // including a hidden or stopped display loop.
      // Render at most once per display callback, with no catch-up timer paints.
      var basePeriod=s.phaseOverlayPeriod||(isConcurrent60HzPacing(s)?DETAIL_POLL_PERIOD:PERIOD);
      if(isNebulaGraphGestureActive())basePeriod=Math.max(basePeriod,typeof UNFOCUSED_PERIOD==="number"?UNFOCUSED_PERIOD:1000/30);
      var stepPeriod=(typeof windowFocused==="boolean"&&!windowFocused)?Math.max(basePeriod,typeof UNFOCUSED_PERIOD==="number"?UNFOCUSED_PERIOD:1000/30):basePeriod;
      if(stepPeriod>PERIOD+0.5){
        var stepAllow=stepPeriod*0.45;
        var rebase=s.nextPaintAt==null||(previousRafAt!=null&&(time-previousRafAt>250||time<previousRafAt));
        if(rebase&&s.nextPaintAt!=null){s.cadenceRebases=(s.cadenceRebases||0)+1;s.cadenceDiscardedMs=(s.cadenceDiscardedMs||0)+time-s.nextPaintAt;}
        if(rebase)s.nextPaintAt=time;
        if(s.nextPaintAt>time+stepPeriod*1.5)s.nextPaintAt=time;
        if(time+stepAllow<s.nextPaintAt){s.cadenceSkips=(s.cadenceSkips||0)+1;schedulePaint(s);return;}
        if(s.cloudPaint){cloudDeadlineSample(s,"busyRafAgeMs",nowMs()-s.cloudPaint.started);nextPaint(s);return;}
        s.nextPaintAt+=Math.max(1,Math.floor((time-s.nextPaintAt)/stepPeriod)+1)*stepPeriod;
      }else{
        var obsPaintVsync=resolveNebulaVsyncMs(s);
        var obsPaintHz=obsPaintVsync>0?(1000/obsPaintVsync):0;
        if(obsPaintHz>144.5){
          var capPeriod=PERIOD,capAllow=capPeriod*0.45;
          if(s.nextPaintAt==null||(previousRafAt!=null&&(time-previousRafAt>250||time<previousRafAt)))s.nextPaintAt=time;
          if(s.nextPaintAt>time+capPeriod*1.5)s.nextPaintAt=time;
          if(time+capAllow<s.nextPaintAt){s.cadenceSkips=(s.cadenceSkips||0)+1;schedulePaint(s);return;}
          if(s.cloudPaint){cloudDeadlineSample(s,"busyRafAgeMs",nowMs()-s.cloudPaint.started);nextPaint(s);return;}
          s.nextPaintAt+=Math.max(1,Math.floor((time-s.nextPaintAt)/capPeriod)+1)*capPeriod;
        }else{
          if(s.cloudPaint){cloudDeadlineSample(s,"busyRafAgeMs",nowMs()-s.cloudPaint.started);nextPaint(s);return;}
          s.nextPaintAt=null;
        }
      }
      s.lastPaint=time;paint(s, 33.34);
    } finally {
      s._inPaintRafTick = false;
    }
  }
  function schedulePaint(s) {
    // paint checks visibility at the next callback. Do not force layout here
    // immediately after its DOM writes; invisible views terminate that callback.
    if(s.stalePaintTimer!=null&&typeof window.clearTimeout==="function"){window.clearTimeout(s.stalePaintTimer);s.stalePaintTimer=null;}
    if(s.disposed||s.raf!==null||s._hubPaintPending||document.hidden||isStackedCanvasHidden(s)||!s.views.size)return;
    var requestedAt=nowMs();
    var canSleep=typeof window.setTimeout==="function"&&typeof window.clearTimeout==="function";
    if(canSleep&&requestedAt>0&&s.lastRafAt!=null&&requestedAt-s.lastRafAt<=250&&s.nextPaintAt!=null){
      var vsync=resolveNebulaVsyncMs(s)||16.67,remPaint=s.nextPaintAt-requestedAt;
      if(remPaint>Math.max(5,vsync*1.35)&&remPaint<250){
        if(s.paintWakeTimer!=null)return;
        var margin=Math.max(4,Math.min(10,vsync*.75));
        s._paintFromSleep=true;
        s.paintWakeTimer=window.setTimeout(function(){s.paintWakeTimer=null;if(!s.disposed&&!document.hidden&&!isStackedCanvasHidden(s)&&s.views&&s.views.size)schedulePaint(s);},Math.max(1,Math.floor(remPaint-margin)));
        return;
      }
    }
    if(s.paintWakeTimer!=null&&canSleep){window.clearTimeout(s.paintWakeTimer);s.paintWakeTimer=null;}
    s._paintFromSleep = !s._inPaintRafTick;
    var hub = ensureNebulaHub(s);
    if (hub) {
      s._hubPaintPending = true;
      s._hubPaintRequestedAt = requestedAt;
      hub.requestTick(s._hubId);
      return;
    }
    s.raf=window.requestAnimationFrame(function(time){
      s.raf=null;
      runNebulaPaintRafTick(s, time, requestedAt);
    });
  }
  function displaySetting(key){return ["soloOutputIndex","detailGroups","detailsEnabled","contourSmoothing","outlineHidden","phaseMode","phaseNegativeMax","phasePositiveMin","phaseAllLinks","phaseColorStops","bandPassEnabled","bandPassLowHz","bandPassHighHz","bandPassLinked","bandPassLinkedLowHz","bandPassLinkedHighHz","preview"].includes(key);}
  function changeSettings(s,patch) {
    if(!live(s)||!s.helpers.settingsChanged)return;
    if(patch.formatPreference!==undefined&&(!Number.isInteger(patch.formatPreference)||patch.formatPreference<0))return;
    if(!Object.keys(patch).every(displaySetting)){clearEnergy(s);resetFetchPipeline(s);s.silentPacketStreak=0;s.emptyPollStreak=0;s._silentAudioBackoff=false;s.revision++;}
    // Optimistically apply pure display toggles & band-pass edits
    // so controls never bounce back while awaiting native state acknowledgement.
    var optimistic=false;
    if(patch.phaseMode!==undefined){
      var nextPhase=!!patch.phaseMode;
      if(s.config.phaseMode!==nextPhase){
        s._phasePendingUntil=nowMs()+1200;
        s._phaseExpectedValue=nextPhase;
      }
      s.config.phaseMode=nextPhase;optimistic=true;
    }
    if(patch.phaseAllLinks!==undefined){
      var nextPhaseLinks=!!patch.phaseAllLinks;
      if(s.config.phaseAllLinks!==nextPhaseLinks){
        s._phaseLinksPendingUntil=nowMs()+1200;
        s._phaseLinksExpectedValue=nextPhaseLinks;
      }
      s.config.phaseAllLinks=nextPhaseLinks;s.linkSignature=null;(s.details||[]).forEach(function(g){g.linkSignature=null;});optimistic=true;
    }
    if(patch.detailsEnabled!==undefined&&s.config.detailsEnabled!==!!patch.detailsEnabled){
      var prevDetail=!!s.config.detailsEnabled;
      if(!s._detailPendingUntil||nowMs()>=s._detailPendingUntil)s._detailPrevValue=prevDetail;
      s._detailPendingUntil=nowMs()+1200;
      s.config.detailsEnabled=!!patch.detailsEnabled;syncDetails(s);cleanupDetailModeSwitch(s,s.config.detailsEnabled);syncDetailOpenFlag();optimistic=true;
    }
    if(patch.bandPassEnabled!==undefined||patch.bandPassLowHz!==undefined||patch.bandPassHighHz!==undefined){
      var nextBpEnabled=patch.bandPassEnabled!==undefined?!!patch.bandPassEnabled:!!s.config.bandPassEnabled;
      var nextBp=normalizeBandPass(patch.bandPassLowHz!==undefined?patch.bandPassLowHz:s.config.bandPassLowHz,patch.bandPassHighHz!==undefined?patch.bandPassHighHz:s.config.bandPassHighHz);
      s.config.bandPassEnabled=nextBpEnabled;
      s.config.bandPassLowHz=nextBp.lowHz;
      s.config.bandPassHighHz=nextBp.highHz;
      s._bpPendingTarget={enabled:nextBpEnabled,lowHz:nextBp.lowHz,highHz:nextBp.highHz};
      s._bpPendingUntil=nowMs()+900;
      optimistic=true;
    }
    if(optimistic)s.views.forEach(function(v){syncControls(s,v);if(patch.detailsEnabled!==undefined||patch.phaseMode!==undefined||patch.phaseAllLinks!==undefined||patch.phaseColorStops!==undefined||patch.outlineHidden!==undefined||patch.contourSmoothing!==undefined)invalidateOverviewPlots(v);});
    if(patch.detailsEnabled!==undefined){viewerChanged(s,hasVisibleView(s,"poll"));wakeNativeSuspendedPoll(s);schedulePoll(s,0);}
    s.phaseOverlayPeriod=0;
    try{s.helpers.settingsChanged(s.captureNode,patch,s.context);}catch(_){s.message="Settings unavailable";}schedulePaint(s);
  }
  function historyTextTarget(target){return !!(target&&target.closest&&target.closest('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]),textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="searchbox"],[role="combobox"]'));}
  function activeHistoryOwner(){if(rampEditor&&(rampEditor.drag||rampEditor.colorDrag))return rampEditor;return null;}
  function historyShortcut(s,e){
    var key=String(e.key||"").toLowerCase();
    if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey||!!e.metaKey===!!e.ctrlKey||key!=="z"&&key!=="y"||key==="y"&&e.shiftKey||historyTextTarget(e.target)||historyTextTarget(document.activeElement))return false;
    e.preventDefault();
    var active=activeHistoryOwner();if(active&&active.state===s||e.repeat||!live(s)||!s.helpers.historyChanged)return true;
    // Undo can return an earlier own color (or the pre-ACK base). That reply
    // must become authoritative rather than be swallowed as an old own ACK.
    var ramp=rampEditor&&rampEditor.state===s?rampEditor:null,previous=ramp&&{base:ramp.base,pending:ramp.pending,owned:ramp.owned};
    if(ramp){ramp.base=null;ramp.pending=null;ramp.owned=new Set();}
    var accepted=false;try{accepted=s.helpers.historyChanged(s.captureNode,key==="y"||e.shiftKey,s.context)!==false;}catch(_){}
    if(accepted){s._phasePendingUntil=0;s._phaseExpectedValue=null;s._phaseLinksPendingUntil=0;s._phaseLinksExpectedValue=null;s._bpPendingUntil=0;s._bpPendingTarget=null;}
    if(!accepted&&ramp&&ramp===rampEditor){ramp.base=previous.base;ramp.pending=previous.pending;ramp.owned=previous.owned;}
    return true;
  }
  function captureActiveHistory(e){
    var d=activeHistoryOwner(),key=String(e.key||"").toLowerCase(),target=e.target;
    if(!d||!(e.metaKey||e.ctrlKey)||key!=="z"&&key!=="y"||historyTextTarget(target)||historyTextTarget(document.activeElement)||target!==document.body&&target!==document.documentElement&&!d.panel.contains(target))return;
    // WebKit may focus BODY during its range gesture. Only that live owned
    // gesture may keep a history key from reaching the Graph dispatcher.
    historyShortcut(d.state,e);e.stopImmediatePropagation();
  }
  function layoutAllowed(config,choice) {return choice.id==="unmapped"||choice.enabled&&choice.channels===config.channels;}
  function layoutLabel(id,label){if(id==="unmapped")return "roles unspecified";if(id==="stereo")return "Stereo";return String(label||id).replace(/^Chlora custom analysis /,"").replace("Stereo (explicit test)","Stereo").replace("Chlora monitor cube 9.1.6 (legacy)","9.1.6 (legacy)");}
  function soloGroup(s){return s.helpers.soloState?Number(s.helpers.soloState(s.captureNode)):-1;}
  function changeSolo(s,group){if(live(s)&&s.helpers.soloChanged)s.helpers.soloChanged(s.captureNode,group,s.context);}
  function speakerAngles(sp) {
    return {azimuth:Math.atan2(sp.x,sp.y)*180/Math.PI,elevation:Math.atan2(sp.z,Math.hypot(sp.x,sp.y))*180/Math.PI};
  }
  // macOS WebKit may skip buttons during native Tab traversal. Own every
  // plain Tab step inside these forms, including intermediate controls.
  function modalTabControls(panel) {
    return Array.from(panel.querySelectorAll("button,input,select,textarea,[tabindex]"))
      .filter(function(el){return !el.disabled&&el.tabIndex>=0&&!el.closest("[inert]")&&el.getClientRects().length;});
  }
  function stepModalTab(panel,e,from) {
    if(e.key!=="Tab"||e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return false;
    var controls=modalTabControls(panel);if(!controls.length)return false;
    var index=controls.indexOf(from||document.activeElement),step=e.shiftKey?-1:1;
    var next=index<0?(e.shiftKey?controls.length-1:0):(index+step+controls.length)%controls.length;
    e.preventDefault();controls[next].focus({preventScroll:true});return true;
  }
  function closeButtonMarkup() {
    return '<span class="chlora-close-space" aria-hidden="true">×</span><svg class="chlora-close-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  }
  function makeCloseButton(parent, ariaLabel) {
    var btn = item("button", "nebula-editor-close chlora-window-close", parent);
    btn.type = "button";
    btn.setAttribute("data-ui-action", "momentary");
    btn.setAttribute("aria-label", ariaLabel);
    btn.innerHTML = closeButtonMarkup();
    return btn;
  }
  var closingModals = new Set();
  function isModalReducedMotion() {
    return typeof window.HTMLElement !== "function" || !window.requestAnimationFrame || isReducedMotion();
  }
  function finishModalClose(d) {
    if (!d || d.removed) return;
    d.removed = true;
    if (d.closeTimer) { window.clearTimeout(d.closeTimer); d.closeTimer = 0; }
    if (d.closeAnimListener && d.overlay) {
      d.overlay.removeEventListener("animationend", d.closeAnimListener);
      d.closeAnimListener = null;
    }
    closingModals.delete(d);
    d.overlay.remove();
  }
  function flushClosingModals() {
    Array.from(closingModals).forEach(finishModalClose);
  }
  function revealModal(d, isActive) {
    if (isModalReducedMotion()) {
      d.overlay.classList.add("is-open");
    } else {
      d.openFrame = window.requestAnimationFrame(function () {
        d.openFrame = 0;
        if (!isActive() || d.removed) return;
        d.overlay.classList.add("is-open");
      });
    }
  }
  function dismissModal(d, immediate) {
    if (d.openFrame) { window.cancelAnimationFrame(d.openFrame); d.openFrame = 0; }
    d.panel.removeAttribute("role");
    d.panel.removeAttribute("aria-modal");
    d.overlay.setAttribute("aria-hidden", "true");
    d.overlay.inert = true;
    d.overlay.classList.remove("is-open");
    if (immediate === true || isModalReducedMotion()) {
      finishModalClose(d);
    } else {
      var isAngles = d.overlay.classList.contains("nebula-angles-overlay");
      d.overlay.classList.add("is-closing");
      closingModals.add(d);
      if (isAngles) {
        d.closeAnimListener = function (e) {
          if (e.target !== d.overlay) return;
          finishModalClose(d);
        };
        d.overlay.addEventListener("animationend", d.closeAnimListener);
      }
      d.closeTimer = window.setTimeout(function () { finishModalClose(d); }, isAngles ? 240 : 150);
    }
  }
  function formatSignedNumber(v){var n=Number(v);if(!Number.isFinite(n))return "";if(Math.abs(n)<1e-9)n=0;return String(n).replace(/^-(?=\d|\.)/,"\u2212");}
  function parseSignedNumber(raw){var s=String(raw==null?"":raw).trim().replace(/[\u2212−]/g,"-");if(!s||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))return NaN;return Number(s);}
  function closeLayoutEditor(immediate){if(!layoutEditor)return;var d=layoutEditor;layoutEditor=null;unlisten(d);dismissModal(d,immediate);if(d.previous&&d.previous.isConnected)d.previous.focus({preventScroll:true});}
  function openLayoutEditor(s,opener){
    if(!live(s)||!s.config.angleEditingSupported)return;
    closeLayoutEditor(true);closeRampEditor(true);flushClosingModals();
    var overlay=item("div","nebula-editor-overlay nebula-layout-overlay nebula-angles-overlay",document.body),panel=item("section","nebula-layout-editor nebula-angles-editor",overlay);
    panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Jelly speaker angles");
    var header=item("div","nebula-editor-header",panel);item("strong","",header,"Speaker angles");var close=makeCloseButton(header,"Close speaker angles");
    item("p","nebula-layout-note",panel,"Analysis only · 0° is front, negative is left. Audio routing stays unchanged.");
    var scroll=item("div","nebula-layout-scroll",panel),table=item("table","",scroll),thead=item("thead","",table),tr=item("tr","",thead);["Channel","Azimuth °","Elevation °"].forEach(function(label){item("th","",tr,label);});
    var body=item("tbody","",table),rows=[],signature=JSON.stringify(s.config.speakers);
    s.config.speakers.forEach(function(sp,i){var tr=item("tr","",body),name=item("th","",tr,String(i+1)+" · "+sp.name);name.setAttribute("scope","row");var angles=speakerAngles(sp),row={original:angles,dirty:false};
      ["azimuth","elevation"].forEach(function(key){var cell=item("td","",tr),input=item("input","",cell);input.type="text";input.inputMode="decimal";input.setAttribute("role","spinbutton");input.setAttribute("aria-valuemin",key==="azimuth"?"-180":"-90");input.setAttribute("aria-valuemax",key==="azimuth"?"180":"90");var rounded=Math.round(angles[key]*100)/100;if(Math.abs(rounded)<1e-6)rounded=0;row.original[key]=rounded;input.value=formatSignedNumber(rounded);input.setAttribute("aria-valuenow",String(rounded));input.setAttribute("aria-label",String(i+1)+" "+sp.name+" "+key);row[key]=input;});rows.push(row);
    });
    var status=item("p","nebula-layout-note nebula-layout-status",panel,"");status.setAttribute("role","status");
    var footer=item("div","nebula-layout-actions",panel),reset=item("button","",footer,"Reset layout"),cancel=item("button","",footer,"Cancel"),apply=item("button","nebula-angles-apply",footer,"Apply angles");
    [reset,cancel,apply].forEach(function(b){b.type="button";b.setAttribute("data-ui-action","momentary");});reset.disabled=!s.config.resetMapping;
    var d=layoutEditor={state:s,overlay:overlay,panel:panel,listeners:[],previous:opener||document.activeElement,openFrame:0,closeTimer:0,closeAnimListener:null,removed:false};
    alignModalOverlay(overlay);copyColours(d,"open-angles");
    rows.forEach(function(row){["azimuth","elevation"].forEach(function(key){var input=row[key],original=input.value,low=key==="azimuth"?-180:-90,high=-low,drag=null;
      listen(d,input,"pointerdown",function(e){
        if(e.button!==0)return;
        input.dataset.pointerFocus="1";
        var cur=parseSignedNumber(input.value);if(!Number.isFinite(cur))cur=row.original[key];
        drag={pointerId:e.pointerId,startY:e.clientY,startVal:cur,moved:false};
      });
      listen(d,input,"pointermove",function(e){
        if(!drag||e.pointerId!==drag.pointerId)return;
        var dy=drag.startY-e.clientY;
        if(!drag.moved){
          if(Math.abs(dy)<4)return;
          drag.moved=true;delete input.dataset.freshFocus;
          try{input.setPointerCapture(e.pointerId);}catch(_){}
        }
        e.preventDefault();
        var step=e.shiftKey?0.1:1,next=Math.max(low,Math.min(high,Math.round((drag.startVal+dy*step)*100)/100));
        if(Math.abs(next)<1e-6)next=0;
        row.dirty=true;input._numericRejected=false;input.removeAttribute("aria-invalid");text(status,"");
        input.value=formatSignedNumber(next);input.setAttribute("aria-valuenow",String(next));
      });
      function endDrag(e){
        if(!drag||(e&&e.pointerId!==drag.pointerId))return;
        var wasMoved=drag.moved;drag=null;
        if(wasMoved){try{if(e&&input.hasPointerCapture&&input.hasPointerCapture(e.pointerId))input.releasePointerCapture(e.pointerId);}catch(_){}input.blur();}
      }
      listen(d,input,"pointerup",endDrag);listen(d,input,"pointercancel",endDrag);
      listen(d,input,"focus",function(){original=input.value;input.dataset.freshFocus="1";try{input.select();}catch(_){}input.scrollLeft=0;});
      listen(d,input,"mouseup",function(e){if(input.dataset.freshFocus==="1"){e.preventDefault();try{input.select();}catch(_){}input.scrollLeft=0;}});
      listen(d,input,"input",function(){delete input.dataset.freshFocus;row.dirty=true;input._numericRejected=false;input.removeAttribute("aria-invalid");text(status,"");});
      function restore(){if(!validContext())return;var value=parseSignedNumber(input.value);
        if(Number.isFinite(value)&&value>=low&&value<=high){input.value=formatSignedNumber(value);input.setAttribute("aria-valuenow",String(value));return;}
        input.value=original;input._numericRejected=true;
      }
      listen(d,input,"change",restore);
      listen(d,input,"blur",function(){delete input.dataset.freshFocus;delete input.dataset.pointerFocus;restore();});
      listen(d,input,"keydown",function(e){
        if(e.key==="ArrowLeft"||e.key==="ArrowRight"||e.key==="Home"||e.key==="End"){delete input.dataset.freshFocus;return;}
        if(e.key==="Enter"){delete input.dataset.freshFocus;restore();return;}
        if((e.key==="ArrowUp"||e.key==="ArrowDown")&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
          e.preventDefault();delete input.dataset.freshFocus;
          var cur=parseSignedNumber(input.value);if(!Number.isFinite(cur))cur=row.original[key];
          var step=e.shiftKey?0.1:1,next=Math.max(low,Math.min(high,Math.round((cur+(e.key==="ArrowUp"?step:-step))*100)/100));
          if(Math.abs(next)<1e-6)next=0;row.dirty=true;input._numericRejected=false;input.removeAttribute("aria-invalid");text(status,"");input.value=formatSignedNumber(next);input.setAttribute("aria-valuenow",String(next));
          return;
        }
        if(input.dataset.freshFocus==="1"&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&(e.key.length===1||e.key==="Backspace"||e.key==="Delete")){
          if(input.selectionStart===input.selectionEnd){try{input.setSelectionRange(0,input.value.length);}catch(_){}}
          delete input.dataset.freshFocus;
        }
      });
    });});
    function validContext(){if(!live(s)||signature!==JSON.stringify(s.config.speakers)){text(status,"Layout changed. Close and reopen these controls.");close.focus({preventScroll:true});return false;}return true;}
    listen(d,apply,"click",function(){if(!validContext())return;
      var rejected=null;rows.forEach(function(row){[row.azimuth,row.elevation].forEach(function(input){if(input._numericRejected){if(!rejected)rejected=input;input._numericRejected=false;}});});if(rejected){text(status,"Azimuth must be −180° to 180°; elevation −90° to 90°.");attribute(rejected,"aria-invalid","true");rejected.focus({preventScroll:true});return;}
      var patch=[],changed=false;
      for(var i=0;i<rows.length;++i){var row=rows[i];if(!row.dirty){patch.push(null);continue;}
        var a=parseSignedNumber(row.azimuth.value),e=parseSignedNumber(row.elevation.value);
        if(!Number.isFinite(a)||!Number.isFinite(e)||a< -180||a>180||e< -90||e>90){text(status,"Azimuth must be −180° to 180°; elevation −90° to 90°.");var invalid=!Number.isFinite(a)||a< -180||a>180?row.azimuth:row.elevation;attribute(invalid,"aria-invalid","true");invalid.focus();return;}
        if(a===row.original.azimuth&&e===row.original.elevation){patch.push(null);continue;}
        patch.push({azimuth:a,elevation:e});changed=true;
      }
      if(changed)changeSettings(s,{speakerAngles:patch});closeLayoutEditor();
    });
    listen(d,reset,"click",function(){if(!reset.disabled&&validContext()){changeSettings(s,{mapping:s.config.resetMapping});closeLayoutEditor();}});
    listen(d,close,"click",closeLayoutEditor);listen(d,cancel,"click",closeLayoutEditor);
    listen(d,overlay,"pointerdown",function(e){if(e.target===overlay&&e.button===0)closeLayoutEditor();});
    ["pointerdown","click","dblclick","wheel"].forEach(function(name){listen(d,panel,name,function(e){e.stopPropagation();});});
    listen(d,panel,"keydown",function(e){e.stopPropagation();if(e.key==="Escape"&&!e.isComposing&&e.keyCode!==229){e.preventDefault();closeLayoutEditor();}else stepModalTab(panel,e);});
    rows[0].azimuth.focus({preventScroll:true});
    revealModal(d,function(){return layoutEditor===d;});
  }
  function closeRampEditor(immediate){if(!rampEditor)return;var d=rampEditor;if(d.cancelStopDrag)d.cancelStopDrag();if(d.cancelColorDrag)d.cancelColorDrag();rampEditor=null;unlisten(d.handlesOwner);unlisten(d);dismissModal(d,immediate);if(d.previous&&d.previous.isConnected)d.previous.focus({preventScroll:true});}
  function openRampEditor(s,opener){
    if(!live(s)||!s.config.phaseColorStops)return false;closeRampEditor(true);closeLayoutEditor(true);flushClosingModals();
    var overlay=item("div","nebula-editor-overlay nebula-layout-overlay",document.body),panel=item("section","nebula-layout-editor nebula-ramp-editor",overlay);panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Phase color ramp");
    var rampBandId=s&&s.bandId?String(s.bandId):"";
    var rampNodeKey=s&&s.nodeKey!=null?String(s.nodeKey):"";
    overlay.dataset.nebulaRampBandId=rampBandId;
    overlay.dataset.nebulaRampNodeKey=rampNodeKey;
    panel.dataset.nebulaRampBandId=rampBandId;
    panel.dataset.nebulaRampNodeKey=rampNodeKey;
    var header=item("div","nebula-editor-header",panel);item("strong","",header,"Phase colors");var close=makeCloseButton(header,"Close Phase colors");
    item("p","nebula-layout-note",panel,"−1 opposed · 0 no net agreement · +1 aligned. In-band channel-pair correlation, not an angle.");
    var band=item("div","nebula-ramp-band",panel);band.setAttribute("aria-label","Phase color stops");var scale=item("div","nebula-ramp-scale",panel);["−1","0","+1"].forEach(function(label){item("span","",scale,label);});
    var fields=item("div","nebula-ramp-fields",panel),label=item("label","",fields,"Coefficient "),value=item("input","",label);value.type="text";value.inputMode="decimal";value.setAttribute("role","spinbutton");value.setAttribute("aria-valuemin","-1");value.setAttribute("aria-valuemax","1");value.setAttribute("data-phase-value","");value.setAttribute("aria-label","Selected Phase coefficient");
    var colorLabel=item("label","",fields,"Color "),color=item("span","nebula-phase-color-preview",colorLabel);color.setAttribute("data-phase-color-preview","");color.setAttribute("role","img");var hex=item("input","",colorLabel);hex.type="text";hex.maxLength=7;hex.spellcheck=false;hex.setAttribute("data-phase-hex","");hex.setAttribute("aria-label","Selected Phase hex color");
    var rgbPanel=item("div","nebula-phase-rgb",panel),rgb=["red","green","blue"].map(function(name,index){
      var row=item("label","nebula-phase-rgb-row",rgbPanel);item("span","",row,name[0].toUpperCase());
      var range=item("input","",row);range.type="range";range.min="0";range.max="255";range.step="1";range.setAttribute("aria-label","Selected Phase "+name);range.setAttribute("data-phase-rgb-range",name);
      var byte=item("input","",row);byte.type="number";byte.min="0";byte.max="255";byte.step="1";byte.setAttribute("aria-label","Selected Phase "+name+" byte");byte.setAttribute("data-phase-rgb-byte",name);
      return {range:range,byte:byte,index:index};
    });
    var message=item("p","nebula-layout-note",panel,"");message.setAttribute("role","status");var actions=item("div","nebula-layout-actions",panel),reset=item("button","",actions,"Reset colors"),add=item("button","",actions,"Add stop"),remove=item("button","",actions,"Remove stop");[[reset,"reset"],[add,"add"],[remove,"remove"]].forEach(function(row){row[0].type="button";row[0].setAttribute("data-ui-action","momentary");row[0].setAttribute("data-phase-"+row[1],"");});
    item("p","nebula-layout-note",panel,"Drag a stop or enter a value. Colors blend continuously between stops. Changes are saved with this project.");
    var d=rampEditor={state:s,overlay:overlay,panel:panel,listeners:[],handlesOwner:{listeners:[]},previous:opener||document.activeElement,draft:phaseStops(s.config.phaseColorStops),selected:0,base:JSON.stringify(s.config.phaseColorStops),pending:null,owned:new Set(),drag:null,colorDrag:null,openFrame:0,closeTimer:0,removed:false};d.selected=neutralPhaseStop(d.draft);
    alignModalOverlay(overlay);copyColours(d,"open-phase");
    function syncNative(){var signature=JSON.stringify(s.config.phaseColorStops);if(signature===d.base)return;if(d.owned.has(signature)){d.base=signature;d.owned.delete(signature);if(signature===d.pending){d.pending=null;d.owned.clear();}return;}if(!s.config.phaseColorStops)return;
      // An external baseline retires pending ownership, including older values
      // whose acknowledgements were skipped by the native state stream.
      d.pending=null;d.owned.clear();
      if(d.drag||d.colorDrag){(d.drag||d.colorDrag).invalid=true;text(message,"Phase settings changed during the drag.");return;}
      d.draft=phaseStops(s.config.phaseColorStops);d.base=signature;d.pending=null;d.selected=Math.min(d.selected,d.draft.length-1);rebuild(false);
    }
    d.sync=syncNative;
    function insidePanel(el){for(;el;el=el.parentElement)if(el===panel)return true;return false;}
    function retainFocus(owned){if(owned&&(!insidePanel(document.activeElement)||document.activeElement.disabled))(value.disabled?hex:value).focus({preventScroll:true});}
    function validContext(){syncNative();if(!live(s)||!s.config.phaseColorStops||d.drag&&d.drag.invalid||d.colorDrag&&d.colorDrag.invalid){text(message,"Phase settings or source changed. Close and reopen these controls.");return false;}return true;}
    function colorBytes(code){return [1,3,5].map(function(offset){return parseInt(code.slice(offset,offset+2),16);});}
    function updateFields(force){var owned=insidePanel(document.activeElement),row=d.draft[d.selected],bytes=colorBytes(row.color);if(force||document.activeElement!==value){assign(value,"value",formatSignedNumber(row.value));attribute(value,"aria-valuenow",String(row.value));}if(force||document.activeElement!==hex)assign(hex,"value",row.color);color.style.setProperty("background",row.color);attribute(color,"aria-label","Selected Phase color "+row.color);if(force)attribute(hex,"aria-invalid","false");
      rgb.forEach(function(channel){var i=channel.index;
        if(force||document.activeElement!==channel.range)assign(channel.range,"value",String(bytes[i]));if(force||document.activeElement!==channel.byte)assign(channel.byte,"value",String(bytes[i]));if(force)attribute(channel.byte,"aria-invalid","false");
        var low=bytes.slice(),high=bytes.slice();low[i]=0;high[i]=255;channel.range.style.setProperty("--phase-rgb-track","linear-gradient(to right,rgb("+low.join(",")+"),rgb("+high.join(",")+"))");
      });
      assign(value,"disabled",d.selected===0||d.selected===d.draft.length-1);assign(remove,"disabled",value.disabled);assign(add,"disabled",d.draft.length>=9);band.style.setProperty("background",phaseGradient(d.draft));
      Array.from(band.querySelectorAll("button")).forEach(function(button,i){var stop=d.draft[i];button.style.setProperty("left",((stop.value+1)*50)+"%");button.style.setProperty("--phase-stop-color",stop.color);attribute(button,"aria-pressed",String(i===d.selected));attribute(button,"aria-label","Phase stop "+String(stop.value)+" "+stop.color);});retainFocus(owned);}
    function commit(){if(!validContext()||!phaseStops(d.draft))return false;var signature=JSON.stringify(d.draft);if(signature!==d.pending&&(d.pending!==null||signature!==d.base)){d.pending=signature;d.owned.add(signature);changeSettings(s,{phaseColorStops:phaseStops(d.draft)});}text(message,"");return true;}
    function changePosition(number){if(d.selected===0||d.selected===d.draft.length-1||!Number.isFinite(number)||number<=d.draft[d.selected-1].value||number>=d.draft[d.selected+1].value){text(message,"Keep the coefficient strictly between its neighboring stops.");return false;}d.draft[d.selected].value=number;return true;}
    function cancelStopDrag(){
      var drag=d.drag;if(!drag)return;
      d.drag=null;
      if(drag.release){
        document.removeEventListener("pointerup",drag.release);
        document.removeEventListener("pointercancel",drag.release);
        window.removeEventListener("blur",drag.release);
        drag.release=null;
      }
      try{if(drag.button)drag.button.releasePointerCapture(drag.id);}catch(_){}
      if(drag.invalid)syncNative();
      else if(typeof drag.index==="number"&&d.draft[drag.index])d.draft[drag.index].value=drag.original;
      if(rampEditor===d)updateFields(true);
    }
    d.cancelStopDrag=cancelStopDrag;
    function bindStopDragRelease(drag){
      function end(ev){
        if(ev&&ev.type!=="blur"&&ev.pointerId!=null&&ev.pointerId!==drag.id)return;
        document.removeEventListener("pointerup",end);
        document.removeEventListener("pointercancel",end);
        window.removeEventListener("blur",end);
        drag.release=null;
        if(d.drag===drag)cancelStopDrag();
      }
      drag.release=end;
      document.addEventListener("pointerup",end);
      document.addEventListener("pointercancel",end);
      window.addEventListener("blur",end);
    }
    function rebuild(force){var owned=insidePanel(document.activeElement);if(d.drag)cancelStopDrag();unlisten(d.handlesOwner);band.textContent="";d.draft.forEach(function(row,i){var button=item("button","nebula-ramp-stop",band);button.type="button";button.setAttribute("data-phase-stop",String(i));
      listen(d.handlesOwner,button,"click",function(){d.selected=i;updateFields(true);});
      listen(d.handlesOwner,button,"keydown",function(e){if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;e.preventDefault();if(e.repeat||e.isComposing||!validContext())return;d.selected=i;if(changePosition(d.draft[i].value+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?.001:.01))){updateFields(true);commit();}});
      listen(d.handlesOwner,button,"pointerdown",function(e){
        if(e.button!==0||!validContext())return;
        e.preventDefault();
        d.selected=i;
        updateFields(true);
        if(i===0||i===d.draft.length-1)return;
        if(d.drag)cancelStopDrag();
        var drag={id:e.pointerId,original:d.draft[i].value,index:i,button:button};
        var captured=false;
        try{
          button.setPointerCapture(e.pointerId);
          captured=typeof button.hasPointerCapture!=="function"||button.hasPointerCapture(e.pointerId);
        }catch(_){captured=false;}
        if(!captured){
          try{button.releasePointerCapture(e.pointerId);}catch(_){}
          d.drag=drag;
          bindStopDragRelease(drag);
          return;
        }
        d.drag=drag;
      });
      listen(d.handlesOwner,button,"pointermove",function(e){
        if(!d.drag||d.drag.id!==e.pointerId)return;
        if(e.pointerType==="mouse"&&!(e.buttons&1)){cancelStopDrag();return;}
        var rect=band.getBoundingClientRect();
        if(rect.width&&changePosition((e.clientX-rect.left)/rect.width*2-1))updateFields(true);
      });
      listen(d.handlesOwner,button,"pointerup",function(e){if(!d.drag||d.drag.id!==e.pointerId)return;var invalid=d.drag.invalid;if(d.drag.release){document.removeEventListener("pointerup",d.drag.release);document.removeEventListener("pointercancel",d.drag.release);window.removeEventListener("blur",d.drag.release);d.drag.release=null;}d.drag=null;try{button.releasePointerCapture(e.pointerId);}catch(_){}if(invalid){syncNative();return;}commit();});
      listen(d.handlesOwner,button,"pointercancel",function(e){if(!d.drag||d.drag.id!==e.pointerId)return;cancelStopDrag();});
      listen(d.handlesOwner,button,"lostpointercapture",function(e){if(!d.drag||(e.pointerId!=null&&d.drag.id!==e.pointerId))return;cancelStopDrag();});
    });updateFields(force!==false);retainFocus(owned);}
    listen(d,value,"change",function(){if(!validContext())return;var parsed=parseSignedNumber(value.value);if(Number.isFinite(parsed)&&changePosition(parsed)){updateFields(false);commit();}else updateFields(true);});listen(d,value,"blur",function(){syncNative();updateFields(true);});listen(d,value,"keydown",function(e){if((e.key!=="ArrowUp"&&e.key!=="ArrowDown")||e.ctrlKey||e.metaKey||e.altKey||value.disabled)return;e.preventDefault();if(!validContext())return;var cur=parseSignedNumber(value.value);if(!Number.isFinite(cur))cur=d.draft[d.selected].value;var step=e.shiftKey?.001:.01,next=Math.round((cur+(e.key==="ArrowUp"?step:-step))*1000)/1000;if(changePosition(next)){updateFields(true);commit();}});
    function changeColor(textValue){if(!validContext())return;if(!/^#[0-9a-f]{6}$/i.test(textValue)){attribute(hex,"aria-invalid","true");text(message,"Enter an opaque color as #RRGGBB.");return;}attribute(hex,"aria-invalid","false");d.draft[d.selected].color=textValue.toUpperCase();updateFields(false);commit();}
    listen(d,hex,"change",function(){changeColor(hex.value);});listen(d,hex,"blur",function(){syncNative();updateFields(true);});
    var cancelledRange=null;
    function cancelColorDrag(){var drag=d.colorDrag;if(!drag)return;d.colorDrag=null;cancelledRange=drag.range;
      if(drag.invalid)syncNative();else if(d.draft[drag.selected])d.draft[drag.selected].color=drag.original;
      updateFields(true);try{drag.range.releasePointerCapture(drag.id);}catch(_){}
    }
    d.cancelColorDrag=cancelColorDrag;
    function changeByte(channel,control,commitChange){if(!validContext())return false;var byte=Number(control.value);
      if(control.value.trim()===""||!Number.isInteger(byte)||byte<0||byte>255){attribute(control,"aria-invalid","true");text(message,"RGB values must be whole numbers from 0 to 255.");updateFields(true);return false;}
      attribute(control,"aria-invalid","false");var bytes=colorBytes(d.draft[d.selected].color);bytes[channel.index]=byte;d.draft[d.selected].color="#"+bytes.map(function(v){return v.toString(16).padStart(2,"0");}).join("").toUpperCase();updateFields(false);if(commitChange)commit();return true;
    }
    rgb.forEach(function(channel){var range=channel.range;
      listen(d,channel.byte,"change",function(){changeByte(channel,channel.byte,true);});listen(d,channel.byte,"blur",function(){syncNative();updateFields(true);});
      // The real range owns thumb capture. Explicit DOM capture would steal
      // WebKit's native drag after its first input; only observe the gesture.
      listen(d,range,"pointerdown",function(e){if(e.button!==0||d.colorDrag||!validContext()){e.preventDefault();return;}cancelledRange=null;d.colorDrag={id:e.pointerId,range:range,selected:d.selected,original:d.draft[d.selected].color};});
      listen(d,range,"input",function(){if(cancelledRange===range){updateFields(true);return;}changeByte(channel,range,false);});
      listen(d,range,"change",function(){if(cancelledRange===range){updateFields(true);return;}if(!d.colorDrag)changeByte(channel,range,true);});
      listen(d,range,"keydown",function(e){
        // History and unrelated keys are not a fresh range adjustment. Keep
        // rejecting late native events from an already cancelled gesture.
        if(!e.defaultPrevented&&!e.isComposing&&e.keyCode!==229&&!e.metaKey&&!e.ctrlKey&&!e.altKey
            &&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"].includes(e.key))cancelledRange=null;
      });
      listen(d,range,"pointerup",function(e){if(!d.colorDrag||d.colorDrag.id!==e.pointerId||d.colorDrag.range!==range)return;var drag=d.colorDrag;d.colorDrag=null;
        if(drag.invalid){syncNative();updateFields(true);}else if(validContext())commit();else{d.draft[drag.selected].color=drag.original;updateFields(true);}
        try{range.releasePointerCapture(e.pointerId);}catch(_){}
        range.focus({preventScroll:true});
      });
      // A range may blur to body as WebKit begins its native thumb drag.
      // Cancel on real gesture/capture loss or window blur instead.
      ["pointercancel","lostpointercapture"].forEach(function(name){listen(d,range,name,function(){if(d.colorDrag&&d.colorDrag.range===range)cancelColorDrag();});});
    });
    listen(d,window,"blur",function(){cancelColorDrag();cancelStopDrag();});
    // WebKit can blur a mouse-operated range to body while its native thumb
    // gesture remains active. Only that owned gesture may capture Escape.
    listen(d,document,"keydown",function(e){if(!d.colorDrag||e.isComposing||e.keyCode===229)return;
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();closeRampEditor();}
      else if(e.key==="Tab"&&!e.defaultPrevented&&e.keyCode!==229&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
        var range=d.colorDrag.range;cancelColorDrag();
        if(stepModalTab(panel,e,range))e.stopImmediatePropagation();
      }
    },true);
    listen(d,add,"click",function(){if(!validContext()||d.draft.length>=9)return;var i=Math.min(d.selected,d.draft.length-2),a=d.draft[i].value,b=d.draft[i+1].value,mid=a+(b-a)*.5;if(!(mid>a&&mid<b)){text(message,"No representable coefficient between these stops.");return;}var colorValue=phaseColour(d.draft,mid);d.draft.splice(i+1,0,{value:mid,color:colorValue});d.selected=i+1;rebuild();commit();});
    listen(d,remove,"click",function(){if(!validContext()||d.selected===0||d.selected===d.draft.length-1)return;d.draft.splice(d.selected,1);d.selected=Math.min(d.selected,d.draft.length-2);rebuild();commit();});
    listen(d,reset,"click",function(){if(!validContext())return;d.draft=factoryPhaseStops();d.selected=neutralPhaseStop(d.draft);rebuild();commit();});listen(d,close,"click",closeRampEditor);
    ["pointerdown","click","dblclick","wheel"].forEach(function(name){listen(d,panel,name,function(e){e.stopPropagation();});});
    listen(d,panel,"keydown",function(e){e.stopPropagation();if(historyShortcut(s,e))return;if(e.key==="Escape"&&!e.isComposing&&e.keyCode!==229){e.preventDefault();closeRampEditor();}else stepModalTab(panel,e);});
    rebuild();(value.disabled?hex:value).focus({preventScroll:true});
    revealModal(d,function(){return rampEditor===d;});
    return true;
  }
  function syncControls(s,v) {
    var neb=s.node&&s.node.nebula||{};
    var inferredFormat=neb.inferredFormatName||s.config.inferredFormatName||"";
    var soloIdx=soloGroup(s);
    var detailOn=!!(s.config.detailsEnabled&&v.detailSection);
    var detailLengths="";
    if(v.detailViews&&v.detailViews.length){
      for(var di=0;di<v.detailViews.length;++di){
        if(di)detailLengths+=",";
        detailLengths+=s.config.detailGroups&&s.config.detailGroups[di]?s.config.detailGroups[di].members.length:0;
      }
    }
    var sig=
      (detailOn?"1":"0")+"|"+
      (s.config.soloOutputIndex<0?"0":"1")+"|"+soloIdx+"|"+detailLengths+"|"+
      inferredFormat+"|"+(s.config.connectedChannels==null?"":s.config.connectedChannels)+"|"+(s.config.channels||0)+"|"+(s.config.name||"")+"|"+
      (s.config.inputDescription||"")+"|"+(s.config.inputStatus||"")+"|"+(s.config.provenance||"")+"|"+
      (s.config.savedSpeakersAvailable&&!s.config.savedGeometryApplicable?"1":"0")+"|"+
      (s.config.angleEditingSupported?"1":"0")+"|"+
      (s.config.autoscale?"1":"0")+"|"+(s.config.outlineHidden?"1":"0")+"|"+
      String(s.config.contourSmoothing)+"|"+
      (s.config.phaseMode?"1":"0")+"|"+(s.config.phaseAllLinks?"1":"0")+"|"+
      (s.config.bandPassEnabled?"1":"0")+"|"+String(s.config.bandPassLowHz)+"|"+String(s.config.bandPassHighHz)+"|"+
      (s.config.bandPassLinked?"1":"0")+"|"+String(s.config.bandPassLinkedLowHz)+"|"+String(s.config.bandPassLinkedHighHz)+"|"+
      (v.inline?"1":"0");
    if(v._lastControlsSig===sig)return;
    v._lastControlsSig=sig;
    if(v.plotsSection)assign(v.plotsSection,"hidden",detailOn);
    if(v.analysisSection)assign(v.analysisSection,"hidden",!detailOn);
    if(v.detailSection)assign(v.detailSection,"hidden",!detailOn);
    attribute(v.root,"data-nebula-details-open",String(detailOn));
    if(v.expand){attribute(v.expand,"aria-pressed",String(detailOn));attribute(v.expand,"aria-expanded",String(detailOn));}
    (v.detailViews||[]).forEach(function(view,i){if(view.solo){assign(view.solo,"disabled",s.config.soloOutputIndex<0||!s.config.detailGroups[i]||!s.config.detailGroups[i].members.length);
      attribute(view.solo,"aria-pressed",String(soloIdx===i));attribute(view.solo,"aria-description",view.solo.disabled?"Connect this Jelly directly to a Monitor Bus to solo its listening channels":"Solo these listening channels; click again to restore monitoring");}});
    var formatText=inferredFormat||(s.config.connectedChannels?(s.config.channels+' ch · '+(s.config.name||'roles unspecified')):'Connect an input');
    if(v.input){
      text(v.input,formatText);
      attribute(v.input,"aria-label","Channel format");
      attribute(v.input,"aria-description",[s.config.inputDescription,s.config.inputStatus,s.config.provenance,s.config.savedSpeakersAvailable&&!s.config.savedGeometryApplicable?"Saved angle calibration retained; not applicable to this input":""].filter(Boolean).join(" · "));
    }
    if(v.angles){assign(v.angles,"disabled",!s.config.angleEditingSupported);attribute(v.angles,"aria-label","Edit Jelly speaker angles");attribute(v.angles,"aria-description",s.config.angleEditingSupported?"Calibrate analysis directions; connection roles and audio stay unchanged":"Connect an input with explicit speaker roles to calibrate directions");}
    if(v.auto)assign(v.auto,"checked",!!s.config.autoscale);if(v.outline)assign(v.outline,"checked",!s.config.outlineHidden);syncChoice(v.smooth,String(s.config.contourSmoothing));var customSmooth=!SMOOTH_CHOICES.some(function(row){return Number(row[0])===s.config.contourSmoothing;});if(v.smoothCustom){assign(v.smoothCustom,"hidden",!customSmooth);text(v.smoothCustom,"Custom "+String(Math.round(s.config.contourSmoothing*1000)/1000));}
    if(v.phaseWrap)assign(v.phaseWrap,"hidden",!detailOn);
    if(v.phaseMode)assign(v.phaseMode,"checked",!!s.config.phaseMode);
    var linksActive=!!(detailOn&&s.config.phaseMode);
    if(v.linksWrap){
      assign(v.linksWrap,"hidden",!detailOn);
      attribute(v.linksWrap,"data-nebula-links-visible",String(linksActive));
      if(linksActive){if(v.linksWrap.getAttribute("aria-hidden")!==null)v.linksWrap.removeAttribute("aria-hidden");}
      else attribute(v.linksWrap,"aria-hidden","true");
    }
    if(v.smooth&&v.smooth.parentElement)assign(v.smooth.parentElement,"hidden",false);
    if(v.phase)assign(v.phase,"hidden",false);
    if(v.links)syncChoice(v.links,s.config.phaseAllLinks?"all":"adjacent",!linksActive);
    syncBandPassControl(s,v);
    attribute(v.root,"data-nebula-mode",linksActive?"phase":"cloud");
    if(window.ChloraCheckboxUI)window.ChloraCheckboxUI.sync();
  }
  function syncBandPassControl(s,v) {
    if(!v||!v.bandpassWrap)return;
    var enabled=!!s.config.bandPassEnabled;
    var linkedActive=!enabled&&!!s.config.bandPassLinked;
    var norm=normalizeBandPass(s.config.bandPassLowHz,s.config.bandPassHighHz);
    var linkedNorm=linkedActive?normalizeBandPass(s.config.bandPassLinkedLowHz,s.config.bandPassLinkedHighHz):norm;
    var displayNorm=linkedActive?linkedNorm:norm;
    var loPct=(hzToBpFrac(displayNorm.lowHz)*100).toFixed(3)+"%";
    var hiPct=(hzToBpFrac(displayNorm.highHz)*100).toFixed(3)+"%";
    attribute(v.bandpassWrap,"data-bp-enabled",String(enabled));
    attribute(v.bandpassWrap,"data-bp-linked",String(linkedActive));
    if(v.bandpassWrap.style&&v.bandpassWrap.style.setProperty){
      v.bandpassWrap.style.setProperty("--bp-low",loPct);
      v.bandpassWrap.style.setProperty("--bp-high",hiPct);
    }
    if(v.bpToggle)attribute(v.bpToggle,"aria-pressed",String(enabled));
    if(v.bpReadout)text(v.bpReadout,enabled?formatBpReadout(true,norm.lowHz,norm.highHz):(linkedActive?"Link "+formatBpReadout(true,linkedNorm.lowHz,linkedNorm.highHz):formatBpReadout(false,norm.lowHz,norm.highHz)));
    if(v.bpTrack)attribute(v.bpTrack,"aria-valuetext",enabled?formatBpReadout(true,norm.lowHz,norm.highHz):(linkedActive?"Linked "+formatBpReadout(true,linkedNorm.lowHz,linkedNorm.highHz):"Off (Full 20 Hz to 22.05 kHz)"));
  }
  function bpDragActive(s) {
    var active=false;
    if(s&&s.views)s.views.forEach(function(v){if(v&&v._bpDragActive)active=true;});
    return active;
  }
  function bindBandPassControl(s,v) {
    if(!v||!v.bandpassWrap)return;
    var wrap=v.bandpassWrap,toggle=v.bpToggle,track=v.bpTrack;
    var barEl=track?track.querySelector(".nebula-bp-bar")||track:null;
    var drag=null,throttleTimer=null,lastEmitMs=0,pendingPatch=null,dragKeyHandler=null,dragBlurHandler=null,dragResizeHandler=null,dragViewportHandler=null,dragVisibilityHandler=null;
    v._invalidateBpBox=function(){if(drag)drag.box=null;};
    function detachBpDragWindow(){
      if(dragKeyHandler&&typeof window.removeEventListener==="function"){window.removeEventListener("keydown",dragKeyHandler,true);dragKeyHandler=null;}
      if(dragBlurHandler&&typeof window.removeEventListener==="function"){window.removeEventListener("blur",dragBlurHandler);dragBlurHandler=null;}
      if(dragResizeHandler&&typeof window.removeEventListener==="function"){window.removeEventListener("resize",dragResizeHandler);dragResizeHandler=null;}
      if(dragViewportHandler&&typeof window.removeEventListener==="function"){
        window.removeEventListener("scroll",dragViewportHandler,true);
        window.removeEventListener("wheel",dragViewportHandler,true);
        dragViewportHandler=null;
      }
      if(dragVisibilityHandler&&typeof document!=="undefined"&&typeof document.removeEventListener==="function"){
        document.removeEventListener("visibilitychange",dragVisibilityHandler);
        dragVisibilityHandler=null;
      }
    }
    function clearThrottle(){
      if(throttleTimer!=null&&typeof window.clearTimeout==="function")window.clearTimeout(throttleTimer);
      throttleTimer=null;pendingPatch=null;
    }
    v._clearBpTimers=function(){clearThrottle();detachBpDragWindow();};
    function emitBp(patch,immediate){
      if(!live(s))return;
      var norm=normalizeBandPass(patch.bandPassLowHz!==undefined?patch.bandPassLowHz:s.config.bandPassLowHz,patch.bandPassHighHz!==undefined?patch.bandPassHighHz:s.config.bandPassHighHz);
      var out={bandPassEnabled:patch.bandPassEnabled!==undefined?!!patch.bandPassEnabled:!!s.config.bandPassEnabled,bandPassLowHz:roundBpHz(norm.lowHz),bandPassHighHz:roundBpHz(norm.highHz),preview:!immediate};
      if(!(out.bandPassLowHz<out.bandPassHighHz)){out.bandPassLowHz=BP_MIN_HZ;out.bandPassHighHz=BP_MAX_HZ;}
      // Track pending target & window before optimistic update so stale snapshots never snap back
      s._bpPendingTarget={enabled:out.bandPassEnabled,lowHz:out.bandPassLowHz,highHz:out.bandPassHighHz};
      s._bpPendingUntil=nowMs()+900;
      // Optimistically apply immediately so 60 FPS drag is instantaneous
      s.config.bandPassEnabled=out.bandPassEnabled;
      s.config.bandPassLowHz=out.bandPassLowHz;
      s.config.bandPassHighHz=out.bandPassHighHz;
      s.views.forEach(function(vw){vw._lastControlsSig=null;syncBandPassControl(s,vw);});
      var now=nowMs();
      if(immediate||now-lastEmitMs>=20){
        clearThrottle();
        lastEmitMs=now;
        changeSettings(s,out);
      }else{
        pendingPatch=out;
        if(throttleTimer==null&&typeof window.setTimeout==="function"){
          throttleTimer=window.setTimeout(function(){
            throttleTimer=null;
            var p=pendingPatch;pendingPatch=null;
            if(p&&live(s)){lastEmitMs=nowMs();changeSettings(s,p);}
          },Math.max(1,20-(now-lastEmitMs)));
        }
      }
    }
    function currentSpanFrac(){
      var norm=normalizeBandPass(s.config.bandPassLowHz,s.config.bandPassHighHz);
      if(norm.lowHz<=21&&norm.highHz>=21900)return BP_DEFAULT_HALF_FRAC*2;
      return Math.max(BP_MIN_FRAC,hzToBpFrac(norm.highHz)-hzToBpFrac(norm.lowHz));
    }
    function centeredBand(centerFrac,spanFrac){
      var half=Math.max(BP_MIN_FRAC*.5,Math.min(.5,spanFrac*.5));
      var lo=centerFrac-half,hi=centerFrac+half;
      if(lo<0){hi=Math.min(1,hi-lo);lo=0;}
      if(hi>1){lo=Math.max(0,lo-(hi-1));hi=1;}
      var lowHz=Math.min(BP_LOW_MAX_HZ,bpFracToHz(lo)),highHz=Math.max(BP_HIGH_MIN_HZ,bpFracToHz(hi));
      if(!(lowHz<highHz)){lowHz=BP_MIN_HZ;highHz=BP_MAX_HZ;}
      return {lowHz:lowHz,highHz:highHz};
    }
    function toggleBp(){
      if(!live(s))return;
      if(s.config.bandPassEnabled){
        emitBp({bandPassEnabled:false,bandPassLowHz:s.config.bandPassLowHz,bandPassHighHz:s.config.bandPassHighHz},true);
      }else{
        var norm=normalizeBandPass(s.config.bandPassLowHz,s.config.bandPassHighHz);
        if(norm.lowHz<=21&&norm.highHz>=21900)norm=centeredBand(hzToBpFrac(420),BP_DEFAULT_HALF_FRAC*2);
        emitBp({bandPassEnabled:true,bandPassLowHz:norm.lowHz,bandPassHighHz:norm.highHz},true);
      }
    }
    ["pointerdown","mousedown","click","dblclick"].forEach(function(ev){listen(v,wrap,ev,function(e){e.stopPropagation();});});
    if(toggle)listen(v,toggle,"click",function(e){e.stopPropagation();toggleBp();});
    if(!track)return;
    function barBox(){
      var bar=barEl||(barEl=track.querySelector(".nebula-bp-bar")||track);
      return typeof bar.getBoundingClientRect==="function"?bar.getBoundingClientRect():{left:0,width:100};
    }
    function fracAt(clientX,box){
      return Math.max(0,Math.min(1,(clientX-box.left)/Math.max(1,box.width)));
    }
    function cleanupActiveDrag(){
      if(!drag)return null;
      var active=drag;drag=null;
      v._bpDragActive=false;
      detachBpDragWindow();
      if(wrap.classList){wrap.classList.remove("is-dragging");wrap.classList.remove("is-resizing");}
      if(track.releasePointerCapture){try{track.releasePointerCapture(active.pointerId);}catch(_){}}
      return active;
    }
    function finishDrag(){
      var active=cleanupActiveDrag();
      if(!active)return;
      var hadPending=pendingPatch!=null;
      clearThrottle();
      if(active.dirty||hadPending){
        emitBp({bandPassEnabled:true,bandPassLowHz:s.config.bandPassLowHz,bandPassHighHz:s.config.bandPassHighHz},true);
      }
    }
    function cancelDrag(){
      var active=cleanupActiveDrag();
      if(!active)return;
      clearThrottle();
      if(active.dirty&&live(s)&&active.start){
        emitBp({bandPassEnabled:active.start.bandPassEnabled,bandPassLowHz:active.start.bandPassLowHz,bandPassHighHz:active.start.bandPassHighHz},true);
      }
    }
    listen(v,track,"pointerdown",function(e){
      if(e.button!==0||!live(s))return;
      e.preventDefault();e.stopPropagation();
      if(drag)cancelDrag();
      var box=barBox(),f=fracAt(e.clientX,box);
      var enabled=!!s.config.bandPassEnabled;
      var norm=normalizeBandPass(s.config.bandPassLowHz,s.config.bandPassHighHz);
      var startSnap={bandPassEnabled:enabled,bandPassLowHz:norm.lowHz,bandPassHighHz:norm.highHz};
      var loF=hzToBpFrac(norm.lowHz),hiF=hzToBpFrac(norm.highHz);
      var mode="move",spanF=currentSpanFrac(),offsetF=spanF*.5,dirty=false;
      var targetHandle=e.target&&e.target.getAttribute?e.target.getAttribute("data-nebula-bp-handle"):null;
      if(enabled){
        var loPx=box.left+loF*box.width,hiPx=box.left+hiF*box.width;
        var dLo=Math.abs(e.clientX-loPx),dHi=Math.abs(e.clientX-hiPx);
        if(targetHandle==="low"||(dLo<=9&&dLo<=dHi)){mode="low";}
        else if(targetHandle==="high"||dHi<=9){mode="high";}
        else if(f>=loF&&f<=hiF){mode="move";spanF=Math.max(BP_MIN_FRAC,hiF-loF);offsetF=f-loF;}
        else{
          var centered=centeredBand(f,spanF);
          loF=hzToBpFrac(centered.lowHz);hiF=hzToBpFrac(centered.highHz);
          spanF=Math.max(BP_MIN_FRAC,hiF-loF);offsetF=f-loF;mode="move";dirty=true;
          emitBp({bandPassEnabled:true,bandPassLowHz:centered.lowHz,bandPassHighHz:centered.highHz},false);
        }
      }else{
        var init=centeredBand(f,spanF);
        loF=hzToBpFrac(init.lowHz);hiF=hzToBpFrac(init.highHz);
        spanF=Math.max(BP_MIN_FRAC,hiF-loF);offsetF=f-loF;mode="move";dirty=true;
        emitBp({bandPassEnabled:true,bandPassLowHz:init.lowHz,bandPassHighHz:init.highHz},false);
      }
      drag={pointerId:e.pointerId,mode:mode,spanF:spanF,offsetF:offsetF,loF:loF,hiF:hiF,start:startSnap,dirty:dirty,box:box};
      v._bpDragActive=true;
      if(wrap.classList)wrap.classList.add(mode==="move"?"is-dragging":"is-resizing");
      if(typeof window.addEventListener==="function"){
        dragKeyHandler=function(ke){if(ke.key==="Escape"&&drag){ke.preventDefault();ke.stopPropagation();cancelDrag();}};
        dragBlurHandler=function(){cancelDrag();};
        dragResizeHandler=function(){if(drag)drag.box=null;};
        dragViewportHandler=function(){if(drag)drag.box=null;};
        window.addEventListener("keydown",dragKeyHandler,true);
        window.addEventListener("blur",dragBlurHandler);
        window.addEventListener("resize",dragResizeHandler);
        window.addEventListener("scroll",dragViewportHandler,{capture:true,passive:true});
        window.addEventListener("wheel",dragViewportHandler,{capture:true,passive:true});
        if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
          dragVisibilityHandler=function(){if(document.hidden)cancelDrag();else if(drag)drag.box=null;};
          document.addEventListener("visibilitychange",dragVisibilityHandler);
        }
      }
      if(track.setPointerCapture){try{track.setPointerCapture(e.pointerId);}catch(_){}}
    });
    listen(v,track,"pointermove",function(e){
      if(!drag||e.pointerId!==drag.pointerId||!live(s))return;
      e.preventDefault();e.stopPropagation();
      var box=drag.box||(drag.box=barBox()),f=fracAt(e.clientX,box);
      var loF=drag.loF,hiF=drag.hiF;
      if(drag.mode==="move"){
        loF=Math.max(0,Math.min(1-drag.spanF,f-drag.offsetF));
        hiF=loF+drag.spanF;
      }else if(drag.mode==="low"){
        var maxLo=Math.min(hzToBpFrac(BP_LOW_MAX_HZ),hiF-BP_MIN_FRAC);
        loF=Math.max(0,Math.min(maxLo,f));
      }else if(drag.mode==="high"){
        var minHi=Math.max(hzToBpFrac(BP_HIGH_MIN_HZ),loF+BP_MIN_FRAC);
        hiF=Math.max(minHi,Math.min(1,f));
      }
      if(Math.abs(loF-drag.loF)<1e-9&&Math.abs(hiF-drag.hiF)<1e-9)return;
      drag.loF=loF;drag.hiF=hiF;drag.dirty=true;
      emitBp({bandPassEnabled:true,bandPassLowHz:Math.min(BP_LOW_MAX_HZ,bpFracToHz(loF)),bandPassHighHz:Math.max(BP_HIGH_MIN_HZ,bpFracToHz(hiF))},false);
    });
    listen(v,track,"pointerup",function(e){if(drag&&e.pointerId===drag.pointerId){e.stopPropagation();finishDrag();}});
    listen(v,track,"pointercancel",function(e){if(drag&&e.pointerId===drag.pointerId)cancelDrag();});
    listen(v,track,"lostpointercapture",function(e){if(drag&&(e.pointerId==null||e.pointerId===drag.pointerId))cancelDrag();});
    listen(v,track,"dblclick",function(e){
      e.preventDefault();e.stopPropagation();
      if(!live(s))return;
      if(drag){cleanupActiveDrag();clearThrottle();}
      if(s.config.bandPassEnabled)emitBp({bandPassEnabled:false,bandPassLowHz:s.config.bandPassLowHz,bandPassHighHz:s.config.bandPassHighHz},true);
    });
    listen(v,track,"keydown",function(e){
      if(!live(s)||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
      var k=e.key;
      if(k==="Enter"||k===" "){e.preventDefault();e.stopPropagation();toggleBp();return;}
      if(k==="Escape"){
        if(s.config.bandPassEnabled){e.preventDefault();e.stopPropagation();emitBp({bandPassEnabled:false,bandPassLowHz:s.config.bandPassLowHz,bandPassHighHz:s.config.bandPassHighHz},true);}
        return;
      }
      var stepOct=e.shiftKey?0.04:0.15,stepF=(stepOct*Math.LN2)/BP_LOG_SPAN;
      var norm=normalizeBandPass(s.config.bandPassLowHz,s.config.bandPassHighHz);
      if(!s.config.bandPassEnabled&&norm.lowHz<=21&&norm.highHz>=21900)norm=centeredBand(hzToBpFrac(420),BP_DEFAULT_HALF_FRAC*2);
      var loF=hzToBpFrac(norm.lowHz),hiF=hzToBpFrac(norm.highHz),spanF=Math.max(BP_MIN_FRAC,hiF-loF);
      if(k==="ArrowLeft"||k==="ArrowRight"){
        e.preventDefault();e.stopPropagation();
        var delta=k==="ArrowRight"?stepF:-stepF;
        loF=Math.max(0,Math.min(1-spanF,loF+delta));hiF=loF+spanF;
        emitBp({bandPassEnabled:true,bandPassLowHz:Math.min(BP_LOW_MAX_HZ,bpFracToHz(loF)),bandPassHighHz:Math.max(BP_HIGH_MIN_HZ,bpFracToHz(hiF))},true);
      }else if(k==="ArrowUp"||k==="]"||k==="ArrowDown"||k==="["){
        e.preventDefault();e.stopPropagation();
        var grow=(k==="ArrowUp"||k==="]")?stepF*.5:-stepF*.5;
        var mid=(loF+hiF)*.5,nextSpan=Math.max(BP_MIN_FRAC,Math.min(1,spanF+grow*2));
        var next=centeredBand(mid,nextSpan);
        emitBp({bandPassEnabled:true,bandPassLowHz:next.lowHz,bandPassHighHz:next.highHz},true);
      }
    });
  }
  function bindPhaseInspection(owner,view,canvas,projection,listeners,detailIndex){
    view.phaseInspection=view.phaseInspection||[];
    function eligible(){return !!(owner.config.phaseMode&&(owner.config.detailsEnabled||detailsShown(owner))&&live(owner));}
    function repaint(){
      var inlinePlot=canvas._nebulaInlinePlot;
      if(inlinePlot&&inlinePlot.binding)inlinePlot.binding.invalidate();
      if(inlinePlot&&inlinePlot.owned)return;
      owner.dirtySnapshot=true;owner.phaseOverlayPeriod=0;
      if(owner.nextPaintAt!=null&&owner.lastPaint!=null&&owner.nextPaintAt>owner.lastPaint+PERIOD)owner.nextPaintAt=owner.lastPaint+PERIOD;
      schedulePaint(owner);
    }
    function availablePaths(){
      var paths=view.phaseGeometry&&view.phaseGeometry[projection]||[];
      if(paths.length)return paths;
      var grp=detailIndex!=null&&owner.details&&owner.details[detailIndex];
      var cfg=owner.config,speakers=cfg&&cfg.speakers||[],members=grp&&grp.members;
      if(!members||!speakers.length)return [];
      var adj=cfg.phaseAllLinks?null:adjacentPairs(speakers,members,projection);
      var out=[];
      for(var a=0;a<speakers.length;++a){
        if(!speakers[a]||speakers[a].lfe||!members.has(a))continue;
        for(var b=a+1;b<speakers.length;++b){
          if(!speakers[b]||speakers[b].lfe||!members.has(b))continue;
          if(adj&&!adj.has(pairKey(a,b)))continue;
          out.push({a:a,b:b});
        }
      }
      return out;
    }
    function point(e){var r=canvas.getBoundingClientRect();view.phaseInspection[projection]={kind:"pointer",x:(e.clientX-r.left)/Math.max(1,r.width),y:(e.clientY-r.top)/Math.max(1,r.height)};repaint();}
    listen(listeners,canvas,"pointermove",function(e){
      if(!eligible()||e.buttons||isStackedCanvasHidden(owner))return;
      var stage=typeof document!=="undefined"&&document.getElementById?document.getElementById("graphStage"):null;
      if(stage&&stage.classList&&stage.classList.contains("graph-camera-moving"))return;
      point(e);
    });
    listen(listeners,canvas,"pointerleave",function(){var current=view.phaseInspection[projection];if(current&&current.kind==="pointer"){delete view.phaseInspection[projection];repaint();}});
    listen(listeners,canvas,"pointerdown",function(e){if(e.button!==0||!eligible())return;e.preventDefault();e.stopPropagation();canvas.setAttribute("data-pointer-focus","1");canvas.focus({preventScroll:true});point(e);});
    listen(listeners,canvas,"focus",function(){if(eligible()&&!view.phaseInspection[projection]){view.phaseInspection[projection]={kind:"keyboard",key:null};repaint();}});
    listen(listeners,canvas,"blur",function(){canvas.removeAttribute("data-pointer-focus");var current=view.phaseInspection[projection];if(current&&current.kind==="keyboard"){delete view.phaseInspection[projection];repaint();}});
    listen(listeners,canvas,"keydown",function(e){if(e.key!=="Shift"&&e.key!=="Control"&&e.key!=="Alt"&&e.key!=="Meta"&&e.key!=="CapsLock")canvas.removeAttribute("data-pointer-focus");if(!eligible()||e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;var current=view.phaseInspection[projection],paths=availablePaths();
      if(e.key==="Escape"){if(current){e.preventDefault();e.stopPropagation();delete view.phaseInspection[projection];repaint();}return;}
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)||!paths.length)return;e.preventDefault();e.stopPropagation();var index=current?paths.findIndex(function(p){return pairKey(p.a,p.b)===current.key;}):-1;
      index=e.key==="Home"?0:e.key==="End"?paths.length-1:e.key==="ArrowRight"?(index+1)%paths.length:(index<0?paths.length-1:index+paths.length-1)%paths.length;
      view.phaseInspection[projection]={kind:"keyboard",key:pairKey(paths[index].a,paths[index].b)};repaint();
    });
  }
  function updateTextScale(v) {
    var width=cachedCssWidth(v.root)||400,height=cachedCssHeight(v.root)||240;
    var scale=Math.round(Math.max(1,Math.min(1.55,Math.sqrt(width*height/(400*240))))*100)/100;
    if(v._textScale===scale)return;
    v._textScale=scale;
    v.root.style.setProperty('--nebula-detail-scale',String(Math.min(1.25,scale)));
  }
  function opaquePlotColour(red, green, blue) {
    return 0xff000000 + Math.round(red) * 65536 + Math.round(green) * 256 + Math.round(blue);
  }
  function overviewPlotColours(palette) {
    if (palette.inlineColours !== undefined) return palette.inlineColours;
    // Canvas2D resolves CSS colour-mix() for the Web rings and speaker marks.
    if (!surfaceProbeCtx) {
      var probe = document.createElement("canvas");
      probe.width = probe.height = 1;
      surfaceProbeCtx = probe.getContext("2d", { willReadFrequently: true });
    }
    if (!surfaceProbeCtx) return null;
    function resolve(value) {
      surfaceProbeCtx.clearRect(0, 0, 1, 1);
      surfaceProbeCtx.fillStyle = "transparent";
      surfaceProbeCtx.fillStyle = value;
      surfaceProbeCtx.fillRect(0, 0, 1, 1);
      var pixel = surfaceProbeCtx.getImageData(0, 0, 1, 1).data;
      return pixel[3] === 255 ? opaquePlotColour(pixel[0], pixel[1], pixel[2]) : null;
    }
    var tokens = {
      darkMode: !palette.light,
      surface: opaquePlotColour(...palette.surfaceNorm.map(function(channel) { return channel * 255; })),
      ink: resolve(palette.ink), dim: resolve(palette.dim), grid: resolve(palette.grid),
      nebulaWheel: palette.bands.map(function(band) { return opaquePlotColour(...band); })
    };
    palette.inlineColours = tokens.ink !== null && tokens.dim !== null && tokens.grid !== null ? tokens : null;
    return palette.inlineColours;
  }
  // The Web owner rasterizes these stationary guides only when layout, theme,
  // or speaker positions change. Preserve its Canvas2D edge coverage in Metal.
  function staticGuideRaster(canvas) {
    var layer = canvas._nebulaStaticLayer;
    if (!layer || !layer.canvas) return null;
    if (layer.nativeRaster) return layer.nativeRaster;
    var width = layer.canvas.width, height = layer.canvas.height;
    if (!width || !height || width > 4096 || height > 4096 || width * height > INLINE_PIXEL_BUDGET) return null;
    var rgba = layer.canvas.getContext('2d').getImageData(0, 0, width, height).data;
    var bytes = [], pixels = width * height;
    for (var offset = 0; offset < pixels;) {
      if (!rgba[4 * offset + 3]) { ++offset; continue; }
      var first = offset;
      while (offset < pixels && rgba[4 * offset + 3] && offset - first < 65535) ++offset;
      var count = offset - first;
      bytes.push(first & 255, (first >>> 8) & 255, first >>> 16, count & 255, count >>> 8);
      for (var channel = 4 * first; channel < 4 * offset; ++channel) bytes.push(rgba[channel]);
    }
    var binary = '';
    for (var start = 0; start < bytes.length; start += 8192)
      binary += String.fromCharCode.apply(null, bytes.slice(start, start + 8192));
    var runs = btoa(binary);
    var hash = 2166136261 ^ width ^ (height << 13);
    for (var hi = 0; hi < runs.length; ++hi) {
      hash ^= runs.charCodeAt(hi);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return layer.nativeRaster = {width:width, height:height, hash:width + 'x' + height + ':' + runs.length + ':' + (hash >>> 0).toString(16), runs:runs};
  }
  function describeOverviewPlot(view, canvas, projection, detailGroup) {
    var state = view.state, stage = view.gpuStage, config = state.config;
    var isDetail = typeof detailGroup === "number" && detailGroup >= 0 && detailGroup < 5;
    var detailOn = !!detailsActive(state);
    if (!live(state) || !state.context.graphLifetime || !visible(view, "validate") || !canvas.isConnected ||
        view._transitionGhost || view._enterFade || layoutEditor || rampEditor || closingModals.size ||
        canvas._nebulaTransferred || !state.validLayout || config.mapping === "unmapped") return null;
    if (isDetail !== detailOn) return null;

    var cssW = 0, cssH = 0, vpW = 0, vpH = 0, renderScale = renderDpr();
    if (!isDetail) {
      if (!stage || stage.isExpanded || stage.lost || !stage.opaque || !stage.hasDrawn || view._gpuLayoutDirty ||
          stage.stageBaseDpr !== renderScale) return null;
      var slot = stage.preparedSlots[projection], rect = stage.slotRects[projection];
      if (!slot || slot.canvas !== canvas || !rect || rect.cssW !== cachedCssWidth(canvas) ||
          rect.cssH !== cachedCssHeight(canvas) || !(rect.vpW > 0 && rect.vpH > 0)) return null;
      cssW = rect.cssW; cssH = rect.cssH; vpW = rect.vpW; vpH = rect.vpH;
    } else {
      var stageMatch = false;
      if (stage && stage.isExpanded && !stage.lost && stage.opaque && !view._gpuLayoutDirty && stage.stageBaseDpr === renderScale) {
        var dSlot = stage.preparedSlots && stage.preparedSlots[detailGroup];
        var dRect = stage.slotRects && stage.slotRects[detailGroup];
        if (dSlot && dSlot.canvas === canvas && dRect && dRect.cssW === cachedCssWidth(canvas) &&
            dRect.cssH === cachedCssHeight(canvas) && dRect.vpW > 0 && dRect.vpH > 0) {
          cssW = dRect.cssW; cssH = dRect.cssH; vpW = dRect.vpW; vpH = dRect.vpH;
          stageMatch = true;
        }
      }
      if (!stageMatch) {
        cssW = cachedCssWidth(canvas);
        cssH = cachedCssHeight(canvas);
        if (!(cssW >= 1 && cssH >= 1)) return null;
        var backing = paintBackingPlan(state, view);
        var bk = backing && backing.get(canvas);
        vpW = bk && bk.backingWidth > 0 ? bk.backingWidth : Math.max(1, Math.round(cssW * renderScale));
        vpH = bk && bk.backingHeight > 0 ? bk.backingHeight : Math.max(1, Math.round(cssH * renderScale));
        if (vpW * vpH > 1000000) {
          var sDown = Math.sqrt(1000000 / (vpW * vpH));
          vpW = Math.max(1, Math.floor(vpW * sDown));
          vpH = Math.max(1, Math.floor(vpH * sDown));
        }
      }
    }

    var palette = colours(view), tokens = overviewPlotColours(palette);
    if (!tokens || !palette.surfaceOpaque) return null;
    var guides = !isDetail ? staticGuideRaster(canvas) : null;
    if (!isDetail && !guides) return null;
    function fromUniform(triplet) { return opaquePlotColour(triplet[0] * 255, triplet[1] * 255, triplet[2] * 255); }
    var effProj = isDetail ? (detailGroup < 2 ? 0 : 1) : projection;
    var plotConfig = {
      projection: effProj === 0 ? "top" : "front",
      overview: !isDetail,
      detailGroup: isDetail ? detailGroup : -1,
      detailsEnabled: detailOn,
      webGlStage: true,
      cssWidth: cssW, cssHeight: cssH, backingWidth: vpW, backingHeight: vpH,
      renderScale: renderScale, mapped: true, autoscale: config.autoscale,
      outlineHidden: config.outlineHidden, contourSmoothing: config.contourSmoothing,
      speakers: config.speakers.map(function(sp) {
        return { name: sp.name, x: sp.x, y: sp.y, z: sp.z, lfe: !!sp.lfe };
      }),
      colours: tokens, outlineCore: fromUniform(palette.outlineCoreNorm),
      outlineCasing: fromUniform(palette.outlineCasingNorm), outlineFill: fromUniform(palette.outlineFillNorm),
      outlineFillAlpha: palette.outlineFillAlpha
    };
    if (guides) plotConfig.guides = guides;
    if (isDetail) {
      var grpDef = config.detailGroups && config.detailGroups[detailGroup];
      if (grpDef && Array.isArray(grpDef.members)) plotConfig.detailMembers = grpDef.members.slice();
      plotConfig.phaseMode = !!config.phaseMode;
      plotConfig.phaseAllLinks = !!config.phaseAllLinks;
      if (Array.isArray(config.phaseColorStops) && config.phaseColorStops.length >= 2) {
        plotConfig.phaseColorStops = config.phaseColorStops.map(function(st) {
          return { value: st.value, color: st.color };
        });
      }
      var dv = view.detailViews && view.detailViews[detailGroup];
      var insp = dv && dv.phaseInspection && dv.phaseInspection[effProj];
      if (insp && config.phaseMode) {
        if (insp.kind === "pointer" && Number.isFinite(insp.x) && Number.isFinite(insp.y)) {
          plotConfig.phaseInspection = "pointer";
          plotConfig.phasePointerX = insp.x;
          plotConfig.phasePointerY = insp.y;
        } else if (insp.kind === "keyboard") {
          plotConfig.phaseInspection = "keyboard";
          if (insp.key != null && Number.isFinite(insp.key)) {
            plotConfig.phaseSelectedA = Math.floor(insp.key / 128);
            plotConfig.phaseSelectedB = insp.key % 128;
          }
        }
      }
    }
    return {
      kind: "nebula", bandId: state.bandId, nodeKey: state.nodeKey, graphLifetime: String(state.context.graphLifetime),
      config: plotConfig
    };
  }
  function repaintWebOverview(view) {
    var state = view.state;
    if (!live(state) || view._closing || !view.root.isConnected) return;
    var palette = colours(view), backing = paintBackingPlan(state, view);
    var gpuActive = renderViewGpuStage(state, state, view, palette, backing), paintStatus = status(state);
    if (detailsActive(state)) {
      paintDetails(state, view, palette, backing, null, paintStatus, gpuActive);
    } else {
      if (view.top) paintProjection(state, view, view.top, 0, palette, null, state, backing.get(view.top), null, null, null, paintStatus, gpuActive);
      if (view.front) paintProjection(state, view, view.front, 1, palette, null, state, backing.get(view.front), null, null, null, paintStatus, gpuActive);
    }
  }
  function bindOverviewPlot(view, canvas, projection, detailGroup) {
    if (window.__MC_HOST_INLINE_METAL_ANALYZERS__ === false) return;
    var bridge = window.ChloraInlinePlots;
    if (!canvas || !bridge || typeof bridge.bind !== "function" || isCaptureMirrorPage()) return;
    var sliceIndex = typeof detailGroup === "number" && detailGroup >= 0 && detailGroup < 5 ? detailGroup : -1;
    var effProj = sliceIndex >= 0 ? (sliceIndex < 2 ? 0 : 1) : projection;
    if (!view.repaintWebOverview) view.repaintWebOverview = function () { repaintWebOverview(view); };
    sizeProjectionCanvas(canvas);
    var plot = canvas._nebulaInlinePlot = { owned: false, binding: null, detailGroup: sliceIndex };
    plot.binding = bridge.bind(canvas, function() {
      if (canvas._nebulaInlinePlot !== plot) return null;
      return describeOverviewPlot(view, canvas, effProj, sliceIndex);
    }, function(presented, crop) {
      if (canvas._nebulaInlinePlot !== plot) return;
      var cw = canvas.offsetWidth || 0, ch = canvas.offsetHeight || 0;
      var box = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var dpr = (typeof window !== "undefined" && Number(window.devicePixelRatio)) || 1;
      var sx = (cw > 0 && box && box.width > 0) ? (box.width * dpr / cw) : dpr;
      var sy = (ch > 0 && box && box.height > 0) ? (box.height * dpr / ch) : dpr;
      var tolX = Math.max(1.5, 2.5 / Math.max(0.05, sx));
      var tolY = Math.max(1.5, 2.5 / Math.max(0.05, sy));
      var actLeft = 0, actTop = 0, actRight = cw, actBottom = ch;
      if (cw > 0 && ch > 0) {
        var isFront = effProj === 1;
        var maxW = (cw - 10) / 2.09;
        var maxH = isFront ? (ch - 20) / 1.09 : (ch - 12) / 2.09;
        var rad = Math.max(1, Math.min(maxW, maxH));
        var cx = cw * 0.5, cy = (ch + (isFront ? rad - 8 : 0)) * 0.5;
        var fitR = rad * PLOT_FIT + 4;
        actLeft = Math.max(0, cx - fitR);
        actRight = Math.min(cw, cx + fitR);
        actTop = Math.max(0, cy - fitR);
        actBottom = Math.min(ch, isFront ? (cy + 6) : (cy + fitR));
      }
      var partial = !!(crop && cw > 0 && ch > 0 &&
        (crop.x > actLeft + tolX || crop.y > actTop + tolY ||
         (crop.x + crop.width) < actRight - tolX || (crop.y + crop.height) < actBottom - tolY));
      var previousCrop = plot.crop;
      plot.crop = presented && partial ? crop : null;
      var owned = presented === true && !partial && !!describeOverviewPlot(view, canvas, effProj, sliceIndex);
      if (plot.owned === owned && previousCrop === plot.crop) return;
      if (view.gpuStage) view.gpuStage.ownershipMask = -1;
      plot.owned = owned;
      canvas._gpuOverlayKey = "";
      if (!owned) {
        view.state.nextPaintAt = null;
        cancelStalePaintTimer(view.state);
        wakeNativeSuspendedPoll(view.state);
        schedulePaint(view.state);
      } else if (isFullyNativeOwned(view.state)) {
        view.state._nativePollSuspended = false;
        view.state._nativePhaseOnly = true;
        cancelPaint(view.state);
        if (!view.state.pending) {
          cancelPoll(view.state);
          schedulePoll(view.state, activePollPeriod(view.state));
        }
      } else {
        schedulePaint(view.state);
      }
    }, view.repaintWebOverview);
  }
  function disposeOverviewPlot(canvas) {
    var plot = canvas && canvas._nebulaInlinePlot;
    if (!plot) return;
    canvas._nebulaInlinePlot = null;
    canvas._nebulaWidthObserver?.disconnect();
    canvas._nebulaWidthObserver = null;
    if (plot.binding) plot.binding.dispose();
  }
  function invalidateOverviewPlots(view) {
    var top = view.top && view.top._nebulaInlinePlot;
    var front = view.front && view.front._nebulaInlinePlot;
    if (top && top.binding) top.binding.invalidate();
    if (front && front.binding) front.binding.invalidate();
    (view.detailViews || []).forEach(function (dv) {
      var dp = dv && dv.canvas && dv.canvas._nebulaInlinePlot;
      if (dp && dp.binding) dp.binding.invalidate();
    });
  }
  function sizeProjectionCanvas(canvas) {
    // Layout uses whole CSS pixels internally. Keep the CSS bitmap and Metal
    // projection on the same grid when the two flexible columns split an odd width.
    const figure = canvas && canvas.parentElement;
    if (!figure || typeof ResizeObserver !== 'function' || !figure.matches('.nebula-projection')) return;
    const resize = entries => {
      const box = entries[0].contentRect;
      if (box.width < 1 || box.height < 1) return;
      // Batch all layout reads before style writes to avoid forced synchronous layout thrash.
      const cap = figure.querySelector('figcaption');
      const capH = cap ? cap.offsetHeight : 0;
      const plots = figure.parentElement;
      let marginLeft = '';
      if (plots && figure !== plots.firstElementChild) {
        const gap = parseFloat(getComputedStyle(plots).columnGap) || 0;
        let columnOffset = 0;
        for (let sib = plots.firstElementChild; sib && sib !== figure; sib = sib.nextElementSibling) {
          columnOffset += (parseFloat(getComputedStyle(sib).width) || 0) + gap;
        }
        marginLeft = (Math.round(columnOffset) - columnOffset) + 'px';
      }
      canvas.style.width = Math.floor(box.width) + 'px';
      canvas.style.height = Math.max(1, Math.floor(box.height - capH)) + 'px';
      canvas.style.marginLeft = marginLeft;
      canvas.style.flex = 'none';
      canvas.style.alignSelf = 'flex-start';
      figure.style.justifyContent = 'flex-start';
    };
    canvas._nebulaWidthObserver = new ResizeObserver(resize);
    canvas._nebulaWidthObserver.observe(figure);
  }
  function makeView(s,root,inline,headerControls) {
    var top=root.querySelector("[data-nebula-top]"),front=root.querySelector("[data-nebula-front]");
    var detailSection=root.querySelector("[data-nebula-details]");
    if(!top&&!front&&!detailSection)return null;
    var plotsSection=root.querySelector("[data-nebula-plots]")||root.querySelector(".nebula-plots");
    var analysisSection=root.querySelector("[data-nebula-analysis]")||root.querySelector(".nebula-analysis");
    var headerControlsWrap=root.querySelector("[data-nebula-header-controls]");
    var v={state:s,root:root,top:top,front:front,plotsSection:plotsSection,analysisSection:analysisSection,headerControlsWrap:headerControlsWrap,status:root.querySelector("[data-nebula-status]"),footer:root.querySelector("[data-nebula-footer]"),phase:root.querySelector("[data-nebula-phase]"),input:root.querySelector("[data-nebula-input]"),formatButton:root.querySelector("[data-nebula-format]"),auto:root.querySelector("[data-nebula-autoscale]"),outline:root.querySelector("[data-nebula-outline]"),smooth:root.querySelector("[data-nebula-smooth]"),smoothCustom:root.querySelector("[data-nebula-smooth-custom]"),phaseWrap:root.querySelector("[data-nebula-phase-wrap]"),phaseMode:headerControls&&headerControls.phaseMode||root.querySelector("[data-nebula-phase-mode]"),linksWrap:headerControls&&headerControls.linksWrap||root.querySelector("[data-nebula-phase-links-wrap]"),links:headerControls&&headerControls.links||root.querySelector("[data-nebula-links]"),bandpassWrap:root.querySelector("[data-nebula-bandpass]"),bpToggle:root.querySelector("[data-nebula-bp-toggle]"),bpTrack:root.querySelector("[data-nebula-bp-track]"),bpReadout:root.querySelector("[data-nebula-bp-readout]"),frequency:root.querySelector(".nebula-frequency"),expand:root.querySelector("[data-nebula-expand]"),listeners:[],images:[],colours:null,styleVersion:-1};
    v.angles=root.querySelector("[data-nebula-angles]");if(v.angles)listen(v,v.angles,"click",function(e){e.stopPropagation();openLayoutEditor(s,v.angles);});
    var formatEl=v.formatButton||v.input;
    if(formatEl){
      function triggerFormatMenu(e){
        var emit=function(key){changeSettings(s,{formatPreference:key});};
        var menu=formatMenuItems(s.node,emit);
        if(s.helpers&&s.helpers.showMenu)s.helpers.showMenu(formatEl,menu,s.context);
        else if(s.helpers&&s.helpers.openContextMenu)s.helpers.openContextMenu(e,menu,s.context);
        else if(v.angles&&!v.angles.disabled)openLayoutEditor(s,formatEl);
      }
      listen(v,formatEl,"click",function(e){e.stopPropagation();triggerFormatMenu(e);});
      listen(v,formatEl,"contextmenu",function(e){e.preventDefault();e.stopPropagation();triggerFormatMenu(e);});
    }
    v.detailSection=detailSection;v.detailViews=[];
    if(v.detailSection)for(var i=0;i<5;++i)v.detailViews.push({canvas:root.querySelector('[data-nebula-detail="'+i+'"]'),count:root.querySelector('[data-nebula-detail-count="'+i+'"]'),solo:root.querySelector('[data-nebula-solo="'+i+'"]'),images:[]});
    v.detailViews.forEach(function(view,i){
      if(view.solo){
        listen(v,view.solo,"pointerdown",function(e){e.stopPropagation();});
        listen(v,view.solo,"dblclick",function(e){e.stopPropagation();});
        listen(v,view.solo,"click",function(e){e.stopPropagation();if(!view.solo.disabled)changeSolo(s,soloGroup(s)===i?-1:i);});
      }
    });
    // Phase inspection belongs exclusively to the 5 Details slice canvases; main Top/Front stay clean.
    v.detailViews.forEach(function(view,i){if(view.canvas)bindPhaseInspection(s,view,view.canvas,i<2?0:1,v,i);});
    v.inline=!!inline;s.views.add(v);bindings.set(root,v);syncControls(s,v);
    bindBandPassControl(s,v);
    if(v.auto)listen(v,v.auto,"change",function(){v._lastControlsSig=null;changeSettings(s,{autoscale:!!v.auto.checked});});
    if(v.phaseMode)listen(v,v.phaseMode,"change",function(){
      v._lastControlsSig=null;
      var checked=!!v.phaseMode.checked;
      if(checked&&!s.config.detailsEnabled)setDetailMode(s,true,true);
      else changeSettings(s,{phaseMode:checked});
    });
    if(v.links)bindChoice(s,v,v.links,function(value){v._lastControlsSig=null;changeSettings(s,{phaseAllLinks:value==="all"});});
    bindChoice(s,v,v.smooth,function(value){v._lastControlsSig=null;changeSettings(s,{contourSmoothing:Number(value)});});
    if(v.outline)listen(v,v.outline,"change",function(){v._lastControlsSig=null;changeSettings(s,{outlineHidden:!v.outline.checked});});
    var clearBtn=root.querySelector("[data-nebula-clear]");if(clearBtn)listen(v,clearBtn,"click",function(){if(live(s)){advance(s,nowMs());clearEnergy(s);resetFetchPipeline(s);s.revision++;schedulePaint(s);}});
    var legacyPopout=root.querySelector("[data-nebula-popout]");
    if(legacyPopout&&legacyPopout.parentNode)legacyPopout.parentNode.removeChild(legacyPopout);
    if(v.expand)listen(v,v.expand,"click",function(e){e.stopPropagation();toggleDetail(s.key);});
    if(v.headerControlsWrap){
      ["pointerdown","click","dblclick","wheel","keydown"].forEach(function(name){
        listen(v,v.headerControlsWrap,name,function(e){if(name==="keydown"&&e.key==="Escape")return;e.stopPropagation();if(name==="keydown")historyShortcut(s,e);});
      });
    }
    ["pointerdown","click","dblclick","wheel","keydown"].forEach(function(name){listen(v,root.querySelector(".nebula-controls"),name,function(e){if(name==="keydown"&&e.key==="Escape")return;e.stopPropagation();if(name==="keydown")historyShortcut(s,e);});});
    updateTextScale(v);
    if(window.ResizeObserver){
      v.observer=new window.ResizeObserver(function(entries){
        var changed=!entries||!entries.length;
        if(entries&&entries.length){
          var sawNonZero=false;
          for(var ei=0;ei<entries.length;++ei){
            var entry=entries[ei],t=entry&&entry.target,cr=entry&&entry.contentRect;
            if(!t||!cr)continue;
            var nw=Math.round(Math.max(0,cr.width||0)),nh=Math.round(Math.max(0,cr.height||0));
            if(nw<=0||nh<=0)continue;
            sawNonZero=true;
            var wasMeasured=!!t._nebulaCssMeasured;
            t._nebulaCssMeasured=true;
            if(!wasMeasured||Math.abs((t._nebulaCssW||0)-nw)>=1||Math.abs((t._nebulaCssH||0)-nh)>=1){
              t._nebulaCssW=nw;t._nebulaCssH=nh;
              changed=true;
            }
          }
          if(!sawNonZero)return;
        }
        if(!changed&&v._backingPlan&&!v._gpuLayoutDirty)return;
        if(v._invalidateBpBox)v._invalidateBpBox();
        updateTextScale(v);v._backingPlan=null;v._gpuLayoutDirty=true;s.resizeObserverCalls=(s.resizeObserverCalls||0)+1;schedulePaint(s);
      });
      v.observer.observe(root);
      if(v.plotsSection)v.observer.observe(v.plotsSection);
      if(v.detailSection)v.observer.observe(v.detailSection);
      if(v.top)v.observer.observe(v.top);
      if(v.front)v.observer.observe(v.front);
      (v.detailViews||[]).forEach(function(dv){if(dv.canvas)v.observer.observe(dv.canvas);});
    }
    if(window.IntersectionObserver){
      bindNebulaIntersectionObserver(v,s);
    }
    if(window.MutationObserver){
      var NEBULA_ROOT_VARS=["--graph-node-surface","--graph-node-ink","--graph-node-dim","--nebula-surface","--nebula-ink","--nebula-dim",
        "--nebula-grid","--nebula-outline-core","--nebula-outline-casing","--nebula-outline-fill","--nebula-outline-fill-alpha"].concat(STOPS.map(function(stop){return "--nebula-band-"+stop[1];}));
      var rootColourSignature=function(){var st=root.style&&root.style.getPropertyValue?root.style:null;if(!st)return "";var out="";for(var ri=0;ri<NEBULA_ROOT_VARS.length;++ri){if(ri)out+="|";out+=st.getPropertyValue(NEBULA_ROOT_VARS[ri]);}return out;};
      v._colourSig=rootColourSignature();
      v.styleObserver=new window.MutationObserver(function(){
        if(root.classList&&root.classList.contains&&root.classList.contains("is-dragging"))return;
        var nextSig=rootColourSignature();
        if(nextSig===v._colourSig)return;
        v._colourSig=nextSig;s.rootStyleCalls=(s.rootStyleCalls||0)+1;v.colours=null;++styleVersion;copyOpenColours(s,"root-style");invalidateOverviewPlots(v);schedulePaint(s);
      });
      v.styleObserver.observe(root,{attributes:true,attributeFilter:["style","class"]});
    }
    bindOverviewPlot(v, top, 0, -1);
    bindOverviewPlot(v, front, 1, -1);
    (v.detailViews || []).forEach(function (dv, idx) {
      if (dv && dv.canvas) bindOverviewPlot(v, dv.canvas, idx < 2 ? 0 : 1, idx);
    });
    return v;
  }
  function clearCanvasSurface(c) {
    if(!c)return;
    if(c._nebulaTransferred){
      var owner=c._nebulaRenderOwner;
      if(owner&&c._nebulaSurfaceId){
        if(owner.renderSurfaces)owner.renderSurfaces.delete(c._nebulaSurfaceId);
        if(owner.renderWorker){try{owner.renderWorker.postMessage({type:"release",id:c._nebulaSurfaceId});}catch(_){}}
      }
      c._nebulaSurfaceId=null;c._nebulaRenderOwner=null;c._nebulaDetached=true;
      c._nebulaStaticLayer=null;c._nebulaPhaseLabelLayer=null;c._nebulaPhaseLabelCache=null;
      return;
    }
    if(c._nebulaStaticLayer&&c._nebulaStaticLayer.canvas){c._nebulaStaticLayer.canvas.width=0;c._nebulaStaticLayer.canvas.height=0;}
    if(c._nebulaGuideLayer&&c._nebulaGuideLayer.canvas){c._nebulaGuideLayer.canvas.width=0;c._nebulaGuideLayer.canvas.height=0;}
    if(c._nebulaPhaseLabelLayer&&c._nebulaPhaseLabelLayer.canvas){c._nebulaPhaseLabelLayer.canvas.width=0;c._nebulaPhaseLabelLayer.canvas.height=0;}
    c._nebulaStaticLayer=null;c._nebulaGuideLayer=null;c._nebulaPhaseLabelLayer=null;c._nebulaPhaseLabelCache=null;
    c._contourPath2D=null;c._contourPathKey="";c._contourPathRef=null;
    c._gpuOverlayKey="";c._gpuOverlaySpeakers=null;c._gpuOverlayRays=null;
    c.width=0;c.height=0;
  }
  function disposeView(v) { disposeOverviewPlot(v.top);disposeOverviewPlot(v.front);(v.detailViews||[]).forEach(function(view){disposeOverviewPlot(view.canvas);});clearViewTransitionGhost(v);clearViewEnterFade(v);if(v._clearBpTimers)v._clearBpTimers();v._bpDragActive=false;unlisten(v);if(v.observer)v.observer.disconnect();if(v.intersectionObserver)v.intersectionObserver.disconnect();if(v.styleObserver)v.styleObserver.disconnect();disposeGpuStage(v);v._backingPlan=null;v.images.forEach(function(image){image.canvas.width=0;image.canvas.height=0;});v.images=[];clearCanvasSurface(v.top);clearCanvasSurface(v.front);(v.detailViews||[]).forEach(function(view){view.images.forEach(function(image){image.canvas.width=0;image.canvas.height=0;});view.images=[];clearCanvasSurface(view.canvas);});v.state.views.delete(v);bindings.delete(v.root); }
  function dispose(element) { var v=bindings.get(element);if(!v)return;var s=v.state;disposeView(v);if(!s.views.size)disposeNode(s.key);else{schedulePoll(s,0);schedulePaint(s);} }
  function configFor(node) {
    var c=node.nebula||{}, layout=c.layout&&typeof c.layout==="object"?c.layout:{},inputSource=String(c.inputSource||"graph"),sources=[],ids=new Set();
    (Array.isArray(c.inputSources)?c.inputSources:[]).slice(0,129).forEach(function(source){if(!source||typeof source.id!=="string"||!source.id||ids.has(source.id))return;ids.add(source.id);sources.push({id:source.id,name:String(source.name||source.id)});});
    if(!ids.has("graph"))sources.unshift({id:"graph",name:"Graph input"});
    var choices=[],layoutIds=new Set();
    (Array.isArray(c.layoutChoices)?c.layoutChoices:[]).slice(0,129).forEach(function(choice){
      if(!choice||typeof choice.id!=="string"||!choice.id||layoutIds.has(choice.id))return;
      var channels=Number(choice.channels);if(choice.id!=="unmapped"&&(!Number.isInteger(channels)||channels<1||channels>128))return;
      layoutIds.add(choice.id);choices.push({id:choice.id,name:String(choice.name||choice.id),channels:choice.id==="unmapped"?0:channels,enabled:choice.enabled!==false,provenance:String(choice.provenance||""),laneOrder:Array.isArray(choice.laneOrder)?choice.laneOrder.slice(0,128).map(String):[]});
    });
    if(!layoutIds.has("unmapped"))choices.unshift({id:"unmapped",name:"Unmapped",channels:0,enabled:true,provenance:"",laneOrder:[]});
    var detailGroups=[];
    if(Array.isArray(c.detailGroups)&&c.detailGroups.length===5&&c.detailGroups.every(function(g,i){return g&&g.id===i&&g.projection===(i<2?"top":"front")&&Array.isArray(g.members)&&g.members.length<=128&&new Set(g.members).size===g.members.length&&g.members.every(function(n){return Number.isInteger(n)&&n>=0&&n<Number(c.channels);});}))detailGroups=c.detailGroups.map(function(g){return {id:g.id,name:DETAIL_NAMES[g.id],projection:g.id<2?0:1,members:g.members.slice()};});
    var negative=Number.isFinite(c.phaseNegativeMax)&&c.phaseNegativeMax>=-1&&c.phaseNegativeMax<0?c.phaseNegativeMax:-.25,positive=Number.isFinite(c.phasePositiveMin)&&c.phasePositiveMin>0&&c.phasePositiveMin<=1?c.phasePositiveMin:.25;
    var rampInput=c.phaseColorStops;
    if(Object.prototype.hasOwnProperty.call(c,"phaseColorStopValues")){
      var values=c.phaseColorStopValues;
      rampInput=Array.isArray(rampInput)&&rampInput.every(function(stop){return stop&&Object.keys(stop).length===2&&Object.prototype.hasOwnProperty.call(stop,"value")&&Object.prototype.hasOwnProperty.call(stop,"color")&&typeof stop.value==="number"&&Number.isFinite(stop.value)&&typeof stop.color==="string";})&&Array.isArray(values)&&values.length===rampInput.length&&values.every(function(v){return typeof v==="string"&&v.length<=64&&Number.isFinite(Number(v))&&(Number(v)!==0||!/[1-9]/.test(v.split(/[eE]/)[0]))&&/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(v);})?rampInput.map(function(stop,i){return {value:Number(values[i]),color:stop&&stop.color};}):null;
    }
    var hasStops=Object.prototype.hasOwnProperty.call(c,"phaseColorStops")||Object.prototype.hasOwnProperty.call(c,"phaseColorStopValues");
    var hasBounds=Object.prototype.hasOwnProperty.call(c,"phaseNegativeMax")||Object.prototype.hasOwnProperty.call(c,"phasePositiveMin");
    var ramp=hasStops?normalizePhaseStops(phaseStops(rampInput)):(hasBounds?boundaryPhaseStops(negative,positive):factoryPhaseStops());
    var bp=normalizeBandPass(c.bandPassLowHz,c.bandPassHighHz);
    var bpLinked=normalizeBandPass(c.bandPassLinkedLowHz,c.bandPassLinkedHighHz);
    return {formatPreference:Number.isInteger(c.formatPreference)?c.formatPreference:0,inferredFormatName:typeof c.inferredFormatName==="string"?c.inferredFormatName:"",availableFormats:Array.isArray(c.availableFormats)?c.availableFormats:[],outlineHidden:!!c.outlineHidden,angleEditingSupported:!!c.angleEditingSupported,resetMapping:typeof c.resetMapping==="string"?c.resetMapping:"",soloOutputIndex:Number.isInteger(c.soloOutputIndex)?c.soloOutputIndex:-1,detailsEnabled:!!c.detailsEnabled,detailGroups:detailGroups,minimumHz:Number.isFinite(c.minimumHz)&&c.minimumHz>=0?c.minimumHz:20,maximumHz:Number.isFinite(c.maximumHz)&&c.maximumHz>(Number.isFinite(c.minimumHz)&&c.minimumHz>=0?c.minimumHz:20)?c.maximumHz:22050,bandPassEnabled:!!c.bandPassEnabled,bandPassLowHz:bp.lowHz,bandPassHighHz:bp.highHz,bandPassLinked:!!c.bandPassLinked,bandPassLinkedLowHz:bpLinked.lowHz,bandPassLinkedHighHz:bpLinked.highHz,phaseMode:!!c.phaseMode,phaseColorStops:ramp,phaseNegativeMax:Number.isFinite(c.phaseNegativeMax)&&c.phaseNegativeMax>=-1&&c.phaseNegativeMax<0?c.phaseNegativeMax:-.25,phasePositiveMin:Number.isFinite(c.phasePositiveMin)&&c.phasePositiveMin>0&&c.phasePositiveMin<=1?c.phasePositiveMin:.25,phaseAllLinks:!!c.phaseAllLinks,contourSmoothing:Number.isFinite(c.contourSmoothing)?Math.max(0,Math.min(1,c.contourSmoothing)):.65,layoutChoices:choices,inputSource:inputSource,inputSources:sources,captureIdentity:String(c.captureIdentity||""),mappingLocked:!!c.mappingLocked,inputDescription:String(c.inputDescription||"Graph input"),inputStatus:String(c.inputStatus||""),connectedChannels:Number.isInteger(c.connectedChannels)?c.connectedChannels:null,savedSpeakersAvailable:Array.isArray(c.savedSpeakers)&&c.savedSpeakers.length>0,savedGeometryApplicable:!!c.savedGeometryApplicable,mapping:c.mapping||layout.mapping||"unmapped",channels:Number(c.channels)||0,includeLfe:false,autoscale:true,speakers:Array.isArray(c.speakers)?c.speakers:Array.isArray(layout.speakers)?layout.speakers:[],phasePairs:c.phasePairs||layout.phasePairs||[],name:c.name||layout.name||(typeof c.layout==="string"?c.layout:""),provenance:c.provenance||layout.provenance||""};
  }
  function validLayout(config) {return config.speakers.length>0&&config.speakers.length<=128&&config.speakers.every(function(sp){return !!sp&&[sp.x,sp.y,sp.z].every(Number.isFinite)&&Math.abs(sp.x)<=1&&Math.abs(sp.y)<=1&&Math.abs(sp.z)<=1;});}
  function update(element,node,helpers) {
    if(!element)return;var old=bindings.get(element);
    if(!node||node.isNebula!==true||!String(node.nodeKey||"")||!Number.isInteger(Number(node.index))){if(old)dispose(element);return;}
    helpers=helpers||{};
    var bandId=normalizeBandId(helpers.bandId),nodeKey=String(node.nodeKey),key=makeStateKey(nodeKey,bandId),s=states.get(key),isNewState=false;
    if(old&&old.state.key!==key){var previous=old.state;disposeView(old);if(!previous.views.size)disposeNode(previous.key);}
    if(s&&(s.captureKey!==captureKey(node)||!sameContext(s,s.context))){disposeNode(key);s=null;}
    if(s&&s.index!==Number(node.index)){s.index=Number(node.index);s.captureNode=capturedNode(node);}
    if(s){var previousHelpers=s.helpers;s.helpers=helpers;if(!sameContext(s,s.context)){s.helpers=previousHelpers;disposeNode(key);s=null;}}
    if(!s){isNewState=true;s={key:key,nodeKey:nodeKey,bandId:bandId,index:Number(node.index),node:node,captureNode:capturedNode(node),captureKey:captureKey(node),helpers:helpers,context:snapshot(helpers),views:new Set(),fields:[],densityFine:null,withheldFront:0,frontBelowCount:0,frontDepthCount:0,energy:0,advancedMs:nowMs(),sequence:0n,generation:null,acquiredMs:null,frame:null,message:"",historyDrops:0,deposits:0,requests:0,paints:0,revision:0,imageVersion:0,dirty:true,dirtySnapshot:false,exposureDirty:[true,true],phaseReveal:node.nebula&&node.nebula.phaseMode?1:0,allLinksMix:node.nebula&&node.nebula.phaseAllLinks?1:0,renderedCorrelations:null,renderedCorrelationMap:null,phaseAnimating:false,timer:null,pollRaf:null,pollNextAt:null,pollPrevRafAt:null,idleWorkerTimer:null,raf:null,pending:null,nextRequest:0,lastPaint:-Infinity,silentPacketStreak:0,emptyPollStreak:0,lastActiveAudioMs:null,_silentAudioBackoff:false,viewerActive:false,disposed:false};states.set(key,s);installListeners();}
    s.updateCalls=(s.updateCalls||0)+1;s.node=node;s.helpers=helpers;s.context=snapshot(helpers);var config=configFor(node);
    var prevConfig=s.config;
    if(prevConfig&&(bpDragActive(s)||(s._bpPendingUntil&&nowMs()<s._bpPendingUntil))){
      var bpTarget=s._bpPendingTarget||{enabled:!!prevConfig.bandPassEnabled,lowHz:prevConfig.bandPassLowHz,highHz:prevConfig.bandPassHighHz};
      if(!bpDragActive(s)&&s._bpPendingTarget&&config.bandPassEnabled===bpTarget.enabled&&Math.abs(config.bandPassLowHz-bpTarget.lowHz)<0.5&&Math.abs(config.bandPassHighHz-bpTarget.highHz)<0.5){
        s._bpPendingUntil=0;s._bpPendingTarget=null;
      }else{
        config.bandPassEnabled=bpTarget.enabled;
        config.bandPassLowHz=bpTarget.lowHz;
        config.bandPassHighHz=bpTarget.highHz;
      }
    }else if(s._bpPendingUntil){
      s._bpPendingUntil=0;s._bpPendingTarget=null;
    }
    if(prevConfig&&s._detailPendingUntil&&nowMs()<s._detailPendingUntil&&s._detailPrevValue!==null&&s._detailPrevValue!==undefined&&config.detailsEnabled===s._detailPrevValue&&prevConfig.detailsEnabled!==s._detailPrevValue){
      config.detailsEnabled=prevConfig.detailsEnabled;
    }else if(s._detailPendingUntil&&prevConfig&&config.detailsEnabled===prevConfig.detailsEnabled){
      s._detailPendingUntil=0;s._detailPrevValue=null;
    }
    if(prevConfig&&s._phasePendingUntil&&nowMs()<s._phasePendingUntil&&s._phaseExpectedValue!==null&&s._phaseExpectedValue!==undefined){
      if(config.phaseMode===s._phaseExpectedValue){
        s._phasePendingUntil=0;s._phaseExpectedValue=null;
      }else{
        config.phaseMode=s._phaseExpectedValue;
      }
    }else if(s._phasePendingUntil){
      s._phasePendingUntil=0;s._phaseExpectedValue=null;
    }
    if(prevConfig&&s._phaseLinksPendingUntil&&nowMs()<s._phaseLinksPendingUntil&&s._phaseLinksExpectedValue!==null&&s._phaseLinksExpectedValue!==undefined){
      if(config.phaseAllLinks===s._phaseLinksExpectedValue){
        s._phaseLinksPendingUntil=0;s._phaseLinksExpectedValue=null;
      }else{
        config.phaseAllLinks=s._phaseLinksExpectedValue;
      }
    }else if(s._phaseLinksPendingUntil){
      s._phaseLinksPendingUntil=0;s._phaseLinksExpectedValue=null;
    }
    if(prevConfig&&prevConfig.contourSmoothing!==config.contourSmoothing){
      advance(s,nowMs());
      if(s.rasterWorker&&!s.rasterDisabled&&s.leanSnapshot){s.pendingContourRebase=nowMs();}
      else{materializeDisplay(s);rebaseContour(s,nowMs());s.rasterIdentity=null;}
    }
    if(prevConfig&&prevConfig.phaseAllLinks!==config.phaseAllLinks){s.linkSignature=null;(s.details||[]).forEach(function(g){g.linkSignature=null;});}
    var fullConfigSig=JSON.stringify(config);
    var configChanged=isNewState||s._fullConfigSig!==fullConfigSig;
    s._fullConfigSig=fullConfigSig;
    var signature=JSON.stringify(Object.keys(config).reduce(function(out,k){if(!displaySetting(k))out[k]=config[k];return out;},{}));
    var structChanged=!!(s.signature&&s.signature!==signature);
    if(structChanged){clearEnergy(s);resetFetchPipeline(s);s.revision++;s.displayCorrelations=null;s.renderedCorrelations=null;s.renderedCorrelationMap=null;s.renderedCorrRev=(s.renderedCorrRev||0)+1;s.renderedActiveRev=(s.renderedActiveRev||0)+1;s.correlationEndSample=0n;s.correlationAvailable=false;s.linkSignature=null;}
    s.signature=signature;s.config=config;s.validLayout=validLayout(config);s._phaseStopsSig=config.phaseColorStops?JSON.stringify(config.phaseColorStops):"";
    var speakersSig=JSON.stringify(config.speakers);
    if(s.adjacencySignature!==speakersSig){s.adjacencySignature=speakersSig;s.adjacency=adjacentPairs(config.speakers);}
    if(rampEditor&&rampEditor.state===s)rampEditor.sync();
    var prevDetailsEnabled=!!(prevConfig&&prevConfig.detailsEnabled);
    syncDetails(s);
    var v=bindings.get(element),createdView=false;
    if(v&&(v.top!==element.querySelector("[data-nebula-top]")||v.front!==element.querySelector("[data-nebula-front]"))){disposeView(v);v=null;}
    if(!v){v=makeView(s,element,true);createdView=!!v;}if(!v){disposeNode(key);return;}
    if(!isNewState&&prevDetailsEnabled!==!!s.config.detailsEnabled){
      cleanupDetailModeSwitch(s,!!s.config.detailsEnabled);
    }
    syncDetailOpenFlag();
    pruneDetachedViews(s);
    s.views.forEach(function(view){syncControls(s,view);if(configChanged)invalidateOverviewPlots(view);});copyOpenColours(s,"update");
    if(!isNewState&&prevDetailsEnabled!==!!s.config.detailsEnabled)viewerChanged(s,hasVisibleView(s,"poll"));
    if(configChanged||createdView||!s.paints)schedulePaint(s);
    if(!s.pending&&(isNewState||createdView||structChanged||(s.timer===null&&s.pollRaf==null)))schedulePoll(s,0);
  }
  function item(tag,className,parent,label){var el=document.createElement(tag);el.className=className||"";if(label)el.textContent=label;if(parent)parent.appendChild(el);return el;}
  function chromeScale(){return Math.max(.1,parseFloat(document.body.style.zoom)||1);}
  function draftBounds(){
    var scale=chromeScale();
    if(typeof window.ChloraDraftRoomBounds==="function"){var b=window.ChloraDraftRoomBounds(scale);if(b&&b.framed)return b;}
    var vw=window.innerWidth/scale,vh=window.innerHeight/scale;
    return {left:0,top:0,right:vw,bottom:vh,width:vw,height:vh,framed:false};
  }
  function alignModalOverlay(overlay){
    var b=draftBounds();
    if(b.framed)Object.assign(overlay.style,{left:b.left+"px",top:b.top+"px",width:b.width+"px",height:b.height+"px",right:"auto",bottom:"auto"});
    else Object.assign(overlay.style,{left:"0",top:"0",width:"",height:"",right:"0",bottom:"0"});
  }
  function copyColours(d,reason){
    var source=null;d.state.views.forEach(function(v){if(v.root&&v.root.isConnected)source=v.root;});if(!source)return;
    var sourceStyleKey=currentGlobalStyleSig()+"||"+(source.getAttribute?String(source.getAttribute("style")||"")+"||"+String(source.getAttribute("class")||""):"");
    if(reason==="update"&&d._copiedColourSource===source&&d._copiedColourKey===sourceStyleKey&&d._coloursInitialized)return;
    var started=nowMs(),state=d.state;state.copyColourCalls=(state.copyColourCalls||0)+1;var reasons=state.copyColourReasons||(state.copyColourReasons={});reason=reason||"open";reasons[reason]=(reasons[reason]||0)+1;
    var changed=false;
    ["--nebula-surface","--nebula-ink","--nebula-dim","--nebula-grid","--nebula-border","--nebula-phase-negative","--nebula-phase-neutral","--nebula-phase-positive"].concat(STOPS.map(function(stop){return "--nebula-band-"+stop[1];})).forEach(function(role){
      var value=property(source,role,""),current=d.overlay.style.getPropertyValue(role);
      if(value&&current!==value){d.overlay.style.setProperty(role,value);changed=true;}
    });
    d._copiedColourSource=source;d._copiedColourKey=sourceStyleKey;
    if(d.view&&(changed||!d._coloursInitialized||reason==="global-style"||reason==="root-style")){d.view.colours=null;d._coloursInitialized=true;}
    else d._coloursInitialized=true;
    state.copyColourWorkMs=(state.copyColourWorkMs||0)+nowMs()-started;
  }
  function clearViewTransitionGhost(v){
    var g=v&&v._transitionGhost;if(!g)return;
    v._transitionGhost=null;
    invalidateOverviewPlots(v);
    if(g.timer!=null&&typeof window.clearTimeout==="function")window.clearTimeout(g.timer);
    if(g.el&&g.onEnd&&g.el.removeEventListener)g.el.removeEventListener("animationend",g.onEnd);
    if(g.el){
      try{g.el.width=0;g.el.height=0;}catch(_){}
      if(g.el.parentNode)g.el.parentNode.removeChild(g.el);
    }
  }
  function clearViewEnterFade(v){
    var e=v&&v._enterFade;if(!e)return;
    v._enterFade=null;
    invalidateOverviewPlots(v);
    if(e.raf!=null&&typeof window.cancelAnimationFrame==="function")window.cancelAnimationFrame(e.raf);
    if(e.timer!=null&&typeof window.clearTimeout==="function")window.clearTimeout(e.timer);
    if(e.anim){try{e.anim.onfinish=null;e.anim.oncancel=null;e.anim.cancel();}catch(_){}}
    if(e.el&&e.onEnd&&e.el.removeEventListener)e.el.removeEventListener("animationend",e.onEnd);
    if(e.el&&e.el.classList)e.el.classList.remove("is-entering");
    if(e.el&&e.el.style&&e.transformOriginSet)e.el.style.transformOrigin="";
  }
  function drawContainedCanvas(gctx,src,dx,dy,dw,dh){
    if(!src||!(src.width>0&&src.height>0&&dw>0&&dh>0))return;
    var scale=Math.min(dw/src.width,dh/src.height);
    var rw=src.width*scale,rh=src.height*scale;
    gctx.drawImage(src,dx+(dw-rw)*.5,dy+(dh-rh)*.5,rw,rh);
  }
  function captureViewTransitionGhost(s,v,detailOn){
    clearViewTransitionGhost(v);
    if(!v||isModalReducedMotion()||typeof document!=="object"||!document.createElement)return;
    var outgoing=detailOn?v.plotsSection:v.analysisSection;
    if(!outgoing||outgoing.hidden||typeof outgoing.getBoundingClientRect!=="function")return;
    var container=outgoing.parentElement;
    if(!container||typeof container.appendChild!=="function")return;
    // Phase 1: batch all geometry and computed-style reads before any canvas/DOM writes.
    var outRect=outgoing.getBoundingClientRect();
    var gW=outgoing.clientWidth||outRect.width,gH=outgoing.clientHeight||outRect.height;
    if(!(gW>=4&&gH>=4&&outRect.width>=4&&outRect.height>=4))return;
    var scaleX=outRect.width/gW,scaleY=outRect.height/gH;
    var contRect=typeof container.getBoundingClientRect==="function"?container.getBoundingClientRect():outRect;
    var st=v.gpuStage;
    var canCompositeGpu=!!(st&&!st.lost&&st.hasDrawn&&!st.isCleared&&st.lastPaletteRef&&st.activeRectCount>0&&st.container&&typeof st.container.getBoundingClientRect==="function");
    var stRect=canCompositeGpu?st.container.getBoundingClientRect():null;
    var canvases=detailOn?[v.top,v.front]:(v.detailViews||[]).map(function(dv){return dv&&dv.canvas;});
    var canvasSnaps=[];
    for(var ci=0;ci<canvases.length;++ci){
      var cEl=canvases[ci];
      if(!cEl||!(cEl.width>0&&cEl.height>0)||typeof cEl.getBoundingClientRect!=="function")continue;
      var cr=cEl.getBoundingClientRect();
      if(cr.width>0&&cr.height>0)canvasSnaps.push({el:cEl,left:cr.left,top:cr.top,width:cr.width,height:cr.height});
    }
    var captionSnaps=[];
    if(!detailOn&&typeof window.getComputedStyle==="function"){
      var dvs=v.detailViews||[];
      for(var di=0;di<dvs.length;++di){
        var dv=dvs[di],fig=dv&&dv.canvas&&dv.canvas.parentElement;
        var cap=fig&&fig.querySelector?fig.querySelector("figcaption"):null;
        if(!cap||typeof cap.getBoundingClientRect!=="function")continue;
        var capRect=cap.getBoundingClientRect();
        if(!(capRect.width>0&&capRect.height>0))continue;
        var cs=window.getComputedStyle(cap);
        var snap={
          title:DETAIL_NAMES[di]||"",
          capLeft:capRect.left,capTop:capRect.top,capHeight:capRect.height,
          padL:parseFloat(cs.paddingLeft)||4,
          font:(cs.fontWeight||"600")+" "+(cs.fontSize||"12px")+" "+(cs.fontFamily||"sans-serif"),
          color:cs.color||"#d9d9d9",
          count:null,
          solo:null
        };
        if(dv.count&&dv.count.textContent&&typeof dv.count.getBoundingClientRect==="function"){
          var spRect=dv.count.getBoundingClientRect();
          if(spRect.width>0){
            var spCs=window.getComputedStyle(dv.count);
            snap.count={
              text:dv.count.textContent,
              left:spRect.left,
              font:(spCs.fontWeight||"500")+" "+(spCs.fontSize||"12px")+" "+(spCs.fontFamily||"sans-serif"),
              color:spCs.color||snap.color||"#b6b6b6"
            };
          }
        }
        if(dv.solo&&!dv.solo.hidden&&typeof dv.solo.getBoundingClientRect==="function"){
          var bRect=dv.solo.getBoundingClientRect();
          if(bRect.width>0&&bRect.height>0){
            var bCs=window.getComputedStyle(dv.solo);
            snap.solo={
              text:dv.solo.textContent||"Solo",
              left:bRect.left,top:bRect.top,width:bRect.width,height:bRect.height,
              bg:bCs.backgroundColor||"",
              border:bCs.borderTopColor||snap.color||"#888",
              font:(bCs.fontWeight||"500")+" "+(bCs.fontSize||"11px")+" "+(bCs.fontFamily||"sans-serif"),
              color:bCs.color||snap.color||"#b6b6b6"
            };
          }
        }
        captionSnaps.push(snap);
      }
    }
    // Phase 2: create, paint, and mount ghost canvas with zero interleaved layout reads.
    var ghost=document.createElement("canvas");
    if(!ghost||typeof ghost.getContext!=="function")return;
    var gctx=null;
    try{gctx=ghost.getContext("2d");}catch(_){return;}
    if(!gctx||typeof gctx.drawImage!=="function")return;
    var dpr=Math.min(2,renderDpr());
    ghost.width=Math.max(1,Math.round(gW*dpr));
    ghost.height=Math.max(1,Math.round(gH*dpr));
    ghost.style.left=((outRect.left-contRect.left)/scaleX)+"px";
    ghost.style.top=((outRect.top-contRect.top)/scaleY)+"px";
    ghost.style.width=gW+"px";
    ghost.style.height=gH+"px";
    ghost.className="nebula-view-transition-ghost";
    ghost.setAttribute("aria-hidden","true");
    gctx.setTransform(ghost.width/gW,0,0,ghost.height/gH,0,0);
    if(stRect&&stRect.width>0&&stRect.height>0&&drawGpuStageComposite(st,st.lastPaletteRef,st.activeRectCount)){
      try{gctx.drawImage(st.canvas,(stRect.left-outRect.left)/scaleX,(stRect.top-outRect.top)/scaleY,stRect.width/scaleX,stRect.height/scaleY);}catch(_){}
    }
    for(var si=0;si<canvasSnaps.length;++si){
      var cSnap=canvasSnaps[si];
      try{drawContainedCanvas(gctx,cSnap.el,(cSnap.left-outRect.left)/scaleX,(cSnap.top-outRect.top)/scaleY,cSnap.width/scaleX,cSnap.height/scaleY);}catch(_){}
    }
    for(var ki=0;ki<captionSnaps.length;++ki){
      var item=captionSnaps[ki];
      var capX=(item.capLeft-outRect.left)/scaleX,capY=(item.capTop-outRect.top)/scaleY,capH=item.capHeight/scaleY;
      gctx.save();
      gctx.font=item.font;
      gctx.fillStyle=item.color;
      gctx.textBaseline="middle";
      gctx.textAlign="left";
      if(item.title)gctx.fillText(item.title,capX+item.padL,capY+capH*.5);
      if(item.count){
        gctx.font=item.count.font;
        gctx.fillStyle=item.count.color;
        gctx.fillText(item.count.text,(item.count.left-outRect.left)/scaleX,capY+capH*.5);
      }
      if(item.solo){
        var bx=(item.solo.left-outRect.left)/scaleX,by=(item.solo.top-outRect.top)/scaleY,bw=item.solo.width/scaleX,bh=item.solo.height/scaleY;
        if(item.solo.bg&&item.solo.bg!=="rgba(0, 0, 0, 0)"&&item.solo.bg!=="transparent"){
          gctx.fillStyle=item.solo.bg;
          gctx.fillRect(bx,by,bw,bh);
        }
        gctx.strokeStyle=item.solo.border;
        gctx.lineWidth=1;
        gctx.strokeRect(bx+.5,by+.5,Math.max(0,bw-1),Math.max(0,bh-1));
        gctx.font=item.solo.font;
        gctx.fillStyle=item.solo.color;
        gctx.textAlign="center";
        gctx.fillText(item.solo.text,bx+bw*.5,by+bh*.5);
      }
      gctx.restore();
    }
    container.appendChild(ghost);
    var handle={el:ghost,timer:null,onEnd:null};
    handle.onEnd=function(){if(v._transitionGhost===handle)clearViewTransitionGhost(v);};
    if(ghost.addEventListener)ghost.addEventListener("animationend",handle.onEnd);
    if(typeof window.setTimeout==="function")handle.timer=window.setTimeout(handle.onEnd,560);
    v._transitionGhost=handle;
  }
  function triggerViewEnterFade(el,v){
    clearViewEnterFade(v);
    if(!el||!el.classList)return;
    el.classList.remove("is-entering");
    if(isModalReducedMotion())return;
    if(typeof el.animate==="function"){
      if(el.style)el.style.transformOrigin="center center";
      var anim=el.animate(
        [{opacity:0,transform:"scale(1.012)"},{opacity:1,transform:"scale(1)"}],
        {duration:520,easing:"cubic-bezier(.16,1,.3,1)",fill:"both"}
      );
      if(v){
        var waHandle={el:el,anim:anim,raf:null,timer:null,onEnd:null,transformOriginSet:true};
        waHandle.onEnd=function(){if(v._enterFade===waHandle)clearViewEnterFade(v);};
        if(anim){anim.onfinish=waHandle.onEnd;anim.oncancel=waHandle.onEnd;}
        if(typeof window.setTimeout==="function")waHandle.timer=window.setTimeout(waHandle.onEnd,580);
        v._enterFade=waHandle;
      }else if(anim){
        anim.onfinish=function(){if(el.style)el.style.transformOrigin="";};
        anim.oncancel=function(){if(el.style)el.style.transformOrigin="";};
      }
      return;
    }
    var handle={el:el,anim:null,raf:null,timer:null,onEnd:null,transformOriginSet:false};
    handle.onEnd=function(){if(v&&v._enterFade===handle)clearViewEnterFade(v);};
    if(v)v._enterFade=handle;
    var startClass=function(){
      handle.raf=null;
      if(v&&v._enterFade!==handle)return;
      el.classList.add("is-entering");
      if(el.addEventListener)el.addEventListener("animationend",handle.onEnd);
      if(typeof window.setTimeout==="function")handle.timer=window.setTimeout(handle.onEnd,580);
    };
    if(typeof window.requestAnimationFrame==="function"){
      handle.raf=window.requestAnimationFrame(startClass);
    }else{
      startClass();
    }
  }
  function cleanupDetailModeSwitch(s,detailOn){
    if(!detailOn&&soloGroup(s)>=0)changeSolo(s,-1);
    s.views.forEach(function(v){
      if (detailOn && ((v.top && v.top._nebulaInlinePlot && v.top._nebulaInlinePlot.owned) ||
                       (v.front && v.front._nebulaInlinePlot && v.front._nebulaInlinePlot.owned))) {
        // The exit animation samples Web canvases. Refresh the outgoing overview
        // from the retained data before a Metal-owned slot enters that snapshot.
        var ownedCanvases = [v.top, v.front].filter(function(canvas) { return canvas && canvas._nebulaInlinePlot && canvas._nebulaInlinePlot.owned; });
        ownedCanvases.forEach(function(canvas) { canvas._nebulaInlinePlot.owned = false; });
        if (!isModalReducedMotion() && v.gpuStage && !v.gpuStage.isExpanded) {
          var overview = Object.create(s);
          overview.config = Object.assign({}, s.config, { detailsEnabled: false });
          var palette = colours(v), backing = paintBackingPlan(overview, v);
          var active = renderViewGpuStage(overview, overview, v, palette, backing);
          ownedCanvases.forEach(function(canvas) {
            paintProjection(s, v, canvas, canvas === v.top ? 0 : 1, palette, null, s, backing.get(canvas), null, null, null, null, active);
          });
        }
      } else if (!detailOn && (v.detailViews || []).some(function(dv) { return dv && dv.canvas && dv.canvas._nebulaInlinePlot && dv.canvas._nebulaInlinePlot.owned; })) {
        (v.detailViews || []).forEach(function(dv) {
          if (dv && dv.canvas && dv.canvas._nebulaInlinePlot) dv.canvas._nebulaInlinePlot.owned = false;
        });
      }
      captureViewTransitionGhost(s,v,detailOn);
      disposeGpuStage(v);
      v._backingPlan=null;v._gpuLayoutDirty=true;v._lastControlsSig=null;
      var resetCssMeasure=function(el){if(el){el._nebulaCssMeasured=false;el._nebulaCssW=0;el._nebulaCssH=0;}};
      resetCssMeasure(v.plotsSection);resetCssMeasure(v.detailSection);resetCssMeasure(v.top);resetCssMeasure(v.front);
      (v.detailViews||[]).forEach(function(dv){if(dv&&dv.canvas)resetCssMeasure(dv.canvas);});
      if(v.plotsSection&&v.plotsSection.classList)v.plotsSection.classList.remove("is-entering");
      if(v.analysisSection&&v.analysisSection.classList)v.analysisSection.classList.remove("is-entering");
      if(detailOn){
        invalidateOverviewPlots(v);
        clearCanvasSurface(v.top);clearCanvasSurface(v.front);
        triggerViewEnterFade(v.analysisSection,v);
      }else{
        (v.detailViews||[]).forEach(function(dv){
          if(dv.phaseInspection)dv.phaseInspection.length=0;
          clearCanvasSurface(dv.canvas);
        });
        invalidateOverviewPlots(v);
        triggerViewEnterFade(v.plotsSection,v);
      }
    });
    if(!detailOn){
      if(s.rasterWorker&&s.rasterWorker.count>2)stopRasterWorker(s);
      (s.details||[]).forEach(function(g){g.blockShapes=null;g.gpuCloud=null;g.gpuContour=null;g.blockField=null;g.densityFine=null;});
    }else{
      if(s.rasterWorker&&s.rasterWorker.count!==7)stopRasterWorker(s);
      var hasDetailedFrame=!!(s.frame&&(s.frame.version===6||s.frame.version===8)&&
        (s.frame.detailCount===5||(s.frame.details&&s.frame.details.length===5))&&
        s.details&&s.details.length===5&&s.details.every(function(g){return g.skipRaster||g.frame!==null;}));
      if(!hasDetailedFrame && (s.sequence || 0n) > 0n){
        s._detailResyncSeqOnce=true;
      }
    }
    ++s.revision;
    s._lastDetailResyncMs=0;
    s._nativePollSuspended=false;
    s._nativePhaseOnly=false;
    s.nextRequest=0;
    s.pollNextAt=null;
    s.nextPaintAt=null;
    cancelStalePaintTimer(s);
    resetFetchPipeline(s);
    s.rasterIdentity=null;
    s.dirtySnapshot=true;
  }
  function setDetailMode(s,enabled,alsoEnablePhase){
    if(!s||!live(s))return false;
    var next=!!enabled;
    var changed=(!!s.config.detailsEnabled!==next)||(alsoEnablePhase&&!s.config.phaseMode);
    if(!changed){
      syncDetailOpenFlag();
      s.views.forEach(function(v){syncControls(s,v);if(next)invalidateOverviewPlots(v);});
      return true;
    }
    var patch={detailsEnabled:next};
    if(alsoEnablePhase)patch.phaseMode=true;
    var prevDetail=!!s.config.detailsEnabled;
    if(prevDetail!==next){
      if(!s._detailPendingUntil||nowMs()>=s._detailPendingUntil)s._detailPrevValue=prevDetail;
      s._detailPendingUntil=nowMs()+1200;
    }
    s.config.detailsEnabled=next;
    if(alsoEnablePhase){
      if(!s.config.phaseMode){s._phasePendingUntil=nowMs()+1200;s._phaseExpectedValue=true;}
      s.config.phaseMode=true;
    }
    syncDetails(s);
    cleanupDetailModeSwitch(s,next);
    syncDetailOpenFlag();
    s.views.forEach(function(v){syncControls(s,v);invalidateOverviewPlots(v);});
    viewerChanged(s,hasVisibleView(s,"poll"));
    if(live(s)&&s.helpers.settingsChanged){
      s.phaseOverlayPeriod=0;
      try{s.helpers.settingsChanged(s.captureNode,patch,s.context);}catch(_){s.message="Settings unavailable";}
    }
    wakeNativeSuspendedPoll(s);
    schedulePoll(s,0);
    schedulePaint(s);
    return true;
  }
  function openEditor(key,bandId){
    var s=lookupState(key,bandId);
    return !!(s&&setDetailMode(s,true));
  }
  function closeEditor(key,bandId){
    if(key!=null&&typeof key!=="boolean"){
      var s=lookupState(key,bandId);
      return !!(s&&setDetailMode(s,false));
    }
    var targetBand=bandId!==undefined&&bandId!==null&&String(bandId)!==""?normalizeBandId(bandId):null;
    var any=false;
    states.forEach(function(st){
      if(!st.disposed&&(targetBand===null||st.bandId===targetBand)){
        if(st.config&&st.config.detailsEnabled){setDetailMode(st,false);any=true;}
      }
    });
    return any;
  }
  function toggleDetail(key,bandId){var s=lookupState(key,bandId);return !!(s&&setDetailMode(s,!s.config.detailsEnabled));}
  var lastStackedModeActive=false;
  function visibilityChanged(){
    lastStackedModeActive=isStackedModeActive();
    states.forEach(function(s){
      var hiddenNow=!!(document.hidden||isStackedCanvasHidden(s));
      if(!hiddenNow&&s.bandId&&!s.disposed&&(s.raf!==null||s._hubPaintPending||s.timer!==null||s.pollRaf!==null||s._hubPollPending||s.pending))return;
      cancelPoll(s);cancelStalePaintTimer(s);
      if(s.paintWakeTimer!=null&&typeof window.clearTimeout==="function"){window.clearTimeout(s.paintWakeTimer);s.paintWakeTimer=null;}
      s.pollNextAt=null;s.pollPrevRafAt=null;resetNebulaVsync(s);
      if(hiddenNow){s.pendingFetchedBuffer=null;closeCloudPool(s);viewerChanged(s,false);scheduleIdleWorkerRelease(s);cancelPaint(s);}
      else{cancelIdleWorkerRelease(s);s.nextRequest=0;s.dirtySnapshot=true;schedulePaint(s);schedulePoll(s,0);}
    });
  }
  function renderScaleChanged(){
    states.forEach(function(s){
      resetNebulaVsync(s);
      s._gpuRecyclePools=null;
      s.dirtySnapshot=true;
      s.views.forEach(function(v){
        v._backingPlan=null;v._gpuLayoutDirty=true;
        if(v.top)v.top._gpuOverlayKey="";
        if(v.front)v.front._gpuOverlayKey="";
        (v.detailViews||[]).forEach(function(dv){if(dv.canvas)dv.canvas._gpuOverlayKey="";});
      });
      schedulePoll(s,0);
      schedulePaint(s);
    });
  }
  function windowResized(){if(layoutEditor)alignModalOverlay(layoutEditor.overlay);if(rampEditor)alignModalOverlay(rampEditor.overlay);states.forEach(function(s){resetNebulaVsync(s);s.views.forEach(function(v){v._backingPlan=null;v._gpuLayoutDirty=true;});schedulePaint(s);schedulePoll(s,0);});}
  function copyOpenColours(s,reason){[layoutEditor,rampEditor].forEach(function(d){if(d&&(!s||d.state===s))copyColours(d,reason);});}
  var globalStyleSig="";
  function currentGlobalStyleSig(){
    var root=document.documentElement,body=document.body;
    var theme=root&&root.getAttribute?String(root.getAttribute("data-theme")||""):"";
    var rootVars=root&&root.style&&root.style.getPropertyValue?["--ink","--dim","--nebula-default-surface","--nebula-default-ink"].map(function(k){return root.style.getPropertyValue(k);}).join("|"):"";
    var bodyVars=body&&body.style&&body.style.getPropertyValue?["--ink","--dim","--nebula-default-surface","--nebula-default-ink"].map(function(k){return body.style.getPropertyValue(k);}).join("|"):"";
    var darkPalette=root&&root.getAttribute?root.getAttribute("data-dark-palette")||"":"";
    var bodyPalette=body&&body.getAttribute?body.getAttribute("data-dark-palette")||"":"";
    return theme+"|"+darkPalette+"|"+bodyPalette+"||"+rootVars+"||"+bodyVars;
  }
  function windowFocusChanged(){
    if(windowFocused)return;
    windowFocused=true;
    states.forEach(function(s){
      if(s.disposed||document.hidden||isStackedCanvasHidden(s)||!s.views.size)return;
      cancelPoll(s);cancelStalePaintTimer(s);
      s.pollNextAt=null;s.nextPaintAt=null;
      schedulePoll(s,0);schedulePaint(s);
    });
  }
  function windowBlurChanged(){windowFocused=false;}
  function styleChanged(){
    var stackedNow=isStackedModeActive();
    if(stackedNow!==lastStackedModeActive){
      visibilityChanged();
    }
    var sig=currentGlobalStyleSig();
    if(sig!==globalStyleSig){
      globalStyleSig=sig;++styleVersion;copyOpenColours(null,"global-style");
      states.forEach(function(state){state.views.forEach(invalidateOverviewPlots);schedulePaint(state);});
      return;
    }
    states.forEach(function(s){
      if(s.disposed||document.hidden||!s.views.size)return;
      if(isStackedCanvasHidden(s)){
        if(s.viewerActive||s.raf!==null||s._hubPaintPending||s.paintWakeTimer!=null||s.timer!==null||s.pollRaf!==null||s._hubPollPending||s.pendingFetchedBuffer){
          s.pendingFetchedBuffer=null;
          cancelPoll(s);cancelPaint(s);closeCloudPool(s);
          viewerChanged(s,false);scheduleIdleWorkerRelease(s);
        }
        return;
      }
      var wasActive=!!s.viewerActive,nowActive=hasVisibleView(s,"poll");
      if(wasActive===nowActive)return;
      viewerChanged(s,nowActive);
      if(!nowActive){
        s.pendingFetchedBuffer=null;
        cancelPoll(s);cancelPaint(s);
        scheduleIdleWorkerRelease(s);
      }else{
        cancelIdleWorkerRelease(s);
        s.pollNextAt=null;s.nextPaintAt=null;s.nextRequest=0;s.dirtySnapshot=true;
        schedulePoll(s,0);schedulePaint(s);
      }
    });
  }
  var unsubBandReveal=null;
  function onBandRevealed(bandRootEl){
    if(typeof document!=="undefined"&&document.hidden)return;
    states.forEach(function(s){
      if(!s||s.disposed||!live(s))return;
      var matched=false;
      s.views.forEach(function(v){
        if(!v||!v.root)return;
        if(bandRootEl&&v.root!==bandRootEl&&!(typeof bandRootEl.contains==="function"&&bandRootEl.contains(v.root)))return;
        matched=true;
        v._isIntersecting=true;
        v._rectCheckMs=0;
        v._ioDeferredWhileMoving=false;
        var st=v.gpuStage;
        if(st&&!st.lost){
          st._primeRemaining=Math.max(st._primeRemaining||0,1);
        }
      });
      if(!matched)return;
      cancelIdleWorkerRelease(s);
      viewerChanged(s,true);
      s.pollNextAt=null;s.nextPaintAt=null;s.nextRequest=0;s.dirtySnapshot=true;
      schedulePaint(s);
      schedulePoll(s,0);
    });
  }
  function installListeners(){
    if(listening)return;
    listening=true;
    windowFocused=typeof document.hasFocus==="function"?document.hasFocus():true;
    globalStyleSig=currentGlobalStyleSig();
    lastStackedModeActive=isStackedModeActive();
    document.addEventListener("visibilitychange",visibilityChanged);
    window.addEventListener("chlora:stacked-active-visibility",visibilityChanged);
    document.addEventListener("keydown",captureActiveHistory,true);
    window.addEventListener("resize",windowResized);
    window.addEventListener("focus",windowFocusChanged);
    window.addEventListener("blur",windowBlurChanged);
    window.addEventListener("chlora-render-scale-change",renderScaleChanged);
    window.addEventListener("pagehide",disposeAll);
    var hub=nebulaAnalyzerHub();
    if(hub&&typeof hub.addBandRevealListener==="function"){
      unsubBandReveal=hub.addBandRevealListener(onBandRevealed);
    }
    if(window.MutationObserver){
      styleObserver=new window.MutationObserver(styleChanged);
      if(document.documentElement)styleObserver.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","data-dark-palette","style"]});
      if(document.body)styleObserver.observe(document.body,{attributes:true,attributeFilter:["data-theme","data-dark-palette","style","class"]});
      var graphViewEl=typeof document.getElementById==="function"?document.getElementById("graphView"):null;
      if(graphViewEl)styleObserver.observe(graphViewEl,{attributes:true,attributeFilter:["hidden"]});
    }
  }
  function disposeNode(key,bandId){var s=lookupState(key,bandId);if(!s)return;cadenceProbeDispose(s);if(layoutEditor&&layoutEditor.state===s)closeLayoutEditor(true);if(rampEditor&&rampEditor.state===s)closeRampEditor(true);Array.from(closingModals).forEach(function(d){if(d.state===s)finishModalClose(d);});if(soloGroup(s)>=0)changeSolo(s,-1);s.disposed=true;unregisterNebulaHub(s);resetFetchPipeline(s);s.acceptInFlight=false;if(reads.get(s.key)===s.pending)reads.delete(s.key);s.fetchPending=null;cancelIdleWorkerRelease(s);closeCloudPool(s);stopRasterWorker(s);stopRenderWorker(s);cancelPoll(s);cancelPaint(s);viewerChanged(s,false);Array.from(s.views).forEach(disposeView);clearEnergy(s);s._frozenPool=null;s._counterBeforeBuf=null;s._asyncOwnersBuf=null;s._asyncCopiesBuf=null;s._asyncViewsBuf=null;s._perfProbe=null;s.fields=[];s.frame=null;s.pending=null;states.delete(s.key);syncDetailOpenFlag();if(!states.size&&listening){flushClosingModals();if(unsubBandReveal){try{unsubBandReveal();}catch(_){}unsubBandReveal=null;}document.removeEventListener("visibilitychange",visibilityChanged);window.removeEventListener("chlora:stacked-active-visibility",visibilityChanged);document.removeEventListener("keydown",captureActiveHistory,true);window.removeEventListener("resize",windowResized);window.removeEventListener("focus",windowFocusChanged);window.removeEventListener("blur",windowBlurChanged);window.removeEventListener("chlora-render-scale-change",renderScaleChanged);window.removeEventListener("pagehide",disposeAll);if(reducedMotionQuery&&typeof reducedMotionQuery.removeEventListener==="function")reducedMotionQuery.removeEventListener("change",onReducedMotionChange);reducedMotionQuery=null;reducedMotionCached=null;windowFocused=true;if(styleObserver)styleObserver.disconnect();styleObserver=null;listening=false;}}
  function disposeAll(){Array.from(states.keys()).forEach(function(k){disposeNode(k);});flushClosingModals();syncDetailOpenFlag();}
  function collectDiagnostics(){var anyGpuActive=false,anyGpuRenderer=null,anyDetailOpen=false,topGpuAvg=0,topFps=0,nowDiag=nowMs();var nodeRows=Array.from(states.values()).map(function(s){
    if(detailsActive(s))anyDetailOpen=true;
    var elapsed=Math.max(0,(nowMs()-s.advancedMs)/1000),factor=elapsed>HISTORY_SECONDS?0:Math.exp(-elapsed/responseSeconds(s.config)),moments=s.displayLazy&&s.workerMoments?[0,1].map(function(p){var m=s.workerMoments[p],sc=factor*s.displayFieldScale;return m?{energy:m.energy*sc,x:m.x,y:m.y,radius:m.radius,outsideEnergy:m.outsideEnergy*sc}:{energy:0,x:0,y:0,radius:0,outsideEnergy:0};}):(s.fields&&s.fields.length?s.fields:[null,null]).map(function(field,projection){if(!field||!field.length)return {energy:0,x:0,y:0,radius:0,outsideEnergy:0};var sum=0,x=0,y=0,r=0,outside=0;for(var p=0;p<SIDE*SIDE;++p){var energy=0;for(var k=0;k<BANDS;++k)energy+=field[p*BANDS+k];if(!energy)continue;var nx=((p%SIDE)*2/(SIDE-1)-1)*DOMAIN,ny=(1-Math.floor(p/SIDE)*2/(SIDE-1))*DOMAIN;sum+=energy;x+=energy*nx;y+=energy*ny;r+=energy*Math.hypot(nx,ny);if(Math.hypot(nx,ny)>1||(projection&&ny<0))outside+=energy;}return {energy:sum*factor*(s.displayLazy?s.displayFieldScale:1),x:sum?x/sum:0,y:sum?y/sum:0,radius:sum?r/sum:0,outsideEnergy:outside*factor*(s.displayLazy?s.displayFieldScale:1)};});
    var stages={};[s].concat(s.details||[]).forEach(function(group){["colourWorkMs","reconstructionWorkMs","cloudWorkMs","contourWorkMs","projectionWorkMs"].forEach(function(key){stages[key]=(stages[key]||0)+(group[key]||0);});});
    var nodeGpuActive=false,nodeGpuRenderer=s._gpuRenderer||null,nodeGpuBackend=null;
    if(canUseGpuStage(s))s.views.forEach(function(v){if(v.gpuStage&&!v.gpuStage.lost){nodeGpuActive=true;nodeGpuRenderer=v.gpuStage.renderer;nodeGpuBackend=v.gpuStage.backend||"webgl2";}});
    var nodeGpuAvg=s.gpuPaintCount?Math.round((s.gpuPaintTotalMs/s.gpuPaintCount)*100)/100:0;
    var nodeFps=computePaintFps(s,nowDiag);
    if(nodeGpuActive){anyGpuActive=true;anyGpuRenderer=nodeGpuRenderer;topGpuAvg=nodeGpuAvg;}
    if(nodeFps>topFps)topFps=nodeFps;
    return {gpuStageActive:nodeGpuActive,gpuRenderer:nodeGpuActive?nodeGpuRenderer:null,gpuBackend:nodeGpuActive?nodeGpuBackend:null,gpuPaintAvgMs:nodeGpuAvg,paintFps:nodeFps,expandedPixelBudget:EXPANDED_PIXEL_BUDGET,renderScale:renderDpr(),gpuSide:gpuGridSide(renderDpr()),mainOwnerWork:s.mainOwnerWork||null,transferBytes:s.transferStats||null,cloudRenderer:{mode:nodeGpuActive?(nodeGpuBackend==="webgpu"?"webgpu-mbo-bspline-v1":"webgl2-mbo-bspline-v1"):s.cloudRenderDisabled?"synchronous-fallback":s.gpuCloudPool?"vector-worker-v1":s.cloudPool?"cpu-worker-imagebitmap-v1":"uninitialized",gpu:s.gpuCloudInfo||null,gpuError:s.gpuCloudError||null,targetHz:120,error:s.cloudRenderError||null,jobs:s.cloudPaintJobs||0,wallMs:s.cloudPaintWallMs||0,bitmapReadyMs:s.cloudBitmapReadyMs||0,presentations:s.cloudPresentations||0,bitmapUses:[s].concat(s.details||[]).reduce(function(n,g){return n+(g.cloudBitmapUses||0);},0),maxWallMs:s.cloudPaintWallMaxMs||0,obsolete:s.cloudPaintObsolete||0,pending:!!s.cloudPaint,deadlines:s.cloudDeadlineStats||null,capable:!!(window.OffscreenCanvas&&window.createImageBitmap)},layoutWork:{updateCalls:s.updateCalls||0,resizeObserverCalls:s.resizeObserverCalls||0,rootStyleCalls:s.rootStyleCalls||0,copyColourCalls:s.copyColourCalls||0,copyColourWorkMs:s.copyColourWorkMs||0,copyColourReasons:s.copyColourReasons||{},backingWrites:[s].concat(s.details||[]).reduce(function(n,g){return n+(s.backingWrites||0);},0)},pipeline:s.pipelineStats||null,cloudInputReuses:[s].concat(s.details||[]).reduce(function(n,g){return n+(g.cloudInputReuses||0);},0),cloudKernels:s.cloudKernels||null,cloudAccumulators:s.cloudAccumulators||null,paintStages:stages,key:s.key,inputSource:s.config.inputSource,captureIdentity:s.config.captureIdentity,sequence:s.sequence.toString(),endSample:s.frame?String(s.frame.endSample):"0",analysisDrops:s.frame?s.frame.drops:0,particleCount:s.frame?s.frame.particleCount:0,generation:s.generation,deposits:s.deposits,requests:s.requests,paints:s.paints,paintTicks:s.paintTicks||0,rafTicks:s.rafTicks||0,cadenceSkips:s.cadenceSkips||0,cadenceRebases:s.cadenceRebases||0,cadenceDiscardedMs:s.cadenceDiscardedMs||0,rafTimestamps:s.rafTrace?Array.from({length:Math.min(s.rafTicks,s.rafTrace.length)},function(_,i){return s.rafTrace[(Math.max(0,s.rafTicks-s.rafTrace.length)+i)%s.rafTrace.length];}):[],rafIntervalMilliseconds:s.rafIntervals?Array.from(s.rafIntervals):[],paintWorkMs:s.paintWorkMs||0,visibilityWorkMs:s.visibilityWorkMs||0,controlsWorkMs:s.controlsWorkMs||0,rasterWorker:!!s.rasterWorker,rasterWorkers:s.rasterWorker?s.rasterWorker.count:0,rasterShardIndices:s.rasterWorker&&s.rasterWorker.shardIndices?s.rasterWorker.shardIndices.slice():[],coalesced2:!!(s.rasterWorker&&s.rasterWorker.coalesced2),rasterError:s.rasterError||null,renderWorker:!!s.renderWorker,renderWorkerError:s.renderWorkerError||null,workerPackets:s.workerFrames||0,workerWorkMs:s.workerWorkMs||0,acceptCalls:s.acceptCalls||0,acceptWorkMs:s.acceptWorkMs||0,energy:s.energy*factor,contourEnergy:(s.contourEnergy||0)*Math.exp(-elapsed/contourSeconds(s.config)),contourPersistenceSeconds:contourSeconds(s.config),projectionEnergy:moments.map(function(m){return m.energy;}),projectionMoments:moments,withheldFrontEnergy:s.withheldFront*factor,frontBelowCount:s.frontBelowCount,frontDepthCount:s.frontDepthCount,ageSeconds:Number.isFinite(frameAge(s))?frameAge(s):null,viewerActive:s.viewerActive,views:s.views.size,status:status(s),historyDrops:s.historyDrops,projectionExposures:s.exposures,projectionDensityPeaks:s.densityPeaks,detailsEnabled:s.config.detailsEnabled,details:(s.details||[]).map(function(group,i){return {id:group.id,members:Array.from(group.members),energy:group.energy,particleCount:group.frame?group.frame.particleCount:0,selectedPairs:selectedCorrelations(group).map(function(p){return [p.a,p.b];}),views:Array.from(s.views).filter(function(v){return v.detailViews&&v.detailViews[i];}).map(function(v){return {geometry:v.detailViews[i].geometry,links:v.detailViews[i].phaseGeometry};})};}),phaseMode:s.config.phaseMode,phaseReveal:s.phaseReveal!=null?s.phaseReveal:(s.config.phaseMode?1:0),phaseColorStops:s.config.phaseColorStops,phaseNegativeMax:s.config.phaseNegativeMax,phasePositiveMin:s.config.phasePositiveMin,phaseAllLinks:s.config.phaseAllLinks,correlationEndSample:String(s.correlationEndSample||0n),correlationUpdates:s.correlationUpdates||0,correlationAgeSeconds:Number.isFinite(correlationAge(s))?correlationAge(s):null,correlations:(s.displayCorrelations||[]).map(function(p){return {a:p.a,b:p.b,valid:p.valid,value:p.correlation};}),renderedCorrelations:(s.renderedCorrelations||[]).map(function(p){return {a:p.a,b:p.b,valid:p.valid,value:p.correlation,presence:p.presence};}),selectedCorrelationPairs:selectedCorrelations(s).map(function(p){return [p.a,p.b];}),adjacentPairs:Array.from(s.adjacency||[]).sort(function(a,b){return a-b;}).map(function(k){return [Math.floor(k/128),k%128];}),phaseViewsGeometry:Array.from(s.views).map(function(v){return v.phaseGeometry||[];}),contourSmoothing:s.config.contourSmoothing,contourSegments:(s.contours||[]).map(function(c){return c?c.length:0;}),viewsGeometry:Array.from(s.views).map(function(v){return v.geometry||[];})};
  });
  var rasterShardLoads=nebulaRasterShards.map(function(sh){return sh.refCount;});
  var renderShardLoads=nebulaRenderShards.map(function(sh){return sh.refCount;});
  var activeRasterSlots=0,activeRenderOwners=0;
  for(var rsi=0;rsi<rasterShardLoads.length;++rsi)activeRasterSlots+=rasterShardLoads[rsi];
  for(var rni=0;rni<renderShardLoads.length;++rni)activeRenderOwners+=renderShardLoads[rni];
  return {editorOpen:anyDetailOpen,gpuStageActive:anyGpuActive,gpuRenderer:anyGpuRenderer,gpuPaintAvgMs:topGpuAvg,paintFps:topFps,expandedPixelBudget:EXPANDED_PIXEL_BUDGET,renderScale:renderDpr(),gpuSide:gpuGridSide(renderDpr()),workerPool:{poolSize:computeNebulaPoolSize(),rasterLiveWorkers:nebulaRasterShards.length,renderLiveWorkers:nebulaRenderShards.length,activeRasterSlots:activeRasterSlots,activeRenderInstances:activeRenderOwners,rasterShardLoads:rasterShardLoads,renderShardLoads:renderShardLoads,rasterJobs:nebulaPoolStats.rasterJobs,renderFrames:nebulaPoolStats.renderFrames,silentPollThrottles:nebulaPoolStats.silentPollThrottles},policy:{resolution:SIDE,cloudDomain:DOMAIN,worldSamplesPerDiameter:159,rasterResolution:RASTER_SIDE,persistenceSeconds:TAU,contourResponseKind:"mean-density",contourPersistenceSeconds:contourSeconds({contourSmoothing:.65}),contourPresetSeconds:{light:contourSeconds({contourSmoothing:.35}),medium:contourSeconds({contourSmoothing:.65}),strong:contourSeconds({contourSmoothing:1})},contourPresetAttackSeconds:{light:contourResponse({contourSmoothing:.35})[0],medium:contourResponse({contourSmoothing:.65})[0],strong:contourResponse({contourSmoothing:1})[0]},maxHistorySeconds:HISTORY_SECONDS,maxHz:60,pollHz:60,analysisHz:60,innerRadius:INNER,outerRadius:1,directionEpsilon:DIRECTION_EPSILON,frequencyStops:STOPS.map(function(s){return s[0];}),diffusion:false,bloom:false},nodes:nodeRows};}

  var observerCosts={schema:"nebula-observer-cost-v1",scope:"Nebula collection only; excludes caller serialization and IPC",calls:0,totalMs:0,maxMs:0};
  function diagnostics(){var started=nowMs(),out=collectDiagnostics(),elapsed=nowMs()-started;try{observerCosts.calls++;observerCosts.totalMs+=elapsed;observerCosts.maxMs=Math.max(observerCosts.maxMs,elapsed);out.collectionCost=Object.assign({},observerCosts);}catch(_){}return out;}

  // Diagnostic only. No timers, worker messages, per-particle work or pixel hashes.
  var cadenceProbeState=null,cadenceProbeSession=0;
  function cadenceProbeOn(){return !!(cadenceProbeState&&cadenceProbeState.active);}
  function cadenceProbeClock(){return window.performance?window.performance.now():Date.now();}
  function cadenceProbeOwner(s,p){
    var owner=p.owners.get(s);if(owner)return owner;
    if(!s||s.key==null)return null;
    var info=p.nodes.get(s),capture=String(s.captureKey||""),generation=s.generation==null?null:String(s.generation);
    if(!info){info={key:String(s.key),nodeId:++p.nodeSerial,epoch:1,revision:s.revision,capture:capture,generation:generation,snapshotId:0,job:null};p.nodes.set(s,info);}
    else if(info.revision!==s.revision||info.capture!==capture||info.generation!==generation){info.epoch++;info.revision=s.revision;info.capture=capture;info.generation=generation;info.snapshotId=0;info.job=null;}
    owner={info:info,group:0};p.owners.set(s,owner);
    (s.details||[]).forEach(function(group,index){p.owners.set(group,{info:info,group:index+1});});
    return owner;
  }
  function cadenceProbeRoot(s,p){
    // Root fields can change epoch/Details without changing the object identity.
    if(s&&s.key!=null)p.owners.delete(s);
    return cadenceProbeOwner(s,p);
  }
  function cadenceProbeEvent(type,s,data){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var owner=(s&&s.key!=null)?cadenceProbeRoot(s,p):cadenceProbeOwner(s,p);if(!owner||p.nodeKey!==null&&owner.info.key!==p.nodeKey)return;
      var info=owner.info,stamp=cadenceProbeClock();if(p.nativeDeadlineMs!=null&&stamp>=p.nativeDeadlineMs){p.active=false;return;}var event=Object.assign({id:++p.eventSerial,t:stamp,type:type,session:p.session,key:info.key,nodeId:info.nodeId,epoch:info.epoch,group:owner.group,disposed:!!info.disposed,snapshotId:info.snapshotId,paintId:p.paint&&p.paint.nodeId===info.nodeId?p.paint.id:0},data||{});
      p.total++;p.totals[type]=(p.totals[type]||0)+1;
      function count(key){p.counters[key]=(p.counters[key]||0)+1;}
      if(type==="apply"&&data.productive)count("productiveApply");
      if(type==="cloud"){if(data.path==="scan")count("cloudScan");if(data.pixelsChanged===true)count("cloudPixelsChanged");count(data.reconstruction==="run"?"reconstructionRun":"reconstructionReuse");if(data.path==="sharedReuse")count("sharedReuse");if(data.path==="versionReuse")count("versionReuse");if(p.nativeStartedMs!=null&&owner.group>=0&&owner.group<=5&&(data.projection===0||data.projection===1)){var facet="g"+owner.group+"p"+data.projection;if(data.path==="scan")count("cloudScan."+facet);if(data.pixelsChanged===true)count("cloudPixelsChanged."+facet);count((data.reconstruction==="run"?"reconstructionRun.":"reconstructionReuse.")+facet);}}
      if(p.size===p.capacity)p.dropped++;else p.size++;
      p.events[p.next]=event;p.next=(p.next+1)%p.capacity;
    }catch(_){p.errors++;}
  }
  function cadenceProbeFlow(s,pending){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var owner=cadenceProbeRoot(s,p);if(!owner||p.nodeKey!==null&&owner.info.key!==p.nodeKey)return;
      var flow={id:++p.flowSerial};p.flows.set(pending,flow);cadenceProbeEvent("requestStart",s,{flowId:flow.id,sequence:String(s.sequence),generation:s.generation});
    }catch(_){p.errors++;}
  }
  function cadenceProbeResource(s,pending,buffer,error){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var flow=p.flows.get(pending);cadenceProbeEvent(error?"resourceError":"resourceReady",s,{flowId:flow?flow.id:0,bytes:buffer&&buffer.byteLength||0,samePending:s.pending===pending,sameRevision:pending.revision===s.revision,error:error?String(error&&error.message||error).slice(0,256):null});}catch(_){p.errors++;}
  }
  function cadenceProbeSettle(s,pending){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var flow=p.flows.get(pending);cadenceProbeEvent("requestSettled",s,{flowId:flow?flow.id:0});p.flows.delete(pending);}catch(_){p.errors++;}
  }
  function cadenceProbeDispatch(s,job,buffer){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var owner=cadenceProbeRoot(s,p),flow=s.pending&&p.flows.get(s.pending);if(!owner)return;
      owner.info.job={id:job.id,flowId:flow?flow.id:++p.flowSerial};
      cadenceProbeEvent("dispatch",s,{jobId:job.id,flowId:owner.info.job.flowId,bytes:buffer.byteLength,partitions:s.rasterWorker?s.rasterWorker.count:0,sequence:String(s.sequence),generation:s.generation});
    }catch(_){p.errors++;}
  }
  function cadenceProbeWorker(s,type,result,partition,matched,count){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var owner=cadenceProbeRoot(s,p),job=owner&&owner.info.job;cadenceProbeEvent(type,s,{jobId:result.id,flowId:job&&job.id===result.id?job.flowId:0,partition:partition,matched:!!matched,partitions:count,valid:!!result.valid,error:result.error?String(result.error).slice(0,256):null,workerWorkMs:Number.isFinite(result.workMs)?result.workMs:null});}catch(_){p.errors++;}
  }
  function cadenceProbeOutcome(s,result,outcome){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var owner=cadenceProbeRoot(s,p),job=owner&&owner.info.job;cadenceProbeEvent("resultOutcome",s,{jobId:result&&result.id||job&&job.id||0,flowId:job&&(result==null||result.id==null||job.id===result.id)?job.flowId:0,outcome:outcome,valid:!!(result&&result.valid),error:result&&result.error?String(result.error&&result.error.message||result.error).slice(0,256):null});}catch(_){p.errors++;}
  }
  function cadenceProbeBefore(s){
    if(!cadenceProbeOn())return null;
    try{var owner=cadenceProbeRoot(s,cadenceProbeState),job=owner&&owner.info.job;return {deposits:Number(s.deposits)||0,sequence:String(s.sequence||0n),generation:s.generation==null?null:String(s.generation),jobId:job?job.id:0,flowId:job?job.flowId:0};}catch(_){cadenceProbeState.errors++;return null;}
  }
  function cadenceProbeApplied(s,before,path){
    var p=cadenceProbeState;if(!p||!p.active||!before)return;
    try{var owner=cadenceProbeRoot(s,p);if(!owner)return;var info=owner.info;if(!info.job&&before.jobId)info.job={id:before.jobId,flowId:before.flowId};var job=info.job,sequence=String(s.sequence||0n),generation=s.generation==null?null:String(s.generation),deposits=Number(s.deposits)||0;
      var productive=deposits>before.deposits||generation===before.generation&&BigInt(sequence)>BigInt(before.sequence)||generation!==before.generation&&!!s.frame&&BigInt(sequence)>0n;
      info.snapshotId=++p.snapshotSerial;
      cadenceProbeEvent("apply",s,{snapshotId:info.snapshotId,jobId:job?job.id:0,flowId:job?job.flowId:0,path:path,productive:!!productive,depositsBefore:before.deposits,depositsAfter:deposits,sequenceBefore:before.sequence,sequenceAfter:sequence,generationBefore:before.generation,generationAfter:generation,endSample:s.frame?String(s.frame.endSample):null,particles:s.frame?s.frame.particleCount:0,acquiredMs:s.acquiredMs});
    }catch(_){p.errors++;}
  }
  function cadenceProbeSync(s,buffer){
    var before=cadenceProbeBefore(s),valid=accept(s,buffer);
    if(cadenceProbeOn()){if(valid)cadenceProbeApplied(s,before,"sync");cadenceProbeOutcome(s,{valid:valid},valid?"fallback":"invalid");}
    return valid;
  }
  function cadenceProbeCloud(s,projection,path,changed,reconstruction){
    var p=cadenceProbeState;if(!p||!p.active)return;
    try{var hold=s.cloudPresentation&&s.cloudPresentation[projection];cadenceProbeEvent("cloud",s,{projection:projection,path:path,pixelsChanged:changed,reconstruction:reconstruction,imageVersion:s.imageVersion,colourVersion:s.colourVersion||0,sequence:s.frame?String(s.frame.sequence):null,generation:s.frame&&s.frame.generation!=null?String(s.frame.generation):null,autoscale:!!s.config.autoscale,inputPresent:!!(s.cloudInputPresent&&s.cloudInputPresent[projection]),holdUntil:hold?hold.until:null,advancedMs:s.advancedMs});}catch(_){p.errors++;}
  }
  function cadenceProbePaintTick(s){var p=cadenceProbeState;if(p&&p.active)cadenceProbeEvent("paint",s,{paintTicks:s.paintTicks});}
  function cadenceProbeDispose(s){
    var p=cadenceProbeState;if(!p)return;
    try{var owner=p.active?cadenceProbeRoot(s,p):null,info=owner?owner.info:p.nodes.get(s);if(info)info.disposed=true;if(p.active)cadenceProbeEvent("dispose",s);p.owners.delete(s);(s.details||[]).forEach(function(group){p.owners.delete(group);});}catch(_){if(p.active)p.errors++;}
  }
  function cadenceProbeRead(options){
    var p=cadenceProbeState;if(!p)return {schema:"nebula-cadence-v1",active:false,session:0,capacity:0,total:0,dropped:0,errors:0,totals:{},counters:{},events:[]};
    var events=[];for(var i=0;i<p.size;++i)events.push(Object.assign({},p.events[(p.next-p.size+i+p.capacity)%p.capacity]));
    var out={schema:"nebula-cadence-v1",active:p.active,session:p.session,capacity:p.capacity,total:p.total,dropped:p.dropped,errors:p.errors,lastEventId:p.eventSerial,totals:Object.assign({},p.totals),counters:Object.assign({},p.counters),events:events};
    if(options&&options.clear){p.events=new Array(p.capacity);p.next=p.size=p.total=p.dropped=p.errors=0;p.totals=Object.create(null);p.counters=Object.create(null);}
    return out;
  }
  var cadenceProbeAPI={
    start:function(options){options=options||{};var capacity=Number(options.capacity);capacity=Number.isFinite(capacity)?Math.max(8,Math.min(131072,Math.floor(capacity))):4096;
      var p=cadenceProbeState={active:true,session:++cadenceProbeSession,capacity:capacity,nodeKey:options.nodeKey==null?null:String(options.nodeKey),events:new Array(capacity),next:0,size:0,total:0,dropped:0,errors:0,totals:Object.create(null),counters:Object.create(null),eventSerial:0,nodeSerial:0,flowSerial:0,snapshotSerial:0,paintSerial:0,nodes:new WeakMap(),owners:new WeakMap(),flows:new WeakMap(),paint:null};return {active:true,session:p.session,capacity:p.capacity};},
    stop:function(){if(cadenceProbeState)cadenceProbeState.active=false;return cadenceProbeRead();},
    read:cadenceProbeRead
  };
  var cadenceOriginalApply=applyRasterSnapshot;
  applyRasterSnapshot=function(s,result){var before=cadenceProbeBefore(s),out=cadenceOriginalApply.apply(this,arguments);cadenceProbeApplied(s,before,"worker");return out;};
  var cadenceOriginalPaint=paint;
  paint=function(s){if(!cadenceProbeOn())return cadenceOriginalPaint.apply(this,arguments);var p=cadenceProbeState,previous=p.paint,owner=null;
    try{owner=cadenceProbeRoot(s,p);if(owner){p.paint={id:++p.paintSerial,nodeId:owner.info.nodeId};}}catch(_){p.errors++;}
    try{return cadenceOriginalPaint.apply(this,arguments);}finally{if(cadenceProbeState===p)p.paint=previous;}
  };


  // Proposed native-only bridge. Fixed-duration opt-in, no extra timer or protocol field.
  function cadenceNativeCompact(){
    var p=cadenceProbeState,stamp=cadenceProbeClock();
    if(!p||p.nativeStartedMs==null)return {schema:"nebula-cadence-native-v1",available:true,started:false,active:false};
    var recent=[],characters=0,limit=64,budget=16384;
    var keys=["id","t","type","session","key","nodeId","epoch","group","disposed","snapshotId","paintId","flowId","jobId","partition","matched","partitions","valid","outcome","productive","depositsBefore","depositsAfter","sequenceBefore","sequenceAfter","generationBefore","generationAfter","endSample","particles","acquiredMs","projection","path","pixelsChanged","reconstruction","imageVersion","colourVersion","sequence","generation","autoscale","inputPresent","holdUntil","advancedMs","workerWorkMs","bytes","samePending","sameRevision","paintTicks","error"];
    for(var i=0;i<Math.min(limit,p.size);++i){var source=p.events[(p.next-1-i+p.capacity)%p.capacity],event={};
      keys.forEach(function(key){if(!Object.prototype.hasOwnProperty.call(source,key))return;var value=source[key];if(typeof value==="string")event[key]=value.slice(0,128);else if(value===null||typeof value==="boolean")event[key]=value;else if(typeof value==="number")event[key]=Number.isFinite(value)?value:null;});
      var size=JSON.stringify(event).length;if(characters+size>budget)break;characters+=size;recent.unshift(event);
    }
    return {schema:"nebula-cadence-native-v1",available:true,started:true,active:!!p.active&&stamp<p.nativeDeadlineMs,session:p.session,startedMs:p.nativeStartedMs,deadlineMs:p.nativeDeadlineMs,observedMs:stamp,elapsedMs:Math.max(0,Math.min(stamp,p.nativeDeadlineMs)-p.nativeStartedMs),capacity:p.capacity,total:p.total,dropped:p.dropped,errors:p.errors,totals:Object.assign({},p.totals),counters:Object.assign({},p.counters),recentLimit:limit,recentJSONCharacterBudget:budget,recentOmitted:Math.max(0,p.total-recent.length),recent:recent};
  }
  function cadenceNativeDiagnostics(action){
    if(action==="calibrate"){
      cadenceProbeAPI.start({capacity:4096});
      cadenceProbeState.nativeStartedMs=cadenceProbeClock();cadenceProbeState.nativeDeadlineMs=cadenceProbeState.nativeStartedMs+60000;
      return {cadenceProbe:cadenceNativeCompact()};
    }
    var out=diagnostics();if(action==="read")out.cadenceProbe=cadenceNativeCompact();return out;
  }

  window.ChloraNebulaUI={markup:markup,update:update,openEditor:openEditor,closeEditor:closeEditor,toggleDetail:toggleDetail,openRampEditor:function(key,opener,bandId){var resolvedOpener=opener,resolvedBandId=bandId;if(resolvedBandId===undefined&&typeof opener==="string"){resolvedBandId=opener;resolvedOpener=null;}var s=lookupState(key,resolvedBandId);return !!(s&&openRampEditor(s,resolvedOpener));},closeRampEditor:function(key,bandId){if(!rampEditor)return false;var targetBand=(bandId!==undefined&&bandId!==null&&String(bandId)!=="")?normalizeBandId(bandId):null;var targetKey=(key!==undefined&&key!==null&&typeof key!=="boolean"&&String(key)!=="")?String(key):null;if(targetBand!==null&&((rampEditor.state&&rampEditor.state.bandId)||"")!==targetBand)return false;if(targetKey!==null&&String((rampEditor.state&&rampEditor.state.nodeKey)||"")!==targetKey)return false;closeRampEditor(true);return true;},dispose:dispose,disposeNode:disposeNode,disposeAll:disposeAll,receiveFrame:receiveFrame,diagnostics:cadenceNativeDiagnostics,cadenceProbe:cadenceProbeAPI,formatMenuItems:formatMenuItems,createGpuStage:createGpuStage,GPU_WGSL_BLUR:GPU_WGSL_BLUR,GPU_WGSL_COMPOSITE:GPU_WGSL_COMPOSITE};
}());
