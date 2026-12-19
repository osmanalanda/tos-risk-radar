#!/usr/bin/env node
/**
 * Downloads the public ToS pages listed in corpus.json and stores plain text in eval/corpus/.
 * The texts are NOT committed (they belong to their owners); run this once before `npm run eval`.
 * Usage: node eval/fetch-corpus.js
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DIR = path.join(__dirname, "corpus");
const LIST = JSON.parse(fs.readFileSync(path.join(__dirname, "corpus.json"), "utf8"));

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };

/** Very small HTML -> text converter: drops chrome (script/style/nav/header/footer), keeps block breaks. */
function htmlToText(html) {
  let s = html.replace(/<(script|style|noscript|nav|footer|header)\b[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr|\/section|\/ul|\/ol|\/table)\b[^>]*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] || m);
  return s.replace(/[ \t ]+/g, " ").replace(/\n\s*\n+/g, "\n").replace(/^ +| +$/gm, "").trim();
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  for (const doc of LIST) {
    try {
      const res = await fetch(doc.url, { headers: { "user-agent": "Mozilla/5.0 (compatible; tos-eval/1.0)", "accept-language": doc.lang } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = htmlToText(await res.text());
      fs.writeFileSync(path.join(DIR, doc.id + ".txt"), text, "utf8");
      const sha = crypto.createHash("sha256").update(text).digest("hex").slice(0, 12);
      console.log(`${doc.id}: ${text.length} chars, sha256:${sha}`);
    } catch (e) {
      console.error(`${doc.id}: FAILED (${e.message})`);
      process.exitCode = 1;
    }
  }
})();
