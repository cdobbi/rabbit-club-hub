const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const samples = require("./fixtures/samples.js");
const B = require("../js/data.js");

function browser(sampleMode = true, hostname = "127.0.0.1", protocol = "http:") {
  const isolated = sampleMode || ((protocol === "http:" || protocol === "https:") && !["localhost", "127.0.0.1"].includes(hostname));
  const elements = new Map();
  const element = (selector) => {
    if (!elements.has(selector)) elements.set(selector, { innerHTML: "", dataset: {}, style: {}, classList: { remove() {}, toggle() {} }, reportValidity: () => true, showModal() {}, close() {}, click() {}, querySelectorAll: () => [], insertAdjacentHTML() {} });
    return elements.get(selector);
  };
  const saved = new Map([["bch-empty-v1", JSON.stringify({ working: "untouched" })]]);
  const sessionSaved = new Map();
  const listeners = {};
  let fetches = 0;
  const context = {
    BCH: Object.assign({}, B, samples),
    URLSearchParams,
    MutationObserver: class { observe() {} },
    location: { search: sampleMode ? "?sample=1" : "", protocol, hostname, hash: "#welcome" },
    localStorage: { getItem: (key) => isolated && key === "bch-empty-v1" ? assert.fail("read working key") : saved.get(key), setItem: (key, value) => saved.set(key, value) },
    sessionStorage: { getItem: (key) => sessionSaved.get(key), setItem: (key, value) => sessionSaved.set(key, value) },
    document: { querySelector: element, getElementById: (id) => element("#" + id), querySelectorAll: () => [], addEventListener() {}, body: { dataset: {} } },
    scrollTo() {},
    setTimeout(callback, delay) { if (delay === 5000) context.finishTransfer = callback; },
    clearTimeout() {},
    setInterval() {},
    addEventListener(name, callback) { listeners[name] = callback; },
    fetch: () => { fetches++; throw new Error("Data service unavailable"); },
  };
  context.window = context;
  vm.createContext(context);
  for (const file of ["core", "public", "storage"]) vm.runInContext(fs.readFileSync(require.resolve("../js/" + file + ".js"), "utf8"), context);
  context.App.views.welcome = () => ({ workspace: "entry", html: "Sample welcome" });
  return { context, element, saved, sessionSaved, listeners, fetches: () => fetches };
}

test("intro enables the home backdrop even in sample mode", () => {
  const { context } = browser();
  const calls = [];
  context.App.views.opening = () => ({ workspace: "entry", signin: true, html: "" });
  context.App.syncBackdrop = (on, home) => calls.push([on, home]);
  context.location.hash = "#opening";
  context.App.render();
  assert.deepEqual(calls, [[true, true]]);
});

test("recent pages menu tracks five other pages in tab session storage", () => {
  const { context, element, sessionSaved } = browser();
  const App = context.App;
  App.demoSessions.breed = true;
  for (let i = 1; i <= 7; i++) {
    const name = `recent${i}`;
    App.views[name] = () => ({ workspace: "breed", admin: true, title: `Page ${i}`, html: `<h1>Page ${i}</h1>` });
    context.location.hash = `#${name}`;
    App.render();
  }
  const menu = element("#recent-pages").innerHTML;
  assert.match(menu, /Page 6 · BreedClubHub/);
  assert.match(menu, /Page 2 · BreedClubHub/);
  assert.doesNotMatch(menu, /Page 7 ·|Page 1 ·/);
  assert.equal((menu.match(/data-go=/g) || []).length, 5);
  const stored = JSON.parse(sessionSaved.get("bch-sample-empty-v1-recent-pages"));
  assert.equal(stored.length, 6);
  assert.equal(stored[0].route, "recent7");
  context.location.hash = "#recent4";
  App.render();
  assert.equal(JSON.parse(sessionSaved.get("bch-sample-empty-v1-recent-pages"))[0].route, "recent4");
  assert.doesNotMatch(element("#recent-pages").innerHTML, /Page 4 ·/);
});

test("populated sample seed validates and keeps fictional breeders out of actual-public records", () => {
  const db = samples.buildSampleSeed();
  assert.ok(db.applications.length >= 2);
  assert.equal(db.registrations.length, B.openEntryEvents(db, B.TODAY).filter((e) => !e.id.startsWith("CATD")).length + 7);
  assert.equal(db.breeders.length, 0);
  assert.ok(samples.SAMPLE_BREEDERS.length >= 3);
  assert.ok(samples.SAMPLE_BREEDERS.every((r) => r.email.endsWith("@example.com")));
  assert.deepEqual(B.validateDatabase(JSON.parse(JSON.stringify(db))), db);
  assert.equal(B.buildSeed().registrations.length, 0);
});

test("member examples support simulated payments and host review without replacing saved records", () => {
  const db = samples.buildSampleSeed();
  const application = db.applications.find((a) => a.requesterHouseholdId === "H1" && a.recipientName === "Jamie Sample");
  assert.equal(application.status, "Pending review");
  B.simulateCardPayment(db, "Membership", application.id, "Jordan Avery", "Jamie Sample", B.TODAY);
  assert.equal(application.paymentStatus, "Recorded");
  assert.equal(application.status, "Pending review");

  const request = db.events.find((e) => e.catalogId === "CATD2" && e.paymentMethod === "Card (demo)");
  B.simulateCardPayment(db, "Sanction", request.id, "Jordan Avery", request.beneficiary, B.TODAY);
  assert.equal(request.paid, true);
  assert.equal(request.status, "requested");
  assert.ok(db.events.some((e) => e.catalogId === "CATD2" && e.paymentMethod === "Check" && !e.paid));

  const registration = db.registrations.find((r) => r.catalogId === "CATD2" && r.householdId === "H1");
  B.reviewRegistration(db, registration.showClubId, registration.id, "Needs correction", "Confirm the variety.");
  assert.equal(registration.reviewNote, "Confirm the variety.");
  assert.deepEqual(db.pointEntries.filter((p) => p.ear === "MEM-DEMO-3").map((p) => p.category), B.POINT_CATEGORIES);
  samples.populateClubSamples(db);
  assert.equal(registration.reviewNote, "Confirm the variety.");
  assert.equal(request.paid, true);
  assert.equal(application.paymentStatus, "Recorded");
  assert.doesNotThrow(() => B.validateDatabase(db));

  db.registrations = db.registrations.filter((r) => r.id !== registration.id);
  db.pointEntries = db.pointEntries.filter((p) => p.ear !== "MEM-DEMO-3");
  samples.populateClubSamples(db);
  assert.ok(!db.registrations.some((r) => r.id === registration.id));
  assert.ok(!db.pointEntries.some((p) => p.ear === "MEM-DEMO-3"));
});

test("host membership examples are reviewable and seeded once without replacing saved applications", () => {
  const db = samples.buildSampleSeed();
  for (const [clubName, name] of [["Great Lakes Rabbit & Cavy Club", "Alex Sample"], ["Golden Bear Rabbit Fanciers", "Riley Sample"]]) {
    const club = db.showClubs.find((c) => c.name === clubName);
    const application = B.clubApplications(db, club.id).find((a) => a.recipientName === name);
    assert.equal(application.status, "Pending review");
    B.reviewMembership(db, club.id, application.id, "Approved", { method: "Check", ref: "DEMO" }, B.TODAY);
    assert.equal(application.status, "Approved");
    assert.ok(club.members.some((m) => m.name === name));
  }
  const count = db.applications.length;
  samples.populateClubSamples(db);
  assert.equal(db.applications.length, count);
  assert.doesNotThrow(() => B.validateDatabase(db));
  const withDeletion = samples.buildSampleSeed();
  withDeletion.applications = withDeletion.applications.filter((a) => a.recipientName !== "Alex Sample");
  samples.populateClubSamples(withDeletion);
  assert.ok(!withDeletion.applications.some((a) => a.recipientName === "Alex Sample"));
  assert.doesNotThrow(() => B.validateDatabase(withDeletion));
});

test("sample host memberships link the member household and preserve later edits", () => {
  const db = samples.buildSampleSeed();
  for (const name of ["Great Lakes Rabbit & Cavy Club", "Golden Bear Rabbit Fanciers"]) {
    const club = db.showClubs.find((c) => c.name === name);
    const member = club.members.find((m) => m.householdId === "H1");
    assert.equal(member.name, db.households.find((h) => h.id === "H1").people[0].name);
    member.expires = "2028-03-31";
    samples.populateClubSamples(db);
    assert.equal(club.members.filter((m) => m.householdId === "H1").length, 1);
    assert.equal(member.expires, "2028-03-31");
  }
  const club = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  club.members = club.members.filter((m) => m.householdId !== "H1");
  samples.populateClubSamples(db);
  assert.ok(!club.members.some((m) => m.householdId === "H1"));
  assert.doesNotThrow(() => B.validateDatabase(db));
});

test("existing sample databases gain member examples without changing saved applications", () => {
  const db = samples.buildSampleSeed();
  const application = db.applications.find((a) => a.recipientName === "Jamie Sample");
  db.applications = db.applications.filter((a) => a.id !== application.id);
  db.events = db.events.filter((e) => e.catalogId !== "CATD2");
  db.registrations = db.registrations.filter((r) => r.catalogId !== "CATD2");
  db.pointEntries = db.pointEntries.filter((p) => p.ear !== "MEM-DEMO-3");
  delete db.sampleMemberExamplesVersion;
  const saved = structuredClone(db.applications);
  samples.populateClubSamples(db);
  assert.deepEqual(db.applications.slice(0, saved.length), saved);
  assert.ok(db.applications.some((a) => a.recipientName === "Jamie Sample"));
  assert.equal(db.events.filter((e) => e.catalogId === "CATD2").length, 2);
  assert.equal(db.registrations.filter((r) => r.catalogId === "CATD2" && r.householdId === "H1").length, 1);
  assert.equal(db.pointEntries.filter((p) => p.ear === "MEM-DEMO-3").length, 4);
});

test("sample host accounts have published shows and existing samples gain them once", () => {
  const db = B.buildSeed();
  for (const club of ["Great Lakes Rabbit & Cavy Club", "Golden Bear Rabbit Fanciers"]) {
    const shows = db.showCatalog.filter((e) => e.club === club);
    assert.equal(shows.length, 2);
    assert.ok(shows.every((e) => e.entriesOpen && e.showClubId && e.shows.length >= 2));
  }
  db.showCatalog = db.showCatalog.filter((e) => !e.id.startsWith("CATD"));
  db.portalSampleVersion = 3;
  samples.populateClubSamples(db);
  const event = db.showCatalog.find((e) => e.id === "CATD1");
  event.entriesOpen = false;
  samples.populateClubSamples(db);
  assert.equal(db.showCatalog.filter((e) => e.id.startsWith("CATD")).length, 4);
  assert.equal(event.entriesOpen, false);
  assert.doesNotThrow(() => B.validateDatabase(db));
});

test("existing samples gain host history summaries without replacing saved examples", () => {
  const db = B.buildSeed();
  assert.equal(db.hostHistoryExamples, undefined);
  db.portalSampleVersion = 3;
  samples.populateClubSamples(db);
  assert.equal(db.hostHistoryExamples.length, 10);
  db.hostHistoryExamples[0].rabbits = 91;
  samples.populateClubSamples(db);
  assert.equal(db.hostHistoryExamples.length, 10);
  assert.equal(db.hostHistoryExamples[0].rabbits, 91);
  assert.doesNotThrow(() => B.validateDatabase(db));
});

test("sample Great Lakes entries are added once without replacing existing registrations", () => {
  const db = B.buildSeed();
  db.portalSampleVersion = 3;
  samples.populateClubSamples(db);
  const event = db.showCatalog.find((e) => e.id === "CATD1");
  const rows = db.registrations.filter((r) => r.catalogId === event.id);
  assert.equal(rows.length, 4);
  assert.equal(new Set(rows.map((r) => r.exhibitorId)).size, 4);
  assert.deepEqual(rows.map((r) => r.rabbits.length), [1, 2, 3, 4]);
  assert.deepEqual(rows.map((r) => r.status), ["Pending review", "Reviewed (demo)", "Needs correction", "Pending review"]);
  B.reviewRegistration(db, event.showClubId, rows[0].id, "Reviewed (demo)", "Checked.");
  samples.populateClubSamples(db);
  assert.equal(db.registrations.filter((r) => r.catalogId === event.id).length, 4);
  assert.equal(rows[0].reviewNote, "Checked.");
  assert.doesNotThrow(() => B.validateDatabase(db));
});

test("existing demo entries gain varied totals without changing saved or paid registrations", () => {
  const db = samples.buildSampleSeed();
  const rows = db.registrations.filter((r) => ["CATD1", "CATD3"].includes(r.catalogId));
  rows.forEach((r) => { r.rabbits = r.rabbits.slice(0, 1); });
  const paid = rows.find((r) => r.rabbits[0].ear === "GL-DEMO-2");
  B.recordEntryPayment(db, paid.showClubId, paid.id, { amount: 4, method: "Cash", ref: "DEMO" }, B.TODAY);
  const original = structuredClone(rows);
  db.sampleHostEntriesVersion = 2;
  samples.populateClubSamples(db);
  assert.deepEqual(rows, original);
  assert.equal(db.registrations.filter((r) => r.exhibitorId === paid.exhibitorId && r.catalogId === paid.catalogId).length, 1);
  const added = db.registrations.filter((r) => r.catalogId === "CATD1" && r.rabbits[0].ear === "GL-DEMO-3-2");
  assert.equal(added.length, 1);
  assert.equal(added[0].rabbits.length, 2);
  const count = db.registrations.length;
  samples.populateClubSamples(db);
  assert.equal(db.registrations.length, count);
  assert.doesNotThrow(() => B.validateDatabase(db));
});

test("existing version-one samples gain new host entries without changing existing records", () => {
  const db = samples.buildSampleSeed();
  const greatLakes = db.showCatalog.find((e) => e.id === "CATD1");
  db.registrations = db.registrations.filter((r) => !(r.catalogId === greatLakes.id && r.rabbits[0].ear === "GL-DEMO-4") && r.catalogId !== "CATD3");
  db.sampleHostEntriesVersion = 1;
  const retained = db.registrations.find((r) => r.catalogId === greatLakes.id);
  retained.reviewNote = "Existing note";
  samples.populateClubSamples(db);
  assert.equal(db.registrations.filter((r) => r.catalogId === greatLakes.id).length, 4);
  assert.equal(db.registrations.filter((r) => r.catalogId === "CATD3").length, 2);
  assert.equal(retained.reviewNote, "Existing note");
  samples.populateClubSamples(db);
  assert.equal(db.registrations.filter((r) => r.catalogId === "CATD3").length, 2);
});

test("sample judge migration does not add fictional assignments to existing judges", () => {
  const db = B.buildSeed(), club = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  B.saveHostContact(db, club.id, "judges", { name: "Existing Judge", email: "existing@example.com", phone: "", bio: "" });
  db.portalSampleVersion = 3;
  samples.populateClubSamples(db);
  assert.equal(club.judges.length, 1);
  assert.equal(club.judgingHistory.length, 0);
});

test("sample mode loads/saves only its separate browser key and never requests the data API", async () => {
  const { context, saved, fetches, element } = browser();
  const before = saved.get("bch-empty-v1");
  await context.App.start();
  context.App.db.households[0].notes = "Sample edit";
  context.App.save();
  assert.equal(saved.get("bch-empty-v1"), before);
  assert.equal(JSON.parse(saved.get("bch-sample-empty-v1")).households[0].notes, "Sample edit");
  assert.equal(fetches(), 0);
  assert.equal(element("#storage-state").textContent, "");
});

test("hosted previews default to isolated sample data without contacting a data service", async () => {
  for (const hostname of ["example.github.io", "demo.example.com"]) {
    const { context, saved, fetches, element } = browser(false, hostname, "https:");
    await context.App.start();
    assert.equal(context.App.sampleMode, true);
    assert.equal(context.App.hostedPreview, true);
    assert.ok(context.App.db.applications.length > 0);
    context.App.db.households[0].notes = "Browser-only hosted edit";
    context.App.save();
    assert.equal(JSON.parse(saved.get("bch-sample-empty-v1")).households[0].notes, "Browser-only hosted edit");
    assert.equal(saved.get("bch-empty-v1"), JSON.stringify({ working: "untouched" }));
    assert.equal(fetches(), 0);
    assert.equal(element("#storage-state").textContent, "");
  }
});

test("the entry page loads the hosted-preview scripts using fresh asset URLs", () => {
  const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
  assert.match(html, /src="js\/core\.js\?v=[\w-]+"/);
  assert.match(html, /src="js\/storage\.js\?v=[\w-]+"/);
});

test("local working mode still reports data service failures instead of switching to samples", async () => {
  for (const hostname of ["localhost", "127.0.0.1"]) {
    const { context, element, fetches } = browser(false, hostname);
    await context.App.start();
    assert.equal(context.App.sampleMode, false);
    assert.equal(fetches(), 1);
    assert.match(element("#app").innerHTML, /Cannot open the data file/);
    assert.match(element("#storage-state").textContent, /NOT SAVED.*Data service unavailable/);
  }
});

test("local working mode saves without routine storage messages", async () => {
  const { context, element } = browser(false);
  context.fetch = async (url, options) => ({
    ok: true,
    json: async () => options?.method === "PUT" ? { revision: 2 } : { data: B.buildSeed(), revision: 1, token: "token" },
  });
  await context.App.start();
  assert.equal(element("#storage-state").textContent, "");
  context.App.save();
  await context.App.flushData();
  assert.equal(element("#storage-state").textContent, "");
});

test("direct file previews retain their existing browser-only mode", async () => {
  const { context, element, fetches } = browser(false, "", "file:");
  await context.App.start();
  assert.equal(context.App.sampleMode, false);
  assert.equal(fetches(), 0);
  assert.equal(element("#storage-state").textContent, "");
});

test("workspace previews continue to the right dashboard, sign out and guard direct routes", () => {
  const { context, element } = browser();
  const { App } = context;
  for (const [workspace, dashboard] of [["member", "me"], ["show", "showadmin"], ["breed", "admin"]]) {
    const preview = App.views.signin(workspace);
    assert.equal(preview.workspace, workspace);
    assert.equal(preview.signin, true);
    assert.match(preview.html, /Sign in/);
    assert.match(preview.html, /<label for="signin-email">Email<\/label>/);
    assert.match(preview.html, /id="signin-email" type="email"[^>]*required value="[^"]*"/);
    assert.match(preview.html, /id="signin-password" type="password"[^>]*required/);
    assert.match(preview.html, /Continue/);
    if (workspace === "show") assert.match(preview.html, /HostClubHub/);
    assert.doesNotMatch(preview.html, /Email me a sign-in link/);
    context.location.hash = "#signin/" + workspace;
    element("#demo-signin").dataset.workspace = workspace;
    element("#signin-email").value = workspace === "show" ? "glrcc.secretary@example.com" : "avery.family@example.com";
    element("#signin-password").value = "sample-password";
    App.actions.demoSignIn();
    assert.ok(!App.demoSessions[workspace]);
    assert.match(App.views.signin(workspace).html, /data-act="completeDemoSignIn">Continue/);
    assert.doesNotMatch(App.views.signin(workspace).html, /No email was sent/);
    App.actions.completeDemoSignIn();
    assert.equal(context.location.hash, dashboard);
    assert.equal(App.demoSessions[workspace], true);
    App.actions.demoSignOut(element("#demo-signin"));
    assert.equal(context.location.hash, "signin/" + workspace);
    assert.ok(!App.demoSessions[workspace]);
    App.views[dashboard] = () => ({ workspace, html: "protected" });
    context.location.hash = "#" + dashboard;
    App.render();
    assert.equal(context.location.hash, "signin/" + workspace);
    assert.equal(App.ui.signinNext.route, dashboard);
    context.location.hash = "#signin/" + workspace;
    App.actions.demoSignIn();
    App.actions.completeDemoSignIn();
    assert.equal(context.location.hash, dashboard);
  }
});

test("leaving sign-in clears the pending simulated verification", () => {
  const { context, element } = browser();
  const { App } = context;
  context.location.hash = "#signin/member";
  element("#demo-signin").dataset.workspace = "member";
  element("#signin-email").value = "avery.family@example.com";
  element("#signin-password").value = "sample-password";
  App.actions.demoSignIn();
  assert.ok(App.ui.signinVerification);
  context.location.hash = "#welcome";
  App.render();
  assert.equal(App.ui.signinVerification, undefined);
  assert.ok(!App.demoSessions.member);
});

test("host mock accounts show their own club and an available report handoff", () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  element("#demo-signin").dataset.workspace = "show";
  element("#signin-password").value = "sample-password";
  for (const [email, name, other] of [
    ["glrcc.secretary@example.com", "Great Lakes Rabbit &amp; Cavy Club", "Golden Bear Rabbit Fanciers"],
    ["goldenbear.rf@example.com", "Golden Bear Rabbit Fanciers", "Great Lakes Rabbit &amp; Cavy Club"],
  ]) {
    context.location.hash = "#signin/show";
    element("#signin-email").value = email;
    App.actions.demoSignIn();
    App.actions.completeDemoSignIn();
    let html = App.views.showadmin().html;
    assert.match(html, new RegExp(name));
    assert.doesNotMatch(html, new RegExp(other));
    assert.doesNotMatch(html, /id="show-club"/);
    assert.match(html, /<option value="" selected>Choose a BreedClub<\/option>/);
    assert.doesNotMatch(html, /Upload report/);
    App.ui.hostBreedClubId = "breed";
    html = App.views.showadmin().html;
    assert.match(html, /Upload report/);
    assert.doesNotMatch(html, /Choose report|data-act="handoffReport"/);
    App.actions.demoSignOut(element("#demo-signin"));
  }
  element("#signin-email").value = "unknown@example.com";
  App.actions.demoSignIn();
  assert.ok(!App.demoSessions.show);
  assert.match(element("#toast").textContent, /listed host-club email/);
});

test("sign-in requires a password and visibility controls preserve field values", () => {
  const { context, element } = browser(), { App } = context;
  context.location.hash = "#signin/member";
  element("#demo-signin").dataset.workspace = "member";
  element("#signin-email").value = "avery.family@example.com";
  element("#signin-password").value = "";
  App.actions.demoSignIn();
  assert.equal(App.ui.signinVerification, undefined);
  assert.match(element("#toast").textContent, /password/i);

  const input = element("#signin-password"), attributes = {};
  input.type = "password";
  input.value = "sample-password";
  const button = { dataset: { target: "signin-password", label: "Password" }, setAttribute: (name, value) => { attributes[name] = value; } };
  App.actions.togglePasswordVisibility(button);
  assert.equal(input.type, "text");
  assert.equal(input.value, "sample-password");
  assert.equal(attributes["aria-pressed"], "true");
  App.actions.togglePasswordVisibility(button);
  assert.equal(input.type, "password");
  assert.ok(!/id="signin-email"[^>]*visibility|data-field="email"/.test(App.views.signin("member").html));
  App.actions.demoSignIn();
  const verification = App.views.signin("member").html;
  assert.match(verification, /avery\.family@example\.com/);
  assert.doesNotMatch(verification, /Change email|different email/);
  App.actions.completeDemoSignIn();
  assert.equal(App.demoSessions.member, true);
  assert.equal(App.ui.signinVerification, undefined);
});

test("host handoff status follows validation, saving and simulated delivery", async () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
  App.ui.hostBreedClubId = "breed";
  App.render = () => {};
  const button = { dataset: { id: event.id } };
  App.actions.openReportUpload(button);
  const preview = App.actions.handoffReport();
  assert.equal(element("#report-transfer").hidden, false);
  assert.equal(element("#report-upload-send").hidden, true);
  context.finishTransfer();
  await preview;
  assert.equal(element("#report-transfer-progress").hidden, true);
  assert.equal(element("#report-transfer-result").hidden, false);
  assert.equal(element("#report-upload-send").hidden, false);
  assert.match(element("#report-transfer-result").textContent, /Choose a report before saving a handoff/);
  assert.equal(event.reportDelivery, undefined);
  const input = { id: "report-csv", files: [{ name: "report.csv", size: 10, text: async () => "show,result" }] };
  await App.actions.reportFileSelected(input);
  let finishSave;
  App.flushData = () => new Promise((resolve) => { finishSave = resolve; });
  const sending = App.actions.handoffReport();
  assert.match(App.views.showadmin().html, /In progress/);
  finishSave();
  context.finishTransfer();
  await sending;
  assert.equal(element("#report-transfer-result").textContent, "Handoff entry saved.");
  assert.equal(element("#report-upload-close").disabled, false);
  assert.match(App.views.showadmin().html, />Handoff entry saved/);
  assert.equal(event.report, "pending");
  assert.equal(event.reportDelivery.simulated, true);
});

test("host breed-club selection shows its own seeded sanctions and report recipient", () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club").id;
  let html = App.views.showadmin().html;
  const reportRows = (page) => page.split('aria-label="Sanctions"')[1].split("<tbody>")[1].split("</tbody>")[0];
  assert.match(html, /<option value="" selected>Choose a BreedClub<\/option>/);
  assert.equal((html.match(/<option value="(?:breed|demo-meadow)"/g) || []).length, 2);
  assert.doesNotMatch(html, /Highland Rabbit Breed Club/);
  assert.doesNotMatch(html, /RHYOA0951/);
  assert.doesNotMatch(html, /Secretary: Jordan Avery|President: Morgan Bell/);
  assert.ok(html.indexOf("Published shows available to members") < html.indexOf("Breed sanctions &amp; report handoff"));
  App.ui.hostBreedClubId = "breed";
  html = App.views.showadmin().html;
  assert.equal((reportRows(html).match(/<tr>/g) || []).length, 4);
  assert.match(reportRows(html), /GLA9201[\s\S]*?Pending approval/);
  assert.match(reportRows(html), /GLA9202[\s\S]*?Pending approval/);
  assert.match(html, /RHYOA0951/);
  assert.match(html, /Secretary: Jordan Avery · <a href="mailto:secretary@rrca\.example">/);
  assert.match(html, /President: Morgan Bell · <a href="mailto:president@rrca\.example">/);
  assert.doesNotMatch(html, /Email RRCA breed-club secretary/);
  App.ui.hostBreedClubId = "demo-meadow";
  html = App.views.showadmin().html;
  assert.equal((reportRows(html).match(/<tr>/g) || []).length, 5);
  assert.match(html, /MDYOA0951/);
  assert.match(reportRows(html), /Processed/);
  assert.match(reportRows(html), /Handoff entry saved/);
  assert.match(reportRows(html), /Issue in sending/);
  assert.match(html, /Secretary: Avery Brooks · <a href="mailto:secretary@meadow-breed\.example">/);
  assert.match(html, /President: Cameron Lane · <a href="mailto:president@meadow-breed\.example">/);
  assert.doesNotMatch(html, /Jordan Avery|president@rrca\.example/);
  assert.doesNotMatch(html, /RHYOA0951/);
  const event = App.db.demoBreedClubs.find((b) => b.id === "demo-meadow").events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.actions.openReportUpload({ dataset: { id: event.id } });
  assert.match(element("#report-upload-dialog").innerHTML, /Save handoff/);
  assert.doesNotMatch(element("#report-upload-dialog").innerHTML, /Send to MRBC/);
});

test("report dialog offers the webmaster and the selected host club's president", () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  for (const [clubName, email] of [
    ["Great Lakes Rabbit & Cavy Club", "glrcc.president@example.com"],
    ["Golden Bear Rabbit Fanciers", "goldenbear.president@example.com"],
  ]) {
    const event = App.db.events.find((e) => e.club === clubName);
    App.ui.showClubId = App.db.showClubs.find((c) => c.name === clubName).id;
    App.actions.openReportUpload({ dataset: { id: event.id } });
    const html = element("#report-upload-dialog").innerHTML;
    assert.match(html, /href="mailto:HopNcode@gmail\.com\?subject=Issue%20in%20sending">HopNcode@gmail\.com/);
    assert.ok(html.includes(`href="mailto:${encodeURIComponent(email)}?subject=Issue%20in%20sending"`));
    assert.ok(html.includes(`href="mailto:HopNcode@gmail.com,${encodeURIComponent(email)}?subject=Issue%20in%20sending"`));
    assert.doesNotMatch(html, /Update handoff status|Manually confirmed delivered/);
  }
  const club = App.db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
  club.officers = [];
  App.ui.showClubId = club.id;
  App.actions.openReportUpload({ dataset: { id: App.db.events.find((e) => e.club === club.name).id } });
  assert.match(element("#report-upload-dialog").innerHTML, /president email is not on file/);
  assert.doesNotMatch(element("#report-upload-dialog").innerHTML, /Email both/);
});

test("choosing CSV or OCR enables a simulated send without a file", async () => {
  for (const kind of ["csv", "ocr"]) {
    const { context, element } = browser();
    const { App } = context;
    vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
    const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
    App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
    App.actions.openReportUpload({ dataset: { id: event.id } });
    App.actions.chooseReportFile({ dataset: { kind } });
    const sending = App.actions.handoffReport();
    assert.equal(element("#report-transfer-progress").hidden, false);
    context.finishTransfer();
    await sending;
    assert.equal(element("#report-transfer-result").textContent, "Handoff entry saved.");
    assert.equal(event.reportDelivery.kind, kind);
    assert.equal(event.reportDelivery.filename, undefined);
  }
});

test("host handoff reports a save failure instead of successful delivery", async () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
  App.ui.hostBreedClubId = "breed";
  App.render = () => {};
  App.dataSaveFailed = () => true;
  App.actions.openReportUpload({ dataset: { id: event.id } });
  await App.actions.reportFileSelected({ id: "report-csv", files: [{ name: "report.csv", size: 10, text: async () => "show,result" }] });
  const sending = App.actions.handoffReport();
  context.finishTransfer();
  await sending;
  assert.equal(element("#report-transfer-result").textContent, "Failed to save handoff.");
  assert.equal(element("#report-upload-close").disabled, false);
  const html = App.views.showadmin().html;
  assert.match(html, /Issue in saving/);
  assert.doesNotMatch(html, />Sent<\/td>/);
});

test("a rejected save displays a failure after the bunnies finish", async () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
  App.ui.hostBreedClubId = "breed";
  App.flushData = () => Promise.reject(new Error("Save failed"));
  App.actions.openReportUpload({ dataset: { id: event.id } });
  await App.actions.reportFileSelected({ id: "report-csv", files: [{ name: "report.csv", size: 10, text: async () => "show,result" }] });
  const sending = App.actions.handoffReport();
  context.finishTransfer();
  await sending;
  assert.equal(element("#report-transfer-result").textContent, "Failed to save handoff.");
  assert.match(App.views.showadmin().html, /Issue in saving/);
});

test("sending stays visible until both the five-second timer and save finish", async () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
  App.render = () => {};
  App.actions.openReportUpload({ dataset: { id: event.id } });
  await App.actions.reportFileSelected({ id: "report-csv", files: [{ name: "report.csv", size: 10, text: async () => "show,result" }] });
  let finishSave, finished = false;
  App.flushData = () => new Promise((resolve) => { finishSave = resolve; });
  const sending = App.actions.handoffReport().then(() => { finished = true; });
  assert.equal(element("#report-transfer").hidden, false);
  assert.equal(element("#report-upload-send").hidden, true);
  context.finishTransfer();
  await Promise.resolve();
  assert.equal(finished, false);
  finishSave();
  await sending;
  assert.equal(finished, true);
});

test("global errors show the bunny message and retain error details", () => {
  const { listeners, element } = browser();
  listeners.unhandledrejection({ reason: new Error("Save failed") });
  assert.equal(element("#app-error").hidden, false);
  assert.match(element("#app-error-detail").textContent, /Save failed/);
});

test("upload modal validates files", async () => {
  const { context, element } = browser();
  const { App } = context;
  vm.runInContext(fs.readFileSync(require.resolve("../js/workspaces.js"), "utf8"), context);
  const event = App.db.events.find((e) => e.club === "Great Lakes Rabbit & Cavy Club");
  App.ui.showClubId = App.db.showClubs.find((c) => c.name === event.club).id;
  App.actions.openReportUpload({ dataset: { id: event.id } });
  assert.match(element("#report-upload-dialog").innerHTML, /data-act="handoffReport">/);
  await App.actions.reportFileSelected({ id: "report-csv", files: [{ name: "report.csv", size: 1, text: async () => " " }] });
  assert.match(element("#report-upload-status").textContent, /empty/);
  await App.actions.reportFileSelected({ id: "report-ocr", files: [{ name: "report.png", size: 1, arrayBuffer: async () => new ArrayBuffer(1) }] });
  assert.match(element("#report-upload-dialog").innerHTML, /Image or PDF/);
  assert.equal(element("#report-upload-status").textContent, "report.png selected.");
});

test("legacy desk and minutes routes cannot render their saved contents", () => {
  const { context, element } = browser();
  for (const route of ["secretary", "showsecretary", "clubminutes/breed"]) {
    context.location.hash = "#" + route;
    context.App.views[route.split("/")[0]] = () => assert.fail("hidden view invoked");
    context.App.render();
    assert.match(element("#app").innerHTML, /Page unavailable/);
  }
});
