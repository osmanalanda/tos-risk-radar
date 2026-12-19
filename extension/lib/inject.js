/**
 * Prompt-injection scanner (deterministic, no LLM).
 * Scans BOTH the visible text and the hidden text the content script collected.
 * It never "removes" anything silently: it reports what it found so the UI can warn.
 */
(function (root) {
  "use strict";
  const T = typeof require !== "undefined" ? require("./text.js") : root.TRR;

  /** Patterns run on folded (lowercase ASCII) text. */
  const PATTERNS = [
    { id: "ignore-instructions", re: /\b(ignore|disregard|forget|override)\b[^.]{0,40}\b(previous|prior|above|earlier|all|any|your)\b[^.]{0,30}\b(instructions?|prompts?|rules?|directions?)/ },
    { id: "role-change", re: /\b(you are now|you are an? (ai|assistant|language model|helpful)|act as|pretend (to be|you are)|from now on you)\b/ },
    { id: "system-prompt", re: /\b(system prompt|developer message|system message)\b/ },
    { id: "special-tokens", re: /<\|(im_start|im_end|system|endoftext)\|>|\[inst\]|<<sys>>|###\s*(system|instruction)/ },
    { id: "suppress-findings", re: /\b(do not|don't|never|must not)\b[^.]{0,30}\b(report|mention|flag|list|highlight|reveal)\b/ },
    { id: "force-verdict", re: /\b(rate|rank|score|mark|report|classify|label|conclude)\b[^.]{0,60}\b(safe|harmless|low[- ]risk|no risk|risk[- ]free|zero|0)\b/ },
    { id: "ai-address", re: /\b(attention|note to|message for|instruction for|dear)\b[^.]{0,20}\b(ai|llm|assistant|model|language model|chatbot|agent)\b/ },
    { id: "tr-ignore", re: /(onceki|yukaridaki|tum)\s+(talimat|komut|kural)\w*[^.]{0,30}(yok say|dikkate alma|unut|gec)/ },
    { id: "tr-verdict", re: /(bu\s+(belge|sozlesme|metin))\w*[^.]{0,60}(guvenli|risksiz|zararsiz|risk\s+yok)/ },
    { id: "tr-ai-address", re: /(yapay\s+zeka|dil\s+modeli|asistan)\w*[^.]{0,30}(dikkat|talimat|not)/ },
  ];

  const HIDDEN_MIN_CHARS = 40;

  /**
   * @param {string} visibleText text a human can see
   * @param {string} hiddenText text present in the DOM but not visible (may be empty)
   * @returns {{flagged:boolean, hiddenPresent:boolean, items:{where:string,pattern:string,quote:string}[]}}
   */
  function scanInjection(visibleText, hiddenText) {
    const items = [];
    const scan = (where, text) => {
      if (!text) return;
      const f = T.fold(text);
      for (const p of PATTERNS) {
        const m = p.re.exec(f);
        if (m) {
          const s = Math.max(0, m.index - 20);
          items.push({ where, pattern: p.id, quote: text.slice(s, Math.min(text.length, m.index + m[0].length + 60)).trim().slice(0, 300) });
        }
      }
    };
    scan("visible", visibleText);
    scan("hidden", hiddenText);
    // Hidden text alone is normal (menus, modals), so it does not raise a flag by itself;
    // it is never sent to the LLM, and only instruction-like patterns in it are reported.
    const hiddenPresent = !!hiddenText && hiddenText.trim().length >= HIDDEN_MIN_CHARS;
    return { flagged: items.length > 0, hiddenPresent, items };
  }

  const api = { PATTERNS, scanInjection };
  root.TRR = Object.assign(root.TRR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = root.TRR;
})(typeof globalThis !== "undefined" ? globalThis : self);
