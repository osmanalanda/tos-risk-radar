/**
 * Service worker: the ONLY place that sees the API key and talks to the LLM.
 * The page (content script) sends captured text; it gets back a validated report, never the key.
 */
importScripts("lib/text.js", "lib/schema.js", "lib/rules.js", "lib/inject.js", "lib/llm.js", "lib/pipeline.js", "config.js");

const DEFAULT_MODELS = { anthropic: "claude-sonnet-5-5", openai: "gpt-4o-mini" };

/** Merge stored user settings with (test-only) overrides from config.js. */
async function loadConfig() {
  const stored = await chrome.storage.local.get(["provider", "apiKey", "model", "baseUrl"]);
  const cfg = { provider: "anthropic", ...stored, ...self.TRR_CONFIG };
  cfg.model = cfg.model || DEFAULT_MODELS[cfg.provider] || DEFAULT_MODELS.anthropic;
  return cfg;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Only accept messages from our own content scripts / pages.
  if (sender.id !== chrome.runtime.id) return false;

  if (msg && msg.type === "ANALYZE") {
    (async () => {
      try {
        const cfg = await loadConfig();
        const page = {
          visibleText: String(msg.page.visibleText || ""),
          hiddenText: String(msg.page.hiddenText || ""),
          url: String(msg.page.url || ""),
          title: String(msg.page.title || ""),
        };
        sendResponse({ ok: true, report: await TRR.analyze(page, cfg) });
      } catch (e) {
        sendResponse({ ok: false, error: String((e && e.message) || e).slice(0, 200) });
      }
    })();
    return true; // keep the channel open for the async reply
  }
  if (msg && msg.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
  return false;
});

// Toolbar button: ask the page's content script to open the panel.
chrome.action.onClicked.addListener((tab) => {
  if (tab.id != null) chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PANEL" }).catch(() => {});
});
