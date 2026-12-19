const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../js/show-results.js");
const { sweepsPointsFor } = require("../workflow.js");
const { createWorkflow } = require("../workflow.js");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const event = { id: "event", date: "2026-12-01" }, show = { arba: "ZOA1234" };
const registrations = () => Array.from({ length: 5 }, (_, i) => ({
  id: "REG" + (i + 1), catalogId: event.id, householdId: "H" + i % 3, exhibitorId: "P" + i % 3,
  exhibitor: "Exhibitor " + i % 3, email: "exhibitor@example.test", status: "Pending review",
  rabbits: [{ ear: "EAR" + i, breed: "Rhinelander", variety: "Black", className: "Senior", sex: "Buck", shows: [show.arba] }],
}));
const prepared = () => {
  const entries = R.lineup(registrations(), event, show);
  return { entries, input: entries.map((r, i) => ({ ...r, status: "Shown", placement: String(i + 1) })) };
};
const details = { judge: "Test Judge", writer: "Test Writer" };

test("OCR matches ear and exhibitor numbers without guessing unknown or ambiguous rabbits", () => {
  const entries = R.lineup(registrations(), event, show);
  const parsed = R.parsePhoto("EAR0 1 1 BOB\nUNKNOWN 1 2\nEAR1 2 DQ", entries);
  assert.equal(parsed.matched, 2);
  assert.equal(parsed.rows[0].placement, "1");
  assert.equal(parsed.rows[0].specials, "BOB");
  assert.equal(parsed.rows[1].status, "DQ");
  assert.equal(parsed.rows[2].status, "");
  const ambiguous = R.parsePhoto("EAR0 1 1", [...entries, { ...entries[0], key: "other" }]);
  assert.equal(ambiguous.matched, 0);
  assert.equal(ambiguous.ambiguous.length, 1);
});

test("confirmation derives counts, display points and one watermarked leg example per winner", () => {
  const { entries, input } = prepared();
  input[0].specials = "BOB";
  const result = R.confirm(entries, input, details);
  assert.equal(result.rows[0].classCount, 5);
  assert.equal(result.rows[0].classExhibitors, 3);
  assert.equal(result.rows[0].displayPoints, 30);
  assert.equal(result.rows[0].demoLeg, true);
  assert.equal(result.rows.filter((r) => r.demoLeg).length, 1);
  const html = R.documentHtml("Demo legs", R.leg({ hostClub: "Test <club>", show: "Show A", arba: show.arba }, result.rows[0]));
  assert.match(html, /FOR DEMO PURPOSES ONLY/);
  assert.match(html, /NOT AN OFFICIAL ARBA CERTIFICATE/);
  assert.match(html, /Test &lt;club&gt;/);
  assert.match(html, /RabbitClubHub · RCH/);
  assert.match(html, /src="data:image\/png;base64,/);
  assert.doesNotMatch(html, /src="assets\//);
  assert.doesNotMatch(html, /barcode|ShowPro|Easy2Show/i);
});

test("absence changes counts and does not silently award a leg", () => {
  const { entries, input } = prepared();
  input[4].status = "NS";
  input[4].placement = "";
  const result = R.confirm(entries, input, details);
  assert.equal(result.rows[0].classCount, 4);
  assert.equal(result.rows[0].displayPoints, 24);
  assert.equal(result.rows[0].demoLeg, false);
  assert.equal(result.rows[4].displayPoints, 0);
});

test("printable reports group every rabbit by breed without changing results or losing point-review details", () => {
  const { entries, input } = prepared();
  const rows = R.confirm(entries, input, details).rows.slice(0, 3);
  rows[1].breed = "Dutch";
  rows[0].comments = "Judge <note>";
  rows[0].clubPoints = [{ club: "Breed club", points: null, status: "Needs club review" }];
  const before = JSON.stringify(rows);
  const html = R.documentHtml("Show report", R.report({
    hostClub: "Test <club>", show: "Open A", division: "Open", arba: "ZOA1234",
    date: "2026-12-01", city: "Test City", state: "UT", judge: "Test Judge", secretary: "Test Secretary",
  }, rows));
  assert.equal((html.match(/class="report-group"/g) || []).length, 2);
  assert.equal((html.match(/class="report-row"/g) || []).length, 3);
  for (const row of rows) assert.match(html, new RegExp(row.ear));
  assert.match(html, /Test &lt;club&gt;/);
  assert.match(html, /Judge &lt;note&gt;/);
  assert.match(html, /Breed club: Needs club review/);
  assert.match(html, /Test Secretary/);
  assert.equal(JSON.stringify(rows), before);
});

test("confirmation rejects missing reviews, duplicate placements and contradictory specials", () => {
  const { entries, input } = prepared();
  assert.throws(() => R.confirm(entries, input.slice(1), details), /every registered/);
  assert.throws(() => R.confirm(entries, input, { writer: "Writer" }), /judge and writer/);
  input[1].placement = "1";
  assert.throws(() => R.confirm(entries, input, details), /duplicate/);
  input[1].placement = "2";
  input[0].specials = "BOB, BOSB";
  assert.throws(() => R.confirm(entries, input, details), /both BOB and BOSB/);
  input[0].specials = "BOV";
  assert.throws(() => R.confirm(entries.map((r) => ({ ...r, structure: "none" })), input, details), /not judged by variety/);
});

test("starter rules are reviewable and use class counts without changing legacy breed-basis rules", () => {
  const table = R.cleanPointsTable(R.starterPoints());
  assert.equal(sweepsPointsFor(table, "1st Place", 20, 5), 30);
  assert.equal(sweepsPointsFor(table, "1st Place", 20), null);
  assert.equal(sweepsPointsFor([{ award: "BOB", base: 2, perRabbit: 1 }], "BOB", 20), 22);
  assert.throws(() => R.cleanPointsTable([{ award: "BOB", base: 0, perRabbit: 1, basis: "guess" }]), /basis/);
});

test("member result tables show only the signed-in demo household after shared updates", () => {
  const App = { views: {}, actions: {}, clubInfoBound: true, esc: (value) => String(value ?? ""), fmt: (value) => value,
    memberId: () => "H1", household: () => ({ people: [{ id: "P1" }] }), memberNav: () => "",
    db: { showResults: [{ memberId: "P1", ear: "OWN", award: "BOB", variety: "Black" },
      { memberId: "P2", ear: "OTHER", award: "BOB", variety: "Black" }], pointEntries: [], sanctions: [] } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/shared.js"), "utf8"),
    { App, window: { BCH: {}, addEventListener() {} } });
  const html = App.views.myresults().html;
  assert.match(html, /OWN/);
  assert.doesNotMatch(html, /OTHER/);
});

test("confirmed sheets post to the selected breed club and email only each registration's results after commit", async () => {
  const SHOW = "11111111-1111-4111-8111-111111111111", HOST = "22222222-2222-4222-8222-222222222222";
  const BREED = "33333333-3333-4333-8333-333333333333";
  const people = ["44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555", "66666666-6666-4666-8666-666666666666"];
  const log = [];
  let seq = 0, stored;
  const catalog = { id: SHOW, club: "Test Host", date: "2020-01-01" };
  const databaseRegistrations = registrations().map((r, i) => ({ id: r.id, show_id: SHOW, host_club_id: HOST, member_id: people[i % 3],
    data: { ...r, catalogId: SHOW, householdId: people[i % 3], exhibitorId: people[i % 3], email: `entry${i}@example.test` } }));
  const request = { id: "Q1", host_club_id: HOST, breed_club_id: BREED, breed_name: "Test Breed", show_id: SHOW,
    status: "sanctioned", paid: true, show_date: "2020-01-01", host_name: "Test Host",
    shows: [{ arba: show.arba, name: "Show A", type: "Open" }], sanctions: [{ arba: show.arba, number: "TEST" + show.arba }],
    breed_settings: { pointsTable: R.starterPoints() }, host_settings: {} };
  const client = { release() { log.push({ sql: "RELEASE" }); }, async query(sql, params = []) {
    log.push({ sql, params });
    if (sql.includes("FROM rch_shows s JOIN rch_clubs h")) return { rows: [{ id: SHOW, host_club_id: HOST, show_date: "2020-01-01",
      shows: [{ ...show, name: "Show A", type: "Open" }], host_name: "Test Host", host_settings: {}, city: "Test City", state: "UT" }] };
    if (sql.includes("FROM rch_sheet_results")) return { rows: stored ? [{ data: stored }] : [] };
    if (sql.includes("FROM rch_show_registrations WHERE")) return { rows: databaseRegistrations };
    if (sql.includes("FROM rch_clubs c LEFT JOIN")) return { rows: [{ id: HOST, name: "Test Host", workspace: "show", settings: {} }] };
    if (sql.includes("FROM rch_sanction_requests r")) return { rows: [request] };
    if (sql.includes("SELECT nextval")) return { rows: [{ n: ++seq }] };
    if (sql.includes("SELECT to_char(m.dob")) return { rows: [{ active: true, joined: "2019-01-01", expires: "2030-01-01" }] };
    if (sql.includes("INSERT INTO rch_sheet_results")) stored = JSON.parse(params[3]);
    return { rows: [], rowCount: 1 };
  } };
  const mailer = { send: async (message) => { log.push({ sql: "SEND", message }); return { status: "sent" }; } };
  const workflow = createWorkflow({ connect: async () => client }, Error, mailer);
  const entries = R.lineup(databaseRegistrations.map((r) => r.data), catalog, show);
  const body = { showId: SHOW, arba: show.arba, ...details, routes: { Rhinelander: "Q1" },
    rows: entries.map((r, i) => ({ ...r, status: "Shown", placement: String(i + 1) })) };
  const result = await workflow.operate({ workspace: "show", club_id: HOST }, "confirmSheetResults", body);
  assert.equal(result.saved, 5);
  assert.equal(result.pointsPosted, 5);
  assert.deepEqual(result.email, { sent: 5, failed: 0, unconfigured: 0 });
  assert.equal(stored.rows[0].demoLeg, true);
  assert.equal(log.filter((x) => x.sql.includes("INSERT INTO rch_point_entries")).length, 5);
  const sends = log.filter((x) => x.sql === "SEND");
  assert.ok(log.findIndex((x) => x.sql === "COMMIT") < log.findIndex((x) => x.sql === "SEND"));
  for (const [i, send] of sends.entries()) {
    assert.equal(send.message.to, `entry${i}@example.test`);
    assert.match(send.message.attachments[0].content, new RegExp("EAR" + i));
    assert.doesNotMatch(send.message.attachments[0].content, new RegExp("EAR" + (i + 1) % 5));
  }
  await assert.rejects(() => workflow.operate({ workspace: "show", club_id: HOST }, "confirmSheetResults", body), /already confirmed/);
  await assert.rejects(() => workflow.operate({ workspace: "member", member_id: people[0] }, "confirmSheetResults", body), /cannot do that/);
});
