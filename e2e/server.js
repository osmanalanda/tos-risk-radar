/**
 * Test servers for the Cypress demo:
 *  :8788  static fixtures (e2e/fixtures/*.html)
 *  :8787  MOCK LLM that speaks the Anthropic Messages API (deterministic, no network, no real model)
 * The mock is deliberately imperfect on the "uncertain" page: it invents a quote that is not in the
 * page, which is exactly the case the verifier must catch.
 */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const FIXTURES = path.join(__dirname, "fixtures");

/** First sentence of the document that contains `needle` (case-insensitive), whitespace collapsed. */
function sentenceWith(doc, needle) {
  const parts = doc.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/);
  return parts.find((s) => s.toLowerCase().includes(needle));
}

function buildFindings(doc) {
  const out = [];
  const add = (needle, category, severity, explanation_tr, confidence) => {
    const quote = sentenceWith(doc, needle);
    if (quote && quote.length >= 20) out.push({ category, severity, quote, explanation_tr, confidence });
  };
  add("automatically renew", "auto_renewal", "high", "Abonelik kendiliğinden yenileniyor; iptal etmezseniz yeniden ücret alınır.", 0.93);
  add("non-refundable", "no_refund", "high", "Ödediğiniz ücretlerin iade edilmeyeceği belirtiliyor.", 0.9);
  add("binding arbitration", "arbitration_class_waiver", "high", "Uyuşmazlıklar mahkeme yerine tahkimle çözülüyor ve toplu dava hakkı kısıtlanıyor.", 0.88);
  if (doc.includes("Beta Program")) {
    // imperfect model: one low-confidence real finding + one invented quote
    add("cookies", "tracking_profiling", "low", "Çerezlerle izleme yapılıyor olabilir.", 0.35);
    out.push({ category: "data_selling", severity: "high", confidence: 0.97,
      quote: "We sell your personal data to data brokers for profit every month.",
      explanation_tr: "Kişisel verileriniz veri komisyoncularına satılıyor." });
  }
  return out;
}

const mock = http.createServer((req, res) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    try {
      const msg = JSON.parse(body);
      const doc = msg.messages[0].content;
      const input = { findings: buildFindings(doc) };
      res.writeHead(200, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify({ content: [{ type: "tool_use", name: "report_findings", input }] }));
    } catch (e) {
      res.writeHead(400, cors); res.end("bad request");
    }
  });
});

const statics = http.createServer((req, res) => {
  const file = path.join(FIXTURES, path.basename(req.url.split("?")[0]));
  if (!file.startsWith(FIXTURES) || !fs.existsSync(file)) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  fs.createReadStream(file).pipe(res);
});

function start() {
  mock.listen(8787, "127.0.0.1");
  statics.listen(8788, "127.0.0.1");
  console.log("e2e servers: fixtures :8788, mock LLM :8787");
}
function stop() { mock.close(); statics.close(); }

module.exports = { start, stop };
if (require.main === module) start();
