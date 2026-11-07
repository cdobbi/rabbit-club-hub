/* Local exhibitor entries; no payment, real-show acceptance or judging. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const householdId = "H1";
  const newRabbit = () => ({ ear: "", breed: "", variety: "", className: "", sex: "Buck", shows: [] });
  const club = () => App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0];
  const eventLabel = (e) => `${e.club} · ${App.fmt(e.date)} · ${e.city}, ${e.state}`;
  const errorView = (message, workspace = "member") => ({ workspace, area: workspace === "show" ? "showentries" : "registershows", title: "Show registration", html: `<div class="err" role="alert">${esc(message)}</div><a href="#registershows" data-go="registershows">Find participating shows</a>` });
  const details = (r) => `<div class="entry-rabbits">${r.rabbits.map((rabbit) => `<p><b>${esc(rabbit.ear)}</b> · ${esc(rabbit.breed)} · ${esc(rabbit.variety)} · ${esc(rabbit.sex)} · ${esc(rabbit.className)}<br><small>${rabbit.shows.map((number) => { const show = App.db.showCatalog.find((e) => e.id === r.catalogId)?.shows.find((s) => s.arba === number); return `${esc(show?.name || number)} (${esc(number)})`; }).join(" · ")}</small></p>`).join("")}</div>`;

  App.entryShowList = (limit) => {
    const all = B.openEntryEvents(App.db, App.today()), events = limit ? all.slice(0, limit) : all;
    return `<div class="toolbar"><input aria-label="Search participating shows" placeholder="Find an area club, city, state or show…" oninput="App.filterEntryShows(this.value)"></div>
<div class="entry-show-list">${events.map((e) => `<div class="entry-show-row" data-search="${esc((eventLabel(e) + " " + e.shows.map((s) => s.name).join(" ")).toLowerCase())}"><div><b>${esc(e.club)}</b><small>${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)} · ${e.shows.length} shows</small></div><a class="btn sm ghost" href="#registershow/${esc(e.id)}" data-go="registershow/${esc(e.id)}">Enter rabbits (demo)</a></div>`).join("") || '<p class="sub">No participating shows have opened demo entries yet. Area clubs open entries from ShowClubHub.</p>'}</div>
<p id="entry-search-empty" class="sub" hidden>No matching participating shows.</p>${limit && all.length > limit ? '<a href="#registershows" data-go="registershows">Search all participating shows</a>' : ""}`;
  };
  App.filterEntryShows = (query) => {
    const rows = App.$$(".entry-show-row");
    rows.forEach((r) => { r.hidden = !r.dataset.search.includes(query.trim().toLowerCase()); });
    App.$("#entry-search-empty").hidden = !rows.length || rows.some((r) => !r.hidden);
  };
  V.registershows = () => {
    const rows = App.db.registrations.filter((r) => r.householdId === householdId).slice().reverse();
    return { workspace: "member", area: "registershows", title: "Enter a show", html: `<h1>Register your rabbits for a show</h1>
<p class="sub">Participating area clubs that open entries here share your registration with their ShowClubHub secretary. You do not need to join each area club just to submit a demo entry.</p>
<div class="note">Fictional shows and local demo registrations only. No fees collected, entries emailed or real-show acceptance. Rabbit show registration is separate from <a href="#host" data-go="host">requesting a breed sanction</a>.</div>
<section class="card"><h2>Participating area-club shows</h2>${App.entryShowList()}</section>
<section class="card office-lists"><h2>My household's registrations</h2>${rows.map((r) => {
      const e = App.db.showCatalog.find((item) => item.id === r.catalogId);
      return `<details><summary>${esc(r.exhibitor)} · ${esc(e ? eventLabel(e) : r.catalogId)} · ${esc(r.status)}</summary><small>${esc(r.id)} · ${r.status === "Reviewed (demo)" ? "Reviewed locally, not accepted into a real show." : "No payment or real-show confirmation."}</small>${details(r)}${r.reviewNote ? `<p class="office-text"><b>Secretary note:</b> ${esc(r.reviewNote)}</p>` : ""}${r.status !== "Withdrawn" ? `<button class="btn sm ghost" data-act="withdrawEntry" data-id="${esc(r.id)}">Withdraw registration</button>` : ""}${r.status === "Needs correction" ? '<p class="sub">Withdraw this registration, then submit a corrected replacement while entries are open.</p>' : ""}</details>`;
    }).join("") || '<p class="sub">No rabbit registrations submitted yet.</p>'}</section>` };
  };
  V.registershow = (id) => {
    try {
      const event = B.entryEvent(App.db, id), h = App.household(householdId);
      if (!event.entriesOpen || event.date < App.today()) throw new Error("Demo entries are closed for this show.");
      if (!h?.people.length) throw new Error("Your demo household needs an exhibitor before entering a show.");
      const draft = App.ui.entryDraft?.catalogId === id ? App.ui.entryDraft : (App.ui.entryDraft = { catalogId: id, exhibitorId: h.people[0].id, email: h.email, rabbits: [newRabbit()], error: "" });
      return { workspace: "member", area: "registershows", title: "Rabbit registration", html: `<h1>Enter rabbits</h1><p class="sub">${esc(eventLabel(event))}</p>
<p class="note">Local submission for secretary review only. Entry fees, deadlines, breed eligibility and official class rules are not configured. Confirm those with the show secretary; no real-show acceptance or payment occurs here.</p>
${draft.error ? `<div class="err" role="alert">${esc(draft.error)}</div>` : ""}
<form id="rabbit-entry-form" onsubmit="event.preventDefault();App.actions.submitEntry()">
<div class="card grid g11"><div><label for="entry-exhibitor">Exhibitor</label><select id="entry-exhibitor">${h.people.map((p) => `<option value="${esc(p.id)}" ${draft.exhibitorId === p.id ? "selected" : ""}>${esc(p.name)} · ${esc(p.division)}</option>`).join("")}</select></div><div><label for="entry-email">Contact email</label><input id="entry-email" type="email" required maxlength="254" value="${esc(draft.email)}"></div></div>
${draft.rabbits.map((rabbit, i) => `<fieldset class="card entry-rabbit" data-index="${i}"><legend>Rabbit ${i + 1}</legend>
<div class="grid entry-fields">${[["ear", "Ear / tattoo"], ["breed", "Breed"], ["variety", "Variety"]].map(([field, label]) => `<div><label for="rabbit-${i}-${field}">${label}</label><input id="rabbit-${i}-${field}" data-field="${field}" required maxlength="100" value="${esc(rabbit[field])}"></div>`).join("")}
<div><label for="rabbit-${i}-sex">Sex</label><select id="rabbit-${i}-sex" data-field="sex">${["Buck", "Doe"].map((sex) => `<option ${rabbit.sex === sex ? "selected" : ""}>${sex}</option>`).join("")}</select></div>
<div><label for="rabbit-${i}-class">Class (per show catalog)</label><input id="rabbit-${i}-class" data-field="className" required maxlength="100" placeholder="e.g. Senior" value="${esc(rabbit.className)}"></div></div>
<div class="entry-show-options"><b>Enter this rabbit in:</b>${event.shows.map((s) => `<label><input type="checkbox" value="${esc(s.arba)}" ${rabbit.shows.includes(s.arba) ? "checked" : ""}>${esc(s.name)} · ${esc(s.type)} <small>${esc(s.arba)}</small></label>`).join("")}</div>
${draft.rabbits.length > 1 ? `<button type="button" class="btn sm ghost" data-act="removeEntryRabbit" data-index="${i}">Remove rabbit ${i + 1}</button>` : ""}</fieldset>`).join("")}
<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addEntryRabbit">+ Add rabbit</button><button type="submit" class="btn sm">Submit demo registration</button><a href="#registershows" data-go="registershows">Back to shows</a></div></form>` };
    } catch (error) { return errorView(error.message); }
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
  App.actions.addEntryRabbit = () => { captureDraft().rabbits.push(newRabbit()); App.render(); };
  App.actions.removeEntryRabbit = (el) => { captureDraft().rabbits.splice(Number(el.dataset.index), 1); App.render(); };
  App.actions.submitEntry = () => {
    if (!App.$("#rabbit-entry-form").reportValidity()) return;
    const draft = captureDraft();
    try {
      const row = B.submitRegistration(App.db, draft.catalogId, { ...draft, householdId }, App.today());
      App.audit("Demo rabbit registration submitted", `${row.id} · ${row.catalogId} · ${row.rabbits.length} rabbits · no payment or email`, row.exhibitor);
      App.ui.entryDraft = null;
      App.toast("Registration saved for show-secretary review. No payment or real-show entry.");
      App.go("registershows");
    } catch (error) { draft.error = error.message; App.render(); }
  };
  App.actions.withdrawEntry = (el) => {
    if (!confirm("Withdraw this local demo registration? Nothing will be emailed.")) return;
    try {
      const row = B.withdrawRegistration(App.db, householdId, el.dataset.id);
      App.audit("Demo registration withdrawn", el.dataset.id, row.exhibitor);
      App.render();
    } catch (error) { App.toast(error.message); }
  };
  V.showentries = () => {
    const c = club();
    if (!c) return errorView("No area clubs on file.", "show");
    const rows = App.db.registrations.filter((r) => r.showClubId === c.id);
    return { workspace: "show", area: "showentries", title: "Exhibitor entries", html: `<h1>Exhibitor entries</h1>
<div class="toolbar"><label for="entry-club">Area club</label><select id="entry-club" onchange="App.ui.showClubId=this.value;App.render()">${App.db.showClubs.map((item) => `<option value="${esc(item.id)}" ${item.id === c.id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select><a href="#showadmin" data-go="showadmin">Open / close demo entries</a></div>
<p class="note">Local registrations for this area club only. Reviewing is not real-show acceptance, payment verification or class/eligibility validation. No emails or judging reports are generated.</p>
<section class="card office-lists">${rows.map((r) => `<details><summary>${esc(r.exhibitor)} · ${esc(App.db.showCatalog.find((e) => e.id === r.catalogId)?.date)} · ${esc(r.status)}</summary><p>${esc(r.id)} · ${esc(r.email)} · ${esc(App.db.showCatalog.find((e) => e.id === r.catalogId)?.city)}</p>${details(r)}<p class="office-text">${esc(r.reviewNote)}</p>
${r.status !== "Withdrawn" ? `<form data-id="${esc(r.id)}" onsubmit="event.preventDefault();App.actions.reviewEntry(this)"><label>Review status<select name="status"><option ${r.status === "Reviewed (demo)" ? "selected" : ""}>Reviewed (demo)</option><option ${r.status === "Needs correction" ? "selected" : ""}>Needs correction</option></select></label><label>Note to exhibitor<textarea name="note" rows="2" maxlength="2000">${esc(r.reviewNote)}</textarea></label><button class="btn sm ghost" type="submit">Save review</button></form>` : ""}</details>`).join("") || '<p class="sub">No exhibitor registrations received for this club yet.</p>'}</section>` };
  };
  App.actions.reviewEntry = (form) => {
    try {
      const fields = Object.fromEntries(new FormData(form));
      const row = B.reviewRegistration(App.db, club().id, form.dataset.id, fields.status, fields.note);
      App.audit("Demo registration reviewed", `${row.id} · ${row.status}`);
      App.toast("Review saved. MemberClubHub can see it; no email sent.");
      App.render();
    } catch (error) { App.toast(error.message); }
  };
  App.actions.toggleShowEntries = (el) => {
    try {
      const c = club(), e = App.db.showCatalog.find((item) => item.id === el.dataset.id);
      if (!e) throw new Error("Published show not found.");
      B.setEntriesOpen(App.db, e.id, c.id, !e.entriesOpen, App.today());
      App.audit(e.entriesOpen ? "Demo show entries opened" : "Demo show entries closed", `${c.name} · ${e.id}`);
      App.render();
    } catch (error) { App.toast(error.message); }
  };
})();
