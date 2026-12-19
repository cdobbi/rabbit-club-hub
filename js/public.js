/* Rabbit Club Hub: public and member pages.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const ADMIN_EMAIL = "hopncode@gmail.com";
  const isSiteAdministrator = () => App.auth?.enabled && App.auth.session?.is_admin &&
    App.auth.session.email?.trim().toLowerCase() === ADMIN_EMAIL;
  const db = () => App.db;
  const pub = (area, html, title, after) => ({ admin: false, area, html, title, after });
  const memberLookup = (form) => ({ name: form.elements.name.value.trim(), email: form.elements.memberEmail.value.trim(), phone: form.elements.memberPhone.value.trim(), number: form.elements.number.value.trim() });
  const ownMembership = (key) => {
    const h = App.household(App.memberId());
    if (key === "breed") return h.active || h.expires ? { household: h, person: h.people[0], expires: h.expires } : null;
    const member = db().showClubs.find((c) => c.id === key)?.members.find((m) => m.householdId === App.memberId());
    return member ? { household: h, person: h.people[0], expires: member.expires } : null;
  };
  /* Applies the Me / Another individual choice to a draft. `form` only needs .elements[name].value, so the join page and the dialog share it. */
  App.applyRecipient = (kind, draft, form, showError) => {
    const choice = form.elements.recipient.value;
    let name = choice === "self" ? App.household(App.memberId()).people[0].name : form.elements.name.value.trim();
    const existing = choice === "other" && kind === "join" ? form.elements.existing.value : "";
    const lookup = memberLookup(form);
    if (choice === "other") {
      try {
        B.personName(name);
        if (kind === "join") { B.contactEmail(lookup.email, true); B.contactPhone(lookup.phone, true); }
      } catch (error) { showError(error.message); return false; }
    }
    const membershipMatches = choice === "other" && kind === "join" ? B.findMembershipMatches(db(), draft.clubKey, lookup) : [];
    const error = !name ? "Enter the person's name." : choice === "other" && kind === "join" && !existing && membershipMatches.length !== 1 ? "Choose whether this person is already a member." : choice === "other" && kind === "join" && membershipMatches.length !== 1 && name.trim().split(/\s+/).length < 2 ? "Enter a full name, or add matching details to identify one person." : "";
    if (error) { showError(error); return false; }
    const current = kind === "join" ? choice === "self" ? ownMembership(draft.clubKey) : membershipMatches.length === 1 ? membershipMatches[0] : null : null;
    if (current && !current.expires) { showError("This membership has no expiration date. Contact the secretary before paying."); return false; }
    if (choice === "other" && current) name = current.person.name;
    Object.assign(draft, { recipientChoice: choice, recipientName: name, recipientExisting: existing, recipientNumber: lookup.number });
    if (kind === "join") {
      draft.requesterHouseholdId = App.memberId();
      const match = current;
      if (match) {
        draft.action = match.expires < App.today() && draft.clubKey === "breed" && App.days(match.expires, App.today()) > 30 ? "new" : "renew";
        draft.currentMembershipId = match.household.id;
        draft.currentExpires = match.expires;
        if (draft.clubKey === "breed") {
          draft.plan = match.household.plan;
          draft.region = match.household.region || "Domestic";
        } else {
          const roster = db().showClubs.find((c) => c.id === draft.clubKey).members.filter((m) => m.householdId === match.household.id);
          draft.plan = roster.length > 1 ? "Family" : roster[0].division === "Youth" ? "Youth" : "Individual";
        }
      }
      if (choice === "other") {
        draft.householdId = null;
        if (match) { draft.recipientExisting = "yes"; draft.matchEvidence = lookup; }
        else {
          if (membershipMatches.length > 1) draft.recipientExisting = "unknown";
          draft.action = existing === "yes" || membershipMatches.length > 1 ? "renew" : "new";
        }
        draft.people = [{ name, division: "Adult", dob: "" }];
      } else if (match && draft.clubKey === "breed") {
        draft.people = match.household.people.map(({ name: personName, division, dob }) => ({ name: personName, division, dob: dob || "" }));
        Object.assign(draft, { email: match.household.email, phone: match.household.phone, address: match.household.address, state: match.household.state });
      } else if (match) {
        const roster = db().showClubs.find((c) => c.id === draft.clubKey).members.filter((m) => m.householdId === App.memberId());
        draft.people = roster.map(({ name: personName, division, dob }) => ({ name: personName, division: division || "Adult", dob: dob || "" }));
        Object.assign(draft, { email: match.household.email || "", phone: match.household.phone || "", address: match.household.address || "", state: match.household.state || "" });
      } else if (choice === "self") {
        const own = App.household(App.memberId());
        draft.people = [{ name: own.people[0].name, division: "Adult", dob: "" }];
        Object.assign(draft, { email: own.email, phone: own.phone || "", address: own.address || "", state: own.state || "" });
      }
    } else draft.beneficiary = name;
    return true;
  };
  /* First step of the Join / renew page: Me (preselected) or another individual, with a live note about any matching membership. */
  const recipientStep = (club) => `<h1>Join or renew</h1><p class="sub">${esc(club.name)}</p>
<p class="sub join-back"><a href="#memberships" data-go="memberships">← My memberships</a></p>
<form id="join-who" onsubmit="event.preventDefault();App.actions.submitRecipient()" oninput="App.updateRecipientForm(this)" onchange="App.updateRecipientForm(this)">
<fieldset class="join-type"><legend>Who is this for?</legend><label><input type="radio" name="recipient" value="self" checked> Me</label><label><input type="radio" name="recipient" value="other"> Another individual</label></fieldset>
<div class="join-other" hidden>
<label>Name<input name="name" maxlength="200" autocomplete="off"></label>
<label>Member's email (optional)<input name="memberEmail" type="email" maxlength="254"></label>
<label>Member's phone (optional, 10 digits)<input name="memberPhone" type="tel" maxlength="100"></label>
<label>Membership number (optional)<input name="number" maxlength="200"></label>
<label>Already a member?<select name="existing"><option value="">Choose one</option><option value="no">No</option><option value="yes">Yes</option><option value="unknown">Not sure</option></select></label>
</div>
<p id="recipient-status" role="status" hidden></p>
<p id="join-who-error" class="err" role="alert" hidden></p>
<button class="btn sm" type="submit">Continue</button></form>`;
  App.updateRecipientForm = (form) => {
    const draft = App.ui.join, other = form.elements.recipient.value === "other";
    form.querySelector(".join-other").hidden = !other;
    const status = App.$("#recipient-status");
    status.hidden = true;
    const name = other ? form.elements.name.value.trim() : App.household(App.memberId()).people[0].name;
    if (!name) return;
    const matches = other ? B.findMembershipMatches(db(), draft.clubKey, memberLookup(form)) : [];
    const match = other ? matches.length === 1 ? matches[0] : null : ownMembership(draft.clubKey);
    if (match) {
      status.textContent = !match.expires ? `${other ? "Membership for " + match.person.name : "Your membership"} has no expiration date. Contact the secretary before paying.`
        : `${other ? match.person.name + "'s membership" : "Your membership"} ${match.expires < App.today() ? "expired" : "expires"} ${App.fmt(match.expires)}.${match.expires >= App.today() ? " An early renewal adds time after that date." : ""}`;
      status.hidden = false;
    } else if (other && matches.length > 1) {
      status.textContent = "More than one membership matches this name. The secretary will confirm the correct record.";
      status.hidden = false;
    }
  };
  App.actions.submitRecipient = () => {
    const form = App.$("#join-who"), error = App.$("#join-who-error");
    error.hidden = true;
    const showError = (message) => { error.textContent = message; error.hidden = false; };
    if (App.applyRecipient("join", App.ui.join, form, showError)) App.render();
  };
  const typeCounts = (e) => ["Open", "Youth"].map((type) => [type, e.shows.filter((s) => s.type === type).length]).filter(([, n]) => n).map(([type, n]) => `${type}${n > 1 ? " ×" + n : ""}`).join(" · ");
  const payTarget = (club) => club || db().club;
  const payBtn = (method, club) => method === "Zelle"
    ? `<span class="btn pay-btn" style="cursor:default">Zelle: ${esc(payTarget(club).payLinks?.Zelle || "")}</span>`
    : `<a class="btn pay-btn" href="${esc(payTarget(club).payLinks?.[method] || "#")}" target="_blank" rel="noopener noreferrer">Pay with ${esc(method)} →</a>`;
  App.payInstructions = (method, note = "", club) => {
    const c = payTarget(club);
    if (method === "Check") return `<p class="demo-instruction">Mail a check payable to <b>${esc(c.checkTo || c.name)}</b> to <b>${esc(c.mail ?? c.secretary?.mail ?? "")}</b>. ${esc(note)}</p>`;
    if (method === "Card (demo)") return `<p class="demo-instruction">Save the request first, then use the payment form from your account.</p>`;
    return B.payOptions(c).includes(method) ? `<div class="pay-info">${payBtn(method, c)}<span>${esc(note)}</span></div>` : `<div class="pay-info"><span>${esc(method)} isn't set up yet. Choose another way to pay.</span></div>`;
  };
  App.payLine = (club) => {
    const c = payTarget(club), mail = c.mail ?? c.secretary?.mail ?? "";
    const links = B.payOptions(c).filter((m) => m !== "Check" && m !== "Card (demo)").map((m) => m === "Zelle" ? `Zelle ${esc(c.payLinks.Zelle)}` : `<a href="${esc(c.payLinks[m])}" target="_blank" rel="noopener noreferrer">${esc(m)}</a>`);
    return `<p class="pay-line">Pay ${esc(c.abbr || c.name)}: credit card${links.length ? " · " + links.join(" · ") : ""} · or mail a check${mail ? " to " + esc(mail) : ""}</p>`;
  };
  App.payHow = (method, club) => { const c = payTarget(club); return method === "Check" ? "Mail a check" : method === "Card (demo)" ? "Credit card" : B.payOptions(c).includes(method) ? (method === "Zelle" ? `Zelle ${esc(c.payLinks.Zelle)}` : `<a href="${esc(c.payLinks[method])}" target="_blank" rel="noopener noreferrer">Pay with ${esc(method)}</a>`) : ""; };
  const showTile = (e) => `<article class="card tile"><span class="chip">${App.fmt(e.date)}</span><h2>${esc(e.club)}</h2><p>${esc(e.city)}, ${esc(e.state)} · ${typeCounts(e)}</p><small>${e.shows.map((s) => esc(s.name)).join(" · ")}<br>Secretary: ${esc(e.secretary)}</small></article>`;

  V.home = () => {
    const d = db(), t = App.today();
    const next = d.events.filter((e) => e.status === "sanctioned" && e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
    return pub("home", `
<div class="hero"><h1>${esc(d.club.name)}</h1><p class="demo-instruction">${B.isRrca(d.club) ? "The national specialty club for Rhinelander rabbits: standings, show results and everything you need to show with us." : "Standings, show results and everything you need to show with us."}</p>
<a class="btn" style="background:#fff;color:var(--brand)" data-go="join">Join or renew</a> <a class="btn" style="background:rgba(255,255,255,.2)" data-go="signin">Member sign in</a></div>
<div class="grid g3" style="margin-bottom:24px">
 <a class="big" data-go="standings"><div class="ic">🏆</div><h2>Standings</h2><p class="demo-instruction">Sweepstakes, Quality Points, Rabbit of the Year and Herdsman standings.</p></a>
 <a class="big" data-go="events"><div class="ic">📅</div><h2>Upcoming shows</h2><p>${next.length} sanctioned shows coming up.${next[0] ? ` Next: ${esc(next[0].club)}, ${esc(next[0].city)} ${next[0].state} · ${App.fmtShort(next[0].date)}.` : ""}</p></a>
 <a class="big" data-go="host"><div class="ic">📋</div><h2>Request a sanction</h2><p class="demo-instruction">${B.isRrca(d.club) ? "A Rhinelander sanction allows wins to count toward sweepstakes points." : "Request a sanction from this club."}</p></a>
</div>
<div class="row section-heading"><h2>Upcoming shows</h2><a href="#registershows" data-go="registershows">Enter rabbits at participating host club shows →</a></div>
<div class="tile-grid" style="margin-bottom:16px">${next.map(showTile).join("") || "<p>No upcoming shows.</p>"}</div>
<div class="card"><h2>Your points</h2><p class="demo-instruction">Your account contains rabbit and show points and running totals.</p><a data-go="points">Sign in to see your points</a></div>`, "Home");
  };

  V.events = () => {
    const d = db(), t = App.today(), ui = App.ui.ev || (App.ui.ev = { tab: "upcoming", status: "pending", state: "" });
    const sanc = d.events.filter((e) => e.status === "sanctioned");
    const states = [...new Set(sanc.map((e) => e.state))].sort();
    const inState = (e) => !ui.state || e.state === ui.state;
    const up = sanc.filter((e) => e.date >= t && inState(e)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const past = sanc.filter((e) => e.date < t && inState(e)).sort((a, b) => (a.date < b.date ? 1 : -1));
    const done = past.filter((e) => e.report === "processed"), waiting = past.filter((e) => e.report !== "processed");
    const lastProcessed = done.map((e) => e.reportOn).filter(Boolean).sort().pop();
    const person = new Map(d.households.flatMap((h) => h.people.map((p) => [p.id, p.name])));
    const awards = B.pointsLedger(d, { category: "Sweepstakes" }).filter((r) => r.award === "BOB" || r.award === "BOS");
    const withResults = past.filter((e) => d.sanctions.some((s) => s.eventId === e.id && awards.some((a) => a.sanctionNumber === s.number)));
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const byMonth = (list, render) => [...list.reduce((m, e) => m.set(e.date.slice(0, 7), [...(m.get(e.date.slice(0, 7)) || []), e]), new Map())]
      .map(([k, items]) => `<h2 class="month-head">${months[+k.slice(5) - 1]} ${k.slice(0, 4)}</h2>${items.map(render).join("")}`).join("");
    const tab = (key, label) => `<a class="${ui.tab === key ? "on" : ""}" onclick="App.ui.ev.tab='${key}';App.render()">${label}</a>`;
    const stateFilter = `<label class="inline-filter">State<select onchange="App.ui.ev.state=this.value;App.render()"><option value="">All states</option>${states.map((s) => `<option ${s === ui.state ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>`;
    const resultCard = (e) => `<article class="card result-card"><h3>${esc(e.club)}</h3><small>${esc(e.city)}, ${esc(e.state)} · ${App.fmt(e.date)}</small>${d.sanctions.filter((s) => s.eventId === e.id).map((s) => {
      const won = awards.filter((a) => a.sanctionNumber === s.number);
      return won.length ? `<div class="result-show"><b>${esc(s.show)}</b> <span class="chip">${esc(s.type)}</span> <small>${won[0].rabbitCount} rabbits · ${won[0].exhibitorCount} exhibitors</small><ul>${won.map((a) => `<li><span class="chip ${a.award === "BOB" ? "ok" : "info"}">${a.award}</span> ${esc(person.get(a.personId) || "")} · ${esc(a.ear)} · ${esc(a.variety)}</li>`).join("")}</ul></div>` : "";
    }).join("")}</article>`;
    const statusRow = (e) => {
      const days = App.days(e.date, t);
      const chip = e.report === "processed" ? `<span class="chip ok">In · ${App.fmtShort(e.reportOn)}</span>` : e.reportHandoffOverride?.status === "issue" ? '<span class="chip warn">Handoff issue reported</span>' : B.reportReceived(e) ? '<span class="chip info">Handoff · awaiting review</span>' : `<span class="chip ${days > 30 ? "bad" : "warn"}">Waiting ${days} days</span>`;
      return `<div class="status-row"><div><b>${esc(e.club)}</b><small>${esc(e.city)}, ${esc(e.state)} · ${App.fmt(e.date)} · ${typeCounts(e)}</small></div>${chip}</div>`;
    };
    const body = ui.tab === "upcoming" ? `<div class="tile-grid">${up.map(showTile).join("") || `<p class="sub">No upcoming shows.</p>`}</div>`
      : ui.tab === "results" ? byMonth(withResults, resultCard) || `<p class="sub">No results posted yet.</p>`
      : `<div class="seg" role="group" aria-label="Report status"><button class="${ui.status === "pending" ? "on" : ""}" onclick="App.ui.ev.status='pending';App.render()">Waiting (${waiting.length})</button><button class="${ui.status === "done" ? "on" : ""}" onclick="App.ui.ev.status='done';App.render()">Processed (${done.length})</button></div>
${lastProcessed ? `<p class="sub">Results last processed ${App.fmt(lastProcessed)}</p>` : ""}${byMonth(ui.status === "done" ? done : waiting, statusRow) || `<p class="sub">Nothing here.</p>`}`;
    return pub("events", `<h1>Shows</h1><p><a href="#registershows" data-go="registershows">Register rabbits at participating host club shows</a></p><p class="demo-instruction">${esc(d.club.abbr)}-sanctioned shows.</p>
<p class="demo-instruction">A show report is the results. The host club's show secretary sends it within 30 days, then points post. Entering at a host club's show is separate from breed sanctions.</p>
<div class="tabs">${tab("upcoming", `Upcoming (${up.length})`)}${tab("results", "Results")}${tab("status", "Report status")}</div>
<div class="toolbar">${stateFilter}</div>
${body}`, "Shows");
  };

  const STANDINGS = {
    "Sweepstakes": "Total points earned at sanctioned shows this points year.",
    "Quality Points": "Best of Breed and Best Opposite Sex wins at shows with at least 5 rabbits from 3 exhibitors.",
    "Rabbit of the Year": "The year's top-scoring rabbits, ranked by ear number.",
    "Herdsman": "Depth of the herd: every rabbit that won Best of Breed or Best Opposite Sex.",
  };
  V.standings = (category) => {
    const s = App.ui.standings || (App.ui.standings = { category: "Sweepstakes", division: "Open", year: String(db().club.pointsYear), variety: "" });
    if (B.POINT_CATEGORIES.includes(category)) s.category = category;
    const rows = B.standings(db(), s), max = Math.max(1, ...rows.map((r) => r.total));
    const years = [...new Set([String(db().club.pointsYear), ...db().pointEntries.map((r) => String(Number(r.date.slice(0, 4)) - (r.date.slice(5) < "07-01" ? 1 : 0)))])].sort().reverse();
    const rabbitView = s.category === "Rabbit of the Year", hasVariety = s.category === "Sweepstakes" || rabbitView;
    const you = (r) => App.demoSessions.member && r.householdId === App.memberId();
    const who = (r) => rabbitView ? `${esc(r.ear)} <small>${esc(r.name)}</small>` : esc(r.name);
    const medal = ["🥇", "🥈", "🥉"];
    const podium = rows.slice(0, 3).map((r, i) => `<div class="pod pod${i + 1}${you(r) ? " mine" : ""}"><span class="medal">${medal[i]}</span><b>${who(r)}</b><small>${esc(r.state)} · ${r.shows} shows</small><strong>${r.total.toLocaleString()}</strong></div>`).join("");
    const heads = { "Sweepstakes": ["Exhibitor", "State", "Shows", "Total"], "Quality Points": ["Exhibitor", "State", "BOB", "BOS", "Total"], "Rabbit of the Year": ["Rabbit", "State", "Shows", "BOS pts", "BOB pts", "Total"], "Herdsman": ["Exhibitor", "State", "Shows", "Points"] }[s.category];
    const cells = (r) => ({ "Sweepstakes": [who(r), r.state, r.shows], "Quality Points": [who(r), r.state, r.bob, r.bos], "Rabbit of the Year": [who(r), r.state, r.shows, r.bosPoints, r.bobPoints], "Herdsman": [`${who(r)}<br><small>${r.rabbits.map(([ear, n]) => `${esc(ear)} (${n})`).join(" · ")}</small>`, r.state, r.shows] }[s.category]);
    const table = rows.length ? `<div class="card scroll sheet standings-table" tabindex="0" aria-label="Standings"><table><thead><tr><th>Place</th>${heads.map((h, i) => `<th${i >= 2 ? ' class="num"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr class="${you(r) ? "mine" : ""}"><td class="place">${r.place}</td>${cells(r).map((c, i) => `<td${i >= 2 ? ' class="num"' : ""}>${c}</td>`).join("")}<td class="num total"><i class="bar" style="width:${Math.round((r.total / max) * 100)}%"></i><b>${r.total.toLocaleString()}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="sub">No results for this selection yet.</p>`;
    const set = (key, value) => `App.ui.standings.${key}='${value}';App.render()`;
    return pub("standings", `<h1>Standings</h1><p class="sub">${esc(db().club.name)} · ${s.year}-${Number(s.year) + 1} points year</p>
<p class="demo-instruction">Pick a category, then Open or Youth. Standings come from posted show reports. Your own row is highlighted when you are signed in.</p>
<div class="tabs standings-tabs">${B.POINT_CATEGORIES.map((c) => `<a class="${c === s.category ? "on" : ""}" onclick="${set("category", c)}">${c}</a>`).join("")}</div>
<p class="demo-instruction">${STANDINGS[s.category]}</p>
<div class="standings-bar"><div class="seg" role="group" aria-label="Division">${["Open", "Youth"].map((v) => `<button class="${s.division === v ? "on" : ""}" onclick="${set("division", v)}">${v}</button>`).join("")}</div>
<label class="inline-filter">Year<select onchange="App.ui.standings.year=this.value;App.render()">${years.map((y) => `<option value="${y}" ${y === s.year ? "selected" : ""}>${y}-${Number(y) + 1}</option>`).join("")}</select></label>
${hasVariety ? `<label class="inline-filter">Variety<select onchange="App.ui.standings.variety=this.value;App.render()">${[["", "Overall"], ["Black", "Black"], ["Blue", "Blue"]].map(([v, l]) => `<option value="${v}" ${v === s.variety ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
<span class="count">${rows.length} ${rabbitView ? "rabbits" : "exhibitors"}</span></div>
${podium ? `<div class="podium">${podium}</div>` : ""}${table}`, "Standings");
  };
  V.results = V.standings;

  V.breeders = () => pub("breeders", `<h1>Breeders</h1>${App.sampleMode || (!B.isRrca(db().club) && !db().breeders.length) ? "" : `<p class="demo-instruction">Public listings from <a href="https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/" target="_blank" rel="noopener">RRCA's breeder directory</a>. ${db().breederSource ? `Imported ${esc(db().breederSource.importedOn)} · ${db().breeders.length} listings.` : "No listings imported."} Not a live feed or proof of current membership.</p>`}
<div class="toolbar"><input aria-label="Find a breeder" placeholder="Find a breeder by name, rabbitry, city or state…" oninput="App.$$('.breeder-tile').forEach(e=>e.hidden=!e.textContent.toLowerCase().includes(this.value.toLowerCase()))"></div>
<div class="tile-grid">${(App.sampleMode ? B.SAMPLE_BREEDERS : db().breeders).map(({ name, rabbitry, city, state, email, phone }) => `<article class="card tile breeder-tile"><span class="chip">${esc(state)}</span><h2>${esc(rabbitry || name)}</h2>${rabbitry ? `<small>${esc(name)}</small>` : ""}<p>${esc(city)}, ${esc(state)}</p><a href="mailto:${esc(email)}">Email breeder</a>${phone ? `<br><a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${esc(phone)}</a>` : ""}</article>`).join("") || '<p class="sub">No breeders listed.</p>'}</div>`, "Breeders");

  /* ---------- Request a sanction (portal) ---------- */
  V.host = () => {
    const me = App.household(App.memberId());
    const r = App.ui.rq || (App.ui.rq = { q: "", eventPick: null, club: "", city: "", state: "", date: "", secretary: "", secEmail: "", shows: [], name: me.people[0].name, email: me.email, beneficiary: "", pay: "Card (demo)", from: "" });
    const c = db().club;
    const payInfo = App.payInstructions(r.pay, "Include the show name in the note.");
    const summaryShow = r.club ? `${esc(r.club)} · ${App.fmt(r.date)}` : "";
    App.stepChecks["rq-show"] = () => (App.ui.rq?.club && App.ui.rq.shows.some((s) => s.name.trim() && s.arba.trim()) ? "" : "Choose a show and list at least one sanction with its ARBA #.");
    App.stepChecks["rq-recipient"] = () => {
      if (!r.recipientChoice) return "Choose Me or Another individual.";
      if (!r.beneficiary.trim()) return "Enter who the sanction payment is for.";
      try { r.beneficiary.split(/[,;&]/).forEach((name) => B.personName(name)); }
      catch (error) { return error.message; }
      return "";
    };
    return pub("host", `
<div class="rq">
<h1>Request a sanction · ${esc(c.name)}</h1>
<p class="demo-instruction">Sanctions allow wins at a host club's show to count toward ${esc(c.abbr)} sweepstakes. Email: <a href="mailto:${esc(c.secretary.email)}">${esc(c.secretary.email)}</a>.</p>
<p class="demo-instruction">After you submit a request, ${esc(c.abbr)} reviews it. Open sanctions are $${c.fees.open}; Youth are $${c.fees.youth}, or free with an Open.</p>
${db().breedClubs?.length > 1 ? `<label for="rq-breed">Breed club<select id="rq-breed" onchange="App.actions.chooseRequestClub(this.value)">${db().breedClubs.map((b) => `<option value="${esc(b.id)}" ${b.id === c.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>` : ""}
<div class="stepper" id="rq-steps">
${App.stepOpen(0, "Which show?", summaryShow, "rq-show")}
  <input id="show" placeholder="Search host club, city or date (e.g. Sagebrush)" value="${esc(r.q)}" oninput="App.showFill(this.value)">
  <div id="showfill" style="margin-top:10px"></div>
${App.stepClose()}
${App.stepOpen(1, "About you", esc(r.name), "rq-recipient")}
  <div class="grid g11"><input placeholder="Your name" required aria-label="Your name" value="${esc(r.name)}" oninput="App.ui.rq.name=this.value"><input type="email" required placeholder="Your email" aria-label="Your email" value="${esc(r.email)}" oninput="App.ui.rq.email=this.value"></div>
  <fieldset id="rq-recipient" class="join-type"><legend>Who is this for?</legend><label><input type="radio" name="rq-recipient" value="self" ${r.recipientChoice === "self" ? "checked" : ""} onchange="App.actions.chooseSanctionRecipient(this.value)"> Me</label><label><input type="radio" name="rq-recipient" value="other" ${r.recipientChoice === "other" ? "checked" : ""} onchange="App.actions.chooseSanctionRecipient(this.value)"> Another individual</label></fieldset>
  ${r.recipientChoice === "other" ? `<label>Who is this sanction payment for?<input required maxlength="200" placeholder="Exhibitor or exhibitors' names" value="${esc(r.beneficiary || "")}" oninput="App.ui.rq.recipientName=App.ui.rq.beneficiary=this.value"></label>` : ""}
  <p class="demo-instruction">Enter the exhibitor or exhibitors, even when someone else requests or pays for the sanction.</p>
${App.stepClose()}
${App.stepOpen(2, "How will you pay?", esc(r.pay === "Card (demo)" ? "Credit card" : r.pay))}
  <div class="paypick">${B.payOptions(db().club).map((p) => `<label class="${r.pay === p ? "on" : ""}" onclick="App.ui.rq.pay='${p}';App.render()"><input type="radio" name="pay" ${r.pay === p ? "checked" : ""}> ${p === "Card (demo)" ? "Credit card" : p}</label>`).join("")}</div>
  ${payInfo}
  <input placeholder="Paying from another account or name? (optional)" value="${esc(r.from)}" oninput="App.ui.rq.from=this.value">
  <div class="rq-total"><b id="tot"></b><a class="btn" data-act="sendRequest">Send request</a></div>
${App.stepClose(true)}
</div>
</div>`, "Request a sanction", () => { App.drawShowFill(); });
  };
  App.actions.chooseSanctionRecipient = (choice) => {
    App.ui.rq.recipientChoice = choice;
    App.ui.rq.beneficiary = choice === "self" ? App.household(App.memberId()).people[0].name : (App.ui.rq.recipientName || "");
    App.render();
  };
  const matches = (s, q) => (s.club + " " + s.city + " " + s.state + " " + App.fmt(s.date) + " " + s.date + " " + s.shows.map((show) => show.name).join(" ")).toLowerCase().includes(q);
  App.showFill = (v) => {
    Object.assign(App.ui.rq, { q: v, eventPick: null, club: "", shows: [] });
    App.drawShowFill();
  };
  App.actions.chooseSanctionShow = (el) => {
    const hit = db().showCatalog.find((show) => show.id === el.dataset.id && show.date >= App.today());
    if (!hit) return App.toast("Choose an upcoming published event.");
    Object.assign(App.ui.rq, { q: hit.club, eventPick: hit.id, club: hit.club, city: hit.city, state: hit.state, date: hit.date,
      secretary: hit.secretary, secEmail: hit.secEmail, shows: hit.shows.map((s) => ({ name: s.name, type: s.type, arba: s.arba })) });
    App.$("#show").value = hit.club;
    App.drawShowFill();
  };
  App.drawShowFill = () => {
    const r = App.ui.rq, c = db().club, el = App.$("#showfill");
    if (!el) return;
    const fake = { shows: r.shows };
    const fee = (s) => B.feeFor(c, fake, s);
    if (r.club) {
      el.innerHTML = `<div class="note" style="margin-bottom:8px;padding:8px 12px">✓ <b>${esc(r.club)}</b> · ${App.fmt(r.date)} · ${esc(r.city)}, ${esc(r.state)} · Show secretary ${esc(r.secretary)}</div>
<div class="srow" style="font-size:11px;text-transform:uppercase;color:var(--muted);font-weight:600"><span>Show name</span><span>Type</span><span>ARBA #</span><span>Fee</span><span></span></div>
${r.shows.map((s, i) => `<div class="srow"><span>${esc(s.name)}</span><span>${esc(s.type)}</span><span class="mono">${esc(s.arba)}</span><span class="chip">${fee(s) ? "$" + fee(s) : "free"}</span>${r.shows.length > 1 ? `<a title="Remove" style="color:var(--muted)" onclick="App.ui.rq.shows.splice(${i},1);App.drawShowFill()">✕</a>` : "<span></span>"}</div>`).join("")}`;
    } else {
      const events = db().showCatalog.filter((event) => event.date >= App.today() && matches(event, r.q.toLowerCase().trim()));
      el.innerHTML = events.map((event) => `<div class="row"><span>${esc(event.club)} · ${App.fmt(event.date)} · ${esc(event.city)}, ${esc(event.state)}</span><button type="button" class="btn sm ghost" data-act="chooseSanctionShow" data-id="${esc(event.id)}">Choose event</button></div>`).join("") || '<p class="sub">No upcoming published events match. Try another host club, city or date.</p>';
    }
    const total = r.shows.reduce((t, s) => t + fee(s), 0);
    App.$("#tot").textContent = `Total ${App.money(total)}${r.shows.length ? " · " + r.shows.length + " show" + (r.shows.length > 1 ? "s" : "") : ""}`;
  };
  App.actions.sendRequest = () => {
    if (!App.guardSteps("rq-steps")) return;
    const r = App.ui.rq, d = App.db;
    const shows = r.shows.filter((s) => s.name.trim() && s.arba.trim());
    if (!r.club || !shows.length) return App.toast("Choose a show and list at least one sanction with its ARBA #");
    const catalog = d.showCatalog.find((event) => event.id === r.eventPick);
    if (!catalog || catalog.club !== r.club || catalog.date !== r.date || catalog.city !== r.city || catalog.state !== r.state ||
      catalog.secretary !== r.secretary || catalog.secEmail !== r.secEmail || shows.some((show) => !catalog.shows.some((published) =>
      published.arba === show.arba && published.name === show.name && published.type === show.type))) return App.toast("The published event changed. Choose it again.");
    try {
      B.personName(r.name);
      B.contactEmail(r.email);
      if (r.beneficiary?.trim()) r.beneficiary.split(/[,;&]/).forEach((name) => B.personName(name));
    }
    catch (error) { return App.toast(error.message); }
    if (!r.beneficiary?.trim() || r.beneficiary.trim().length > 200) return App.toast("Enter who the sanction payment is for (up to 200 characters).");
    const taken = shows.find((s) => d.sanctions.some((x) => x.arba === s.arba) || d.events.some((e) => e.status === "requested" && e.shows.some((y) => y.arba === s.arba)));
    if (taken) return App.toast(`${taken.arba} is already sanctioned or requested`);
    const e = { id: B.nextId(d, "E"), catalogId: r.eventPick, club: r.club, city: r.city, state: r.state, date: r.date || App.today(), secretary: r.secretary || "(not given)", secEmail: r.secEmail || "",
      requestedBy: r.name.trim(), requesterEmail: r.email.trim(), requesterHouseholdId: App.memberId(), beneficiary: r.beneficiary.trim(), source: "Portal", receivedOn: App.today(), status: "requested", paid: false, paymentMethod: r.pay, report: "upcoming", reportOn: null,
      note: r.from ? "Paying from: " + r.from : "", shows: shows.map((s) => ({ name: s.name.trim(), type: s.type, arba: s.arba })) };
    d.events.push(e);
    App.audit("Sanction request received (Portal)", `${e.club} · ${e.shows.length} show(s) · ${App.money(App.total(e))} by ${r.pay} · from ${e.requestedBy}`);
    App.ui.rq = null;
    delete App.ui.steps["rq-steps"];
    App.toast(r.pay === "Card (demo)" ? "Request saved. Payment form available under My sanctions." : "Request saved. Waiting for the check.");
    App.go("mysanctions");
  };

  const hostDemoAccounts = () => db().showClubs.filter((club) => typeof club.email === "string" && club.email).map((club) => ({ club: club.name, email: club.email }));
  const passwordField = (id, label, autocomplete) => `<label for="${id}">${label}</label><div class="signin-field"><input id="${id}" type="password" autocomplete="${autocomplete}" required><button type="button" class="visibility-toggle" data-act="togglePasswordVisibility" data-target="${id}" data-label="${label}" aria-label="Show ${label.toLowerCase()}" aria-pressed="false" title="Show ${label.toLowerCase()}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>`;
  V.signin = (choice = "member") => {
    const workspace = ["member", "show", "breed"].includes(choice) ? choice : "member";
    const names = { member: "MemberClubHub", show: "HostClubHub", breed: "BreedClubHub" };
    const sampleEmail = workspace === "member" ? App.household(App.memberId())?.email : db().club.secretary.email;
    const email = App.auth?.enabled ? "" : workspace === "show" ? hostDemoAccounts()[0]?.email : sampleEmail;
    const pending = App.ui.signinVerification;
    if (pending?.workspace === workspace) return { workspace, signin: true, title: "Verify email", html: `<div class="login card">
<h1>Verify email</h1><p>${esc(pending.email)}</p>
<button class="btn block" type="button" data-act="completeDemoSignIn">Continue</button></div>` };
    return { workspace, signin: true, title: "Sign in", html: `<form id="demo-signin" class="login card" data-workspace="${workspace}" onsubmit="event.preventDefault();App.actions.demoSignIn()">
<h1>Sign in</h1><p class="sub">${names[workspace]}</p>
${workspace === "show" && !App.auth?.enabled ? `<p>Host club accounts</p><ul>${hostDemoAccounts().map((account) => `<li>${esc(account.club)}: ${esc(account.email)}</li>`).join("")}</ul>` : ""}
<label for="signin-email">Email</label><input id="signin-email" type="email" autocomplete="username" required value="${esc(email || "")}">
${passwordField("signin-password", "Password", "current-password")}
<button class="btn block" type="submit">Continue</button>
<p><a href="#createaccount/${workspace}" data-go="createaccount/${workspace}">Create an account</a></p>
<p style="font-size:13px;margin-bottom:0"><a href="#welcome" data-go="welcome">Choose a different workspace</a></p></form>` };
  };
  V.checkemail = () => {
    const v = App.ui.verifyEmail || { email: "", workspace: "member" };
    return { workspace: v.workspace, signin: true, title: "Check your email", html: `<div class="login card">
<h1>Verify your email</h1><p class="sub">One more step</p>
<p>${v.failed ? "Your account is created, but the verification email could not be sent." : "We sent a verification link to"} <b>${esc(v.email)}</b>.</p>
<p>${v.failed ? "Use the button below to send the link again." : v.workspace === "member" ? "Open the email and select the verification link. It takes you straight into your hub and expires after 24 hours." : "Open the email and select the verification link. The link expires after 24 hours."}</p>
<p id="resend-note" class="access-help" hidden></p>
<button class="btn block" type="button" data-act="resendVerification">${v.failed ? "Try sending the email again" : "Resend verification email"}</button>
<p style="font-size:13px"><a href="#signin/${esc(v.workspace)}" data-go="signin/${esc(v.workspace)}">Back to sign in</a></p></div>` };
  };
  App.actions.resendVerification = async () => {
    const note = App.$("#resend-note");
    try {
      await App.accountRequest("resend-verification", { email: App.ui.verifyEmail?.email || "" });
      note.textContent = "If that address has an account waiting to be confirmed, a new link is on its way.";
    } catch (error) { note.textContent = error.message; }
    note.hidden = false;
  };
  V.createaccount = (choice = "member") => {
    const workspace = ["member", "show", "breed"].includes(choice) ? choice : "member";
    const names = { member: "MemberClubHub", show: "HostClubHub", breed: "BreedClubHub" };
    return { workspace, signin: true, title: "Create an account", html: `<form id="create-account" class="login card" data-workspace="${workspace}" onsubmit="event.preventDefault();App.actions.createAccount()">
<h1>Create an account</h1><p class="sub">${names[workspace]}</p>
${workspace === "breed" && App.breedSignupField ? App.breedSignupField() : workspace === "show" && App.hostSignupField ? App.hostSignupField() : workspace !== "member" ? '<label for="account-club-name">Club name</label><input id="account-club-name" maxlength="200" required>' : '<label for="account-member-name">Your name</label><input id="account-member-name" maxlength="200" required>'}
<label for="account-email">Email</label><input id="account-email" type="email" autocomplete="username" required value="${esc(App.ui.signupDraft?.email || "")}">
${passwordField("account-password", "Password", "new-password")}
${passwordField("account-confirm-password", "Confirm password", "new-password")}
<p class="access-help">After you create the account, we’ll send a verification link to this email address.</p>
<p id="create-account-error" class="access-error" role="alert" hidden></p>
<button class="btn block" type="submit">Create account and send verification email</button>
<p style="font-size:13px;margin-bottom:0"><a href="#signin/${workspace}" data-go="signin/${workspace}">Sign in</a></p></form>` };
  };
  V.adminsignin = () => ({
    workspace: "entry", signin: true, title: "Administration",
    html: App.auth?.enabled ? `<form id="demo-signin" class="login card" data-workspace="admin" onsubmit="event.preventDefault();App.actions.demoSignIn()">
<h1>Administration</h1>
<label for="signin-email">Email</label><input id="signin-email" type="email" autocomplete="username" required>
${passwordField("signin-password", "Password", "current-password")}
<button class="btn block" type="submit">Sign in</button>
${App.auth.bootstrapAvailable ? '<p><a href="#createadmin" data-go="createadmin">Create administrator account</a></p>' : ""}
${App.auth.session?.is_admin ? '<p><a href="#accountapprovals" data-go="accountapprovals">Open Administration</a></p><p><a href="#changepassword" data-go="changepassword">Change password</a></p><p><a href="#" data-act="signOutAccount">Sign out</a></p>' : ""}</form>`
      : '<div class="login card"><h1>Administration</h1><p>Account service is not configured.</p></div>',
  });
  V.createadmin = () => ({
    workspace: "entry", signin: true, title: "Create administrator account",
    html: App.auth?.enabled && App.auth.bootstrapAvailable ? `<form id="create-account" class="login card" data-workspace="admin" onsubmit="event.preventDefault();App.actions.createAccount()">
<h1>Create administrator account</h1>
<label for="account-email">Email</label><input id="account-email" type="email" autocomplete="username" value="${ADMIN_EMAIL}" readonly required>
${passwordField("account-password", "Password", "new-password")}
${passwordField("account-confirm-password", "Confirm password", "new-password")}
<button class="btn block" type="submit">Create account</button>
<p><a href="#adminsignin" data-go="adminsignin">Sign in</a></p></form>`
      : '<div class="login card"><h1>Administrator setup</h1><p>Administrator setup is not available.</p></div>',
  });
  let signupErrorDetail = null;
  App.actions.createAccount = async () => {
    if (!App.auth?.enabled) return App.toast("Account creation is unavailable.");
    const form = App.$("#create-account");
    if (!form.reportValidity()) return;
    if (form.dataset.workspace === "breed" && !App.ui.signupClub) return App.toast("Choose your breed club.");
    if (form.dataset.workspace === "show" && !App.ui.signupHostClub) return App.toast("Choose your host club.");
    if (App.$("#account-password").value !== App.$("#account-confirm-password").value) return App.toast("Passwords do not match.");
    const errorRow = App.$("#create-account-error");
    if (errorRow) errorRow.hidden = true;
    return App.submitCreateAccount(form);
  };
  App.submitCreateAccount = async (form) => {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const signupEmail = App.$("#account-email").value;
      const { account, signedIn, verification } = await App.accountRequest(form.dataset.workspace === "admin" ? "create-admin" : "create", {
        email: App.$("#account-email").value,
        password: App.$("#account-password").value,
        confirmPassword: App.$("#account-confirm-password").value,
        workspace: form.dataset.workspace,
        ...((form.dataset.workspace === "show" && !App.ui.signupHostClub.hostId) || (form.dataset.workspace === "breed" && !App.ui.signupClub.nationalId && !App.ui.signupClub.breedClubId) ? { clubName: App.$("#account-club-name").value } : {}),
        ...(form.dataset.workspace === "show" && App.ui.signupHostClub.hostId ? { hostClubId: App.ui.signupHostClub.hostId } : {}),
        ...(form.dataset.workspace === "breed" && App.ui.signupClub.nationalId ? { nationalClubId: App.ui.signupClub.nationalId } : {}),
        ...(form.dataset.workspace === "breed" && App.ui.signupClub.breedClubId ? { breedClubId: App.ui.signupClub.breedClubId } : {}),
        ...(form.dataset.workspace === "member" ? { memberName: App.$("#account-member-name").value } : {}),
      });
      if (signupErrorDetail && App.$("#app-error-detail").textContent === signupErrorDetail) {
        App.$("#app-error").hidden = true;
      }
      signupErrorDetail = null;
      App.ui.signupClub = App.ui.signupHostClub = App.ui.signupDraft = null;
      if (account.workspace === "admin") App.auth.bootstrapAvailable = false;
      if (verification === "sent" || verification === "failed") {
        App.ui.verifyEmail = { email: signupEmail, workspace: account.workspace, failed: verification === "failed" };
        App.go("checkemail");
        return;
      }
      if (signedIn) {
        App.auth.session = account.is_admin ? account : (await App.accountRequest("session")).account;
        if (!account.is_admin) await App.openAccountPages(App.auth.session);
        App.startAccountActivityTracking();
        App.go(account.is_admin ? "accountapprovals" : { show: "showadmin", breed: "admin", member: "me" }[account.workspace]);
      } else {
        App.go("signin/" + account.workspace);
        App.toast("Account created. Approval is required.");
      }
    } catch (error) {
      if (/Email verification is unavailable/i.test(error.message)) {
        const errorRow = App.$("#create-account-error");
        if (errorRow) {
          errorRow.textContent = "Email delivery is not configured yet, so we could not create the account or send a verification link.";
          errorRow.hidden = false;
        }
      }
      App.reportError(error);
      signupErrorDetail = App.$("#app-error-detail").textContent;
      App.toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  App.actions.demoSignIn = () => {
    const form = App.$("#demo-signin");
    if (!form.reportValidity()) return;
    if (!App.$("#signin-password").value) return App.toast("Enter a password.");
    if (App.auth?.enabled) return App.actions.accountSignIn(form);
    const workspace = form.dataset.workspace;
    let email;
    try { email = B.contactEmail(App.$("#signin-email").value).toLowerCase(); }
    catch (error) { return App.toast(error.message); }
    let clubId, memberId;
    if (workspace === "show") {
      const account = hostDemoAccounts().find((item) => item.email.toLowerCase() === email);
      const club = account && db().showClubs.find((item) => item.name === account.club);
      if (!club) {
        App.toast(account ? "This club is not available in the current data." : "Use one of the listed host-club email addresses.");
        return;
      }
      clubId = club.id;
    }
    if (workspace === "member") {
      const members = db().households.filter((record) => record.email?.toLowerCase() === email);
      if (members.length !== 1) return App.toast("No unique member record matches this email.");
      memberId = members[0].id;
    }
    App.ui.signinVerification = { workspace, email, clubId, memberId };
    App.render();
  };
  App.actions.accountSignIn = async (form) => {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { account } = await App.accountRequest("signin", {
        email: App.$("#signin-email").value,
        password: App.$("#signin-password").value,
        workspace: form.dataset.workspace,
      });
      if (!account) throw new Error("The account session could not be opened.");
      App.db = B.buildSeed();
      App.demoSessions = {};
      delete App.ui.clubAccess;
      delete App.ui.clubAccessError;
      delete App.ui.adminAccounts;
      delete App.ui.adminClubAccess;
      delete App.ui.adminActivity;
      App.auth.session = account;
      App.startAccountActivityTracking();
      if (account.is_admin) App.go("accountapprovals");
      else if (["show", "breed"].includes(account.workspace) && !account.club_id) App.go("clubaccess");
      else {
        await App.openAccountPages(account);
        const routes = { show: "showadmin", breed: "admin", member: "me" };
        App.go(routes[account.workspace]);
      }
    } catch (error) {
      if (/verify your email/i.test(error.message)) {
        App.ui.verifyEmail = { email: App.$("#signin-email").value, workspace: form.dataset.workspace };
        App.go("checkemail");
        return;
      }
      App.reportError(error);
      App.toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  App.actions.signOutAccount = async () => {
    try {
      await App.flushData();
      if (App.dataSaveFailed()) throw new Error("Resolve the data save error before signing out.");
      await App.flushAccountActivity();
      await App.accountRequest("signout", {});
      App.auth.session = null;
      App.demoSessions = {};
      if (App.fileSave) App.save = App.fileSave;
      App.db = B.buildSeed();
      delete App.ui.showClubId;
      delete App.ui.adminAccounts;
      delete App.ui.adminAccountsError;
      delete App.ui.adminTab;
      delete App.ui.adminActivity;
      delete App.ui.adminActivityError;
      delete App.ui.clubAccess;
      delete App.ui.clubAccessError;
      delete App.ui.adminClubAccess;
      delete App.ui.adminClubAccessError;
      delete App.ui.adminClubs;
      delete App.ui.clubSelectionPurpose;
      clearTimeout(adminActivityRefreshTimer);
      App.go("welcome");
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
    }
  };
  App.actions.loadClubAccess = async () => {
    if (App.ui.clubAccessLoading) return;
    App.ui.clubAccessLoading = true;
    try {
      const session = await App.accountRequest("session");
      App.auth.session = session.account;
      App.ui.clubAccess = await App.accountRequest("club-access");
      delete App.ui.clubAccessError;
    } catch (error) {
      App.ui.clubAccessError = error.message;
      App.reportError(error);
    } finally {
      App.ui.clubAccessLoading = false;
      if (location.hash === "#clubaccess") App.render();
    }
  };
  App.actions.selectAccessClub = async (button) => {
    button.disabled = true;
    try {
      const { account } = await App.accountRequest("club-access/select", { clubId: button.dataset.club });
      App.auth.session = account;
      await App.openAccountPages(account);
      delete App.ui.clubAccess;
      App.go(account.workspace === "show" ? "showadmin" : "admin");
    } catch (error) { App.reportError(error); App.toast(error.message); button.disabled = false; }
  };
  App.actions.requestAccessClub = async () => {
    const clubId = App.$("#access-club").value;
    if (!clubId) return App.toast("Choose a club.");
    try {
      await App.accountRequest("club-access/request", { clubId });
      App.toast("Access requested.");
      await App.actions.loadClubAccess();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.requestSelectedClub = async (choice) => {
    try {
      await App.accountRequest("club-access/request", choice);
      delete App.ui.clubSelectionPurpose;
      delete App.ui.clubAccess;
      App.toast("Access requested.");
      App.go("clubaccess");
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  App.actions.requestOtherClub = () => {
    App.ui.clubSelectionPurpose = "request";
    App.go(App.auth.session.workspace === "show" ? "choosehostclub" : "chooseclub");
  };
  App.actions.requestUnlistedClub = () => {
    const form = App.$("#request-unlisted-club");
    if (form.reportValidity()) return App.requestSelectedClub({ clubName: App.$("#request-club-name").value });
  };
  V.requestunlistedclub = () => ({
    workspace: "entry", signin: true, title: "Request club access",
    html: `<form id="request-unlisted-club" class="login card" onsubmit="event.preventDefault();App.actions.requestUnlistedClub()"><h1>Request club access</h1><label for="request-club-name">Club name</label><input id="request-club-name" maxlength="200" required><button class="btn" type="submit">Request access</button><p><a href="#clubaccess" data-go="clubaccess">Back</a></p></form>`,
  });
  App.actions.manageClubAccess = async (button) => {
    const action = button.dataset.action;
    if (action === "remove" && !window.confirm("Remove this person's access to the club?")) return;
    button.disabled = true;
    try {
      await App.accountRequest("club-access/manage", {
        clubId: button.dataset.club, accountId: button.dataset.id, action, position: button.dataset.position,
      });
      App.toast("Club access updated.");
      if (App.auth.session?.is_admin) await App.actions.loadAdminClubAccess();
      else await App.actions.loadClubAccess();
    } catch (error) { App.reportError(error); App.toast(error.message); button.disabled = false; }
  };
  const accessButton = (clubId, accountId, action, label, position = "") =>
    `<button type="button" class="btn sm ghost" data-act="manageClubAccess" data-club="${esc(clubId)}" data-id="${esc(accountId)}" data-action="${action}" data-position="${position}">${label}</button>`;
  const positionButtons = (clubId, accountId, held) => ["secretary", "president"].map((position) =>
    held[position] ? accessButton(clubId, accountId, "release", `Clear ${position}`, position) : accessButton(clubId, accountId, "designate", `Make ${position}`, position)).join("");
  V.clubaccess = () => {
    const account = App.auth?.session, access = App.ui.clubAccess;
    const allowed = account && !account.is_admin && ["show", "breed"].includes(account.workspace);
    let content = "";
    if (App.ui.clubAccessError) content = `<p class="err">${esc(App.ui.clubAccessError)}</p><button class="btn" data-act="loadClubAccess">Retry</button>`;
    else if (!access) content = "<p>Loading club access…</p>";
    else {
      const clubs = access.clubs.map((club) => `<li>${esc(club.name)} — ${club.status === "approved" ? `Approved ${club.id === account.club_id ? "(current)" : ""} <button class="btn sm" data-act="selectAccessClub" data-club="${esc(club.id)}">Open</button>` : "Awaiting approval"}</li>`).join("");
      const choices = access.available.map((club) => `<option value="${esc(club.id)}">${esc(club.name)}</option>`).join("");
      const members = access.members.map((member) => `<tr><td>${esc(member.email)}</td><td>${esc(member.status)}${member.is_secretary ? " · Secretary" : ""}${member.is_president ? " · President" : ""}${!member.email_verified ? " · Email unverified" : ""}</td><td>${member.status === "pending" && member.email_verified ? accessButton(account.club_id, member.id, "approve", "Approve") : ""}${member.status === "approved" ? positionButtons(account.club_id, member.id, { secretary: member.is_secretary, president: member.is_president }) : ""}${accessButton(account.club_id, member.id, "remove", "Remove")}</td></tr>`).join("");
      content = `<h2>Your clubs</h2><ul>${clubs || "<li>No club access yet.</li>"}</ul>
${choices ? `<label for="access-club">Request access to another club</label><select id="access-club"><option value="">Choose a club</option>${choices}</select><button class="btn sm" data-act="requestAccessClub">Request access</button>` : ""}
<p><button class="btn sm ghost" data-act="requestOtherClub">Choose another club</button></p>
${account.is_secretary || account.is_president ? `<h2>Club access</h2><div class="card scroll sheet"><table><thead><tr><th>Email</th><th>Access</th><th>Actions</th></tr></thead><tbody>${members || '<tr><td colspan="3">No accounts.</td></tr>'}</tbody></table></div>` : ""}
<p><button class="btn sm ghost" data-act="loadClubAccess">Refresh</button></p>`;
    }
    return { workspace: "entry", signin: true, title: "Club access", html: allowed
      ? `<h1>Club access</h1>${content}<button class="btn ghost" data-act="signOutAccount">Sign out</button>`
      : '<div class="login card"><h1>Club access</h1><p>Sign in to a club account.</p></div>',
      after: allowed && !access && !App.ui.clubAccessError ? App.actions.loadClubAccess : null };
  };
  App.actions.loadAdminClubAccess = async () => {
    if (App.ui.adminClubAccessLoading) return;
    App.ui.adminClubAccessLoading = true;
    try {
      const [access, clubs] = await Promise.all([
        App.accountRequest("admin/club-access"),
        App.accountRequest("admin/clubs"),
      ]);
      App.ui.adminClubAccess = access.requests;
      App.ui.adminClubs = clubs.clubs;
      delete App.ui.adminClubAccessError;
    } catch (error) {
      App.ui.adminClubAccessError = error.message;
      App.reportError(error);
    } finally {
      App.ui.adminClubAccessLoading = false;
      if (location.hash === "#accountapprovals") App.render();
    }
  };
  App.actions.openAdminClub = async (button) => {
    const clubId = App.$("#admin-open-club").value;
    if (!clubId) return App.toast("Choose a club.");
    button.disabled = true;
    try {
      const { account } = await App.accountRequest("admin/select-club", { clubId });
      App.auth.session = account;
      App.resetClubUi();
      App.db = B.buildSeed();
      if (!await App.openAccountPages(account)) throw new Error("The club could not be opened. Reload and try again.");
      App.go(account.workspace === "show" ? "showadmin" : "admin");
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
      button.disabled = false;
      App.go("accountapprovals");
    }
  };
  const adminClubAccessView = (rows, clubs) => `<label for="admin-open-club">Open a club</label><select id="admin-open-club"><option value="">Choose a club</option>${[["show", "HostClubHub"], ["breed", "BreedClubHub"]].map(([workspace, label]) => `<optgroup label="${label}">${clubs.filter((club) => club.workspace === workspace).map((club) => `<option value="${esc(club.id)}">${esc(club.name)}${club.is_test ? " (test)" : ""}</option>`).join("")}</optgroup>`).join("")}</select><button class="btn sm" data-act="openAdminClub">Open</button>
<p><button class="btn sm ghost" data-act="loadAdminClubAccess">Refresh</button></p>
<div class="card scroll sheet"><table><thead><tr><th>Club</th><th>Account</th><th>Access</th><th>Actions</th></tr></thead><tbody>${rows.map((row) =>
    `<tr><td>${esc(row.name)} (${row.workspace === "show" ? "Host" : "Breed"})</td><td>${esc(row.email)}</td><td>${esc(row.status)}${row.is_secretary ? " · Secretary" : ""}${row.is_president ? " · President" : ""}${!row.email_verified ? " · Email unverified" : ""}</td><td>${row.status === "pending" && !row.has_approved && row.email_verified ? accessButton(row.club_id, row.account_id, "approve", "Approve first account") : ""}${row.status === "approved" ? positionButtons(row.club_id, row.account_id, { secretary: row.is_secretary, president: row.is_president }) : ""}</td></tr>`).join("") || '<tr><td colspan="4">No club accounts.</td></tr>'}</tbody></table></div>`;
  App.actions.loadAdminAccounts = async () => {
    if (App.ui.adminAccountsLoading) return;
    App.ui.adminAccountsLoading = true;
    try {
      const result = await App.accountRequest("list");
      App.ui.adminAccounts = result.accounts;
      delete App.ui.adminAccountsError;
      return true;
    } catch (error) {
      App.reportError(error);
      App.ui.adminAccountsError = error.message;
      App.toast(error.message);
      return false;
    } finally {
      App.ui.adminAccountsLoading = false;
      if (location.hash === "#accountapprovals") App.render();
    }
  };
  let adminActivityRefreshTimer;
  const adminActivityDuration = (value) => {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m` : `${seconds}s`;
  };
  const adminActivityDate = (value) => value ? new Date(value).toLocaleString() : "—";
  App.actions.loadAdminActivity = async () => {
    if (App.ui.adminActivityLoading) return;
    App.ui.adminActivityLoading = true;
    delete App.ui.adminActivityError;
    App.render();
    try {
      const activity = await App.accountRequest("admin/activity");
      if (App.auth?.session?.is_admin) App.ui.adminActivity = activity;
      else delete App.ui.adminActivity;
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
      App.ui.adminActivityError = error.message;
    } finally {
      App.ui.adminActivityLoading = false;
      if (location.hash === "#accountapprovals" && App.ui.adminTab === "activity") App.render();
      clearTimeout(adminActivityRefreshTimer);
      if (location.hash === "#accountapprovals" && App.ui.adminTab === "activity") {
        adminActivityRefreshTimer = setTimeout(() => {
          if (location.hash === "#accountapprovals" && App.ui.adminTab === "activity") App.actions.loadAdminActivity();
        }, 60 * 1000);
      }
    }
  };
  const adminActivityView = (activity) => {
    const accounts = activity.accounts.map((row) => {
      const signedIn = Number(row.signed_in_sessions) || 0;
      const active = Number(row.active_sessions) || 0;
      const status = active
        ? `${active} active · ${signedIn} signed in`
        : signedIn ? `${signedIn} signed in · idle` : "Signed out";
      const statusClass = active ? "ok" : signedIn ? "warn" : "";
      return `<tr><td><b>${esc(row.email)}</b></td><td>${esc({ show: "HostClubHub", breed: "BreedClubHub", member: "MemberClubHub", admin: "Administration" }[row.workspace] || row.workspace)}</td><td>${Number(row.sign_in_count) || 0}</td><td><span class="chip ${statusClass}">${status}</span></td><td>${adminActivityDate(row.last_signed_in_at)}</td><td>${adminActivityDuration(row.total_active_seconds)}</td></tr>`;
    }).join("");
    const sessions = activity.sessions.map((row) => {
      const statusClass = row.status === "Active now" ? "ok" : row.status === "Signed in · idle" ? "warn" : "";
      return `<tr><td><b>${esc(row.email)}</b></td><td>${esc({ show: "HostClubHub", breed: "BreedClubHub", member: "MemberClubHub", admin: "Administration" }[row.workspace] || row.workspace)}</td><td>${adminActivityDate(row.signed_in_at)}</td><td><span class="chip ${statusClass}">${esc(row.status)}</span></td><td>${adminActivityDate(row.last_activity_at)}</td><td>${adminActivityDuration(row.active_seconds)}</td><td>${adminActivityDate(row.ended_at)}</td></tr>`;
    }).join("");
    return `<div class="row" style="flex-wrap:wrap"><h2>Time by account</h2><button class="btn sm ghost" data-act="loadAdminActivity">Refresh</button></div>
<div class="card scroll sheet"><table><thead><tr><th>Email</th><th>Workspace</th><th>Sign-ins</th><th>Current status</th><th>Last sign-in</th><th>Total active time</th></tr></thead><tbody>${accounts || '<tr><td colspan="6">No account activity yet.</td></tr>'}</tbody></table></div>
<h2>Sign-in history</h2><div class="card scroll sheet"><table><thead><tr><th>Email</th><th>Workspace</th><th>Signed in</th><th>Status</th><th>Last activity</th><th>Active time</th><th>Signed out</th></tr></thead><tbody>${sessions || '<tr><td colspan="7">No sign-ins recorded yet.</td></tr>'}</tbody></table></div>`;
  };
  const adminAccountRows = (rows) => rows.map((row) => {
    const archived = !!row.archived_at;
    const locked = !!row.locked_at;
    const status = archived ? "Archived" : locked ? "Locked" : row.email_verified ? "Active" : "Email unverified";
    const statusClass = archived || locked ? "bad" : row.email_verified ? "ok" : "warn";
    const created = row.created_at ? new Date(row.created_at).toLocaleDateString() : "—";
    const actions = row.is_admin ? "" : archived
      ? `<button class="btn sm ok" data-act="restoreAdminAccount" data-id="${esc(row.id)}" data-email="${esc(row.email)}">Restore</button>`
      : `${locked
          ? `<button class="btn sm ghost" data-act="unlockAdminAccount" data-id="${esc(row.id)}" data-email="${esc(row.email)}">Unlock</button>`
          : `<button class="btn sm ghost" data-act="lockAdminAccount" data-id="${esc(row.id)}" data-email="${esc(row.email)}">Lock</button>`}
        <button class="btn sm ghost" data-act="createAccountResetLink" data-id="${esc(row.id)}" data-email="${esc(row.email)}">Copy reset link</button>
        <button class="btn sm ghost" data-act="archiveAdminAccount" data-id="${esc(row.id)}" data-email="${esc(row.email)}">Archive</button>`;
    return `<tr><td><b>${esc(row.email)}</b></td><td>${esc({ show: "HostClubHub", breed: "BreedClubHub", member: "MemberClubHub", admin: "Administration" }[row.workspace] || row.workspace)}</td><td><span class="chip ${statusClass}">${status}</span></td><td>${created}</td><td><div class="quick-actions">${actions}</div></td></tr>`;
  }).join("");
  const adminAccountAction = async (button, action, success, confirmMessage) => {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    button.disabled = true;
    try {
      await App.accountRequest("admin/" + action, { id: button.dataset.id });
      if (await App.actions.loadAdminAccounts()) App.toast(success);
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
      button.disabled = false;
    }
  };
  App.actions.lockAdminAccount = (button) => adminAccountAction(button, "lock", "Account locked and signed out.", `Lock ${button.dataset.email}? They will be signed out and unable to sign in until unlocked.`);
  App.actions.unlockAdminAccount = (button) => adminAccountAction(button, "unlock", "Account unlocked.");
  App.actions.archiveAdminAccount = (button) => adminAccountAction(button, "archive", "Account archived. Its data is preserved and it can be restored.", `Archive ${button.dataset.email}? They will be signed out and blocked from signing in. Their data will be preserved.`);
  App.actions.restoreAdminAccount = (button) => adminAccountAction(button, "restore", "Account restored.");
  App.actions.createAccountResetLink = async (button) => {
    button.disabled = true;
    try {
      const { token } = await App.accountRequest("admin/reset-link", { id: button.dataset.id });
      const link = `${location.origin}${location.pathname}#resetpassword/${token}`;
      try {
        await navigator.clipboard.writeText(link);
        App.toast(`One-time reset link for ${button.dataset.email} copied. It expires in one hour.`);
      } catch {
        window.prompt(`One-time reset link for ${button.dataset.email} (expires in one hour):`, link);
      }
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  V.accountapprovals = () => {
    const allowed = isSiteAdministrator();
    const rows = App.ui.adminAccounts;
    const unverified = rows?.filter((row) => !row.email_verified && !row.archived_at && !row.locked_at).length || 0;
    const locked = rows?.filter((row) => !!row.locked_at && !row.archived_at).length || 0;
    const archived = rows?.filter((row) => !!row.archived_at).length || 0;
    const tab = App.ui.adminTab || "overview";
    const contents = tab === "clubs"
      ? App.ui.adminClubAccessError
        ? `<p class="err">${esc(App.ui.adminClubAccessError)}</p><button class="btn" data-act="loadAdminClubAccess">Retry</button>`
        : !App.ui.adminClubAccess || !App.ui.adminClubs ? "<p>Loading club access…</p>" : adminClubAccessView(App.ui.adminClubAccess, App.ui.adminClubs)
      : tab === "activity"
      ? App.ui.adminActivityError
        ? `<p class="err">${esc(App.ui.adminActivityError)}</p><button class="btn" data-act="loadAdminActivity">Retry</button>`
        : !App.ui.adminActivity ? "<p>Loading activity…</p>" : adminActivityView(App.ui.adminActivity)
      : App.ui.adminAccountsError
        ? `<p class="err">${esc(App.ui.adminAccountsError)}</p><button class="btn" data-act="loadAdminAccounts">Retry</button>`
        : !rows ? "<p>Loading accounts…</p>" : tab === "overview"
          ? `<div class="grid g4" style="margin-bottom:20px">
 <div class="card"><div class="stat">${rows.length}<small>accounts</small></div></div>
 <div class="card"><div class="stat">${unverified}<small>emails to verify</small></div></div>
 <div class="card"><div class="stat">${locked}<small>locked accounts</small></div></div>
 <div class="card"><div class="stat">${archived}<small>archived accounts</small></div></div>
</div>
<div class="grid g2">
 <div class="card"><h2>Needs attention</h2>${unverified
          ? `<p>${unverified} account${unverified === 1 ? "" : "s"} have unverified email addresses.</p><button class="btn sm" onclick="App.ui.adminTab='accounts';App.render()">Review accounts</button>`
          : `<p class="sub">No unverified email addresses.</p>`}</div>
 <div class="card"><h2>Account management</h2><p class="sub">Review account access, restore archived accounts, and prepare one-time password reset links.</p><button class="btn sm" onclick="App.ui.adminTab='accounts';App.render()">Open accounts</button></div>
</div>`
          : `<div class="toolbar"><input id="admin-account-search" placeholder="Search email or workspace…" oninput="App.filterRows('#admin-account-rows', this.value)"></div>
<div class="card scroll sheet"><table><thead><tr><th>Email</th><th>Workspace</th><th>Access</th><th>Created</th><th>Actions</th></tr></thead><tbody id="admin-account-rows">${adminAccountRows(rows) || '<tr><td colspan="5">No accounts found.</td></tr>'}</tbody></table></div>`;
    return { workspace: "entry", signin: true, title: "Administration", html: !allowed
      ? `<div class="admin-console"><div class="login card"><h1>Administration</h1><p>Administrator access is required.</p></div></div>`
      : `<section class="admin-console">
<div class="row" style="flex-wrap:wrap"><div><h1>Administration</h1><p class="sub">Private app administration · ${esc(ADMIN_EMAIL)}</p></div><div class="quick-actions"><a class="btn ghost" href="#changepassword" data-go="changepassword">Change password</a><button class="btn ghost" data-act="signOutAccount">Sign out</button></div></div>
<div class="tabs"><a class="${tab === "overview" ? "on" : ""}" onclick="App.ui.adminTab='overview';App.render()">Overview</a><a class="${tab === "accounts" ? "on" : ""}" onclick="App.ui.adminTab='accounts';App.render()">Accounts (${rows?.length ?? "…"})</a><a class="${tab === "clubs" ? "on" : ""}" onclick="App.ui.adminTab='clubs';App.actions.loadAdminClubAccess()">Club access</a><a class="${tab === "activity" ? "on" : ""}" onclick="App.ui.adminTab='activity';App.actions.loadAdminActivity()">Activity</a></div>${contents}
</section>`,
      after: allowed && tab === "clubs" && !App.ui.adminClubAccess && !App.ui.adminClubAccessError && !App.ui.adminClubAccessLoading ? App.actions.loadAdminClubAccess
        : allowed && !rows && !App.ui.adminAccountsError ? App.actions.loadAdminAccounts
        : allowed && tab === "activity" && !App.ui.adminActivity && !App.ui.adminActivityError && !App.ui.adminActivityLoading ? App.actions.loadAdminActivity : null };
  };
  V.resetpassword = (token = "") => ({
    workspace: "entry", signin: true, title: "Set a new password",
    html: `<div class="admin-reset">${/^[a-f0-9]{64}$/.test(token) ? `<form id="account-reset-form" class="login card" data-token="${esc(token)}" onsubmit="event.preventDefault();App.actions.finishAccountPasswordReset()">
<h1>Set a new password</h1><p class="sub">This one-time link expires after one hour.</p>
<label for="reset-new-password">New password</label><input id="reset-new-password" type="password" autocomplete="new-password" minlength="8" maxlength="1024" required>
<label for="reset-confirm-password">Confirm new password</label><input id="reset-confirm-password" type="password" autocomplete="new-password" minlength="8" maxlength="1024" required>
<button class="btn block" type="submit">Set password</button></form>`
      : `<div class="login card"><h1>Reset link unavailable</h1><p>This reset link is invalid or has expired. Ask the administrator for a new link.</p></div>`}</div>`,
  });
  App.actions.finishAccountPasswordReset = async () => {
    const form = App.$("#account-reset-form");
    if (!form?.reportValidity()) return;
    const password = App.$("#reset-new-password").value;
    const confirmPassword = App.$("#reset-confirm-password").value;
    if (password !== confirmPassword) return App.toast("Passwords do not match.");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await App.accountRequest("reset-password", {
        token: form.dataset.token, password, confirmPassword,
      });
      App.go("signin/" + result.workspace);
      App.toast(result.locked
        ? "Password updated. The account must be unlocked before signing in."
        : "Password updated. Sign in with your new password.");
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  V.changepassword = () => ({
    workspace: "entry", signin: true, title: "Change password",
    html: App.auth?.session ? `<form id="change-password" class="login card" onsubmit="event.preventDefault();App.actions.changeAccountPassword()">
<h1>Change password</h1>
${passwordField("current-password", "Current password", "current-password")}
${passwordField("new-password", "New password", "new-password")}
${passwordField("confirm-new-password", "Confirm new password", "new-password")}
<button class="btn block" type="submit">Change password</button></form>`
      : '<div class="login card"><h1>Change password</h1><p>Sign in before changing your password.</p></div>',
  });
  App.actions.changeAccountPassword = async () => {
    const form = App.$("#change-password");
    if (!form.reportValidity()) return;
    const password = App.$("#new-password").value;
    const confirmPassword = App.$("#confirm-new-password").value;
    if (password !== confirmPassword) return App.toast("Passwords do not match.");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const account = App.auth.session;
      await App.accountRequest("change-password", { currentPassword: App.$("#current-password").value, password, confirmPassword });
      App.auth.session = null;
      App.db = B.buildSeed();
      delete App.ui.showClubId;
      delete App.ui.adminAccounts;
      delete App.ui.adminActivity;
      delete App.ui.adminActivityError;
      clearTimeout(adminActivityRefreshTimer);
      App.go(account.is_admin ? "adminsignin" : "signin/" + account.workspace);
      App.toast("Password changed. Sign in again.");
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  App.actions.togglePasswordVisibility = (button) => {
    const input = document.getElementById(button.dataset.target);
    if (!input || !["password", "text"].includes(input.type)) return;
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    const label = `${visible ? "Hide" : "Show"} ${button.dataset.label.toLowerCase()}`;
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", String(visible));
  };
  App.actions.completeDemoSignIn = () => {
    const pendingVerification = App.ui.signinVerification;
    if (!pendingVerification) return App.toast("Start sign-in before continuing.");
    const { workspace, clubId, memberId } = pendingVerification;
    if (workspace === "show") {
      if (!db().showClubs.some((club) => club.id === clubId)) return App.toast("This club is no longer available.");
      App.ui.showClubId = clubId;
      delete App.ui.hostBreedClubId;
      App.ui.publish = null;
      App.ui.hostContact = null;
      delete App.ui.steps["publish-steps"];
    }
    App.demoSessions = {};
    if (workspace === "member") App.demoSessions.memberId = memberId;
    delete App.ui.signinVerification;
    App.demoSessions[workspace] = true;
    const pending = App.ui.signinNext;
    App.ui.signinNext = null;
    App.go(pending?.workspace === workspace ? pending.route : { member: "me", breed: "admin", show: "showadmin" }[workspace]);
  };

  /* ---------- Join / renew: one page ---------- */
  const newJoin = (clubKey = "breed") => ({ clubKey, householdId: App.memberId(), requesterHouseholdId: App.memberId(), action: "new", plan: "Individual", years: 1, region: "Domestic", people: [{ name: "", division: "Adult", dob: "" }], email: "", phone: "", address: "", state: "", country: "USA", payment: clubKey === "breed" ? "Card (demo)" : "Check", rabbitry: "", committee: false, directoryListing: false, notes: "", consent: false, err: "" });
  App.newJoin = newJoin;
  /* With the club lists available, "who is this for" is asked at the top of the Join a club page; otherwise it is the first step of the join form. */
  App.promptJoin = (key) => {
    if (App.ui.join?.recipientChoice) return;
    if (App.db.hostClubs) { App.ui.joinType = App.ui.joinTypeOnEntry = key === "breed" ? "breed" : "host"; App.ui.join = null; App.go("clubs"); }
  };
  App.actions.startRenewal = (el) => {
    const h = App.household(App.memberId());
    const key = el?.dataset.club || "breed";
    const roster = db().showClubs.find((c) => c.id === key)?.members.filter((m) => m.householdId === App.memberId());
    App.ui.join = Object.assign(newJoin(key), { action: "renew", plan: key === "breed" ? h.plan : roster?.length > 1 ? "Family" : roster?.[0]?.division === "Youth" ? "Youth" : "Individual",
      people: (key === "breed" ? h.people : roster?.length ? roster : [h.people[0]]).map(({ name, division, dob }) => ({ name, division: division || "Adult", dob: dob || "" })), email: h.email, phone: h.phone, address: h.address, state: h.state });
    App.go("join/" + key);
  };
  V.join = (key = "breed") => {
    const club = B.membershipClubs(db()).find((c) => c.key === key);
    if (!club) return pub("join", '<h1>Club not found</h1><a data-go="memberships">Choose a club</a>', "Join / Renew");
    const j = App.ui.join?.clubKey === key ? App.ui.join : (delete App.ui.steps["join-steps"], App.ui.join = newJoin(key));
    if (!j.recipientChoice) return pub("join", recipientStep(club), "Join / Renew", () => App.promptJoin(key));
    const breed = key === "breed";
    let amount, feeError = "";
    try { amount = B.applicationAmount(db(), Object.assign({}, j, { date: App.today() })); }
    catch (error) { feeError = error.message; }
    const select = (key, label, choices) => `<div><label for="join-${key}">${label}</label><select id="join-${key}" onchange="App.ui.join.${key}=${key === "years" ? "+this.value" : "this.value"};App.render()">${choices.map(([v, l]) => `<option value="${v}" ${j[key] === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
    const input = (key, label, type = "text", required = true) => `<div><label for="join-${key}">${label}</label><input id="join-${key}" type="${type}" ${required ? "required" : ""} value="${esc(j[key])}" oninput="App.ui.join.${key}=this.value"></div>`;
    const descriptions = { Individual: "One adult, age 19 or older.", Youth: "One youth, younger than 19.", "Husband/Wife": "Two adults in the same household.", Family: breed ? "Two adults and up to three children." : "2 to 10 people sharing an address." };
    const sumMembership = `${j.action === "new" ? "New" : "Renewal"} · ${esc(j.plan)} · ${j.years} yr`, sumPeople = esc(j.people.map((p) => p.name.trim()).filter(Boolean).join(", "));
    const payClub = breed ? db().club : db().showClubs.find((c) => c.id === key) || db().club;
    if (!B.payOptions(payClub).includes(j.payment)) j.payment = "Card (demo)";
    const lastStep = breed ? 4 : 3, otherRenewal = j.recipientChoice === "other" && (j.action === "renew" || !!j.matchEvidence);
    return pub("join", `<h1>Join or renew</h1><p class="sub">${esc(club.name)}</p>
<p class="demo-instruction">Youth age out on their 19th birthday, not by school grade.</p>
${j.err ? `<div class="err" role="alert">${esc(j.err)}</div>` : ""}
<form id="join-form" onsubmit="event.preventDefault();App.actions.submitJoin()">
<div class="stepper" id="join-steps">
${App.stepOpen(0, "Your membership", sumMembership)}${j.currentExpires ? `<p class="note">${j.recipientChoice === "other" ? "Existing membership" : "Your membership"} ${j.currentExpires < App.today() ? "expired" : "expires"} ${App.fmt(j.currentExpires)}.${j.currentExpires >= App.today() ? " A renewal adds time after that date." : ""}</p>` : ""}<div class="join-options">${j.currentExpires ? `<p><b>${j.action === "renew" ? "Renewal" : "New-member rate after grace period"}</b></p>` : select("action", "Membership", [["new", "New membership"], ["renew", "Renewal"]])}${j.currentExpires && otherRenewal ? `<p>Existing plan: <b>${esc(j.plan)}</b></p>` : select("plan", "Plan", App.plans(breed ? Object.keys(db().club.membershipFees?.[j.region] || {}) : ["Individual", "Youth", "Family"]).map((p) => [p, p]))}${select("years", "Term", breed ? [[1, "1 year"], [3, "3 years"]] : [[1, "1 year"]])}${breed ? "" : "<p>Host dues are set by this club's secretary.</p>"}</div>
${App.stepClose()}
${App.stepOpen(1, "Who the membership is for", sumPeople)}${otherRenewal ? `<p>Renewal for <b>${esc(j.recipientName)}</b>.</p><p class="demo-instruction">${j.matchEvidence ? "The matching membership" : "The membership, once identified by the secretary,"} keeps its existing covered members and details.</p>` : `<p class="demo-instruction">${descriptions[j.plan]} Enter the people covered, even if someone else is applying or paying. Shared mailing address.</p>
 <div class="join-person headings"><span>Name</span><span>Division</span><span>Youth birthday</span><span></span></div>
 ${j.people.map((p, i) => `<div class="join-person"><input required aria-label="Person ${i + 1} full name" placeholder="Full name" value="${esc(p.name)}" oninput="App.ui.join.people[${i}].name=this.value"><select aria-label="Person ${i + 1} division" onchange="App.ui.join.people[${i}].division=this.value;App.render()">${["Adult", "Youth"].map((v) => `<option ${p.division === v ? "selected" : ""}>${v}</option>`).join("")}</select><input type="date" aria-label="Person ${i + 1} youth birthday" ${p.division === "Youth" ? "required" : "disabled"} value="${esc(p.dob)}" oninput="App.ui.join.people[${i}].dob=this.value">${j.people.length > 1 ? `<button type="button" class="remove-person" aria-label="Remove person ${i + 1}" onclick="App.ui.join.people.splice(${i},1);App.render()">×</button>` : "<span></span>"}</div>`).join("")}
 ${j.people.length < (j.plan === "Family" ? breed ? 5 : 10 : j.plan === "Husband/Wife" ? 2 : 1) ? `<button type="button" class="btn sm ghost" onclick="App.ui.join.people.push({name:'',division:App.ui.join.people.filter(p=>p.division==='Adult').length<2?'Adult':'Youth',dob:''});App.render()">+ Add person</button>` : ""}`}
 ${App.stepClose()}
${App.stepOpen(2, "Contact details", esc(j.email))}<div class="grid contact-grid">${input("email", "Email", "email")}${input("phone", "Phone (optional, 10 digits)", "tel", false)}${input("rabbitry", "Rabbitry (optional)", "text", false)}${input("address", "Mailing address (street, city, ZIP)")}${input("state", "State / province")}${input("country", "Country")}</div>
 ${App.stepClose()}
 ${breed ? App.stepOpen(3, "A few extras", "Optional") + `<div class="optional"><label class="consent"><input type="checkbox" ${j.committee ? "checked" : ""} onchange="App.ui.join.committee=this.checked">I'd like to serve on a committee</label><label class="consent"><input type="checkbox" ${j.directoryListing ? "checked" : ""} onchange="App.ui.join.directoryListing=this.checked">List my rabbitry in the breeder directory</label>${input("notes", "Anything else the club should know", "text", false)}</div>` + App.stepClose() : ""}
${App.stepOpen(lastStep, "Dues & payment", amount === undefined ? "" : App.money(amount))}<div class="join-payment"><p><b>Payable to ${esc(club.name)}</b></p><div class="row"><span>${j.action === "new" ? "New" : "Renewal"} · ${j.years} year${j.years === 3 ? "s" : ""}</span><strong class="stat">${amount === undefined ? "Not available" : App.money(amount)}</strong></div>
 ${feeError ? `<p class="err" role="alert">${esc(feeError)}</p>` : ""}
 <p class="sub eligibility">${j.region} · USD · ${esc(j.plan)}</p>
 ${select("payment", "How will you pay?", B.payOptions(payClub).map((m) => [m, m === "Card (demo)" ? "Credit card" : m]))}
 ${App.payInstructions(j.payment, "Include who the membership is for.", payClub)}
  ${breed ? `<p class="demo-instruction">Membership year: July 1-June 30. A 30-day renewal grace period applies; late renewals use new-member rates.</p>` : ""}
  ${breed && B.isRrca(db().club) ? `<label class="consent"><input type="checkbox" ${j.consent ? "checked" : ""} required onchange="App.ui.join.consent=this.checked">I agree to the <a href="${B.RULE_SOURCES.rrca}" target="_blank" rel="noopener">RRCA rules</a> and <a href="${B.RULE_SOURCES.conduct}" target="_blank" rel="noopener">Code of Conduct</a> (prepared February 20, 2026; effective July 1, 2026).</label>` : ""}
 <div class="join-actions"><button class="btn" type="submit" ${feeError ? "disabled" : ""}>Submit application</button><button class="btn pay-btn" type="button" data-act="submitJoinAndPay" ${feeError ? "disabled" : ""}>${({ "Card (demo)": "Submit and pay by credit card", Check: "Submit and pay by check", PayPal: "Submit and pay with PayPal →", Venmo: "Submit and pay with Venmo →", Zelle: "Submit and pay with Zelle" })[j.payment] || "Submit and pay"}</button></div>
 </div>${App.stepClose(true)}
</div></form>`, "Join / Renew", () => App.promptJoin(key));
  };
  App.actions.submitJoin = () => {
    const j = App.ui.join;
    if (!App.guardSteps("join-steps")) return;
    if (!App.$("#join-form").reportValidity()) return;
    try {
      const application = B.submitMembership(db(), j, App.today());
      App.audit("Membership application saved", `${application.id} · ${application.clubName} · ${j.plan} · ${App.money(application.amount)}`);
      App.ui.join = null;
      delete App.ui.steps["join-steps"];
      App.toast("Application saved for this club.");
      App.go("memberships");
    } catch (error) { App.reportError(error); j.err = error.message; App.render(); }
  };
  /* Same as Submit, and PayPal / Venmo open the club's payment link; card, check and Zelle payment details follow on My memberships. */
  App.actions.submitJoinAndPay = () => {
    const j = App.ui.join;
    if (!App.$("#join-form").reportValidity()) return;
    const club = j.clubKey === "breed" ? db().club : db().showClubs.find((c) => c.id === j.clubKey) || db().club;
    const link = club.payLinks?.[j.payment];
    if ((j.payment === "PayPal" || j.payment === "Venmo") && link) window.open(link, "_blank", "noopener");
    return App.actions.submitJoin();
  };
  V.applications = () => V.memberships();
})();
