(function () {
  const R = window.RCHResults, B = window.BCH, esc = App.esc;
  const live = () => !!App.auth?.enabled;
  const host = () => App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0];
  const bundles = () => App.db.sheetResults || [];
  const memberRows = (bundle) => bundle.rows.filter((r) => r.householdId === App.memberId() || r.memberId === App.memberId());
  const requests = () => [...App.db.events, ...App.db.demoBreedClubs.flatMap((c) => c.events)];
  const selected = () => {
    const c = host();
    const options = c ? App.db.showCatalog.filter((e) => e.club === c.name).flatMap((event) => event.shows.map((show) => ({ event, show, key: event.id + "|" + show.arba }))) : [];
    return options.find((o) => o.key === App.ui.sheetShow);
  };
  App.sheetResult = (event, show, entry) => bundles().find((b) => b.showId === event.id && b.arba === show.arba)?.rows
    .find((r) => r.ear === String(entry.ear).trim().toUpperCase() && r.number === entry.number);
  App.sheetDetails = (event, show) => bundles().find((b) => b.showId === event.id && b.arba === show.arba);
  const link = (route, text) => `<a href="#${route}" data-go="${route}">${text}</a>`;
  const statusOptions = (value) => [["", "Choose status"], ["Shown", "Shown"], ["NS", "No show"], ["DQ", "Disqualified"], ["UWA", "Unworthy of award"]]
    .map(([id, label]) => `<option value="${id}" ${id === value ? "selected" : ""}>${label}</option>`).join("");
  const issue = (message) => ({ workspace: "show", area: "showentries", title: "Review show results", html: `<h1>Review show results</h1><p class="err" role="alert">${esc(message)}</p>${link("secretarydesk", "Secretary desk")}` });
  App.views.sheetreview = () => {
    const context = selected();
    if (!context) return issue("Choose a show in the Secretary desk first.");
    const { event, show, key } = context;
    if (event.date > App.today()) return issue("Results can be confirmed after the show date.");
    if (bundles().some((b) => b.showId === event.id && b.arba === show.arba)) return issue("Results for this show are already confirmed. Open its exhibitor reports from the Secretary desk.");
    const entries = R.lineup(App.db.registrations, event, show);
    if (!entries.length) return issue("No rabbits are registered for this show.");
    const draft = App.ui.sheetReview?.key === key ? App.ui.sheetReview : (App.ui.sheetReview = { key, rows: entries, judge: "", writer: "", routes: {}, text: "", matched: 0 });
    const eligible = requests().filter((r) => r.catalogId === event.id && r.status === "sanctioned" && r.paid && r.shows.some((s) => s.arba === show.arba));
    const edit = (i, field, label, attrs = "") => `<label>${label}<input ${attrs} value="${esc(draft.rows[i][field])}" oninput="App.ui.sheetReview.rows[${i}].${field}=this.value"></label>`;
    return { workspace: "show", area: "showentries", title: "Review show results", html: `<h1>Review show results</h1>
<p>${esc(event.club)} · ${esc(show.name)} · ${esc(show.arba)} · ${App.fmt(event.date)}</p>
<div class="card"><label>Control sheet photo<input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onchange="App.actions.readControlPhoto(this)" ${draft.reading ? "disabled" : ""}></label>
<p role="status">${draft.reading ? "Reading the photo locally…" : draft.text ? `Matched ${draft.matched} rabbit rows from the last photo. Review all placements below.` : ""}</p>
${draft.text ? `<details><summary>Extracted text</summary><pre class="ocr-text">${esc(draft.text)}</pre></details>` : ""}
${draft.ambiguous?.length ? `<p class="err" role="alert">${draft.ambiguous.length} ambiguous lines need manual review.</p>` : ""}
</div>
<form id="sheet-review-form" onsubmit="event.preventDefault();App.actions.confirmSheetResults()">
<div class="card grid g3"><label>Judge<input required maxlength="200" value="${esc(draft.judge)}" oninput="App.ui.sheetReview.judge=this.value"></label><label>Writer<input required maxlength="200" value="${esc(draft.writer)}" oninput="App.ui.sheetReview.writer=this.value"></label>
${[...new Set(entries.map((r) => r.breed))].map((breed) => `<label>${esc(breed)} report recipient<select onchange="App.ui.sheetReview.routes[this.dataset.breed]=this.value" data-breed="${esc(breed)}"><option value="">No breed-club recipient</option>${eligible.map((e) => `<option value="${esc(e.id)}" ${draft.routes[breed] === e.id ? "selected" : ""}>${esc(e.breedClubName || App.db.demoBreedClubs.find((c) => c.events.some((x) => x.id === e.id))?.name || App.db.club.name)}</option>`).join("")}</select></label>`).join("")}</div>
${draft.rows.map((r, i) => `<section class="card"><h2>Ear ${esc(r.ear)} · Exhibitor #${r.number}</h2><p>${esc(r.breed)} · ${esc(r.variety)} · ${esc(r.className)} ${esc(r.sex)}</p>
<div class="grid g3"><label>Status<select required onchange="App.ui.sheetReview.rows[${i}].status=this.value">${statusOptions(r.status)}</select></label>
${edit(i, "placement", "Placement", 'type="number" min="1" step="1"')}${edit(i, "specials", "Specials", 'maxlength="100" placeholder="BOB, BOV, BIS"')}</div>
<label>Judge’s comments<textarea maxlength="2000" oninput="App.ui.sheetReview.rows[${i}].comments=this.value">${esc(r.comments)}</textarea></label></section>`).join("")}
<label><input type="checkbox" required> I checked every placement, absence, special, judge and breed-club recipient.</label>
<div class="quick-actions"><button class="btn" type="submit" ${draft.reading || draft.saving ? "disabled" : ""}>Confirm and post results</button>${link("secretarydesk", "Back to sheets")}</div></form>` };
  };
  App.actions.readControlPhoto = async (input) => {
    const file = input.files[0], draft = App.ui.sheetReview;
    input.value = "";
    if (!file || !draft || draft.reading) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) return App.toast("Choose a PNG, JPEG or WebP photo of at most 10 MB.");
    draft.reading = true;
    App.render();
    try {
      if (location.protocol === "file:") throw new Error("Start the local server to use photo recognition.");
      const response = await fetch("/api/ocr", { cache: "no-store" });
      const access = await response.json();
      if (!response.ok) throw new Error(access.error || "Photo recognition is unavailable.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const recognized = await fetch("/api/ocr", { method: "POST", headers: {
        "Content-Type": "application/json", "X-Club-Hub-Token": access.token,
        ...(App.auth?.session ? { "X-RCH-Account": App.auth.session.id, "X-RCH-Club": App.auth.session.club_id || "" } : {}),
      }, body: JSON.stringify({ data: btoa(binary) }) });
      const result = await recognized.json();
      if (!recognized.ok) throw new Error(result.error || "The photo could not be read.");
      const parsed = R.parsePhoto(result.text, draft.rows);
      draft.rows = parsed.rows;
      draft.text = result.text;
      draft.matched = parsed.matched;
      draft.ambiguous = parsed.ambiguous;
      if (!parsed.matched) App.toast("No rabbit rows could be matched. Check the photo or enter results manually.");
    } catch (error) { App.reportError(error); App.toast(error.message); }
    finally {
      draft.reading = false;
      if (App.ui.sheetReview === draft && location.hash === "#sheetreview") App.render();
    }
  };
  const pointsFor = (table, row, breedCount) => {
    const award = `${row.placement}${row.placement === 1 ? "st" : row.placement === 2 ? "nd" : row.placement === 3 ? "rd" : "th"} Place`;
    const choices = [award, ...row.specials].map((award) => {
      const rule = table.find((r) => r.award.toLowerCase() === award.toLowerCase());
      if (!rule) return null;
      const count = rule.basis === "class" ? row.classCount : rule.basis === "award" ? row.wins.find((w) => w.award === award)?.rabbitCount || row.classCount : breedCount;
      return { award, points: Math.max(0, Math.round((Number(rule.base) + Number(rule.perRabbit) * count) * 100) / 100) };
    }).filter(Boolean).sort((a, b) => b.points - a.points);
    return choices[0];
  };
  App.actions.confirmSheetResults = async () => {
    const draft = App.ui.sheetReview, context = selected();
    if (!draft || draft.saving || draft.reading || !context || !App.$("#sheet-review-form").reportValidity()) return;
    const { event, show } = context;
    try {
      const confirmed = R.confirm(R.lineup(App.db.registrations, event, show), draft.rows, draft);
      const unrouted = [...new Set(confirmed.rows.map((r) => r.breed))].filter((b) => !draft.routes[b]);
      if (unrouted.length && !window.confirm(`No breed-club recipient selected for ${unrouted.join(", ")}. Save exhibitor results without sending those breed reports?`)) return;
      draft.saving = true;
      App.render();
      let result;
      if (live()) {
        result = await App.workflow("confirmSheetResults", { showId: event.id, arba: show.arba, rows: draft.rows, judge: draft.judge, writer: draft.writer, routes: draft.routes });
        if (!result) return;
      } else {
        const next = JSON.parse(JSON.stringify(App.db)), c = host();
        const bundle = { ...confirmed, showId: event.id, arba: show.arba, hostClubId: c.id, hostClub: c.name, show: show.name,
          division: show.type, date: event.date, city: event.city, state: event.state, secretary: c.secretary, secretaryEmail: c.email, savedOn: App.today(), pointsReview: [] };
        if ((next.sheetResults || []).some((b) => b.showId === event.id && b.arba === show.arba)) throw new Error("These results are already confirmed.");
        if ((next.showResults || []).some((r) => r.hostClubId === c.id && r.arba === show.arba && r.date === event.date)) throw new Error("Outcomes for this show were already entered. Review those records before importing another control sheet.");
        result = { saved: confirmed.rows.length, pointsPosted: 0, pointsForReview: 0, unrouted: unrouted.length };
        for (const breed of new Set(confirmed.rows.map((r) => r.breed))) {
          const request = requests().find((e) => e.id === draft.routes[breed]);
          if (!request) continue;
          const breedClub = next.demoBreedClubs.find((b) => b.events.some((e) => e.id === request.id)) || next.club;
          const breedRows = confirmed.rows.filter((r) => r.breed === breed && r.status !== "NS");
          const sanction = [...next.sanctions, ...next.demoBreedClubs.flatMap((c) => c.sanctions)].find((s) => s.eventId === request.id && s.arba === show.arba);
          if (!sanction) throw new Error(`No issued sanction for ${breed}.`);
          for (const r of breedRows.filter((r) => r.status === "Shown")) {
            const awards = [`${r.placement}${r.placement === 1 ? "st" : r.placement === 2 ? "nd" : r.placement === 3 ? "rd" : "th"} Place`, ...r.specials];
            for (const award of awards) (next.showResults || (next.showResults = [])).push({
              id: B.nextId(next, "R"), requestId: request.id, hostClubId: c.id, hostClub: c.name, breedClubId: breedClub.id, breedClub: breedClub.name,
              memberId: r.memberId, member: r.exhibitor, arba: show.arba, show: show.name, division: show.type, variety: r.variety, ear: r.ear,
              award, rabbitCount: breedRows.length, exhibitorCount: new Set(breedRows.map((x) => x.memberId)).size,
              enteredOn: App.today(), date: event.date, city: event.city, state: event.state, sanctionNumber: sanction.number,
            });
            const points = pointsFor(breedClub.pointsTable || [], r, breedRows.length);
            r.clubPoints = [{ club: breedClub.name, points: null, status: "Needs club review" }];
            if (!points) { result.pointsForReview++; bundle.pointsReview.push(`${breed}: no saved rule for ear ${r.ear}.`); continue; }
            if (breedClub.id !== next.club.id) { result.pointsForReview++; bundle.pointsReview.push(`${breed}: this club must review ear ${r.ear} in its points workspace.`); continue; }
            if (next.pointEntries.some((p) => p.personId === r.memberId && p.sanctionNumber === sanction.number && p.ear.toUpperCase() === r.ear && p.category === "Sweepstakes")) {
              result.pointsForReview++; bundle.pointsReview.push(`${breed}: points already exist for ear ${r.ear}.`); continue;
            }
            try {
              B.savePointEntry(next, { householdId: r.householdId, personId: r.memberId, date: event.date, division: show.type,
                sanctionNumber: sanction.number, category: "Sweepstakes", variety: r.variety, eventType: "Show", ear: r.ear, award: points.award,
                source: "Confirmed host control sheet", points: points.points, rabbitCount: breedRows.length,
                exhibitorCount: new Set(breedRows.map((x) => x.memberId)).size, status: "Reviewed" }, undefined, App.today());
              result.pointsPosted++;
              r.clubPoints = [{ club: breedClub.name, points: points.points, status: "Posted" }];
            } catch (error) { result.pointsForReview++; bundle.pointsReview.push(`${breed}, ear ${r.ear}: ${error.message}`); }
          }
          const savedRequest = [...next.events, ...next.demoBreedClubs.flatMap((b) => b.events)].find((e) => e.id === request.id);
          savedRequest.reportDelivery = { on: App.today(), by: c.secretary || c.name, fromClubId: c.id, toClub: breedClub.name, kind: "entered" };
        }
        (next.sheetResults || (next.sheetResults = [])).push(bundle);
        App.db = next;
        App.audit("Control sheet results confirmed", `${show.arba} · ${confirmed.rows.length} rabbits`);
      }
      App.ui.sheetReview = null;
      App.toast(`${result.saved} results saved. ${result.pointsPosted} points rows posted; ${result.pointsForReview} need points review.${result.unrouted ? ` ${result.unrouted} breeds have no report recipient.` : ""}`);
      if (result.email?.failed || result.email?.unconfigured || result.email === "failed") {
        App.reportError(new Error("Results are saved, but some result emails were not sent. Check the SMTP configuration and server log; exhibitors can still save their documents in MemberClubHub."));
      }
      App.go("secretarydesk");
    } catch (error) { App.reportError(error); App.toast(error.message); }
    finally { draft.saving = false; if (location.hash === "#sheetreview") App.render(); }
  };
  App.resultDocuments = (member = false, showId, arba) => bundles().flatMap((b, index) => {
    if (showId && (b.showId !== showId || b.arba !== arba)) return [];
    const rows = member ? memberRows(b) : b.rows;
    return [...new Set(rows.map((r) => r.registrationId))].map((id) => {
      const own = rows.filter((r) => r.registrationId === id);
      return `<div class="card"><h2>${esc(b.hostClub)} · ${esc(b.show)}</h2><p>${esc(own[0].exhibitor)} · ${App.fmt(b.date)}</p>
<div class="quick-actions"><button class="btn sm ghost" data-act="downloadShowDocument" data-bundle="${index}" data-registration="${esc(id)}" data-kind="report">Save show report</button>
${own.some((r) => r.demoLeg) ? `<button class="btn sm ghost" data-act="downloadShowDocument" data-bundle="${index}" data-registration="${esc(id)}" data-kind="legs">Save demo leg certificates</button>` : ""}</div>
${R.report(b, own)}${own.filter((r) => r.demoLeg).map((r) => R.leg(b, r)).join("")}</div>`;
    });
  }).join("");
  let documentLogo;
  const loadDocumentLogo = async () => {
    if (documentLogo) return documentLogo;
    const response = await fetch("assets/rabbitclubhub-logo.png");
    if (!response.ok) throw new Error("Cannot load the certificate program logo.");
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") return reject(new Error("Cannot embed the certificate program logo."));
        documentLogo = reader.result;
        resolve(documentLogo);
      };
      reader.onerror = () => reject(reader.error || new Error("Cannot read the certificate program logo."));
      reader.readAsDataURL(blob);
    });
  };
  App.actions.downloadShowDocument = async (button) => {
    const b = bundles()[Number(button.dataset.bundle)];
    const permitted = App.workspace === "show" ? b?.rows : b && memberRows(b);
    const rows = permitted?.filter((r) => r.registrationId === button.dataset.registration);
    if (!rows?.length) return App.toast("Show report not found.");
    const legs = button.dataset.kind === "legs";
    const html = legs ? rows.filter((r) => r.demoLeg).map((r) => R.leg(b, r)).join("") : R.report(b, rows);
    if (!html) return App.toast("No demo leg certificates for this registration.");
    try {
      const logo = legs ? await loadDocumentLogo() : undefined;
      App.download((legs ? "demo-legs-" : "show-report-") + b.arba.replace(/[^A-Za-z0-9]/g, "") + ".html",
        R.documentHtml(legs ? "Demo leg certificates" : "Show report", html, logo), "text/html");
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  const myresults = App.views.myresults;
  App.views.myresults = () => {
    const view = myresults();
    view.html += App.resultDocuments(true);
    return view;
  };
  App.showAwardSummary = (event, show) => {
    const b = App.sheetDetails(event, show);
    if (!b) return "<p>No confirmed show results yet.</p>";
    const totals = new Map();
    for (const r of b.rows) {
      if (!totals.has(r.number)) totals.set(r.number, { number: r.number, rabbits: 0, points: 0 });
      const total = totals.get(r.number);
      if (r.status !== "NS") total.rabbits++;
      total.points += r.displayPoints;
    }
    return `<section class="card"><h2>Recorded specials</h2>${b.rows.filter((r) => r.specials.length).map((r) => `<p>Ear ${esc(r.ear)} · ${esc(r.breed)} · ${esc(r.specials.join(", "))}</p>`).join("") || "<p>No specials recorded.</p>"}
<h2>Display totals</h2><table><thead><tr><th>Exhibitor #</th><th>Rabbits judged</th><th>Display points</th></tr></thead><tbody>${[...totals.values()].sort((a, b) => b.points - a.points || a.number - b.number).map((r) => `<tr><td>${r.number}</td><td>${r.rabbits}</td><td>${r.points}</td></tr>`).join("")}</tbody></table></section>`;
  };
})();
