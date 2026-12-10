const { test } = require("node:test");
const assert = require("node:assert");
require("./fixtures/sample-seed.js").install();
const B = Object.assign({}, require("../js/data.js"), require("../js/integrity.js"));

const levelOf = (db, id) => B.runChecks(db).find((c) => c.id === id).level;

test("seed data has no failing record checks", () => {
  const fails = B.runChecks(B.buildSeed()).filter((c) => c.level === "fail");
  assert.deepStrictEqual(fails.map((c) => c.label), []);
});

test("seed data flags the held report, unlinked exhibitors and the unpaid membership for review", () => {
  const db = B.buildSeed();
  assert.strictEqual(levelOf(db, "orphan-reports"), "warn");
  assert.strictEqual(levelOf(db, "unlinked-exhibitors"), "warn");
  assert.strictEqual(levelOf(db, "household-payment"), "warn");
});

test("sanction numbers are the club prefix plus the ARBA number", () => {
  const db = B.buildSeed();
  for (const s of db.sanctions) assert.strictEqual(s.number, s.prefix + s.arba);
  assert.ok(db.sanctions.some((s) => s.number === "RHZOS0527"));
});

test("youth sanctions are free when an open show is sanctioned the same day", () => {
  const club = { fees: { open: 12, youth: 4 } };
  assert.strictEqual(B.eventTotal(club, { shows: [{ type: "Open" }, { type: "Youth" }, { type: "Youth" }] }), 12);
  assert.strictEqual(B.eventTotal(club, { shows: [{ type: "Youth" }, { type: "Youth" }] }), 8);
});

test("a sanction entered by hand with payment passes every check", () => {
  const db = B.buildSeed();
  const e = { id: "EX", club: "Test Club", date: "2026-12-20", status: "requested", report: "upcoming", shows: [{ name: "Open A", type: "Open", arba: "ZOA9001" }, { name: "Youth A", type: "Youth", arba: "ZYA9002" }] };
  db.events.push(e);
  assert.throws(() => B.issueSanctions(db, e, "2026-11-07"), /payment/);
  B.addPayment(db, { date: "2026-11-07", kind: "Sanction", eventId: "EX", amount: B.eventTotal(db.club, e), method: "Check", ref: "#1" });
  e.paid = true;
  B.issueSanctions(db, e, "2026-11-07");
  assert.deepStrictEqual(B.runChecks(db).filter((c) => c.level === "fail"), []);
  assert.ok(db.sanctions.some((s) => s.number === "RHZOA9001" && s.fee === 12));
  assert.ok(db.sanctions.some((s) => s.number === "RHZYA9002" && s.fee === 0));
});

test("checks catch duplicate numbers, short payments and orphan payments", () => {
  const db = B.buildSeed();
  db.sanctions.push(Object.assign({}, db.sanctions[0], { id: "SDUP" }));
  assert.strictEqual(levelOf(db, "unique-numbers"), "fail");

  const db2 = B.buildSeed();
  db2.payments.find((p) => p.kind === "Sanction").amount -= 4;
  assert.strictEqual(levelOf(db2, "event-paid"), "fail");
  assert.strictEqual(levelOf(db2, "fees-reconcile"), "fail");

  const db3 = B.buildSeed();
  db3.payments.push({ id: "PX", date: "2026-11-07", kind: "Sanction", eventId: "NOPE", amount: 12 });
  assert.strictEqual(levelOf(db3, "payment-links"), "fail");
});
