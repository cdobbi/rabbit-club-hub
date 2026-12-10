const test = require("node:test");
const assert = require("node:assert/strict");
const { createMailer } = require("../mailer.js");

test("the mailer sends nothing without SMTP settings and reports why", async () => {
  const mailer = createMailer({});
  assert.equal(mailer.configured, false);
  assert.deepEqual(await mailer.send({ to: "a@example.com", subject: "Hi", text: "Hello" }), { status: "not-configured" });
});
