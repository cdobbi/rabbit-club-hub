const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");
const I = require("../js/integrity.js");
const fs = require("node:fs");
const vm = require("node:vm");

test("host overview counts only this club's outstanding work and distinct show-to-club deliveries", () => {
  const db = B.buildSeed(), club = db.showClubs[0], event = db.showCatalog[0], date = "2026-12-19";
  event.showClubId = club.id;
  event.date = date;
  event.shows = [{ name: "Open A", arba: "ZOA1234" }, { name: "Open B", arba: "ZOB1234" }];
  db.showCatalog = [event, { ...event, id: "FUTURE", date: "2027-01-01" }];
  const registration = { catalogId: event.id, showClubId: club.id, householdId: "H1", exhibitorId: "P1",
    status: "Pending review", rabbits: [{ ear: "A", shows: event.shows.map((s) => s.arba) }] };
  db.registrations = [{ ...registration, id: "R1" }, { ...registration, id: "R2", status: "Needs correction" },
    { ...registration, id: "WITHDRAWN", status: "Withdrawn" }, { ...registration, id: "FOREIGN", showClubId: "foreign" },
    { ...registration, id: "FUTURE", catalogId: "FUTURE" }];
  club.entryFee = 4;
  db.applications = [{ clubKey: club.id, status: "Pending review", amount: 10 },
    { clubKey: "foreign", status: "Pending review", amount: 20 }, { clubKey: club.id, status: "Approved", amount: 30 }];
  const request = { id: "SENT", club: club.name, date, status: "sanctioned", shows: event.shows, reportDelivery: { on: date } };
  db.events = [request, { ...request, id: "PENDING", status: "requested", reportDelivery: undefined },
    { ...request, id: "ISSUE", reportDelivery: undefined, reportHandoffOverride: { status: "issue" } },
    { ...request, id: "FOREIGN", club: "Foreign club", status: "requested" }];
  db.demoBreedClubs = [];
  db.sheetResults = [{ showId: event.id, arba: "ZOA1234" }];
  db.showResults = ["1st Place", "BOB", "2nd Place"].map((award) => ({ hostClubId: club.id, requestId: "SENT", date, arba: "ZOA1234", award }));
  const App = { db, views: {}, actions: {}, ui: { showClubId: club.id }, esc: (value) => String(value ?? ""),
    today: () => date, fmt: (value) => value, addYears: () => "2025-12-19" };
  vm.runInNewContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), { App, window: { BCH: B } });
  const summary = App.hostSummary();
  assert.deepEqual(["entries", "applications", "sanctions", "results", "reports", "unpaid", "issues"].map((key) => summary[key]), [2, 1, 1, 1, 2, 4, 2]);
  delete request.reportDelivery;
  assert.equal(App.hostSummary().reports, 1);
  const html = App.views.showadmin().html;
  assert.equal((html.match(/class="host-summary-card"/g) || []).length, 7);
  assert.match(html, /Rabbits checked in/);
  assert.match(html, /Exhibitors checked in/);
  assert.doesNotMatch(html, /secretary board/i);
  let route;
  App.go = (value) => { route = value; };
  App.actions.openHostSummary({ dataset: { kind: "applications" } });
  assert.equal(route, "showapplications");
  App.actions.openHostSummary({ dataset: { kind: "results" } });
  assert.equal(route, "secretarydesk");
  assert.equal(App.ui.sheetShow, `${event.id}|ZOB1234`);
  App.actions.openHostSummary({ dataset: { kind: "sanctions" } });
  assert.equal(App.ui.hostBreedClubId, "breed");
  assert.equal(route, "showadmin");
});

test("legacy browser records gain distinct host club rosters and a shared catalog without losing existing records", () => {
  const db = B.buildSeed();
  delete db.showClubs;
  delete db.showCatalog;
  const households = JSON.stringify(db.households), payments = JSON.stringify(db.payments);
  B.ensureWorkspaces(db);
  assert.equal(JSON.stringify(db.households), households);
  assert.equal(JSON.stringify(db.payments), payments);
  assert.equal(db.showCatalog[0].shows[0].arba, "ZOA0711");
  assert.ok(db.showClubs.length > 1);
  assert.notEqual(db.showClubs[0].members[0].id, db.showClubs[1].members[0].id);
  const roster = db.showClubs;
  B.ensureWorkspaces(db);
  assert.equal(db.showClubs, roster);
});

test("existing breed-club examples gain contacts without replacing their show records", () => {
  const db = B.buildSeed(), breed = db.demoBreedClubs[0], event = breed.events[0];
  delete breed.secretary;
  delete breed.president;
  delete db.club.president;
  B.ensureWorkspaces(db);
  assert.equal(breed.events[0], event);
  assert.equal(breed.secretary.name, "Avery Brooks");
  assert.equal(breed.president.name, "Cameron Lane");
  assert.equal(db.club.president.name, "Morgan Bell");
});

test("paid, issued show reports are handed off on the shared record without processing results", () => {
  const db = B.buildSeed(), e = db.events.find((x) => x.report === "pending");
  const club = db.showClubs.find((c) => c.name === e.club);
  const numbers = db.sanctions.map((s) => s.number);
  const overdueBefore = I.runChecks(db, B.TODAY).find((c) => c.id === "reports-overdue").items;
  assert.ok(overdueBefore.some((item) => item.startsWith(e.club + ", " + e.date)));
  const delivery = B.handoffReport(db, e.id, club.id, { name: "demo-report.csv", size: 200 }, B.TODAY);
  assert.equal(delivery.toClub, "RRCA");
  assert.equal(delivery.simulated, true);
  assert.equal(e.report, "pending");
  assert.equal(e.reportOn, null);
  assert.deepEqual(db.sanctions.map((s) => s.number), numbers);
  const overdueAfter = I.runChecks(db, B.TODAY).find((c) => c.id === "reports-overdue").items;
  assert.equal(overdueAfter.length, overdueBefore.length - 1);
  assert.ok(!overdueAfter.some((item) => item.startsWith(e.club + ", " + e.date)));
  assert.throws(() => B.handoffReport(db, e.id, club.id, { name: "again.csv", size: 20 }, B.TODAY), /already/);
});

test("fictional breed-club handoffs stay separate from RRCA and survive a data reload", () => {
  const db = B.buildSeed();
  const host = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  const rrca = db.events.find((e) => e.club === host.name);
  const meadow = db.demoBreedClubs.find((b) => b.id === "demo-meadow");
  const event = meadow.events.find((e) => e.club === host.name);
  assert.equal(event.date, rrca.date);
  assert.equal(event.shows[0].arba, rrca.shows[0].arba);
  const delivery = B.handoffReport(db, event.id, host.id, { name: "report.csv", size: 12 }, B.TODAY);
  assert.equal(delivery.toClub, meadow.abbr);
  assert.equal(rrca.reportDelivery, undefined);
  assert.equal(meadow.events.find((e) => e.club === host.name && e.id !== event.id).reportDelivery, undefined);
  assert.throws(() => B.setReportHandoffStatus(db, event.id, "breed", "received", "Confirmed", B.TODAY), /selected host club/);
  B.setReportHandoffStatus(db, event.id, host.id, "issue", "Check delivery", B.TODAY);
  assert.equal(B.reportReceived(event), false);
  assert.equal(rrca.reportHandoffOverride, undefined);
  const reloaded = B.validateDatabase(JSON.parse(JSON.stringify(db)));
  assert.equal(B.reportContext(reloaded, event.id).event.reportDelivery.toClub, meadow.abbr);
  assert.equal(B.reportContext(reloaded, event.id).event.reportHandoffOverride.status, "issue");
});

test("host show examples are added once without replacing existing records", () => {
  const db = B.buildSeed();
  const original = db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  const meadow = db.demoBreedClubs.find((b) => b.id === "demo-meadow");
  assert.equal(db.events.filter((e) => e.club === original.club).length, 2);
  assert.equal(meadow.events.filter((e) => e.club === original.club).length, 5);
  const snapshot = JSON.stringify(db);
  B.addHostReportExamples(db);
  assert.equal(JSON.stringify(db), snapshot);
  assert.equal(db.events.find((e) => e.id === original.id), original);
});

test("report handoff rejects another club, unpaid requests, future shows and missing files", () => {
  const db = B.buildSeed(), e = db.events.find((x) => x.report === "pending");
  const club = db.showClubs.find((c) => c.name === e.club);
  const file = { name: "demo.csv", size: 100 };
  assert.throws(() => B.handoffReport(db, e.id, db.showClubs.find((c) => c.id !== club.id).id, file, B.TODAY), /selected host club/);
  assert.throws(() => B.handoffReport(db, e.id, club.id, null, B.TODAY), /nonempty/);
  assert.throws(() => B.handoffReport(db, e.id, club.id, { name: "empty.csv", size: 0 }, B.TODAY), /nonempty/);
  assert.throws(() => B.handoffReport(db, e.id, club.id, { kind: "other" }, B.TODAY), /nonempty/);
  const future = db.events.find((x) => x.date > B.TODAY && x.status === "sanctioned");
  assert.throws(() => B.handoffReport(db, future.id, db.showClubs.find((c) => c.name === future.club).id, file, B.TODAY), /after the show/);
  e.paid = false;
  assert.throws(() => B.handoffReport(db, e.id, club.id, file, B.TODAY), /paid and issued/);
  e.paid = true;
  e.status = "requested";
  assert.throws(() => B.handoffReport(db, e.id, club.id, file, B.TODAY), /paid and issued/);
});

test("manual handoff corrections require a note and keep receipt separate from report processing", () => {
  const db = B.buildSeed(), event = db.events.find((e) => e.report === "pending");
  const club = db.showClubs.find((c) => c.name === event.club);
  B.handoffReport(db, event.id, club.id, { name: "report.csv", size: 10 }, B.TODAY);
  assert.throws(() => B.setReportHandoffStatus(db, event.id, club.id, "issue", "  ", B.TODAY), /handoff note/);
  assert.throws(() => B.setReportHandoffStatus(db, event.id, "breed", "issue", "Problem", B.TODAY), /valid handoff status/);
  assert.throws(() => B.setReportHandoffStatus(db, event.id, db.showClubs[1].id, "received", "Confirmed", B.TODAY), /selected host club/);
  B.setReportHandoffStatus(db, event.id, club.id, "issue", "Delivery needs checking", B.TODAY);
  assert.equal(B.reportReceived(event), false);
  assert.ok(I.runChecks(db, B.TODAY).find((c) => c.id === "reports-overdue").items.some((item) => item.startsWith(event.club + ", ")));
  B.setReportHandoffStatus(db, event.id, "breed", "received", "Confirmed with host", B.TODAY);
  assert.equal(B.reportReceived(event), true);
  assert.equal(event.report, "pending");
  assert.equal(event.reportHandoffOverride.source, "breed");
  assert.doesNotThrow(() => B.validateDatabase(db));
  event.reportHandoffOverride.note = "";
  assert.throws(() => B.validateDatabase(db), /handoff note/);
});
