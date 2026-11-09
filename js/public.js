/* Breed Club Hub demo: public and member pages.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const pub = (area, html, title, after) => ({ admin: false, area, html, title, after });
  const ME = "H1";
  const showTile = (e) => `<article class="card tile"><span class="chip">${App.fmt(e.date)}</span><h2>${esc(e.club)}</h2><p>${esc(e.city)}, ${esc(e.state)}</p><small>${e.shows.map((s) => esc(s.name)).join(" · ")}<br>Secretary: ${esc(e.secretary)}</small></article>`;

  V.home = () => {
    const d = db(), t = App.today();
    const next = d.events.filter((e) => e.status === "sanctioned" && e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
    return pub("home", `
<div class="hero"><h1>${esc(d.club.name)}</h1><p>The national specialty club for Rhinelander rabbits: standings, show results and everything you need to show with us.</p>
<a class="btn" style="background:#fff;color:var(--brand)" data-go="join">Join or renew</a> <a class="btn" style="background:rgba(255,255,255,.2)" data-go="signin">Member sign in</a></div>
<div class="grid g3" style="margin-bottom:24px">
 <a class="big" data-go="results"><div class="ic">🏆</div><h2>Results &amp; Standings</h2><p>Sweepstakes, quality points, Rabbit of the Year, nationals and convention.</p></a>
 <a class="big" data-go="events"><div class="ic">📅</div><h2>Upcoming shows</h2><p>${next.length} sanctioned shows coming up.${next[0] ? ` Next: ${esc(next[0].club)}, ${esc(next[0].city)} ${next[0].state} · ${App.fmtShort(next[0].date)}.` : ""}</p></a>
 <a class="big" data-go="host"><div class="ic">📋</div><h2>Request a sanction</h2><p>Showing at an host club's show? Get Rhinelander sanctioned there so your wins earn sweepstakes points.</p></a>
</div>
<div class="row section-heading"><h2>Upcoming shows</h2><a href="#registershows" data-go="registershows">Enter rabbits at participating host club shows →</a></div>
<div class="tile-grid" style="margin-bottom:16px">${next.map(showTile).join("") || "<p>No upcoming shows.</p>"}</div>
<div class="card"><h2>Your points belong in your account</h2><p>Sweepstakes (overall, Black and Blue), Quality Points, Rabbit of the Year and Herdsman, with Nationals and Convention filters.</p><a data-go="points">Sign in to see your points</a></div>`, "Home");
  };

  V.events = () => {
    const d = db(), t = App.today(), tab = App.ui.evTab || "upcoming";
    const sanc = d.events.filter((e) => e.status === "sanctioned");
    const up = sanc.filter((e) => e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
    const past = sanc.filter((e) => e.date < t).sort((a, b) => (a.date < b.date ? 1 : -1));
    return pub("events", `<h1>Shows</h1><p class="sub">${esc(d.club.abbr)}-sanctioned shows. <a href="#registershows" data-go="registershows">Register rabbits at participating host club shows</a>—a separate workflow from breed sanctions.</p>
<div class="tabs"><a class="${tab === "upcoming" ? "on" : ""}" onclick="App.ui.evTab='upcoming';App.render()">Upcoming (${up.length})</a><a class="${tab === "status" ? "on" : ""}" onclick="App.ui.evTab='status';App.render()">Report status</a></div>
${tab === "upcoming" ? `<div class="tile-grid">${up.map(showTile).join("") || `<p class="sub">No upcoming shows.</p>`}</div>`
    : `<p class="sub" style="margin-top:-8px">A show report is the results. The host club's show secretary sends it within 30 days, then points post.</p>
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Host club</th><th>Shows</th><th>Report</th></tr></thead><tbody>
${past.map((e) => `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state}</small></td><td>${e.shows.length}</td><td>${e.report === "processed" ? `<span class="chip ok">In · ${App.fmtShort(e.reportOn)}</span>` : e.reportDelivery ? '<span class="chip info">Demo handoff · awaiting review</span>' : `<span class="chip warn">Waiting ${App.days(e.date, t)} days</span>`}</td></tr>`).join("")}
</tbody></table></div>`}`, "Shows");
  };

  V.breeders = () => pub("breeders", `<h1>Breeders</h1><p class="${App.sampleMode ? "demo-instruction" : "sub"}">${App.sampleMode ? "Fictional directory examples for this preview only. These are not actual breeders or contact information." : `Actual public listings from <a href="https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/" target="_blank" rel="noopener">RRCA's breeder directory</a>. Stored in your local data file, not in source code. ${db().breederSource ? `Imported ${esc(db().breederSource.importedOn)} · ${db().breeders.length} listings.` : "No listings imported."} Not a live feed or proof of current membership.`}</p>
<div class="toolbar"><input aria-label="Find a breeder" placeholder="Find a breeder by name, rabbitry, city or state…" oninput="App.$$('.breeder-tile').forEach(e=>e.hidden=!e.textContent.toLowerCase().includes(this.value.toLowerCase()))"></div>
<div class="tile-grid">${(App.sampleMode ? B.SAMPLE_BREEDERS : db().breeders).map(({ name, rabbitry, city, state, email, phone }) => `<article class="card tile breeder-tile"><span class="chip">${esc(state)}</span><h2>${esc(rabbitry || name)}</h2>${rabbitry ? `<small>${esc(name)}</small>` : ""}<p>${esc(city)}, ${esc(state)}</p><a href="mailto:${esc(email)}">Email breeder</a>${phone ? `<br><a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${esc(phone)}</a>` : ""}</article>`).join("") || '<p class="sub">No breeder seed listings are used in working-data mode. Load your local data file or restore a backup containing the imported directory.</p>'}</div>`, "Breeders");

  /* ---------- Request a sanction (portal) ---------- */
  V.host = () => {
    const me = App.household(ME);
    const r = App.ui.rq || (App.ui.rq = { q: "", eventPick: null, club: "", city: "", state: "", date: "", secretary: "", secEmail: "", shows: [], name: me.people[0].name, email: me.email, pay: "PayPal", from: "" });
    const c = db().club;
    const payInfo = r.pay === "PayPal" ? `Send to <b>${esc(c.secretary.paypal)}</b> with the show name in the note.` : `Payable to ${esc(c.abbr)}. Mail to <b>${esc(c.secretary.name)}, ${esc(c.secretary.mail)}</b>.`;
    return pub("host", `
<div class="rq">
<p class="demo-instruction">Demo requests are saved locally, not sent to clubs. No payment is collected or email sent.</p>
<div style="margin-bottom:8px"><h1 style="font-size:24px">Request a Rhinelander sanction</h1>
<p class="sub" style="margin:0;font-size:14px">So your Rhinelander wins at an host club's show count toward ${esc(c.abbr)} sweepstakes. Prefer email? <a href="mailto:${esc(c.secretary.email)}">${esc(c.secretary.email)}</a></p></div>
<div class="steps5">
 <div class="step" tabindex="0"><span class="chip">1</span> You request<div class="tip">List each show at the host club's event and the ARBA sanction number it was given.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">2</span> You pay ${esc(c.abbr)}<div class="tip">Check or PayPal. Open $${c.fees.open} · Youth $${c.fees.youth}, or free with an Open.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">3</span> We confirm payment<div class="tip">The ${esc(c.abbr)} secretary checks your payment came in and approves the request.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">4</span> Show secretary is told<div class="tip">The ${esc(c.abbr)} sanction numbers (like ${esc(c.prefix)}ZOA0601) appear in HostClubHub after approval. No copying them back through you. Demo only: no email sent.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">5</span> After the show<div class="tip">The host club's show secretary hands off the report to the breed club for review. Nothing for you to send. In this demo only handoff metadata is recorded; results are not imported or scored.</div></div>
</div>
<div class="rq-grid">
 <div class="card">
  <h2>1. Which show?</h2>
  <input id="show" placeholder="Search host club, city or date (e.g. Sagebrush)" value="${esc(r.q)}" oninput="App.showFill(this.value)">
  <div id="showfill" style="margin-top:10px"></div>
 </div>
 <div class="card">
  <h2>2. About you</h2>
  <input placeholder="Your name" value="${esc(r.name)}" oninput="App.ui.rq.name=this.value" style="margin-bottom:6px"><input placeholder="Your email" value="${esc(r.email)}" oninput="App.ui.rq.email=this.value">
  <h2 style="margin-top:14px">3. How will you pay?</h2>
  <div class="paypick">${["PayPal", "Check"].map((p) => `<label class="${r.pay === p ? "on" : ""}" onclick="App.ui.rq.pay='${p}';App.render()"><input type="radio" name="pay" ${r.pay === p ? "checked" : ""}> ${p}</label>`).join("")}</div>
  <p style="font-size:13px;margin:6px 0">${payInfo}</p>
  <input placeholder="Paying from another account or name? (optional)" value="${esc(r.from)}" oninput="App.ui.rq.from=this.value">
  <div class="rq-total"><b id="tot"></b><a class="btn" data-act="sendRequest">Send request</a></div>
 </div>
</div>
</div>`, "Request a sanction", App.drawShowFill);
  };
  const matches = (s, q) => (s.club + " " + s.city + " " + s.state + " " + App.fmt(s.date) + " " + s.date).toLowerCase().includes(q);
  App.showFill = (v) => {
    const r = App.ui.rq, q = v.toLowerCase().trim();
    r.q = v;
    const hit = q.length >= 3 ? db().showCatalog.find((s) => matches(s, q)) : null;
    if (!hit) Object.assign(r, { club: "", shows: [] });
    else if (hit.club !== r.club || hit.date !== r.date)
      Object.assign(r, { eventPick: hit.id, club: hit.club, city: hit.city, state: hit.state, date: hit.date, secretary: hit.secretary, secEmail: hit.secEmail, shows: hit.shows.map((s) => ({ name: s.name, type: s.type, arba: s.arba })) });
    App.drawShowFill();
  };
  App.drawShowFill = () => {
    const r = App.ui.rq, c = db().club, el = App.$("#showfill");
    if (!el) return;
    const fake = { shows: r.shows };
    const fee = (s) => B.feeFor(c, fake, s);
    if (r.club) {
      el.innerHTML = `<div class="note" style="margin-bottom:8px;padding:8px 12px">✓ <b>${esc(r.club)}</b> · ${App.fmt(r.date)} · ${esc(r.city)}, ${esc(r.state)} · Show secretary ${esc(r.secretary)}</div>
<div class="srow" style="font-size:11px;text-transform:uppercase;color:var(--muted);font-weight:600"><span>Show name <span title="Use the names from the host club's catalog. Clubs name shows anything: Open B, Battle of the Blues, Full Arch Frenzy…" style="cursor:help">ⓘ</span></span><span>Type</span><span>ARBA #</span><span>Fee</span><span></span></div>
${r.shows.map((s, i) => `<div class="srow"><input placeholder="e.g. Open A" value="${esc(s.name)}" oninput="App.ui.rq.shows[${i}].name=this.value"><select onchange="App.ui.rq.shows[${i}].type=this.value;App.drawShowFill()"><option ${s.type === "Open" ? "selected" : ""}>Open</option><option ${s.type === "Youth" ? "selected" : ""}>Youth</option></select><input class="mono" placeholder="ZOA0601" value="${esc(s.arba)}" oninput="this.value=this.value.toUpperCase().replace(/\\s/g,'');App.ui.rq.shows[${i}].arba=this.value"><span class="chip">${fee(s) ? "$" + fee(s) : "free"}</span><a title="Remove" style="color:var(--muted)" onclick="App.ui.rq.shows.splice(${i},1);App.drawShowFill()">✕</a></div>`).join("")}
<a style="font-size:14px" onclick="App.ui.rq.shows.push({name:'',type:'Open',arba:''});App.drawShowFill()">+ Add another show</a>`;
    } else {
      el.innerHTML = `<p class="sub" style="font-size:13px;margin:0">${r.q.trim().length >= 3 ? "No show found. Try the host club's name or city, or email the secretary." : "Find the show, then list each show that day you want Rhinelander sanctioned at, with its ARBA number."}</p>`;
    }
    const total = r.shows.reduce((t, s) => t + fee(s), 0);
    App.$("#tot").textContent = `Total ${App.money(total)}${r.shows.length ? " · " + r.shows.length + " show" + (r.shows.length > 1 ? "s" : "") : ""}`;
  };
  App.actions.sendRequest = () => {
    const r = App.ui.rq, d = App.db;
    const shows = r.shows.filter((s) => s.name.trim() && s.arba.trim());
    if (!r.club || !shows.length) return App.toast("Choose a show and list at least one sanction with its ARBA #");
    if (!r.name.trim() || !/^\S+@\S+\.\S+$/.test(r.email)) return App.toast("Enter your name and a valid email");
    const taken = shows.find((s) => d.sanctions.some((x) => x.arba === s.arba) || d.events.some((e) => e.status === "requested" && e.shows.some((y) => y.arba === s.arba)));
    if (taken) return App.toast(`${taken.arba} is already sanctioned or requested`);
    const e = { id: B.nextId(d, "E"), catalogId: r.eventPick, club: r.club, city: r.city, state: r.state, date: r.date || App.today(), secretary: r.secretary || "(not given)", secEmail: r.secEmail || "",
      requestedBy: r.name.trim(), requesterEmail: r.email.trim(), requesterHouseholdId: ME, source: "Portal", receivedOn: App.today(), status: "requested", paid: false, report: "upcoming", reportOn: null,
      note: r.from ? "Paying from: " + r.from : "", shows: shows.map((s) => ({ name: s.name.trim(), type: s.type, arba: s.arba })) };
    d.events.push(e);
    App.audit("Sanction request received (Portal)", `${e.club} · ${e.shows.length} show(s) · ${App.money(App.total(e))} by ${r.pay} · from ${e.requestedBy}`);
    App.ui.rq = null;
    App.toast("Demo request saved for BreedClubHub. No email or payment sent.");
    App.render();
  };

  V.signin = (choice = "member") => {
    const workspace = ["member", "show", "breed"].includes(choice) ? choice : "member";
    const names = { member: "MemberClubHub", show: "HostClubHub", breed: "BreedClubHub" };
    const areaClub = db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
    const sampleEmail = workspace === "member" ? App.household(ME)?.email : workspace === "show" ? areaClub?.email : db().club.secretary.email;
    const email = App.sampleMode ? sampleEmail : "demo@example.com";
    return { workspace, signin: true, title: "Sign in", html: `<form id="demo-signin" class="login card" data-workspace="${workspace}" onsubmit="event.preventDefault();App.actions.demoSignIn()">
<h1>Demo login</h1><p class="sub">${names[workspace]}</p>
<label for="signin-email">Example email</label><input id="signin-email" type="email" required value="${esc(email || "demo@example.com")}">
<p class="demo-instruction">This is a preview, not a secure login. No password or sign-in link is sent.</p>
<button class="btn block" type="submit">Continue to demo</button>
<p style="font-size:13px;margin-bottom:0"><a href="#welcome" data-go="welcome">Choose a different workspace</a></p></form>` };
  };
  App.actions.demoSignIn = () => {
    const form = App.$("#demo-signin");
    if (!form.reportValidity()) return;
    const workspace = form.dataset.workspace;
    App.demoSessions[workspace] = true;
    const pending = App.ui.signinNext;
    App.ui.signinNext = null;
    App.go(pending?.workspace === workspace ? pending.route : { member: "me", breed: "admin", show: "showadmin" }[workspace]);
  };

  /* ---------- Join / renew: one page ---------- */
  const newJoin = (clubKey = "breed") => ({ clubKey, householdId: ME, action: "new", plan: "Individual", years: 1, region: "Domestic", people: [{ name: "", division: "Adult", dob: "" }], email: "", phone: "", address: "", state: "", country: "USA", payment: "PayPal", rabbitry: "", consent: false, err: "" });
  App.actions.chooseJoinClub = (key) => { if (!key) return; App.ui.join = null; App.go("join/" + key); };
  App.actions.startRenewal = (el) => {
    const h = App.household(ME);
    const key = el?.dataset.club || "breed";
    const roster = db().showClubs.find((c) => c.id === key)?.members.filter((m) => m.householdId === ME);
    App.ui.join = Object.assign(newJoin(key), { action: "renew", plan: key === "breed" ? h.plan : roster?.length > 1 ? "Family" : roster?.[0]?.division === "Youth" ? "Youth" : "Individual",
      people: (key === "breed" ? h.people : roster?.length ? roster : [h.people[0]]).map(({ name, division, dob }) => ({ name, division: division || "Adult", dob: dob || "" })), email: h.email, phone: h.phone, address: h.address, state: h.state });
    App.go("join/" + key);
  };
  V.join = (key = "breed") => {
    const club = B.membershipClubs(db()).find((c) => c.key === key);
    if (!club) return pub("join", '<h1>Club not found</h1><a data-go="memberships">Choose a club</a>', "Join / Renew");
    const j = App.ui.join?.clubKey === key ? App.ui.join : (App.ui.join = newJoin(key));
    const breed = key === "breed";
    let amount, feeError = "";
    try { amount = B.applicationAmount(db(), Object.assign({}, j, { date: App.today() })); }
    catch (error) { feeError = error.message; }
    const select = (key, label, choices) => `<div><label for="join-${key}">${label}</label><select id="join-${key}" onchange="App.ui.join.${key}=${key === "years" ? "+this.value" : "this.value"};App.render()">${choices.map(([v, l]) => `<option value="${v}" ${j[key] === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
    const input = (key, label, type = "text", required = true) => `<div><label for="join-${key}">${label}</label><input id="join-${key}" type="${type}" ${required ? "required" : ""} value="${esc(j[key])}" oninput="App.ui.join.${key}=this.value"></div>`;
    const descriptions = { Individual: "One adult, age 19 or older.", Youth: "One youth, younger than 19.", "Husband/Wife": "Two adults in the same household.", Family: breed ? "Two adults and up to three children." : "2 to 10 people sharing an address (demo policy)." };
    return pub("join", `<h1>Join or renew</h1><p class="sub">${esc(club.name)}</p>
${App.clubChooser(key)}
<p class="demo-instruction">Demo only: use fictional contact information. Youth age out on their 19th birthday, not by school grade. No payment is collected.</p>
${j.err ? `<div class="err" role="alert">${esc(j.err)}</div>` : ""}
<form id="join-form" onsubmit="event.preventDefault();App.actions.submitJoin()">
<div class="card join-options">${select("action", "Membership", [["new", "New membership"], ["renew", "Renewal"]])}${select("plan", "Plan", (breed ? Object.keys(B.MEMBERSHIP_FEES.Domestic) : ["Individual", "Youth", "Family"]).map((p) => [p, p]))}${select("years", "Term", breed ? [[1, "1 year"], [3, "3 years"]] : [[1, "1 year"]])}${breed ? select("region", "Fee schedule", [["Domestic", "Domestic (U.S.)"], ["Foreign", "Foreign"]]) : "<p>Host dues are set by this club's secretary.</p>"}</div>
<div class="grid join-body">
 <div class="card"><h2>People on the membership</h2><p class="sub eligibility">${descriptions[j.plan]} Shared mailing address.</p>
 <div class="join-person headings"><span>Name</span><span>Division</span><span>Youth birthday</span><span></span></div>
 ${j.people.map((p, i) => `<div class="join-person"><input required aria-label="Person ${i + 1} full name" placeholder="Full name" value="${esc(p.name)}" oninput="App.ui.join.people[${i}].name=this.value"><select aria-label="Person ${i + 1} division" onchange="App.ui.join.people[${i}].division=this.value;App.render()">${["Adult", "Youth"].map((v) => `<option ${p.division === v ? "selected" : ""}>${v}</option>`).join("")}</select><input type="date" aria-label="Person ${i + 1} youth birthday" ${p.division === "Youth" ? "required" : "disabled"} value="${esc(p.dob)}" oninput="App.ui.join.people[${i}].dob=this.value">${j.people.length > 1 ? `<button type="button" class="remove-person" aria-label="Remove person ${i + 1}" onclick="App.ui.join.people.splice(${i},1);App.render()">×</button>` : "<span></span>"}</div>`).join("")}
 ${j.people.length < (j.plan === "Family" ? breed ? 5 : 10 : j.plan === "Husband/Wife" ? 2 : 1) ? `<button type="button" class="btn sm ghost" onclick="App.ui.join.people.push({name:'',division:App.ui.join.people.filter(p=>p.division==='Adult').length<2?'Adult':'Youth',dob:''});App.render()">+ Add person</button>` : ""}
 <div class="grid contact-grid">${input("email", "Email", "email")}${input("phone", "Phone", "tel", false)}${input("rabbitry", "Rabbitry (optional)", "text", false)}${input("address", "Mailing address (street, city, ZIP)")}${input("state", "State / province")}${input("country", "Country")}</div>
 </div>
 <div class="card join-payment"><h2>Membership dues</h2><p><b>Payable to ${esc(club.name)}</b></p><div class="row"><span>${j.action === "new" ? "New" : "Renewal"} · ${j.years} year${j.years === 3 ? "s" : ""}</span><strong class="stat">${amount === undefined ? "Not available" : App.money(amount)}</strong></div>
 ${feeError ? `<p class="err" role="alert">${esc(feeError)}</p>` : ""}
 <p class="sub eligibility">${j.region} · USD · ${esc(j.plan)}</p>
 ${select("payment", "Payment preference", [["PayPal", "PayPal"], ["Check", "Check"]])}
 <p class="payment-info demo-instruction">This demo does not take payments. ${breed ? 'For real payment instructions, use <a href="https://rhinelanderrabbits.com/join-the-rrca/" target="_blank" rel="noopener">RRCA\'s official Join page</a>.' : "Ask this host club's secretary for real payment instructions."}</p>
 ${breed ? `<p class="sub eligibility">Membership year: July 1-June 30. A 30-day renewal grace period applies; late renewals use new-member rates.</p><label class="consent"><input type="checkbox" ${j.consent ? "checked" : ""} required onchange="App.ui.join.consent=this.checked">I agree to the <a href="${B.RULE_SOURCES.rrca}" target="_blank" rel="noopener">RRCA rules</a> and <a href="${B.RULE_SOURCES.conduct}" target="_blank" rel="noopener">Code of Conduct</a> (prepared February 20, 2026; effective July 1, 2026).</label>` : ""}
 <button class="btn block" type="submit" ${feeError ? "disabled" : ""}>Save demo application</button>
 <p class="demo-instruction">Saved locally for this club's secretary. No payment or email is sent. Approval is separate.</p>
 </div>
</div></form>`, "Join / Renew");
  };
  App.actions.submitJoin = () => {
    const j = App.ui.join;
    if (!App.$("#join-form").reportValidity()) return;
    try {
      const application = B.submitMembership(db(), j, App.today());
      App.audit("Demo membership application saved", `${application.id} · ${application.clubName} · ${j.plan} · ${App.money(application.amount)}`);
      App.ui.join = null;
      App.toast("Application saved for this club. No payment or email sent.");
      App.go("memberships");
    } catch (error) { j.err = error.message; App.render(); }
  };
  V.applications = () => V.memberships();
})();
