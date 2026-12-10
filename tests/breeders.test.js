const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");

const listing = () => ({
  id: "TEST-B1", name: "Directory Test", rabbitry: "Test Rabbitry", city: "Test City", state: "UT",
  email: "directory@example.com", phone: "555-0100", origin: "actual-public",
  source: "https://example.com/directory", importedOn: "2026-11-07",
});

test("fresh seed and legacy databases have no fictional breeders", () => {
  const seed = B.buildSeed();
  assert.deepEqual(seed.breeders, []);
  delete seed.breeders;
  B.ensureWorkspaces(seed);
  assert.deepEqual(seed.breeders, []);
  assert.ok(seed.memberResults.length);
  assert.ok(seed.clubBusiness.length);
});

test("actual public listings and provenance survive validation and JSON round trip", () => {
  const db = B.buildSeed();
  db.breeders = [listing()];
  db.breederSource = { origin: "actual-public", url: "https://example.com/directory", importedOn: "2026-11-07" };
  const result = B.validateDatabase(JSON.parse(JSON.stringify(db)));
  assert.deepEqual(result, db);
  assert.equal(result.breeders[0].phone, "555-0100");
});

test("demo reset keeps imported breeders without linking them to fictional memberships", () => {
  const db = B.buildSeed();
  db.breeders = [listing()];
  db.breederSource = { importedOn: "2026-11-07", count: 1 };
  const reset = B.resetDemoRecords(db);
  assert.deepEqual(reset.breeders, db.breeders);
  assert.deepEqual(reset.breederSource, db.breederSource);
  assert.notEqual(reset.breeders, db.breeders);
  assert.ok(!reset.households.some((h) => h.email === db.breeders[0].email));
});

test("invalid, duplicate or fictional breeder listings are rejected", () => {
  for (const breeders of [
    {}, [Object.assign(listing(), { origin: "seed" })],
    [Object.assign(listing(), { email: "invalid" })], [listing(), listing()],
  ]) {
    const db = B.buildSeed();
    db.breeders = breeders;
    assert.throws(() => B.validateDatabase(db), /Breeders must/);
  }
});
