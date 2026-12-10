const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanPointsTable, sweepsPointsFor } = require("../workflow.js");

test("sweeps points are the base plus the per-rabbit amount times the rabbits shown, matched by award", () => {
  const table = cleanPointsTable([{ award: "BOB", base: 5, perRabbit: 1 }, { award: "1st", base: -1, perRabbit: 1 }, { award: "5th", base: 0.5, perRabbit: 0.25 }]);
  assert.equal(sweepsPointsFor(table, "BOB", 4), 9);
  assert.equal(sweepsPointsFor(table, " bob ", 10), 15);
  assert.equal(sweepsPointsFor(table, "1st", 6), 5);
  assert.equal(sweepsPointsFor(table, "5th", 3), 1.25);
  assert.equal(sweepsPointsFor(table, "1st", 0), 0);
  assert.equal(sweepsPointsFor(table, "BOS", 4), null);
  assert.equal(sweepsPointsFor([], "BOB", 4), null);
});

test("a points table must have clear awards and sensible amounts", () => {
  for (const bad of [
    [{ award: "", base: 1, perRabbit: 1 }],
    [{ award: "BOB", base: "x", perRabbit: 1 }],
    [{ award: "BOB", base: 1, perRabbit: -1 }],
    [{ award: "BOB", base: 5000, perRabbit: 1 }],
    [{ award: "BOB", base: 1, perRabbit: 1 }, { award: "bob", base: 2, perRabbit: 1 }],
    Array.from({ length: 41 }, (_, i) => ({ award: "A" + i, base: 1, perRabbit: 1 })),
    "not a list",
  ]) assert.throws(() => cleanPointsTable(bad));
  assert.deepEqual(cleanPointsTable([{ award: " BOB ", base: "5", perRabbit: "1.006" }]), [{ award: "BOB", base: 5, perRabbit: 1.01 }]);
});
