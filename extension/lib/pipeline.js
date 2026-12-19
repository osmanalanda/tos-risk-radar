/**
 * Orchestration: injection scan -> rules -> LLM (per chunk) -> deterministic validation
 * -> merge -> deterministic score -> report. The LLM never decides the score and
 * a finding without a verbatim quote in the page text is never shown.
 */
(function (root) {
  "use strict";
  const isNode = typeof require !== "undefined";
  const TXT = isNode ? require("./text.js") : root.TRR;
  const SCH = isNode ? require("./schema.js") : root.TRR;
  const RUL = isNode ? require("./rules.js") : root.TRR;
  const INJ = isNode ? require("./inject.js") : root.TRR;
  const LLM = isNode ? require("./llm.js") : root.TRR;

  const MAX_CHARS = 120000;
  const CHUNK = 12000;
  const OVERLAP = 400;
  const MAX_CHUNKS = 10;
  const MIN_DOC_CHARS = 1500;
  const SEV_MULT = { low: 0.5, medium: 1, high: 1.5 };
  const SEV_RANK = { low: 0, medium: 1, high: 2 };
  const DISCLAIMER = "Bu rapor hukuki tavsiye değildir. Otomatik bir tarama sonucudur; karar vermeden önce metni kendiniz okuyun veya bir uzmana danışın.";

  /** Split long text into overlapping chunks, preferring paragraph/sentence boundaries. */
  function chunkText(text) {
    if (text.length <= CHUNK) return [text];
    const chunks = [];
    let start = 0;
    while (start < text.length) {
      let end = Math.min(text.length, start + CHUNK);
      if (end < text.length) {
        const brk = Math.max(text.lastIndexOf("\n", end), text.lastIndexOf(". ", end));
        if (brk > start + CHUNK * 0.6) end = brk + 1;
      }
      chunks.push(text.slice(start, end));
      if (end >= text.length) break;
      start = end - OVERLAP;
    }
    return chunks;
  }

  /** Deterministic score: each category counts once (its highest severity), capped at 100. */
  function computeScore(findings) {
    const best = {};
    for (const f of findings) {
      const pts = SCH.CATEGORIES[f.category].weight * SEV_MULT[f.severity];
      if (!best[f.category] || pts > best[f.category]) best[f.category] = pts;
    }
    const score = Math.min(100, Math.round(Object.values(best).reduce((a, b) => a + b, 0)));
    const level = score >= 75 ? "Çok yüksek" : score >= 50 ? "Yüksek" : score >= 25 ? "Orta" : "Düşük";
    return { score, level };
  }

  /** Verify LLM findings against the page text. Returns accepted findings + rejection reasons. */
  function verifyLlmFindings(rawOutput, index, text) {
    const shape = SCH.validateOutput(rawOutput);
    const accepted = [];
    const rejected = shape.rejected.slice();
    for (const f of shape.findings) {
      const pos = TXT.findQuote(index, f.quote);
      if (!pos) { rejected.push({ reason: "quote not found in page text" }); continue; }
      accepted.push({ category: f.category, severity: f.severity, quote: text.slice(pos.start, pos.end),
        start: pos.start, end: pos.end, explanation_tr: f.explanation_tr, confidence: f.confidence, sources: ["llm"] });
    }
    return { accepted, rejected, warnings: shape.warnings };
  }

  const overlaps = (a, b) => {
    const inter = Math.min(a.end, b.end) - Math.max(a.start, b.start);
    return inter > 0 && inter / Math.min(a.end - a.start, b.end - b.start) > 0.5;
  };

  /** Merge LLM and rule findings; same category + overlapping range = one finding with both sources. */
  function mergeFindings(llm, rules) {
    const merged = llm.map((f) => ({ ...f }));
    for (const r of rules) {
      const twin = merged.find((m) => m.category === r.category && overlaps(m, r));
      if (twin) {
        if (!twin.sources.includes("rule")) twin.sources.push("rule");
        if (SEV_RANK[r.severity] > SEV_RANK[twin.severity]) twin.severity = r.severity;
      } else {
        merged.push({ ...r });
      }
    }
    return merged.sort((a, b) => SEV_RANK[b.severity] - SEV_RANK[a.severity] || a.start - b.start)
      .map((f, i) => ({ id: "F" + (i + 1), categoryLabel: SCH.CATEGORIES[f.category].label, ...f }));
  }

  /**
   * Analyze a captured page.
   * @param {{visibleText:string,hiddenText?:string,url?:string,title?:string}} page
   * @param {object|null} cfg LLM config; null or no apiKey means rules-only mode
   * @param {typeof fetch} [fetchImpl] injectable for tests
   */
  async function analyze(page, cfg, fetchImpl) {
    const uncertainty = [];
    let text = page.visibleText || "";
    const truncated = text.length > MAX_CHARS;
    if (truncated) { text = text.slice(0, MAX_CHARS); uncertainty.push("Metin çok uzun: yalnızca ilk " + MAX_CHARS + " karakter incelendi."); }
    if (text.length < MIN_DOC_CHARS) uncertainty.push("Metin çok kısa (" + text.length + " karakter). Bu sayfa tam bir sözleşme olmayabilir; sonuç güvenilir değildir.");

    const injection = INJ.scanInjection(text, page.hiddenText || "");
    if (injection.flagged) uncertainty.push("Sayfada yapay zekâya yönelik talimat benzeri veya gizli metin bulundu. Bu talimatlar uygulanmadı; ancak LLM sonucuna güvenilmemeli.");

    const ruleList = RUL.ruleFindings(text);
    const index = TXT.normalizeWithMap(text);
    let llmFindings = [];
    let rejectedCount = 0;
    const rejectedReasons = {};
    let mode = "rules-only";
    let chunks = 0;

    const useLlm = !!(cfg && cfg.apiKey);
    if (!useLlm) uncertainty.push("LLM kullanılmadı (API anahtarı yok): yalnızca kural tabanlı tarama yapıldı, kaçırılan maddeler olabilir.");
    else {
      const parts = chunkText(text);
      if (parts.length > MAX_CHUNKS) uncertainty.push("Metin " + parts.length + " parçaya bölündü; yalnızca ilk " + MAX_CHUNKS + " parça LLM ile incelendi.");
      let failed = 0;
      for (const part of parts.slice(0, MAX_CHUNKS)) {
        chunks++;
        try {
          const raw = await LLM.askModel(cfg, part, fetchImpl);
          const v = verifyLlmFindings(raw, index, text);
          llmFindings.push(...v.accepted);
          v.rejected.forEach((r) => { rejectedCount++; rejectedReasons[r.reason] = (rejectedReasons[r.reason] || 0) + 1; });
          v.warnings.forEach((w) => uncertainty.push("LLM çıktısı uyarısı: " + w));
        } catch (e) {
          failed++;
          uncertainty.push("LLM çağrısı başarısız: " + String(e.message || e).slice(0, 120));
        }
      }
      if (failed < chunks) mode = "llm+rules";
      if (failed === chunks) uncertainty.push("Hiçbir LLM yanıtı alınamadı: yalnızca kural tabanlı sonuç gösteriliyor.");
      if (rejectedCount) uncertainty.push("LLM " + rejectedCount + " iddia üretti ancak doğrulanamadığı için rapora alınmadı.");
    }

    const findings = mergeFindings(llmFindings, ruleList);
    const low = findings.filter((f) => f.confidence < 0.5).length;
    if (low) uncertainty.push(low + " maddenin güveni düşük; dikkatle okuyun.");
    const { score, level } = computeScore(findings);

    return {
      version: 1, mode, score, level, findings,
      rejected: { count: rejectedCount, reasons: rejectedReasons },
      injection,
      source: { url: page.url || "", title: page.title || "", chars: text.length, chunks, truncated },
      uncertainty, disclaimer: DISCLAIMER,
    };
  }

  const api = { chunkText, computeScore, verifyLlmFindings, mergeFindings, analyze, DISCLAIMER, MIN_DOC_CHARS };
  root.TRR = Object.assign(root.TRR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = root.TRR;
})(typeof globalThis !== "undefined" ? globalThis : self);
