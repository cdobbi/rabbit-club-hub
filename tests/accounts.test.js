const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Pool } = require("pg");
const { ADMIN_EMAIL, createAccounts, hashPassword, verifyPassword } = require("../accounts.js");
const { createLocalServer } = require("../server.js");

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

test("password validation explains the relevant length problem", async () => {
  await assert.rejects(() => hashPassword("1234567"), /at least 8 characters/);
  assert.equal(await verifyPassword("12345678", await hashPassword("12345678")), true);
  await assert.rejects(() => hashPassword("é".repeat(513)), /too long/);
});

test("invalid account inputs are rejected before reaching the database", async () => {
  const accounts = createAccounts("postgresql://localhost/not-connected");
  try {
    await assert.rejects(() => accounts.createAccount({ email: "not-an-email", password: "a sufficiently long password", workspace: "member" }), /email/i);
    await assert.rejects(() => accounts.createAccount({ email: "user@example.com", password: "a sufficiently long password", workspace: "other" }), /workspace/i);
    await assert.rejects(() => accounts.createAccount({ email: "user@example.com", password: "short", workspace: "member" }), /password/i);
    const club = { email: "club@example.com", password: "a sufficiently long password", confirmPassword: "a sufficiently long password", clubName: "Test Club" };
    for (const workspace of ["show", "breed"]) {
      await assert.rejects(() => accounts.createAccount({ ...club, workspace }), /Email verification is unavailable/);
    }
    assert.equal(await accounts.getSession("invalid"), null);
    await assert.rejects(() => accounts.listAccounts("invalid"), /administrator/i);
  } finally {
    await accounts.close();
  }
});

test("password recovery emails one-time links for the selected workspace and administrator", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const schema = `rch_reset_${randomUUID().replace(/-/g, "")}`;
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let accounts, created = false;
  const messages = [];
  try {
    await root.query(`CREATE SCHEMA ${schema}`);
    created = true;
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set("options", `-c search_path=${schema}`);
    accounts = createAccounts(url.toString(), { mailer: { configured: true, send: async (message) => { messages.push(message); return { status: "sent" }; } } });
    await accounts.migrate();
    const original = "original password";
    await accounts.createAccount({ email: "member@example.com", workspace: "member", memberName: "Member", password: original, confirmPassword: original }, "https://example.com");
    const verification = /\/api\/accounts\/verify\?token=([a-f0-9]{64})/.exec(messages.pop().text)[1];
    const session = await accounts.verifyEmail(verification);
    await accounts.requestPasswordReset("member@example.com", "show", "https://example.com");
    await accounts.requestPasswordReset("missing@example.com", "member", "https://example.com");
    assert.equal(messages.length, 0);
    await accounts.requestPasswordReset("member@example.com", "member", "https://example.com");
    const token = /#resetpassword\/([a-f0-9]{64})/.exec(messages.pop().text)[1];
    assert.equal((await accounts.resetPassword(token, "new password", "new password")).workspace, "member");
    assert.equal(await accounts.getSession(session.token), null);
    await assert.rejects(() => accounts.resetPassword(token, "new password", "new password"), /invalid or has expired/);
    await accounts.authenticate({ email: "member@example.com", workspace: "member", password: "new password" });
    await accounts.createFirstAdministrator({ email: ADMIN_EMAIL, password: original, confirmPassword: original }, ADMIN_EMAIL);
    await accounts.requestPasswordReset(ADMIN_EMAIL, "admin", "https://example.com");
    const adminToken = /#resetpassword\/([a-f0-9]{64})/.exec(messages.pop().text)[1];
    assert.equal((await accounts.resetPassword(adminToken, "new password", "new password")).workspace, "admin");
    await accounts.authenticate({ email: ADMIN_EMAIL, workspace: "admin", password: "new password" });
  } finally {
    if (accounts) await accounts.close();
    if (created) await root.query(`DROP SCHEMA ${schema} CASCADE`);
    await root.end();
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

test("administrator opens and edits one club at a time", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const schema = `rch_admin_clubs_${randomUUID().replace(/-/g, "")}`;
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let accounts, pool, server, dataDir, created = false;
  try {
    await root.query(`CREATE SCHEMA ${schema}`);
    created = true;
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set("options", `-c search_path=${schema}`);
    pool = new Pool({ connectionString: url.toString() });
    accounts = createAccounts(url.toString());
    await accounts.migrate();
    const admin = await accounts.createFirstAdministrator({ email: ADMIN_EMAIL, password: "admin test password", confirmPassword: "admin test password" }, ADMIN_EMAIL);
    const breed = randomUUID(), otherBreed = randomUUID(), host = randomUUID(), ordinaryId = randomUUID();
    await pool.query(
      `INSERT INTO rch_clubs (id, name, workspace, is_test) VALUES
        ($1, 'First breed', 'breed', false), ($2, 'Other breed', 'breed', false), ($3, 'Test host', 'show', true)`,
      [breed, otherBreed, host],
    );
    await pool.query(
      "INSERT INTO rch_accounts (id, email, workspace, password_hash, status) VALUES ($1, 'ordinary@example.com', 'breed', $2, 'approved')",
      [ordinaryId, await hashPassword("testing password")],
    );
    const ordinary = await accounts.authenticate({ email: "ordinary@example.com", workspace: "breed", password: "testing password" });
    await assert.rejects(() => accounts.listAdminClubs(ordinary.token), /administrator/i);
    await assert.rejects(() => accounts.selectAdminClub(ordinary.token, breed), /administrator/i);
    await assert.rejects(() => accounts.records(admin.token), /choose a club/i);
    assert.equal((await accounts.listAdminClubs(admin.token)).clubs.length, 3);

    let session = (await accounts.selectAdminClub(admin.token, breed)).account;
    assert.equal(session.workspace, "breed");
    assert.equal(session.club_id, breed);
    assert.equal(session.is_admin, true);
    assert.equal((await accounts.records(admin.token)).club.name, "First breed");
    await accounts.operate(admin.token, "saveSettings", { prefix: "ABC", open: 10, youth: 5 });
    assert.equal((await pool.query("SELECT settings->>'prefix' AS prefix FROM rch_clubs WHERE id = $1", [breed])).rows[0].prefix, "ABC");
    assert.equal((await pool.query("SELECT settings FROM rch_clubs WHERE id = $1", [otherBreed])).rows[0].settings, null);

    const alert = (await pool.query("INSERT INTO rch_alerts (club_id, kind, message) VALUES ($1, 'test', 'Test alert') RETURNING id", [host])).rows[0];
    session = (await accounts.selectAdminClub(admin.token, host)).account;
    assert.equal(session.workspace, "show");
    assert.equal(session.is_test, true);
    assert.equal((await accounts.records(admin.token)).showClubs[0].name, "Test host");
    await accounts.operate(admin.token, "dismissAlert", { id: alert.id });
    assert.ok((await pool.query("SELECT read_at FROM rch_alerts WHERE id = $1", [alert.id])).rows[0].read_at);
    await assert.rejects(() => accounts.operate(admin.token, "saveSettings", { prefix: "BAD" }), /cannot do that/i);

    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "rch-admin-clubs-"));
    ({ server } = await createLocalServer({ dataDir, accounts }));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const cookie = `rch_session=${admin.token}`;
    const csrf = (await (await fetch(base + "/api/data", { headers: { Cookie: cookie } })).json()).token;
    const response = await fetch(base + "/api/accounts/admin/select-club", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json", "X-Club-Hub-Token": csrf, "X-RCH-Account": session.id, "X-RCH-Club": host },
      body: JSON.stringify({ clubId: breed }),
    });
    assert.equal(response.status, 200);
    const stale = await fetch(base + "/api/accounts/records", { headers: { Cookie: cookie, "X-RCH-Account": session.id, "X-RCH-Club": host } });
    assert.equal(stale.status, 409);
    const staleWrite = await fetch(base + "/api/accounts/action/dismissAlert", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json", "X-Club-Hub-Token": csrf, "X-RCH-Account": session.id, "X-RCH-Club": host },
      body: JSON.stringify({ id: alert.id }),
    });
    assert.equal(staleWrite.status, 409);
    const current = await fetch(base + "/api/accounts/records", { headers: { Cookie: cookie, "X-RCH-Account": session.id, "X-RCH-Club": breed } });
    assert.equal((await current.json()).club.name, "First breed");
    await accounts.selectAdminClub(admin.token, null);
    await assert.rejects(() => accounts.records(admin.token), /choose a club/i);
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    if (dataDir) await fs.rm(dataDir, { recursive: true });
    if (accounts) await accounts.close();
    if (pool) await pool.end();
    if (created) await root.query(`DROP SCHEMA ${schema} CASCADE`);
    await root.end();
  }
});

test("club access requires verification and approval, supports switching, and preserves revocation", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const schema = `rch_access_${randomUUID().replace(/-/g, "")}`;
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  let accounts, pool, server, dataDir, created = false;
  const messages = [];
  try {
    await root.query(`CREATE SCHEMA ${schema}`);
    created = true;
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.searchParams.set("options", `-c search_path=${schema}`);
    pool = new Pool({ connectionString: url.toString() });
    accounts = createAccounts(url.toString(), { mailer: { configured: true, send: async (message) => { messages.push(message); return { status: "sent" }; } } });
    await accounts.migrate();
    const legacyClub = randomUUID(), legacyAccount = randomUUID(), legacyBreed = randomUUID(), legacyBreedAccount = randomUUID(), legacyNational = randomUUID();
    await pool.query("INSERT INTO rch_clubs (id, name, workspace) VALUES ($1, 'Existing club', 'show')", [legacyClub]);
    await pool.query("INSERT INTO rch_accounts (id, email, workspace, password_hash, status, club_id) VALUES ($1, 'existing@example.com', 'show', $2, 'approved', $3)", [legacyAccount, await hashPassword("testing password"), legacyClub]);
    await pool.query("INSERT INTO rch_national_clubs (id, name) VALUES ($1, 'Existing breed club')", [legacyNational]);
    await pool.query("INSERT INTO rch_clubs (id, name, workspace) VALUES ($1, 'Existing breed club', 'breed')", [legacyBreed]);
    await pool.query("INSERT INTO rch_accounts (id, email, workspace, password_hash, status, club_id, national_club_id) VALUES ($1, 'existing@example.com', 'breed', 'unused', 'approved', $2, $3)", [legacyBreedAccount, legacyBreed, legacyNational]);
    await accounts.migrate();
    const legacy = await accounts.authenticate({ email: "existing@example.com", workspace: "show", password: "testing password" });
    assert.equal((await accounts.getSession(legacy.token)).club_id, legacyClub);
    assert.equal((await accounts.listNationalClubs()).find((club) => club.id === legacyNational).taken, true);
    const admin = await accounts.createFirstAdministrator({ email: ADMIN_EMAIL, password: "admin test password", confirmPassword: "admin test password" }, ADMIN_EMAIL);
    const nationalId = randomUUID(), hostId = randomUUID();
    await pool.query("INSERT INTO rch_national_clubs (id, name, website) VALUES ($1, 'Test breed club', 'https://breed.example')", [nationalId]);
    await pool.query("INSERT INTO rch_national_host_clubs (id, name, city, state, charter_type, section) VALUES ($1, 'Test host club', 'Test City', 'UT', 'Local', 'host')", [hostId]);
    const realHost = randomUUID(), testHost = randomUUID(), realUnlisted = randomUUID(), testUnlisted = randomUUID();
    await pool.query("INSERT INTO rch_clubs (id, name, workspace, is_test) VALUES ($1, 'Real host', 'show', false), ($2, 'Test host', 'show', true)", [realHost, testHost]);
    await pool.query(
      `INSERT INTO rch_unlisted_breed_clubs (id, host_club_id, name, secretary, email, created_on, national_id)
       VALUES ($1, $2, 'Test breed club', 'Secretary', 'club@example.com', '2026-01-01', $5),
              ($3, $4, 'Test breed club', 'Secretary', 'club@example.com', '2026-01-01', $5)`,
      [realUnlisted, realHost, testUnlisted, testHost, nationalId],
    );
    const signup = async (email, workspace, club) => {
      const { account } = await accounts.createAccount({ email, workspace, password: "testing password", confirmPassword: "testing password", ...club }, "http://localhost:4173");
      const token = /\/api\/accounts\/verify\?token=([a-f0-9]{64})/.exec(messages.at(-1).text)[1];
      return { account, token: (await accounts.verifyEmail(token)).token };
    };
    const first = await signup("first@example.com", "breed", { nationalClubId: nationalId });
    const firstRequest = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === first.account.id);
    const clubId = firstRequest.club_id;
    assert.equal(firstRequest.status, "pending");
    assert.equal((await accounts.getSession(first.token)).club_id, null);
    await assert.rejects(() => accounts.records(first.token), /not linked/i);
    await accounts.manageClubAccess(admin.token, { clubId, accountId: first.account.id, action: "approve" });
    const linked = await pool.query("SELECT id, linked_club_id FROM rch_unlisted_breed_clubs WHERE id IN ($1, $2)", [realUnlisted, testUnlisted]);
    assert.equal(linked.rows.find((row) => row.id === realUnlisted).linked_club_id, clubId);
    assert.equal(linked.rows.find((row) => row.id === testUnlisted).linked_club_id, null);
    await accounts.manageClubAccess(admin.token, { clubId, accountId: first.account.id, action: "designate", position: "secretary" });
    await accounts.selectClub(first.token, clubId);
    assert.equal((await accounts.getSession(first.token)).is_secretary, true);
    assert.equal((await accounts.records(first.token)).club.website, "https://breed.example");

    const second = await signup("second@example.com", "breed", { nationalClubId: nationalId });
    const secondRequest = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === second.account.id);
    assert.equal(secondRequest.club_id, clubId);
    await assert.rejects(() => accounts.manageClubAccess(second.token, { clubId, accountId: second.account.id, action: "approve" }), /secretary or president/i);
    await assert.rejects(() => accounts.manageClubAccess(admin.token, { clubId, accountId: second.account.id, action: "approve" }), /secretary or president/i);
    await accounts.manageClubAccess(first.token, { clubId, accountId: second.account.id, action: "approve" });
    await accounts.selectClub(second.token, clubId);
    await accounts.records(second.token);
    await assert.rejects(() => accounts.manageClubAccess(second.token, { clubId, accountId: first.account.id, action: "remove" }), /secretary or president/i);
    await accounts.manageClubAccess(first.token, { clubId, accountId: second.account.id, action: "designate", position: "president" });
    assert.equal((await accounts.getSession(second.token)).is_president, true);
    await accounts.manageClubAccess(admin.token, { clubId, accountId: second.account.id, action: "designate", position: "secretary" });
    assert.equal((await accounts.getSession(first.token)).is_secretary, false);
    assert.equal((await accounts.getSession(second.token)).is_secretary, true);
    await accounts.manageClubAccess(admin.token, { clubId, accountId: second.account.id, action: "release", position: "secretary" });
    assert.equal((await accounts.getSession(second.token)).is_secretary, false);
    await accounts.manageClubAccess(admin.token, { clubId, accountId: first.account.id, action: "designate", position: "secretary" });

    const third = await signup("third@example.com", "breed", { clubName: "Another breed club" });
    const otherClub = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === third.account.id).club_id;
    assert.ok((await accounts.listUnlistedBreedClubs()).some((club) => club.id === otherClub));
    const fourth = await signup("fourth@example.com", "breed", { breedClubId: otherClub });
    const fourthRequest = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === fourth.account.id);
    assert.equal(fourthRequest.club_id, otherClub);
    assert.equal(fourthRequest.status, "pending");
    const testOnlyBreed = randomUUID();
    await pool.query("INSERT INTO rch_clubs (id, name, workspace, is_test) VALUES ($1, 'Test-only breed club', 'breed', true)", [testOnlyBreed]);
    assert.equal((await accounts.listUnlistedBreedClubs()).some((club) => club.id === testOnlyBreed), false);
    await assert.rejects(() => accounts.createAccount({ email: "excluded@example.com", workspace: "breed", password: "testing password", confirmPassword: "testing password", breedClubId: testOnlyBreed }, "http://localhost:4173"), /choose a breed club/i);
    await accounts.manageClubAccess(admin.token, { clubId: otherClub, accountId: third.account.id, action: "approve" });
    await accounts.manageClubAccess(admin.token, { clubId: otherClub, accountId: third.account.id, action: "designate", position: "president" });
    await accounts.selectClub(third.token, otherClub);
    await accounts.requestClubAccess(first.token, { clubId: otherClub });
    await assert.rejects(() => accounts.selectClub(first.token, otherClub), /do not have access/i);
    await accounts.manageClubAccess(third.token, { clubId: otherClub, accountId: first.account.id, action: "approve" });
    await accounts.selectClub(first.token, otherClub);
    assert.equal((await accounts.getSession(first.token)).club_id, otherClub);
    const anotherNational = randomUUID();
    await pool.query("INSERT INTO rch_national_clubs (id, name) VALUES ($1, 'Another national club')", [anotherNational]);
    await accounts.requestClubAccess(first.token, { nationalClubId: anotherNational });
    const newRequest = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === first.account.id && row.name === "Another national club");
    assert.equal(newRequest.status, "pending");
    await accounts.manageClubAccess(admin.token, { clubId: newRequest.club_id, accountId: first.account.id, action: "approve" });
    await accounts.selectClub(first.token, clubId);
    await accounts.manageClubAccess(first.token, { clubId, accountId: second.account.id, action: "remove" });
    assert.equal((await accounts.getSession(second.token)).club_id, null);
    await assert.rejects(() => accounts.records(second.token), /not linked/i);
    await accounts.migrate();
    await assert.rejects(() => accounts.selectClub(second.token, clubId), /do not have access/i);

    const host = await signup("first@example.com", "show", { hostClubId: hostId });
    const hostRequest = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === host.account.id);
    assert.equal(hostRequest.status, "approved");
    assert.equal(hostRequest.is_secretary, true);
    await accounts.selectClub(host.token, hostRequest.club_id);
    await accounts.records(host.token);

    const contactNational = randomUUID();
    await pool.query("INSERT INTO rch_national_clubs (id, name, email) VALUES ($1, 'Contact breed club', 'contact@example.com')", [contactNational]);
    const contact = await signup("Contact@Example.com", "breed", { nationalClubId: contactNational });
    const contactAccess = (await accounts.listClubRequests(admin.token)).requests.find((row) => row.account_id === contact.account.id);
    assert.equal(contactAccess.status, "approved");
    assert.equal(contactAccess.is_secretary, true);

    const member = await signup("first@example.com", "member", { memberName: "Test exhibitor" });
    const memberAccount = await accounts.getSession(member.token);
    const showId = randomUUID(), shows = [{ name: "Open", type: "Open", arba: "ABC123" }];
    await pool.query("INSERT INTO rch_shows (id, host_club_id, name, show_date, city, state, shows, entries_open) VALUES ($1, $2, 'Test show', '2099-12-01', 'Test City', 'UT', $3, true)", [showId, hostRequest.club_id, JSON.stringify(shows)]);
    const registration = await accounts.operate(member.token, "submitRegistration", {
      catalogId: showId, exhibitorId: memberAccount.member_id, email: "first@example.com",
      rabbits: [{ ear: "TEST-1", breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: ["ABC123"] }],
    });
    assert.ok(registration.id);
    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "rch-access-test-"));
    ({ server } = await createLocalServer({ dataDir, accounts }));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const csrf = (await (await fetch(base + "/api/data")).json()).token;
    const signIn = (workspace, cookie) => fetch(base + "/api/accounts/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Club-Hub-Token": csrf, ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify({ email: "first@example.com", password: "testing password", workspace }),
    });
    const breedResponse = await signIn("breed");
    assert.equal(breedResponse.status, 200);
    const breedAccount = (await breedResponse.json()).account;
    const breedCookie = breedResponse.headers.get("set-cookie").split(";")[0];
    const memberResponse = await signIn("member", breedCookie);
    assert.equal(memberResponse.status, 200);
    const signedInMember = (await memberResponse.json()).account;
    const memberCookie = memberResponse.headers.get("set-cookie").split(";")[0];
    assert.equal(signedInMember.workspace, "member");
    assert.equal(await accounts.getSession(breedCookie.slice("rch_session=".length)), null);
    const stale = await fetch(base + "/api/accounts/action/saveMemberAccount", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Club-Hub-Token": csrf, Cookie: memberCookie, "X-RCH-Account": breedAccount.id, "X-RCH-Club": breedAccount.club_id },
      body: "{}",
    });
    assert.equal(stale.status, 409);
    const staleRead = await fetch(base + "/api/accounts/records", {
      headers: { Cookie: memberCookie, "X-RCH-Account": breedAccount.id, "X-RCH-Club": breedAccount.club_id },
    });
    assert.equal(staleRead.status, 409);
    const memberRead = await fetch(base + "/api/accounts/records", {
      headers: { Cookie: memberCookie, "X-RCH-Account": signedInMember.id },
    });
    assert.equal(memberRead.status, 200);
    const hostResponse = await signIn("show", memberCookie);
    assert.equal(hostResponse.status, 200);
    assert.equal((await hostResponse.json()).account.workspace, "show");
    assert.equal(await accounts.getSession(memberCookie.slice("rch_session=".length)), null);
    assert.equal((await accounts.getSession(first.token)).workspace, "breed");
    const hostCookie = hostResponse.headers.get("set-cookie").split(";")[0];
    await accounts.createAccount({ email: "pending@example.com", workspace: "breed", password: "testing password", confirmPassword: "testing password", nationalClubId: nationalId }, base);
    const verification = /\/api\/accounts\/verify\?token=([a-f0-9]{64})/.exec(messages.at(-1).text)[1];
    const verifiedResponse = await fetch(`${base}/api/accounts/verify?token=${verification}`, { headers: { Cookie: hostCookie }, redirect: "manual" });
    assert.equal(verifiedResponse.status, 302);
    assert.equal(verifiedResponse.headers.get("location"), "/?verify=ok#clubaccess");
    assert.equal(await accounts.getSession(hostCookie.slice("rch_session=".length)), null);
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    if (dataDir) await fs.rm(dataDir, { recursive: true });
    if (accounts) await accounts.close();
    if (pool) await pool.end();
    if (created) await root.query(`DROP SCHEMA ${schema} CASCADE`);
    await root.end();
  }
});
