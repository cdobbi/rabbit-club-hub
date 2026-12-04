const test = require("node:test");
const assert = require("node:assert/strict");
const { emailDraft } = require("../js/email.js");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");

test("email links preserve draft fields and punctuation", () => {
  const draft = emailDraft("mailto:demo%2Bclub@example.com?cc=copy%40example.com&bcc=private%40example.com&subject=Show%20%26%20sanctions%20%231&body=First%20line%0ASecond%20%2B%20line");
  assert.deepEqual(draft, {
    to: "demo+club@example.com", cc: "copy@example.com", bcc: "private@example.com",
    subject: "Show & sanctions #1", body: "First line\nSecond + line",
  });
});

test("multiple recipients, encoded email addresses and no subject are supported", () => {
  const draft = emailDraft("MAILTO:one%40example.com,two%40example.com?to=three%40example.com");
  assert.equal(draft.to, "one@example.com,two@example.com,three@example.com");
  assert.equal(draft.subject, "");
});

test("valid email clicks open directly and invalid links are blocked", () => {
  let handler, message = "";
  const context = {
    URLSearchParams,
    document: { addEventListener(_type, callback) { handler = callback; } },
    App: { reportError() {}, toast(text) { message = text; } },
  };
  vm.runInNewContext(readFileSync(require.resolve("../js/email.js"), "utf8"), context);
  const click = (href) => {
    let prevented = false;
    handler({ target: { closest: () => ({ getAttribute: () => href }) }, preventDefault() { prevented = true; } });
    return prevented;
  };
  assert.equal(click("mailto:demo@example.com?subject=Hello"), false);
  assert.equal(click("mailto:not-an-email"), true);
  assert.match(message, /Cannot open email/);
});

test("invalid email links report errors instead of opening a wrong or injected recipient", () => {
  for (const link of ["https://example.com", "mailto:", "mailto:not-an-email",
    "mailto:one@example.com?cc=invalid", "mailto:one@example.com%0ABcc:two@example.com",
    "mailto:one@example.com?subject=First%0AInjected", "mailto:%ZZ"]) {
    assert.throws(() => emailDraft(link));
  }
});
