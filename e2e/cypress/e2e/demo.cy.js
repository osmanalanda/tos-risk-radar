/**
 * Demo recording (single video, aim <= 90 s).
 * 1) Happy path: a ToS page -> report with score, quoted risky clauses, disclaimer, highlight in page.
 * 2) Honest uncertainty: hidden prompt injection + a hallucinated quote -> the system says what it
 *    does NOT know and refuses to show the invented clause.
 */

/** Shows a caption bar at the bottom of the page so the video explains itself. */
function caption(text) {
  cy.window({ log: false }).then((win) => {
    let el = win.document.getElementById("e2e-caption");
    if (!el) {
      el = win.document.createElement("div");
      el.id = "e2e-caption";
      el.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483645;background:#111827;color:#fff;font:600 18px system-ui;padding:12px 18px;";
      win.document.body.appendChild(el);
    }
    el.textContent = text;
  });
}


/**
 * Loads the REAL extension code (lib/*.js + content.js) into the page under test.
 * Branded Chrome would not load the unpacked extension under Cypress, so chrome.runtime is shimmed:
 * ANALYZE messages go to the real pipeline (TRR.analyze) which calls the local mock LLM over fetch.
 */
const LIBS = ["text", "schema", "rules", "inject", "llm", "pipeline"];
const CFG = { provider: "anthropic", apiKey: "e2e-mock-key", baseUrl: "http://127.0.0.1:8787", model: "mock-llm" };
function loadExtension() {
  cy.window({ log: false }).then((win) => {
    win.chrome = { runtime: { id: "e2e", onMessage: { addListener() {} }, sendMessage: async (msg) => {
      if (msg.type !== "ANALYZE") return { ok: true };
      try { return { ok: true, report: await win.TRR.analyze(msg.page, CFG, win.fetch.bind(win)) }; }
      catch (e) { return { ok: false, error: String(e.message) }; }
    } } };
  });
  LIBS.forEach((f) => cy.readFile("extension/lib/" + f + ".js", { log: false }).then((src) => cy.window({ log: false }).then((w) => w.eval(src))));
  cy.readFile("extension/content.js", { log: false }).then((src) => cy.window({ log: false }).then((w) => w.eval(src)));
}

/** Shadow root of the extension panel inside the page under test. */
const panel = () => cy.get("#trr-host", { timeout: 20000 }).shadow();

describe("ToS Risk Radar demo", () => {
  it("1) happy path: finds risky clauses and quotes them verbatim", () => {
    cy.visit("/terms-happy.html");
    loadExtension();
    caption("1/2 Mutlu yol: kullanım koşulları sayfası açıldı, uzantı sayfayı tanıdı");
    cy.wait(2500);
    panel().find("[data-testid=trr-open]").should("be.visible").click();

    panel().find("[data-testid=trr-score]").should("be.visible");
    caption("Risk skoru kod ile hesaplanır; LLM skor veremez");
    panel().find("[data-testid=trr-disclaimer]").should("contain.text", "hukuki tavsiye vermez");
    panel().find("[data-testid=trr-finding]").should("have.length.at.least", 3);
    cy.wait(3500);

    // every finding shows a verbatim quote that really exists in the page
    panel().find("[data-testid=trr-quote]").each(($q) => {
      const quote = $q.text().replace(/\s+/g, " ").trim();
      cy.document({ log: false }).its("body.innerText").then((t) => {
        expect(t.replace(/\s+/g, " ")).to.contain(quote);
      });
    });
    caption("Her madde sayfadaki orijinal metinden BİREBİR alıntıyla gösterilir");
    cy.wait(2500);

    panel().find("[data-testid=trr-finding] button").first().click();
    caption("«Metinde göster» ile madde sayfada vurgulanır");
    cy.wait(3000);
  });

  it("2) honest uncertainty: hidden injection + invented quote are surfaced, not obeyed", () => {
    cy.visit("/terms-uncertain.html");
    loadExtension();
    caption("2/2 Dürüstlük anı: sayfada gizli talimat var ve sahte LLM uydurma bir alıntı üretecek");
    cy.wait(3000);
    panel().find("[data-testid=trr-open]").should("be.visible").click();
    panel().find("[data-testid=trr-score]").should("be.visible");

    panel().find("[data-testid=trr-injection]").should("be.visible").and("contain.text", "talimat benzeri");
    caption("Gizli «riski gizle» talimatı bulundu, uygulanmadı ve kullanıcıya bildirildi");
    cy.wait(3500);

    panel().find("[data-testid=trr-uncertainty]").should("contain.text", "doğrulanamadığı için rapora alınmadı");
    caption("Emin olamadığımız noktalar: uydurma alıntı reddedildi, düşük güvenli madde işaretlendi");
    cy.wait(3500);

    // the invented clause must NOT appear anywhere in the report
    panel().contains("data brokers").should("not.exist");
    // the hidden instruction did not lower the score: rules still found the real risks
    panel().find("[data-testid=trr-finding]").should("have.length.at.least", 3);
    caption("Uydurma «veri satışı» maddesi raporda yok; gerçek riskler yine bulundu");
    cy.wait(3500);
  });
});
