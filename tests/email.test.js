const test = require("node:test");
const assert = require("node:assert/strict");
const { emailDraft, composeLinks } = require("../js/email.js");

test("Gmail and both Outlook account types preserve draft fields and punctuation", () => {
  const draft = emailDraft("mailto:demo%2Bclub@example.com?cc=copy%40example.com&bcc=private%40example.com&subject=Show%20%26%20sanctions%20%231&body=First%20line%0ASecond%20%2B%20line");
  const links = composeLinks(draft);
  const gmail = new URL(links.gmail);
  assert.equal(gmail.hostname, "mail.google.com");
  assert.equal(gmail.searchParams.get("to"), "demo+club@example.com");
  assert.equal(gmail.searchParams.get("su"), "Show & sanctions #1");
  assert.equal(gmail.searchParams.get("body"), "First line\nSecond + line");
  for (const key of ["outlookPersonal", "outlookWork"]) {
    const url = new URL(links[key]);
    assert.equal(url.pathname, "/mail/deeplink/compose");
    for (const field of ["to", "cc", "bcc", "subject", "body"]) assert.equal(url.searchParams.get(field), draft[field]);
  }
  assert.equal(new URL(links.outlookPersonal).hostname, "outlook.live.com");
  assert.equal(new URL(links.outlookWork).hostname, "outlook.office.com");
  assert.deepEqual(emailDraft(links.defaultMail), draft);
});

test("multiple recipients, encoded email addresses and no subject are supported", () => {
  const draft = emailDraft("MAILTO:one%40example.com,two%40example.com?to=three%40example.com");
  assert.equal(draft.to, "one@example.com,two@example.com,three@example.com");
  assert.equal(draft.subject, "");
  assert.equal(new URL(composeLinks(draft).gmail).searchParams.get("to"), draft.to);
});

test("invalid email links report errors instead of opening a wrong or injected recipient", () => {
  for (const link of ["https://example.com", "mailto:", "mailto:not-an-email",
    "mailto:one@example.com?cc=invalid", "mailto:one@example.com%0ABcc:two@example.com",
    "mailto:one@example.com?subject=First%0AInjected", "mailto:%ZZ"]) {
    assert.throws(() => emailDraft(link));
  }
});
