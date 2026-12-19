/**
 * Text helpers shared by the extension and the Node tests.
 * Classic script: attaches to globalThis.TRR and to module.exports (Node).
 */
(function (root) {
  "use strict";

  const PUNCT = { "‘": "'", "’": "'", "‛": "'", "“": '"', "”": '"',
    "–": "-", "—": "-", "−": "-", " ": " " };
  const ZERO_WIDTH = /[​-‍﻿­]/;

  /**
   * Normalize text for quote matching: unify quotes/dashes, drop zero-width chars,
   * collapse whitespace. Returns the normalized string and a map from each normalized
   * index back to the index in the original text (so we can highlight the original).
   */
  function normalizeWithMap(text) {
    let norm = "";
    const map = [];
    let lastSpace = true; // true at start so leading whitespace is dropped
    for (let i = 0; i < text.length; i++) {
      let ch = text[i];
      if (ZERO_WIDTH.test(ch)) continue;
      if (PUNCT[ch]) ch = PUNCT[ch];
      if (/\s/.test(ch)) {
        if (lastSpace) continue;
        ch = " ";
        lastSpace = true;
      } else {
        lastSpace = false;
      }
      norm += ch;
      map.push(i);
    }
    return { norm, map };
  }

  /**
   * Find `quote` verbatim (after normalization) in an index built by normalizeWithMap.
   * @returns {{start:number,end:number}|null} offsets in the ORIGINAL text, or null
   */
  function findQuote(index, quote) {
    const q = normalizeWithMap(String(quote)).norm.trim();
    if (q.length === 0) return null;
    const at = index.norm.indexOf(q);
    if (at < 0) return null;
    return { start: index.map[at], end: index.map[at + q.length - 1] + 1 };
  }

  const FOLD = { "ç": "c", "ş": "s", "ğ": "g", "ö": "o", "ü": "u", "ı": "i", "İ": "i", "Ç": "c", "Ş": "s", "Ğ": "g", "Ö": "o", "Ü": "u" };

  /** Lowercase + fold Turkish letters to ASCII, 1:1 per character so offsets stay aligned. */
  function fold(text) {
    let out = "";
    for (const ch of text) {
      if (FOLD[ch]) { out += FOLD[ch]; continue; }
      const low = ch.toLowerCase();
      out += low.length === ch.length ? low : ch;
    }
    return out;
  }

  /** Split text into sentence-like segments, returning [{start,end}] in original offsets. */
  function segments(text) {
    const out = [];
    let start = 0;
    const flush = (end) => {
      let s = start, e = end;
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      if (e > s) out.push({ start: s, end: e });
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === "\n") { flush(i); start = i + 1; }
      else if ((c === "." || c === "!" || c === "?") && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
        flush(i + 1); start = i + 1;
      }
    }
    flush(text.length);
    return out;
  }

  const api = { normalizeWithMap, findQuote, fold, segments };
  root.TRR = Object.assign(root.TRR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = root.TRR;
})(typeof globalThis !== "undefined" ? globalThis : self);
