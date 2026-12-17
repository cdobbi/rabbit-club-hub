const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanPointsTable, sweepsPointsFor, createWorkflow } = require("../workflow.js");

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

function outcomesWorkflow(pointsTable = []) {
  const saved = [];
  let seq = 0;
  const request = {
    id: "Q1", host_club_id: "host", breed_club_id: "breed", status: "sanctioned", show_date: "2020-01-01", host_name: "Host",
    shows: [{ arba: "A1", name: "Show A", type: "Open" }], sanctions: [], breed_settings: { pointsTable }, host_settings: {},
  };
  const client = {
    release() {},
    async query(sql, params = []) {
      if (/FOR UPDATE OF r/.test(sql)) return { rows: [request] };
      if (/SELECT id FROM rch_members/.test(sql)) return { rows: [{ id: params[0] }] };
      if (/FROM rch_show_results WHERE request_id/.test(sql)) return { rows: saved.map((x) => ({ ...x })) };
      if (/nextval/.test(sql)) return { rows: [{ n: ++seq }] };
      if (/INSERT INTO rch_show_results/.test(sql)) {
        saved.push({ arba: params[5], member_id: params[4], variety: params[8], ear: params[9], award: params[10], rabbitCount: params[11], exhibitorCount: params[12] });
      }
      return { rows: [] };
    },
  };
  const { operate } = createWorkflow({ connect: async () => client }, Error);
  const account = { workspace: "show", club_id: "host" };
  return { saved, enter: (body) => operate(account, "enterOutcomes", { requestId: "Q1", ...body }) };
}

const outcome = (extra = {}) => ({ memberId: "m1", arba: "A1", variety: "Black", ear: "A214", award: "BOB", rabbitCount: 14, exhibitorCount: 6, ...extra });

test("an identical result already saved needs the host's confirmation and nothing is written until then", async () => {
  const { saved, enter } = outcomesWorkflow();
  assert.equal((await enter({ rows: [outcome()] })).saved, 1);
  const again = await enter({ rows: [outcome({ ear: "a214", award: "bob" }), outcome({ ear: "B1", award: "1st" })] });
  assert.deepEqual(again, { saved: 0, duplicates: [0] });
  assert.equal(saved.length, 1);
  assert.equal((await enter({ rows: [outcome(), outcome({ ear: "B1", award: "1st" })], confirmedDuplicates: [0] })).saved, 2);
  assert.equal(saved.length, 3);
});

test("identical rows in one submission are flagged and a different award for the same rabbit is not", async () => {
  const { saved, enter } = outcomesWorkflow();
  const rows = [outcome(), outcome({ award: "BOS" }), outcome()];
  assert.deepEqual(await enter({ rows }), { saved: 0, duplicates: [2] });
  assert.equal(saved.length, 0);
  assert.equal((await enter({ rows, confirmedDuplicates: [2] })).saved, 3);
});

test("a confirmation covers only the rows the host confirmed", async () => {
  const { saved, enter } = outcomesWorkflow();
  await enter({ rows: [outcome()] });
  const rows = [outcome(), outcome({ ear: "C3" }), outcome({ ear: "C3" })];
  assert.deepEqual(await enter({ rows, confirmedDuplicates: [0] }), { saved: 0, duplicates: [2] });
  assert.equal(saved.length, 1);
});

test("results that cannot be posted automatically are counted for points review", async () => {
  const { enter } = outcomesWorkflow([{ award: "BOB", base: 5, perRabbit: 1 }]);
  const result = await enter({ rows: [outcome({ award: "Unlisted award" })] });
  assert.equal(result.saved, 1);
  assert.equal(result.pointsPosted, 0);
  assert.equal(result.pointsForReview, 1);
  assert.equal((await outcomesWorkflow().enter({ rows: [outcome()] })).pointsForReview, 0);
});
