#!/usr/bin/env node
/**
 * Mini eval: runs the detector over real ToS texts and compares against human-labelled clauses.
 * Usage:
 *   node eval/fetch-corpus.js          # once, downloads texts
 *   node eval/run-eval.js              # rules-only (no key needed)
 *   ANTHROPIC_API_KEY=... node eval/run-eval.js --llm [--model <id>]
 *   OPENAI_API_KEY=... node eval/run-eval.js --llm --provider openai [--base-url <url>] [--model <id>]
 *
 * Definitions (unit = paragraph):
 *   caught       = a finding with the SAME category overlaps the labelled paragraph
 *   missed       = labelled paragraph with no same-category finding
 *   false alarm  = finding that overlaps no labelled paragraph of its category (manually reviewed in
 *                  eval/fp-review.json: "arguably-valid" = real risk the labeler had not marked, "false" = wrong)
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const TXT = require("../extension/lib/text.js");
const P = require("../extension/lib/pipeline.js");
const SCH = require("../extension/lib/schema.js");

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, "corpus.json"), "utf8"));
const labels = JSON.parse(fs.readFileSync(path.join(__dirname, "labels.json"), "utf8"));
const reviewPath = path.join(__dirname, "fp-review.json");
const review = fs.existsSync(reviewPath) ? JSON.parse(fs.readFileSync(reviewPath, "utf8")) : [];
const norm = (s) => TXT.normalizeWithMap(s).norm.trim();

/** Locate the line (paragraph) that starts with the label prefix; returns offsets in the original text. */
function resolveLabel(text, label) {
  const want = norm(label.startsWith);
  let offset = 0;
  for (const line of text.split("\n")) {
    if (norm(line).startsWith(want)) return { start: offset, end: offset + line.length };
    offset += line.length + 1;
  }
  return null;
}

const overlap = (a, b) => Math.min(a.end, b.end) > Math.max(a.start, b.start);

async function run() {
  const useLlm = flag("--llm");
  const provider = opt("--provider") || (process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY ? "openai" : "anthropic");
  const apiKey = provider === "openai" ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY;
  if (useLlm && !apiKey) { console.error("--llm needs ANTHROPIC_API_KEY or OPENAI_API_KEY"); process.exit(2); }
  const cfg = useLlm ? { provider, apiKey, model: opt("--model") || (provider === "openai" ? "gpt-4o-mini" : "claude-sonnet-5-5"), baseUrl: opt("--base-url") } : null;

  const rows = [];
  const perCat = {};
  const bump = (c, k) => { perCat[c] = perCat[c] || { labels: 0, caught: 0, findings: 0, correct: 0 }; perCat[c][k]++; };
  const details = [];
  const unresolved = [];
  let tot = { labels: 0, caught: 0, findings: 0, correct: 0, fa: 0, faValid: 0, faFalse: 0, faUnreviewed: 0 };
  const held = { labels: 0, caught: 0, findings: 0, correct: 0 }; // documents never seen while tuning the rules

  for (const doc of corpus) {
    const file = path.join(__dirname, "corpus", doc.id + ".txt");
    if (!fs.existsSync(file)) { console.error("missing " + file + " – run: node eval/fetch-corpus.js"); process.exit(1); }
    const text = fs.readFileSync(file, "utf8");
    const report = await P.analyze({ visibleText: text }, cfg);
    const docLabels = labels.filter((l) => l.doc === doc.id).map((l) => ({ ...l, pos: resolveLabel(text, l) }));
    docLabels.filter((l) => !l.pos).forEach((l) => unresolved.push(doc.id + ": " + l.startsWith));
    const resolved = docLabels.filter((l) => l.pos);

    let caught = 0;
    const missed = [];
    for (const l of resolved) {
      bump(l.category, "labels");
      const hit = report.findings.some((f) => f.category === l.category && overlap(f, l.pos));
      if (hit) { caught++; bump(l.category, "caught"); } else missed.push(l);
    }
    let correct = 0;
    const falseAlarms = [];
    for (const f of report.findings) {
      bump(f.category, "findings");
      const ok = resolved.some((l) => l.category === f.category && overlap(f, l.pos));
      if (ok) { correct++; bump(f.category, "correct"); } else falseAlarms.push(f);
    }
    const seen = {}; // occurrence counter so identical quotes can get different verdicts (field "nth")
    const reviewed = falseAlarms.map((f) => {
      const key = f.category + "|" + norm(f.quote).slice(0, 60);
      const nth = (seen[key] = (seen[key] === undefined ? 0 : seen[key] + 1));
      const r = review.find((x) => x.doc === doc.id && x.category === f.category && norm(f.quote).startsWith(norm(x.startsWith)) && (x.nth === undefined || x.nth === nth));
      return { f, verdict: r ? r.verdict : "unreviewed", why: r ? r.why : "" };
    });
    const faValid = reviewed.filter((x) => x.verdict === "arguably-valid").length;
    const faFalse = reviewed.filter((x) => x.verdict === "false").length;
    const faUn = reviewed.filter((x) => x.verdict === "unreviewed").length;

    rows.push({ id: doc.id, lang: doc.lang, chars: text.length, labels: resolved.length, caught, missed: missed.length,
      findings: report.findings.length, correct, falseAlarms: falseAlarms.length, faValid, faFalse, faUn, score: report.score, level: report.level, mode: report.mode, rejected: report.rejected.count });
    details.push({ id: doc.id, missed, reviewed });
    if (doc.heldOut) { held.labels += resolved.length; held.caught += caught; held.findings += report.findings.length; held.correct += correct; }
    tot.labels += resolved.length; tot.caught += caught; tot.findings += report.findings.length; tot.correct += correct;
    tot.fa += falseAlarms.length; tot.faValid += faValid; tot.faFalse += faFalse; tot.faUnreviewed += faUn;
  }

  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "n/a");
  const mode = useLlm ? `LLM+rules (${cfg.provider}, ${cfg.model})` : "rules-only (no LLM)";
  let md = `# Eval results\n\nMode: **${mode}**  \nRun date: ${new Date().toISOString().slice(0, 10)}  \nLabels: ${labels.length} risky paragraphs over ${corpus.length} real ToS texts (single labeler: AI, not a lawyer).\n\n`;
  md += "| Document | Lang | Chars | Labels | Caught | Missed | Findings | Correct | False alarms (valid / false / unreviewed) | Score |\n|---|---|---:|---:|---:|---:|---:|---:|---|---:|\n";
  rows.forEach((r) => { md += `| ${r.id} | ${r.lang} | ${r.chars} | ${r.labels} | ${r.caught} | ${r.missed} | ${r.findings} | ${r.correct} | ${r.falseAlarms} (${r.faValid} / ${r.faFalse} / ${r.faUn}) | ${r.score} (${r.level}) |\n`; });
  md += `| **Total** | | | **${tot.labels}** | **${tot.caught}** | **${tot.labels - tot.caught}** | **${tot.findings}** | **${tot.correct}** | **${tot.fa} (${tot.faValid} / ${tot.faFalse} / ${tot.faUnreviewed})** | |\n\n`;
  md += `- **Recall** (caught / labelled): **${pct(tot.caught, tot.labels)}**\n`;
  md += `- **Strict precision** (findings matching a label / all findings): **${pct(tot.correct, tot.findings)}**\n`;
  if (tot.faUnreviewed === 0) md += `- **Reviewed precision** (correct + arguably-valid unlabeled, over all findings): **${pct(tot.correct + tot.faValid, tot.findings)}**; true false-alarm rate: **${pct(tot.faFalse, tot.findings)}**\n`;
  else md += `- ${tot.faUnreviewed} false alarms are not yet reviewed (see eval/fp-review.json)\n`;
  md += `\n**Held-out document(s)** (never seen while tuning the rules; marked heldOut in corpus.json): recall ${pct(held.caught, held.labels)} (${held.caught}/${held.labels}), strict precision ${pct(held.correct, held.findings)} (${held.correct}/${held.findings}).\n`;
  md += "\n## Per category\n\n| Category | Labels | Caught | Recall | Findings | Correct | Strict precision |\n|---|---:|---:|---:|---:|---:|---:|\n";
  Object.entries(perCat).sort().forEach(([c, v]) => { md += `| ${c} | ${v.labels} | ${v.caught} | ${pct(v.caught, v.labels)} | ${v.findings} | ${v.correct} | ${pct(v.correct, v.findings)} |\n`; });
  md += "\n## Missed clauses (labelled, not caught)\n\n";
  details.forEach((d) => d.missed.forEach((l) => { md += `- **${d.id}** · ${l.category} · "${l.startsWith.slice(0, 90)}"\n`; }));
  md += "\n## False alarms (finding without a matching label)\n\n";
  details.forEach((d) => d.reviewed.forEach(({ f, verdict, why }) => { md += `- **${d.id}** · ${f.category} · _${verdict}_ ${why ? "(" + why + ") " : ""}· "${f.quote.replace(/\s+/g, " ").slice(0, 140)}"\n`; }));
  if (unresolved.length) md += "\n## Unresolved labels (text changed?)\n\n" + unresolved.map((u) => "- " + u).join("\n") + "\n";

  const outName = useLlm ? "results-llm" : "results-rules";
  fs.writeFileSync(path.join(__dirname, outName + ".md"), md, "utf8");
  fs.writeFileSync(path.join(__dirname, outName + ".json"), JSON.stringify({ mode, tot, held, rows, perCat }, null, 1), "utf8");
  console.log(md);
  if (unresolved.length) process.exitCode = 1;
}
run();
