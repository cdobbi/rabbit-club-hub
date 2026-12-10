const test = require("node:test");
const assert = require("node:assert/strict");
const { hostClubSection } = require("../workflow.js");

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
