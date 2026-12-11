"use strict";

const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { Pool } = require("pg");
const { createMailer } = require("./mailer.js");
const { migrateSharedRecords, readSharedRecords } = require("./shared-records.js");
const { migrateWorkflow, createWorkflow, nationalClubs, claimNationalClub, importNationalClubs, hostClubList, specialtyClubList, importHostClubs } = require("./workflow.js");
const { createStripePayments } = require("./stripe-payments.js");

const scrypt = promisify(crypto.scrypt);
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const WORKSPACES = new Set(["member", "show", "breed"]);
const ADMIN_EMAIL = "hopncode@gmail.com";

class AccountError extends Error {}

function normalizeEmail(value) {
  if (typeof value !== "string") throw new AccountError("Enter a valid email address.");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AccountError("Enter a valid email address.");
  }
  return email;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 10 || Buffer.byteLength(password, "utf8") > 1024) {
    throw new AccountError("Password must contain at least 10 characters and at most 1024 bytes.");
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

// Host and breed club accounts are limited to a private preview for now; the code is checked here, never in the browser.
const PREVIEW_ACCESS_CODE = "9876";

function createAccounts(databaseUrl) {
  if (typeof databaseUrl !== "string" || !databaseUrl) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({ connectionString: databaseUrl });
  const mailer = createMailer();

  async function createSession(connection, accountId) {
    const token = crypto.randomBytes(32).toString("hex");
    const hash = sessionHash(token);
    await connection.query(
      `WITH created AS (
         INSERT INTO rch_sessions (token_hash, account_id, expires_at)
         VALUES ($1, $2, now() + interval '12 hours')
         RETURNING token_hash, account_id
       )
       INSERT INTO rch_activity_sessions (id, token_hash, account_id)
       SELECT $3, token_hash, account_id FROM created`,
      [hash, accountId, crypto.randomUUID()],
    );
    return token;
  }

  async function closeActivitySessions(connection, { accountId, tokenHash }) {
    const predicate = accountId ? "account_id = $1" : "token_hash = $1";
    const value = accountId || tokenHash;
    if (!value) return;
    await connection.query(
      `UPDATE rch_activity_sessions
       SET active_seconds = active_seconds + CASE
             WHEN is_active AND last_activity_at > now() - interval '5 minutes'
               THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - last_activity_at))::bigint)
             ELSE 0
           END,
           last_activity_at = now(), is_active = false, ended_at = now()
       WHERE ended_at IS NULL AND ${predicate}`,
      [value],
    );
  }

  async function migrate() {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [1484751362]);
      await client.query(`
        CREATE TABLE IF NOT EXISTS rch_clubs (
          id uuid PRIMARY KEY,
          name text NOT NULL,
          workspace text NOT NULL CHECK (workspace IN ('show', 'breed'))
        );
        CREATE TABLE IF NOT EXISTS rch_accounts (
          id uuid PRIMARY KEY,
          email text NOT NULL,
          workspace text NOT NULL CHECK (workspace IN ('member', 'show', 'breed', 'admin')),
          password_hash text NOT NULL,
          status text NOT NULL CHECK (status IN ('pending', 'approved')),
          is_admin boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          UNIQUE (email, workspace)
        );
        ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS club_id uuid REFERENCES rch_clubs(id);
        ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;
        ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS locked_at timestamptz;
        ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS archived_at timestamptz;
        CREATE TABLE IF NOT EXISTS rch_email_tokens (
          token_hash text PRIMARY KEY,
          account_id uuid NOT NULL REFERENCES rch_accounts(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        );
        ALTER TABLE rch_accounts DROP CONSTRAINT IF EXISTS rch_accounts_workspace_check;
        ALTER TABLE rch_accounts ADD CONSTRAINT rch_accounts_workspace_check
          CHECK (workspace IN ('member', 'show', 'breed', 'admin'));
        CREATE TABLE IF NOT EXISTS rch_sessions (
          token_hash text PRIMARY KEY,
          account_id uuid NOT NULL REFERENCES rch_accounts(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        );
        CREATE INDEX IF NOT EXISTS rch_sessions_account_id_idx ON rch_sessions(account_id);
        CREATE TABLE IF NOT EXISTS rch_activity_sessions (
          id uuid PRIMARY KEY,
          token_hash text NOT NULL UNIQUE,
          account_id uuid NOT NULL REFERENCES rch_accounts(id) ON DELETE CASCADE,
          signed_in_at timestamptz NOT NULL DEFAULT now(),
          last_activity_at timestamptz DEFAULT now(),
          active_seconds bigint NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
          is_active boolean NOT NULL DEFAULT false,
          ended_at timestamptz
        );
        ALTER TABLE rch_activity_sessions ALTER COLUMN last_activity_at DROP NOT NULL;
        ALTER TABLE rch_activity_sessions ALTER COLUMN is_active SET DEFAULT false;
        CREATE INDEX IF NOT EXISTS rch_activity_sessions_account_time_idx
          ON rch_activity_sessions(account_id, signed_in_at DESC);
        CREATE TABLE IF NOT EXISTS rch_password_reset_tokens (
          token_hash text PRIMARY KEY,
          account_id uuid NOT NULL REFERENCES rch_accounts(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        );
        CREATE INDEX IF NOT EXISTS rch_password_reset_tokens_account_id_idx ON rch_password_reset_tokens(account_id);
      `);
      await client.query("UPDATE rch_accounts SET status = 'approved' WHERE status = 'pending'");
      const { rows: existingSessions } = await client.query(
        `SELECT s.token_hash, s.account_id, s.expires_at
         FROM rch_sessions s
         LEFT JOIN rch_activity_sessions a ON a.token_hash = s.token_hash
         WHERE s.expires_at > now() AND a.token_hash IS NULL`,
      );
      for (const session of existingSessions) {
        await client.query(
          `INSERT INTO rch_activity_sessions (id, token_hash, account_id, signed_in_at, last_activity_at, is_active)
           VALUES ($1, $2, $3, $4::timestamptz - interval '12 hours', NULL, false)
           ON CONFLICT (token_hash) DO NOTHING`,
          [crypto.randomUUID(), session.token_hash, session.account_id, session.expires_at],
        );
      }
      const { rows: unauthorizedAdmins } = await client.query(
        "SELECT id FROM rch_accounts WHERE is_admin = true AND lower(trim(email)) <> $1",
        [ADMIN_EMAIL],
      );
      for (const account of unauthorizedAdmins) {
        await closeActivitySessions(client, { accountId: account.id });
      }
      await client.query(
        `DELETE FROM rch_sessions
         WHERE account_id IN (
           SELECT id FROM rch_accounts WHERE is_admin = true AND lower(trim(email)) <> $1
         )`,
        [ADMIN_EMAIL],
      );
      await client.query(
        "UPDATE rch_accounts SET is_admin = false WHERE is_admin = true AND lower(trim(email)) <> $1",
        [ADMIN_EMAIL],
      );
      await migrateSharedRecords(client);
      await migrateWorkflow(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function createEmailToken(connection, accountId) {
    const token = crypto.randomBytes(32).toString("hex");
    await connection.query("DELETE FROM rch_email_tokens WHERE account_id = $1", [accountId]);
    await connection.query("INSERT INTO rch_email_tokens (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '24 hours')", [sessionHash(token), accountId]);
    return token;
  }
  async function sendVerification(email, name, token, origin) {
    const link = `${origin}/api/accounts/verify?token=${token}`;
    const result = await mailer.send({
      to: email,
      subject: "Confirm your email for Rabbit Club Hub",
      text: `Hello${name ? " " + name : ""},\n\nPlease confirm your email address to finish setting up your Rabbit Club Hub account:\n\n${link}\n\nThis link works for 24 hours. If you did not create an account, you can ignore this message.\n\nRabbit Club Hub\nQuestions? Email Christi at HopNcode@gmail.com.`,
    });
    if (result.status !== "sent") console.error("Verification email not sent:", result.error || result.status);
    return result.status === "sent" ? "sent" : "failed";
  }
  async function resendVerification(email, origin) {
    email = normalizeEmail(email);
    if (!mailer.configured || !origin) return;
    const { rows } = await pool.query("SELECT id, email, workspace FROM rch_accounts WHERE email = $1 AND email_verified = false AND is_admin = false", [email]);
    for (const row of rows) {
      const token = await createEmailToken(pool, row.id);
      await sendVerification(row.email, "", token, origin);
    }
  }
  // Marks the email confirmed and signs the person in, so the link takes them straight into their hub.
  async function verifyEmail(rawToken) {
    const hash = typeof rawToken === "string" && /^[0-9a-f]{64}$/.test(rawToken) ? sessionHash(rawToken) : null;
    if (!hash) return null;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: [row] } = await client.query(
        `SELECT t.account_id, a.workspace FROM rch_email_tokens t JOIN rch_accounts a ON a.id = t.account_id
         WHERE t.token_hash = $1 AND t.expires_at > now() FOR UPDATE OF t`, [hash]);
      if (!row) { await client.query("ROLLBACK"); return null; }
      await client.query("UPDATE rch_accounts SET email_verified = true WHERE id = $1", [row.account_id]);
      await client.query("DELETE FROM rch_email_tokens WHERE account_id = $1", [row.account_id]);
      const token = await createSession(client, row.account_id);
      await client.query("COMMIT");
      return { token, workspace: row.workspace };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function createAccount({ email, password, confirmPassword, workspace, clubName, memberName, nationalClubId, accessCode }, origin = "") {
    email = normalizeEmail(email);
    if (!WORKSPACES.has(workspace)) throw new AccountError("Choose a valid workspace.");
    if (password !== confirmPassword) throw new AccountError("Passwords do not match.");
    if (workspace === "member") {
      if (typeof memberName !== "string" || !memberName.trim() || memberName.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(memberName)) {
        throw new AccountError("Enter your name, up to 200 characters.");
      }
      memberName = memberName.trim();
    }
    if (nationalClubId !== undefined && (workspace !== "breed" || typeof nationalClubId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(nationalClubId))) {
      throw new AccountError("Choose a breed club from the list.");
    }
    if (workspace !== "member" && !nationalClubId) {
      if (typeof clubName !== "string" || !clubName.trim() || clubName.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(clubName)) {
        throw new AccountError("Enter a club name of at most 200 characters.");
      }
      clubName = clubName.trim();
    }
    if (workspace !== "member" && String(accessCode ?? "").trim() !== PREVIEW_ACCESS_CODE) {
      throw new AccountError("Enter the 4-digit access code. To try Rabbit Club Hub, email Christi at HopNcode@gmail.com for a code.");
    }
    if (!mailer.configured || !origin) {
      throw new AccountError("Email verification is unavailable. Configure email delivery before creating an account.");
    }
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      let national = null;
      if (nationalClubId) {
        ({ rows: [national] } = await client.query("SELECT id, name, email, requests_to, reports_to FROM rch_national_clubs WHERE id = $1 AND is_test = false FOR UPDATE", [nationalClubId]));
        if (!national) throw new AccountError("Choose a breed club from the list.");
        const { rows: taken } = await client.query("SELECT 1 FROM rch_accounts WHERE national_club_id = $1 AND status = 'approved'", [national.id]);
        if (taken.length) throw new AccountError("That breed club already has an account.");
        clubName = national.name;
      }
      const clubId = workspace === "member" ? null : crypto.randomUUID();
      if (clubId) {
        await client.query("INSERT INTO rch_clubs (id, name, workspace) VALUES ($1, $2, $3)", [clubId, clubName, workspace]);
      }
      const { rows } = await client.query(
        `INSERT INTO rch_accounts (id, email, workspace, password_hash, status, club_id, national_club_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, email, workspace, status, is_admin`,
        [crypto.randomUUID(), email, workspace, passwordHash, "approved", clubId, national?.id || null],
      );
      const account = rows[0];
      if (national) await claimNationalClub(client, clubId, national.id);
      if (workspace === "member") {
        await client.query("INSERT INTO rch_members (id, name, email, account_id) VALUES ($1, $2, $3, $4)", [crypto.randomUUID(), memberName, email, account.id]);
      }
      await client.query("UPDATE rch_accounts SET email_verified = false WHERE id = $1", [account.id]);
      const emailToken = await createEmailToken(client, account.id);
      await client.query("COMMIT");
      const verification = await sendVerification(email, memberName || clubName || "", emailToken, origin);
      return { account, token: null, verification };
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") throw new AccountError(error.constraint === "rch_accounts_national_idx" ? "That breed club already has an account." : "An account already exists for this email and workspace.");
      throw error;
    } finally {
      client.release();
    }
  }

  async function authenticate({ email, password, workspace }) {
    email = normalizeEmail(email);
    if ((!WORKSPACES.has(workspace) && workspace !== "admin") || typeof password !== "string" || Buffer.byteLength(password, "utf8") > 1024) {
      throw new AccountError("Invalid email or password.");
    }
    const { rows } = await pool.query(
      `SELECT id, email, workspace, password_hash, email_verified FROM rch_accounts
       WHERE email = $1
         AND (($2 = 'admin' AND is_admin = true AND lower(trim(email)) = $3)
           OR ($2 <> 'admin' AND (workspace = $2 OR (is_admin = true AND lower(trim(email)) = $3))))
         AND locked_at IS NULL AND archived_at IS NULL
       ORDER BY (workspace = $2) DESC`,
      [email, workspace, ADMIN_EMAIL],
    );
    const dummyHash = "scrypt$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";
    let account;
    for (const candidate of rows) {
      if (await verifyPassword(password, candidate.password_hash)) {
        account = candidate;
        break;
      }
    }
    if (!rows.length) await verifyPassword(password, dummyHash);
    if (!account) throw new AccountError("Invalid email or password.");
    if (!account.email_verified) throw new AccountError("Please verify your email first. Open the link we emailed you, or request a new one.");
    const token = await createSession(pool, account.id);
    return { token, account: { id: account.id, email: account.email, workspace: account.workspace } };
  }

  async function getSession(token) {
    const hash = sessionHash(token);
    if (!hash) return null;
    const { rows } = await pool.query(
      `SELECT a.id, a.email, a.workspace,
              (a.is_admin AND lower(trim(a.email)) = $2) AS is_admin,
              a.is_test, a.club_id, m.id AS member_id
       FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
       LEFT JOIN rch_members m ON m.account_id = a.id
       WHERE s.token_hash = $1 AND s.expires_at > now()
         AND a.locked_at IS NULL AND a.archived_at IS NULL`,
      [hash, ADMIN_EMAIL],
    );
    return rows[0] || null;
  }

  async function administratorForToken(connection, token, lock = false) {
    const hash = sessionHash(token);
    if (!hash) return null;
    const { rows } = await connection.query(
      `SELECT a.id FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > now()
         AND a.is_admin = true AND lower(trim(a.email)) = $2
         AND a.locked_at IS NULL AND a.archived_at IS NULL${lock ? " FOR UPDATE OF a" : ""}`,
      [hash, ADMIN_EMAIL],
    );
    return rows[0] || null;
  }

  async function signOut(token) {
    const hash = sessionHash(token);
    if (!hash) return;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await closeActivitySessions(client, { tokenHash: hash });
      await client.query("DELETE FROM rch_sessions WHERE token_hash = $1", [hash]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function recordActivity(token, active) {
    const hash = sessionHash(token);
    if (!hash) throw new AccountError("Sign in to record activity.");
    if (typeof active !== "boolean") throw new AccountError("Invalid activity update.");
    const { rows } = await pool.query(
      `UPDATE rch_activity_sessions u
       SET active_seconds = u.active_seconds + CASE
             WHEN u.is_active AND u.last_activity_at > now() - interval '5 minutes'
               THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - u.last_activity_at))::bigint)
             ELSE 0
           END,
           last_activity_at = now(), is_active = $2
       FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
       WHERE u.token_hash = $1 AND u.token_hash = s.token_hash
         AND s.expires_at > now() AND u.ended_at IS NULL
         AND a.locked_at IS NULL AND a.archived_at IS NULL
       RETURNING u.id`,
      [hash, active],
    );
    if (!rows.length) throw new AccountError("Sign in to record activity.");
    return { recorded: true };
  }

  async function adminActivity(token) {
    if (!await administratorForToken(pool, token)) throw new AccountError("Administrator access is required.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE rch_activity_sessions u
         SET active_seconds = u.active_seconds + CASE
               WHEN u.is_active AND u.last_activity_at > s.expires_at - interval '5 minutes'
                 THEN GREATEST(0, LEAST(EXTRACT(EPOCH FROM (s.expires_at - u.last_activity_at))::bigint, 300))
               ELSE 0
             END,
             last_activity_at = s.expires_at, is_active = false, ended_at = s.expires_at
         FROM rch_sessions s
         WHERE u.token_hash = s.token_hash AND u.ended_at IS NULL AND s.expires_at <= now()`,
      );
      const { rows: accounts } = await client.query(
          `SELECT a.id, a.email, a.workspace,
                  COUNT(u.id)::integer AS sign_in_count,
                  MAX(u.signed_in_at) AS last_signed_in_at,
                  COALESCE(SUM(COALESCE(u.active_seconds, 0) + CASE
                    WHEN u.is_active AND u.ended_at IS NULL AND s.expires_at > now()
                      AND u.last_activity_at > now() - interval '5 minutes'
                    THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - u.last_activity_at))::bigint)
                    ELSE 0
                  END), 0)::bigint AS total_active_seconds,
                  COUNT(u.id) FILTER (
                    WHERE u.ended_at IS NULL AND s.expires_at > now()
                  )::integer AS signed_in_sessions,
                  COUNT(u.id) FILTER (
                    WHERE u.ended_at IS NULL AND s.expires_at > now()
                      AND u.is_active AND u.last_activity_at > now() - interval '5 minutes'
                  )::integer AS active_sessions
           FROM rch_accounts a
           LEFT JOIN rch_activity_sessions u ON u.account_id = a.id
           LEFT JOIN rch_sessions s ON s.token_hash = u.token_hash
           GROUP BY a.id
           ORDER BY a.email, a.workspace`,
      );
      const { rows: sessions } = await client.query(
          `SELECT u.id, a.email, a.workspace, u.signed_in_at, u.ended_at, u.last_activity_at,
                  u.active_seconds + CASE
                    WHEN u.is_active AND u.ended_at IS NULL AND s.expires_at > now()
                      AND u.last_activity_at > now() - interval '5 minutes'
                    THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - u.last_activity_at))::bigint)
                    ELSE 0
                  END AS active_seconds,
                  CASE
                    WHEN u.ended_at IS NOT NULL OR s.expires_at IS NULL OR s.expires_at <= now() THEN 'Signed out'
                    WHEN u.is_active AND u.last_activity_at > now() - interval '5 minutes' THEN 'Active now'
                    ELSE 'Signed in · idle'
                  END AS status
           FROM rch_activity_sessions u
           JOIN rch_accounts a ON a.id = u.account_id
           LEFT JOIN rch_sessions s ON s.token_hash = u.token_hash
           ORDER BY u.signed_in_at DESC`,
      );
      await client.query("COMMIT");
      return { accounts, sessions };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function sharedRecords(token) {
    const account = await getSession(token);
    if (!account) throw new AccountError("Sign in to view club records.");
    if (!account.is_admin && ((account.workspace === "member" && !account.member_id) ||
        (account.workspace !== "member" && !account.club_id))) {
      throw new AccountError("This account is not linked to a club or member record.");
    }
    return readSharedRecords(pool, account);
  }

  const workflow = createWorkflow(pool, AccountError);
  const stripePayments = createStripePayments(pool, workflow, AccountError);
  const records = async (token) => workflow.records(await getSession(token));
  const operate = async (token, name, body) => workflow.operate(await getSession(token), name, body);
  const reportFile = async (token, id) => workflow.readReportFile(await getSession(token), id);
  const stripeOnboard = async (token, origin) => stripePayments.onboard(await getSession(token), origin);
  const stripeCheckout = async (token, body, origin) => stripePayments.checkout(await getSession(token), body, origin);

  async function hasAdministrator() {
    const { rows } = await pool.query("SELECT 1 FROM rch_accounts WHERE is_admin = true AND lower(trim(email)) = $1 LIMIT 1", [ADMIN_EMAIL]);
    return rows.length > 0;
  }

  async function createFirstAdministrator({ email, password, confirmPassword }, expectedEmail) {
    email = normalizeEmail(email);
    if (!expectedEmail || normalizeEmail(expectedEmail) !== ADMIN_EMAIL || email !== ADMIN_EMAIL) {
      throw new AccountError("Only the authorized administrator email can be used for setup.");
    }
    if (password !== confirmPassword) throw new AccountError("Passwords do not match.");
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [1484751363]);
      const existing = await client.query("SELECT 1 FROM rch_accounts WHERE is_admin = true AND lower(trim(email)) = $1 LIMIT 1", [ADMIN_EMAIL]);
      if (existing.rows.length) throw new AccountError("An administrator already exists.");
      const { rows } = await client.query(
        `INSERT INTO rch_accounts (id, email, workspace, password_hash, status, is_admin)
         VALUES ($1, $2, 'admin', $3, 'approved', true) RETURNING id, email, workspace, status, is_admin`,
        [crypto.randomUUID(), email, passwordHash],
      );
      const token = await createSession(client, rows[0].id);
      await client.query("COMMIT");
      return { account: rows[0], token };
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") throw new AccountError("An administrator account already exists for this email.");
      throw error;
    } finally {
      client.release();
    }
  }

  async function changePassword(token, { currentPassword, password, confirmPassword }) {
    const hash = sessionHash(token);
    if (!hash) throw new AccountError("Sign in before changing your password.");
    if (password !== confirmPassword) throw new AccountError("Passwords do not match.");
    validatePassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT a.id, a.password_hash FROM rch_sessions s JOIN rch_accounts a ON a.id = s.account_id
         WHERE s.token_hash = $1 AND s.expires_at > now()
           AND a.locked_at IS NULL AND a.archived_at IS NULL FOR UPDATE OF a`,
        [hash],
      );
      if (!rows.length) throw new AccountError("Sign in before changing your password.");
      if (!await verifyPassword(currentPassword, rows[0].password_hash)) throw new AccountError("Current password is incorrect.");
      const passwordHash = await hashPassword(password);
      await client.query("UPDATE rch_accounts SET password_hash = $1 WHERE id = $2", [passwordHash, rows[0].id]);
      await closeActivitySessions(client, { accountId: rows[0].id });
      await client.query("DELETE FROM rch_sessions WHERE account_id = $1", [rows[0].id]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function listAccounts(token) {
    if (!await administratorForToken(pool, token)) throw new AccountError("Administrator access is required.");
    const { rows } = await pool.query(
      `SELECT id, email, workspace, email_verified, created_at, locked_at, archived_at, is_admin
       FROM rch_accounts ORDER BY created_at, id`,
    );
    return rows;
  }

  async function setFirstAdministrator(email, workspace) {
    email = normalizeEmail(email);
    if (email !== ADMIN_EMAIL) throw new AccountError("Only the authorized administrator email can be promoted.");
    if (!WORKSPACES.has(workspace)) throw new AccountError("Choose a valid workspace.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [1484751363]);
      const existing = await client.query("SELECT 1 FROM rch_accounts WHERE is_admin = true AND lower(trim(email)) = $1 LIMIT 1", [ADMIN_EMAIL]);
      if (existing.rows.length) throw new AccountError("An administrator already exists.");
      const { rows } = await client.query(
        "UPDATE rch_accounts SET is_admin = true, status = 'approved' WHERE email = $1 AND workspace = $2 RETURNING id, email, workspace",
        [email, workspace],
      );
      if (!rows.length) throw new AccountError("Create the account before setting it as administrator.");
      await client.query("COMMIT");
      return rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function updateManagedAccount(token, accountId, update) {
    if (typeof accountId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)) {
      throw new AccountError("Choose a valid account.");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const administrator = await administratorForToken(client, token, true);
      if (!administrator) throw new AccountError("Administrator access is required.");
      if (accountId === administrator.id) throw new AccountError("You cannot change your administrator account here.");
      const { rows } = await client.query(
        "SELECT id, is_admin, locked_at, archived_at FROM rch_accounts WHERE id = $1 FOR UPDATE",
        [accountId],
      );
      const account = rows[0];
      if (!account) throw new AccountError("Account not found.");
      if (account.is_admin) throw new AccountError("Administrator accounts cannot be managed here.");
      const result = await update(client, account);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function setAccountLocked(token, accountId, locked) {
    return updateManagedAccount(token, accountId, async (client, account) => {
      if (account.archived_at) throw new AccountError("Restore the account before changing its lock.");
      const { rows } = await client.query(
        "UPDATE rch_accounts SET locked_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1 RETURNING locked_at",
        [accountId, locked],
      );
      if (locked) {
        await closeActivitySessions(client, { accountId });
        await client.query("DELETE FROM rch_sessions WHERE account_id = $1", [accountId]);
      }
      return { id: accountId, locked_at: rows[0].locked_at };
    });
  }

  async function setAccountArchived(token, accountId, archived) {
    return updateManagedAccount(token, accountId, async (client, account) => {
      if (archived && account.archived_at) throw new AccountError("The account is already archived.");
      if (!archived && !account.archived_at) throw new AccountError("The account is not archived.");
      const { rows } = await client.query(
        "UPDATE rch_accounts SET archived_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1 RETURNING archived_at, locked_at",
        [accountId, archived],
      );
      if (archived) {
        await closeActivitySessions(client, { accountId });
        await client.query("DELETE FROM rch_sessions WHERE account_id = $1", [accountId]);
        await client.query("DELETE FROM rch_password_reset_tokens WHERE account_id = $1", [accountId]);
      }
      return { id: accountId, archived_at: rows[0].archived_at, locked_at: rows[0].locked_at };
    });
  }

  async function createPasswordResetLink(token, accountId) {
    return updateManagedAccount(token, accountId, async (client, account) => {
      if (account.archived_at) throw new AccountError("Restore the account before creating a reset link.");
      const resetToken = crypto.randomBytes(32).toString("hex");
      await client.query("DELETE FROM rch_password_reset_tokens WHERE account_id = $1", [accountId]);
      await client.query(
        "INSERT INTO rch_password_reset_tokens (token_hash, account_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
        [sessionHash(resetToken), accountId],
      );
      return { token: resetToken };
    });
  }

  async function resetPassword(token, password, confirmPassword) {
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new AccountError("This reset link is invalid or has expired.");
    if (password !== confirmPassword) throw new AccountError("Passwords do not match.");
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: [reset] } = await client.query(
        "DELETE FROM rch_password_reset_tokens WHERE token_hash = $1 AND expires_at > now() RETURNING account_id",
        [sessionHash(token)],
      );
      if (!reset) throw new AccountError("This reset link is invalid or has expired.");
      const { rows: [account] } = await client.query(
        "SELECT id, workspace, status, locked_at FROM rch_accounts WHERE id = $1 AND is_admin = false AND archived_at IS NULL FOR UPDATE",
        [reset.account_id],
      );
      if (!account) throw new AccountError("This reset link is invalid or has expired.");
      await client.query("UPDATE rch_accounts SET password_hash = $1 WHERE id = $2", [passwordHash, account.id]);
      await closeActivitySessions(client, { accountId: account.id });
      await client.query("DELETE FROM rch_sessions WHERE account_id = $1", [account.id]);
      await client.query("DELETE FROM rch_password_reset_tokens WHERE account_id = $1", [account.id]);
      await client.query("COMMIT");
      return { workspace: account.workspace, status: account.status, locked: !!account.locked_at };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function listNationalClubs() {
    const client = await pool.connect();
    try { return await nationalClubs(client, false); } finally { client.release(); }
  }

  async function listHostClubs() {
    const client = await pool.connect();
    try { return { clubs: await hostClubList(client, false), specialty: await specialtyClubList(client) }; } finally { client.release(); }
  }

  async function importHosts(list) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const count = await importHostClubs(client, list);
      await client.query("COMMIT");
      return count;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function importNational(list) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const count = await importNationalClubs(client, list);
      await client.query("COMMIT");
      return count;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    migrate, listNationalClubs, listHostClubs, importNational, importHosts, createAccount, resendVerification,
    verifyEmail, createFirstAdministrator, hasAdministrator, authenticate, getSession, sharedRecords, records,
    operate, reportFile, stripeOnboard, stripeCheckout, verifyStripeEvent: stripePayments.verifyEvent,
    handleStripeEvent: stripePayments.handleEvent, signOut, recordActivity, adminActivity, changePassword, listAccounts, setAccountLocked,
    setAccountArchived, createPasswordResetLink, resetPassword, setFirstAdministrator, close: () => pool.end(),
  };
}

module.exports = { AccountError, ADMIN_EMAIL, createAccounts, hashPassword, verifyPassword };

if (require.main === module) {
  let accounts;
  try {
    accounts = createAccounts(process.env.DATABASE_URL);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  if (accounts) {
    const command = process.argv[2];
    const operation = command === "--first-admin"
      ? accounts.setFirstAdministrator(process.argv[3], process.argv[4]).then(() => console.log("Administrator account is ready."))
      : command === "--import-national-clubs"
      ? accounts.migrate().then(() => accounts.importNational(JSON.parse(require("node:fs").readFileSync(process.argv[3] || "private-data/national-clubs.json", "utf8")))).then((count) => console.log(`${count} national clubs are ready.`))
      : command === "--import-host-clubs"
      ? accounts.migrate().then(() => accounts.importHosts(JSON.parse(require("node:fs").readFileSync(process.argv[3] || "private-data/host-clubs.json", "utf8")))).then((count) => console.log(`${count} host clubs are ready.`))
      : command === undefined
        ? accounts.migrate().then(() => console.log("Account tables are ready."))
        : Promise.reject(new Error("Unknown account command."));
    operation
      .catch((error) => {
        console.error("Account migration failed:", error.message);
        process.exitCode = 1;
      })
      .finally(() => accounts.close());
  }
}
