/* Global typography preferences. Native preferences own persistence; fonts are bundled offline. */
(function () {
  "use strict";
  var fallback = 'sans-serif';
  var families = {
    "charm": '"Charm", ' + fallback,
    "caveat": '"Chlora Caveat", ' + fallback,
    "kalam": '"Chlora Kalam", ' + fallback,
    "courgette": '"Chlora Courgette", ' + fallback,
    "merienda": '"Chlora Merienda", ' + fallback,
    "fraunces": '"Chlora Fraunces", ' + fallback,
    "lora": '"Chlora Lora", ' + fallback,
    "manrope": '"Chlora Manrope", ' + fallback,
    "space": '"Chlora Space", ' + fallback,
    "barlow-condensed": '"Chlora Barlow Condensed", ' + fallback,
    "system": '-apple-system, BlinkMacSystemFont, "Segoe UI", ' + fallback,
    "mono": 'ui-monospace, "SF Mono", Menlo, ' + fallback
  };
  var current = "";
  function valid(value, title) {
    if (["inter", "plex", "noto-sc", "noto-jp", "great-vibes", "allura", "parisienne", "sacramento", "dancing-script"].indexOf(value) >= 0) return "system";
    return Object.prototype.hasOwnProperty.call(families, value) ? value : (title ? "charm" : "original");
  }
  function apply(state) {
    var title = valid(state.titleFont, true), body = valid(state.bodyFont, false);
    var key = title + "/" + body;
    if (key === current) return;
    current = key;
    var style = document.documentElement.style;
    style.setProperty("--font-title", families[title]);
    style.setProperty("--font", families[body] || families.charm);
    style.setProperty("--font-detail", families[body] || families.system);
    if (body === "original") style.removeProperty("--font-ui");
    else style.setProperty("--font-ui", families[body]);
    // Font loading can change dialog wrapping; request one bounded reflow after loading.
    if (document.fonts) document.fonts.ready.then(function () { window.dispatchEvent(new Event("resize")); });
  }
  var pickers = [], openPicker = null, listenersBound = false;
  var mountedSelects = typeof WeakSet === "function" ? new WeakSet() : null;
  var observedHiddenNodes = typeof WeakSet === "function" ? new WeakSet() : null;
  var hiddenObserverActive = false;
  var selectScanDirty = true;
  var settingsDialogWasOpen = false;
  var domSelectObserver = null;
  var hiddenObserver = typeof MutationObserver === "function"
    ? new MutationObserver(function () {
        selectScanDirty = true;
        if (mountEligiblePickers()) syncPickers();
      })
    : null;
  function nodeMayContainSelect(node) {
    if (!node || node.nodeType !== 1) return false;
    var tag = node.tagName;
    if (tag === "SELECT" || tag === "DIALOG") return true;
    if (node.id === "settingsDialog") return true;
    if (typeof node.closest === "function" && node.closest("dialog")) {
      if (node.classList && (node.classList.contains("font-picker") || node.classList.contains("font-picker-list"))) return false;
      return true;
    }
    return false;
  }
  function ensureDomSelectObserver() {
    if (domSelectObserver || typeof MutationObserver !== "function" || !document.body) return;
    domSelectObserver = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; ++i) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; ++j) {
          if (nodeMayContainSelect(added[j])) {
            selectScanDirty = true;
            return;
          }
        }
      }
    });
    domSelectObserver.observe(document.body, { childList: true, subtree: true });
  }
  function pointerCanNavigate(p, e) {
    var hasCoords = e && typeof e.clientX === "number" && typeof e.clientY === "number";
    if (!hasCoords) return !p.keyboardOwnsFocus;
    var x = e.clientX, y = e.clientY;
    if (p.lastPointerX === null || p.lastPointerY === null) {
      p.lastPointerX = x; p.lastPointerY = y;
      return !p.keyboardOwnsFocus;
    }
    if (Math.abs(x - p.lastPointerX) < 1 && Math.abs(y - p.lastPointerY) < 1) return false;
    p.lastPointerX = x; p.lastPointerY = y;
    p.keyboardOwnsFocus = false;
    return true;
  }
  function optionsMatchCached(p, opts) {
    var len = opts ? opts.length : 0;
    if (!p._optVals || p._optVals.length !== len) return false;
    for (var i = 0; i < len; ++i) {
      var o = opts[i];
      if (o.value !== p._optVals[i] || o.textContent !== p._optTexts[i]) return false;
    }
    return true;
  }
  function isMountedSelect(select) {
    return mountedSelects ? mountedSelects.has(select) : !!select._chloraPickerMounted;
  }
  function markMountedSelect(select) {
    if (mountedSelects) mountedSelects.add(select);
    else select._chloraPickerMounted = true;
  }
  function observeHiddenAncestors(select) {
    if (!hiddenObserver) return;
    var node = select;
    while (node && node.nodeType === 1) {
      if (node.hasAttribute("hidden") && (!observedHiddenNodes || !observedHiddenNodes.has(node))) {
        if (observedHiddenNodes) observedHiddenNodes.add(node);
        hiddenObserver.observe(node, { attributes: true, attributeFilter: ["hidden"] });
        hiddenObserverActive = true;
      }
      node = node.parentElement;
    }
  }
  function closePickers() {
    if (!openPicker) return;
    openPicker.list.hidden = true;
    openPicker.button.setAttribute("aria-expanded", "false");
    openPicker.button.removeAttribute("aria-activedescendant");
    openPicker = null;
  }
  function syncRows(p) {
    var opts = p.select.options;
    if (optionsMatchCached(p, opts)) return;
    var len = opts ? opts.length : 0;
    if (openPicker === p) closePickers();
    var vals = new Array(len), texts = new Array(len), rows = new Array(len);
    var isRef = p.select.hasAttribute("data-reference-picker");
    for (var i = 0; i < len; ++i) {
      (function (idx) {
        var option = opts[idx];
        vals[idx] = option.value;
        texts[idx] = option.textContent;
        var row = document.createElement("button"); row.type = "button"; row.tabIndex = -1;
        row.className = "font-picker-option"; row.id = p.list.id + "-" + (isRef ? idx : option.value);
        row.setAttribute("role", "option"); row.textContent = option.textContent;
        if (p.fontPreview) row.style.fontFamily = families[option.value] || families.system;
        row.addEventListener("click", function (e) { e.preventDefault(); choose(p, idx); });
        row.addEventListener("pointermove", function (e) {
          if (openPicker === p && pointerCanNavigate(p, e) && !row.classList.contains("is-active")) highlight(p, idx);
        });
        rows[idx] = row;
      })(i);
    }
    p._optVals = vals;
    p._optTexts = texts;
    p.lastIndex = null;
    p.rows = rows;
    p.list.replaceChildren.apply(p.list, p.rows);
  }
  function mountSelectPicker(select) {
    var dialog = select.closest("dialog");
    if (!dialog) return false;
    var label = select.getAttribute("aria-label");
    var fontPreview = select.id === "settingTitleFont" || select.id === "settingBodyFont";
    var wrap = document.createElement("span"); wrap.className = "font-picker";
    var button = document.createElement("button"); button.type = "button";
    button.id = select.id + "Button";
    button.className = "font-picker-trigger";
    button.setAttribute("role", "combobox");
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    var list = document.createElement("span"); list.className = "font-picker-list";
    list.id = select.id + "List"; list.hidden = true;
    list.setAttribute("role", "listbox"); list.setAttribute("aria-label", label + " choices");
    button.setAttribute("aria-controls", list.id);
    var p = {select:select, button:button, list:list, rows:[], index:0,
      fontPreview:fontPreview, dialog:dialog, keyboardOwnsFocus:false,
      lastPointerX:null, lastPointerY:null, _optVals:null, _optTexts:null};
    list.addEventListener("pointerleave", function () {
      if (openPicker === p && !p.keyboardOwnsFocus) highlight(p, p.index, false);
    });
    button.addEventListener("click", function (e) {
      e.preventDefault(); if (openPicker === p) closePickers(); else open(p, false);
    });
    select.hidden = true; select.tabIndex = -1; select.setAttribute("aria-hidden", "true");
    select.parentNode.insertBefore(wrap, select.nextSibling);
    wrap.appendChild(button); p.dialog.appendChild(list);
    markMountedSelect(select);
    pickers.push(p);
    return true;
  }
  function mountEligiblePickers() {
    selectScanDirty = false;
    var added = false, pendingHidden = false;
    // Every Settings choice uses the same in-app menu. Reference pickers inside
    // [hidden] subtrees mount lazily once unhidden so closed chrome never
    // shadows visible Settings pickers.
    document.querySelectorAll("#settingsDialog select, select[data-reference-picker]").forEach(function (select) {
      if (isMountedSelect(select)) return;
      if (!select.closest("#settingsDialog") && select.closest("[hidden]")) {
        pendingHidden = true;
        observeHiddenAncestors(select);
        return;
      }
      if (mountSelectPicker(select)) added = true;
    });
    if (!pendingHidden && hiddenObserver && hiddenObserverActive) {
      hiddenObserver.disconnect();
      hiddenObserverActive = false;
      observedHiddenNodes = typeof WeakSet === "function" ? new WeakSet() : null;
    }
    return added;
  }
  function syncPickers() {
    if (listenersBound) {
      var settingsDlg = typeof document.getElementById === "function" ? document.getElementById("settingsDialog") : null;
      var settingsOpen = !!(settingsDlg && settingsDlg.open);
      if (settingsOpen && !settingsDialogWasOpen) selectScanDirty = true;
      settingsDialogWasOpen = settingsOpen;
      if (selectScanDirty) mountEligiblePickers();
    }
    pickers.forEach(function (p) {
      if (p.select.hasAttribute("data-reference-picker") || !p.rows.length) syncRows(p);
      p.button.disabled = p.select.disabled;
      if (p.select.disabled && openPicker === p) closePickers();
      if (p.lastValue === p.select.value && p.lastIndex === p.select.selectedIndex) return;
      p.lastValue = p.select.value;
      var selected = p.lastIndex = p.select.selectedIndex;
      p.button.textContent = p.select.options[selected] ? p.select.options[selected].textContent : "";
      if (p.fontPreview) p.button.style.fontFamily = families[p.select.value] || families.system;
      p.rows.forEach(function (row, i) {
        row.setAttribute("aria-selected", String(i === selected));
      });
    });
  }
  function highlight(p, index, active) {
    if (!p.rows.length) return;
    p.index = (index + p.rows.length) % p.rows.length;
    p.rows.forEach(function (row, i) { row.classList.toggle("is-active", active !== false && i === p.index); });
    p.button.setAttribute("aria-activedescendant", p.rows[p.index].id);
    var row = p.rows[p.index];
    if (row.offsetTop < p.list.scrollTop) p.list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > p.list.scrollTop + p.list.clientHeight)
      p.list.scrollTop = row.offsetTop + row.offsetHeight - p.list.clientHeight;
  }
  function place(p) {
    // Batch all read-only geometry upfront before writing any inline styles
    // so we never trigger interleaved style-write -> layout-read reflows.
    var dialog = p.dialog.getBoundingClientRect();
    var button = p.button.getBoundingClientRect();
    var dialogOffsetW = p.dialog.offsetWidth;
    var dialogClientW = p.dialog.clientWidth;
    var buttonOffsetW = p.fontPreview ? 0 : p.button.offsetWidth;
    var listScrollH = p.list.scrollHeight;
    var listOffsetW = p.list.offsetWidth;
    var listOffsetH = p.list.offsetHeight;
    var winH = window.innerHeight;

    var scale = dialog.width / dialogOffsetW || 1;
    var below = (Math.min(dialog.bottom, winH) - button.bottom) / scale - 12;
    var above = (button.top - Math.max(dialog.top, 0)) / scale - 12;
    var desiredHeight = Math.min(320, listScrollH);
    var up = below < desiredHeight && above > below;
    var height = Math.max(40, Math.min(320, up ? above : below));
    var targetWidth = Math.min(p.fontPreview ? 260 : buttonOffsetW, dialogClientW - 24);
    var renderedW = (p.fontPreview && listOffsetW > 0 && listOffsetW <= targetWidth) ? listOffsetW : targetWidth;
    var borderV = (listOffsetH > 0 && listScrollH > 0 && listOffsetH >= listScrollH && listOffsetH - listScrollH <= 8)
      ? (listOffsetH - listScrollH) : 0;
    var renderedH = Math.min(height, listScrollH > 0 ? (listScrollH + borderV) : listOffsetH);
    var leftPx = Math.max(8, Math.min((button.left - dialog.left) / scale, dialogClientW - renderedW - 8));
    var topPx = up ? ((button.top - dialog.top) / scale - renderedH - 5)
                   : ((button.bottom - dialog.top) / scale + 5);

    p.list.style.maxHeight = height + "px";
    p.list.style.width = targetWidth + "px";
    p.list.style.left = leftPx + "px";
    p.list.style.top = topPx + "px";
  }
  function open(p, keyboard) {
    if (p.select.disabled || p.rows.length === 0) return;
    closePickers(); openPicker = p;
    p.keyboardOwnsFocus = !!keyboard;
    p.lastPointerX = null;
    p.lastPointerY = null;
    p.list.hidden = false;
    p.button.setAttribute("aria-expanded", "true");
    place(p);
    // Selection is a checkmark; only the current pointer/keyboard target has a fill.
    highlight(p, p.select.selectedIndex, !!keyboard);
  }
  function choose(p, index) {
    if (p.select.disabled) { closePickers(); return; }
    p.select.value = p.select.options[index].value;
    p.select.dispatchEvent(new Event("change", {bubbles:true}));
    syncPickers(); closePickers(); p.button.focus();
  }
  function mountPickers() {
    ensureDomSelectObserver();
    mountEligiblePickers();
    if (!listenersBound) {
      listenersBound = true;
      document.addEventListener("click", function (e) {
        if (openPicker && !openPicker.button.parentNode.contains(e.target) && !openPicker.list.contains(e.target)) closePickers();
      });
      document.addEventListener("scroll", function (e) {
        if (openPicker && e.target !== openPicker.list) closePickers();
      }, true);
      window.addEventListener("resize", closePickers);
    }
    syncPickers();
  }
  function handleKey(e) {
    var p = openPicker || pickers.find(function (item) { return item.button === document.activeElement; });
    if (!p || p.select.disabled) return false;
    if (e.key === "Tab") { closePickers(); p.button.focus(); return false; }
    if (e.key === "Escape") {
      if (!openPicker) return false;
      closePickers(); p.button.focus(); e.preventDefault(); return true;
    }
    var wasOpen = openPicker === p;
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].indexOf(e.key) >= 0) {
      e.preventDefault();
      if (!wasOpen) open(p, true);
      if (openPicker !== p) return true;
      if (e.key === "Home") { p.keyboardOwnsFocus = true; highlight(p, 0); }
      else if (e.key === "End") { p.keyboardOwnsFocus = true; highlight(p, p.rows.length - 1); }
      else if (wasOpen && (e.key === "Enter" || e.key === " ")) choose(p, p.index);
      else if (wasOpen) { p.keyboardOwnsFocus = true; highlight(p, p.index + (e.key === "ArrowUp" ? -1 : 1)); }
      return true;
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault(); if (!wasOpen) open(p, true);
      if (openPicker !== p) return true;
      p.keyboardOwnsFocus = true;
      var now = Date.now();
      p.search = now - (p.searchTime || 0) < 700 ? (p.search || "") + e.key.toLowerCase() : e.key.toLowerCase();
      p.searchTime = now;
      var i = p.rows.findIndex(function (row) { return row.textContent.toLowerCase().indexOf(p.search) === 0; });
      if (i >= 0) highlight(p, i);
      return true;
    }
    return false;
  }
  window.ChloraTypography = { apply: apply, valid: valid, mountPickers: mountPickers,
    syncPickers: syncPickers, closePickers: closePickers, handleKey: handleKey };
  apply(window.__MC_HOST_BOOT_FONTS__ || {});
})();
