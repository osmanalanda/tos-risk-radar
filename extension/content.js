/**
 * Content script: detects ToS-like pages, captures text (visible vs hidden), renders the report.
 * Security notes:
 *  - hidden text is collected only to be scanned; it is sent to the service worker as a separate field
 *    and never forwarded to the LLM
 *  - everything coming back from the report is rendered with textContent (no innerHTML)
 *  - the API key never reaches this script
 */
(() => {
  "use strict";
  if (window.__trrLoaded) return;
  window.__trrLoaded = true;

  const HOST_ID = "trr-host";
  const TITLE_RE = /terms|conditions|privacy|policy|agreement|subscription|legal|eula|kullan[ıi]m|ko[sş]ul|gizlilik|kvkk|ayd[ıi]nlatma|s[oö]zle[sş]me|abonelik|[sş]artlar/i;
  const MIN_DETECT_CHARS = 1500;

  // ---------- capture ----------
  const SKIP = "script, style, noscript, template, #" + HOST_ID;

  /** Effective opaque background colour of an element (walks up until alpha > 0.9). */
  function backgroundOf(el) {
    for (let e = el; e; e = e.parentElement) {
      const bg = getComputedStyle(e).backgroundColor;
      const m = bg.match(/rgba?\(([^)]+)\)/);
      if (m) {
        const p = m[1].split(",").map((x) => parseFloat(x));
        if (p.length < 4 || p[3] > 0.9) return p.slice(0, 3).join(",");
      }
    }
    return "255,255,255";
  }

  /** True when the element itself (not its ancestors) is not visible to a human. */
  function ownHidden(el) {
    if (el.hidden) return true;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return true;
    if (parseFloat(cs.opacity) === 0) return true;
    if (parseFloat(cs.fontSize) < 2) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 && rect.height < 2 && cs.overflow !== "visible") return true;
    if (rect.right + window.scrollX < -100 || rect.bottom + window.scrollY < -100) return true;
    const fg = cs.color.match(/rgba?\(([^)]+)\)/);
    if (fg && el.textContent.trim()) {
      const p = fg[1].split(",").map((x) => parseFloat(x));
      if (p.join(",").startsWith(backgroundOf(el)) && (p.length < 4 || p[3] > 0.9)) return true; // same colour as background
    }
    return false;
  }

  /** Walk the DOM text nodes; returns visible text (with offset map for highlighting) and hidden text. */
  function capture() {
    const cache = new WeakMap();
    const isHidden = (el) => {
      if (!el || el === document.documentElement) return false;
      if (cache.has(el)) return cache.get(el);
      const v = ownHidden(el) || isHidden(el.parentElement);
      cache.set(el, v);
      return v;
    };
    const blockOf = (el) => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const d = getComputedStyle(e).display;
        if (d !== "inline" && d !== "contents" && d !== "inline-block") return e;
      }
      return document.body;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hidden = [];
    const segs = [];
    let visible = "";
    let lastBlock = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const raw = node.nodeValue;
      if (!raw || !raw.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest(SKIP)) continue;
      if (isHidden(el)) { hidden.push(raw.trim()); continue; }
      const block = blockOf(el);
      if (block !== lastBlock && visible && !visible.endsWith("\n")) visible += "\n";
      lastBlock = block;
      // collapse whitespace but remember where each collapsed char came from
      let collapsed = "";
      const map = [];
      let prevSpace = visible.endsWith("\n") || visible === "" || visible.endsWith(" ");
      for (let i = 0; i < raw.length; i++) {
        const isSpace = /\s/.test(raw[i]);
        if (isSpace && prevSpace) continue;
        collapsed += isSpace ? " " : raw[i];
        map.push(i);
        prevSpace = isSpace;
      }
      if (!collapsed) continue;
      segs.push({ node, start: visible.length, end: visible.length + collapsed.length, map });
      visible += collapsed;
    }
    return { visibleText: visible.trim() ? visible : "", hiddenText: hidden.join("\n"), segs };
  }

  // ---------- highlight in the page ----------
  function highlight(segs, start, end) {
    const locate = (offset) => {
      const s = segs.find((x) => offset >= x.start && offset < x.end) || segs.find((x) => offset <= x.end);
      if (!s) return null;
      return { node: s.node, off: s.map[Math.min(s.map.length - 1, Math.max(0, offset - s.start))] };
    };
    const a = locate(start), b = locate(Math.max(start, end - 1));
    if (!a || !b) return;
    const range = document.createRange();
    range.setStart(a.node, a.off);
    range.setEnd(b.node, Math.min(b.node.nodeValue.length, b.off + 1));
    if (window.CSS && CSS.highlights && typeof Highlight !== "undefined") CSS.highlights.set("trr-highlight", new Highlight(range));
    const target = a.node.parentElement;
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function ensurePageStyle() {
    if (document.getElementById("trr-page-style")) return;
    const st = document.createElement("style");
    st.id = "trr-page-style";
    st.textContent = "::highlight(trr-highlight){background:#fde047;color:#111;}";
    document.head.appendChild(st);
  }

  // ---------- UI (shadow DOM) ----------
  const CSS_TEXT = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, "Segoe UI", sans-serif; }
    .fab { position: fixed; right: 18px; bottom: 18px; z-index: 2147483646; background: #0f766e; color: #fff; border: 0; border-radius: 999px; padding: 12px 18px; font-weight: 700; font-size: 14px; cursor: pointer; box-shadow: 0 6px 20px rgba(0,0,0,.3); }
    .panel { position: fixed; top: 0; right: 0; bottom: 0; width: 420px; max-width: 100vw; z-index: 2147483647; background: #fff; color: #14222e; box-shadow: -6px 0 24px rgba(0,0,0,.25); display: flex; flex-direction: column; font-size: 14px; line-height: 1.45; }
    header { background: #0b5a54; color: #fff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; }
    header button { background: transparent; color: #fff; border: 0; font-size: 20px; cursor: pointer; }
    .disclaimer { background: #fff7ed; border-bottom: 1px solid #fed7aa; color: #7c2d12; padding: 8px 14px; font-size: 12.5px; font-weight: 600; }
    .body { overflow-y: auto; padding: 14px; flex: 1; }
    .score { border: 1px solid #dde3e9; border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; }
    .score b.big { font-size: 30px; }
    .meter { height: 8px; background: #e5e9ee; border-radius: 99px; overflow: hidden; margin-top: 8px; }
    .meter i { display: block; height: 100%; }
    .badge { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 99px; background: #e6f4f2; color: #0b5a54; margin-right: 4px; }
    .box { border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; font-size: 13px; }
    .box.warn { background: #fef9c3; border: 1px solid #fde047; }
    .box.danger { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }
    .box ul { margin: 6px 0 0; padding-left: 18px; }
    .finding { border: 1px solid #dde3e9; border-left-width: 5px; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
    .finding.high { border-left-color: #dc2626; } .finding.medium { border-left-color: #ea580c; } .finding.low { border-left-color: #ca8a04; }
    .finding h4 { margin: 0 0 6px; font-size: 14px; }
    blockquote { margin: 6px 0; padding: 6px 10px; background: #f6f8fa; border-left: 3px solid #94a3b8; font-size: 12.5px; color: #334155; word-break: break-word; }
    .finding button, .foot button, .primary { background: #e7eef2; border: 0; border-radius: 8px; padding: 6px 10px; cursor: pointer; font-size: 12.5px; }
    .primary { background: #0f766e; color: #fff; font-weight: 700; padding: 10px 14px; }
    .muted { color: #64748b; font-size: 12.5px; }
    .foot { padding: 8px 14px; border-top: 1px solid #e5e9ee; display: flex; justify-content: space-between; align-items: center; }
  `;

  /** Tiny element builder; text always goes in as textContent. */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") el.className = v;
      else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else el.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(String(k)));
    return el;
  }

  let host, root, fab, panel, bodyEl, captured = null, busy = false;
  const SEV_TR = { high: "Yüksek", medium: "Orta", low: "Düşük" };
  const LEVEL_COLOR = { "Düşük": "#16a34a", "Orta": "#ca8a04", "Yüksek": "#ea580c", "Çok yüksek": "#dc2626" };
  const SOURCE_TR = { llm: "LLM", rule: "Kural" };

  function ensureHost() {
    if (host) return;
    host = h("div", { id: HOST_ID });
    root = host.attachShadow({ mode: "open" });
    root.append(h("style", {}, CSS_TEXT));
    document.documentElement.appendChild(host);
  }

  function showFab() {
    ensureHost();
    if (fab) return;
    fab = h("button", { class: "fab", "data-testid": "trr-open", on: { click: openPanel } }, "🛡️ ToS Risk Radar: bu sayfayı tara");
    root.append(fab);
  }

  function openPanel() {
    ensureHost();
    if (fab) fab.style.display = "none";
    if (!panel) {
      bodyEl = h("div", { class: "body", "data-testid": "trr-body" });
      panel = h("div", { class: "panel", "data-testid": "trr-panel" },
        h("header", {}, h("span", {}, "ToS Risk Radar"), h("button", { "aria-label": "Kapat", on: { click: closePanel } }, "×")),
        h("div", { class: "disclaimer", "data-testid": "trr-disclaimer" },
          "⚖️ Bu uygulama hukuki tavsiye vermez. Otomatik tarama sonucudur; hata yapabilir."),
        bodyEl,
        h("div", { class: "foot" }, h("span", { class: "muted" }, "Anahtar yalnızca bu tarayıcıda"),
          h("button", { on: { click: () => chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" }) } }, "Ayarlar")));
      root.append(panel);
    }
    panel.style.display = "flex";
    if (!bodyEl.dataset.done) runAnalysis();
  }

  function closePanel() {
    if (panel) panel.style.display = "none";
    if (fab) fab.style.display = "";
    if (CSS.highlights) CSS.highlights.delete("trr-highlight");
  }

  function runAnalysis() {
    if (busy) return;
    busy = true;
    bodyEl.replaceChildren(h("p", { "data-testid": "trr-loading" }, "Sayfa metni okunuyor ve analiz ediliyor…"));
    captured = capture();
    ensurePageStyle();
    chrome.runtime.sendMessage({ type: "ANALYZE", page: { visibleText: captured.visibleText, hiddenText: captured.hiddenText, url: location.href, title: document.title } })
      .then((res) => {
        busy = false;
        if (!res || !res.ok) return renderError((res && res.error) || "bilinmeyen hata");
        renderReport(res.report);
      })
      .catch((e) => { busy = false; renderError(e.message); });
  }

  function renderError(msg) {
    bodyEl.dataset.done = "";
    bodyEl.replaceChildren(h("div", { class: "box danger", "data-testid": "trr-error" }, "Analiz yapılamadı: " + msg),
      h("button", { class: "primary", on: { click: runAnalysis } }, "Tekrar dene"));
  }

  function renderReport(r) {
    bodyEl.dataset.done = "1";
    const color = LEVEL_COLOR[r.level];
    const parts = [];
    parts.push(h("div", { class: "score", "data-testid": "trr-score" },
      h("div", {}, h("b", { class: "big" }, r.score), " / 100  ", h("b", { style: "color:" + color }, r.level + " risk")),
      h("div", { class: "meter" }, h("i", { style: "width:" + r.score + "%;background:" + color })),
      h("div", { style: "margin-top:8px" },
        h("span", { class: "badge", "data-testid": "trr-mode" }, r.mode === "llm+rules" ? "LLM + kurallar" : "Yalnızca kurallar"),
        h("span", { class: "muted" }, r.source.chars.toLocaleString("tr-TR") + " karakter · " + r.findings.length + " madde"))));

    if (r.injection.flagged) {
      parts.push(h("div", { class: "box danger", "data-testid": "trr-injection" },
        h("b", {}, "⚠️ Bu sayfada yapay zekâya yönelik talimat benzeri metin var."),
        h("div", {}, "Talimatlar uygulanmadı. Yine de sonuca dikkatle yaklaşın."),
        h("ul", {}, r.injection.items.slice(0, 3).map((i) =>
          h("li", {}, (i.where === "hidden" ? "[gizli] " : "[görünür] ") + i.quote.slice(0, 140))))));
    }
    if (r.uncertainty.length) {
      parts.push(h("div", { class: "box warn", "data-testid": "trr-uncertainty" },
        h("b", {}, "Emin olamadığımız noktalar"), h("ul", {}, r.uncertainty.map((u) => h("li", {}, u)))));
    }
    if (!r.findings.length) parts.push(h("p", { class: "muted", "data-testid": "trr-empty" }, "Riskli madde bulunamadı. Bu, metnin risksiz olduğu anlamına gelmez."));

    r.findings.forEach((f) => parts.push(h("div", { class: "finding " + f.severity, "data-testid": "trr-finding" },
      h("h4", {}, f.categoryLabel, " ", h("span", { class: "badge" }, SEV_TR[f.severity])),
      h("blockquote", { "data-testid": "trr-quote" }, f.quote),
      h("div", {}, f.explanation_tr),
      h("div", { style: "margin:6px 0" }, f.sources.map((s) => h("span", { class: "badge" }, SOURCE_TR[s])),
        h("span", { class: "muted" }, "güven " + Math.round(f.confidence * 100) + "%")),
      h("button", { on: { click: () => highlight(captured.segs, f.start, f.end) } }, "Metinde göster"))));

    parts.push(h("p", { class: "muted" }, r.disclaimer));
    bodyEl.replaceChildren(...parts);
  }

  // ---------- startup ----------
  function looksLikeLegalPage() {
    const h1 = (document.querySelector("h1") || {}).textContent || "";
    const hay = location.pathname + " " + document.title + " " + h1;
    return TITLE_RE.test(hay) && (document.body.innerText || "").length >= MIN_DETECT_CHARS;
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "TOGGLE_PANEL") (panel && panel.style.display !== "none" ? closePanel : openPanel)();
  });

  if (looksLikeLegalPage()) showFab();
})();
