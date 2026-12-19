(function (root) {
  const breeds = typeof module !== "undefined" && module.exports ? require("./breeds.js") : root.BCH;
  const norm = (value) => String(value || "").trim().toUpperCase();
  const awards = ["BOV", "BOSV", "BOG", "BOSG", "BOB", "BOSB", "BIS", "RIS", "BEST4", "BEST6"];
  const starterPoints = () => [6, 4, 3, 2, 1].map((perRabbit, i) => ({ award: `${i + 1}${["st", "nd", "rd", "th", "th"][i]} Place`, base: 0, perRabbit, basis: "class" }));
  function cleanPointsTable(list) {
    if (!Array.isArray(list) || list.length > 40) throw new Error("Enter up to 40 awards in the sweeps points table.");
    const seen = new Set();
    return list.map((row) => {
      const award = typeof row?.award === "string" ? row.award.trim() : "";
      const base = Number(row?.base), perRabbit = Number(row?.perRabbit);
      if (!award || award.length > 40 || /[\u0000-\u001f\u007f]/.test(award)) throw new Error("Each row needs an award of at most 40 characters, such as BOB or 1st.");
      if (!Number.isFinite(base) || base < -1000 || base > 1000 || !Number.isFinite(perRabbit) || perRabbit < 0 || perRabbit > 100) throw new Error(`Check the points for ${award}.`);
      if (seen.has(award.toLowerCase())) throw new Error(`${award} is listed twice.`);
      if (row.basis !== undefined && !["breed", "class", "award"].includes(row.basis)) throw new Error(`Choose a points count basis for ${award}.`);
      seen.add(award.toLowerCase());
      return { award, base: Math.round(base * 100) / 100, perRabbit: Math.round(perRabbit * 100) / 100, ...(row.basis ? { basis: row.basis } : {}) };
    });
  }
  const classKey = (row) => [row.breed, row.group, row.showVariety, row.className, row.sex].map(norm).join("|");
  function lineup(registrations, event, show) {
    const numbers = new Map();
    const ordered = registrations.filter((r) => r.catalogId === event.id).slice().sort((a, b) =>
      (Number(String(a.id).replace(/\D/g, "")) || 0) - (Number(String(b.id).replace(/\D/g, "")) || 0) || String(a.id).localeCompare(String(b.id)));
    for (const r of ordered) {
      const who = r.householdId + "|" + r.exhibitorId;
      if (!numbers.has(who)) numbers.set(who, numbers.size + 1);
    }
    return ordered.filter((r) => r.status !== "Withdrawn").flatMap((r) => r.rabbits.filter((rabbit) => rabbit.shows.includes(show.arba)).map((rabbit) => {
      const division = breeds.showDivision(rabbit.breed, rabbit.variety);
      return {
        key: r.id + "|" + norm(rabbit.ear), registrationId: r.id, memberId: r.exhibitorId, householdId: r.householdId,
        exhibitor: r.exhibitor, email: r.email || "", number: numbers.get(r.householdId + "|" + r.exhibitorId),
        ear: norm(rabbit.ear), breed: division.breed, variety: rabbit.variety, group: division.group,
        showVariety: division.variety, structure: division.structure, classes: division.classes,
        className: rabbit.className, sex: rabbit.sex, status: "", placement: "", specials: "", comments: "",
      };
    }));
  }
  function parsePhoto(text, entries) {
    const rows = entries.map((entry) => ({ ...entry }));
    let matched = 0;
    const ambiguous = [];
    for (const line of String(text).split(/\r?\n/)) {
      const tokens = norm(line).split(/[\s|]+/).filter(Boolean);
      const hits = rows.filter((r) => tokens.includes(r.ear) && tokens.includes(String(r.number)));
      if (hits.length !== 1) {
        if (hits.length > 1) ambiguous.push(line);
        continue;
      }
      const row = hits[0];
      const earIndex = tokens.indexOf(row.ear);
      if (tokens[earIndex + 1] !== String(row.number)) {
        ambiguous.push(line);
        continue;
      }
      const tail = tokens.slice(earIndex + 2);
      const placement = tail.find((token) => /^(?:[1-9]\d*|NS|DQ|UWA)$/.test(token));
      if (!placement || row.status) {
        ambiguous.push(line);
        continue;
      }
      row.status = /^\d+$/.test(placement) ? "Shown" : placement;
      row.placement = row.status === "Shown" ? placement : "";
      row.specials = tail.filter((token) => awards.includes(token)).join(", ");
      matched++;
    }
    return { rows, matched, ambiguous };
  }
  function scopeFor(row, award, entries) {
    const breed = entries.filter((r) => norm(r.breed) === norm(row.breed));
    if (award === "1st Place") return entries.filter((r) => classKey(r) === classKey(row));
    if (award === "BIS" || award === "RIS") return entries;
    if (award === "BEST4" || award === "BEST6") return entries.filter((r) => r.classes === (award === "BEST4" ? 4 : 6));
    let pool = breed;
    if (/V$/.test(award)) pool = pool.filter((r) => norm(r.group) === norm(row.group) && norm(r.showVariety) === norm(row.showVariety));
    else if (/G$/.test(award)) pool = pool.filter((r) => norm(r.group) === norm(row.group));
    if (award.startsWith("BOS")) pool = pool.filter((r) => r.sex === row.sex);
    return pool;
  }
  function confirm(entries, input, details) {
    if (!details || !String(details.judge || "").trim() || !String(details.writer || "").trim()) throw new Error("Enter the judge and writer.");
    if (!Array.isArray(input) || input.length !== entries.length || !entries.length) throw new Error("Review every registered rabbit in this breed.");
    const byKey = new Map(input.map((r) => [r.key, r]));
    if (byKey.size !== entries.length) throw new Error("A rabbit is listed twice or missing from the review.");
    const rows = entries.map((entry) => {
      const r = byKey.get(entry.key);
      if (!r || !["Shown", "NS", "DQ", "UWA"].includes(r.status)) throw new Error(`Choose shown, no show, disqualified or unworthy for ear ${entry.ear}.`);
      const placement = r.placement === "" ? null : Number(r.placement);
      if (r.status === "Shown" && (!Number.isSafeInteger(placement) || placement < 1)) throw new Error(`Enter the placement for ear ${entry.ear}.`);
      if (r.status !== "Shown" && r.placement !== "" && r.placement !== null && r.placement !== undefined) throw new Error(`Remove the placement for ${r.status} ear ${entry.ear}.`);
      const specials = norm(r.specials).split(/[\s,]+/).filter(Boolean);
      if (specials.some((s) => !awards.includes(s)) || new Set(specials).size !== specials.length) throw new Error(`Check the specials for ear ${entry.ear}. Use ${awards.join(", ")}.`);
      if (specials.length && (r.status !== "Shown" || placement !== 1)) throw new Error(`Only a first-place shown rabbit can receive specials: ear ${entry.ear}.`);
      if (specials.length && /pre.?junior|meat|fur|wool/i.test(entry.className)) throw new Error(`Check the special-class award rules for ear ${entry.ear} before recording specials.`);
      for (const [best, opposite] of [["BOV", "BOSV"], ["BOG", "BOSG"], ["BOB", "BOSB"], ["BIS", "RIS"]]) {
        if (specials.includes(best) && specials.includes(opposite)) throw new Error(`Ear ${entry.ear} cannot receive both ${best} and ${opposite}.`);
      }
      if (specials.some((s) => /V$/.test(s)) && !["variety", "groupvariety"].includes(entry.structure)) throw new Error(`This breed is not judged by variety: ear ${entry.ear}.`);
      if (specials.some((s) => /G$/.test(s)) && !["group", "groupvariety"].includes(entry.structure)) throw new Error(`This breed is not judged by group: ear ${entry.ear}.`);
      if (specials.includes("BEST4") && entry.classes !== 4 || specials.includes("BEST6") && entry.classes !== 6) throw new Error(`Check the four/six-class award for ear ${entry.ear}.`);
      const comments = String(r.comments || "").trim();
      if (comments.length > 2000) throw new Error("Comments must be 2,000 characters or fewer.");
      return { ...entry, status: r.status, placement: r.status === "Shown" ? placement : null, specials, comments };
    });
    const judged = rows.filter((r) => r.status !== "NS");
    const places = new Set(), winners = new Set();
    for (const r of rows.filter((r) => r.status === "Shown")) {
      const pool = judged.filter((x) => classKey(x) === classKey(r));
      const key = classKey(r) + "|" + r.placement;
      if (r.placement > pool.length || places.has(key)) throw new Error(`Check the class placements for ear ${r.ear}: duplicate or out-of-range placement.`);
      places.add(key);
      for (const award of r.specials) {
        const scope = scopeFor(r, award, judged);
        const winKey = award + "|" + scope.map((x) => x.key).sort().join(",");
        if (winners.has(winKey)) throw new Error(`More than one rabbit has ${award} in the same award group.`);
        winners.add(winKey);
      }
    }
    for (const r of rows) {
      for (const [best, opposite] of [["BOV", "BOSV"], ["BOG", "BOSG"], ["BOB", "BOSB"]]) {
        if (!r.specials.includes(opposite)) continue;
        const sameScope = scopeFor(r, best, judged);
        const bestWinner = sameScope.find((x) => x.specials.includes(best));
        if (!bestWinner || bestWinner.sex === r.sex) throw new Error(`Check ${opposite} for ear ${r.ear}: the ${best} winner must be of the opposite sex.`);
      }
      const pool = judged.filter((x) => classKey(x) === classKey(r));
      r.classCount = pool.length;
      r.classExhibitors = new Set(pool.map((x) => x.householdId + "|" + x.memberId)).size;
      const standardClass = !/pre.?junior|meat|fur|wool/i.test(r.className);
      r.displayPoints = standardClass && r.status === "Shown" && r.placement <= 5 ? [6, 4, 3, 2, 1][r.placement - 1] * pool.length : 0;
      r.wins = standardClass && r.status === "Shown" ? [
        ...(r.placement === 1 ? ["1st Place"] : []), ...r.specials,
      ].map((award) => {
        const scope = scopeFor(r, award, judged);
        return { award, rabbitCount: scope.length, exhibitorCount: new Set(scope.map((x) => x.householdId + "|" + x.memberId)).size };
      }) : [];
      r.demoLeg = r.classes > 0 && r.wins.some((w) => w.rabbitCount >= 5 && w.exhibitorCount >= 3);
    }
    return { judge: String(details.judge).trim().slice(0, 200), writer: String(details.writer).trim().slice(0, 200), rows };
  }
  const escape = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const documentStyles = () => `body{font:14px/1.4 Arial,sans-serif;color:#302d29;margin:16px;background:#f3f4f5}.result-document{position:relative;isolation:isolate;border:1px solid #c8cbd0;border-radius:4px;background:#fff;padding:14px;margin-bottom:16px;overflow:hidden;break-inside:avoid}.result-document>h2{font-size:18px;margin:0 0 8px;padding-bottom:8px;border-bottom:2px solid #4a4b4d}.result-document>p{margin:6px 0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c8cbd0;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eef0f2;font-weight:600}tbody tr:nth-child(even){background:#f8f9fa}td.num{text-align:right;font-variant-numeric:tabular-nums}.show-report table{min-width:760px}.demo-watermark{position:absolute;inset:0;display:grid;place-items:center;transform:rotate(-20deg);font:bold clamp(22px,5vw,48px) Arial,sans-serif;color:#888;opacity:.3;pointer-events:none;z-index:-1;text-align:center}.demo-leg{break-inside:avoid}@media screen{.result-document{overflow-x:auto}}@media print{body{margin:0;background:#fff}.result-document{margin:0 0 16px;border-color:#888;border-radius:0}th,td{border-color:#888;font-size:10px;padding:4px;print-color-adjust:exact}.show-report table{min-width:0;table-layout:fixed}.demo-leg{break-after:page}}`;
  const documentHtml = (title, html) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${documentStyles()}</style></head><body>${html}</body></html>`;
  const report = (b, rows) => `<section class="result-document show-report"><h2>${escape(b.hostClub)} — Show report</h2><p>${escape(rows[0].exhibitor)}</p>
<p>${escape(b.show)} · ${escape(b.division)} · ARBA ${escape(b.arba)} · ${escape(b.date)} · ${escape(b.city)}, ${escape(b.state)}</p>
<p>Judge: ${escape(b.judge)} · Secretary: ${escape(b.secretary)}</p><table><thead><tr><th>Ear #</th><th>Breed / variety</th><th>Class</th><th>Place</th><th>Class rabbits / exhibitors</th><th>Specials</th><th>Display points</th><th>Club points</th><th>Comments</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escape(r.ear)}</td><td>${escape(r.breed)}<br>${escape(r.variety)}</td><td>${escape(r.className)} ${escape(r.sex)}</td><td class="num">${r.placement || escape(r.status)}</td><td class="num">${r.classCount} / ${r.classExhibitors}</td><td>${escape(r.specials.join(", "))}</td><td class="num">${r.displayPoints}</td><td>${(r.clubPoints || []).map((p) => `${escape(p.club)}: ${p.points === null ? escape(p.status) : p.points}`).join("<br>")}</td><td>${escape(r.comments)}</td></tr>`).join("")}</tbody></table></section>`;
  const leg = (b, r) => `<section class="result-document demo-leg"><div class="demo-watermark" aria-hidden="true">FOR DEMO PURPOSES ONLY</div>
<h2>Example leg of grand champion</h2><p><b>DEMO ONLY — NOT AN OFFICIAL ARBA CERTIFICATE</b></p>
<p>Exhibitor #${r.number} · ${escape(r.exhibitor)} · Ear #${escape(r.ear)}</p><p>${escape(r.breed)} · ${escape(r.variety)} · ${escape(r.className)} ${escape(r.sex)}</p>
<p>Born: ____________________ · Registration #: ____________________</p>
<p>${escape(b.hostClub)} · ${escape(b.show)} (${escape(b.division)}) · ARBA sanction ${escape(b.arba)}</p>
<p>${escape(b.date)} · ${escape(b.city)}, ${escape(b.state)} · Judge: ${escape(b.judge)}</p>
<table><thead><tr><th>Win</th><th>Animals</th><th>Exhibitors</th></tr></thead><tbody>${r.wins.map((w) => `<tr><td>${escape(w.award)}</td><td class="num">${w.rabbitCount}</td><td class="num">${w.exhibitorCount}</td></tr>`).join("")}</tbody></table>
<p>Secretary: ${escape(b.secretary)} · ${escape(b.secretaryEmail)}</p></section>`;
  const api = { lineup, parsePhoto, confirm, starterPoints, cleanPointsTable, classKey, awards, report, leg, documentHtml };
  root.RCHResults = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
