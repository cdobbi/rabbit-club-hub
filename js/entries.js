/* Local exhibitor entries; no payment, real-show acceptance or judging. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const newRabbit = () => ({ ear: "", breed: "", variety: "", className: "", sex: "Buck", shows: [] });
  const club = () => App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0];
  const eventLabel = (e) => `${e.club} · ${App.fmt(e.date)} · ${e.city}, ${e.state}`;
  const showLabel = (show) => `${esc(show.name)}${show.name.trim().split(/\s+/)[0].toLowerCase() === show.type.toLowerCase() ? "" : ` · ${esc(show.type)}`}`;
  const errorView = (message, workspace = "member") => ({ workspace, area: workspace === "show" ? "showentries" : "registershows", title: "Show registration", html: `<div class="err" role="alert">${esc(message)}</div><a href="#registershows" data-go="registershows">Find participating shows</a>` });
  const details = (r) => {
    const showNames = (rabbit) => rabbit.shows.map((number) => {
      const show = App.db.showCatalog.find((e) => e.id === r.catalogId)?.shows.find((s) => s.arba === number);
      return `${esc(show?.name || number)} (${esc(number)})`;
    });
    return `<div class="entry-rabbits"><table><thead><tr><th>Ear #</th><th>Breed</th><th>Variety</th><th>Sex / class</th><th>Shows entered</th></tr></thead><tbody>${r.rabbits.map((rabbit) => `<tr><td class="mono">${esc(rabbit.ear)}</td><td>${esc(rabbit.breed)}</td><td>${esc(rabbit.variety)}</td><td>${esc(rabbit.sex)} · ${esc(rabbit.className)}</td><td>${showNames(rabbit).join("<br>")}</td></tr>`).join("")}</tbody></table>
<div class="entry-rabbit-cards">${r.rabbits.map((rabbit) => `<div class="entry-rabbit-card"><strong>Ear # ${esc(rabbit.ear)}</strong><span>${esc(rabbit.breed)} · ${esc(rabbit.variety)} · ${esc(rabbit.sex)} · ${esc(rabbit.className)}</span><small>Shows: ${showNames(rabbit).join(", ")}</small></div>`).join("")}</div></div>`;
  };
  const shown = (status) => status.replace(" (demo)", "");
  App.stepChecks["entry-rabbit"] = (card) => (card.querySelector("input[type=checkbox]:checked") ? "" : "Choose at least one show for this rabbit.");
  const balance = (r) => { const b = B.entryBalance(App.db, r); return b ? `<br><small>Entry fees ${App.money(b.owed)} · ${r.entryPayment?.method === "Stripe (demo)" ? "Payment entry saved" : b.due ? "Due " + App.money(b.due) : "Paid in full"}</small>` : ""; };
  const payment = (r) => (r.entryPayment ? `${App.money(r.entryPayment.amount)} ${r.entryPayment.method === "Stripe (demo)" ? "entry saved" : "received"} · ${esc(shown(r.entryPayment.method))}<br><small>${App.fmt(r.entryPayment.date)} · ${esc(r.entryPayment.ref)}</small>` : "Not recorded") + balance(r);
  App.entryShowList = () => {
    const events = B.publishedHostEvents(App.db, App.today());
    return `<div class="toolbar"><input aria-label="Search shows" placeholder="Find a host club, city, state or show…" oninput="App.filterEntryShows(this.value)"></div>
<div class="entry-show-list">${events.map((e) => `<div class="entry-show-row" data-search="${esc((eventLabel(e) + " " + e.shows.map((s) => s.name).join(" ")).toLowerCase())}"><div><b>${esc(e.club)}</b><small>${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)} · ${e.shows.length} shows</small><small>${e.shows.map((s) => `${showLabel(s)} · ${esc(s.arba)}`).join("<br>")}</small><small>Show secretary: ${esc(e.secretary)} · ${esc(e.secEmail)}</small></div>${e.entriesOpen ? `<a class="btn sm ghost" href="#registershow/${esc(e.id)}" data-go="registershow/${esc(e.id)}">Enter rabbits</a>` : "<span>Entries not open</span>"}</div>`).join("") || '<p class="sub">No upcoming published host events.</p>'}</div>
<p id="entry-search-empty" class="sub" hidden>No matching shows.</p>`;
  };
  App.filterEntryShows = (query) => {
    const rows = App.$$(".entry-show-row");
    rows.forEach((r) => { r.hidden = !r.dataset.search.includes(query.trim().toLowerCase()); });
    App.$("#entry-search-empty").hidden = !rows.length || rows.some((r) => !r.hidden);
  };
  V.registershows = () => {
    const rows = App.db.registrations.filter((r) => r.householdId === App.memberId()).slice().reverse();
    return { workspace: "member", area: "registershows", title: "Enter a show", html: `<h1>Register your rabbits for a show</h1>
<p class="demo-instruction">Your registration is shared with the host club's secretary. You do not need to join a host club just to submit an entry.</p>
${App.memberNav("registershows")}
<div class="demo-instruction">Rabbit show registration is separate from <a href="#host" data-go="host">requesting a breed sanction</a>.</div>
<section class="card"><h2>Host club shows</h2>${App.entryShowList()}</section>
<h2 class="section-title">My household's registrations</h2><section class="card scroll sheet"><table><thead><tr><th>Exhibitor</th><th>Show date / host</th><th>Ear #</th><th>Review status</th><th>Entry payment</th><th>Details / action</th></tr></thead><tbody>${rows.map((r) => {
      const e = App.db.showCatalog.find((item) => item.id === r.catalogId);
      const canSimulatePayment = App.sampleMode && !r.entryPayment && (B.entryBalance(App.db, r)?.due || 0) > 0;
      return `<tr><td>${esc(r.exhibitor)}</td><td>${esc(e?.date)}<br>${esc(e?.club || r.catalogId)}</td><td>${r.rabbits.map((rabbit) => esc(rabbit.ear)).join(", ")}</td><td>${esc(shown(r.status))}</td><td>${payment(r)}${canSimulatePayment ? `<details><summary>Card payment</summary>${App.simulatePaymentForm("Entry", r.id, r.exhibitor)}</details>` : ""}${!App.sampleMode && !r.entryPayment && r.status !== "Withdrawn" && (B.entryBalance(App.db, r)?.due || 0) > 0 ? `<br><button type="button" class="btn sm" data-act="payEntryFees" data-id="${esc(r.id)}">Pay entry fees</button>` : ""}</td><td><details><summary>Rabbits / review</summary><small>${esc(r.id)}</small>${details(r)}${r.reviewNote ? `<p class="office-text"><b>Secretary note:</b> ${esc(r.reviewNote)}</p>` : ""}${r.status !== "Withdrawn" && e?.entriesOpen && e.date >= App.today() ? `<button class="btn sm" data-act="editEntry" data-id="${esc(r.id)}">Edit entry</button> ` : ""}${r.status !== "Withdrawn" ? `<button class="btn sm ghost" data-act="withdrawEntry" data-id="${esc(r.id)}">Withdraw registration</button>` : ""}${r.status === "Needs correction" ? '<p class="demo-instruction">Withdraw this registration, then submit a corrected replacement while entries are open.</p>' : ""}</details></td></tr>`;
    }).join("") || '<tr><td colspan="6">No rabbit registrations submitted yet.</td></tr>'}</tbody></table></section>` };
  };
  V.registershow = (id) => {
    try {
      const event = B.entryEvent(App.db, id), h = App.household(App.memberId());
      if (!event.entriesOpen || event.date < App.today()) throw new Error("Entries are closed for this show.");
      if (!h?.people.length) throw new Error("Your household needs an exhibitor before entering a show.");
      const draft = App.ui.entryDraft?.catalogId === id ? App.ui.entryDraft : (delete App.ui.steps["entry-steps"], App.ui.entryDraft = { catalogId: id, exhibitorId: h.people[0].id, email: h.email, rabbits: [newRabbit()], error: "" });
      const exhibitorName = esc(h.people.find((p) => p.id === draft.exhibitorId)?.name || "");
      return { workspace: "member", area: "registershows", title: "Rabbit registration", html: `<h1>${draft.editId ? "Edit your entry" : "Enter rabbits"}</h1><p class="sub">${esc(eventLabel(event))}</p>
<p class="demo-instruction">Confirm entry fees, deadlines, breed eligibility and official class rules with the show secretary.</p>
${draft.error ? `<div class="err" role="alert">${esc(draft.error)}</div>` : ""}
<form id="rabbit-entry-form" onsubmit="event.preventDefault();App.actions.submitEntry()">
<div class="stepper" id="entry-steps">
${App.stepOpen(0, "Who is entering", exhibitorName)}<div class="grid g11" oninput="App.captureEntryDraft()" onchange="App.captureEntryDraft()"><div><label for="entry-exhibitor">Exhibitor</label><select id="entry-exhibitor">${h.people.map((p) => `<option value="${esc(p.id)}" ${draft.exhibitorId === p.id ? "selected" : ""}>${esc(p.name)} · ${esc(p.division)}</option>`).join("")}</select></div><div><label for="entry-email">Contact email</label><input id="entry-email" type="email" required maxlength="254" value="${esc(draft.email)}"></div></div>${App.stepClose()}
${draft.rabbits.map((rabbit, i) => `${App.stepOpen(1 + i, "Rabbit " + (i + 1), esc([rabbit.ear, rabbit.breed].filter(Boolean).join(" · ")), "entry-rabbit")}<fieldset class="entry-rabbit" data-index="${i}" oninput="App.captureEntryDraft()" onchange="App.captureEntryDraft()"><legend class="sr-only">Rabbit ${i + 1}</legend>
${(App.db.rabbits || []).length ? `<div class="entry-saved"><label for="saved-${i}">Fill in from My rabbits</label><select id="saved-${i}" onchange="App.useSavedRabbit(${i}, this.value)"><option value="">Choose a saved rabbit…</option>${App.db.rabbits.map((r) => `<option value="${esc(r.id)}">${esc(r.ear)} · ${esc(r.breed)} ${esc(r.variety)} · ${esc(r.sex)}${r.name ? " · " + esc(r.name) : ""}</option>`).join("")}</select></div>` : ""}
<div class="grid entry-fields">${[["ear", "Ear / tattoo"], ["breed", "Breed"], ["variety", "Variety"]].map(([field, label]) => `<div><label for="rabbit-${i}-${field}">${label}</label><input id="rabbit-${i}-${field}" data-field="${field}" required maxlength="100" value="${esc(rabbit[field])}"></div>`).join("")}
<div><label for="rabbit-${i}-sex">Sex</label><select id="rabbit-${i}-sex" data-field="sex">${["Buck", "Doe"].map((sex) => `<option ${rabbit.sex === sex ? "selected" : ""}>${sex}</option>`).join("")}</select></div>
<div><label for="rabbit-${i}-class">Class (per show catalog)</label><input id="rabbit-${i}-class" data-field="className" required maxlength="100" placeholder="e.g. Senior" value="${esc(rabbit.className)}"></div></div>
<div class="entry-show-options"><b>Enter this rabbit in:</b>${event.shows.map((s) => `<label><input type="checkbox" value="${esc(s.arba)}" ${rabbit.shows.includes(s.arba) ? "checked" : ""}>${showLabel(s)} <small>${esc(s.arba)}</small></label>`).join("")}</div>
${draft.rabbits.length > 1 ? `<button type="button" class="btn sm ghost" data-act="removeEntryRabbit" data-index="${i}">Remove rabbit ${i + 1}</button>` : ""}</fieldset>${App.stepClose()}`).join("")}
${App.stepOpen(1 + draft.rabbits.length, "Review & submit", `${draft.rabbits.length} rabbit${draft.rabbits.length === 1 ? "" : "s"}`)}<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addEntryRabbit">+ Add another rabbit</button><button type="submit" class="btn sm">${draft.editId ? "Save changes" : "Submit registration"}</button><a href="#registershows" data-go="registershows">Back to shows</a></div>${App.stepClose(true)}</div></form>` };
    } catch (error) { App.reportError(error); return errorView(error.message); }
  };
  function captureDraft() {
    const draft = App.ui.entryDraft;
    draft.exhibitorId = App.$("#entry-exhibitor").value;
    draft.email = App.$("#entry-email").value;
    draft.rabbits = App.$$(".entry-rabbit").map((fieldset) => {
      const rabbit = Object.fromEntries([...fieldset.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el.value]));
      rabbit.shows = [...fieldset.querySelectorAll("input[type=checkbox]:checked")].map((el) => el.value);
      return rabbit;
    });
    return draft;
  }
  App.captureEntryDraft = captureDraft;
  /* Opens the entry form filled in with an existing registration; saving replaces the rabbits and sends the entry back for review. */
  App.actions.editEntry = (el) => {
    const reg = App.db.registrations.find((r) => r.id === el.dataset.id && r.householdId === App.memberId());
    if (!reg) return App.toast("Select a current registration for your household.");
    App.ui.entryDraft = { catalogId: reg.catalogId, editId: reg.id, exhibitorId: reg.exhibitorId, email: reg.email || App.household(App.memberId()).email, rabbits: reg.rabbits.map((r) => ({ ear: r.ear, breed: r.breed, variety: r.variety, sex: r.sex, className: r.className, shows: [...r.shows] })), error: "" };
    delete App.ui.steps["entry-steps"];
    App.go("registershow/" + reg.catalogId);
  };
  App.useSavedRabbit = (index, id) => {
    const saved = (App.db.rabbits || []).find((r) => r.id === id);
    if (!saved) return;
    const draft = captureDraft();
    Object.assign(draft.rabbits[index], { ear: saved.ear, breed: saved.breed, variety: saved.variety, sex: saved.sex });
    App.ui.steps["entry-steps"] = { ...(App.ui.steps["entry-steps"] || {}), open: index + 1 };
    App.render();
  };
  App.actions.addEntryRabbit = () => {
    const draft = captureDraft();
    draft.rabbits.push(newRabbit());
    App.ui.steps["entry-steps"] = { open: draft.rabbits.length, max: draft.rabbits.length };
    App.ui.stepFocus = true;
    App.render();
  };
  App.actions.removeEntryRabbit = (el) => {
    const draft = captureDraft(), index = Number(el.dataset.index);
    draft.rabbits.splice(index, 1);
    App.ui.steps["entry-steps"] = { open: Math.max(1, index), max: draft.rabbits.length + 1 };
    App.ui.stepFocus = true;
    App.render();
  };
  App.actions.submitEntry = () => {
    if (!App.guardSteps("entry-steps")) return;
    if (!App.$("#rabbit-entry-form").reportValidity()) return;
    const draft = captureDraft();
    try {
      const row = B.submitRegistration(App.db, draft.catalogId, { ...draft, householdId: App.memberId() }, App.today());
      App.audit("Rabbit registration submitted", `${row.id} · ${row.catalogId} · ${row.rabbits.length} rabbits`, row.exhibitor);
      App.ui.entryDraft = null;
      delete App.ui.steps["entry-steps"];
      App.toast("Registration saved for show-secretary review.");
      App.go("registershows");
    } catch (error) { App.reportError(error); draft.error = error.message; App.render(); }
  };
  App.actions.withdrawEntry = (el) => {
    if (!confirm("Withdraw this registration?")) return;
    try {
      const row = B.withdrawRegistration(App.db, App.memberId(), el.dataset.id);
      App.audit("Registration withdrawn", el.dataset.id, row.exhibitor);
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.simulateStripeEntryPayment = (el) => {
    if (!App.sampleMode) return App.toast("Card payment is unavailable.");
    try {
      const row = B.simulateStripeEntryPayment(App.db, App.memberId(), el.dataset.id, App.today());
      App.audit("Simulated Stripe entry payment", `${row.id} · ${App.money(row.entryPayment.amount)}`, row.exhibitor);
      App.toast("Payment entry saved for the host club.");
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  V.showentries = () => {
    const c = club();
    if (!c) return errorView("No host clubs on file.", "show");
    const rows = App.db.registrations.filter((r) => r.showClubId === c.id);
    const exhibitors = new Map();
    for (const r of rows) {
      const key = JSON.stringify([r.householdId, r.exhibitorId]);
      if (!exhibitors.has(key)) exhibitors.set(key, { name: r.exhibitor, rows: [] });
      exhibitors.get(key).rows.push(r);
    }
    return { workspace: "show", area: "showentries", title: "Exhibitor entries", html: `<h1>Exhibitor entries</h1>
<p><a href="#controlsheets" data-go="controlsheets">Control sheets &amp; remark cards</a></p>
${!Number.isFinite(c.entryFee) ? `<p class="demo-instruction">Set an entry fee per rabbit per show in <a href="#hostsettings" data-go="hostsettings">Dues &amp; voting</a> to see what each exhibitor owes.</p>` : ""}
<div class="toolbar"><input id="host-entry-search" type="search" aria-label="Search exhibitor entries" placeholder="Search exhibitor, ear number or status..." oninput="App.filterHostEntries(this.value)"></div>
<div id="host-entry-rows">${[...exhibitors.values()].map((exhibitor) => {
      const active = exhibitor.rows.filter((r) => r.status !== "Withdrawn");
      const totals = active.reduce((t, r) => {
        const b = B.entryBalance(App.db, r);
        t.entries += r.rabbits.reduce((n, rabbit) => n + rabbit.shows.length, 0);
        if (b) { t.owed += b.owed; t.paid += b.paid; t.due += b.due; }
        return t;
      }, { entries: 0, owed: 0, paid: 0, due: 0 });
      const search = exhibitor.rows.flatMap((r) => [r.exhibitor, r.email, ...r.rabbits.map((rabbit) => rabbit.ear), shown(r.status)]).join(" ");
      return `<details class="card host-exhibitor" data-key="${esc(JSON.stringify([exhibitor.rows[0].householdId, exhibitor.rows[0].exhibitorId]))}" data-search="${esc(search)}"><summary><strong>${esc(exhibitor.name)}</strong><span>${totals.entries} rabbit-show entries</span>${Number.isFinite(c.entryFee) ? `<span>Entry total ${App.money(totals.owed)}</span><span>Due ${App.money(totals.due)}</span>` : "<span>Entry fee not set</span>"}</summary>
${Number.isFinite(c.entryFee) ? `<p>Owed ${App.money(totals.owed)} · Recorded ${App.money(totals.paid)} · Due ${App.money(totals.due)}</p>` : ""}
${exhibitor.rows.map((r) => {
        const event = App.db.showCatalog.find((e) => e.id === r.catalogId);
        return `<section class="host-registration"><h2>${esc(event?.date)} · ${esc(event?.city)}</h2><p>${esc(r.id)} · <a href="mailto:${esc(r.email)}">${esc(r.email)}</a> · <a href="${esc(App.mailTo(r.email, `Your entry for ${event?.club || "our show"}`, [`Hi ${r.exhibitor},`, "", `Your entry for the ${event ? App.fmt(event.date) : ""} show has been reviewed. Status: ${shown(r.status)}.`, ...(r.reviewNote ? ["", `Note from the club: ${r.reviewNote}`] : []), "", `Thank you,`, `${event?.club || ""}`]))}">Email about this entry</a><br>Review: ${esc(shown(r.status))}<br>Entry payment: ${payment(r)}</p>
${!r.entryPayment && r.status !== "Withdrawn" ? `<details><summary>Record received payment</summary><form data-id="${esc(r.id)}" onsubmit="event.preventDefault();App.actions.recordEntryPayment(this)"><label>Received amount (USD)<input name="amount" type="number" step="0.01" min="0.01" required></label><label>Method<select name="method"><option>Cash</option><option>Check</option><option>PayPal</option><option>Venmo</option><option>Zelle</option></select></label><label>Reference<input name="ref" maxlength="200" required></label><button class="btn sm" type="submit">Record receipt</button></form></details>` : ""}
${details(r)}${r.reviewNote ? `<p class="office-text">${esc(r.reviewNote)}</p>` : ""}
${r.status !== "Withdrawn" ? `<form data-id="${esc(r.id)}" onsubmit="event.preventDefault();App.actions.reviewEntry(this)"><label>Review status<select name="status"><option ${r.status === "Reviewed (demo)" ? "selected" : ""} value="Reviewed (demo)">Reviewed</option><option ${r.status === "Needs correction" ? "selected" : ""}>Needs correction</option></select></label><label>Note to exhibitor<textarea name="note" rows="2" maxlength="2000">${esc(r.reviewNote)}</textarea></label><button class="btn sm ghost" type="submit">Save review</button></form>` : ""}</section>`;
      }).join("")}</details>`;
    }).join("") || '<p>No exhibitor registrations received for this club yet.</p>'}</div>` };
  };
  const classRank = (name) => { const n = String(name).toLowerCase(); return /senior/.test(n) ? 0 : /intermediate|6\s*\/?\s*-?\s*8/.test(n) ? 1 : /junior/.test(n) ? 2 : 3; };
  const sheetOptions = (c) => App.db.showCatalog.filter((e) => e.club === c.name).sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((event) => event.shows.map((show) => ({ key: event.id + "|" + show.arba, event, show })));
  const sheetEntries = (event, show) => App.db.registrations.filter((r) => r.catalogId === event.id && r.status !== "Withdrawn")
    .flatMap((r) => r.rabbits.filter((rabbit) => rabbit.shows.includes(show.arba)).map((rabbit) => ({ ...rabbit, exhibitor: r.exhibitor, who: r.householdId + "|" + r.exhibitorId })))
    .sort((a, b) => a.breed.localeCompare(b.breed) || a.variety.localeCompare(b.variety) || classRank(a.className) - classRank(b.className) || a.className.localeCompare(b.className) || (a.sex === b.sex ? 0 : a.sex === "Buck" ? -1 : 1) || a.ear.localeCompare(b.ear));
  const sheetClasses = (entries) => {
    const classes = new Map();
    for (const entry of entries) {
      const key = [entry.breed, entry.variety, entry.className, entry.sex].join("\u0001");
      if (!classes.has(key)) classes.set(key, { breed: entry.breed, variety: entry.variety, label: `${entry.className} ${entry.sex}`, rows: [] });
      classes.get(key).rows.push(entry);
    }
    return [...classes.values()];
  };
  const sheetHeading = (c, event, show) => `<div class="ctl-show"><b>${esc(c.name)}</b><span>${esc(show.name)} · ${esc(show.type)} · ARBA ${esc(show.arba)}</span><span>${App.fmt(event.date)} · ${esc(event.city)}, ${esc(event.state)}</span></div>`;
  const sheetBreeds = (classes) => {
    const breeds = new Map();
    for (const cls of classes) {
      if (!breeds.has(cls.breed)) breeds.set(cls.breed, new Map());
      const varieties = breeds.get(cls.breed);
      if (!varieties.has(cls.variety)) varieties.set(cls.variety, []);
      varieties.get(cls.variety).push(cls);
    }
    return [...breeds].map(([breed, varieties]) => ({ breed, varieties: [...varieties].map(([variety, list]) => ({ variety, classes: list })) }));
  };
  const classCounts = (cls) => `${esc(cls.label)} · Shown ${cls.rows.length} · Exhibitors ${new Set(cls.rows.map((r) => r.who)).size}`;
  // The heading rows sit in a thead of td cells so they repeat on every printed page without the app turning the grid into stacked cards.
  const controlSheets = (c, event, show, classes) => sheetBreeds(classes).map((b) => `<section class="card ctl-breed"><table class="ctl-sheet">
<colgroup><col style="width:40%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup>
<thead>
<tr><td colspan="4" class="ctl-title"><b>${esc(c.name)}</b><br>${esc(show.name)} · ${esc(show.type)} · ARBA ${esc(show.arba)} · ${App.fmt(event.date)} · ${esc(event.city)}, ${esc(event.state)}</td></tr>
<tr><td colspan="4" class="ctl-breed-name">${esc(b.breed)}</td></tr>
<tr><td colspan="2">Judge: <i class="ctl-blank"></i></td><td colspan="2">Writer: <i class="ctl-blank"></i></td></tr>
<tr class="ctl-cols"><td>Exhibitor</td><td>Ear #</td><td>Placement</td><td>Specials</td></tr>
</thead>
${b.varieties.flatMap((v) => v.classes.map((cls, i) => `<tbody class="ctl-class">${i === 0 ? `<tr class="ctl-variety"><td colspan="4">Variety: ${esc(v.variety)}</td></tr>` : ""}<tr class="ctl-band"><td colspan="4">${classCounts(cls)}</td></tr>${cls.rows.map((r) => `<tr><td>${esc(r.exhibitor)}</td><td class="mono">${esc(r.ear)}</td><td></td><td></td></tr>`).join("")}</tbody>`)).join("")}
</table></section>`).join("");
  const remarkCards = (c, event, show, classes) => sheetBreeds(classes).map((b) => `<section class="rc-breed"><div class="rc-grid">${b.varieties.flatMap((v) => v.classes).flatMap((cls) => cls.rows.map((r) => `<div class="rc-card">
${sheetHeading(c, event, show)}
<div class="rc-ident"><span>Exhibitor: <b>${esc(r.exhibitor)}</b></span><span>Ear #: <b class="mono">${esc(r.ear)}</b></span><span>${esc(r.breed)} · ${esc(r.variety)}</span><span>Class: ${esc(cls.label)}</span></div>
<div class="rc-line"><span>Placement <i class="ctl-blank short"></i> of ${cls.rows.length}</span><span>Specials <i class="ctl-blank"></i></span></div>
<div class="rc-line"><span>Judge <i class="ctl-blank"></i></span></div>
<div class="rc-comments"><span>Comments</span><i></i><i></i><i></i><i></i><i></i></div></div>`)).join("")}</div></section>`).join("");
  V.controlsheets = () => {
    const c = club();
    if (!c) return errorView("No host clubs on file.", "show");
    const options = sheetOptions(c);
    const today = App.today();
    const chosen = options.find((o) => o.key === App.ui.sheetShow) || options.find((o) => o.event.date >= today) || options[options.length - 1];
    const kind = App.ui.sheetKind === "remark" ? "remark" : "control";
    const classes = chosen ? sheetClasses(sheetEntries(chosen.event, chosen.show)) : [];
    return { workspace: "show", area: "showentries", title: "Control sheets & remark cards", html: `<h1>Control sheets &amp; remark cards</h1>
<div class="toolbar no-print"><a href="#showentries" data-go="showentries">Back to exhibitor entries</a></div>
${chosen ? `<div class="toolbar no-print"><label>Show<select aria-label="Show" onchange="App.ui.sheetShow=this.value;App.render()">${options.map((o) => `<option value="${esc(o.key)}" ${o.key === chosen.key ? "selected" : ""}>${App.fmt(o.event.date)} · ${esc(o.show.name)} (${esc(o.show.type)}) · ${esc(o.show.arba)}</option>`).join("")}</select></label>
<button class="btn ${kind === "control" ? "" : "ghost"}" type="button" data-act="sheetKind" data-kind="control">Control sheets</button>
<button class="btn ${kind === "remark" ? "" : "ghost"}" type="button" data-act="sheetKind" data-kind="remark">Remark cards</button>
<button class="btn ghost" type="button" data-act="printSheets">Print</button></div>
${classes.length ? (kind === "control" ? controlSheets(c, chosen.event, chosen.show, classes) : remarkCards(c, chosen.event, chosen.show, classes)) : "<p>No rabbits are registered for this show yet.</p>"}` : "<p>No published shows for this club yet.</p>"}` };
  };
  App.actions.sheetKind = (el) => { App.ui.sheetKind = el.dataset.kind; App.render(); };
  App.actions.printSheets = () => window.print();
  App.filterHostEntries = (query) => {
    App.$$("#host-entry-rows > details").forEach((row) => {
      row.hidden = !row.dataset.search.toLowerCase().includes(query.trim().toLowerCase());
    });
  };
  const refreshHostEntry = (form) => {
    const key = form.closest(".host-exhibitor")?.dataset.key;
    const query = App.$("#host-entry-search").value;
    App.render();
    App.$("#host-entry-search").value = query;
    App.filterHostEntries(query);
    const exhibitor = App.$$("#host-entry-rows > details").find((row) => row.dataset.key === key);
    if (exhibitor) exhibitor.open = true;
  };
  App.refreshHostEntry = refreshHostEntry;
  App.actions.recordEntryPayment = (form) => {
    try {
      const f = Object.fromEntries(new FormData(form));
      const row = B.recordEntryPayment(App.db, club().id, form.dataset.id, { amount: Number(f.amount), method: f.method, ref: f.ref }, App.today());
      App.audit("Host entry receipt recorded", `${row.id} · ${App.money(row.entryPayment.amount)}`);
      App.toast("Receipt recorded for this entry.");
      refreshHostEntry(form);
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.reviewEntry = (form) => {
    try {
      const fields = Object.fromEntries(new FormData(form));
      const row = B.reviewRegistration(App.db, club().id, form.dataset.id, fields.status, fields.note);
      App.audit("Registration reviewed", `${row.id} · ${row.status}`);
      App.toast("Review saved. MemberClubHub can see it.");
      refreshHostEntry(form);
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.toggleShowEntries = (el) => {
    try {
      const c = club(), e = App.db.showCatalog.find((item) => item.id === el.dataset.id);
      if (!e) throw new Error("Published show not found.");
      B.setEntriesOpen(App.db, e.id, c.id, !e.entriesOpen, App.today());
      App.audit(e.entriesOpen ? "Show entries opened" : "Show entries closed", `${c.name} · ${e.id}`);
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
})();
