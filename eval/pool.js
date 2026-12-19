#!/usr/bin/env node
/**
 * Candidate pool for human labeling: prints paragraphs matching a deliberately BROAD keyword net
 * (much wider than the detector's rules) so the labeler reviews them. Usage: node eval/pool.js <doc-id>
 * Method note: recall is measured against what the labeler marked inside this pool; risky text the
 * net missed is not counted (see README "limits").
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const id = process.argv[2];
const text = fs.readFileSync(path.join(__dirname, "corpus", id + ".txt"), "utf8");
const NET = /sell|sale|share|third|partner|affiliat|advertis|renew|cancel|refund|arbitrat|class|waive|jury|liab|damages|indemn|terminat|suspen|discretion|without notice|modify|change|perpetual|irrevocable|worldwide|licen|retain|indefinite|cookie|track|profil|governing|jurisdiction|court|price|fee|charge|satış|sat[ıi]|payla[sş]|[üu]çüncü|ucuncu|reklam|yenile|iptal|iade|tahkim|toplu dava|sorumlu|zarar|fesih|askıya|askiya|tek tarafl|değiştir|degistir|süresiz|suresiz|lisans|sakla|çerez|cerez|hukuk|yetkili|mahkeme|ücret|ucret|fiyat/i;
const paras = text.split("\n").map((p) => p.trim()).filter((p) => p.length >= 60);
let shown = 0;
for (const p of paras) {
  if (!NET.test(p)) continue;
  shown++;
  console.log(`> ${p.slice(0, 300)}${p.length > 300 ? " …" : ""}`);
}
console.error(`${shown}/${paras.length} paragraphs in pool`);
