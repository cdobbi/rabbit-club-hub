const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const slides = require("../presentation/slides.js");

test("presentation covers all pages with local screenshots", () => {
  assert.equal(slides.length, 35);
  assert.ok(slides.some((s) => s.section === "HostClubHub"));
  assert.ok(slides.every((s) => !JSON.stringify(s).includes("ShowClubHub")));
  assert.equal(slides[1].image, "screenshots/signin-member.png");
  assert.ok(!slides.some((s) => /clubminutes|secretary\.png|showsecretary/.test(s.image)));
  for (const [workspace, dashboard] of [["member", "me"], ["show", "showadmin"], ["breed", "admin"]]) {
    const signIn = slides.findIndex((s) => s.image === `screenshots/signin-${workspace}.png`);
    assert.equal(slides[signIn + 1].image, `screenshots/${dashboard}.png`);
  }
  assert.equal(new Set(slides.map((s) => s.image)).size, slides.length);
  for (const slide of slides) {
    assert.ok(slide.title && slide.description);
    assert.equal(typeof slide.boundary, "string");
    assert.match(slide.image, /^screenshots\/[a-zA-Z0-9-]+\.png$/);
    const png = fs.readFileSync(path.join(__dirname, "..", "presentation", slide.image));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.ok(png.readUInt32BE(16) >= 900, slide.image + " must capture a readable page width");
    const height = png.readUInt32BE(20);
    if (slide.image === "screenshots/welcome.png") {
      assert.ok(height >= 500 && height <= 850, "welcome screenshot must show the compact page");
    } else {
      assert.ok(height >= 700, slide.image + " must capture the page");
    }
  }
});

test("refreshed presentation images use a new cache version", () => {
  const presentationDir = path.join(__dirname, "..", "presentation");
  const html = fs.readFileSync(path.join(presentationDir, "index.html"), "utf8");
  const script = fs.readFileSync(path.join(presentationDir, "presentation.js"), "utf8");
  assert.match(html, /presentation\.js\?v=workspace-2/);
  assert.match(script, /\?v=workspace-2/);
});

test("workspace presentations contain their own slides and the host email slide", () => {
  for (const workspace of ["show", "breed", "member"]) {
    const selected = global.presentationSlidesFor(workspace);
    assert.ok(selected.length);
    assert.equal(selected[0].image, `screenshots/signin-${workspace}.png`);
    assert.ok(selected.every((slide) => slide.theme === workspace || (workspace === "show" && slide.image === "screenshots/email.png")));
    assert.equal(selected.some((slide) => slide.image === "screenshots/email.png"), workspace === "show");
  }
  assert.equal(global.presentationSlidesFor(null), slides);
  assert.throws(() => global.presentationSlidesFor("unknown"), /Unknown workspace/);
});
