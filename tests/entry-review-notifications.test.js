const test = require("node:test");
const assert = require("node:assert/strict");
const { AccountError } = require("../accounts.js");
const { createWorkflow } = require("../workflow.js");

const SHOW = "11111111-1111-4111-8111-111111111111";
const HOST = "22222222-2222-4222-8222-222222222222";
const MEMBER = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";

function fakePool(log) {
  const client = {
    async query(sql, params) {
      log.push({ sql, params });
      if (sql.includes("SELECT show_id FROM rch_show_registrations")) return { rows: params[1] === HOST ? [{ show_id: SHOW }] : [] };
      if (sql.includes("SELECT show_id, member_id FROM rch_show_registrations")) return { rows: [{ show_id: SHOW, member_id: MEMBER }] };
      if (sql.includes("FROM rch_shows s JOIN rch_clubs h")) {
        return { rows: [{ id: SHOW, host_club_id: HOST, city: "Rhinelander", state: "WI", shows: [], entries_open: true, show_date: "2027-03-06", host_name: "Great Lakes Host", host_settings: null }] };
      }
      if (sql.includes("FROM rch_clubs c LEFT JOIN")) return { rows: [{ id: HOST, name: "Great Lakes Host", workspace: "show", settings: null }] };
      if (sql.includes("FROM rch_show_registrations WHERE show_id")) {
        return { rows: [{ id: "R1", show_id: SHOW, host_club_id: HOST, member_id: MEMBER, data: { exhibitor: "Pat <b>Smith</b>", email: "pat@example.com", status: "Pending review", reviewNote: "", rabbits: [] } }] };
      }
      return { rows: [], rowCount: 1 };
    },
    release() { log.push({ sql: "RELEASE" }); },
  };
  return { connect: async () => client };
}

const host = { workspace: "show", club_id: HOST, is_admin: false };
const review = { id: "R1", status: "Needs correction", note: "Fix the tattoo" };
const queries = (log, text) => log.filter((entry) => entry.sql.includes(text));

test("saving an entry review alerts only the entry's member and emails after commit", async () => {
  const log = [];
  const mailer = { send: async (message) => { log.push({ sql: "SEND", message }); return { status: "sent" }; } };
  const result = await createWorkflow(fakePool(log), AccountError, mailer).operate(host, "reviewRegistration", review);
  assert.equal(result.email, "sent");
  const insert = queries(log, "INSERT INTO rch_alerts")[0];
  assert.match(insert.sql, /\(member_id, kind, message, data\)/);
  assert.equal(insert.params[0], MEMBER);
  assert.match(insert.params[2], /Great Lakes Host says the entry for Pat <b>Smith<\/b> for the 2027-03-06 show needs correction\. Note: Fix the tattoo/);
  const order = log.map((entry) => entry.sql);
  assert.ok(order.indexOf("COMMIT") < order.indexOf("SEND"));
  assert.ok(order.indexOf("RELEASE") < order.indexOf("SEND"));
  assert.equal(log.find((entry) => entry.sql === "SEND").message.to, "pat@example.com");
});

test("email failures after the commit keep the saved review and report email failed", async () => {
  for (const mailer of [
    { send: async () => ({ status: "failed", error: "smtp down" }) },
    { send: async () => { throw new Error("unexpected mailer crash"); } },
  ]) {
    const log = [];
    const errors = [];
    const original = console.error;
    console.error = (...args) => errors.push(args.join(" "));
    try {
      const result = await createWorkflow(fakePool(log), AccountError, mailer).operate(host, "reviewRegistration", review);
      assert.equal(result.email, "failed");
    } finally {
      console.error = original;
    }
    assert.equal(errors.length, 1);
    assert.ok(log.some((entry) => entry.sql === "COMMIT"));
    assert.ok(!log.some((entry) => entry.sql === "ROLLBACK"));
  }
});

test("a workflow without a mailer reports email as not configured", async () => {
  const log = [];
  const original = console.error;
  console.error = () => {};
  try {
    const result = await createWorkflow(fakePool(log), AccountError).operate(host, "reviewRegistration", review);
    assert.equal(result.email, "not-configured");
  } finally {
    console.error = original;
  }
  assert.ok(log.some((entry) => entry.sql === "COMMIT"));
});

test("host check-in persists in the locked registration without sending a review email", async () => {
  const log = [];
  const result = await createWorkflow(fakePool(log), AccountError).operate(host, "saveEntryCheckIn", { id: "R1", exhibitor: true, rabbits: [] });
  assert.deepEqual(result, {});
  const locked = queries(log, "SELECT show_id FROM rch_show_registrations")[0];
  assert.match(locked.sql, /host_club_id = \$2 FOR UPDATE/);
  assert.deepEqual(locked.params, ["R1", HOST]);
  const saved = queries(log, "UPDATE rch_show_registrations SET data")[0];
  assert.deepEqual(JSON.parse(saved.params[1]).checkIn, { exhibitor: true, rabbits: [] });
  assert.equal(queries(log, "INSERT INTO rch_alerts").length, 0);
  assert.ok(log.some((entry) => entry.sql === "COMMIT"));
  await assert.rejects(() => createWorkflow(fakePool([]), AccountError).operate({ ...host, club_id: OTHER }, "saveEntryCheckIn",
    { id: "R1", exhibitor: true, rabbits: [] }), /belonging/);
  await assert.rejects(() => createWorkflow(fakePool([]), AccountError).operate({ workspace: "member", member_id: MEMBER, is_admin: false }, "saveEntryCheckIn",
    { id: "R1", exhibitor: true, rabbits: [] }), /cannot do that/i);
});

test("alert dismissal is scoped to the signed-in member or club", async () => {
  const log = [];
  const workflow = createWorkflow(fakePool(log), AccountError);
  await workflow.operate({ workspace: "member", member_id: OTHER, is_admin: false }, "dismissAlert", { id: "7" });
  const memberUpdate = queries(log, "UPDATE rch_alerts")[0];
  assert.match(memberUpdate.sql, /member_id = \$2/);
  assert.deepEqual(memberUpdate.params, [7, OTHER]);
  await assert.rejects(() => workflow.operate({ workspace: "member", member_id: null, is_admin: false }, "dismissAlert", { id: "7" }), /not linked/);
  await workflow.operate(host, "dismissAlert", { id: "8" });
  const clubUpdate = queries(log, "UPDATE rch_alerts")[1];
  assert.match(clubUpdate.sql, /club_id = \$2/);
  assert.deepEqual(clubUpdate.params, [8, HOST]);
});
