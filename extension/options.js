// Options page: stores provider / key / model in chrome.storage.local (never synced, never given to pages).
const $ = (id) => document.getElementById(id);

chrome.storage.local.get(["provider", "apiKey", "model", "baseUrl"]).then((s) => {
  $("provider").value = s.provider || "anthropic";
  $("key").value = s.apiKey || "";
  $("model").value = s.model || "";
  $("base").value = s.baseUrl || "";
});

$("save").addEventListener("click", async () => {
  const baseUrl = $("base").value.trim();
  const status = $("status");
  try {
    // A custom endpoint needs its own host permission (asked inside this click = user gesture).
    if (baseUrl) {
      const u = new URL(baseUrl);
      if (u.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(u.hostname)) throw new Error("Özel uç nokta https olmalı.");
      const granted = await chrome.permissions.request({ origins: [u.origin + "/*"] });
      if (!granted) throw new Error("Uç nokta izni verilmedi.");
    }
    await chrome.storage.local.set({
      provider: $("provider").value, apiKey: $("key").value.trim(), model: $("model").value.trim(), baseUrl,
    });
    status.textContent = "Kaydedildi ✓";
  } catch (e) {
    status.textContent = "Hata: " + e.message;
  }
});
