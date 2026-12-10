const test = require("node:test");
const assert = require("node:assert/strict");
const { createAccounts, hashPassword, verifyPassword } = require("../accounts.js");

test("passwords are salted and verified without storing the password", async () => {
  const password = "a sufficiently long password";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.ok(!first.includes(password));
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("an incorrect password", first), false);
  assert.equal(await verifyPassword(password, "invalid"), false);
});

test("invalid account inputs are rejected before reaching the database", async () => {
  const accounts = createAccounts("postgresql://localhost/not-connected");
  try {
    await assert.rejects(() => accounts.createAccount({ email: "not-an-email", password: "a sufficiently long password", workspace: "member" }), /email/i);
    await assert.rejects(() => accounts.createAccount({ email: "user@example.com", password: "a sufficiently long password", workspace: "other" }), /workspace/i);
    await assert.rejects(() => accounts.createAccount({ email: "user@example.com", password: "short", workspace: "member" }), /password/i);
    const club = { email: "club@example.com", password: "a sufficiently long password", confirmPassword: "a sufficiently long password", clubName: "Test Club" };
    for (const workspace of ["show", "breed"]) {
      await assert.rejects(() => accounts.createAccount({ ...club, workspace }), /4-digit access code/);
      await assert.rejects(() => accounts.createAccount({ ...club, workspace, accessCode: "1234" }), /4-digit access code/);
    }
    assert.equal(await accounts.getSession("invalid"), null);
    await assert.rejects(() => accounts.approveAccount("invalid", "invalid"), /administrator/i);
  } finally {
    await accounts.close();
  }
});
