const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const B = require("../js/data.js");

const inquiry = () => ({ date: "2026-11-07", from: "Demo Sender", email: "demo@example.com", subject: "Membership question", notes: "Follow up after review.", status: "Open" });
const minutes = () => ({ date: "2026-11-07", title: "Demo board meeting", body: "Working copy of meeting minutes." });

test("legacy files gain empty secretary records without replacing existing data", () => {
  const db = B.buildSeed(), before = structuredClone(db);
  assert.deepEqual(db.clubOffice, { inquiries: [], minutes: [] });
  delete db.clubOffice;
  B.validateDatabase(db);
  assert.deepEqual(db, before);
});

test("inquiries are editable, club-specific and never auto-resolved", () => {
  const db = B.buildSeed(), key = db.showClubs[0].id;
  const r = B.saveOfficeRecord(db, key, "inquiries", inquiry());
  assert.equal(r.status, "Open");
  assert.equal(B.officeRows(db, "breed", "inquiries").length, 0);
  assert.equal(B.officeRows(db, db.showClubs[1].id, "inquiries").length, 0);
  const seq = db.seq;
  B.saveOfficeRecord(db, key, "inquiries", { ...inquiry(), status: "Resolved", notes: "Answered manually." }, r.id);
  assert.equal(r.status, "Resolved");
  assert.equal(db.seq, seq);
  assert.throws(() => B.saveOfficeRecord(db, "breed", "inquiries", inquiry(), r.id), /does not belong/);
});

test("minutes require explicit sharing and unsharing before edits", () => {
  const db = B.buildSeed(), key = db.showClubs[0].id;
  const r = B.saveOfficeRecord(db, key, "minutes", minutes());
  assert.equal(r.published, false);
  assert.deepEqual(B.officeRows(db, key, "minutes", true), []);
  B.shareMinutes(db, key, r.id, true);
  assert.deepEqual(B.officeRows(db, key, "minutes", true), [r]);
  assert.deepEqual(B.officeRows(db, "breed", "minutes", true), []);
  assert.throws(() => B.shareMinutes(db, "breed", r.id, true), /this club/);
  assert.throws(() => B.shareMinutes(db, key, r.id, "yes"), /valid sharing/);
  assert.throws(() => B.saveOfficeRecord(db, key, "minutes", minutes(), r.id), /Unshare/);
  B.shareMinutes(db, key, r.id, false);
  B.saveOfficeRecord(db, key, "minutes", { ...minutes(), body: "Corrected draft." }, r.id);
  assert.equal(r.body, "Corrected draft.");
  assert.equal(r.published, false);
  assert.deepEqual(B.validateDatabase(JSON.parse(JSON.stringify(db))).clubOffice, db.clubOffice);
});

test("invalid secretary input and malformed backup records fail explicitly", () => {
  const db = B.buildSeed();
  for (const input of [
    { ...inquiry(), date: "2026-02-30" }, { ...inquiry(), date: "not a date" },
    { ...inquiry(), from: " " }, { ...inquiry(), email: "bad\n@example.com" },
    { ...inquiry(), subject: "x".repeat(201) }, { ...inquiry(), status: "Sent" },
  ]) assert.throws(() => B.saveOfficeRecord(db, "breed", "inquiries", input));
  assert.throws(() => B.saveOfficeRecord(db, "missing", "minutes", minutes()), /Select a club/);
  assert.throws(() => B.saveOfficeRecord(db, "breed", "minutes", { ...minutes(), body: " " }), /meeting minutes/);
  assert.equal(db.clubOffice.inquiries.length, 0);
  const r = B.saveOfficeRecord(db, "breed", "minutes", minutes());
  for (const patch of [{ published: "true" }, { clubId: "another" }, { workspace: "member" }, { body: null }]) {
    const copy = structuredClone(db);
    Object.assign(copy.clubOffice.minutes[0], patch);
    assert.throws(() => B.validateDatabase(copy));
  }
  db.clubOffice.minutes.push({ ...r });
  assert.throws(() => B.validateDatabase(db), /unique IDs/);
});

test("reset preserves manually entered office records and their club references without reusing IDs", () => {
  const db = B.buildSeed();
  db.club.abbr = "TEST";
  db.showClubs.push({ id: "ADDED", name: "Test Area Club", secretary: "Demo", email: "demo@example.com", members: [] });
  const r = B.saveOfficeRecord(db, "ADDED", "minutes", minutes());
  const reset = B.resetDemoRecords(db);
  assert.deepEqual(reset.clubOffice, db.clubOffice);
  assert.notEqual(reset.clubOffice, db.clubOffice);
  B.validateDatabase(reset);
  const next = B.saveOfficeRecord(reset, "breed", "minutes", minutes());
  assert.notEqual(next.id, r.id);
  assert.equal(next.clubId, "TEST");
});

test("member view excludes drafts and inquiries and escapes shared minute text", () => {
  const db = B.buildSeed();
  B.saveOfficeRecord(db, "breed", "inquiries", { ...inquiry(), subject: "PRIVATE INQUIRY" });
  B.saveOfficeRecord(db, "breed", "minutes", { ...minutes(), title: "PRIVATE DRAFT" });
  const row = B.saveOfficeRecord(db, "breed", "minutes", { ...minutes(), title: "Shared meeting", body: "<script>test</script>" });
  B.shareMinutes(db, "breed", row.id, true);
  const App = { db, views: {}, actions: {}, ui: {}, esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), fmt: (s) => s, today: () => B.TODAY };
  vm.runInNewContext(fs.readFileSync(require.resolve("../js/secretary.js"), "utf8"), { window: { BCH: B }, App });
  const html = App.views.clubminutes("breed").html;
  assert.ok(html.includes("Shared meeting"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("PRIVATE DRAFT"));
  assert.ok(!html.includes("PRIVATE INQUIRY"));
  assert.ok(!App.views.clubminutes(db.showClubs[0].id).html.includes("Shared meeting"));
  assert.ok(App.views.clubminutes("missing").html.includes('role="alert"'));
  assert.equal(App.views.secretary().admin, true);
  assert.equal(App.views.showsecretary().workspace, "show");
});
