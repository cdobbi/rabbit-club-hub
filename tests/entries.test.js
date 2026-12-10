const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");

function setup() {
  const db = B.buildSeed(), e = db.showCatalog[0], h = db.households[0];
  const c = db.showClubs.find((club) => club.name === e.club);
  B.setEntriesOpen(db, e.id, c.id, true, B.TODAY);
  const input = { householdId: h.id, exhibitorId: h.people[0].id, email: h.email,
    rabbits: [{ ear: "test-1", breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: [e.shows[0].arba] }] };
  return { db, e, h, c, input };
}

test("only opted-in current/future connected shows appear; legacy records are not opted in", () => {
  const { db, e, c } = setup();
  for (const event of db.showCatalog) delete event.entriesOpen;
  assert.equal(B.openEntryEvents(db, B.TODAY).length, 0);
  B.setEntriesOpen(db, e.id, c.id, true, B.TODAY);
  assert.deepEqual(B.openEntryEvents(db, B.TODAY).map((event) => event.id), [e.id]);
  assert.equal(B.openEntryEvents(db, "2028-01-01").length, 0);
  assert.throws(() => B.setEntriesOpen(db, e.id, db.showClubs.find((club) => club.id !== c.id).id, true, B.TODAY), /does not belong/);
  assert.throws(() => B.setEntriesOpen(db, e.id, c.id, true, "2028-01-01"), /current or future/);
  delete db.registrations;
  B.validateDatabase(db);
  assert.deepEqual(db.registrations, []);
});

test("rabbit registration preserves fees, sanctions and memberships and survives JSON round trip", () => {
  const { db, e, input } = setup();
  const original = structuredClone({ payments: db.payments, households: db.households, sanctions: db.sanctions });
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  assert.equal(row.status, "Pending review");
  assert.equal(row.rabbits[0].ear, "TEST-1");
  assert.equal(row.showClubId, e.showClubId);
  assert.deepEqual({ payments: db.payments, households: db.households, sanctions: db.sanctions }, original);
  assert.deepEqual(B.validateDatabase(JSON.parse(JSON.stringify(db))).registrations, db.registrations);
});

test("host entry fee drives owed, received and due per registration and rejects bad values", () => {
  const { db, e, c, input } = setup();
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  assert.equal(B.entryBalance(db, row), null);
  assert.throws(() => B.saveHostSettings(db, c.id, { Individual: 20, Youth: 10, Family: 30, votingUrl: "", entryFee: -1 }), /entry fee/);
  B.saveHostSettings(db, c.id, { Individual: 20, Youth: 10, Family: 30, votingUrl: "", entryFee: 4.5 });
  assert.deepEqual(B.entryBalance(db, row), { entries: 1, owed: 4.5, paid: 0, due: 4.5 });
  B.recordEntryPayment(db, c.id, row.id, { amount: 10, method: "Cash", ref: "R1" }, B.TODAY);
  assert.equal(B.entryBalance(db, row).due, 0);
  B.withdrawRegistration(db, row.householdId, row.id);
  assert.equal(B.entryBalance(db, row), null);
  assert.equal(B.validateDatabase(JSON.parse(JSON.stringify(db))).showClubs.find((r) => r.id === c.id).entryFee, 4.5);
});

test("simulated Stripe payments track the correct registration and cannot be duplicated", () => {
  const { db, e, c, h, input } = setup();
  c.entryFee = 4.5;
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  assert.throws(() => B.simulateStripeEntryPayment(db, "other-household", row.id, B.TODAY), /household/);
  B.simulateStripeEntryPayment(db, h.id, row.id, B.TODAY);
  assert.equal(row.entryPayment.amount, 4.5);
  assert.equal(row.entryPayment.method, "Stripe (demo)");
  assert.equal(B.entryBalance(db, row).due, 0);
  assert.throws(() => B.simulateStripeEntryPayment(db, h.id, row.id, B.TODAY), /already recorded/);
  assert.equal(B.validateDatabase(JSON.parse(JSON.stringify(db))).registrations[0].entryPayment.method, "Stripe (demo)");
});

test("simulated Stripe payments reject withdrawn entries and unset or zero fees", () => {
  const { db, e, c, h, input } = setup();
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  assert.throws(() => B.simulateStripeEntryPayment(db, h.id, row.id, B.TODAY), /no entry fee due/);
  c.entryFee = 0;
  assert.throws(() => B.simulateStripeEntryPayment(db, h.id, row.id, B.TODAY), /no entry fee due/);
  c.entryFee = 4;
  B.withdrawRegistration(db, h.id, row.id);
  assert.throws(() => B.simulateStripeEntryPayment(db, h.id, row.id, B.TODAY), /active registration/);
});

test("missing rabbit fields, duplicate shows, invalid contact and adult Youth entries fail without mutation", () => {
  const { db, e, input } = setup();
  const youth = e.shows.find((s) => s.type === "Youth");
  for (const patch of [{ rabbits: [] }, { email: "invalid" }, { exhibitorId: "missing" },
    ...[{ ear: " " }, { sex: "Unknown" }, { shows: [] }, { shows: ["missing"] }, { shows: [youth.arba] },
      { shows: [e.shows[0].arba, e.shows[0].arba] }].map((p) => ({ rabbits: [{ ...input.rabbits[0], ...p }] }))]) {
    const before = JSON.stringify(db);
    assert.throws(() => B.submitRegistration(db, e.id, { ...input, ...patch }, B.TODAY));
    assert.equal(JSON.stringify(db), before);
  }
  assert.throws(() => B.submitRegistration(db, e.id, input, "invalid-date"));
  assert.equal(db.registrations.length, 0);
});

test("Youth exhibitor can register Open and Youth; duplicates need withdrawal before replacement", () => {
  const { db, e, h, input } = setup();
  input.exhibitorId = h.people.find((p) => p.division === "Youth").id;
  input.rabbits[0].shows = e.shows.filter((s) => ["Open", "Youth"].includes(s.type)).map((s) => s.arba);
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  assert.throws(() => B.submitRegistration(db, e.id, input, B.TODAY), /already/);
  assert.throws(() => B.withdrawRegistration(db, "another-household", row.id), /your household/);
  B.withdrawRegistration(db, h.id, row.id);
  assert.equal(row.status, "Withdrawn");
  assert.notEqual(B.submitRegistration(db, e.id, input, B.TODAY).id, row.id);
});

test("secretary review is scoped, visible to exhibitor, and remains possible after entries close", () => {
  const { db, e, c, h, input } = setup();
  const row = B.submitRegistration(db, e.id, input, B.TODAY);
  B.setEntriesOpen(db, e.id, c.id, false, B.TODAY);
  assert.throws(() => B.submitRegistration(db, e.id, input, B.TODAY), /closed/);
  assert.throws(() => B.reviewRegistration(db, "wrong-club", row.id, "Reviewed (demo)", ""), /does not belong/);
  assert.throws(() => B.reviewRegistration(db, c.id, row.id, "Accepted", ""), /review status/);
  assert.throws(() => B.reviewRegistration(db, c.id, row.id, "Needs correction", " "), /review note/);
  B.reviewRegistration(db, c.id, row.id, "Needs correction", "Please check class.");
  assert.equal(row.reviewNote, "Please check class.");
  B.reviewRegistration(db, c.id, row.id, "Reviewed (demo)", "Checked locally.");
  assert.equal(row.status, "Reviewed (demo)");
  B.withdrawRegistration(db, h.id, row.id);
  assert.throws(() => B.reviewRegistration(db, c.id, row.id, "Reviewed (demo)", ""), /non-withdrawn/);
  assert.throws(() => B.resetDemoRecords(db), /reset is disabled/);
});

test("malformed registration backups and invalid entry availability are rejected", () => {
  const { db, e, input } = setup();
  B.submitRegistration(db, e.id, input, B.TODAY);
  for (const patch of [{ status: "Paid" }, { showClubId: "wrong" }, { catalogId: "missing" }, { rabbits: null }, { date: "2026-02-30" }]) {
    const copy = structuredClone(db);
    Object.assign(copy.registrations[0], patch);
    assert.throws(() => B.validateDatabase(copy));
  }
  const copy = structuredClone(db);
  copy.showCatalog[0].entriesOpen = "true";
  assert.throws(() => B.validateDatabase(copy), /availability/);
  const duplicate = structuredClone(db);
  duplicate.registrations.push({ ...structuredClone(duplicate.registrations[0]), id: "OTHER" });
  duplicate.registrations[1].rabbits[0].ear = "test-1";
  assert.throws(() => B.validateDatabase(duplicate), /Duplicate active/);
});
