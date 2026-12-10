const test = require("node:test");
const assert = require("node:assert/strict");
require("./fixtures/sample-seed.js").install();
const B = require("../js/data.js");
const fs = require("node:fs");
const vm = require("node:vm");

test("approved introductory service prices are separate from club fees", () => {
  assert.equal(B.SERVICE_PRICING.breedPercent, 12.5);
  assert.equal(B.SERVICE_PRICING.breedStandardPercent, 20);
  assert.equal(B.SERVICE_PRICING.breedIntroYears, 1);
  assert.equal(B.SERVICE_PRICING.showEvent, 49);
  assert.equal(B.SERVICE_PRICING.showStandardEvent, 110);
  assert.equal(B.SERVICE_PRICING.showIntroYears, 3);
  assert.equal(B.SERVICE_PRICING.launchInMonths, 6);
  assert.equal(B.SERVICE_PRICING.member, 0);
  assert.equal(B.breedServiceFee(12), 1.50);
  const club = B.buildSeed().club;
  assert.equal(B.breedServiceFee(B.membershipFee(club, "Family", 1, "new", "Domestic")), 3.75);
  assert.equal(B.breedServiceFee(B.membershipFee(club, "Individual", 1, "renew", "Domestic")), 1.25);
  assert.equal(B.breedServiceFee(0), 0);
  assert.equal(B.breedServiceFee(11.25), 1.41);
  assert.equal(B.buildSeed().club.fees.open, 12);
});

test("service fee calculation rejects invalid monetary input", () => {
  for (const amount of [-1, NaN, Infinity, "12", null]) assert.throws(() => B.breedServiceFee(amount), /nonnegative/);
});

test("customer pricing states both rates and terms without conversational comparisons", () => {
  const App = { views: {}, actions: {}, db: B.buildSeed(), esc: (value) => value };
  const context = { window: { BCH: B }, App };
  for (const name of ["workspaces", "portal"]) vm.runInNewContext(fs.readFileSync(require.resolve("../js/" + name + ".js"), "utf8"), context);
  const html = App.views.pricing().html;
  assert.match(App.views.welcome().html, /Host club secretary/);
  assert.match(App.views.welcome().html, /HostClubHub/);
  assert.match(html, /Host club/);
  assert.match(html, /HostClubHub/);
  assert.doesNotMatch(html, /area show club/i);
  for (const text of ["$49", "3 years", "$110", "12.5%", "1 year", "20%", "paid dues &amp; sanction fees processed", "about 6 months", "Introductory periods begin at production launch", "Free"]) assert.ok(html.includes(text), text);
  assert.ok(!/you described|25% arrangement|wage benchmark|proposed app fee|Copilot|not implemented/.test(html));
  assert.doesNotMatch(html, /No sign-ups or payments are processed here/);
});
