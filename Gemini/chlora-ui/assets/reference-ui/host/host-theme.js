/* Shared appearance preferences. Native preferences own persistence. */
(function () {
  "use strict";
  var current = { themeMode: "light", darkPalette: "graphite" };
  var appliedKey = "", transitionTimer = 0, foregroundAnimations = [];
  var palettes = {
    graphite: { lightness: 39, chroma: 0.055 }
  };
  // Approved light palette B: L=46%, C=.055. Each legacy HSL hue was
  // converted through Oklab first, preserving its perceived hue. The sRGB
  // table is gamut-checked and avoids repeated colour conversion on redraw.
  var lightNodeColors = (
    "744c4a 744c49 744c49 744c48 744c48 744c47 744c47 744c46 744c46 744d45 744d44 734d44 734d43 734d42 734d42 734d41 734e40 734e40 724e3f 724e3e 724f3d 724f3d 714f3c 714f3b " +
    "71503b 70503a 705039 6f5139 6f5138 6e5137 6e5237 6d5236 6d5236 6c5335 6b5335 6b5334 6a5434 695434 695534 685533 675533 665633 665633 655633 645733 635733 635733 625833 " +
    "615833 615833 605934 5f5934 5f5934 5e5934 5d5a34 5d5a35 5c5a35 5c5a35 5b5a35 5b5b36 5a5b36 5a5b36 595b36 595b37 585b37 585c37 575c37 575c38 565c38 565c38 555c38 555c39 " +
    "545d39 545d39 535d3a 535d3a 525d3a 525d3a 525d3b 515e3b 515e3b 505e3c 505e3c 4f5e3c 4f5e3d 4f5e3d 4e5e3d 4e5e3d 4e5e3e 4d5f3e 4d5f3e 4c5f3e 4c5f3f 4c5f3f 4c5f3f 4b5f3f " +
    "4b5f40 4b5f40 4a5f40 4a5f40 4a5f41 495f41 495f41 496041 496041 486042 486042 486042 486042 486042 476043 476043 476043 476043 476043 466043 466043 466044 466044 466044 " +
    "466044 456044 456044 456045 456045 456045 446045 446045 446045 446146 436146 436146 436146 436147 426147 426147 426147 416148 416148 416148 406149 406149 406149 3f614a " +
    "3f614a 3f614a 3e614b 3e614b 3d614c 3d624c 3c624d 3c624d 3c624d 3b624e 3b624f 3a624f 396250 396250 386251 386251 376252 376253 366253 366254 356255 356255 346256 336257 " +
    "336258 326259 326259 31625a 31625b 31625c 30625d 30625d 2f625e 2f625f 2f6260 2f6261 2e6262 2e6262 2e6263 2e6164 2e6165 2e6166 2e6167 2f6168 2f6169 2f6069 30606a 30606b " +
    "31606c 31606d 325f6e 335f6e 335f6f 345e70 355e71 365e71 375e72 385d72 395d73 3a5d73 3b5c74 3c5c74 3c5c75 3d5b75 3e5b75 3f5b76 405b76 415a76 425a76 435a76 435977 445977 " +
    "455977 465977 465877 475877 485877 485877 495877 4a5777 4a5777 4b5777 4b5777 4c5777 4c5777 4d5677 4d5677 4d5677 4e5677 4e5677 4f5677 4f5677 4f5677 505577 505577 505577 " +
    "505577 515577 515577 525577 525576 535476 535476 545476 545476 555476 555476 565376 565375 575375 575375 585375 585375 595274 595274 5a5274 5a5274 5b5274 5b5273 5c5173 " +
    "5c5173 5c5173 5d5172 5d5172 5e5172 5e5172 5f5071 5f5071 605071 605070 605070 615070 61506f 624f6f 624f6f 624f6f 634f6e 634f6e 644f6e 644f6d 644f6d 654f6d 654e6c 654e6c " +
    "664e6c 664e6b 664e6b 664e6b 674e6a 674e6a 674e6a 684e69 684d69 684d69 684d68 694d68 694d68 694d68 694d67 6a4d67 6a4d67 6a4d66 6a4d66 6b4d66 6b4d65 6b4c65 6b4c64 6c4c64 " +
    "6c4c64 6c4c63 6c4c63 6d4c62 6d4c62 6d4c62 6d4c61 6e4c61 6e4c60 6e4c60 6e4c5f 6f4c5f 6f4c5e 6f4b5e 6f4b5d 704b5d 704b5c 704b5c 704b5b 704b5b 714b5a 714b5a 714b59 714b58 " +
    "714b58 724b57 724b57 724b56 724b55 724b55 734b54 734b54 734b53 734b52 734b52 734b51 734b51 734b50 734b4f 744b4f 744b4e 744b4d 744b4d 744b4c 744c4c 744c4b 744c4b 744c4a"
  ).split(" ");
  var MAX_FOREGROUND_ANIMATIONS = 160, SVG_NS = "http://www.w3.org/2000/svg";
  var SKIP_TAGS = {
    CANVAS: 1, SVG: 1, IMG: 1, VIDEO: 1, AUDIO: 1, IFRAME: 1,
    SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, BR: 1, HR: 1, SOURCE: 1, TRACK: 1
  };
  var FORM_TAGS = { INPUT: 1, TEXTAREA: 1, SELECT: 1, OUTPUT: 1 };
  var SKIP_IDS = { graphGrid: 1, graphWorld: 1, graphCanvas: 1, graphStage: 1, graphView: 1 };
  function validMode(value) {
    return value === "dark" || value === "foundry-dark" ? "dark" : "light";
  }
  function baseMode(mode) {
    return validMode(mode);
  }
  function isDarkMode(mode) {
    return validMode(mode) === "dark";
  }
  function validPalette() {
    return "graphite";
  }
  function hasClass(element, name) {
    if (!element) return false;
    if (element.classList && typeof element.classList.contains === "function") return element.classList.contains(name);
    if (typeof element.className === "string") return (" " + element.className + " ").indexOf(" " + name + " ") >= 0;
    return false;
  }
  function safeClosest(element, selector) {
    if (!element || typeof element.closest !== "function") return null;
    try { return element.closest(selector); } catch (_) { return null; }
  }
  function hasAncestorSvg(element) {
    var svg = safeClosest(element, "svg");
    if (svg) return true;
    var p = element.parentElement || element.parentNode;
    while (p) {
      if (p.namespaceURI === SVG_NS || (typeof p.tagName === "string" && p.tagName.toUpperCase() === "SVG")) return true;
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function isInsideCollapsedBrowser(element) {
    if (safeClosest(element, ".browser.collapsed")) return true;
    var p = element;
    while (p) {
      if (hasClass(p, "browser") && hasClass(p, "collapsed")) return true;
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function isInExcludedThemeRegion(element) {
    if (safeClosest(element, ".graph-node.is-analyzer, .graph-node.is-level-meter, .graph-node.is-spectrogram, .graph-node.is-nebula, .graph-node.device-io-node, .graph-preset-card-preview, .nebula-editor, .spectrogram-editor, .stack-editor, .ir-editor-overlay, .ir-editor, .fgp-editor, .fgp-source-editor, .fg-repair, .meris-backdrop, #storageItems")) return true;
    var p = element;
    while (p) {
      if (p.id === "storageItems") return true;
      if (p.inert === true || (typeof p.hasAttribute === "function" && p.hasAttribute("inert"))) return true;
      if (hasClass(p, "graph-preset-card-preview") || hasClass(p, "nebula-editor") || hasClass(p, "spectrogram-editor") ||
          hasClass(p, "stack-editor") || hasClass(p, "ir-editor-overlay") || hasClass(p, "ir-editor") ||
          hasClass(p, "fgp-editor") || hasClass(p, "fgp-source-editor") || hasClass(p, "fg-repair") ||
          hasClass(p, "meris-backdrop")) return true;
      if (hasClass(p, "graph-node") && (hasClass(p, "is-analyzer") || hasClass(p, "is-level-meter") ||
          hasClass(p, "is-spectrogram") || hasClass(p, "is-nebula") || hasClass(p, "device-io-node"))) return true;
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function shouldSkipSubtree(element, tag) {
    if (!element) return true;
    if (element.hidden === true || element.inert === true ||
        (typeof element.hasAttribute === "function" && (element.hasAttribute("hidden") || element.hasAttribute("inert")))) return true;
    if (element.style && element.style.display === "none") return true;
    if (element.namespaceURI === SVG_NS || tag === "SVG" || SKIP_TAGS[tag]) return true;
    if (tag === "DIALOG" && !(element.open === true || (typeof element.hasAttribute === "function" && element.hasAttribute("open")))) return true;
    if (element.id === "storageItems") return true;
    if (hasClass(element, "graph-preset-editor") && typeof element.getAttribute === "function" && element.getAttribute("aria-hidden") === "true") return true;
    if (hasClass(element, "graph-preset-card-preview") || hasClass(element, "nebula-editor") || hasClass(element, "spectrogram-editor") ||
        hasClass(element, "stack-editor") || hasClass(element, "ir-editor-overlay") || hasClass(element, "ir-editor") ||
        hasClass(element, "fgp-editor") || hasClass(element, "fgp-source-editor") || hasClass(element, "fg-repair") ||
        hasClass(element, "meris-backdrop")) return true;
    if ((hasClass(element, "node-library") || hasClass(element, "graph-presets-library") || hasClass(element, "node-library-family")) &&
        !hasClass(element, "is-active")) return true;
    if (hasClass(element, "browser") && hasClass(element, "collapsed")) return true;
    if (hasClass(element, "graph-node") && (hasClass(element, "is-analyzer") || hasClass(element, "is-level-meter") ||
        hasClass(element, "is-spectrogram") || hasClass(element, "is-nebula") || hasClass(element, "device-io-node"))) return true;
    var body = document.body;
    if (body) {
      var inGraphMode = hasClass(body, "mode-graph") || hasClass(body, "surface-graph");
      if (element.id === "workspace" && hasClass(body, "mode-graph")) return true;
      if (element.id === "graphView" && hasClass(body, "mode-strip")) return true;
      if (element.id === "nodeBrowser" && hasClass(body, "mode-strip") && !inGraphMode) return true;
      if (element.id === "repairWorkspace" && !hasClass(body, "mode-repair") && !hasClass(body, "fg-repair-active")) return true;
      if (inGraphMode && (element.id === "routing" || hasClass(element, "insert-bay") || hasClass(element, "mixer") ||
          hasClass(element, "io-master") || hasClass(element, "strip-only") || hasClass(element, "strip-mode-group"))) return true;
    }
    return false;
  }
  function isClippedByScrollAncestor(element, rect, clipCache) {
    if (!rect || typeof getComputedStyle !== "function") return false;
    var p = element.parentElement || element.parentNode;
    while (p && p !== document.body && p !== document.documentElement) {
      if (p.nodeType === 1 && typeof p.getBoundingClientRect === "function") {
        var clipRect = clipCache ? clipCache.get(p) : undefined;
        if (clipRect === undefined) {
          var style = getComputedStyle(p);
          var ovY = style && style.overflowY, ovX = style && style.overflowX;
          var clips = ovY === "auto" || ovY === "scroll" || ovY === "hidden" || ovY === "clip" ||
            ovX === "auto" || ovX === "scroll" || ovX === "hidden" || ovX === "clip";
          clipRect = clips ? p.getBoundingClientRect() : null;
          if (clipCache) clipCache.set(p, clipRect);
        }
        if (clipRect && clipRect.width > 0 && clipRect.height > 0 &&
            (rect.bottom <= clipRect.top || rect.top >= clipRect.bottom ||
             rect.right <= clipRect.left || rect.left >= clipRect.right)) {
          return true;
        }
      }
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function isInOpenDialog(element) {
    if (safeClosest(element, "dialog[open]")) return true;
    var p = element;
    while (p) {
      if (typeof p.tagName === "string" && p.tagName.toUpperCase() === "DIALOG" &&
          (p.open === true || (typeof p.hasAttribute === "function" && p.hasAttribute("open")))) return true;
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function isInTopbar(element) {
    if (safeClosest(element, ".topbar")) return true;
    var p = element;
    while (p) {
      if (hasClass(p, "topbar")) return true;
      p = p.parentElement || p.parentNode;
    }
    return false;
  }
  function hasDirectText(element) {
    var nodes = element.childNodes;
    if (!nodes || typeof nodes.length !== "number") return false;
    for (var i = 0; i < nodes.length; ++i) {
      var node = nodes[i];
      if (node && node.nodeType === 3 && /\S/.test(node.nodeValue || "")) return true;
    }
    return false;
  }
  function hasDirectSvgIcon(element) {
    var nodes = element.childNodes || element.children;
    if (!nodes || typeof nodes.length !== "number") return false;
    for (var i = 0; i < nodes.length; ++i) {
      var node = nodes[i];
      if (node && (node.namespaceURI === SVG_NS ||
          (typeof node.tagName === "string" && node.tagName.toUpperCase() === "SVG"))) return true;
    }
    return false;
  }
  function isIconButton(element, tag, rect) {
    var role = typeof element.getAttribute === "function" ? element.getAttribute("role") : element.role;
    if (tag !== "BUTTON" && tag !== "A" && role !== "button") return false;
    if (rect && rect.width * rect.height > 65536) return false;
    return hasDirectSvgIcon(element);
  }
  function isForegroundCandidate(element, vw, vh, clipCache, prunedAncestors, inTopbar) {
    if (!element || element === document.body || typeof element.animate !== "function") return false;
    if (element.namespaceURI === SVG_NS) return false;
    if (element.id && SKIP_IDS[element.id]) return false;
    var hasTag = typeof element.tagName === "string";
    var tag = hasTag ? element.tagName.toUpperCase() : "";
    var iconCandidate = false;
    if (hasTag) {
      if (SKIP_TAGS[tag]) return false;
      if (FORM_TAGS[tag]) {
        if (tag === "INPUT" && String(element.type || "").toLowerCase() === "hidden") return false;
      } else if (!hasDirectText(element)) {
        var role = typeof element.getAttribute === "function" ? element.getAttribute("role") : element.role;
        if ((tag !== "BUTTON" && tag !== "A" && role !== "button") || !hasDirectSvgIcon(element)) return false;
        iconCandidate = true;
      }
    }
    if (hasClass(element, "graph-group-frame")) return false;
    if (!prunedAncestors) {
      if (isInsideCollapsedBrowser(element) || isInExcludedThemeRegion(element)) return false;
      if (hasTag && hasAncestorSvg(element)) return false;
    }
    if (vw > 0 && vh > 0 && typeof element.getBoundingClientRect === "function") {
      var rect = element.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0 ||
          rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw ||
          rect.width * rect.height > vw * vh * 0.5) return false;
      if (iconCandidate && rect.width * rect.height > 65536) return false;
      if (!inTopbar && isClippedByScrollAncestor(element, rect, clipCache)) return false;
    } else if (!element.getClientRects || !element.getClientRects().length) {
      return false;
    }
    return true;
  }
  function captureForeground() {
    if (!document.body || typeof getComputedStyle !== "function") return [];
    var rawVw = Number(window.innerWidth) || 0, rawVh = Number(window.innerHeight) || 0;
    var zoom = document.body.style ? parseFloat(document.body.style.zoom) : 1;
    var invZoom = zoom > 0 ? 1 / zoom : 1;
    // Standard CSS zoom (modern WebKit/Chromium) already scales getBoundingClientRect()
    // into visual viewport pixels matching innerWidth/innerHeight; legacy unscaled rects
    // report CSS pixels and need 1 / zoom. Detect the live coordinate space directly.
    if (zoom > 0 && Math.abs(zoom - 1) > 1e-3 && typeof document.body.getBoundingClientRect === "function") {
      var bodyRect = document.body.getBoundingClientRect();
      var bodyCssW = Number(document.body.offsetWidth) || 0;
      if (bodyRect && bodyRect.width > 0 && bodyCssW > 0) {
        var rectScale = bodyRect.width / bodyCssW;
        if (Math.abs(rectScale - zoom) < Math.abs(rectScale - 1)) invZoom = 1;
      }
    }
    var vw = rawVw * invZoom, vh = rawVh * invZoom;
    var clipCache = typeof WeakMap === "function" ? new WeakMap() : null;
    var dialogItems = [], topbarItems = [], bodyItems = [];
    var bodyChildren = document.body.children;
    if (bodyChildren && typeof bodyChildren.length === "number" && bodyChildren.length > 0) {
      var stack = [];
      for (var c = bodyChildren.length - 1; c >= 0; --c) {
        stack.push({ el: bodyChildren[c], inDialog: false, inTopbar: false, inBodyOnly: false });
      }
      while (stack.length) {
        var frame = stack.pop();
        var el = frame.el;
        if (!el) continue;
        var tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
        if (shouldSkipSubtree(el, tag)) continue;
        var inDialog = frame.inDialog || (tag === "DIALOG" && (el.open === true || (typeof el.hasAttribute === "function" && el.hasAttribute("open"))));
        var inTopbar = frame.inTopbar || hasClass(el, "topbar");
        var inBodyOnly = frame.inBodyOnly || el.id === "graphCanvas" || el.id === "graphWorld" || el.id === "workspace" || el.id === "nodeBrowser";
        if (inBodyOnly && !inDialog && !inTopbar && bodyItems.length >= MAX_FOREGROUND_ANIMATIONS) continue;
        if (hasClass(el, "graph-node") && vw > 0 && vh > 0 && typeof el.getBoundingClientRect === "function") {
          var nodeRect = el.getBoundingClientRect();
          if (!nodeRect || nodeRect.width <= 0 || nodeRect.height <= 0 ||
              nodeRect.bottom < 0 || nodeRect.top > vh || nodeRect.right < 0 || nodeRect.left > vw) continue;
        }
        if ((inDialog || inTopbar || bodyItems.length < MAX_FOREGROUND_ANIMATIONS) &&
            isForegroundCandidate(el, vw, vh, clipCache, true, inTopbar)) {
          if (inDialog) dialogItems.push(el);
          else if (inTopbar) topbarItems.push(el);
          else bodyItems.push(el);
        }
        var kids = el.children;
        if (kids && kids.length) {
          if (inBodyOnly && !inDialog && !inTopbar && bodyItems.length >= MAX_FOREGROUND_ANIMATIONS) continue;
          for (var k = kids.length - 1; k >= 0; --k) {
            stack.push({ el: kids[k], inDialog: inDialog, inTopbar: inTopbar, inBodyOnly: inBodyOnly });
          }
        }
      }
    } else if (document.body.querySelectorAll) {
      var all = document.body.querySelectorAll("*");
      for (var i = 0; i < all.length; ++i) {
        var element = all[i];
        var elemInTopbar = isInTopbar(element);
        if (!isForegroundCandidate(element, vw, vh, clipCache, false, elemInTopbar)) continue;
        if (isInOpenDialog(element)) dialogItems.push(element);
        else if (elemInTopbar) topbarItems.push(element);
        else bodyItems.push(element);
      }
    }
    var ordered = dialogItems.concat(topbarItems, bodyItems);
    if (ordered.length > MAX_FOREGROUND_ANIMATIONS) ordered.length = MAX_FOREGROUND_ANIMATIONS;
    return ordered.map(function (element) { return {element:element, color:getComputedStyle(element).color}; });
  }
  function animateForeground(snapshot) {
    // Read every destination before starting animations; descendant keyframes
    // must never use an ancestor's partially interpolated foreground color.
    var targets = snapshot.map(function (item) {
      var color = getComputedStyle(item.element).color, hasCssColor = false;
      if (item.element.getAnimations) item.element.getAnimations().forEach(function (animation) {
        if (animation.transitionProperty === "color") {
          hasCssColor = true;
          if (animation.effect) {
            var frames = animation.effect.getKeyframes();
            if (frames.length) color = frames[frames.length - 1].color || color;
          }
        }
      });
      return { color: color, hasCssColor: hasCssColor };
    });
    for (var index = 0; index < snapshot.length && foregroundAnimations.length < MAX_FOREGROUND_ANIMATIONS; ++index) {
      var item = snapshot[index], target = targets[index];
      if (target.hasCssColor || item.color === target.color) continue;
      foregroundAnimations.push(item.element.animate([{color:item.color}, {color:target.color}],
        {duration:320, easing:"cubic-bezier(.4,0,.2,1)"}));
    }
  }
  var HEAVY_GRAPH_NODE_LIMIT = 18, HEAVY_GRAPH_OVERLAY_NODE_LIMIT = 12, HEAVY_GRAPH_ANALYZER_OVERLAY_LIMIT = 3;
  function isVisibleNodeElement(el) {
    if (!el) return false;
    if (el.hidden === true || el.inert === true) return false;
    if (typeof el.hasAttribute === "function" && (el.hasAttribute("hidden") || el.hasAttribute("inert"))) return false;
    if (el.style && el.style.display === "none") return false;
    if (typeof el.getAttribute === "function" && el.getAttribute("aria-hidden") === "true") return false;
    return true;
  }
  function isOpenHeavyOverlay(el) {
    if (!isVisibleNodeElement(el) || hasClass(el, "is-closing")) return false;
    if (!(hasClass(el, "stack-editor") || hasClass(el, "ir-editor-overlay") ||
        hasClass(el, "spectrogram-editor") || hasClass(el, "nebula-editor"))) return false;
    var parent = el.parentElement || el.parentNode;
    if (parent && parent !== document.body && parent !== document.documentElement) {
      if (!isVisibleNodeElement(parent) || hasClass(parent, "is-closing")) return false;
    }
    return true;
  }
  function isAnalyzerGraphNode(el) {
    return hasClass(el, "is-analyzer") || hasClass(el, "is-spectrogram") ||
      hasClass(el, "is-level-meter") || hasClass(el, "is-nebula");
  }
  function isHeavyGraphScene() {
    var body = document.body;
    if (!body) return false;
    if (!(hasClass(body, "mode-graph") || hasClass(body, "surface-graph"))) return false;
    var visibleNodes = 0, visibleAnalyzers = 0, heavyOverlays = 0;
    if (typeof document.querySelectorAll === "function") {
      var overlays = document.querySelectorAll(".stack-editor, .ir-editor-overlay, .spectrogram-editor, .nebula-editor");
      for (var o = 0; o < overlays.length; ++o) {
        if (isOpenHeavyOverlay(overlays[o])) {
          ++heavyOverlays;
          if (heavyOverlays >= 2) return true;
        }
      }
      var nodes = document.querySelectorAll(".graph-node");
      for (var n = 0; n < nodes.length; ++n) {
        var node = nodes[n];
        if (!isVisibleNodeElement(node) || hasClass(node, "graph-node-exit")) continue;
        ++visibleNodes;
        if (visibleNodes >= HEAVY_GRAPH_NODE_LIMIT) return true;
        if (heavyOverlays >= 1 && visibleNodes >= HEAVY_GRAPH_OVERLAY_NODE_LIMIT) return true;
        if (heavyOverlays >= 1 && isAnalyzerGraphNode(node)) {
          ++visibleAnalyzers;
          if (visibleAnalyzers >= HEAVY_GRAPH_ANALYZER_OVERLAY_LIMIT) return true;
        }
      }
      return false;
    }
    var bodyChildren = body.children;
    if (!bodyChildren || !bodyChildren.length) return false;
    var stack = [];
    for (var c = bodyChildren.length - 1; c >= 0; --c) stack.push(bodyChildren[c]);
    while (stack.length) {
      var el = stack.pop();
      if (!isVisibleNodeElement(el)) continue;
      if (isOpenHeavyOverlay(el)) {
        ++heavyOverlays;
        if (heavyOverlays >= 2) return true;
        if (visibleNodes >= HEAVY_GRAPH_OVERLAY_NODE_LIMIT) return true;
        if (visibleAnalyzers >= HEAVY_GRAPH_ANALYZER_OVERLAY_LIMIT) return true;
        continue;
      }
      if (hasClass(el, "graph-node")) {
        if (!hasClass(el, "graph-node-exit")) {
          ++visibleNodes;
          if (visibleNodes >= HEAVY_GRAPH_NODE_LIMIT) return true;
          if (heavyOverlays >= 1 && visibleNodes >= HEAVY_GRAPH_OVERLAY_NODE_LIMIT) return true;
          if (isAnalyzerGraphNode(el)) {
            ++visibleAnalyzers;
            if (heavyOverlays >= 1 && visibleAnalyzers >= HEAVY_GRAPH_ANALYZER_OVERLAY_LIMIT) return true;
          }
        }
        continue;
      }
      var kids = el.children;
      if (kids && kids.length) {
        for (var k = kids.length - 1; k >= 0; --k) stack.push(kids[k]);
      }
    }
    return false;
  }
  function stopForeground() {
    foregroundAnimations.forEach(function (animation) { animation.cancel(); });
    foregroundAnimations = [];
  }
  function apply(state, options) {
    state = state || {};
    var mode = validMode(state.themeMode), palette = validPalette(state.darkPalette);
    var key = mode + "/" + palette;
    var instant = options && options.animate === false;
    if (key === appliedKey && !instant) return false;
    var root = document.documentElement, snapshot = [];
    var modeChanged = appliedKey && mode !== current.themeMode;
    if (root.classList && (instant || modeChanged)) {
      var animate = !instant && document.body &&
        !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) &&
        !isHeavyGraphScene();
      if (animate) snapshot = captureForeground();
      stopForeground();
      if (transitionTimer) clearTimeout(transitionTimer);
      transitionTimer = 0;
      if (animate) {
        root.classList.add("theme-changing");
        transitionTimer = setTimeout(function () {
          root.classList.remove("theme-changing"); stopForeground(); transitionTimer = 0;
        }, 380);
      } else root.classList.remove("theme-changing");
    }
    if (key === appliedKey) return false;
    appliedKey = key;
    current = { themeMode: mode, darkPalette: palette };
    var base = baseMode(mode);
    root.dataset.theme = base;
    delete root.dataset.themeVariant;
    root.dataset.themePreset = base;
    root.dataset.darkPalette = palette;
    root.style.colorScheme = base;
    if (snapshot.length) animateForeground(snapshot);
    return true;
  }
  function nodeColor(hue) {
    hue = Number(hue);
    hue = Number.isFinite(hue) ? ((hue % 360) + 360) % 360 : 0;
    var p = palettes[current.darkPalette];
    // Perceptual lightness/chroma keep generated headers as quiet as built-ins.
    // The existing instance identity continues to select the same hue role.
    return current.themeMode === "dark"
      ? "oklch(" + p.lightness + "% " + p.chroma + " " + hue + ")"
      : "#" + lightNodeColors[Math.round(hue) % 360];
  }
  window.ChloraTheme = { apply: apply, validMode: validMode,
    validPalette: validPalette, baseMode: baseMode, isDarkMode: isDarkMode,
    nodeColor: nodeColor };
  apply(window.__MC_HOST_BOOT_THEME__ || {});
})();
