const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("demo and slideshow credit links reach the requested contacts", () => {
  for (const file of ["index.html", path.join("presentation", "index.html")]) {
    const html = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/);
    assert.ok(footer, `${file} has a footer`);
    assert.match(footer[0], /<a href="mailto:HopNcode@gmail\.com">HopNcode<\/a>/);
    assert.match(footer[0], /<a href="https:\/\/www\.warren-ledger\.com">Warren Ledger<\/a>/);
    assert.match(footer[0], /HopNcode<\/a>&trade; and .*Warren Ledger<\/a>&trade;\. &copy; 2026\. All rights reserved\./);
  }
});
