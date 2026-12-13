const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const Stripe = require("stripe");
const { Pool } = require("pg");
const { AccountError, createAccounts } = require("../accounts.js");
const { createWorkflow } = require("../workflow.js");
const { createStripePayments } = require("../stripe-payments.js");
const { createLocalServer } = require("../server.js");

test("Stripe sandbox verifies webhook signatures and rejects live keys", () => {
  const stripe = new Stripe("sk_test_example");
  const service = createStripePayments(null, {}, AccountError, {
    enabled: true, key: "sk_test_example", webhookSecret: "whsec_example",
  });
  const payload = JSON.stringify({ type: "checkout.session.completed", livemode: false });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_example" });
  assert.equal(service.verifyEvent(Buffer.from(payload), signature).type, "checkout.session.completed");
  assert.throws(() => service.verifyEvent(Buffer.from(payload + " "), signature));
  assert.throws(() => createStripePayments(null, {}, AccountError, {
    enabled: true, key: "sk_live_example", webhookSecret: "whsec_example",
  }), /test secret key/);
});

test("Stripe webhook accepts signed raw events and rejects invalid signatures", async (t) => {
  const stripe = new Stripe("sk_test_example");
  const service = createStripePayments(null, {}, AccountError, {
    enabled: true, key: "sk_test_example", webhookSecret: "whsec_example",
  });
  const received = [];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rch-stripe-webhook-"));
  const { server } = await createLocalServer({
    dataDir: dir, accounts: { verifyStripeEvent: service.verifyEvent, handleStripeEvent: async (event) => received.push(event) },
  });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await fs.rm(dir, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}/api/stripe/webhook`;
  const payload = JSON.stringify({ type: "checkout.session.completed", livemode: false });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_example" });
  assert.equal((await fetch(endpoint, { method: "POST", body: payload })).status, 400);
  assert.equal((await fetch(endpoint, { method: "POST", headers: { "Stripe-Signature": signature }, body: payload + " " })).status, 400);
  assert.equal((await fetch(endpoint, { method: "POST", headers: { "Stripe-Signature": signature }, body: payload })).status, 200);
  assert.equal(received.length, 1);
});

test("sandbox membership and sanction checkouts leave the full payment with the club", async () => {
  const created = [], saved = [];
  let previous = null;
  const client = {
    async query(sql, params) {
      if (sql.includes("FROM rch_membership_applications")) return { rows: [{ club_id: "club", name: "Club", is_test: true, data: { status: "Pending review", payment: "Card (demo)", amount: 20 } }] };
      if (sql.includes("FROM rch_sanction_requests")) return { rows: [{ breed_club_id: "club", name: "Club", is_test: true, status: "requested", paid: false, payment_method: "Card (demo)", settings: { fees: { open: 4, youth: 2 } }, shows: [{ type: "Open" }] }] };
      if (sql.includes("status IN ('paid', 'review')")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM rch_stripe_clubs")) return { rows: [{ account_id: "acct_test" }] };
      if (sql.includes("status = 'open' FOR UPDATE")) return { rows: previous ? [previous] : [] };
      if (sql.includes("INSERT INTO rch_stripe_payments")) saved.push(params);
      return { rows: [] };
    },
    release() {},
  };
  const stripe = {
    accounts: { retrieve: async () => ({ charges_enabled: true, controller: { fees: { payer: "account" } } }) },
    checkout: { sessions: {
      create: async (params) => {
        created.push(params);
        return { id: `cs_test_${created.length}`, url: "https://checkout.stripe.com/test", livemode: false, expires_at: 1800000000 };
      },
      retrieve: async () => ({ status: "open", url: "https://checkout.stripe.com/old" }),
    } },
  };
  const service = createStripePayments({ connect: async () => client }, {}, AccountError, {
    enabled: true, key: "sk_test_example", webhookSecret: "whsec_example", stripe,
  });
  const member = { workspace: "member", member_id: "member", is_test: true, is_admin: false };
  await service.checkout(member, { kind: "membership", id: "A1" }, "http://localhost");
  await service.checkout(member, { kind: "sanction", id: "S1" }, "http://localhost");
  assert.deepEqual(created.map((session) => session.line_items[0].price_data.unit_amount), [2000, 400]);
  assert.ok(created.every((session) => !("application_fee_amount" in session.payment_intent_data)));
  assert.deepEqual(saved.map((payment) => payment[7]), [0, 0]);
  previous = { session_id: "cs_test_old", account_id: "acct_test", application_fee: 250 };
  await assert.rejects(() => service.checkout(member, { kind: "membership", id: "A1" }, "http://localhost"), /older checkout includes a platform fee/);
  assert.equal(created.length, 2);
});

test("Stripe sandbox connects clubs, confirms payments, and reconciles refunds", { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const schema = `rch_stripe_${randomUUID().replace(/-/g, "")}`;
  const root = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await root.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(process.env.TEST_DATABASE_URL);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const accounts = createAccounts(url.toString());
  const pool = new Pool({ connectionString: url.toString() });
  t.after(async () => {
    await accounts.close();
    await pool.end();
    await root.query(`DROP SCHEMA ${schema} CASCADE`);
    await root.end();
  });
  await accounts.migrate();

  const breedId = randomUUID(), hostId = randomUUID(), memberId = randomUUID(), showId = randomUUID();
  await pool.query("INSERT INTO rch_clubs (id, name, workspace, is_test, settings) VALUES ($1, 'Test breed club', 'breed', true, $2), ($3, 'Test host club', 'show', true, '{}')",
    [breedId, JSON.stringify({ prefix: "RC", fees: { open: 4, youth: 2 }, autoApprove: true }), hostId]);
  await pool.query("INSERT INTO rch_members (id, name, email) VALUES ($1, 'Test Member', 'member@example.com')", [memberId]);
  const application = { householdId: memberId, people: [{ name: "Test Member", division: "Adult" }], amount: 20.25,
    status: "Pending review", payment: "Card (demo)", paymentStatus: "Not recorded" };
  await pool.query("INSERT INTO rch_membership_applications (id, club_id, member_id, data) VALUES ('A1', $1, $2, $3), ('A2', $1, $2, $3)",
    [breedId, memberId, JSON.stringify(application)]);
  const shows = [{ name: "A", type: "Open", arba: "ABC123" }];
  await pool.query("INSERT INTO rch_shows (id, host_club_id, name, show_date, shows) VALUES ($1, $2, 'Test show', '2099-12-01', $3)",
    [showId, hostId, JSON.stringify(shows)]);
  await pool.query(`INSERT INTO rch_sanction_requests
    (id, breed_club_id, host_club_id, show_id, requester_member_id, requested_by, requester_email, beneficiary, payment_method, received_on, status, shows)
    VALUES ('E1', $1, $2, $3, $4, 'Test Member', 'member@example.com', 'Test Member', 'Card (demo)', '2026-01-01', 'requested', $5)`,
  [breedId, hostId, showId, memberId, JSON.stringify(shows)]);

  const sessions = new Map(), created = [], refunds = [];
  let feeRefunded = 0, accountCreations = 0, payer = "account";
  const stripe = {
    accounts: {
      create: async () => { accountCreations++; return { id: "acct_test_club" }; },
      retrieve: async () => ({ charges_enabled: true, controller: { fees: { payer } } }),
    },
    accountLinks: { create: async () => ({ url: "https://connect.stripe.com/setup/test" }) },
    checkout: { sessions: {
      create: async (params, options) => {
        created.push({ params, options });
        const id = `cs_test_${created.length}`;
        const session = { id, url: `https://checkout.stripe.com/c/pay/${id}`, livemode: false,
          status: "open", expires_at: Math.floor(Date.now() / 1000) + 3600, client_reference_id: params.client_reference_id };
        sessions.set(id, session);
        return session;
      },
      retrieve: async (id) => sessions.get(id),
    } },
    charges: { retrieve: async () => ({ application_fee: "fee_test" }) },
    applicationFees: {
      retrieve: async () => ({ amount: 253, amount_refunded: feeRefunded, currency: "usd" }),
      createRefund: async (id, data) => { refunds.push(data.amount); feeRefunded += data.amount; },
    },
  };
  const workflow = createWorkflow(pool, AccountError);
  const service = createStripePayments(pool, workflow, AccountError, {
    enabled: true, key: "sk_test_example", webhookSecret: "whsec_example", stripe,
  });
  const member = { workspace: "member", member_id: memberId, is_test: true, is_admin: false };
  const breed = { workspace: "breed", club_id: breedId, is_test: true, is_admin: false };
  const origin = "http://localhost:4173";
  const event = (type, session) => ({ type, livemode: false, account: "acct_test_club", data: { object: session } });

  await assert.rejects(() => service.onboard({ ...breed, is_test: false }, origin), /test accounts/);
  await assert.rejects(() => workflow.operate(member, "payMembership", { applicationId: "A1" }), /Stripe checkout/);
  await service.onboard(breed, origin);
  await service.onboard(breed, origin);
  assert.equal(accountCreations, 1);
  await assert.rejects(() => service.checkout({ ...member, member_id: randomUUID() }, { kind: "membership", id: "A1" }, origin), /cannot receive/);
  payer = "application";
  await assert.rejects(() => service.checkout(member, { kind: "membership", id: "A1" }, origin), /responsible for Stripe processing fees/);
  payer = "account";

  const [first, repeated] = await Promise.all([
    service.checkout(member, { kind: "membership", id: "A1" }, origin),
    service.checkout(member, { kind: "membership", id: "A1" }, origin),
  ]);
  assert.equal(first.url, repeated.url);
  assert.equal(created.length, 1);
  assert.deepEqual(created[0].params.allowed_payment_method_types, ["card"]);
  assert.equal(created[0].params.wallet_options.link.display, "never");
  assert.equal(created[0].params.line_items[0].price_data.unit_amount, 2025);
  assert.equal(created[0].params.payment_intent_data.application_fee_amount, undefined);
  assert.equal(created[0].options.stripeAccount, "acct_test_club");
  await assert.rejects(() => workflow.operate(member, "cancelApplication", { id: "A1" }), /checkout is in progress/);

  const completed = { ...sessions.get("cs_test_1"), status: "complete", payment_status: "paid",
    payment_intent: "pi_test_1", amount_total: 2025, currency: "usd" };
  await assert.rejects(() => service.handleEvent(event("checkout.session.completed", { ...completed, amount_total: 2024 })), /expected payment/);
  await assert.rejects(() => service.handleEvent({ ...event("checkout.session.completed", completed), account: "acct_other" }), /does not match/);
  await service.handleEvent(event("checkout.session.completed", completed));
  await service.handleEvent(event("checkout.session.completed", completed));
  let row = (await pool.query("SELECT data, payments FROM rch_membership_applications WHERE id = 'A1'")).rows[0];
  assert.equal(row.data.paymentStatus, "Recorded");
  assert.equal(row.payments.length, 1);
  assert.equal(row.payments[0].method, "Stripe (test)");

  const charge = { id: "ch_test_1", payment_intent: "pi_test_1", amount: 2025, amount_refunded: 1000,
    currency: "usd", metadata: { rch_payment_id: completed.client_reference_id } };
  await service.handleEvent(event("charge.refunded", charge));
  await service.handleEvent(event("charge.refunded", charge));
  assert.deepEqual(refunds, []);
  row = (await pool.query("SELECT data, payments FROM rch_membership_applications WHERE id = 'A1'")).rows[0];
  assert.equal(row.data.paymentStatus, "Partially refunded");
  assert.equal(row.payments[0].refunded, 10);
  await assert.rejects(() => service.checkout(member, { kind: "membership", id: "A1" }, origin), /needs review/);
  await assert.rejects(() => workflow.operate(member, "cancelApplication", { id: "A1" }), /partial refund needs review/);
  await service.handleEvent(event("charge.refunded", { ...charge, amount_refunded: 2025 }));
  assert.deepEqual(refunds, []);

  await service.checkout(member, { kind: "membership", id: "A2" }, origin);
  const expired = [...sessions.values()].at(-1);
  expired.status = "expired";
  await service.checkout(member, { kind: "membership", id: "A2" }, origin);
  assert.equal(created.length, 3);
  const changed = [...sessions.values()].at(-1);
  await pool.query("UPDATE rch_membership_applications SET data = jsonb_set(data, '{amount}', '30') WHERE id = 'A2'");
  await service.handleEvent(event("checkout.session.completed", { ...changed, status: "complete", payment_status: "paid",
    payment_intent: "pi_test_changed", amount_total: 2025, currency: "usd" }));
  const changedPayment = (await pool.query("SELECT status FROM rch_stripe_payments WHERE session_id = $1", [changed.id])).rows[0];
  assert.equal(changedPayment.status, "review");
  assert.equal((await pool.query("SELECT data FROM rch_membership_applications WHERE id = 'A2'")).rows[0].data.paymentStatus, "Not recorded");
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM rch_alerts WHERE kind = 'stripe-review'")).rows[0].n, 1);

  await service.checkout(member, { kind: "sanction", id: "E1" }, origin);
  const sanction = [...sessions.values()].at(-1);
  assert.equal(created.at(-1).params.payment_intent_data.application_fee_amount, undefined);
  await service.handleEvent(event("checkout.session.completed", { ...sanction, status: "complete", payment_status: "paid",
    payment_intent: "pi_test_sanction", amount_total: 400, currency: "usd" }));
  const request = (await pool.query("SELECT paid, status, payments, sanctions FROM rch_sanction_requests WHERE id = 'E1'")).rows[0];
  assert.equal(request.paid, true);
  assert.equal(request.status, "sanctioned");
  assert.equal(request.payments.length, 1);
  assert.equal(request.sanctions[0].number, "RCABC123");
  await assert.rejects(() => service.handleEvent({ ...event("checkout.session.completed", completed), livemode: true }), /Live Stripe events/);
});
