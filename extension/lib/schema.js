/**
 * The contract between the LLM and the rest of the system.
 * 1) FINDINGS_SCHEMA is sent to the LLM as a forced tool / function schema.
 * 2) validateOutput() enforces it again in plain code, because the model may ignore it.
 * No dependencies; works in the service worker and in Node.
 */
(function (root) {
  "use strict";

  /** category id -> { label (TR), weight (score points), default explanation } */
  const CATEGORIES = {
    data_selling:                 { label: "Kişisel verinin satışı", weight: 18 },
    arbitration_class_waiver:     { label: "Tahkim / toplu dava hakkından vazgeçme", weight: 16 },
    broad_content_license:        { label: "İçeriğiniz üzerinde geniş lisans", weight: 12 },
    data_sharing_third_parties:   { label: "Verinin üçüncü taraflarla paylaşımı", weight: 12 },
    auto_renewal:                 { label: "Otomatik yenileme", weight: 12 },
    hard_to_cancel:               { label: "İptal etmeyi zorlaştıran şartlar", weight: 10 },
    no_refund:                    { label: "İade yok", weight: 10 },
    unilateral_change:            { label: "Şartların tek taraflı değiştirilmesi", weight: 10 },
    liability_limitation:         { label: "Sorumluluğun sınırlandırılması", weight: 8 },
    account_termination_at_will:  { label: "Hesabın istenildiği an kapatılması", weight: 8 },
    tracking_profiling:           { label: "İzleme ve profilleme", weight: 8 },
    data_retention_indefinite:    { label: "Verinin süresiz saklanması", weight: 8 },
    price_change:                 { label: "Fiyatın değiştirilmesi", weight: 8 },
    jurisdiction_foreign:         { label: "Yabancı hukuk / mahkeme", weight: 5 },
    other:                        { label: "Diğer riskli madde", weight: 4 },
  };
  const CATEGORY_IDS = Object.keys(CATEGORIES);
  const SEVERITIES = ["low", "medium", "high"];
  const LIMITS = { quoteMin: 20, quoteMax: 600, explMin: 10, explMax: 400, maxFindings: 30 };

  /** JSON Schema for the tool input (also used for OpenAI function parameters). */
  const FINDINGS_SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["findings"],
    properties: {
      findings: {
        type: "array",
        maxItems: LIMITS.maxFindings,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["category", "severity", "quote", "explanation_tr", "confidence"],
          properties: {
            category: { type: "string", enum: CATEGORY_IDS },
            severity: { type: "string", enum: SEVERITIES },
            quote: { type: "string", minLength: LIMITS.quoteMin, maxLength: LIMITS.quoteMax,
              description: "Belgeden BİREBİR kopyalanmış alıntı. Kısaltma, birleştirme, '...' yok." },
            explanation_tr: { type: "string", minLength: LIMITS.explMin, maxLength: LIMITS.explMax,
              description: "Sade Türkçe açıklama. Hukuki tavsiye değildir." },
            confidence: { type: "number", minimum: 0, maximum: 1 },
          },
        },
      },
    },
  };

  const FINDING_KEYS = ["category", "severity", "quote", "explanation_tr", "confidence"];

  /**
   * Structural validation of ONE finding (no text matching here).
   * @returns {string|null} a rejection reason, or null when the shape is valid
   */
  function checkFindingShape(f) {
    if (f === null || typeof f !== "object" || Array.isArray(f)) return "finding is not an object";
    const extra = Object.keys(f).filter((k) => !FINDING_KEYS.includes(k));
    if (extra.length) return "unexpected field: " + extra.join(",");
    if (!CATEGORY_IDS.includes(f.category)) return "unknown category";
    if (!SEVERITIES.includes(f.severity)) return "unknown severity";
    if (typeof f.quote !== "string" || f.quote.length < LIMITS.quoteMin || f.quote.length > LIMITS.quoteMax) return "quote length out of range";
    if (/\.\.\.|…/.test(f.quote)) return "quote contains an ellipsis (stitched quote)";
    if (typeof f.explanation_tr !== "string" || f.explanation_tr.length < LIMITS.explMin || f.explanation_tr.length > LIMITS.explMax) return "explanation length out of range";
    if (/https?:\/\/|www\.|<[a-z!/]/i.test(f.explanation_tr)) return "explanation contains a link or markup";
    if (typeof f.confidence !== "number" || !(f.confidence >= 0 && f.confidence <= 1)) return "confidence out of range";
    return null;
  }

  /**
   * Validate the whole LLM output object. Never throws.
   * @returns {{findings:object[], rejected:{reason:string}[], warnings:string[]}}
   */
  function validateOutput(obj) {
    const result = { findings: [], rejected: [], warnings: [] };
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
      result.warnings.push("output is not a JSON object");
      return result;
    }
    const extra = Object.keys(obj).filter((k) => k !== "findings");
    if (extra.length) result.warnings.push("ignored top-level fields: " + extra.join(","));
    if (!Array.isArray(obj.findings)) {
      result.warnings.push("findings is not an array");
      return result;
    }
    obj.findings.slice(0, LIMITS.maxFindings).forEach((f) => {
      const reason = checkFindingShape(f);
      if (reason) result.rejected.push({ reason });
      else result.findings.push(f);
    });
    if (obj.findings.length > LIMITS.maxFindings) result.warnings.push("too many findings, extras dropped");
    return result;
  }

  const api = { CATEGORIES, CATEGORY_IDS, SEVERITIES, LIMITS, FINDINGS_SCHEMA, checkFindingShape, validateOutput };
  root.TRR = Object.assign(root.TRR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = root.TRR;
})(typeof globalThis !== "undefined" ? globalThis : self);
