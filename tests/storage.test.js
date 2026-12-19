const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { createLocalServer } = require("../server.js");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");

async function fixture(t) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "club-hub-test-"));
  const servers = [];
  t.after(async () => {
    for (const server of servers) {
      if (server.listening) await new Promise((resolve) => server.close(resolve));
    }
    await fs.rm(dataDir, { recursive: true });
  });
  const start = async () => {
    const { server, filename } = await createLocalServer({ dataDir });
    servers.push(server);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port;
    const initial = await (await fetch(url + "/api/data")).json();
    return { server, filename, url, initial };
  };
  return { dataDir, start, ...(await start()) };
}
const put = (f, data, revision = f.initial.revision) => fetch(f.url + "/api/data", {
  method: "PUT",
  headers: { "Content-Type": "application/json", "X-Club-Hub-Token": f.initial.token },
  body: JSON.stringify({ revision, data }),
});

test("local intro club lists expose only backdrop fields and classify specialty clubs", async (t) => {
  const f = await fixture(t);
  assert.equal((await fetch(f.url + "/api/intro-clubs")).status, 500);
  await fs.writeFile(path.join(f.dataDir, "national-clubs.json"), JSON.stringify([
    { name: "Breed", logo: "https://example.com/logo.png", email: "private@example.com" },
  ]));
  await fs.writeFile(path.join(f.dataDir, "host-clubs.json"), JSON.stringify([
    { name: "Local", city: "Town", state: "TX", type: "Local", email: "private@example.com" },
    { name: "Specialty", city: "City", state: "TX", type: "State Specialty" },
  ]));
  const response = await fetch(f.url + "/api/intro-clubs");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    breed: [{ name: "Breed", logo: "https://example.com/logo.png" }],
    host: [{ name: "Local", city: "Town", state: "TX" }],
    specialty: [{ name: "Specialty", city: "City", state: "TX" }],
  });
});

test("workflow shows validation errors without reporting a server failure", async () => {
  const errors = [], messages = [];
  let status = 400;
  const App = {
    actions: {},
    reportError: (error) => errors.push(error.message),
    toast: (message) => messages.push(message),
  };
  const context = {
    App, URLSearchParams, location: { search: "" },
    fetch: async () => ({ ok: false, status, json: async () => ({ error: status === 400 ? "Enter a valid phone number." : "Service unavailable." }) }),
  };
  vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);

  assert.equal(await App.workflow("saveMemberAccount", {}), null);
  assert.deepEqual(messages, ["Enter a valid phone number."]);
  assert.deepEqual(errors, []);
  status = 500;
  assert.equal(await App.workflow("saveMemberAccount", {}), null);
  assert.deepEqual(errors, ["Service unavailable."]);
});

test("member pages refresh on navigation and tab return without replacing edits", async () => {
  const documentEvents = {}, windowEvents = {}, errors = [], messages = [];
  let loads = 0, renders = 0, resolveLoad;
  const App = {
    actions: {}, auth: { enabled: true, session: { workspace: "member" } },
    reportError: (error) => errors.push(error.message), toast: (message) => messages.push(message),
    render: () => { renders++; },
  };
  const document = {
    visibilityState: "visible",
    addEventListener(name, fn) { (documentEvents[name] ||= []).push(fn); },
  };
  const context = {
    App, URLSearchParams, location: { search: "", hash: "#me" }, document,
    window: { addEventListener: (name, fn) => { windowEvents[name] = fn; } },
    setInterval() {},
  };
  vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);
  App.accountRequest = async () => ({});
  App.loadRecords = async () => { loads++; return true; };
  App.startAccountActivityTracking();
  await App.flushAccountActivity();

  context.location.hash = "#memberships";
  windowEvents.hashchange();
  await new Promise(setImmediate);
  assert.equal(loads, 1);
  assert.equal(renders, 1);
  document.visibilityState = "hidden";
  documentEvents.visibilitychange[0]();
  document.visibilityState = "visible";
  documentEvents.visibilitychange[0]();
  await new Promise(setImmediate);
  assert.equal(loads, 2);
  assert.equal(renders, 2);

  App.loadRecords = () => { loads++; return new Promise((resolve) => { resolveLoad = resolve; }); };
  context.location.hash = "#mysanctions";
  windowEvents.hashchange();
  documentEvents.input.forEach((fn) => fn());
  resolveLoad(true);
  await new Promise(setImmediate);
  assert.equal(renders, 2);
  documentEvents.visibilitychange[0]();
  await new Promise(setImmediate);
  assert.equal(loads, 3);

  App.loadRecords = async () => { throw new Error("Offline"); };
  context.location.hash = "#registershows";
  windowEvents.hashchange();
  await new Promise(setImmediate);
  assert.deepEqual(errors, ["Offline"]);
  assert.deepEqual(messages, ["Could not refresh club updates: Offline"]);
});

test("older record requests cannot overwrite newer records or a signed-out session", async () => {
  const pending = [];
  const account = { workspace: "member" };
  const App = { actions: {}, auth: { session: account }, ui: {}, db: {} };
  const context = {
    App, URLSearchParams, location: { search: "" },
    BCH: { buildSeed: () => ({}), ensureWorkspaces: (data) => data },
  };
  vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);
  App.accountRequest = () => new Promise((resolve) => pending.push(resolve));
  const first = App.loadRecords(), second = App.loadRecords();
  pending[1]({ breedClubs: [], club: { id: "new" } });
  assert.equal(await second, true);
  pending[0]({ breedClubs: [], club: { id: "old" } });
  assert.equal(await first, false);
  assert.equal(App.db.club.id, "new");

  const third = App.loadRecords();
  App.auth.session = null;
  pending[2]({ breedClubs: [], club: { id: "signed-out" } });
  assert.equal(await third, false);
  assert.equal(App.db.club.id, "new");
});

test("open host, breed and member result pages refresh without rerendering unchanged data or replacing edits", async () => {
  for (const [workspace, route] of [["show", "#secretarydesk/reports"], ["breed", "#showreports"], ["member", "#myresults"], ["show", "#showadmin"], ["show", "#showentries"]]) {
    const documentEvents = {}, windowEvents = {}, timers = new Map();
    let renders = 0, loads = 0;
    const App = { actions: {}, auth: { enabled: true, session: { workspace, club_id: "club" } },
      db: { showResults: [], sheetResults: [], pointEntries: [] }, render: () => { renders++; },
      reportError: (error) => { throw error; }, toast() {} };
    const context = { App, URLSearchParams, location: { search: "", hash: route },
      document: { visibilityState: "visible", addEventListener(name, fn) { (documentEvents[name] ||= []).push(fn); } },
      window: { addEventListener(name, fn) { windowEvents[name] = fn; } },
      setInterval(fn, delay) { timers.set(delay, fn); } };
    vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);
    App.loadRecords = async () => {
      loads++;
      if (route === "#showadmin" || route === "#showentries") App.db.registrations = [{ id: "REG1", checkIn: { exhibitor: true, rabbits: ["TEST"] } }];
      else App.db.showResults = [{ ear: "TEST", award: "BOB" }];
      return true;
    };
    App.startResultUpdates();
    await timers.get(2000)();
    assert.equal(renders, 1, workspace);
    await timers.get(2000)();
    assert.equal(loads, 2, workspace);
    assert.equal(renders, 1, workspace);
    documentEvents.change[0]({ target: { closest: () => null } });
    await timers.get(2000)();
    assert.equal(loads, 3, workspace);
    documentEvents.input[0]({ target: { closest: () => ({}) } });
    await timers.get(2000)();
    assert.equal(loads, 3, workspace);
  }
});

test("demo result events update immediately and defer while hidden or editing without saving back", async () => {
  const documentEvents = {}, windowEvents = {};
  let renders = 0;
  const App = { actions: {}, sampleMode: true, db: B.buildSeed(), render: () => { renders++; },
    reportError: (error) => { throw error; }, toast() {}, save() { throw new Error("A receiving tab must not save the incoming snapshot."); } };
  const context = { App, BCH: B, URLSearchParams, location: { search: "", hash: "#myresults", protocol: "http:" },
    document: { visibilityState: "visible", addEventListener(name, fn) { documentEvents[name] = fn; } },
    window: { addEventListener(name, fn) { windowEvents[name] = fn; } }, setInterval() {} };
  vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);
  App.startResultUpdates();
  const send = (ear) => {
    const data = B.buildSeed();
    data.showResults = [{ id: "R1", ear, award: "BOB" }];
    windowEvents.storage({ key: "bch-sample-empty-v1", newValue: JSON.stringify(data) });
  };
  send("FIRST");
  assert.equal(App.db.showResults[0].ear, "FIRST");
  assert.equal(renders, 1);
  context.document.visibilityState = "hidden";
  send("SECOND");
  assert.equal(App.db.showResults[0].ear, "FIRST");
  context.document.visibilityState = "visible";
  documentEvents.visibilitychange();
  assert.equal(App.db.showResults[0].ear, "SECOND");
  documentEvents.input({ target: { closest: () => ({}) } });
  send("THIRD");
  assert.equal(App.db.showResults[0].ear, "SECOND");
  windowEvents.hashchange();
  assert.equal(App.db.showResults[0].ear, "THIRD");
  assert.equal(renders, 3);
});

test("activity updates do not retry on every pointer movement after a connection failure", async () => {
  const documentEvents = {}, windowEvents = {}, errors = [], requests = [];
  let interval, offline = true;
  const App = {
    actions: {}, auth: { enabled: true, session: {} },
    reportError: (error) => errors.push(error.message), toast() {},
  };
  const context = {
    App, URLSearchParams, location: { search: "" },
    document: { visibilityState: "visible", addEventListener: (name, fn) => { documentEvents[name] = fn; } },
    window: { addEventListener: (name, fn) => { windowEvents[name] = fn; } },
    setInterval: (fn) => { interval = fn; },
  };
  vm.runInNewContext(await fs.readFile(path.join(__dirname, "..", "js", "storage.js"), "utf8"), context);
  App.accountRequest = async (name, body) => {
    requests.push({ name, active: body.active });
    if (offline) throw new Error("Offline");
    return {};
  };

  App.startAccountActivityTracking();
  await App.flushAccountActivity();
  documentEvents.pointermove();
  documentEvents.pointermove();
  await App.flushAccountActivity();
  assert.equal(requests.length, 1);
  assert.deepEqual(errors, ["Offline"]);

  interval();
  await App.flushAccountActivity();
  assert.equal(requests.length, 2);
  assert.deepEqual(errors, ["Offline"]);

  offline = false;
  windowEvents.online();
  await App.flushAccountActivity();
  assert.equal(requests.length, 3);
  assert.equal(requests[2].name, "activity");
  assert.equal(requests[2].active, true);
  documentEvents.pointermove();
  await App.flushAccountActivity();
  assert.equal(requests.length, 3);
});

test("all editable record sets persist to JSON and survive a service restart", async (t) => {
  const f = await fixture(t);
  const original = structuredClone(f.initial.data);
  const data = f.initial.data;
  data.households[0].notes = "Fictional file persistence test";
  data.showClubs[0].members[0].role = "Demo file secretary";
  data.applications = [{ id: "J-file", people: [{ name: "Demo Applicant", division: "Adult" }], status: "Pending review" }];
  data.breeders = [{ id: "TEST-B1", name: "Directory Test", rabbitry: "", city: "Test City", state: "UT", email: "directory@example.com", phone: "", origin: "actual-public", source: "https://example.com", importedOn: "2026-11-07" }];
  data.breederSource = { count: 1, importedOn: "2026-11-07", origin: "actual-public" };
  data.memberResults[0].pts = 123;
  data.clubBusiness[0].detail = "File persistence test";
  const event = data.showCatalog[0], household = data.households[0];
  B.setEntriesOpen(data, event.id, data.showClubs.find((club) => club.name === event.club).id, true, B.TODAY);
  B.submitRegistration(data, event.id, { householdId: household.id, exhibitorId: household.people[0].id, email: household.email,
    rabbits: [{ ear: "TEST", breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: [event.shows[0].arba] }] }, B.TODAY);
  const club = data.showClubs.find((c) => c.id === event.showClubId);
  B.saveHostSettings(data, club.id, { Individual: 20, Youth: 10, Family: 30, votingUrl: "https://example.com/ballot" });
  const application = B.submitMembership(data, { clubKey: club.id, householdId: household.id, action: "new", plan: "Individual", years: 1,
    region: "Domestic", people: [household.people[0]], email: household.email, phone: household.phone, address: household.address,
    state: household.state, country: "USA", rabbitry: "", payment: "Check" }, B.TODAY);
  B.reviewMembership(data, club.id, application.id, "Approved", { method: "Check", ref: "TEST-MEMBERSHIP" }, B.TODAY);
  const judge = B.saveHostContact(data, club.id, "judges", { name: "Test Judge", email: "judge@example.com", phone: "", bio: "Fictional test." });
  B.addJudgingDate(data, club.id, { judgeId: judge.id, date: B.TODAY, show: "Test show" });
  B.recordEntryPayment(data, club.id, data.registrations[0].id, { amount: 10, method: "Cash", ref: "TEST-ENTRY" }, B.TODAY);
  const sanction = data.sanctions[0];
  B.savePointEntry(data, { householdId: household.id, personId: household.people[0].id, date: data.events.find((e) => e.id === sanction.eventId).date,
    sanctionNumber: sanction.number, division: sanction.type, category: "Sweepstakes", variety: "Black", ear: "TEST-EAR",
    eventType: "Show", award: "BOB", points: 10, status: "Reviewed", rabbitCount: 6, exhibitorCount: 3, source: "Fictional test report" });
  const response = await put(f, data);
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(await fs.readFile(f.filename, "utf8")), data);
  assert.deepEqual(JSON.parse(await fs.readFile(f.filename + ".bak", "utf8")), original);
  await new Promise((resolve) => f.server.close(resolve));
  const restarted = await f.start();
  assert.deepEqual(restarted.initial.data, data);
});

test("simultaneous or stale saves cannot overwrite another window's edits", async (t) => {
  const f = await fixture(t);
  const one = structuredClone(f.initial.data), two = structuredClone(f.initial.data);
  one.households[0].notes = "Demo first writer";
  two.households[0].notes = "Demo second writer";
  const responses = await Promise.all([put(f, one), put(f, two)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  const stored = JSON.parse(await fs.readFile(f.filename, "utf8"));
  assert.ok(["Demo first writer", "Demo second writer"].includes(stored.households[0].notes));
  assert.equal((await put(f, f.initial.data)).status, 409);
});

test("invalid data and cross-origin writes are rejected; private files are not served", async (t) => {
  const f = await fixture(t);
  const before = await fs.readFile(f.filename, "utf8");
  assert.equal((await put(f, { households: [] })).status, 400);
  assert.equal((await fetch(f.url + "/api/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 403);
  assert.equal((await fetch(f.url + "/api/data", { headers: { Origin: "https://example.com" } })).status, 403);
  for (const resource of ["/private-data/club-data.json", "/private-data/club-data.json.bak", "/.git/config", "/server.js"]) {
    assert.equal((await fetch(f.url + resource)).status, 404);
  }
  for (const resource of ["/assets/favicon.png", "/presentation/", "/presentation/slides.js", "/presentation/presentation.css", "/presentation/presentation.js", "/presentation/screenshots/welcome.png"]) {
    assert.equal((await fetch(f.url + resource)).status, 200);
  }
  for (const [script, version] of [["data", "host-brand-2"], ["core", "host-brand-2"], ["admin", "host-brand-2"], ["records", "host-brand-2"], ["public", "host-brand-2"], ["workspaces", "host-brand-2"], ["entries", "host-brand-2"], ["portal", "club-ledgers-1"], ["storage", "hosted-preview-1"]]) {
    const response = await fetch(f.url + `/js/${script}.js?v=${version}`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), await fs.readFile(path.join(__dirname, "..", "js", script + ".js"), "utf8"));
  }
  assert.equal(await fs.readFile(f.filename, "utf8"), before);
});

test("malformed data files stop startup instead of being reset to seed data", async (t) => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "club-hub-invalid-test-"));
  t.after(() => fs.rm(dataDir, { recursive: true }));
  const filename = path.join(dataDir, "club-data.json");
  await fs.writeFile(filename, "{invalid json");
  await assert.rejects(() => createLocalServer({ dataDir }));
  assert.equal(await fs.readFile(filename, "utf8"), "{invalid json");
});
