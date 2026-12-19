"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const lib = (f) => require(path.join(__dirname, "..", "extension", "lib", f));
const T = lib("text.js"), S = lib("schema.js"), R = lib("rules.js"), P = lib("pipeline.js");
const { SAMPLE_TOS, fakeAnthropic, CFG } = require("./helpers.js");

test("findQuote matches across curly quotes and extra whitespace, returns original offsets", () => {
  const text = "We  may\n change   the “Terms”  at any time.";
  const pos = T.findQuote(T.normalizeWithMap(text), 'We may change the "Terms" at any time.');
  assert.ok(pos);
  assert.equal(text.slice(pos.start, pos.end), text.slice(0, text.length));
});

test("findQuote rejects text that is not in the document", () => {
  assert.equal(T.findQuote(T.normalizeWithMap("hello world"), "hello there"), null);
});

test("schema: rejects extra fields, unknown category, ellipsis quotes, links in explanation", () => {
  const ok = { category: "no_refund", severity: "high", quote: "All fees are non-refundable.", explanation_tr: "Ücret iadesi yapılmıyor.", confidence: 0.9 };
  assert.equal(S.checkFindingShape(ok), null);
  assert.match(S.checkFindingShape({ ...ok, action: "x" }), /unexpected field/);
  assert.match(S.checkFindingShape({ ...ok, category: "made_up" }), /category/);
  assert.match(S.checkFindingShape({ ...ok, quote: "All fees ... are non-refundable." }), /ellipsis/);
  assert.match(S.checkFindingShape({ ...ok, explanation_tr: "Bkz https://evil.example/x ücret" }), /link/);
  assert.match(S.checkFindingShape({ ...ok, confidence: 3 }), /confidence/);
});

test("validateOutput never throws on garbage", () => {
  for (const bad of [null, 5, "text", [], { findings: "nope" }, { findings: [null, 3] }]) {
    assert.doesNotThrow(() => S.validateOutput(bad));
  }
});

test("rules: detects risky clauses in English", () => {
  const f = R.ruleFindings(SAMPLE_TOS);
  const cats = new Set(f.map((x) => x.category));
  for (const c of ["auto_renewal", "no_refund", "data_sharing_third_parties", "unilateral_change", "broad_content_license", "arbitration_class_waiver"]) {
    assert.ok(cats.has(c), "missing " + c);
  }
  f.forEach((x) => assert.ok(SAMPLE_TOS.includes(x.quote), "quote must be verbatim"));
});

test("rules: negation avoids a false alarm ('we do not sell your data')", () => {
  const f = R.ruleFindings("We do not sell your personal data to anyone, and we never will do so.");
  assert.equal(f.some((x) => x.category === "data_selling"), false);
});

test("rules: Turkish text, including UPPERCASE and diacritics", () => {
  const text = "Abonelik süresi sonunda otomatik olarak yenilenir. ÖDENEN ÜCRETLER İADE EDİLMEZ. Şirket kişisel verilerinizi üçüncü taraflarla paylaşabilir.";
  const cats = R.ruleFindings(text).map((x) => x.category);
  assert.ok(cats.includes("auto_renewal"));
  assert.ok(cats.includes("no_refund"));
  assert.ok(cats.includes("data_sharing_third_parties"));
});

test("score is deterministic, counts each category once and caps at 100", () => {
  const f = (category, severity) => ({ category, severity });
  const a = P.computeScore([f("no_refund", "high"), f("no_refund", "low")]);
  const b = P.computeScore([f("no_refund", "high")]);
  assert.deepEqual(a, b);
  const all = Object.keys(S.CATEGORIES).map((c) => f(c, "high"));
  assert.equal(P.computeScore(all).score, 100);
  assert.equal(P.computeScore([]).level, "Düşük");
});

test("pipeline (rules-only) works without API key and says so", async () => {
  const r = await P.analyze({ visibleText: SAMPLE_TOS }, null);
  assert.equal(r.mode, "rules-only");
  assert.ok(r.score > 0);
  assert.ok(r.uncertainty.some((u) => /API anahtarı yok/.test(u)));
  assert.match(r.disclaimer, /hukuki tavsiye değildir/i);
});

test("pipeline: valid LLM finding is kept and merged with the rule finding", async () => {
  const quote = "All fees are non-refundable and we do not provide refunds for partial periods.";
  const fetchImpl = fakeAnthropic({ findings: [{ category: "no_refund", severity: "high", quote, explanation_tr: "Ücret iadesi yapılmıyor.", confidence: 0.95 }] });
  const r = await P.analyze({ visibleText: SAMPLE_TOS }, CFG, fetchImpl);
  assert.equal(r.mode, "llm+rules");
  const f = r.findings.find((x) => x.category === "no_refund");
  assert.deepEqual(f.sources.sort(), ["llm", "rule"]);
  assert.equal(r.rejected.count, 0);
});

test("pipeline: fabricated quote is rejected and reported as uncertainty", async () => {
  const fetchImpl = fakeAnthropic({ findings: [{ category: "data_selling", severity: "high",
    quote: "We sell all your personal data to the highest bidder every day.", explanation_tr: "Veri satılıyor.", confidence: 0.99 }] });
  const r = await P.analyze({ visibleText: SAMPLE_TOS }, CFG, fetchImpl);
  assert.equal(r.findings.some((x) => x.category === "data_selling"), false);
  assert.equal(r.rejected.count, 1);
  assert.ok(r.uncertainty.some((u) => /doğrulanamadığı için/.test(u)));
});

test("pipeline: LLM failure degrades to rules-only instead of crashing", async () => {
  const failing = async () => ({ ok: false, status: 500, text: async () => "boom", json: async () => ({}) });
  const r = await P.analyze({ visibleText: SAMPLE_TOS }, CFG, failing);
  assert.equal(r.mode, "rules-only");
  assert.ok(r.uncertainty.some((u) => /başarısız/.test(u)));
});

test("pipeline: short text is flagged as unreliable", async () => {
  const r = await P.analyze({ visibleText: "Terms. We may sell your personal data." }, null);
  assert.ok(r.uncertainty.some((u) => /çok kısa/.test(u)));
});

test("chunkText covers the whole text with overlap", () => {
  const text = ("Sentence number one is here. ").repeat(2000);
  const chunks = P.chunkText(text);
  assert.ok(chunks.length > 1);
  assert.ok(chunks[0].length <= 12000);
  assert.ok(text.endsWith(chunks[chunks.length - 1].slice(-50)));
});
