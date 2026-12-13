"use strict";

const crypto = require("node:crypto");
const Stripe = require("stripe");
const B = require("./js/data.js");

const LOCK = 1484751363;

function createStripePayments(pool, workflow, ErrorClass, options = {}) {
  const enabled = options.enabled ?? process.env.STRIPE_SANDBOX_ENABLED === "true";
  const key = options.key ?? process.env.STRIPE_SECRET_KEY;
  const webhookSecret = options.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET;
  if (enabled && (!/^(sk|rk)_test_/.test(key || "") || !/^whsec_/.test(webhookSecret || ""))) {
    throw new Error("Stripe sandbox requires a test secret key and webhook signing secret.");
  }
  const stripe = enabled ? (options.stripe || new Stripe(key)) : null;
  const fail = (message) => { throw new ErrorClass(message); };
  const requireEnabled = () => { if (!stripe) fail("Stripe sandbox is not configured."); };
  const requireRole = (account, workspace) => {
    if (!account || account.is_admin || !account.is_test || account.workspace !== workspace ||
        (workspace === "breed" ? !account.club_id : !account.member_id)) {
      fail("Stripe sandbox is available only to test accounts.");
    }
  };
  const safeUrl = (value) => {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".stripe.com")) throw new Error("Stripe returned an invalid redirect URL.");
    return url.href;
  };
  const transaction = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK]);
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  async function onboard(account, origin) {
    requireEnabled();
    requireRole(account, "breed");
    return transaction(async (client) => {
      const { rows: [club] } = await client.query("SELECT id, is_test FROM rch_clubs WHERE id = $1 AND workspace = 'breed' FOR UPDATE", [account.club_id]);
      if (!club?.is_test) fail("Only a test breed club can connect to the Stripe sandbox.");
      const { rows: [connected] } = await client.query("SELECT account_id FROM rch_stripe_clubs WHERE club_id = $1", [club.id]);
      let accountId = connected?.account_id;
      if (!accountId) {
        const created = await stripe.accounts.create({ type: "standard" }, { idempotencyKey: `rch-test-club-${club.id}` });
        accountId = created.id;
        await client.query("INSERT INTO rch_stripe_clubs (club_id, account_id) VALUES ($1, $2)", [club.id, accountId]);
      }
      const link = await stripe.accountLinks.create({
        account: accountId, type: "account_onboarding",
        refresh_url: `${origin}/#settings`, return_url: `${origin}/#settings`,
      });
      return { url: safeUrl(link.url) };
    });
  }

  async function checkout(account, body, origin) {
    requireEnabled();
    requireRole(account, "member");
    if (!["membership", "sanction"].includes(body.kind) || typeof body.id !== "string" ||
        !/^[A-Za-z0-9-]{1,100}$/.test(body.id)) fail("Select a valid payment.");
    return transaction(async (client) => {
      let record;
      if (body.kind === "membership") {
        const { rows: [row] } = await client.query(
          `SELECT a.club_id, a.data, c.name, c.is_test
           FROM rch_membership_applications a JOIN rch_clubs c ON c.id = a.club_id
           WHERE a.id = $1 AND a.member_id = $2 AND c.workspace = 'breed' FOR UPDATE OF a`,
          [body.id, account.member_id],
        );
        if (!row?.is_test || row.data.status !== "Pending review" || row.data.payment !== "Card (demo)" ||
            row.data.paymentStatus === "Recorded") fail("This application cannot receive a Stripe payment.");
        record = { clubId: row.club_id, name: row.name, amount: row.data.amount };
      } else {
        const { rows: [row] } = await client.query(
          `SELECT r.breed_club_id, r.status, r.paid, r.payment_method, r.shows, c.name, c.settings, c.is_test
           FROM rch_sanction_requests r JOIN rch_clubs c ON c.id = r.breed_club_id
           WHERE r.id = $1 AND r.requester_member_id = $2 AND c.workspace = 'breed' FOR UPDATE OF r`,
          [body.id, account.member_id],
        );
        if (!row?.is_test || row.status !== "requested" || row.paid || row.payment_method !== "Card (demo)") {
          fail("This sanction cannot receive a Stripe payment.");
        }
        const fees = { open: Number(row.settings?.fees?.open) || 0, youth: Number(row.settings?.fees?.youth) || 0 };
        record = { clubId: row.breed_club_id, name: row.name, amount: B.eventTotal({ fees }, { shows: row.shows }) };
      }
      const amount = Math.round(record.amount * 100);
      if (!Number.isSafeInteger(amount) || amount <= 0) fail("This record has no valid amount to pay.");
      const { rowCount: partialPayments } = await client.query(
        `SELECT 1 FROM rch_stripe_payments
         WHERE kind = $1 AND record_id = $2 AND status IN ('paid', 'review') AND refunded < amount`,
        [body.kind, body.id],
      );
      if (partialPayments) fail("A prior Stripe payment still needs review before another payment can be made.");
      const { rows: [connected] } = await client.query("SELECT account_id FROM rch_stripe_clubs WHERE club_id = $1", [record.clubId]);
      if (!connected) fail("This club has not connected its Stripe sandbox account.");
      const clubAccount = await stripe.accounts.retrieve(connected.account_id);
      if (!clubAccount.charges_enabled || clubAccount.controller?.fees?.payer !== "account") {
        fail("The club must finish Stripe onboarding with the club responsible for Stripe processing fees.");
      }
      const { rows: [previous] } = await client.query(
        "SELECT * FROM rch_stripe_payments WHERE kind = $1 AND record_id = $2 AND status = 'open' FOR UPDATE", [body.kind, body.id],
      );
      if (previous) {
        const session = await stripe.checkout.sessions.retrieve(previous.session_id, {}, { stripeAccount: previous.account_id });
        if (session.status === "open" && session.url) {
          if (previous.application_fee > 0) fail("An older checkout includes a platform fee. Wait for it to expire before starting a new checkout.");
          return { url: safeUrl(session.url) };
        }
        if (session.status === "complete") fail("Stripe is confirming this payment. Please wait before trying again.");
        if (session.status !== "expired") fail("The existing Stripe checkout could not be verified.");
        await client.query("UPDATE rch_stripe_payments SET status = 'expired' WHERE id = $1", [previous.id]);
      }
      const id = crypto.randomUUID();
      const fee = 0;
      const route = body.kind === "membership" ? "memberships" : "mysanctions";
      const session = await stripe.checkout.sessions.create({
        mode: "payment", allowed_payment_method_types: ["card"], wallet_options: { link: { display: "never" } }, client_reference_id: id,
        line_items: [{ price_data: { currency: "usd", unit_amount: amount, product_data: { name: `${record.name} ${body.kind === "membership" ? "membership dues" : "sanction fee"}` } }, quantity: 1 }],
        payment_intent_data: { ...(fee ? { application_fee_amount: fee } : {}), metadata: { rch_payment_id: id } },
        success_url: `${origin}/?stripe=success#${route}`, cancel_url: `${origin}/?stripe=cancelled#${route}`,
      }, { stripeAccount: connected.account_id, idempotencyKey: `rch-checkout-${id}` });
      if (session.livemode || !session.id || !session.url || !Number.isInteger(session.expires_at)) throw new Error("Stripe returned an invalid test checkout.");
      await client.query(
        `INSERT INTO rch_stripe_payments (id, club_id, member_id, kind, record_id, account_id, amount, application_fee, session_id, expires_at, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, to_timestamp($10), 'open')`,
        [id, record.clubId, account.member_id, body.kind, body.id, connected.account_id, amount, fee, session.id, session.expires_at],
      );
      return { url: safeUrl(session.url) };
    });
  }

  function verifyEvent(raw, signature) {
    requireEnabled();
    return stripe.webhooks.constructEvent(raw, signature, webhookSecret);
  }

  async function handleEvent(event) {
    requireEnabled();
    if (event.livemode) throw new Error("Live Stripe events are not accepted by the sandbox.");
    if (!event.account || !["checkout.session.completed", "checkout.session.expired", "charge.refunded"].includes(event.type)) return;
    await transaction(async (client) => {
      if (event.type === "charge.refunded") {
        const charge = event.data.object;
        const id = charge.metadata?.rch_payment_id;
        if (!id) return;
        const { rows: [payment] } = await client.query("SELECT * FROM rch_stripe_payments WHERE id::text = $1 FOR UPDATE", [id]);
        if (!payment || payment.account_id !== event.account) throw new Error("Stripe refund does not match a test payment.");
        if (!payment.payment_intent) throw new Error("Stripe payment confirmation must be processed before its refund.");
        const intent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
        if (intent !== payment.payment_intent || charge.amount !== payment.amount || charge.currency !== "usd" ||
            !Number.isInteger(charge.amount_refunded) || charge.amount_refunded < 0 || charge.amount_refunded > payment.amount) {
          throw new Error("Stripe refund does not match the recorded payment.");
        }
        if (payment.application_fee) {
          const current = await stripe.charges.retrieve(charge.id, {}, { stripeAccount: event.account });
          const feeId = typeof current.application_fee === "string" ? current.application_fee : current.application_fee?.id;
          if (!feeId) throw new Error("Stripe has not yet provided the application fee for this refund.");
          const fee = await stripe.applicationFees.retrieve(feeId);
          if (fee.amount !== payment.application_fee || fee.currency !== "usd") throw new Error("Stripe application fee does not match the recorded payment.");
          const target = Math.round(payment.application_fee * charge.amount_refunded / payment.amount);
          const remaining = target - fee.amount_refunded;
          if (remaining > 0) {
            await stripe.applicationFees.createRefund(feeId, { amount: remaining },
              { idempotencyKey: `rch-fee-refund-${payment.id}-${charge.amount_refunded}` });
          }
        }
        await workflow.recordStripeRefund(client, payment, charge.amount_refunded);
        return;
      }
      const session = event.data.object;
      const { rows: [payment] } = await client.query("SELECT * FROM rch_stripe_payments WHERE session_id = $1 FOR UPDATE", [session.id]);
      if (!payment) return;
      if (payment.account_id !== event.account || session.livemode || session.client_reference_id !== payment.id) {
        throw new Error("Stripe checkout does not match the recorded payment.");
      }
      if (event.type === "checkout.session.expired") {
        if (payment.status === "open") await client.query("UPDATE rch_stripe_payments SET status = 'expired' WHERE id = $1", [payment.id]);
        return;
      }
      if (payment.status === "paid" || payment.status === "review") return;
      const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (session.payment_status !== "paid" || session.amount_total !== payment.amount || session.currency !== "usd" || !intent) {
        throw new Error("Stripe has not confirmed the expected payment.");
      }
      const recorded = await workflow.completeStripePayment(client, payment, intent);
      await client.query("UPDATE rch_stripe_payments SET status = $2, payment_intent = $3 WHERE id = $1",
        [payment.id, recorded ? "paid" : "review", intent]);
    });
  }

  return { onboard, checkout, verifyEvent, handleEvent };
}

module.exports = { createStripePayments };
