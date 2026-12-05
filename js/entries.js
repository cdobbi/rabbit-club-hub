/* Local exhibitor entries; no payment, real-show acceptance or judging. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const householdId = "H1";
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
  const balance = (r) => { const b = B.entryBalance(App.db, r); return b ? `<br><small>Entry fees ${App.money(b.owed)} · ${b.due ? "Due " + App.money(b.due) : "Paid in full"}</small>` : ""; };
  const payment = (r) => (r.entryPayment ? `${App.money(r.entryPayment.amount)} ${r.entryPayment.method === "Stripe (demo)" ? "simulated" : "received"} · ${esc(r.entryPayment.method)}<br><small>${App.fmt(r.entryPayment.date)} · ${esc(r.entryPayment.ref)}</small>` : "Not recorded") + balance(r);
  App.entryShowList = () => {
    const events = B.publishedHostEvents(App.db, App.today());
    return `<div class="toolbar"><input aria-label="Search participating shows" placeholder="Find a host club, city, state or show…" oninput="App.filterEntryShows(this.value)"></div>
<div class="entry-show-list">${events.map((e) => `<div class="entry-show-row" data-search="${esc((eventLabel(e) + " " + e.shows.map((s) => s.name).join(" ")).toLowerCase())}"><div><b>${esc(e.club)}</b><small>${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)} · ${e.shows.length} shows</small><small>${e.shows.map((s) => `${showLabel(s)} · ${esc(s.arba)}`).join("<br>")}</small><small>Show secretary: ${esc(e.secretary)} · ${esc(e.secEmail)}</small></div>${e.entriesOpen ? `<a class="btn sm ghost" href="#registershow/${esc(e.id)}" data-go="registershow/${esc(e.id)}">Enter rabbits</a>` : "<span>Entries not open</span>"}</div>`).join("") || '<p class="sub">No upcoming published host events.</p>'}</div>
<p id="entry-search-empty" class="sub" hidden>No matching participating shows.</p>`;
  };
  App.filterEntryShows = (query) => {
    const rows = App.$$(".entry-show-row");
    rows.forEach((r) => { r.hidden = !r.dataset.search.includes(query.trim().toLowerCase()); });
    App.$("#entry-search-empty").hidden = !rows.length || rows.some((r) => !r.hidden);
  };
  V.registershows = () => {
    const rows = App.db.registrations.filter((r) => r.householdId === householdId).slice().reverse();
    return { workspace: "member", area: "registershows", title: "Enter a show", html: `<h1>Register your rabbits for a show</h1>
<p class="demo-instruction">Participating host clubs that open entries here share your registration with their HostClubHub secretary. You do not need to join each host club just to submit an entry.</p>
${App.memberNav("registershows")}
<div class="demo-instruction">Sample shows and registrations stay in this app. No fees are collected, entries emailed or real-show acceptance given. Rabbit show registration is separate from <a href="#host" data-go="host">requesting a breed sanction</a>.</div>
<section class="card"><h2>Participating host club shows</h2>${App.entryShowList()}</section>
<h2 class="section-title">My household's registrations</h2><section class="card scroll sheet"><table><thead><tr><th>Exhibitor</th><th>Show date / host</th><th>Ear #</th><th>Review status</th><th>Entry payment</th><th>Details / action</th></tr></thead><tbody>${rows.map((r) => {
      const e = App.db.showCatalog.find((item) => item.id === r.catalogId);
      const canSimulatePayment = App.sampleMode && !r.entryPayment && (B.entryBalance(App.db, r)?.due || 0) > 0;
      return `<tr><td>${esc(r.exhibitor)}</td><td>${esc(e?.date)}<br>${esc(e?.club || r.catalogId)}</td><td>${r.rabbits.map((rabbit) => esc(rabbit.ear)).join(", ")}</td><td>${esc(shown(r.status))}</td><td>${payment(r)}${canSimulatePayment ? `<br><button class="btn sm ghost" data-act="simulateStripeEntryPayment" data-id="${esc(r.id)}">Simulate Stripe payment</button><br><small>Demo only; Stripe is not connected and no money is charged.</small>` : ""}</td><td><details><summary>Rabbits / review</summary><small>${esc(r.id)} · Reviewed locally, not accepted into a real show.</small>${details(r)}${r.reviewNote ? `<p class="office-text"><b>Secretary note:</b> ${esc(r.reviewNote)}</p>` : ""}${r.status !== "Withdrawn" ? `<button class="btn sm ghost" data-act="withdrawEntry" data-id="${esc(r.id)}">Withdraw registration</button>` : ""}${r.status === "Needs correction" ? '<p class="sub">Withdraw this registration, then submit a corrected replacement while entries are open.</p>' : ""}</details></td></tr>`;
    }).join("") || '<tr><td colspan="6">No rabbit registrations submitted yet.</td></tr>'}</tbody></table></section>` };
  };
  V.registershow = (id) => {
    try {
      const event = B.entryEvent(App.db, id), h = App.household(householdId);
      if (!event.entriesOpen || event.date < App.today()) throw new Error("Entries are closed for this show.");
      if (!h?.people.length) throw new Error("Your household needs an exhibitor before entering a show.");
      const draft = App.ui.entryDraft?.catalogId === id ? App.ui.entryDraft : (delete App.ui.steps["entry-steps"], App.ui.entryDraft = { catalogId: id, exhibitorId: h.people[0].id, email: h.email, rabbits: [newRabbit()], error: "" });
      const exhibitorName = esc(h.people.find((p) => p.id === draft.exhibitorId)?.name || "");
      return { workspace: "member", area: "registershows", title: "Rabbit registration", html: `<h1>Enter rabbits</h1><p class="sub">${esc(eventLabel(event))}</p>
<p class="demo-instruction">Local submission for secretary review only. Confirm entry fees, deadlines, breed eligibility and official class rules with the show secretary; no real-show acceptance or payment occurs here.</p>
${draft.error ? `<div class="err" role="alert">${esc(draft.error)}</div>` : ""}
<form id="rabbit-entry-form" onsubmit="event.preventDefault();App.actions.submitEntry()">
<div class="stepper" id="entry-steps">
${App.stepOpen(0, "Who is entering", exhibitorName)}<div class="grid g11"><div><label for="entry-exhibitor">Exhibitor</label><select id="entry-exhibitor">${h.people.map((p) => `<option value="${esc(p.id)}" ${draft.exhibitorId === p.id ? "selected" : ""}>${esc(p.name)} · ${esc(p.division)}</option>`).join("")}</select></div><div><label for="entry-email">Contact email</label><input id="entry-email" type="email" required maxlength="254" value="${esc(draft.email)}"></div></div>${App.stepClose()}
${draft.rabbits.map((rabbit, i) => `${App.stepOpen(1 + i, "Rabbit " + (i + 1), esc([rabbit.ear, rabbit.breed].filter(Boolean).join(" · ")), "entry-rabbit")}<fieldset class="entry-rabbit" data-index="${i}"><legend class="sr-only">Rabbit ${i + 1}</legend>
<div class="grid entry-fields">${[["ear", "Ear / tattoo"], ["breed", "Breed"], ["variety", "Variety"]].map(([field, label]) => `<div><label for="rabbit-${i}-${field}">${label}</label><input id="rabbit-${i}-${field}" data-field="${field}" required maxlength="100" value="${esc(rabbit[field])}"></div>`).join("")}
<div><label for="rabbit-${i}-sex">Sex</label><select id="rabbit-${i}-sex" data-field="sex">${["Buck", "Doe"].map((sex) => `<option ${rabbit.sex === sex ? "selected" : ""}>${sex}</option>`).join("")}</select></div>
<div><label for="rabbit-${i}-class">Class (per show catalog)</label><input id="rabbit-${i}-class" data-field="className" required maxlength="100" placeholder="e.g. Senior" value="${esc(rabbit.className)}"></div></div>
<div class="entry-show-options"><b>Enter this rabbit in:</b>${event.shows.map((s) => `<label><input type="checkbox" value="${esc(s.arba)}" ${rabbit.shows.includes(s.arba) ? "checked" : ""}>${showLabel(s)} <small>${esc(s.arba)}</small></label>`).join("")}</div>
${draft.rabbits.length > 1 ? `<button type="button" class="btn sm ghost" data-act="removeEntryRabbit" data-index="${i}">Remove rabbit ${i + 1}</button>` : ""}</fieldset>${App.stepClose()}`).join("")}
${App.stepOpen(1 + draft.rabbits.length, "Review & submit", `${draft.rabbits.length} rabbit${draft.rabbits.length === 1 ? "" : "s"}`)}<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addEntryRabbit">+ Add another rabbit</button><button type="submit" class="btn sm">Submit registration</button><a href="#registershows" data-go="registershows">Back to shows</a></div>${App.stepClose(true)}</div></form>` };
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
      const row = B.submitRegistration(App.db, draft.catalogId, { ...draft, householdId }, App.today());
      App.audit("Rabbit registration submitted", `${row.id} · ${row.catalogId} · ${row.rabbits.length} rabbits · no payment or email`, row.exhibitor);
      App.ui.entryDraft = null;
      delete App.ui.steps["entry-steps"];
      App.toast("Registration saved for show-secretary review. No payment or real-show entry.");
      App.go("registershows");
    } catch (error) { App.reportError(error); draft.error = error.message; App.render(); }
  };
  App.actions.withdrawEntry = (el) => {
    if (!confirm("Withdraw this registration? Nothing will be emailed.")) return;
    try {
      const row = B.withdrawRegistration(App.db, householdId, el.dataset.id);
      App.audit("Registration withdrawn", el.dataset.id, row.exhibitor);
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.simulateStripeEntryPayment = (el) => {
    if (!App.sampleMode) return App.toast("Simulated Stripe payments are available only in sample mode.");
    try {
      const row = B.simulateStripeEntryPayment(App.db, householdId, el.dataset.id, App.today());
      App.audit("Simulated Stripe entry payment", `${row.id} · ${App.money(row.entryPayment.amount)} · no money charged`, row.exhibitor);
      App.toast("Simulated payment recorded for the host club. No money was charged.");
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
<p class="demo-instruction">Local registrations for this host club only. Reviewing is not real-show acceptance or class/eligibility validation. Receipts and simulated payments are not transactions. No emails or judging reports are generated.</p>
${!Number.isFinite(c.entryFee) ? `<p class="hint">Set an entry fee per rabbit per show in <a href="#hostsettings" data-go="hostsettings">Dues &amp; voting</a> to see what each exhibitor owes.</p>` : ""}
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
${Number.isFinite(c.entryFee) ? `<p>Owed ${App.money(totals.owed)} · Received ${App.money(totals.paid)} · Due ${App.money(totals.due)}</p>` : ""}
${exhibitor.rows.map((r) => {
        const event = App.db.showCatalog.find((e) => e.id === r.catalogId);
        return `<section class="host-registration"><h2>${esc(event?.date)} · ${esc(event?.city)}</h2><p>${esc(r.id)} · <a href="mailto:${esc(r.email)}">${esc(r.email)}</a><br>Review: ${esc(shown(r.status))}<br>Entry payment: ${payment(r)}</p>
${!r.entryPayment && r.status !== "Withdrawn" ? `<details><summary>Record received payment</summary><form data-id="${esc(r.id)}" onsubmit="event.preventDefault();App.actions.recordEntryPayment(this)"><label>Received amount (USD)<input name="amount" type="number" step="0.01" min="0.01" required></label><label>Method<select name="method"><option>Cash</option><option>Check</option><option>PayPal</option><option>Venmo</option><option>Zelle</option></select></label><label>Reference<input name="ref" maxlength="200" required></label><button class="btn sm" type="submit">Record receipt</button></form></details>` : ""}
${details(r)}${r.reviewNote ? `<p class="office-text">${esc(r.reviewNote)}</p>` : ""}
${r.status !== "Withdrawn" ? `<form data-id="${esc(r.id)}" onsubmit="event.preventDefault();App.actions.reviewEntry(this)"><label>Review status<select name="status"><option ${r.status === "Reviewed (demo)" ? "selected" : ""} value="Reviewed (demo)">Reviewed</option><option ${r.status === "Needs correction" ? "selected" : ""}>Needs correction</option></select></label><label>Note to exhibitor<textarea name="note" rows="2" maxlength="2000">${esc(r.reviewNote)}</textarea></label><button class="btn sm ghost" type="submit">Save review</button></form>` : ""}</section>`;
      }).join("")}</details>`;
    }).join("") || '<p>No exhibitor registrations received for this club yet.</p>'}</div>` };
  };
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
  App.actions.recordEntryPayment = (form) => {
    try {
      const f = Object.fromEntries(new FormData(form));
      const row = B.recordEntryPayment(App.db, club().id, form.dataset.id, { amount: Number(f.amount), method: f.method, ref: f.ref }, App.today());
      App.audit("Host entry receipt recorded", `${row.id} · ${App.money(row.entryPayment.amount)}`);
      App.toast("Receipt recorded for this entry. No transaction processed.");
      refreshHostEntry(form);
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.reviewEntry = (form) => {
    try {
      const fields = Object.fromEntries(new FormData(form));
      const row = B.reviewRegistration(App.db, club().id, form.dataset.id, fields.status, fields.note);
      App.audit("Registration reviewed", `${row.id} · ${row.status}`);
      App.toast("Review saved. MemberClubHub can see it; no email sent.");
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
