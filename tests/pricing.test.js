const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../js/data.js");

test("approved introductory service prices are separate from club fees", () => {
  assert.equal(B.SERVICE_PRICING.breedPercent, 10);
  assert.equal(B.SERVICE_PRICING.showEvent, 25);
  assert.equal(B.SERVICE_PRICING.member, 0);
  assert.equal(B.breedServiceFee(12), 1.20);
  assert.equal(B.breedServiceFee(B.membershipFee("Family", 1, "new", "Domestic")), 3);
  assert.equal(B.breedServiceFee(B.membershipFee("Individual", 1, "renew", "Domestic")), 1);
  assert.equal(B.breedServiceFee(0), 0);
  assert.equal(B.breedServiceFee(11.25), 1.13);
  assert.equal(B.buildSeed().club.fees.open, 12);
});

test("service fee calculation rejects invalid monetary input", () => {
  for (const amount of [-1, NaN, Infinity, "12", null]) assert.throws(() => B.breedServiceFee(amount), /nonnegative/);
});
