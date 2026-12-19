const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const samples = require("./fixtures/samples.js");
const B = require("../js/data.js");
const integrity = require("../js/integrity.js");

function application(db, clubKey = "breed") {
  const h = db.households[0];
  return { clubKey, householdId: h.id, action: "new", plan: "Family", years: 1, region: "Domestic",
    people: structuredClone(h.people), email: h.email, phone: h.phone, address: h.address, state: h.state,
    country: "USA", rabbitry: "", payment: "Check", consent: true };
}
const receipt = { method: "Check", ref: "DEMO-123" };
function points(db, patch = {}) {
  const s = db.sanctions[0], e = db.events.find((r) => r.id === s.eventId);
  return { householdId: "H1", personId: "H1-1", date: e.date, sanctionNumber: s.number, division: s.type,
    category: "Sweepstakes", variety: "Black", ear: "TEST-1", eventType: "Show", award: "BOB",
    points: 12, status: "Reviewed", rabbitCount: 6, exhibitorCount: 3, source: "Fictional report page 2", ...patch };
}

test("age eligibility changes exactly on the 19th birthday and never uses school grade", () => {
  assert.equal(B.ageOn("2007-11-07", "2026-11-06"), 18);
  assert.equal(B.ageOn("2007-11-07", "2026-11-07"), 19);
  assert.equal(B.ageEligibilityError([{ name: "Sample", division: "Youth", dob: "2007-11-07", grade: "12" }], "2026-11-06"), "");
  assert.match(B.ageEligibilityError([{ name: "Sample", division: "Youth", dob: "2007-11-07", grade: "12" }], "2026-11-07"), /Adult/);
  assert.match(B.ageEligibilityError([{ name: "Sample", division: "Youth" }], B.TODAY), /birthday/);
  for (const date of ["2026-02-30", "tomorrow", "2027-01-01"]) assert.throws(() => B.ageOn(date, B.TODAY));
});

test("host and breed applications share a form model but never share approval, dues or rosters", () => {
  const db = B.buildSeed(), key = db.showClubs[0].id;
  B.saveHostSettings(db, key, { Individual: 20, Youth: 10, Family: 30, votingUrl: "" });
  const before = structuredClone({ households: db.households, payments: db.payments, other: db.showClubs[1].members });
  const breed = B.submitMembership(db, application(db), B.TODAY);
  const host = B.submitMembership(db, application(db, key), B.TODAY);
  assert.equal(B.clubApplications(db, key).length, 1);
  assert.equal(B.clubApplications(db, "breed").length, 1);
  assert.throws(() => B.submitMembership(db, application(db, key), B.TODAY), /already/);
  const snapshot = JSON.stringify(db);
  assert.throws(() => B.reviewMembership(db, "breed", host.id, "Approved", receipt, B.TODAY), /belonging/);
  assert.throws(() => B.reviewMembership(db, key, host.id, "Approved", { method: "No fee", ref: "none" }, B.TODAY), /full dues/);
  assert.equal(JSON.stringify(db), snapshot);
  B.reviewMembership(db, key, host.id, "Approved", receipt, B.TODAY);
  assert.equal(host.expires, "2027-11-07");
  assert.equal(breed.status, "Pending review");
  assert.deepEqual(db.households, before.households);
  assert.deepEqual(db.payments, before.payments);
  assert.deepEqual(db.showClubs[1].members, before.other);
  assert.equal(db.showClubs[0].members.filter((m) => m.householdId === "H1").length, 3);
  assert.equal(db.clubPayments[0].clubKey, key);
  assert.deepEqual(B.validateDatabase(JSON.parse(JSON.stringify(db))), db);
});

test("RRCA uses July-June terms, new-member rates after grace and explicit conduct consent", () => {
  const db = B.buildSeed(), input = application(db);
  for (const patch of [{ consent: false }, { people: [{ name: "Too old", division: "Youth", dob: "2000-01-01" }], plan: "Youth" }]) {
    const before = JSON.stringify(db);
    assert.throws(() => B.submitMembership(db, { ...input, ...patch }, B.TODAY));
    assert.equal(JSON.stringify(db), before);
  }
  assert.equal(B.membershipExpiry("2026-06-30", 1), "2026-06-30");
  assert.equal(B.membershipExpiry("2026-07-01", 1), "2027-06-30");
  assert.equal(B.membershipExpiry(B.TODAY, 3), "2029-06-30");
  assert.equal(B.membershipExpiry(B.TODAY, 1, "2027-06-30"), "2028-06-30");
  db.households[0].expires = "2026-06-30";
  assert.equal(B.applicationAmount(db, { ...input, date: "2026-07-30", action: "renew" }), 25);
  assert.throws(() => B.applicationAmount(db, { ...input, date: "2026-07-31", action: "renew" }), /grace/);
  const a = B.submitMembership(db, input, B.TODAY);
  B.reviewMembership(db, "breed", a.id, "Approved", receipt, B.TODAY);
  assert.equal(a.expires, "2027-06-30");
  assert.equal(db.payments.at(-1).applicationId, a.id);
  assert.equal(db.households[0].people[0].id, "H1-1");
});

test("other breed clubs do not require or display RRCA consent", () => {
  const db = samples.buildSampleSeed();
  db.club.name = "Example Breed Club";
  assert.equal(B.submitMembership(db, { ...application(db), consent: false }, B.TODAY).consent, false);

  const App = browser();
  App.views.join("breed");
  App.ui.join.recipientChoice = "self";
  assert.match(App.views.join("breed").html, /RRCA rules/);
  App.db.club.name = "Example Breed Club";
  assert.doesNotMatch(App.views.join("breed").html, /RRCA rules|Code of Conduct/);
  assert.match(App.views.host().html, /Request a sanction · Example Breed Club/);
});

test("approval retains linked exhibitors, and decline changes no memberships or payments", () => {
  const db = samples.buildSampleSeed();
  const a = B.submitMembership(db, { ...application(db), action: "renew", plan: "Individual", people: [db.households[0].people[0]] }, B.TODAY);
  const before = JSON.stringify(db);
  assert.throws(() => B.reviewMembership(db, "breed", a.id, "Approved", receipt, B.TODAY), /linked/);
  assert.equal(JSON.stringify(db), before);
  const households = structuredClone(db.households), payments = structuredClone(db.payments);
  B.reviewMembership(db, "breed", a.id, "Declined", null, B.TODAY);
  assert.equal(a.status, "Declined");
  assert.deepEqual(db.households, households);
  assert.deepEqual(db.payments, payments);
});

test("unconfigured host dues fail explicitly instead of using RRCA fees or zero", () => {
  const db = B.buildSeed(), input = application(db, db.showClubs[0].id);
  assert.throws(() => B.submitMembership(db, input, B.TODAY), /not set dues/);
  assert.equal(db.applications.length, 0);
});

test("Join / renew asks who it is for as an inline first step, with Me preselected and no popup", () => {
  const App = browser(), page = App.views.join("breed").html;
  assert.match(page, /Who is this for\?/);
  assert.match(page, /name="recipient" value="self" checked/);
  assert.match(page, /class="join-other" hidden/);
  assert.doesNotMatch(page, /id="join-steps"|<dialog/);
  assert.equal(App.actions.cancelRecipient, undefined);
  const field = (value) => ({ value });
  const form = (recipient, name = "") => ({ elements: { recipient: field(recipient), name: field(name), memberEmail: field(""), memberPhone: field(""), number: field(""), existing: field("") } });
  const errors = [];
  assert.equal(App.applyRecipient("join", App.ui.join, form("other"), (message) => errors.push(message)), false);
  assert.match(errors[0], /name/i);
  assert.equal(App.ui.join.recipientChoice, undefined);
  assert.equal(App.applyRecipient("join", App.ui.join, form("self"), (message) => errors.push(message)), true);
  const next = App.views.join("breed").html;
  assert.match(next, /id="join-steps"/);
  assert.doesNotMatch(next, /name="recipient"/);
});

test("breed membership application uses the U.S. rate without a region dropdown", () => {
  const App = browser();
  App.views.join("breed");
  App.ui.join.recipientChoice = "self";
  const html = App.views.join("breed").html;
  assert.doesNotMatch(html, /id="join-region"/);
  assert.equal(App.ui.join.region, "Domestic");
  assert.equal(B.applicationAmount(App.db, { ...App.ui.join, date: App.today() }), B.membershipFee(App.db.club, "Individual", 1, "new", "Domestic"));
  assert.throws(() => B.submitMembership(App.db, { ...application(App.db), country: "Canada" }, App.today()), /country does not match/i);
});

test("points include all four verified categories with private filters and separated running totals", () => {
  const db = samples.buildSampleSeed();
  assert.deepEqual(B.POINT_CATEGORIES, ["Sweepstakes", "Quality Points", "Rabbit of the Year", "Herdsman"]);
  const rows = B.pointsLedger(db, { householdId: "H1", category: "Sweepstakes", year: 2026 });
  assert.ok(rows.every((r) => r.householdId === "H1"));
  assert.deepEqual(rows.filter((r) => r.personId === "H1-1").map((r) => r.runningTotal), [32, 56, 74, 116, 144, 180, 192]);
  assert.deepEqual(rows.filter((r) => r.personId === "H1-3").map((r) => r.runningTotal), [18, 39, 54, 80, 102]);
  const blue = B.pointsLedger(db, { householdId: "H1", category: "Sweepstakes", variety: "Blue" });
  assert.ok(blue.every((r) => r.variety === "Blue"));
  assert.equal(blue.find((r) => r.personId === "H1-1").runningTotal, 24);
  assert.equal(B.pointsLedger(db, { householdId: "H1", eventType: "Convention", category: "Herdsman" }).length, 1);
  assert.equal(B.pointsLedger(db, { year: 2025 }).length, 0);
});

test("drafts never count; reviewed points enforce quality thresholds, source, sanction and membership", () => {
  const db = B.buildSeed();
  const row = B.savePointEntry(db, points(db, { status: "Draft" }));
  assert.equal(B.pointsLedger(db).length, 0);
  assert.equal(B.pointsLedger(db, { includeDrafts: true })[0].runningTotal, 0);
  B.savePointEntry(db, points(db), row.id);
  assert.equal(B.pointsLedger(db)[0].runningTotal, 12);
  assert.throws(() => B.savePointEntry(db, points(db, { ear: "test-1" })), /already/);
  for (const patch of [
    { ear: "ANOTHER", category: "Quality Points", rabbitCount: 4 },
    { ear: "ANOTHER", category: "Quality Points", exhibitorCount: 2 },
    { ear: "ANOTHER", points: -1 }, { ear: "ANOTHER", source: "" }, { ear: "ANOTHER", sanctionNumber: "missing" },
  ]) {
    const before = JSON.stringify(db);
    assert.throws(() => B.savePointEntry(db, points(db, patch)));
    assert.equal(JSON.stringify(db), before);
  }
  db.households[0].expires = "2026-07-10";
  assert.throws(() => B.savePointEntry(db, points(db, { ear: "NEW" })), /eligibility/);
  assert.equal(B.validateDatabase(db).pointEntries.length, 1, "changing current membership must not invalidate historical reviewed records");
});

test("19-year-olds cannot enter Youth shows even when their old division still says Youth", () => {
  const db = B.buildSeed(), e = db.showCatalog[0], h = db.households[0], p = h.people[2];
  p.dob = "2007-12-12";
  const input = { householdId: h.id, exhibitorId: p.id, email: h.email,
    rabbits: [{ ear: "AGED", breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: [e.shows.find((s) => s.type === "Youth").arba] }] };
  assert.throws(() => B.submitRegistration(db, e.id, input, B.TODAY), /younger than 19/);
  input.rabbits[0].shows = [e.shows[0].arba];
  assert.equal(B.submitRegistration(db, e.id, input, B.TODAY).status, "Pending review");
});

test("person, email and optional phone validation rejects malformed new contacts", () => {
  const db = B.buildSeed(), club = db.showClubs[0];
  const valid = { name: "Anne-Marie O'Neil", email: "anne@example.com", phone: "(202) 555-0123", bio: "" };
  for (const patch of [{ name: "Judge 12" }, { name: "123" }, { email: "wrong@domain" }, { email: "a..b@example.com" }, { phone: "555-0123" }, { phone: "abcdefghij" }]) {
    assert.throws(() => B.saveHostContact(db, club.id, "judges", { ...valid, ...patch }));
  }
  const judge = B.saveHostContact(db, club.id, "judges", valid);
  judge.demoEmailVerified = true;
  B.saveHostContact(db, club.id, "judges", { ...valid, email: "new@example.com" }, judge.id);
  assert.equal(judge.demoEmailVerified, false);
  judge.phone = "555-0123";
  assert.equal(B.validateDatabase(structuredClone(db)).showClubs[0].judges[0].phone, "555-0123");
  judge.demoEmailVerified = "yes";
  assert.throws(() => B.validateDatabase(structuredClone(db)), /verification status/);
  assert.equal(B.contactPhone("", true), "");
  const input = application(db);
  assert.throws(() => B.submitMembership(db, { ...input, phone: "555-0123" }, B.TODAY), /10 digits/);
  assert.throws(() => B.submitMembership(db, { ...input, people: [{ name: "Person 3", division: "Adult" }] }, B.TODAY), /no numbers/);
});

test("judge contacts, judging dates and voting settings are scoped and survive backup", () => {
  const db = B.buildSeed(), c = db.showClubs[0], other = db.showClubs[1];
  const j = B.saveHostContact(db, c.id, "judges", { name: "Demo Judge", email: "judge@example.com", phone: "202-555-0123", bio: "Short sample bio." });
  assert.equal(other.judges.length, 0);
  assert.throws(() => B.saveHostContact(db, other.id, "judges", j, j.id), /does not belong/);
  B.addJudgingDate(db, c.id, { judgeId: j.id, date: B.TODAY, show: "Demo show" });
  assert.throws(() => B.addJudgingDate(db, other.id, { judgeId: j.id, date: B.TODAY, show: "Wrong club" }), /this club/);
  assert.throws(() => B.addJudgingDate(db, c.id, { judgeId: j.id, date: B.TODAY, show: "Demo show" }), /already/);
  assert.throws(() => B.saveHostSettings(db, c.id, { Individual: 20, Youth: 10, Family: 30, votingUrl: "javascript:alert(1)" }), /HTTPS/);
  B.saveHostSettings(db, c.id, { Individual: 20, Youth: 10, Family: 30, votingUrl: "https://example.com/ballot" });
  assert.deepEqual(B.validateDatabase(JSON.parse(JSON.stringify(db))), db);
  assert.throws(() => B.resetDemoRecords(db), /reset is disabled/);
});

test("entry receipts are host-scoped, survive backup and do not change sanction payments", () => {
  const db = samples.buildSampleSeed(), r = db.registrations[0], payments = structuredClone(db.payments);
  assert.throws(() => B.recordEntryPayment(db, "other", r.id, { amount: 10, ...receipt }, B.TODAY), /belonging/);
  B.recordEntryPayment(db, r.showClubId, r.id, { amount: 10, ...receipt }, B.TODAY);
  assert.throws(() => B.recordEntryPayment(db, r.showClubId, r.id, { amount: 10, ...receipt }, B.TODAY), /already/);
  assert.deepEqual(db.payments, payments);
  assert.equal(B.validateDatabase(JSON.parse(JSON.stringify(db))).registrations[0].entryPayment.amount, 10);
  const bad = structuredClone(db);
  bad.registrations[0].entryPayment.amount = -1;
  assert.throws(() => B.validateDatabase(bad), /entry payment/);
});

test("malformed portal records and duplicate points are rejected without changing legacy arrays", () => {
  const db = samples.buildSampleSeed();
  for (const patch of [{ clubPayments: {} }, { pointEntries: null }, { applications: [{ id: "J-bad", clubKey: "unknown", people: [], amount: 1, status: "Pending review" }] }]) {
    assert.throws(() => B.validateDatabase({ ...structuredClone(db), ...patch }));
  }
  const duplicate = structuredClone(db);
  duplicate.pointEntries.push({ ...duplicate.pointEntries[0], id: "DIFFERENT-ID" });
  assert.throws(() => B.validateDatabase(duplicate), /Duplicate rabbit/);
  const legacy = B.buildSeed();
  legacy.applications.push({ id: "OLD", people: [{ name: "Old demo" }], status: "Pending review" });
  assert.equal(B.validateDatabase(legacy).applications[0].amount, undefined);
  assert.throws(() => B.reviewMembership(legacy, "breed", "OLD", "Approved", receipt, B.TODAY));
});

function browser() {
  const elements = new Map();
  const windowEvents = {};
  const element = (selector) => {
    if (!elements.has(selector)) {
      const el = { innerHTML: "", style: {}, dataset: {}, classList: { remove() {} }, insertAdjacentHTML() {} };
      elements.set(selector, el);
    }
    return elements.get(selector);
  };
  const context = {
    BCH: { ...B, ...integrity, ...samples }, URLSearchParams, URL,
    FormData: class { constructor(form) { return form.values; } },
    MutationObserver: class { observe() {} },
    location: { search: "?sample=1", protocol: "http:", hostname: "127.0.0.1", hash: "#welcome" },
    localStorage: { getItem() { return null; }, setItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    document: { addEventListener() {}, querySelector: element, body: { dataset: {} } }, addEventListener(name, fn) { windowEvents[name] = fn; }, scrollTo() {}, setTimeout() {}, clearTimeout() {}, confirm: () => true,
  };
  context.window = context;
  vm.createContext(context);
  for (const name of ["breeds", "show-results", "core", "admin", "records", "public", "workspaces", "entries", "portal", "shared"]) {
    vm.runInContext(fs.readFileSync(require.resolve("../js/" + name + ".js"), "utf8"), context);
  }
  context.App.demoSessions.memberId = "H1";
  return Object.assign(context.App, { testLocation: context.location, testDocument: context.document, testWindowEvents: windowEvents });
}

test("club settings open the inactive billing notice", () => {
  const App = browser();
  App.db = samples.buildSampleSeed();
  let opened = 0;
  App.testDocument.querySelector("#billing-dialog").showModal = () => { opened++; };
  assert.match(App.views.settings().html, /data-act="openBilling"/);
  assert.match(App.views.hostsettings().html, /data-act="openBilling"/);
  const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
  assert.match(html, /Billing is not active\. It will not start before July 2027\./);
  for (const method of ["Stripe", "PayPal", "Venmo", "Zelle"]) {
    assert.match(html, new RegExp(`<button[^>]*disabled>${method}</button>`));
  }
  App.actions.openBilling();
  assert.equal(opened, 1);
});

test("administrator selects a club and opens its workspace", async () => {
  const App = browser();
  App.auth = { enabled: true, session: { id: "admin", email: "hopncode@gmail.com", is_admin: true, workspace: "admin" } };
  App.ui.adminTab = "clubs";
  App.ui.adminClubAccess = [];
  App.ui.adminClubs = [
    { id: "breed-1", name: "Breed One", workspace: "breed", is_test: false },
    { id: "host-1", name: "Host One", workspace: "show", is_test: true },
  ];
  const html = App.views.accountapprovals().html;
  assert.match(html, /Breed One/);
  assert.match(html, /Host One \(test\)/);
  App.testDocument.querySelector("#admin-open-club").value = "host-1";
  App.ui.publish = { name: "Old club draft" };
  App.accountRequest = async (path, body) => {
    assert.equal(path, "admin/select-club");
    assert.equal(body.clubId, "host-1");
    return { account: { id: "admin", is_admin: true, workspace: "show", club_id: "host-1" } };
  };
  let opened;
  App.openAccountPages = async (account) => { opened = account.club_id; return true; };
  App.go = (route) => { App.testLocation.hash = "#" + route; };
  await App.actions.openAdminClub({ disabled: false });
  assert.equal(opened, "host-1");
  assert.equal(App.testLocation.hash, "#showadmin");
  assert.equal(App.ui.publish, undefined);
  App.testDocument.querySelector("#admin-open-club").value = "host-1";
  App.openAccountPages = async () => false;
  let error;
  App.reportError = (reason) => { error = reason.message; };
  App.toast = () => {};
  await App.actions.openAdminClub({ disabled: false });
  assert.equal(App.testLocation.hash, "#accountapprovals");
  assert.match(error, /could not be opened/i);
});

test("administrator navigation stays in the selected club workspace", () => {
  const App = browser();
  App.sampleMode = false;
  App.auth = { enabled: true, session: { id: "admin", is_admin: true, workspace: "breed", club_id: "breed-1" } };
  App.views.admin = () => ({ workspace: "breed", admin: true, html: "<h1>Breed club</h1>" });
  App.views.showadmin = () => ({ workspace: "show", html: "<h1>Host club</h1>" });
  App.views.me = () => ({ workspace: "member", html: "<h1>Member account</h1>" });
  let destination;
  App.go = (route) => { destination = route; };
  App.testLocation.hash = "#admin";
  App.render();
  assert.equal(destination, undefined);
  App.testLocation.hash = "#showadmin";
  App.render();
  assert.equal(destination, "accountapprovals");
  destination = undefined;
  App.testLocation.hash = "#me";
  App.render();
  assert.equal(destination, "accountapprovals");
});

test("club signup offers searchable host cards and already-listed breed clubs", async () => {
  const App = browser();
  App.auth = { enabled: true };
  App.ui.signupHostClubs = [{ id: "host-1", name: "Test Host Club", city: "Ogden", state: "UT" }];
  App.ui.nationalClubs = [{ id: "breed-1", name: "Test Breed Club", taken: true }];
  App.ui.unlistedBreedClubs = [{ id: "breed-2", name: "Unlisted Breed Club" }];
  let route;
  App.go = (value) => { route = value; };
  assert.match(App.views.choosehostclub().html, /Search host clubs/);
  assert.match(App.views.choosehostclub().html, /Test Host Club/);
  assert.match(App.views.choosehostclub().html, /My club isn't listed/);
  await App.actions.pickSignupHostClub({ dataset: { id: "host-1" } });
  assert.equal(route, "createaccount/show");
  assert.match(App.views.createaccount("show").html, /Test Host Club/);
  assert.match(App.views.chooseclub().html, /Test Breed Club/);
  assert.match(App.views.chooseclub().html, /Unlisted Breed Club/);
  await App.actions.pickSignupClub({ dataset: { id: "breed-2" } });
  assert.equal(route, "createaccount/breed");
  assert.match(App.views.createaccount("breed").html, /Unlisted Breed Club/);
  App.ui.verifyEmail = { email: "test@example.com", workspace: "show" };
  assert.match(App.views.checkemail().html, /select the verification link\. The link expires after 24 hours/);
});

test("the sample tour signs out the previous hub when another hub opens", () => {
  const App = browser();
  App.demoSessions = { breed: true };
  App.ui.signinVerification = { workspace: "member", memberId: "H1" };
  App.go = () => {};
  App.actions.completeDemoSignIn();
  assert.equal(App.demoSessions.member, true);
  assert.equal(App.demoSessions.breed, undefined);
  assert.equal(App.demoSessions.show, undefined);
});

test("Stripe sandbox checkout is shown only for test members and test breed clubs", () => {
  const App = browser();
  App.auth = { enabled: true, session: { workspace: "member", is_test: true, member_id: "H1" } };
  const form = App.simulatePaymentForm("Membership", "unknown", "Test Member");
  assert.match(form, /Pay with Stripe sandbox/);
  assert.doesNotMatch(form, /4242 4242/);
  App.auth.session = { workspace: "breed", is_test: true };
  assert.match(App.views.settings().html, /connectStripeSandbox/);
  App.auth.session.is_test = false;
  assert.doesNotMatch(App.views.settings().html, /connectStripeSandbox/);
});

test("host show history displays five past example summaries and prioritizes recorded registrations", () => {
  const App = browser(), db = App.db;
  for (const name of ["Great Lakes Rabbit & Cavy Club", "Golden Bear Rabbit Fanciers"]) {
    const club = db.showClubs.find((c) => c.name === name);
    App.ui.showClubId = club.id;
    const html = App.views.showhistory().html;
    const table = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)[1];
    assert.equal(new Set([...table.matchAll(/<tr><td[^>]*>([^<]+)/g)].map((match) => match[1])).size, 5);
    assert.doesNotMatch(table, /Not recorded/);
    assert.doesNotMatch(html, /2027|Dec \d+, 2026/);
  }
  const club = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  db.showCatalog.push({ id: "history-live", club: club.name, date: "2026-10-17" });
  db.registrations.push(
    { showClubId: club.id, catalogId: "history-live", status: "Submitted", householdId: "H1", exhibitorId: "H1-1", rabbits: [{ ear: "A" }, { ear: "B" }] },
    { showClubId: club.id, catalogId: "history-live", status: "Withdrawn", householdId: "H2", exhibitorId: "H2-1", rabbits: [{ ear: "C" }] },
  );
  const html = App.views.showhistory().html;
  assert.match(html, /data-sort-value="2026-10-17">Oct 17, 2026<\/td><td>MRBC<\/td><td class="num" data-sort-value="2">2<\/td><td class="num" data-sort-value="1">1<\/td><td class="num" data-sort-value="1">1<\/td><td>Not received/);
  assert.match(html, /Jul 11, 2026<\/td><td>RRCA<\/td>/);
  assert.match(html, /Jul 11, 2026<\/td><td>MRBC<\/td>/);
  assert.match(html, /data-sort-table="show-history-totals"/);
  assert.equal((html.match(/data-act="sortTable"/g) || []).length, 6);
  App.ui.historyRange = 3;
  const chart = App.views.showhistory().html.split('<div class="history-charts">')[1].split("</section>")[0];
  assert.match(chart, /Oct 17, 2026/);
  assert.doesNotMatch(chart, /Jul 11, 2026/);
  assert.match(App.views.showhistory().html, /Jul 11, 2026<\/td><td>MRBC/);
  App.ui.historyRange = 6;
  assert.match(App.views.showhistory().html.split('<div class="history-charts">')[1].split("</section>")[0], /Jul 11, 2026/);
  App.ui.historyRange = 12;
  assert.match(App.views.showhistory().html.split('<div class="history-charts">')[1].split("</section>")[0], /Mar 14, 2026/);
});

test("judging views and show sorting retain their requested controls", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  const contacts = App.views.hostcontacts("judges").html, history = App.views.judgehistory().html;
  assert.match(contacts, /Taylor Whitfield/);
  assert.match(contacts, /data-act="openJudgeEmail"/);
  assert.match(contacts, /data-sort-table="host-judges"/);
  assert.equal((contacts.match(/data-act="sortTable"/g) || []).length, 5);
  assert.doesNotMatch(App.views.hostcontacts("officers").html, /data-sort-table="host-judges"/);
  assert.doesNotMatch(contacts, /judge-chart|Judging assignments/);
  assert.match(contacts, /Record verification/);
  assert.match(history, /Completed assignments/);
  assert.doesNotMatch(history, /Host club:|Great Lakes Rabbit/);
  App.render = () => {};
  App.audit = () => {};
  const judge = club.judges[0];
  App.actions.simulateJudgeVerification({ dataset: { id: judge.id } });
  assert.equal(judge.demoEmailVerified, true);
  assert.match(App.views.hostcontacts("judges").html, /Verification entry saved/);
  App.ui.showHistoryOpen = true;
  const dashboard = App.views.showadmin().html;
  assert.equal((dashboard.match(/data-act="sortShows" data-key="date"/g) || []).length, 2);
  assert.doesNotMatch(dashboard, /Sort by|id="history-sort"/);
  assert.match(dashboard, /<details class="card"[^>]*open/);
});

test("membership column sorting keeps filtered rows and sorts names, dates, and amounts", () => {
  const App = browser();
  const headings = Array.from({ length: 3 }, () => ({
    sort: "", querySelector: () => ({}), setAttribute(name, value) { if (name === "aria-sort") this.sort = value; },
  }));
  const row = (name, date, amount) => ({ cells: [
    { dataset: {}, textContent: name }, { dataset: { sortValue: date }, textContent: "" },
    { dataset: { sortValue: String(amount) }, textContent: "" },
  ], style: { display: name === "Zoe" ? "none" : "" } });
  const body = { rows: [row("Zoe", "2026-02-01", 2), row("Amy", "2025-12-01", 10), row("Ben", "", 4)],
    appendChild(item) { this.rows.splice(this.rows.indexOf(item), 1); this.rows.push(item); } };
  const table = { dataset: { sortTable: "test-members" }, tHead: { rows: [{ cells: headings }] }, tBodies: [body] };
  const click = (index, type = "text") => App.actions.sortTable({ dataset: { index: String(index), type }, closest: () => table });
  const names = () => body.rows.map((r) => r.cells[0].textContent);
  click(0);
  assert.deepEqual(names(), ["Amy", "Ben", "Zoe"]);
  assert.equal(headings[0].sort, "ascending");
  assert.equal(body.rows[2].style.display, "none");
  click(0);
  assert.deepEqual(names(), ["Zoe", "Ben", "Amy"]);
  assert.equal(headings[0].sort, "descending");
  click(1);
  assert.deepEqual(names(), ["Amy", "Zoe", "Ben"]);
  click(1);
  assert.deepEqual(names(), ["Zoe", "Amy", "Ben"]);
  click(2, "number");
  assert.deepEqual(names(), ["Zoe", "Ben", "Amy"]);
  App.applyTableSort(table);
  assert.deepEqual(names(), ["Zoe", "Ben", "Amy"]);
  const hostMembers = App.views.showmembers().html;
  assert.equal((hostMembers.match(/data-act="sortTable"/g) || []).length, 5);
  assert.match(App.views.members().html, /data-sort-table="breed-members"/);
  assert.match(App.views.memberships().html, /data-sort-table="my-memberships"/);
  assert.match(App.views.showapplications().html, /data-sort-table="host-applications"/);
  const history = App.views.sanctionhistory().html;
  assert.match(history, /data-sort-table="sanction-history"/);
  assert.equal((history.match(/data-act="sortTable"/g) || []).length, 7);
  assert.match(history, /data-sort-value="\d{4}-\d{2}-\d{2}">[A-Za-z]+ \d{1,2}, \d{4}/);
});

test("show sorting by entries counts rabbit-show entries, not registration forms", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  const [first, second] = App.db.showCatalog.filter((e) => e.club === club.name);
  App.db.registrations = App.db.registrations.filter((r) => r.showClubId !== club.id);
  App.db.registrations.push(
    { showClubId: club.id, catalogId: first.id, status: "Pending review", rabbits: [{ shows: [first.shows[0].arba, first.shows[1].arba] }, { shows: [first.shows[0].arba] }] },
    { showClubId: club.id, catalogId: second.id, status: "Pending review", rabbits: [{ shows: [second.shows[0].arba] }] },
    { showClubId: club.id, catalogId: second.id, status: "Pending review", rabbits: [{ shows: [second.shows[0].arba] }] },
  );
  App.ui.showSort = "entries";
  App.ui.showSortDirection = "desc";
  const html = App.views.showadmin().html;
  assert.ok(html.indexOf("Coldwater, MI") < html.indexOf("Kalamazoo, MI"));
  assert.match(html, /GLY9102[\s\S]*?<\/td><td>3<\/td>/);
  App.render = () => {};
  App.actions.sortShows({ dataset: { key: "entries" } });
  assert.equal(App.ui.showSortDirection, "asc");
  App.actions.sortShows({ dataset: { key: "entries" } });
  assert.equal(App.ui.showSortDirection, "desc");
  App.actions.sortShows({ dataset: { key: "location" } });
  assert.equal(App.ui.showSortDirection, "asc");
});

test("renewal and judge group drafts preserve scope, message and private recipients", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  const links = [];
  App.testDocument.createElement = () => ({ click() { links.push(this.href); }, remove() {} });
  App.testDocument.body.appendChild = () => {};
  const memberDialog = App.$("#membership-email-dialog");
  memberDialog.showModal = () => {};
  memberDialog.close = () => {};
  const memberForm = App.$("#membership-email-form");
  memberForm.elements = { subject: { value: "Renew" }, body: { value: "Please renew" } };
  App.actions.openMembershipReminder({ dataset: { scope: "host" } });
  App.actions.sendAllMembershipReminders();
  const memberDraft = require("../js/email.js").emailDraft(links[0]);
  assert.equal(memberDraft.to, club.members[0].email);
  assert.equal(memberDraft.bcc, club.members.slice(1).map((m) => m.email).join(","));
  assert.equal(memberDraft.body, "Please renew");
  const judgeDialog = App.$("#judge-email-dialog");
  judgeDialog.showModal = () => {};
  judgeDialog.close = () => {};
  const judgeForm = App.$("#judge-email-form");
  judgeForm.elements = { show: { value: "" }, date: { value: "" }, subject: { value: "" }, body: { value: "" } };
  App.actions.openJudgeEmail();
  judgeForm.elements.show.value = "Spring Show";
  judgeForm.elements.date.value = "2027-03-01";
  App.actions.sendJudgeEmail(judgeForm);
  const judgeDraft = require("../js/email.js").emailDraft(links[1]);
  assert.equal(judgeDraft.to, club.judges[0].email);
  assert.equal(judgeDraft.bcc, club.judges.slice(1).map((j) => j.email).join(","));
  assert.match(judgeDraft.body, /Spring Show/);
  assert.match(judgeDraft.body, /Mar 1, 2027/);
  club.judges[1].email = "";
  App.actions.sendJudgeEmail(judgeForm);
  assert.equal(links.length, 2);
  assert.match(App.$("#toast").textContent, /invalid email/);
});

test("breed email all opens a draft directly for active members without a modal", () => {
  const App = browser(), drafts = [];
  App.db.households = [
    { active: true, email: "first@example.com" },
    { active: true, email: "second@example.com" },
    { active: true, email: "second@example.com" },
    { active: false, email: "inactive@example.com" },
  ];
  App.openEmailDraft = (href) => drafts.push(require("../js/email.js").emailDraft(href));
  App.$("#membership-email-dialog").showModal = () => { throw new Error("Unexpected modal"); };
  assert.match(App.views.comms().html, /data-act="emailAllBreedMembers"/);
  App.actions.emailAllBreedMembers();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].to, "first@example.com");
  assert.equal(drafts[0].bcc, "second@example.com");
  assert.match(drafts[0].subject, /Message from/);
  App.db.households[1].email = "invalid";
  let message = "";
  App.toast = (text) => { message = text; };
  App.actions.emailAllBreedMembers();
  assert.equal(drafts.length, 1);
  assert.match(message, /invalid email/i);
});

test("a simulated exhibitor payment appears in the host entry and totals", () => {
  const App = browser(), row = App.db.registrations.find((r) => r.householdId === "H1" && r.showClubId === App.db.showClubs.find((c) => c.name === "Golden Bear Rabbit Fanciers").id);
  App.ui.showClubId = row.showClubId;
  assert.match(App.views.registershows().html, /Record card payment/);
  App.render = () => {};
  App.actions.simulateStripeEntryPayment({ dataset: { id: row.id } });
  const host = App.views.showentries().html;
  assert.match(host, /Payment entry saved/);
  assert.match(App.views.registershows().html, /Payment entry saved/);
});

test("payment forms prefill names and fixed example card fields", () => {
  const App = browser();
  for (const kind of ["Membership", "Sanction", "Entry"]) {
    const form = App.simulatePaymentForm(kind, "example", "Jamie Sample");
    assert.match(form, /name="beneficiary"[^>]*value="Jamie Sample"/);
    assert.match(form, /name="payer"[^>]*value="[^"]+"/);
    assert.match(form, /value="4242 4242 4242 4242" readonly/);
    assert.match(form, /value="12\/34" readonly/);
    assert.match(form, /value="123" readonly/);
    assert.match(form, kind === "Entry" ? /simulateStripeEntryPayment\(this\)/ : /simulateCardPayment\(this\)/);
  }
});

test("Great Lakes exhibitor entries provide searchable demo rows", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  const html = App.views.showentries().html;
  assert.match(html, /Ellis Hartwell/);
  assert.match(html, /Tess Calder/);
  assert.match(html, /Nora Quill/);
  assert.match(html, /Gideon Marsh/);
  assert.match(html, /App\.filterHostEntries\(this\.value\)/);
  const rows = ["Ellis Hartwell GL-DEMO-1 Pending review", "Tess Calder GL-DEMO-2 Reviewed", "Nora Quill GL-DEMO-3 Needs correction"].map((search) => ({ dataset: { search }, hidden: false }));
  App.$$ = (selector) => selector === "#host-entry-rows > details" ? rows : [];
  App.filterHostEntries("tess");
  assert.deepEqual(rows.map((row) => row.hidden), [true, false, true]);
  App.filterHostEntries("GL-DEMO-3");
  assert.deepEqual(rows.map((row) => row.hidden), [true, true, false]);
  App.filterHostEntries("needs correction");
  assert.deepEqual(rows.map((row) => row.hidden), [true, true, false]);
});

test("host entries group each exhibitor's registrations and exclude withdrawals from totals", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = club.id;
  const first = App.db.registrations.find((r) => r.showClubId === club.id);
  App.db.registrations.push({ ...structuredClone(first), id: "ANOTHER-ENTRY", entryPayment: { amount: 3, date: B.TODAY, method: "Cash", ref: "DEMO" } });
  App.db.registrations.push({ ...structuredClone(first), id: "WITHDRAWN-ENTRY", status: "Withdrawn" });
  const html = App.views.showentries().html;
  assert.equal((html.match(new RegExp(`<strong>${first.exhibitor}</strong>`, "g")) || []).length, 1);
  assert.match(html, new RegExp(`<strong>${first.exhibitor}</strong><span>2 rabbit-show entries</span><span>Entry total \\$8\\.00</span><span>Due \\$5\\.00`));
  assert.match(html, /ANOTHER-ENTRY/);
  assert.match(html, /WITHDRAWN-ENTRY/);
  assert.match(html, /Record received payment/);
  assert.match(html, /Save review/);
});

test("member pages do not show other households, and club reviews never include another club's applicant", () => {
  const App = browser(), db = App.db, c = db.showClubs[0];
  const host = B.submitMembership(db, { ...application(db, c.id), email: "host-only@example.com" }, B.TODAY);
  const breed = B.submitMembership(db, { ...application(db), email: "breed-only@example.com" }, B.TODAY);
  assert.ok(!App.views.reviewapplications().html.includes(host.email));
  assert.ok(App.views.reviewapplications().html.includes(breed.email));
  App.ui.showClubId = c.id;
  assert.ok(App.views.showapplications().html.includes(host.email));
  assert.ok(!App.views.showapplications().html.includes(breed.email));
  assert.ok(!App.views.memberships().html.includes("casey@example.com"));
  assert.ok(!App.views.points().html.includes("Ellis Hartwell"));
  assert.ok(App.views.clubpoints().html.includes("Ellis Hartwell"));
  assert.ok(App.views.mysanctions().html.includes("RHYOA0951"));
  assert.ok(!App.views.home().html.includes("Gideon Marsh"));
});

test("breed host filter scopes reports, sanction history and bulk reminders", () => {
  const App = browser(), db = App.db;
  const club = "Great Lakes Rabbit & Cavy Club";
  const selected = db.events.find((e) => e.club === club);
  const other = db.events.find((e) => e.club === "Golden Bear Rabbit Fanciers");
  App.ui.breedHostClub = club;
  for (const tab of ["waiting", "upcoming", "processed", "all"]) {
    App.ui.sTab = tab;
    const html = App.views.sanctions().html;
    const rows = html.split("<tbody")[1].split("</tbody>")[0];
    assert.doesNotMatch(rows, /Golden Bear Rabbit Fanciers/);
    if (tab === "waiting" || tab === "all") assert.match(rows, /Great Lakes Rabbit &amp; Cavy Club/);
  }
  const history = App.views.sanctionhistory().html.split("<tbody")[1].split("</tbody>")[0];
  assert.match(history, /Great Lakes Rabbit &amp; Cavy Club/);
  assert.doesNotMatch(history, /Golden Bear Rabbit Fanciers/);
  const selectedBefore = selected.reminders.length, otherBefore = other.reminders.length;
  selected.secEmail = "secretary@example.com";
  const drafts = [];
  App.openEmailDraft = (href) => drafts.push(require("../js/email.js").emailDraft(href));
  App.render = () => {};
  App.actions.nudgeAll();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].to, selected.secEmail);
  assert.match(drafts[0].subject, /Great Lakes Rabbit & Cavy Club/);
  assert.equal(selected.reminders.length, selectedBefore);
  assert.equal(other.reminders.length, otherBefore);
  App.ui.breedHostClub = "";
  const all = App.views.sanctionhistory().html.split("<tbody")[1].split("</tbody>")[0];
  assert.match(all, /Great Lakes Rabbit &amp; Cavy Club/);
  assert.match(all, /Golden Bear Rabbit Fanciers/);
});

test("bulk report reminders open personalized drafts one at a time", () => {
  const App = browser(), first = App.db.events.find((e) => e.status === "sanctioned" && e.report === "pending" && !B.reportReceived(e) && App.days(e.date, App.today()) > 30);
  first.secEmail = "first@example.com";
  const second = { ...structuredClone(first), id: "REMINDER-SECOND", secEmail: "second@example.com", secretary: "Second Secretary" };
  App.db.events = [first, second];
  const drafts = [];
  App.openEmailDraft = (href) => drafts.push(require("../js/email.js").emailDraft(href));
  App.render = () => {};
  App.actions.nudgeAll();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].to, "first@example.com");
  assert.equal(App.ui.reportReminderQueue.length, 1);
  App.actions.nextReportReminder();
  assert.equal(drafts[1].to, "second@example.com");
  assert.match(drafts[1].body, /Hi Second/);
  assert.equal(App.ui.reportReminderQueue.length, 0);
});

test("manual paid sanction opens a confirmation draft and rejects missing recipients", () => {
  const App = browser(), drafts = [];
  App.openEmailDraft = (href) => drafts.push(require("../js/email.js").emailDraft(href));
  App.render = () => {};
  App.go = () => {};
  App.save = () => {};
  App.ui.ms = { reportId: null, source: "Mail", receivedOn: App.today(), requestedBy: "Requester", requesterEmail: "copy@example.com",
    club: "Test Club", city: "Test", state: "OH", date: "2027-05-01", secretary: "Test Secretary", secEmail: "",
    shows: [{ name: "Open A", type: "Open", arba: "ZZZ7777" }], payStatus: "received", method: "Cash", ref: "", paidOn: App.today(), sendEmail: true, note: "", errors: [] };
  const count = App.db.events.length;
  App.actions.saveManual();
  assert.equal(App.db.events.length, count);
  assert.match(App.ui.ms.errors.join(" "), /invalid email/);
  App.ui.ms.secEmail = "secretary@example.com";
  App.actions.saveManual();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].to, "secretary@example.com");
  assert.equal(drafts[0].cc, "copy@example.com");
  assert.match(drafts[0].body, /ZZZ7777/);
  assert.ok(!App.db.audit.some((entry) => entry.action === "Confirmation emailed"));
});

test("published events appear before entries open and prefill breed sanction requests", () => {
  const App = browser(), club = App.db.showClubs[0];
  const event = { id: "CAT-LINKED", club: club.name, showClubId: club.id, entriesOpen: false, date: "2027-05-01",
    city: "Columbus", state: "OH", secretary: "Taylor Sample", secEmail: "taylor@example.com",
    shows: [{ name: "A", type: "Open", arba: "ZZZ7711" }, { name: "B", type: "Youth", arba: "ZZZ7712" }, { name: "C", type: "Open", arba: "ZZZ7713" }] };
  App.db.showCatalog.push(event);
  App.go = () => {};
  App.render = () => {};
  App.save = () => {};

  const sanctionsPage = App.views.sanctions().html;
  assert.match(sanctionsPage, /<option value="CAT-LINKED">/);
  assert.ok(sanctionsPage.indexOf("Reports waiting") < sanctionsPage.indexOf("Published host events"));
  assert.doesNotMatch(sanctionsPage, /data-act="manualForPublishedShow"/);
  assert.match(App.entryShowList(), /Entries not open/);
  assert.match(App.entryShowList(), /ZZZ7711/);
  assert.ok(!B.openEntryEvents(App.db, App.today()).some((show) => show.id === event.id));
  App.actions.manualForPublishedShow(event.id);
  assert.equal(App.ui.ms.catalogId, event.id);
  assert.equal(App.ui.ms.secretary, event.secretary);
  assert.equal(App.ui.ms.secEmail, event.secEmail);
  assert.match(App.views.newsanction().html, /Date Paid \/ Mailed/);
  App.ui.ms.shows.splice(1, 1);
  Object.assign(App.ui.ms, { requestedBy: "Jordan Avery", requesterEmail: App.household("H1").email, payStatus: "not received yet", method: "Card (demo)" });
  App.actions.saveManual();
  const request = App.db.events.find((row) => row.catalogId === event.id);
  assert.deepEqual(Array.from(request.shows, (show) => show.name), ["A", "C"]);
  assert.equal(request.city, event.city);
  assert.equal(request.paymentMethod, "Card (demo)");
  assert.match(App.views.mysanctions().html, /Record card payment/);
  assert.match(App.views.requests().html, /Card payment/);
  assert.doesNotMatch(App.views.requests().html, /Stripe is not connected/);

  App.actions.manualForPublishedShow(event.id);
  App.ui.ms.payStatus = "not received yet";
  App.actions.saveManual();
  assert.match(App.ui.ms.errors.join(" "), /already requested/);
});

test("sanction recipient choices stay on the page and require a valid beneficiary", () => {
  const App = browser();
  App.render = () => {};
  let html = App.views.host().html;
  assert.match(html, /name="rq-recipient" value="self"/);
  assert.match(html, /name="rq-recipient" value="other"/);
  assert.match(App.stepChecks["rq-recipient"](), /Choose Me or Another individual/);
  App.actions.chooseSanctionRecipient("self");
  assert.equal(App.ui.rq.beneficiary, App.household(App.memberId()).people[0].name);
  assert.equal(App.stepChecks["rq-recipient"](), "");
  App.actions.chooseSanctionRecipient("other");
  html = App.views.host().html;
  assert.match(html, /Who is this sanction payment for/);
  assert.match(App.stepChecks["rq-recipient"](), /Enter who/);
  App.ui.rq.beneficiary = "Jamie Example";
  App.ui.rq.recipientName = "Jamie Example";
  assert.equal(App.stepChecks["rq-recipient"](), "");
  App.actions.chooseSanctionRecipient("self");
  App.actions.chooseSanctionRecipient("other");
  assert.equal(App.ui.rq.beneficiary, "Jamie Example");
});

test("member sanction search distinguishes events and rejects changed published details", () => {
  const App = browser(), club = App.db.showClubs[0];
  const event = { id: "CAT-SEARCH-1", club: club.name, showClubId: club.id, date: "2027-06-01", city: "Dayton", state: "OH",
    secretary: "Taylor Sample", secEmail: "taylor@example.com", shows: [{ name: "A", type: "Open", arba: "ZZZ7721" }] };
  const other = { ...event, id: "CAT-SEARCH-2", date: "2027-07-01", city: "Toledo", shows: [{ name: "B", type: "Youth", arba: "ZZZ7722" }] };
  App.db.showCatalog.push(event, other);
  App.views.host();
  App.showFill(club.name);
  assert.match(App.$("#showfill").innerHTML, /CAT-SEARCH-1/);
  assert.match(App.$("#showfill").innerHTML, /CAT-SEARCH-2/);
  App.actions.chooseSanctionShow({ dataset: { id: other.id } });
  assert.equal(App.ui.rq.date, other.date);
  assert.equal(App.ui.rq.city, other.city);
  assert.equal(App.ui.rq.state, other.state);
  assert.equal(App.ui.rq.secretary, other.secretary);
  assert.equal(App.ui.rq.secEmail, other.secEmail);
  assert.equal(App.ui.rq.shows[0].arba, "ZZZ7722");
  assert.equal(App.ui.rq.shows[0].type, "Youth");
  App.guardSteps = () => true;
  let message = "";
  App.toast = (text) => { message = text; };
  other.city = "Cleveland";
  const before = App.db.events.length;
  App.actions.sendRequest();
  assert.equal(App.db.events.length, before);
  assert.match(message, /published event changed/i);
  other.city = "Toledo";
  App.ui.rq.beneficiary = "Jordan Avery";
  App.go = () => {};
  App.actions.sendRequest();
  const request = App.db.events.find((row) => row.catalogId === other.id);
  assert.equal(request.city, other.city);
  assert.equal(request.secEmail, other.secEmail);
  assert.equal(request.shows[0].name, "B");
  assert.equal(request.shows[0].arba, "ZZZ7722");
});

test("breed card controls are simulated and payment does not approve the request", () => {
  const App = browser();
  const input = { ...application(App.db), payment: "Card (demo)" };
  const applicationRecord = B.submitMembership(App.db, input, App.today());
  assert.match(App.views.reviewapplications().html, /Record card payment/);
  B.simulateCardPayment(App.db, "Membership", applicationRecord.id, "Jordan Avery", input.people[0].name, App.today());
  assert.equal(applicationRecord.status, "Pending review");
  const row = App.views.reviewapplications().html.split("<tr").find((part) => part.includes(`data-id="${applicationRecord.id}"`));
  assert.doesNotMatch(row, /Record card payment/);
  assert.equal(App.db.payments.find((payment) => payment.applicationId === applicationRecord.id).method, "Card (demo)");
});

test("sanction approval opens a confirmation draft without recording it as sent", () => {
  const App = browser(), drafts = [];
  const event = { id: "REQUEST-1", club: "Test Club", date: "2027-05-01", secretary: "Test Secretary",
    secEmail: "secretary@example.com", requesterEmail: "copy@example.com",
    shows: [{ name: "Open A", arba: "ZZZ7777" }] };
  App.db.events.push(event);
  App.issue = () => [{ id: "SANCTION-1", number: App.db.club.prefix + "ZZZ7777" }];
  App.go = () => {};
  App.openEmailDraft = (href) => drafts.push(require("../js/email.js").emailDraft(href));
  App.actions.approve({ dataset: { id: event.id } });
  assert.equal(drafts[0].to, event.secEmail);
  assert.equal(drafts[0].cc, event.requesterEmail);
  assert.match(drafts[0].body, /ZZZ7777/);
  assert.ok(!App.db.audit.some((entry) => /confirmation.*(?:emailed|simulated)/i.test(entry.action)));
});

test("host corrections and breed delivery confirmations appear in both workspaces and audit", async () => {
  const App = browser(), event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  const club = App.db.showClubs.find((c) => c.name === event.club);
  App.ui.showClubId = club.id;
  App.ui.hostBreedClubId = "breed";
  App.workspace = "show";
  App.flushData = () => Promise.resolve();
  App.dataSaveFailed = () => false;
  App.render = () => {};
  const form = (source, status, note) => ({ dataset: { source, id: event.id }, elements: { status: { value: status }, note: { value: note } } });
  await App.actions.updateReportHandoff(form("host", "issue", "Please check delivery"));
  assert.match(App.views.showadmin().html, /Issue in sending/);
  assert.match(App.views.sanctions().html, /Handoff issue reported/);
  assert.match(App.db.audit[0].detail, /Please check delivery/);
  App.workspace = "breed";
  await App.actions.updateReportHandoff(form("breed", "received", "Delivery confirmed"));
  assert.match(App.views.showadmin().html, />Received/);
  assert.match(App.views.sanctions().html, /Delivery manually confirmed/);
  assert.equal(event.report, "pending");
  assert.match(App.db.audit[0].detail, /Delivery confirmed/);
});

test("breed-club show names and points refer to memberships and members", () => {
  const App = browser();
  assert.match(App.views.match().html, /Review show names/);
  assert.doesNotMatch(App.views.match().html, /does not import show reports or calculate points/);
  assert.doesNotMatch(App.views.match().html, /Match exhibitors to members/);
  assert.match(App.views.admin().html, /show names to review/);
  assert.match(App.views.m("H1").html, /Linked show names/);
  assert.match(App.views.clubpoints().html, /<th scope="col">Member<\/th>/);
  assert.match(App.views.pointentry().html, /<label>Member<select name="personId">/);
});

test("payment settings and demo payment options appear where applicable", () => {
  const App = browser(), db = App.db;
  assert.deepEqual(B.paymentMethods(db.club), ["PayPal", "Venmo", "Zelle", "Check"]);
  B.savePaymentSettings(db, { PayPal: "https://paypal.example/rrca", Venmo: "", Zelle: "pay@rrca.example", checkTo: "RRCA", mail: "PO Box 100, Logan, UT 84321" });
  assert.deepEqual(B.paymentMethods(db.club), ["PayPal", "Zelle", "Check"]);
  assert.throws(() => B.savePaymentSettings(db, { PayPal: "http://insecure.example", checkTo: "RRCA", mail: "PO Box 1" }), /HTTPS/);
  assert.deepEqual(B.payOptions(db.club), ["Card (demo)", "Check", "PayPal", "Zelle"]);
  assert.throws(() => B.savePaymentSettings(db, { Zelle: "not a contact", checkTo: "RRCA", mail: "PO Box 1" }), /Zelle/);
  assert.match(App.payInstructions("Zelle", "x"), /pay@rrca\.example/);
  assert.match(App.payInstructions("Venmo"), /isn't set up/);
  assert.match(App.payInstructions("Check"), /PO Box 100, Logan/);
  App.demoSessions.member = true;
  for (const route of ["#join/breed", "#host"]) {
    App.testLocation.hash = route;
    if (route === "#join/breed") { App.ui.join = App.newJoin("breed"); App.ui.join.recipientChoice = "self"; }
    App.render();
    assert.match(App.$("#app").innerHTML, /Card \(demo\)/, route);
    assert.match(App.$("#app").innerHTML, /Check/, route);
    assert.doesNotMatch(App.$("#app").innerHTML, /Pay with PayPal/, route);
    assert.doesNotMatch(App.$("#app").innerHTML, /Venmo/, route);
  }
  const fresh = B.buildSeed();
  assert.equal(B.submitMembership(fresh, { ...application(fresh), payment: "Zelle" }, B.TODAY).payment, "Zelle");
  assert.throws(() => B.submitMembership(fresh, { ...application(fresh), payment: "Bitcoin" }, B.TODAY), /payment preference|already/);
});

test("entry show names avoid repeated divisions while retaining needed divisions", () => {
  const App = browser(), event = App.db.showCatalog.find((e) => e.id === "CAT1");
  event.shows.push({ name: "C", type: "Open", arba: "ZOA0799" });
  const list = App.views.registershows().html, form = App.views.registershow(event.id).html;
  for (const html of [list, form]) {
    assert.match(html, /Open A(?! · Open)/);
    assert.match(html, /Youth A(?! · Youth)/);
    assert.match(html, /Full Arch Frenzy · Open/);
    assert.match(html, /C · Open/);
  }
});

test("memberships include linked host clubs without including other households", () => {
  const App = browser(), club = App.db.showClubs[0];
  const unlinked = App.db.showClubs.find((c) => c.name === "Sagebrush Valley Rabbit Club");
  const html = App.views.me().html;
  assert.doesNotMatch(html, /class="membership-summary"/);
  assert.match(html, /View memberships/);
  const memberships = App.views.memberships().html;
  assert.match(memberships, /Rhinelander Rabbit Club of America/);
  assert.match(memberships, /Great Lakes Rabbit &amp; Cavy Club<\/td><td>Host club<\/td><td>Current/);
  assert.match(memberships, /Golden Bear Rabbit Fanciers<\/td><td>Host club<\/td><td>Current/);
  assert.ok(!memberships.includes(`>${App.esc(unlinked.name)}</td><td>Host club`));

  const e = App.db.showCatalog[0];
  assert.match(html, new RegExp(`What I owe[\\s\\S]*${App.esc(e.club)}[\\s\\S]*Show entries`));
  assert.match(App.views.showentries().html, /host-exhibitor/);
  delete club.entryFee;
  assert.match(App.views.showentries().html, /Set an entry fee/);
});

test("host membership expiration and renewal use the linked club's records", () => {
  const App = browser(), club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  const member = club.members.find((m) => m.householdId === "H1");
  member.expires = "2026-10-31";
  let html = App.views.memberships().html;
  assert.match(html, /Great Lakes Rabbit &amp; Cavy Club<\/td><td>Host club<\/td><td>Expired/);
  assert.match(html, new RegExp(`data-act="startRenewal" data-club="${club.id}"`));
  club.members.push({ ...member, id: "another-member", expires: "2027-12-31" });
  html = App.views.memberships().html;
  assert.match(html, /Great Lakes Rabbit &amp; Cavy Club<\/td><td>Host club<\/td><td>Varies/);
  assert.doesNotMatch(html, new RegExp(`data-act="startRenewal" data-club="${club.id}"`));
});

test("member account header links to the existing overview", () => {
  const App = browser();
  App.demoSessions.member = true;
  App.testLocation.hash = "#memberships";
  App.render();
  assert.match(App.$("#hdr").innerHTML, /href="#me" data-go="me">My account/);
  App.go("me");
  assert.equal(App.testLocation.hash, "me");
  App.testLocation.hash = "#me";
  App.render();
  assert.match(App.$("#app").innerHTML, /Account contacts/);
});

test("member account contact updates preserve existing email-linked sanctions", () => {
  const App = browser(), household = App.household("H1");
  const request = App.db.events.find((event) => event.status === "requested" && !event.requesterHouseholdId);
  request.requesterEmail = household.email;
  App.demoSessions.member = true;
  App.testLocation.hash = "#me";
  App.actions.saveMemberAccount({ reportValidity: () => true, values: new Map([
    ["email", "updated@example.com"], ["phone", "202-555-0199"], ["address", "200 Sample Lane"], ["state", "UT"],
  ]) });
  assert.equal(household.email, "updated@example.com");
  assert.equal(household.phone, "202-555-0199");
  assert.equal(request.requesterHouseholdId, "H1");
  assert.ok(App.views.mysanctions().html.includes(request.club));
  assert.match(App.views.signin("member").html, /updated@example\.com/);
});

test("all portal routes render, links are wired, and host sanctions omit exhibitor payment status", () => {
  const App = browser();
  for (const route of ["welcome", "me", "memberships", "mysanctions", "points", "results", "clubpoints", "pointentry",
    "sanctionhistory", "showmembers", "hostcontacts", "judgehistory", "hostsettings", "showhistory", "registershows", "showentries"]) {
    assert.match(App.views[route]().html, /<h1>/, route);
  }
  const html = App.views.showadmin().html;
  assert.equal(App.views.clubpoints().admin, true);
  assert.equal(App.views.reviewapplications().admin, true);
  assert.ok(!html.includes("Breed club / payment"));
  assert.ok(!html.includes("Payment pending"));
  assert.ok(!html.includes("Paid, issued"));
  assert.doesNotMatch(App.views.welcome().html, /Join your club here/);
  const index = fs.readFileSync(require.resolve("../index.html"), "utf8");
  assert.match(index, /js\/portal\.js/);
});

test("encoded category links render the requested category through the real router", () => {
  const App = browser();
  App.demoSessions.member = true;
  for (const category of ["Quality Points", "Rabbit of the Year"]) {
    App.testLocation.hash = "#points/" + encodeURIComponent(category);
    App.render();
    assert.equal(App.ui.memberPoints.category, category);
    assert.match(App.$("#app").innerHTML, new RegExp(`<option value="${category}" selected>`));
  }
  App.testLocation.hash = "#points/%ZZ";
  App.render();
  assert.match(App.$("#app").innerHTML, /Invalid page address/);
});

test("demos have separate navigation and service pricing is hidden", () => {
  const App = browser(), welcome = App.views.welcome().html;
  for (const role of ["show", "breed", "member"]) {
    assert.match(welcome, new RegExp(`data-go="signin/${role}"`));
    assert.match(welcome, new RegExp(`presentation/index\\.html\\?workspace=${role}`));
  }
  assert.doesNotMatch(welcome, /data-go="pricing"/);
  assert.doesNotMatch(welcome, /exhibitors ranked|shows reported|reports waiting|See live standings/);
  App.demoSessions.show = true;
  App.testLocation.hash = "#showadmin";
  App.render();
  assert.match(App.$("#workspace-switcher").innerHTML, /Choose a workspace/);
  assert.doesNotMatch(App.$("#workspace-switcher").innerHTML, /signin\/|pricing/i);
  assert.doesNotMatch(App.$("#hdr").innerHTML, /Shows &amp; sanctions|Shows & sanctions/);
  assert.match(App.$("#host-navigation").innerHTML, /Shows & sanctions/);
  assert.match(App.$("#host-navigation").innerHTML, /Entries/);
  App.demoSessions.member = true;
  App.testLocation.hash = "#me";
  App.render();
  assert.equal(App.$("#host-navigation").innerHTML, "");
  App.testLocation.hash = "#pricing";
  App.render();
  assert.equal(App.testLocation.hash, "welcome");
});

test("score entry saves reviewed points and retains older unreviewed records until reviewed", () => {
  const App = browser(), db = App.db;
  const legacy = B.savePointEntry(db, points(db, { ear: "LEGACY-1", status: "Draft" }));
  assert.match(App.views.clubpoints().html, /Needs review \(not included\)/);
  assert.doesNotMatch(App.views.points().html, /LEGACY-1/);
  assert.doesNotMatch(App.views.pointentry(legacy.id).html, /Draft|name="status"/);
  assert.equal(db.pointEntries.find((r) => r.id === legacy.id).status, "Draft");
  const form = { dataset: { id: legacy.id }, values: Object.entries(points(db, { ear: "LEGACY-1", status: "Draft" })) };
  App.actions.savePoints(form);
  assert.equal(db.pointEntries.find((r) => r.id === legacy.id).status, "Reviewed");
  assert.ok(B.pointsLedger(db).some((r) => r.id === legacy.id));
});

test("entry details include compact rabbit summaries as well as the desktop table", () => {
  const App = browser(), registration = App.db.registrations[0];
  App.ui.showClubId = registration.showClubId;
  const html = App.views.showentries().html;
  assert.match(html, /class="entry-rabbit-cards"/);
  assert.ok(html.includes(`Ear # ${registration.rabbits[0].ear}`));
  assert.ok(html.includes(registration.rabbits[0].breed));
  assert.match(html, /<th>Shows entered<\/th>/);
  assert.match(html, /Save review/);
});

test("demo disclaimers are absent from workspace pages and help", () => {
  const App = browser();
  const index = fs.readFileSync(require.resolve("../index.html"), "utf8");
  assert.doesNotMatch(index, /demo-bar|DEMO|demo-reminder/);
  for (const route of ["welcome", "signin", "showadmin", "showentries", "registershows", "memberships", "reviewapplications", "host", "join", "admin", "match", "points"]) {
    assert.doesNotMatch(App.views[route]().html, /no real (?:payment|money)|no email (?:was )?sent|not secure|fictional demo password|preview does not authenticate|demo does not import/i, route);
  }
});

test("each available page keeps instructions in a help dialog, not on the page", () => {
  const App = browser();
  App.demoSessions = { show: true, breed: true, member: true, memberId: "H1" };
  const openShow = B.openEntryEvents(App.db, B.TODAY)[0];
  assert.ok(openShow);
  const accountPages = ["createaccount", "checkemail", "resetpassword", "adminsignin", "createadmin", "accountapprovals", "changepassword", "showoutcomes", "unlistedoutcomes", "chooseclub", "choosehostclub", "requestunlistedclub", "clubaccess", "showreports", "myresults", "hostbreedclubs", "hostclubs", "clubs"];
  for (const name of Object.keys(App.views).filter((route) => !["pricing", "welcome", ...accountPages].includes(route))) {
    const arg = name === "m" ? "/H1" : name === "registershow" ? "/" + openShow.id : "";
    App.testLocation.hash = "#" + name + arg;
    App.render();
    const page = App.$("#app").innerHTML;
    assert.match(page, /class="help-btn"/, name);
    assert.doesNotMatch(page, /demo-instruction|demo-guide/, name);
    assert.ok(App.ui.help.title && App.ui.help.notes.length, name);
  }
  App.testLocation.hash = "#showmembers";
  App.render();
  assert.match(App.ui.help.notes.join(" "), /Search your club&#39;s members, or open Review applications/);
  App.testLocation.hash = "#pointentry/missing";
  App.render();
  assert.doesNotMatch(App.$("#app").innerHTML, /class="help-btn"/);
});

test("member club picker filters club types and offers the appropriate membership actions", () => {
  const App = browser();
  App.db.hostClubs = [
    { id: "h", name: "CLAY COUNTY FAIR", city: "SPENCER", state: "IA", onHub: false },
    { id: "listed-host", name: "Hub Host", city: "OMAHA", state: "NE", onHub: true },
    { id: "texas-host", name: "ALAMO AREA RABBIT CLUB", state: "TX", onHub: false },
  ];
  App.db.showClubs = [{ id: "host", name: "Hub Host", secretary: "Host Secretary", email: "host@example.com", members: [] }];
  App.db.nationalClubs = [
    { id: "n", name: "American Lop Club", taken: true },
    { id: "outside", name: "Outside Breed Club", website: "https://example.com/join", email: "breed@example.com" },
    { id: "email", name: "Email Breed Club", email: "contact@example.com" },
  ];
  App.db.specialtyClubs = [
    { id: "s", name: "OHIO CHECKERED GIANT RABBIT CLUB", city: "WILLIAMSBURG", state: "OH" },
    { id: "texas", name: "TEXAS CALIFORNIAN RABBIT SPECIALTY CLUB", city: "SMITHVILLE", state: "TX" },
    { id: "wisconsin", name: "WISCONSIN SATIN BREEDERS ASSOCIATION", state: "WI" },
  ];
  App.db.breedClubs = [
    { id: "breed", name: "American Lop Club" },
    { id: "specialty", name: "OHIO CHECKERED GIANT RABBIT CLUB", secretary: { name: "Breed Secretary", email: "secretary@example.com" } },
    { id: "other", name: "Unlisted Hub Breed Club", secretary: {} },
  ];
  let html = App.views.clubs().html;
  assert.match(html, /name="join-type" value="breed" checked/);
  assert.match(html, /name="join-type" value="host"/);
  assert.match(html, /American Lop Club/);
  assert.doesNotMatch(html, /CLAY COUNTY FAIR/);

  App.ui.joinType = "breed";
  html = App.views.clubs().html;
  assert.match(html, /data-kind="breed" data-id="breed"/);
  assert.match(html, /data-kind="breed" data-id="specialty"/);
  assert.match(html, /data-kind="breed" data-id="other"/);
  assert.match(html, /href="https:\/\/example.com\/join"[^>]*>Join on website/);
  assert.match(html, /href="mailto:contact@example.com">Email club/);
  assert.match(html, /Williamsburg, OH/);
  assert.match(html, /Breed Secretary/);
  assert.match(html, /secretary@example.com/);
  assert.match(html, /href="https:\/\/texascals\.org\/membership\/"[^>]*>Join on website/);
  assert.match(html, /mailto:wcwright108@gmail\.com/);
  assert.match(html, /href="mailto:pjholmes930@gmail\.com">Email club/);
  assert.doesNotMatch(html, /CLAY COUNTY FAIR/);
  assert.doesNotMatch(html, /On Club Hub/);

  App.ui.joinType = "host";
  html = App.views.clubs().html;
  assert.match(html, /Spencer, IA/);
  assert.match(html, /data-kind="host" data-id="host"/);
  assert.match(html, /Host Secretary/);
  assert.match(html, /host@example.com/);
  assert.match(html, /href="mailto:aarc\.secretary@yahoo\.com">Email club/);
  assert.doesNotMatch(html, /American Lop Club/);
  assert.doesNotMatch(html, /On Club Hub/);
  assert.doesNotMatch(App.views.hostclubs().html, /OHIO CHECKERED/);
  assert.match(App.views.hostbreedclubs().html, /OHIO CHECKERED GIANT RABBIT CLUB/);
});

test("clubs default to breed on entry but preserve the host renewal context", () => {
  const App = browser();
  App.db.hostClubs = [];
  App.ui.joinType = "host";
  App.testLocation.hash = "#clubs";
  App.testWindowEvents.hashchange();
  assert.equal(App.ui.joinType, "breed");

  App.testLocation.hash = "#join/host";
  App.promptJoin("host");
  App.testLocation.hash = "#clubs";
  App.testWindowEvents.hashchange();
  assert.equal(App.ui.joinType, "host");

  App.testWindowEvents.hashchange();
  assert.equal(App.ui.joinType, "breed");
});

test("member header does not link a selected club to the RRCA website", () => {
  const App = browser();
  App.db.hostClubs = [];
  App.demoSessions.member = true;
  App.testLocation.hash = "#clubs";
  App.render();
  assert.match(App.$("#hdr").innerHTML, /MemberClubHub/);
  assert.doesNotMatch(App.$("#hdr").innerHTML, /rhinelanderrabbits\.com|class="logo"/);
});

test("breed header uses the current club website or no link", () => {
  const App = browser();
  App.sampleMode = false;
  App.demoSessions.breed = true;
  App.testLocation.hash = "#admin";
  App.db.club.name = "Example Breed Club";
  App.db.club.website = "https://breed.example";
  App.render();
  assert.match(App.$("#hdr").innerHTML, /href="https:\/\/breed\.example"/);
  assert.doesNotMatch(App.$("#hdr").innerHTML, /rhinelanderrabbits\.com/);
  for (const website of ["", "javascript:alert(1)"]) {
    App.db.club.website = website;
    App.render();
    assert.doesNotMatch(App.$("#hdr").innerHTML, /class="logo" href=/);
  }
});

test("other breed clubs do not display RRCA-specific page text or reminder emails", () => {
  const App = browser();
  App.sampleMode = false;
  App.db.club.name = "Example Breed Club";
  App.db.club.abbr = "EBC";
  App.db.club.checkTo = "Example Breed Club";
  const events = App.db.events;
  App.db.events = [];
  for (const html of [App.views.home().html, App.views.breeders().html, App.views.settings().html]) {
    assert.doesNotMatch(html, /RRCA|Rhinelander|rhinelanderrabbits\.com/);
  }
  App.db.events = events;
  const event = App.db.events.find((e) => e.status === "sanctioned" && e.report === "pending" && !B.reportReceived(e));
  event.secEmail = "secretary@example.com";
  let draft;
  App.openEmailDraft = (href) => { draft = require("../js/email.js").emailDraft(href); };
  App.actions.nudge({ dataset: { id: event.id } });
  assert.doesNotMatch(draft.body, /Rhinelander|within 30 days/);
  App.db.club.name = "Rhinelander Rabbit Club of America";
  assert.match(App.views.settings().html, /RRCA Constitution/);
  App.actions.nudge({ dataset: { id: event.id } });
  assert.match(draft.body, /Rhinelanders|within 30 days/);
});
