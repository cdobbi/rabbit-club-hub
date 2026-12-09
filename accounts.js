"use strict";

const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { Pool } = require("pg");

const scrypt = promisify(crypto.scrypt);
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const WORKSPACES = new Set(["member", "show", "breed"]);

function normalizeEmail(value) {
  if (typeof value !== "string") throw new Error("Enter a valid email address.");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }
  return email;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 1024) {
    throw new Error("Password must contain at least 12 characters and at most 1024 bytes.");
  }
}

async function hashPassword(password) {
  validatePassword(password);
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 32, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > 1024 || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt" || !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  const expected = Buffer.from(parts[2], "hex");
  const actual = await scrypt(password, Buffer.from(parts[1], "hex"), expected.length, SCRYPT_OPTIONS);
  return crypto.timingSafeEqual(actual, expected);
}

function sessionHash(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createAccounts(databaseUrl) {
  if (typeof databaseUrl !== "string" || !databaseUrl) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({ connectionString: databaseUrl });

  async function migrate() {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [1484751362]);
      await client.query(`
        CREATE TABLE IF NOT EXISTS rch_accounts (
          id uuid PRIMARY KEY,
          email text NOT NULL,
          workspace text NOT NULL CHECK (workspace IN ('member', 'show', 'breed')),
          password_hash text NOT NULL,
          status text NOT NULL CHECK (status IN ('pending', 'approved')),
          is_admin boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          UNIQUE (email, workspace)
        );
        CREATE TABLE IF NOT EXISTS rch_sessions (
          token_hash text PRIMARY KEY,
          account_id uuid NOT NULL REFERENCES rch_accounts(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        );
        CREATE INDEX IF NOT EXISTS rch_sessions_account_id_idx ON rch_sessions(account_id);
        CREATE TABLE IF NOT EXISTS rch_approval_log (
          id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          account_id uuid NOT NULL REFERENCES rch_accounts(id),
          approved_by uuid NOT NULL REFERENCES rch_accounts(id),
          approved_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function createAccount({ email, password, workspace }) {
    email = normalizeEmail(email);
    if (!WORKSPACES.has(workspace)) throw new Error("Choose a valid workspace.");
    const passwordHash = await hashPassword(password);
    try {
      const { rows } = await pool.query(
        `INSERT INTO rch_accounts (id, email, workspace, password_hash, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, email, workspace, status`,
        [crypto.randomUUID(), email, workspace, passwordHash, workspace === "member" ? "approved" : "pending"],
      );
      return rows[0];
    } catch (error) {
      if (error.code === "23505") throw new Error("An account already exists for this email and workspace.");
      throw error;
    }
  }

  async function authenticate({ email, password, workspace }) {
    email = normalizeEmail(email);
    if (!WORKSPACES.has(workspace) || typeof password !== "string" || Buffer.byteLength(password, "utf8") > 1024) {
      throw new Error("Invalid email or password.");
    }
    const { rows } = await pool.query(
      "SELECT id, email, workspace, password_hash, status FROM rch_accounts WHERE email = $1 AND workspace = $2",
      [email, workspace],
    );
    const account = rows[0];
    const dummyHash = "scrypt$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";
    if (!await verifyPassword(password, account?.password_hash || dummyHash) || !account) {
      throw new Error("Invalid email or password.");
    }
    if (account.status !== "approved") throw new Error("This account is awaiting approval.");
    const token = crypto.randomBytes(32).toString("hex");
    await pool.query(
      "INSERT INTO rch_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')",
      [sessionHash(token), account.id],
    );
    return { token, account: { id: account.id, email: account.email, workspace: account.workspace } };
  }

  async function getSession(token) {
    const hash = sessionHash(token);
    if (!hash) return null;
    const { rows } = await pool.query(
      `SELECT a.id, a.email, a.workspace, a.is_admin
       FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND a.status = 'approved'`,
      [hash],
    );
    return rows[0] || null;
  }

  async function signOut(token) {
    const hash = sessionHash(token);
    if (hash) await pool.query("DELETE FROM rch_sessions WHERE token_hash = $1", [hash]);
  }

  async function pendingAccounts(token) {
    const administrator = await getSession(token);
    if (!administrator?.is_admin) throw new Error("Administrator access is required.");
    const { rows } = await pool.query(
      "SELECT id, email, workspace, created_at FROM rch_accounts WHERE status = 'pending' ORDER BY created_at, id",
    );
    return rows;
  }

  async function approveAccount(token, accountId) {
    const hash = sessionHash(token);
    if (!hash || typeof accountId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)) {
      throw new Error("Administrator access and a valid account are required.");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT a.id FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
         WHERE s.token_hash = $1 AND s.expires_at > now() AND a.status = 'approved' AND a.is_admin
         FOR UPDATE OF a`,
        [hash],
      );
      if (!rows.length) throw new Error("Administrator access is required.");
      const updated = await client.query(
        "UPDATE rch_accounts SET status = 'approved' WHERE id = $1 AND status = 'pending' RETURNING id, email, workspace, status",
        [accountId],
      );
      if (!updated.rows.length) throw new Error("The account is not awaiting approval.");
      await client.query("INSERT INTO rch_approval_log (account_id, approved_by) VALUES ($1, $2)", [accountId, rows[0].id]);
      await client.query("COMMIT");
      return updated.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  return { migrate, createAccount, authenticate, getSession, signOut, pendingAccounts, approveAccount, close: () => pool.end() };
}

module.exports = { createAccounts, hashPassword, verifyPassword };

if (require.main === module) {
  let accounts;
  try {
    accounts = createAccounts(process.env.DATABASE_URL);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  if (accounts) {
    accounts.migrate()
      .then(() => console.log("Account tables are ready."))
      .catch((error) => {
        console.error("Account migration failed:", error.message);
        process.exitCode = 1;
      })
      .finally(() => accounts.close());
  }
}
