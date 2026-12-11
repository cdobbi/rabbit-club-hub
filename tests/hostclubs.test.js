const test = require("node:test");
const assert = require("node:assert/strict");
const { hostClubSection, nationalClubs } = require("../workflow.js");

test("rabbit clubs and rabbit specialty clubs go to the breed section; other clubs stay host clubs", () => {
  for (const [name, type, section] of [
    ["OHIO CHECKERED GIANT RABBIT CLUB", "State Specialty", "breed"],
    ["ACADIANA RABBIT CLUB", "Local", "breed"],
    ["INDIANA MINI LOP CLUB", "State Specialty", "breed"],
    ["GRAND CANYON STATE CAVY CLUB", "State Specialty", "host"],
    ["CLAY COUNTY FAIR", "Fair", "host"],
    ["INDIANA STATE RBA", "State", "host"],
    ["CENTRAL STATES NOMADS RBA", "Show Circuit", "host"],
  ]) assert.equal(hostClubSection({ name, type }), section, name);
});

test("national club cards use verified fallback logos only when no logo is stored", async () => {
  const rows = [
    { name: "American Chinchilla Rabbit Breeders Assoc.", logo_url: null },
    { name: "Champagne d'Argent Rabbit Federation", logo_url: null },
    { name: "American Chinchilla Rabbit Breeders Assoc.", logo_url: "https://example.com/club-logo.png" },
    { name: "Another club", logo_url: null },
  ];
  const clubs = await nationalClubs({ query: async () => ({ rows }) }, false);
  assert.equal(clubs[0].logo, "https://www.acrba.net/img/logo.webp");
  assert.equal(clubs[1].logo, "https://www.cdarf.us/uploads/b/91d3b3a0-1a90-11ed-9585-c3bcd04615ee/good%20CDARF%20logo.jpg");
  assert.equal(clubs[2].logo, "https://example.com/club-logo.png");
  assert.equal(clubs[3].logo, null);
});
