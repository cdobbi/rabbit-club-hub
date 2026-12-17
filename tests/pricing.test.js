const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");
const fs = require("node:fs");
const vm = require("node:vm");

test("service prices are separate from club fees", () => {
  assert.equal(B.breedServiceFee(12), 2.16);
  const club = B.buildSeed().club;
  assert.equal(B.breedServiceFee(B.membershipFee(club, "Family", 1, "new", "Domestic")), 5.40);
  assert.equal(B.breedServiceFee(B.membershipFee(club, "Individual", 1, "renew", "Domestic")), 1.80);
  assert.equal(B.breedServiceFee(0), 0);
  assert.equal(B.breedServiceFee(11.25), 2.03);
  assert.equal(B.buildSeed().club.fees.open, 12);
});

test("service fee calculation rejects invalid monetary input", () => {
  for (const amount of [-1, NaN, Infinity, "12", null]) assert.throws(() => B.breedServiceFee(amount), /nonnegative/);
});

test("customer pricing states current rates and terms", () => {
  const App = { views: {}, actions: {}, db: B.buildSeed(), esc: (value) => value };
  const context = { window: { BCH: B }, App };
  for (const name of ["workspaces", "portal"]) vm.runInNewContext(fs.readFileSync(require.resolve("../js/" + name + ".js"), "utf8"), context);
  const html = App.views.pricing().html;
  assert.match(App.views.welcome().html, /Host club secretary/);
  assert.match(App.views.welcome().html, /HostClubHub/);
  assert.match(html, /Host club/);
  assert.match(html, /HostClubHub/);
  assert.doesNotMatch(html, /area show club/i);
  for (const text of ["18%", "paid dues &amp; sanction fees processed", "July 2027", "Show pricing to be determined", "Free"]) assert.ok(html.includes(text), text);
});
