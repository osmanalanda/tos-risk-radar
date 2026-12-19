// Cypress loads the real content.js + analysis pipeline into local fixture pages (chrome.* is shimmed, see spec)
// and talks to a local MOCK LLM. Usage: npm run e2e  ->  cypress/videos/demo.cy.js.mp4
const { defineConfig } = require("cypress");
const servers = require("./e2e/server.js");

module.exports = defineConfig({
  video: true,
  videoCompression: 20,
  viewportWidth: 1280,
  viewportHeight: 720,
  defaultCommandTimeout: 15000,
  e2e: {
    baseUrl: "http://127.0.0.1:8788",
    specPattern: "e2e/cypress/e2e/*.cy.js",
    supportFile: false,
    setupNodeEvents(on) {
      servers.start();
      on("after:run", () => servers.stop());
    },
  },
});
