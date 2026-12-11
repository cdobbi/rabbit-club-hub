const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Pool } = require("pg");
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
    await assert.rejects(() => accounts.listAccounts("invalid"), /administrator/i);
  } finally {
    await accounts.close();
  }
});

test("migration restores activity history for existing sessions", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const schema = `rch_test_${randomUUID().replace(/-/g, "")}`;
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let accounts;
  let schemaCreated = false;
  try {
    await pool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set("options", `-c search_path=${schema}`);
    accounts = createAccounts(url.toString());
    await accounts.migrate();

    const accountId = randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await pool.query(
      `INSERT INTO ${schema}.rch_accounts (id, email, workspace, password_hash, status)
       VALUES ($1, $2, 'member', 'unused', 'approved')`,
      [accountId, "session-test@example.com"],
    );
    await pool.query(
      `INSERT INTO ${schema}.rch_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)`,
      ["legacy-session", accountId, expiresAt],
    );

    await accounts.migrate();
    await accounts.migrate();
    const { rows } = await pool.query(
      `SELECT signed_in_at, last_activity_at, is_active FROM ${schema}.rch_activity_sessions WHERE token_hash = $1`,
      ["legacy-session"],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].signed_in_at.getTime(), expiresAt.getTime() - 12 * 60 * 60 * 1000);
    assert.equal(rows[0].last_activity_at, null);
    assert.equal(rows[0].is_active, false);
  } finally {
    if (accounts) await accounts.close();
    if (schemaCreated) await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  }
});
