// Shared test helpers: a synthetic ToS, and fake fetch implementations that mimic LLM replies.
"use strict";

/** Synthetic terms of service (>1500 chars so it counts as a real document). */
const FILLER = "These Terms govern your use of the Service. Please read them carefully before using it. " +
  "By accessing the Service you agree to be bound by these Terms and our Privacy Notice. ";
const SAMPLE_TOS = [
  "Terms of Service",
  FILLER.repeat(6),
  "Your subscription will automatically renew at the end of each billing period unless you cancel at least 48 hours before the renewal date.",
  "All fees are non-refundable and we do not provide refunds for partial periods.",
  "We may share your personal information with third parties, including advertising partners and affiliates.",
  "We may modify these Terms at any time without prior notice, and your continued use means you accept the changes.",
  "You grant us a worldwide, perpetual, irrevocable, royalty-free license to use any content you upload.",
  "Any dispute will be resolved exclusively through binding arbitration, and you waive any right to a jury trial or class action.",
  "We do not sell your personal data to anyone.",
  FILLER.repeat(4),
].join("\n");

/** Fake fetch returning an Anthropic-shaped tool_use reply with the given input object. */
function fakeAnthropic(input, capture) {
  return async (url, opts) => {
    if (capture) capture.push({ url, body: JSON.parse(opts.body), headers: opts.headers });
    return { ok: true, status: 200, json: async () => ({ content: [{ type: "tool_use", name: "report_findings", input }] }), text: async () => "" };
  };
}

const CFG = { provider: "anthropic", apiKey: "test-key", model: "test-model" };

module.exports = { SAMPLE_TOS, fakeAnthropic, CFG };
