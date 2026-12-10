const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");

test("every published domestic and foreign new/renewal fee is exact", () => {
  const club = B.buildSeed().club;
  const expected = {
    Domestic: { Individual: [15, 10, 30, 25], Youth: [11, 6, 20, 15], "Husband/Wife": [20, 15, 45, 40], Family: [30, 25, 75, 70] },
    Foreign: { Individual: [25, 20, 55, 50], Youth: [20, 15, 45, 40], "Husband/Wife": [30, 25, 75, 70], Family: [40, 35, 95, 90] },
  };
  for (const [region, plans] of Object.entries(expected)) {
    for (const [plan, fees] of Object.entries(plans)) {
      assert.equal(B.membershipFee(club, plan, 1, "new", region), fees[0]);
      assert.equal(B.membershipFee(club, plan, 1, "renew", region), fees[1]);
      assert.equal(B.membershipFee(club, plan, 3, "new", region), fees[2]);
      assert.equal(B.membershipFee(club, plan, 3, "renew", region), fees[3]);
    }
  }
});

test("unsupported terms, plans, actions and regions cannot silently charge zero", () => {
  const club = B.buildSeed().club;
  for (const args of [
    ["Family", 2, "new", "Domestic"], ["Family", "1", "new", "Domestic"],
    ["Partnership", 1, "renew", "Domestic"], ["Life", 1, "new", "Domestic"],
    ["Complimentary", 1, "new", "Domestic"], ["Family", 1, "other", "Domestic"],
    ["Family", 1, "new", "Unknown"],
  ]) assert.throws(() => B.membershipFee(club, ...args), /Select a valid|has not set the fee/);
  assert.throws(() => B.membershipFee({}, "Family", 1, "new", "Domestic"), /has not set its membership fees/);
});

test("membership household limits match the published plans", () => {
  const adult = { name: "Demo adult", division: "Adult" };
  const youth = { name: "Demo youth", division: "Youth" };
  assert.equal(B.membershipPeopleError("Individual", [adult]), "");
  assert.equal(B.membershipPeopleError("Youth", [youth]), "");
  assert.equal(B.membershipPeopleError("Husband/Wife", [adult, adult]), "");
  assert.equal(B.membershipPeopleError("Family", [adult, adult, youth, youth, youth]), "");
  assert.ok(B.membershipPeopleError("Family", [adult]));
  assert.ok(B.membershipPeopleError("Family", [adult, adult, youth, youth, youth, youth]));
  assert.ok(B.membershipPeopleError("Husband/Wife", [adult, youth]));
  assert.ok(B.membershipPeopleError("Youth", [adult]));
  assert.ok(B.membershipPeopleError("Individual", [{ name: "", division: "Adult" }]));
});

test("historical sample payments remain their recorded amounts", () => {
  const seed = B.buildSeed();
  assert.equal(seed.payments.find((p) => p.householdId === "H1").amount, 25);
  assert.equal(seed.payments.find((p) => p.householdId === "H4").amount, 250);
});
