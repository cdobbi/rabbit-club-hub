/* Rabbit Club Hub: admin pages.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const admin = (area, html, extra) => Object.assign({ admin: true, area, html }, extra || {});
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const numbersFor = (e) => db().sanctions.filter((s) => s.eventId === e.id).map((s) => s.number);
  const reminderThanks = (club) => B.isRrca(club) ? "hosting Rhinelanders at your" : "hosting your";
  const reminderDue = (club) => B.isRrca(club)
    ? "Show reports are due within 30 days of the show, and our members' sweepstakes points can't be posted until it arrives."
    : "Our members' sweepstakes points can't be posted until the show report arrives.";

  /* ---------- Dashboard ---------- */
  V.admin = () => {
    const d = db(), t = App.today();
    const people = d.households.reduce((n, h) => n + h.people.length, 0);
    const soon = d.households.filter((h) => App.status(h) === "Renewing soon");
    const upcoming = d.events.filter((e) => e.status === "sanctioned" && e.date >= t);
    const fees = d.sanctions.reduce((s, x) => s + x.fee, 0);
    const late = d.events.filter((e) => e.status === "sanctioned" && e.report === "pending" && !B.reportReceived(e) && e.date < t).sort(byDate);
    const reqPaid = d.events.filter((e) => e.status === "requested" && e.paid);
    const reqUnpaid = d.events.filter((e) => e.status === "requested" && !e.paid);
    const orphans = d.orphanReports.filter((r) => !r.resolved);
    const unlinked = d.exhibitors.filter((x) => !x.householdId && !x.nonMember);
    const checks = B.runChecks(d, t);
    const fails = checks.filter((c) => c.level === "fail").length, warns = checks.filter((c) => c.level === "warn").length;

    const todo = [];
    orphans.forEach((r) => todo.push(["var(--bad)", `Show report on hold: no sanction on file`, `${esc(r.club)} · ${App.fmtShort(r.date)} · results arrived ${App.fmtShort(r.receivedOn)}, points held until the sanction is entered`, "Enter sanction", "newsanction/" + r.id]));
    reqPaid.forEach((e) => todo.push(["var(--warn)", `Sanction request paid, ready to approve`, `${esc(e.club)} · ${esc(e.city)}, ${e.state} · ${App.fmtShort(e.date)} · ${App.money(App.total(e))}`, "Approve", "requests"]));
    if (reqUnpaid.length) todo.push(["var(--warn)", `${reqUnpaid.length} sanction request${reqUnpaid.length > 1 ? "s" : ""} waiting on payment`, reqUnpaid.map((e) => `${esc(e.club)} (${esc(e.source)})`).join(" · "), "View", "requests"]);
    if (late.length) todo.push(["var(--warn)", `${late.length} show reports not in yet`, `Oldest: ${esc(late[0].club)} (${App.days(late[0].date, t)} days) · reminders available`, "View", "sanctions"]);
    if (unlinked.length) todo.push(["var(--warn)", `${unlinked.length} show names to review`, "Check whether these names belong to a membership", "Review", "match"]);
    if (soon.length) todo.push(["var(--ok)", `${soon.length} renewals coming up`, "Review memberships nearing expiry", "View", "members"]);
    const applications = B.clubApplications(d, "breed").filter((a) => a.status === "Pending review");
    if (applications.length) todo.push(["var(--warn)", `${applications.length} breed-club membership applications`, "Only this club's applicants · awaiting dues confirmation and approval", "Review", "reviewapplications"]);
    const received = d.events.filter((e) => B.reportReceived(e) && e.report !== "processed");
    if (received.length) todo.push(["var(--ok)", `${received.length} reports handed off for review`, "HostClubHub handoff", "Review", "sanctions"]);

    const recent = d.payments.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
    const forWhat = (p) => p.householdId ? esc(App.household(p.householdId)?.name || "?") : esc(App.event(p.eventId)?.club || "?");

    return admin("admin", `
<h1>Good morning, ${esc(d.club.adminName.split(" ")[0])}</h1><p class="demo-instruction">Your breed-club memberships, sanctions and reports.</p>${App.alertsCard?.() || ""}
<div class="grid g4" style="margin-bottom:20px">
 <div class="card"><div class="stat">${people}<small>members · ${d.households.length} memberships</small></div></div>
 <div class="card"><div class="stat">${soon.length}<small>renewals due in 60 days</small></div></div>
 <div class="card"><div class="stat">${upcoming.length}<small>upcoming sanctioned shows</small></div></div>
 <div class="card"><div class="stat">${App.money(fees).replace(".00", "")}<small>sanction fees, ${d.club.pointsYear} points year</small></div></div>
</div>
<div class="grid g2">
 <div class="card"><h2>To do</h2>
  ${todo.map(([c, t1, t2, b, r]) => `<div class="todo"><div class="dot" style="background:${c}"></div><div class="t"><b>${t1}</b><small>${t2}</small></div><a class="btn sm" data-go="${r}">${b}</a></div>`).join("") || `<p class="sub">Nothing needs you right now.</p>`}
 </div>
 <div class="grid" style="align-content:start">
  <div class="card"><h2>Quick actions</h2>
   <div class="quick-actions"><a class="btn sm" data-go="addmember">+ Add member</a>
   <a class="btn sm ghost" data-go="newsanction">+ Enter sanction</a>
   <a class="btn sm ghost" data-go="records">Records &amp; downloads</a>
   <a class="btn sm ghost" data-go="reviewapplications">Membership applications</a>
   <a class="btn sm ghost" data-go="clubpoints">Member points</a>
   <a class="btn sm ghost" data-go="payments">Payments</a></div>
  </div>
  <a class="card" data-go="records" style="color:inherit;text-decoration:none"><h2 style="margin-bottom:4px">Records check</h2>
   ${fails ? `<span class="chip bad">${fails} problem${fails > 1 ? "s" : ""}</span> ` : ""}${warns ? `<span class="chip warn">${warns} to review</span> ` : ""}<span class="chip ok">${checks.length - fails - warns} passed</span>
   <p class="demo-instruction">Every number, payment and member is cross-checked. Open for details and audit downloads.</p></a>
  <div class="card"><h2>Recent payments</h2><div class="kv">${recent.map((p) => `<div>${App.fmtShort(p.date)}</div><div>${forWhat(p)} · ${App.money(p.amount)} · ${esc(p.method === "Card (demo)" ? "Card entry" : p.method)}</div>`).join("")}</div></div>
 </div>
</div>`, { title: "Dashboard" });
  };

  /* ---------- Members ---------- */
  V.members = () => {
    const tab = App.ui.memberTab;
    const list = db().households.filter((h) => {
      const s = App.status(h);
      return tab === "all" || (tab === "current" && s === "Current") || (tab === "soon" && s === "Renewing soon") || (tab === "expired" && (s === "Expired" || s === "Inactive"));
    }).sort((a, b) => a.name.localeCompare(b.name));
    const tabs = [["all", "All"], ["current", "Current"], ["soon", "Renewing soon"], ["expired", "Expired"]];
    return admin("members", `
<div class="row"><div><h1>Members</h1><p class="demo-instruction">${App.auth?.enabled ? "One row per member. Each membership covers one person." : "One row per membership. Families and partnerships are a single membership."}</p></div><div class="quick-actions"><button class="btn ghost" type="button" data-act="openMembershipReminder" data-scope="breed">Email renewal reminder</button><a class="btn" data-go="addmember">+ Add member</a></div></div>
<div class="toolbar"><input id="msearch" placeholder="Search name, email, state…" oninput="App.filterRows('#mrows', this.value)"><a class="btn ghost" data-go="records/households">⬇ Download list</a></div>
<div class="tabs">${tabs.map(([k, l]) => `<a class="${tab === k ? "on" : ""}" onclick="App.ui.memberTab='${k}';App.render()">${l}</a>`).join("")}</div>
<div class="card scroll" style="padding:0 10px"><table class="sortable-table" data-sort-table="breed-members"><thead><tr>${App.sortableHeadings(["Membership", "People", "Plan", "State", "Expires", "Status"], ["text", "text", "text", "text", "text", "text"])}</tr></thead><tbody id="mrows">
${list.map((h) => `<tr class="click" data-go="m/${h.id}"><td data-sort-value="${esc(h.name)}"><b>${esc(h.name)}</b><br><small style="color:var(--muted)">${esc(h.email)}</small></td><td>${h.people.map((p) => esc(p.name)).join(", ")}</td><td>${esc(h.plan)}</td><td>${esc(h.state)}</td><td data-sort-value="${esc(h.expires || "")}">${h.expires ? App.fmt(h.expires) : "Lifetime"}</td><td>${App.statusChip(App.status(h))}</td></tr>`).join("") || `<tr><td colspan="6" class="sub">Nobody here.</td></tr>`}
</tbody></table></div>`, { title: "Members" });
  };
  App.filterRows = (sel, v) => App.$$(sel + " > tr").forEach((r) => (r.style.display = (r.dataset.search ?? r.textContent).toLowerCase().includes(v.toLowerCase()) ? "" : "none"));

  V.m = (id) => {
    const h = App.household(id);
    if (!h) return admin("members", `<p>Not found. <a data-go="members">Back to members</a></p>`);
    const pays = db().payments.filter((p) => p.householdId === h.id).sort((a, b) => (a.date < b.date ? 1 : -1));
    const ex = db().exhibitors.filter((x) => x.householdId === h.id);
    const renewing = App.ui.renewing === h.id;
    const plans = App.plans(Object.keys(db().club.membershipFees?.[h.region || "Domestic"] || {}));
    const published = plans.includes(h.plan);
    return admin("members", `
<a data-go="members">← Members</a>
<div class="row" style="margin:12px 0 20px;flex-wrap:wrap"><div><h1>${esc(h.name)}</h1><div>${App.statusChip(App.status(h))} <span class="chip">${esc(h.plan)}</span> <span class="chip">${h.expires ? "Expires " + App.fmt(h.expires) : "Lifetime"}</span></div></div>
<div style="display:flex;gap:8px">${h.expires ? `<a class="btn ok" onclick="App.ui.renewing='${h.id}';App.render()">Renew</a>` : ""}
<div class="menu" id="mm"><a class="btn ghost" onclick="document.getElementById('mm').classList.toggle('open')">⋯</a><div class="pop">
<a data-act="placeholder">Change plan</a><a data-act="placeholder">Edit dates</a><a href="mailto:${esc(h.email)}">Email household</a>
<a data-act="toggleActive" data-id="${h.id}" style="color:var(--bad)">${h.active ? "Deactivate" : "Reactivate"}</a></div></div></div></div>
${renewing ? `<div class="card" style="margin-bottom:16px;border-color:var(--ok)"><h2>Renew ${esc(h.name)}</h2>
 ${!published ? `<p class="demo-instruction">"${esc(h.plan)}" is a legacy plan, not a published rate. Choose an eligible current plan explicitly; historical payments stay unchanged.</p>` : ""}
 <div class="grid renewal-grid">
  <div><label for="rnPlan">Plan</label><select id="rnPlan" onchange="App.renewQuote()">${!published ? '<option value="">Choose current plan</option>' : ""}${plans.map((p) => `<option ${p === h.plan ? "selected" : ""}>${p}</option>`).join("")}</select></div>
  <div><label for="rnYears">Years</label><select id="rnYears" onchange="App.renewQuote()"><option>1</option><option>3</option></select></div>
  <div><label for="rnRegion">Fee schedule</label><select id="rnRegion" onchange="App.renewQuote()">${["Domestic", "Foreign"].map((r) => `<option ${r === (h.region || "Domestic") ? "selected" : ""}>${r}</option>`).join("")}</select></div>
  <div><label>Paid by</label><select id="rnMethod"><option>Check</option><option>PayPal</option><option>Venmo</option><option>Zelle</option><option>Cash</option><option>Money order</option></select></div>
  <div><label>Check # / reference</label><input id="rnRef" placeholder="#1234"></div>
 </div><div class="row" style="margin-top:12px"><b id="rnTotal">${published ? App.money(B.membershipFee(db().club, h.plan, 1, "renew", h.region || "Domestic")) : plans.length ? "Choose a plan for pricing" : "This club has not set its membership fees."}</b><div>${plans.length ? `<a class="btn ok" data-act="renew" data-id="${h.id}">Record renewal payment</a> ` : ""}<a onclick="App.ui.renewing=null;App.render()">Cancel</a></div></div><p class="demo-instruction">Published renewal rate in USD.</p></div>` : ""}
${h.notes ? `<div class="note">📌 ${esc(h.notes)}</div>` : ""}
<div class="grid g2">
 <div class="grid">
  <div class="card"><h2>People on this membership</h2>
   ${h.people.map((p) => `<div class="person"><div class="avatar" style="background:var(--chip)">${App.initials(p.name)}</div><div style="flex:1"><b>${esc(p.name)}</b><br><small style="color:var(--muted)">${esc(p.division)}${p.dob ? " · born " + App.fmt(p.dob) : ""}</small></div></div>`).join("")}</div>
  <div class="card"><h2>Linked show names</h2>${ex.length ? ex.map((x) => `<div class="person"><div style="flex:1">${esc(x.name)} <small style="color:var(--muted)">· ${x.shows} shows · last ${App.fmtShort(x.lastShown)}</small></div><span class="chip ok">linked to membership</span></div>`).join("") : `<p class="sub" style="margin:0">No show names are linked to this membership.</p>`}</div>
  <div class="card scroll"><h2>Payments</h2>${pays.length ? `<table><thead><tr><th>Date</th><th>For</th><th>Method</th><th>Ref</th><th style="text-align:right">Amount</th></tr></thead><tbody>${pays.map((p) => `<tr><td>${App.fmt(p.date)}</td><td>${esc(p.method === "Card (demo)" ? (p.note || "").replace(/^Simulated payment by /, "Payer: ") : p.note)}</td><td>${esc(p.method === "Card (demo)" ? "Card entry" : p.method)}</td><td class="mono">${esc(p.ref)}</td><td style="text-align:right">${App.money(p.amount)}</td></tr>`).join("")}</tbody></table>` : `<p class="sub" style="margin:0">${h.plan === "Complimentary" ? "Complimentary membership, no payment due." : "⚠ No payment on file."}</p>`}</div>
 </div>
 <div class="card" style="align-self:start"><h2>Contact</h2><div class="kv"><div>Email</div><div>${esc(h.email)}</div><div>Phone</div><div>${esc(h.phone)}</div><div>Address</div><div>${esc(h.address)}</div><div>Joined</div><div>${App.fmt(h.joined)}</div><div>Record ID</div><div class="mono">${h.id}</div></div></div>
</div>`, { title: h.name, after: renewing ? App.renewQuote : undefined });
  };

  App.renewQuote = () => {
    const plan = App.$("#rnPlan").value;
    const h = App.household(App.ui.renewing);
    const late = h?.expires && App.days(h.expires, App.today()) > 30;
    try {
      App.$("#rnTotal").textContent = plan ? App.money(B.membershipFee(App.db.club, plan, +App.$("#rnYears").value, late ? "new" : "renew", App.$("#rnRegion").value)) + (late ? " (new-member rate after grace period)" : "") : "Choose a plan for pricing";
    } catch (error) {
      App.$("#rnTotal").textContent = error.message;
    }
  };
  App.actions.renew = (el) => {
    const h = App.household(el.dataset.id);
    const years = +App.$("#rnYears").value, method = App.$("#rnMethod").value, ref = App.$("#rnRef").value.trim();
    const plan = App.$("#rnPlan").value, region = App.$("#rnRegion").value;
    if (!plan) return App.toast("Choose a published plan before recording a renewal.");
    const err = B.membershipPeopleError(plan, h.people);
    if (err) return App.toast(err);
    let ageError;
    try { ageError = B.ageEligibilityError(h.people, App.today()); }
    catch (error) { App.reportError(error); return App.toast(error.message); }
    if (ageError) return App.toast(ageError);
    const late = h.expires && App.days(h.expires, App.today()) > 30;
    let amount;
    try { amount = B.membershipFee(App.db.club, plan, years, late ? "new" : "renew", region); }
    catch (error) { App.reportError(error); return App.toast(error.message); }
    h.expires = B.membershipExpiry(App.today(), years, h.expires);
    h.plan = plan;
    h.region = region;
    h.active = true;
    B.addPayment(App.db, { date: App.today(), kind: "Membership", householdId: h.id, amount, method, ref, note: h.plan + " renewal · " + years + " yr · " + region });
    App.audit("Membership renewed", `${h.name} · ${years} yr · through ${App.fmt(h.expires)} · ${method} ${ref}`);
    App.ui.renewing = null;
    App.toast("Renewed through " + App.fmt(h.expires));
    App.render();
  };
  App.actions.toggleActive = (el) => {
    const h = App.household(el.dataset.id);
    h.active = !h.active;
    App.audit(h.active ? "Member reactivated" : "Member deactivated", h.name);
    App.render();
  };

  /* ---------- Add member ---------- */
  V.addmember = () => {
    const nm = App.ui.nm || (App.ui.nm = { plan: "Individual", years: 1, region: "Domestic", people: [["", "Adult"]], email: "", phone: "", address: "", state: "", method: "Check", ref: "", err: "" });
    const plans = App.plans(Object.keys(db().club.membershipFees?.[nm.region] || {}));
    let amount, feeError = "";
    try { amount = B.membershipFee(db().club, nm.plan, nm.years, "new", nm.region); }
    catch (error) { feeError = error.message; }
    const multi = ["Family", "Husband/Wife"].includes(nm.plan);
    const bind = (k) => `oninput="App.ui.nm.${k}=this.value"`;
    App.stepChecks["member-people"] = () => (App.ui.nm.people.some((p) => p[0].trim()) ? "" : "Add at least one person's name.");
    App.stepChecks["member-contact"] = () => (/^\S+@\S+\.\S+$/.test(App.ui.nm.email) ? "" : "Enter a valid email address.");
    return admin("members", `
<a data-go="members">← Members</a><h1 style="margin-top:12px">Add member</h1><p class="demo-instruction">For applications that came in by mail, email, or at a show.</p>
${nm.err ? `<div class="err">${esc(nm.err)}</div>` : ""}
<div class="stepper" id="member-steps">
${App.stepOpen(0, "Membership", `${esc(nm.plan)} · ${nm.years} yr · ${esc(nm.region)}`, "member-people")}
  <div class="grid g11"><div class="field"><label>Plan</label><select onchange="App.ui.nm.plan=this.value;App.render()">${plans.map((p) => `<option ${nm.plan === p ? "selected" : ""}>${p}</option>`).join("")}</select></div>
  <div class="field"><label>Years</label><select onchange="App.ui.nm.years=+this.value;App.render()">${[1, 3].map((y) => `<option ${nm.years === y ? "selected" : ""}>${y}</option>`).join("")}</select></div></div>
  <div class="field"><label>Fee schedule</label><select onchange="App.ui.nm.region=this.value;App.render()">${["Domestic", "Foreign"].map((r) => `<option ${nm.region === r ? "selected" : ""}>${r}</option>`).join("")}</select></div>
  <label>People</label>
  ${nm.people.map((p, i) => `<div class="join-person"><input aria-label="Person ${i + 1} full name" placeholder="Full name" value="${esc(p[0])}" oninput="App.ui.nm.people[${i}][0]=this.value"><select aria-label="Person ${i + 1} division" onchange="App.ui.nm.people[${i}][1]=this.value;App.render()"><option ${p[1] === "Adult" ? "selected" : ""}>Adult</option><option ${p[1] === "Youth" ? "selected" : ""}>Youth</option></select><input type="date" aria-label="Person ${i + 1} youth birthday" ${p[1] === "Youth" ? "" : "disabled"} value="${esc(p[2] || "")}" oninput="App.ui.nm.people[${i}][2]=this.value"></div>`).join("")}
  <p class="demo-instruction">Youth are younger than 19. A youth birthday is required for eligibility; school grade is not used.</p>
  ${multi ? `<a onclick="App.ui.nm.people.push(['','Adult']);App.render()">+ Add person</a>` : ""}
${App.stepClose()}
${App.stepOpen(1, "Contact & payment", esc(nm.email), "member-contact")}
  <div class="field"><label>Email</label><input value="${esc(nm.email)}" ${bind("email")}></div>
  <div class="grid g11"><div class="field"><label>Phone (optional, 10 digits)</label><input value="${esc(nm.phone)}" ${bind("phone")}></div><div class="field"><label>State</label><input maxlength="2" value="${esc(nm.state)}" oninput="App.ui.nm.state=this.value.toUpperCase()"></div></div>
  <div class="field"><label>Mailing address</label><input value="${esc(nm.address)}" ${bind("address")}></div>
  <div class="grid g11"><div class="field"><label>Paid by</label><select onchange="App.ui.nm.method=this.value">${["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order", "Not paid yet"].map((m) => `<option ${nm.method === m ? "selected" : ""}>${m}</option>`).join("")}</select></div>
  <div class="field"><label>Check # / reference</label><input value="${esc(nm.ref)}" ${bind("ref")}></div></div>
  <div class="row"><b>${feeError ? esc(feeError) : App.money(amount) + " USD · new"}</b>${feeError ? "" : '<a class="btn" data-act="saveMember">Save member</a>'}</div>
${App.stepClose(true)}
</div>`, { title: "Add member" });
  };

  App.actions.saveMember = () => {
    const nm = App.ui.nm, d = App.db;
    const people = nm.people.filter((p) => p[0].trim());
    if (!people.length) { nm.err = "Add at least one person's name."; return App.render(); }
    try {
      people.forEach((p) => B.personName(p[0]));
      B.contactEmail(nm.email);
      B.contactPhone(nm.phone, true);
    } catch (error) { nm.err = error.message; return App.render(); }
    const err = B.membershipPeopleError(nm.plan, people.map(([name, division]) => ({ name, division })));
    if (err) { nm.err = err; return App.render(); }
    try {
      const ageError = B.ageEligibilityError(people.map(([name, division, dob]) => ({ name, division, dob })), App.today());
      if (ageError) throw new Error(ageError);
    } catch (error) { App.reportError(error); nm.err = error.message; return App.render(); }
    let amount;
    try { amount = B.membershipFee(d.club, nm.plan, nm.years, "new", nm.region); }
    catch (error) { App.reportError(error); nm.err = error.message; return App.render(); }
    const id = B.nextId(d, "H");
    const last = people[0][0].trim().split(/\s+/).pop();
    const expires = App.addYears(App.db.club.pointsYear + 1 + "-06-30", nm.years - 1);
    d.households.push({ id, name: people.length > 1 ? last + " household" : people[0][0].trim(), plan: nm.plan, region: nm.region, joined: App.today(), expires, email: nm.email.trim(), phone: nm.phone.trim(), address: nm.address.trim(), state: nm.state.trim(), notes: "", active: true,
      people: people.map((p, i) => ({ id: id + "-" + (i + 1), name: p[0].trim(), division: p[1], dob: p[2] || "" })) });
    if (nm.method !== "Not paid yet" && amount > 0) B.addPayment(d, { date: App.today(), kind: "Membership", householdId: id, amount, method: nm.method, ref: nm.ref.trim(), note: nm.plan + " membership" });
    App.audit("Member added", `${people.map((p) => p[0]).join(", ")} · ${nm.plan}${expires ? " through " + App.fmt(expires) : ""}`);
    App.ui.nm = null;
    delete App.ui.steps["member-steps"];
    App.toast("Member added");
    App.go("m/" + id);
  };

  /* ---------- Match show names ---------- */
  function suggest(name) {
    const parts = name.toLowerCase().replace(/&.*$/, "").trim().split(/\s+/);
    const first = parts[0], last = parts[parts.length - 1];
    for (const h of db().households) for (const p of h.people) {
      const pp = p.name.toLowerCase().split(/\s+/);
      if (pp[pp.length - 1] === last && pp[0][0] === first[0]) return { h, p };
    }
    return null;
  }
  V.match = () => {
    const list = db().exhibitors.filter((x) => !x.householdId && !x.nonMember);
    const opts = db().households.slice().sort((a, b) => a.name.localeCompare(b.name)).map((h) => `<option value="${h.id}">${esc(h.name)}</option>`).join("");
    return admin("members", `
<a data-go="admin">← Dashboard</a><h1 style="margin-top:12px">Review show names</h1><p class="demo-instruction">Review names from host shows and link them to the right breed-club membership, or mark them as not a member.</p>
${list.map((x, i) => { const s = suggest(x.name); return `<div class="match"><div style="flex:1;min-width:200px"><b>${esc(x.name)}</b> <small style="color:var(--muted)">· ${esc(x.state)} · ${x.shows} shows · last ${App.fmtShort(x.lastShown)}</small></div>
${s ? `<div>Looks like <b>${esc(s.p.name)}</b> (${esc(s.h.name)})?</div><a class="btn sm ok" data-act="link" data-name="${esc(x.name)}" data-hid="${s.h.id}">Yes, link</a>` : ""}
<select id="ms${i}" style="max-width:200px"><option value="">Select membership…</option>${opts}</select><a class="btn sm ghost" data-act="linkPick" data-name="${esc(x.name)}" data-sel="ms${i}">Link</a>
<a class="btn sm ghost" data-act="nonMember" data-name="${esc(x.name)}">Not a member</a></div>`; }).join("") || `<div class="card"><p class="sub" style="margin:0">✓ All show names have been reviewed.</p></div>`}`, { title: "Review show names" });
  };
  const exhibitor = (name) => db().exhibitors.find((x) => x.name === name);
  App.actions.link = (el) => {
    const x = exhibitor(el.dataset.name), h = App.household(el.dataset.hid);
    x.householdId = h.id;
    App.audit("Show name linked to membership", `${x.name} → ${h.name}`);
    App.toast(`Linked ${x.name} to ${h.name}`);
    App.render();
  };
  App.actions.linkPick = (el) => {
    const hid = App.$("#" + el.dataset.sel).value;
    if (!hid) return App.toast("Choose a membership first");
    el.dataset.hid = hid;
    App.actions.link(el);
  };
  App.actions.nonMember = (el) => {
    const x = exhibitor(el.dataset.name);
    x.nonMember = true;
    App.audit("Show name marked non-member", x.name);
    App.render();
  };

  /* ---------- Shows & Sanctions ---------- */
  V.sanctions = () => {
    const d = db(), t = App.today(), tab = App.ui.sTab;
    const hostFilter = App.breedHostFilter();
    const sanc = d.events.filter((e) => e.status === "sanctioned" && App.matchesBreedHost(e));
    const sanctions = d.sanctions.filter((s) => App.matchesBreedHost(App.event(s.eventId)));
    const waiting = sanc.filter((e) => e.report !== "processed" && (e.reportDelivery || e.reportHandoffOverride || (e.report === "pending" && e.date < t))).sort(byDate);
    const upcoming = sanc.filter((e) => e.date >= t).sort(byDate);
    const processed = sanc.filter((e) => e.report === "processed").sort(byDate).reverse();
    const requests = d.events.filter((e) => e.status === "requested");
    const published = B.publishedHostEvents(d, t).filter((e) => App.matchesBreedHost(e));
    const fees = sanctions.reduce((s, x) => s + x.fee, 0);
    const tabs = [["waiting", `Reports waiting (${waiting.length})`], ["upcoming", `Upcoming (${upcoming.length})`], ["processed", `Processed (${processed.length})`], ["all", `All sanctions (${sanctions.length})`]];
    const nums = (e) => numbersFor(e).map((n) => `<span class="mono" style="font-size:13px">${n}</span>`).join("<br>") + (e.autoApproved ? '<br><small style="color:var(--muted)">Auto-approved</small>' : "");
    const confirmationForm = (e) => `<details><summary>Confirm delivery</summary><form data-id="${esc(e.id)}" data-source="breed" onsubmit="event.preventDefault();App.actions.updateReportHandoff(this)"><input type="hidden" name="status" value="received"><label>Confirmation details<textarea name="note" maxlength="1000" required></textarea></label><button class="btn sm" type="submit">Confirm delivery</button></form></details>`;
    const manualDetails = (e) => {
      const manual = e.reportHandoffOverride, state = App.ui.reportHandoffStates?.[e.id];
      if (!manual) return "";
      if (state === "saving") return "<small>Saving manual update</small>";
      if (state === "save-error") return "<small>Manual update not saved</small>";
      return `<span class="chip ${manual.status === "issue" ? "warn" : "info"}">${manual.status === "issue" ? "Handoff issue reported" : "Delivery manually confirmed"}</span><br><small>${manual.source === "host" ? "Host club" : "Breed club"} · ${esc(manual.by)} · ${App.fmt(manual.on)}<br>${esc(manual.note)}</small>`;
    };
    const noData = !sanc.length && !requests.length && !sanctions.length;
    const exNum = (n) => `<span class="mono" style="font-size:13px">${n}</span>`;
    const exHost = (name, place) => `<b>${name}</b><br><small style="color:var(--muted)">${place}</small>`;
    const exRows = {
      waiting: `<tr class="ex-row"><td>Nov 14, 2026</td><td>${exHost("Front Range Rabbit Fanciers", "Denver, CO · Dana Whitfield")}</td><td>${exNum("TLDMA0041")}<br>${exNum("TLDMA0042")}</td><td>25 days</td><td><small style="color:var(--muted)">None yet</small></td><td></td></tr><tr class="ex-row"><td>Oct 24, 2026</td><td>${exHost("Foothills Rabbit Breeders", "Golden, CO · Sam Ortiz")}</td><td>${exNum("TLDMA0033")}</td><td>46 days</td><td>1 recorded<br><small style="color:var(--muted)">last Nov 20 · Secretary</small></td><td></td></tr>`,
      upcoming: `<tr class="ex-row"><td>Apr 10, 2027</td><td>${exHost("Front Range Rabbit Fanciers", "Denver, CO")}</td><td>${exNum("TLDMA0103")}<br><small style="color:var(--muted)">Auto-approved</small></td><td>Dana Whitfield</td><td><span class="chip info">Portal</span></td></tr><tr class="ex-row"><td>May 8, 2027</td><td>${exHost("Foothills Rabbit Breeders", "Golden, CO")}</td><td>${exNum("TLDMA0104")}</td><td>Sam Ortiz</td><td><span class="chip info">Portal</span></td></tr>`,
      processed: `<tr class="ex-row"><td>Oct 3, 2026</td><td>${exHost("Front Range Rabbit Fanciers", "Denver, CO")}</td><td>${exNum("TLDMA0021")}</td><td>Oct 9, 2026</td></tr><tr class="ex-row"><td>Sep 12, 2026</td><td>${exHost("Foothills Rabbit Breeders", "Golden, CO")}</td><td>${exNum("TLDMA0014")}</td><td>Sep 18, 2026</td></tr>`,
      all: `<tr class="ex-row"><td class="mono"><b>TLDMA0103</b></td><td>Front Range Spring Show <small style="color:var(--muted)">Open</small></td><td>Front Range Rabbit Fanciers<br><small style="color:var(--muted)">Apr 10, 2027</small></td><td>$10.00</td><td><span class="chip info">Portal</span></td><td>Nov 18, 2026</td></tr><tr class="ex-row"><td class="mono"><b>TLDMA0104</b></td><td>Foothills Classic <small style="color:var(--muted)">Youth</small></td><td>Foothills Rabbit Breeders<br><small style="color:var(--muted)">May 8, 2027</small></td><td>$5.00</td><td><span class="chip info">Portal</span></td><td>Nov 22, 2026</td></tr>`,
    };
    const exNote = '<p class="pts-note">Your sanctions and show reports appear here as they come in.</p>';
    let body = "";
    if (tab === "waiting") {
      const overdue = waiting.filter((e) => !B.reportReceived(e) && App.days(e.date, t) > 30);
      const remSummary = (e) => {
        const r = e.reminders || [];
        if (!r.length) return `<small style="color:var(--muted)">None yet</small>`;
        const last = r[r.length - 1];
        return `${r.length} recorded<br><small style="color:var(--muted)">last ${App.fmtShort(last.on)} · ${esc(last.by)}</small>`;
      };
      const sample = overdue[0] || waiting[0];
      body = `<p class="demo-instruction">A show report is the results (who won and placed). Review received reports before marking processed.</p>
${App.ui.reportReminderQueue?.length ? `<div class="toolbar"><button class="btn" data-act="nextReportReminder">Open next reminder (${App.ui.reportReminderQueue.length} remaining)</button><button class="btn ghost" data-act="cancelReportReminders">Cancel remaining</button></div>` : overdue.length ? `<div class="toolbar"><a class="btn" data-act="nudgeAll">✉ Remind all overdue (${overdue.length})</a><span class="sub" style="margin:0;font-size:13px">Opens a separate draft for each show secretary, one at a time.</span></div>` : ""}
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Host club · show secretary</th><th>${esc(d.club.abbr)} sanction #</th><th>Waiting</th><th>Reminders</th><th></th></tr></thead><tbody>
${waiting.map((e) => { const w = App.days(e.date, t); return `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state} · ${esc(e.secretary)}</small></td><td>${nums(e)}</td><td>${e.reportHandoffOverride ? manualDetails(e) : e.reportDelivery ? `<span class="chip info">Handoff entry saved</span><br><small>${esc(e.reportDelivery.filename || (e.reportDelivery.kind === "csv" ? "CSV selected" : e.reportDelivery.kind === "ocr" ? "OCR selected" : ""))}<br>${App.fmt(e.reportDelivery.on)} · awaiting review</small>${e.reportDelivery.fileId ? `<br><a href="/api/accounts/report-file/${esc(e.reportDelivery.fileId)}">Download report</a>` : e.reportDelivery.kind === "entered" ? '<br><a href="#showreports" data-go="showreports">View show report</a>' : ""}` : `<span class="chip ${w > 30 ? "bad" : "warn"}">${w} days</span>`}</td><td>${remSummary(e)}</td>
<td>${!B.reportReceived(e) ? `<a class="btn sm ghost" data-act="nudge" data-id="${e.id}">✉ Remind</a> ` : ""}<a class="btn sm ghost" data-act="reportIn" data-id="${e.id}">Mark processed</a>${confirmationForm(e)}</td></tr>`; }).join("") || (noData ? exRows.waiting : `<tr><td colspan="6" class="sub">No reports waiting.</td></tr>`)}</tbody></table></div>
${sample ? `<details class="card" style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">Reminder email</summary>
<div style="font-size:14px;margin-top:10px;white-space:pre-line"><b>To:</b> ${esc(sample.secretary)} &lt;${esc(sample.secEmail)}&gt;
<b>Subject:</b> Show report needed: ${esc(sample.club)}, ${App.fmt(sample.date)}

Hi ${esc(sample.secretary.split(" ")[0])},

Thank you for ${reminderThanks(d.club)} ${App.fmt(sample.date)} show. ${esc(d.club.abbr)} hasn't received the show report yet for these sanctions:
${numbersFor(sample).join(", ")}

${reminderDue(d.club)} Please email it to ${esc(d.club.secretary.email)} or reply to this message with it attached.

Thank you,
${esc(d.club.secretary.name)}, ${esc(d.club.abbr)} Secretary</div></details>` : ""}`;
    }
    if (tab === "upcoming") body = `<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Host club</th><th>${esc(d.club.abbr)} sanction #</th><th>Requested by</th><th>Came in by</th></tr></thead><tbody>
${upcoming.map((e) => `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state}</small></td><td>${nums(e)}</td><td>${esc(e.requestedBy)}</td><td>${App.sourceChip(e.source)}</td></tr>`).join("") || (noData ? exRows.upcoming : `<tr><td colspan="5" class="sub">Nothing upcoming.</td></tr>`)}</tbody></table></div>`;
    if (tab === "processed") body = `<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Host club</th><th>${esc(d.club.abbr)} sanction #</th><th>Report processed</th></tr></thead><tbody>
${processed.map((e) => `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state}</small></td><td>${nums(e)}</td><td>${App.fmt(e.reportOn)}${e.reportHandoffOverride ? `<br>${manualDetails(e)}` : ""}${confirmationForm(e)}</td></tr>`).join("") || (noData ? exRows.processed : `<tr><td colspan="4" class="sub">None yet.</td></tr>`)}</tbody></table></div>`;
    if (tab === "all") body = `<div class="toolbar"><input placeholder="Search sanction #, ARBA #, club, show name…" oninput="App.filterRows('#srowsAll', this.value)"><a class="btn ghost" data-go="records/sanctions">⬇ Download${App.ui.breedHostClub ? " all" : ""}</a></div>
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>${esc(d.club.abbr)} #</th><th>Show</th><th>Host club · date</th><th>Fee</th><th>Came in by</th><th>Issued</th></tr></thead><tbody id="srowsAll">
${sanctions.slice().reverse().map((s) => { const e = App.event(s.eventId) || {}; return `<tr class="${App.ui.highlight.includes(s.id) ? "hl" : ""}"><td class="mono"><b>${s.number}</b></td><td>${esc(s.show)} <small style="color:var(--muted)">${s.type}</small></td><td>${esc(e.club)}<br><small style="color:var(--muted)">${App.fmt(e.date)}</small></td><td>${s.fee ? App.money(s.fee) : "free"}</td><td>${App.sourceChip(e.source)}</td><td>${App.fmt(s.issuedOn)}</td></tr>`; }).join("") || (noData ? exRows.all : "")}</tbody></table></div>`;
    if (noData && { waiting: !waiting.length, upcoming: !upcoming.length, processed: !processed.length, all: !sanctions.length }[tab]) body = exNote + body;
    return admin("sanctions", `
<div class="row" style="flex-wrap:wrap"><div><h1>Shows &amp; Sanctions</h1><p class="sub">${d.club.pointsYear} points year · ${sanctions.length} sanctions · ${App.money(fees)}</p></div>
<div style="display:flex;gap:8px"><a class="btn ghost" data-go="requests">Requests (${requests.length})</a><a class="btn" data-go="newsanction">+ Enter a mailed-in sanction</a></div></div>
<div class="tabs">${tabs.map(([k, l]) => `<a class="${tab === k ? "on" : ""}" onclick="App.ui.sTab='${k}';App.ui.highlight=[];App.render()">${l}</a>`).join("")}</div>
${hostFilter}
<div class="toolbar"><label for="published-host-event">Published host events</label><select id="published-host-event" onchange="if(this.value)App.actions.manualForPublishedShow(this.value)" ${published.length ? "" : "disabled"}><option value="">${published.length ? "Choose an event to sanction…" : "No upcoming published events"}</option>${published.map((e) => `<option value="${esc(e.id)}">${esc(e.club)} · ${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)}</option>`).join("")}</select></div>
${body}`, { title: "Shows & Sanctions" });
  };
  const reminderDraft = (e) => App.prepareEmailDraft({
    to: [e.secEmail],
    subject: `Show report needed: ${e.club}, ${App.fmt(e.date)}`,
    body: `Hi ${e.secretary.split(" ")[0]},\n\nThank you for ${reminderThanks(db().club)} ${App.fmt(e.date)} show. ${db().club.abbr} hasn't received the show report yet for these sanctions:\n${numbersFor(e).join(", ")}\n\n${reminderDue(db().club)} Please email it to ${db().club.secretary.email} or reply to this message with it attached.\n\nThank you,\n${db().club.secretary.name}, ${db().club.abbr} Secretary`,
  });
  App.actions.nudge = (el) => {
    const e = App.event(el.dataset.id);
    if (!e) return App.toast("Show not found.");
    if (B.reportReceived(e) || e.report === "processed") return App.toast("This report is already handed off or processed.");
    let href;
    try { href = reminderDraft(e); }
    catch (error) { return App.toast(error.message); }
    App.openEmailDraft(href);
  };
  App.actions.nudgeAll = () => {
    const t = App.today();
    const late = App.db.events.filter((e) => App.matchesBreedHost(e) && e.status === "sanctioned" && e.report === "pending" && !B.reportReceived(e) && App.days(e.date, t) > 30);
    if (!late.length) return App.toast("No overdue reports need reminders.");
    try { late.forEach(reminderDraft); }
    catch (error) { return App.toast(error.message); }
    App.ui.reportReminderQueue = late.map((e) => e.id);
    App.actions.nextReportReminder();
  };
  App.actions.nextReportReminder = () => {
    const queue = App.ui.reportReminderQueue;
    if (!queue?.length) return App.toast("No reminders remain.");
    const e = App.event(queue[0]);
    if (!e || B.reportReceived(e) || e.report === "processed") return App.toast("The next show is no longer awaiting a report. Cancel the remaining reminders and start again.");
    let href;
    try { href = reminderDraft(e); }
    catch (error) { return App.toast(error.message); }
    queue.shift();
    App.render();
    App.openEmailDraft(href);
  };
  App.actions.cancelReportReminders = () => {
    App.ui.reportReminderQueue = [];
    App.render();
  };
  App.actions.reportIn = (el) => {
    const e = App.event(el.dataset.id);
    e.report = "processed";
    e.reportOn = App.today();
    App.audit("Show report marked processed", `${e.club} ${e.date} · ${numbersFor(e).join(", ")} · no results imported or points calculated`);
    App.toast("Report status marked processed.");
    App.render();
  };

  /* ---------- Requests ---------- */
  V.requests = () => {
    const d = db();
    const reqs = d.events.filter((e) => e.status === "requested").sort(byDate);
    return admin("sanctions", `
<a data-go="sanctions">← Shows &amp; Sanctions</a><h1 style="margin-top:12px">Sanction requests</h1>
<p class="demo-instruction">When the payment is in, approve the request. Each ${esc(d.club.abbr)} number is your prefix plus the ARBA number. Approval opens an email draft to the show secretary. Card payments are simulated; no money is collected.</p>
${reqs.map((e) => `
<div class="card" style="margin-bottom:12px"><div class="row" style="flex-wrap:wrap"><div><h2 style="margin:0">${esc(e.club)}</h2><p class="sub" style="margin:2px 0 0">${App.fmt(e.date)} · ${esc(e.city)}, ${e.state} · requested by ${esc(e.requestedBy)} · received ${App.fmt(e.receivedOn)} ${App.sourceChip(e.source)}</p></div>
<span class="chip ${e.paid ? "ok" : "warn"}">${e.paid ? (d.payments.some((p) => p.eventId === e.id && p.method === "Card (demo)") ? "Payment entry saved · waiting for approval" : "Paid · waiting for approval") : d.payments.some((p) => p.eventId === e.id && p.refunded > 0 && p.refunded < p.amount) ? "Partially refunded" : e.paymentMethod === "Check" ? "Waiting for check" : "Payment not received yet"}</span></div>
<div class="scroll"><table style="margin:10px 0"><thead><tr><th>Show</th><th>Type</th><th>ARBA #</th><th>${esc(d.club.abbr)} sanction #</th><th>Fee</th></tr></thead><tbody>
${e.shows.map((s) => `<tr><td>${esc(s.name)}</td><td>${s.type}</td><td class="mono">${esc(s.arba)}</td><td class="mono"><b>${esc(d.club.prefix + s.arba)}</b></td><td>${App.fee(e, s) ? App.money(App.fee(e, s)) : "free"}</td></tr>`).join("")}
</tbody></table></div>
<div class="kv" style="margin-bottom:12px"><div>Request</div><div>${esc(e.id)}</div><div>For</div><div>${esc(e.beneficiary || "Not specified")}</div><div>Total</div><div><b>${App.money(App.total(e))}</b></div><div>Show secretary</div><div>${esc(e.secretary)} · ${esc(e.secEmail)}</div>${d.payments.some((p) => p.eventId === e.id && p.method === "Card (demo)") ? `<div>Payment</div><div>${esc((d.payments.find((p) => p.eventId === e.id && p.method === "Card (demo)").note || "").replace(/^Simulated payment by /, "Payer: "))}</div>` : ""}${e.note ? `<div>Payment note</div><div>${esc(e.note)}</div>` : ""}</div>
${e.paid ? `<div class="demo-instruction">Approval publishes the issued numbers to HostClubHub and opens a confirmation draft for <b>${esc(e.secretary)}</b>${e.requesterEmail ? `, with a copy to ${esc(e.requestedBy)}` : ""}. Send it from your email app.</div>
<a class="btn ok" data-act="approve" data-id="${e.id}">Approve &amp; share numbers</a> <a class="btn ghost" data-act="decline" data-id="${e.id}">Decline</a>`
    : `<div class="grid" style="grid-template-columns:150px 1fr auto auto;gap:8px;align-items:center"><select id="pm-${e.id}"><option>Check</option><option>PayPal</option><option>Venmo</option><option>Zelle</option><option>Cash</option><option>Money order</option></select><input id="pr-${e.id}" placeholder="Check # or PayPal reference"><a class="btn" data-act="markPaid" data-id="${e.id}">Record ${App.money(App.total(e))} received</a><a class="btn ghost" data-act="decline" data-id="${e.id}">Decline</a></div>${!(App.auth?.enabled && App.auth.session?.is_test) && e.paymentMethod === "Card (demo)" && App.total(e) > 0 ? `<details><summary>Card payment</summary>${App.simulatePaymentForm("Sanction", e.id, e.beneficiary)}</details>` : ""}`}
</div>`).join("") || `<div class="card"><p class="sub" style="margin:0">No open requests.</p></div>`}`, { title: "Sanction requests" });
  };
  App.actions.markPaid = (el) => {
    const e = App.event(el.dataset.id);
    const method = App.$("#pm-" + e.id).value, ref = App.$("#pr-" + e.id).value.trim();
    if (method === "Check" && !ref) return App.toast("Enter the check number after the check arrives.");
    B.addPayment(App.db, { date: App.today(), kind: "Sanction", eventId: e.id, amount: App.total(e), method, ref, note: e.club });
    e.paid = true;
    App.audit("Payment recorded", `${method} ${ref} · ${App.money(App.total(e))} · ${e.club} request`);
    App.toast("Payment recorded. Ready to approve.");
    App.render();
  };
  App.issue = (e) => {
    const before = App.db.sanctions.length;
    B.issueSanctions(App.db, e, App.today());
    e.report = e.date < App.today() ? "pending" : "upcoming";
    return App.db.sanctions.slice(before);
  };
  const sanctionConfirmationDraft = (e) => App.prepareEmailDraft({
    to: [(e.secEmail || "").trim()], cc: e.requesterEmail?.trim() ? [e.requesterEmail.trim()] : [],
    subject: `Sanction numbers: ${e.club.trim()}, ${App.fmt(e.date)}`,
    body: `Hello ${e.secretary.trim()},\n\nPayment received. ${db().club.abbr} is sanctioned at your show on ${App.fmt(e.date)} under these numbers:\n${e.shows.map((s) => `${s.name.trim()}: ${db().club.prefix}${s.arba}`).join("\n")}\n\nPlease send the show report within 30 days.\n\nThank you,\n${db().club.secretary.name}, ${db().club.abbr} Secretary`,
  });
  App.sanctionConfirmationDraft = sanctionConfirmationDraft;
  App.actions.approve = (el) => {
    const e = App.event(el.dataset.id);
    let href, emailError;
    try { href = sanctionConfirmationDraft(e); }
    catch (error) { emailError = error.message; }
    const issued = App.issue(e);
    App.audit("Sanctions issued", `${e.club} · ${issued.map((s) => s.number).join(", ")}`);
    App.ui.highlight = issued.map((s) => s.id);
    App.ui.sTab = "all";
    App.toast(emailError ? `Approved, but the confirmation draft could not open: ${emailError}` : `Approved. ${issued.length} numbers available in HostClubHub; send the confirmation from your email app.`);
    App.go("sanctions");
    if (href) App.openEmailDraft(href);
  };
  App.actions.decline = (el) => {
    const e = App.event(el.dataset.id);
    if (!confirm(`Decline the request for ${e.club}?`)) return;
    e.status = "declined";
    App.audit("Sanction request declined", `${e.club} ${e.date}`);
    App.render();
  };

  /* ---------- Enter a sanction by hand (mail, email, phone) ---------- */
  function blankDraft(fromReport) {
    const r = fromReport ? db().orphanReports.find((x) => x.id === fromReport) : null;
    const draft = { reportId: r ? r.id : null, catalogId: null, source: "Mail", receivedOn: App.today(), requestedBy: "", requesterEmail: "", club: r ? r.club : "", city: r ? r.city : "", state: r ? r.state : "",
      date: r ? r.date : "", secretary: "", secEmail: "", shows: [{ name: "A", type: "Open", arba: "" }], payStatus: "received", method: "Check", ref: "", paidOn: App.today(), sendEmail: true, note: "", errors: [] };
    if (r) {
      const parsed = [...r.shows.matchAll(/([^,(]+)\(([A-Z0-9]+)\)/g)].map((m) => ({ name: m[1].trim(), type: /Youth/i.test(m[1]) ? "Youth" : "Open", arba: m[2] }));
      if (parsed.length) draft.shows = parsed;
    }
    return draft;
  }
  App.newManualDraft = blankDraft;
  App.actions.manualForPublishedShow = (id) => {
    const event = db().showCatalog.find((show) => show.id === id);
    if (!event || event.date < App.today()) return App.toast("Choose an upcoming published event.");
    App.ui.ms = Object.assign(blankDraft(), {
      catalogId: event.id, club: event.club, city: event.city, state: event.state, date: event.date,
      secretary: event.secretary, secEmail: event.secEmail, shows: event.shows.map((show) => ({ ...show })),
    });
    App.go("newsanction");
  };
  V.newsanction = (reportId) => {
    if (!App.ui.ms || App.ui.ms.reportId !== (reportId || null)) App.ui.ms = blankDraft(reportId);
    const m = App.ui.ms, d = db();
    const clubs = [...new Set(d.events.map((e) => e.club).concat(d.orphanReports.map((r) => r.club)))].sort();
    const fake = { shows: m.shows };
    const fee = (s) => B.feeFor(d.club, fake, s);
    const total = m.shows.reduce((t, s) => t + fee(s), 0);
    const b = (k, extra) => `value="${esc(m[k])}" oninput="App.ui.ms.${k}=this.value" ${extra || ""}`;
    const sel = (k, opts, rerender) => `<select onchange="App.ui.ms.${k}=this.value${k === "payStatus" ? ";if(this.value==='not received yet'&&!['Check','Card (demo)'].includes(App.ui.ms.method)||this.value==='received'&&App.ui.ms.method==='Card (demo)')App.ui.ms.method='Check'" : ""}${rerender ? ";App.render()" : ""}">${opts.map((o) => `<option value="${esc(o)}" ${m[k] === o ? "selected" : ""}>${o === "Card (demo)" ? "Credit card" : esc(o)}</option>`).join("")}</select>`;
    return admin("sanctions", `
<a data-go="sanctions">← Shows &amp; Sanctions</a>
<h1 style="margin-top:12px">Enter a sanction by hand</h1>
<p class="demo-instruction">For requests that didn't come through the portal: a letter and check in the mail, an email, a phone call, or a request made at a show. It goes into the same records and downloads as portal requests.</p>
${m.reportId ? `<div class="note">This fills in the sanction for the <b>held show report</b> from ${esc(m.club)} (${App.fmt(m.date)}). Once it's saved, the report is released and its points count.</div>` : ""}
${m.errors.length ? `<div class="err"><b>Please fix:</b><br>${m.errors.map(esc).join("<br>")}</div>` : ""}
<div class="grid g11">
 <div class="grid" style="align-content:start">
  <div class="card"><h2>1. How did it arrive?</h2>
   <div class="grid g11"><div class="field"><label>Came in by</label>${sel("source", ["Mail", "Email", "Phone", "At a show", "Other"])}</div>
   <div class="field"><label>Date received</label><input type="date" ${b("receivedOn")}></div></div>
   <div class="grid g11"><div class="field"><label>Requested by</label><input placeholder="Name" ${b("requestedBy")}></div>
   <div class="field"><label>Their email (for the confirmation)</label><input placeholder="optional" ${b("requesterEmail")}></div></div>
  </div>
  <div class="card"><h2>2. The show</h2>
   <div class="field"><label>Host club putting on the show${m.catalogId ? "" : ' <a href="#" data-act="openHostClubPicker" style="font-weight:500;text-transform:none;letter-spacing:0">choose from the host club cards</a>'}</label><input list="clubList" placeholder="Start typing…" value="${esc(m.club)}" oninput="App.ui.ms.club=this.value" onchange="App.prefillClub(this.value)" ${m.catalogId ? "readonly" : ""}><datalist id="clubList">${clubs.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
   <div class="grid" style="grid-template-columns:1fr 1fr 80px;gap:8px"><div class="field"><label>Show date</label><input type="date" ${b("date", m.catalogId ? "readonly" : "")}></div><div class="field"><label>City</label><input ${b("city", m.catalogId ? "readonly" : "")}></div><div class="field"><label>State</label><input maxlength="2" value="${esc(m.state)}" oninput="App.ui.ms.state=this.value.toUpperCase()" ${m.catalogId ? "readonly" : ""}></div></div>
   <div class="grid g11"><div class="field"><label>Show secretary</label><input ${b("secretary", m.catalogId ? "readonly" : "")}></div><div class="field"><label>Show secretary email</label><input ${b("secEmail", m.catalogId ? "readonly" : "")}></div></div>
  </div>
 </div>
 <div class="grid" style="align-content:start">
  <div class="card manual-rows"><h2>3. Sanctions</h2>
   <p class="demo-instruction">One row for each show, with its ARBA number. Use A, B or C for a show name, or the name provided by the host.</p>
   <div class="srow" style="font-size:11px;text-transform:uppercase;color:var(--muted);font-weight:600"><span>Show name</span><span>Type</span><span>ARBA #</span><span>Fee</span><span></span></div>
   ${m.shows.map((s, i) => `<div class="srow"><input placeholder="A, B or C" value="${esc(s.name)}" oninput="App.ui.ms.shows[${i}].name=this.value" ${m.catalogId ? "readonly" : ""}><select onchange="App.ui.ms.shows[${i}].type=this.value;App.render()" ${m.catalogId ? "disabled" : ""}><option ${s.type === "Open" ? "selected" : ""}>Open</option><option ${s.type === "Youth" ? "selected" : ""}>Youth</option></select><input class="mono" placeholder="ZOA0601" value="${esc(s.arba)}" oninput="this.value=this.value.toUpperCase().replace(/\\s/g,'');App.ui.ms.shows[${i}].arba=this.value" ${m.catalogId ? "readonly" : ""}><span class="chip">${fee(s) ? "$" + fee(s) : "free"}</span>${!m.catalogId || m.shows.length > 1 ? `<a title="Remove" style="color:var(--muted)" onclick="App.ui.ms.shows.splice(${i},1);App.render()">✕</a>` : "<span></span>"}</div>`).join("")}
   ${m.catalogId ? "" : `<a onclick="App.ui.ms.shows.push({name:'',type:'Open',arba:''});App.render()">+ Add another show</a>`}
   <p class="demo-instruction">${esc(d.club.abbr)} numbers will be <b class="mono">${esc(d.club.prefix)}</b> + ARBA # (e.g. <span class="mono">${esc(d.club.prefix)}${esc(m.shows[0] && m.shows[0].arba ? m.shows[0].arba : "ZOA0601")}</span>).</p>
  </div>
  <div class="card"><h2>4. Payment</h2>
   <div class="grid g11"><div class="field"><label>Payment</label>${sel("payStatus", ["received", "not received yet"], true)}</div>
   ${m.payStatus === "received" ? `<div class="field"><label>Paid by</label>${sel("method", ["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order"])}</div>` : `<div class="field"><label>Payment method</label>${sel("method", ["Check", "Card (demo)"])}</div>`}</div>
   ${m.payStatus === "received" ? `<div class="grid g11"><div class="field"><label>Check # / reference</label><input ${b("ref")}></div><div class="field"><label>Date Paid / Mailed</label><input type="date" ${b("paidOn")}></div></div>
   <label style="display:flex;gap:8px;align-items:center;font-weight:400;color:var(--ink)"><input type="checkbox" style="width:auto" ${m.sendEmail ? "checked" : ""} onchange="App.ui.ms.sendEmail=this.checked"> Open an email draft with the sanction numbers</label>`
   : `<p class="demo-instruction">It'll be saved as a request and wait in <b>Requests</b> until you record the payment.</p>`}
   <div class="field" style="margin-top:10px"><label>Note (optional)</label><input placeholder="e.g. letter dated Oct 2, check enclosed" ${b("note")}></div>
   <div class="rq-total"><b>Total ${App.money(total)}</b><a class="btn" data-act="saveManual">${m.payStatus === "received" ? "Save & issue sanctions" : "Save request"}</a></div>
  </div>
 </div>
</div>`, { title: "Enter a sanction" });
  };
  App.prefillClub = (club) => {
    const m = App.ui.ms;
    m.club = club;
    const last = db().events.filter((e) => e.club === club).sort(byDate).pop();
    if (last) {
      ["city", "state", "secretary", "secEmail"].forEach((k) => { if (!m[k]) m[k] = last[k]; });
      App.render();
    }
  };
  App.actions.saveManual = () => {
    const m = App.ui.ms, d = App.db, errors = [];
    m.shows = m.shows.filter((s) => s.name.trim() || s.arba.trim());
    if (!m.club.trim()) errors.push("Enter the host club putting on the show.");
    if (!m.date) errors.push("Enter the show date.");
    try { B.personName(m.secretary); } catch (error) { errors.push(error.message); }
    try { B.personName(m.requestedBy, true); } catch (error) { errors.push(error.message); }
    try { B.contactEmail(m.secEmail, true); B.contactEmail(m.requesterEmail, true); } catch (error) { errors.push(error.message); }
    if (!m.shows.length) errors.push("Add at least one sanction.");
    const catalog = m.catalogId && d.showCatalog.find((event) => event.id === m.catalogId);
    if (m.catalogId && (!catalog || catalog.club !== m.club || catalog.date !== m.date || catalog.city !== m.city || catalog.state !== m.state ||
      catalog.secretary !== m.secretary || catalog.secEmail !== m.secEmail ||
      m.shows.some((show) => !catalog.shows.some((published) => published.arba === show.arba && published.name === show.name && published.type === show.type)))) errors.push("The published event changed. Select it again before saving.");
    const existing = new Set(d.sanctions.map((s) => s.number));
    const seen = new Set();
    m.shows.forEach((s, i) => {
      const n = d.club.prefix + s.arba;
      if (!s.name.trim()) errors.push(`Row ${i + 1}: enter the show name.`);
      if (!/^[A-Z0-9]{5,10}$/.test(s.arba)) errors.push(`Row ${i + 1}: the ARBA # should look like ZOA0601.`);
      else if (existing.has(n)) errors.push(`Row ${i + 1}: ${n} is already on file.`);
      else if (d.events.some((event) => event.status === "requested" && event.shows.some((show) => show.arba === s.arba))) errors.push(`Row ${i + 1}: ${s.arba} is already requested.`);
      else if (seen.has(n)) errors.push(`Row ${i + 1}: ${s.arba} is listed twice.`);
      seen.add(n);
    });
    if (m.payStatus === "received" && m.method === "Check" && !m.ref.trim()) errors.push("Enter the check number.");
    if (m.payStatus !== "received" && !["Check", "Card (demo)"].includes(m.method)) errors.push("Choose check or card payment.");
    let confirmationDraft;
    if (m.payStatus === "received" && m.sendEmail) {
      try {
        confirmationDraft = sanctionConfirmationDraft(m);
      } catch (error) { errors.push(error.message); }
    }
    m.errors = errors;
    if (errors.length) { if (!m.shows.length) m.shows.push({ name: "", type: "Open", arba: "" }); return App.render(); }

    const e = { id: B.nextId(d, "E"), ...(m.catalogId ? { catalogId: m.catalogId } : {}), club: m.club.trim(), city: m.city.trim(), state: m.state.trim(), date: m.date, secretary: m.secretary.trim(), secEmail: m.secEmail.trim(),
      requestedBy: m.requestedBy.trim() || "(not given)", requesterEmail: m.requesterEmail.trim(), source: m.source, receivedOn: m.receivedOn, status: "requested", paid: false, ...(m.payStatus !== "received" ? { paymentMethod: m.method } : {}),
      report: "upcoming", reportOn: null, note: m.note.trim(), shows: m.shows.map((s) => ({ name: s.name.trim(), type: s.type, arba: s.arba })) };
    d.events.push(e);
    const report = m.reportId ? d.orphanReports.find((r) => r.id === m.reportId) : null;

    if (m.payStatus === "received") {
      B.addPayment(d, { date: m.paidOn, kind: "Sanction", eventId: e.id, amount: App.total(e), method: m.method, ref: m.ref.trim(), note: e.club });
      e.paid = true;
      const issued = App.issue(e);
      App.audit(`Sanction entered manually (${m.source})`, `${e.club} · ${issued.map((s) => s.number).join(", ")} · ${m.method} ${m.ref} · ${App.money(App.total(e))}`);
      if (report) {
        report.resolved = true;
        e.report = "processed";
        e.reportOn = report.receivedOn;
        App.audit("Held show report released", `${report.club} ${report.date}: points now count`);
      }
      App.ui.highlight = issued.map((s) => s.id);
      App.ui.sTab = "all";
      App.ui.ms = null;
      App.toast(`${issued.length} sanction${issued.length > 1 ? "s" : ""} issued and saved`);
      App.go("sanctions");
    } else {
      App.audit(`Sanction request entered manually (${m.source})`, `${e.club} · ${e.shows.length} show(s) · waiting on payment`);
      App.ui.ms = null;
      App.toast("Saved. It's waiting in Requests until payment arrives.");
      App.go("requests");
    }
    App.save();
    if (confirmationDraft) App.openEmailDraft(confirmationDraft);
  };

  /* ---------- Communications & Settings ---------- */
  /* ---------- Payments ---------- */
  const PAY_METHODS = ["Card", "PayPal", "Zelle", "Venmo", "Check"];
  const payMethod = (p) => /card|stripe/i.test(p.method || "") ? "Card" : (p.method || "Other");
  const examplePayments = [["Dec 3, 2026", "Morgan Ellis", "Membership dues", "Check", "Check #1042", 15], ["Dec 1, 2026", "Dana Whitfield", "Sanction TLDMA0103", "Card", "Online checkout", 10], ["Nov 28, 2026", "Casey Brooks", "Membership dues", "Card", "Online checkout", 6], ["Nov 22, 2026", "Sam Ortiz", "Sanction TLDMA0104", "PayPal", "Payment link", 5], ["Nov 18, 2026", "Dana Whitfield", "Sanction TLDMA0102", "Zelle", "Payment link", 10], ["Nov 15, 2026", "Taylor Reed", "Membership dues", "Venmo", "Payment link", 75]];
  V.payments = () => {
    const d = db(), filter = App.ui.payMethod || "";
    const real = d.payments.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const noData = !real.length;
    const rows = noData ? examplePayments.map((r) => ({ date: r[0], from: r[1], what: r[2], method: r[3], ref: r[4], amount: r[5], example: true })) : real.map((p) => ({
      date: App.fmt(p.date), from: p.householdId ? App.household(p.householdId)?.name : App.event(p.eventId)?.club || "", method: payMethod(p), amount: p.amount - (p.refunded || 0), ref: (p.ref || p.note || "") + (p.refunded ? ` · Refunded ${App.money(p.refunded)}` : ""),
      what: p.eventId ? "Sanction " + (numbersFor(App.event(p.eventId) || {}).join(", ") || "fee") : "Membership dues",
    }));
    const totals = Object.fromEntries(PAY_METHODS.map((m) => [m, rows.filter((r) => r.method === m)]));
    const shown = filter ? rows.filter((r) => r.method === filter) : rows;
    const sum = (list) => list.reduce((n, r) => n + (Number(r.amount) || 0), 0);
    return admin("payments", `
<div class="row" style="flex-wrap:wrap"><div><h1>Payments</h1><p class="sub">${rows.length} payment${rows.length === 1 ? "" : "s"} · ${App.money(sum(rows))} received</p></div>
<div class="no-print"><a class="btn ghost" data-go="settings">Payment options</a></div></div>
<div class="pts-cats${noData ? " ex-fade" : ""}">${PAY_METHODS.map((m) => `<a class="card pts-cat${filter === m ? " on" : ""}" onclick="App.ui.payMethod='${filter === m ? "" : m}';App.render()"><b>${App.money(sum(totals[m]))}</b><span>${m} · ${totals[m].length}</span></a>`).join("")}</div>
${noData ? '<p class="pts-note">Card, PayPal, Zelle, Venmo and mailed check payments appear here as they come in.</p>' : ""}
<div class="toolbar"><input type="search" aria-label="Search payments" placeholder="Search payments…" oninput="App.filterRows('#payrows',this.value)" style="max-width:260px;margin-left:auto">${filter ? `<a class="btn sm ghost" onclick="App.ui.payMethod='';App.render()">Show all methods</a>` : ""}</div>
<div class="card scroll sheet"><table><thead><tr><th>Date</th><th>From</th><th>For</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead><tbody id="payrows">
${shown.map((r) => `<tr${r.example ? ' class="ex-row"' : ""}><td>${esc(r.date)}</td><td><b>${esc(r.from)}</b></td><td>${esc(r.what)}</td><td><span class="chip">${esc(r.method)}</span></td><td>${esc(r.ref)}</td><td class="num">${App.money(r.amount)}</td></tr>`).join("") || `<tr><td colspan="6" class="sub">No payments for this method.</td></tr>`}</tbody></table></div>`, { title: "Payments" });
  };
  V.comms = () => admin("comms", `
<div class="row" style="flex-wrap:wrap"><div><h1>Communications</h1><p class="sub">Automatic emails and messages to your members.</p></div>
<div class="comms-actions"><a class="btn" data-act="emailAllBreedMembers">✉ Email all members</a><a class="btn ghost" data-act="placeholder">📣 Post an announcement</a><a class="btn ghost" data-act="placeholder">🗳 New survey or election</a></div></div>
<div class="card scroll sheet comms-list"><table><thead><tr><th>Email</th><th>When</th><th>On</th><th></th></tr></thead><tbody>
${[["Renewal reminder", "30 days before expiry"], ["Membership expired", "On the expiry date"], ["Last chance", "30 days after expiry"], ["Application received", "Someone joins"], ["Welcome", "Application approved"], ["Sanction confirmation", "Sanctions issued"], ["Show report reminder", "30 days after a show, then every 30 days until it arrives"], ["Survey or election open", "A poll opens"]]
  .map(([n, w]) => `<tr><td><b>${n}</b></td><td>${w}</td><td><input type="checkbox" checked style="width:auto"></td><td><a class="btn sm ghost" data-act="placeholder">Edit</a></td></tr>`).join("")}
</tbody></table></div>`, { title: "Communications" });

  V.settings = () => {
    const c = db().club;
    return admin("settings", `
<h1>Settings</h1>
<div class="grid g11">
 <div class="card"><h2>Sanctions</h2>
  <div class="grid" style="grid-template-columns:1fr 1fr 1fr;gap:8px">
   <div class="field"><label>Sanction prefix</label><input id="setPrefix" class="mono" value="${esc(c.prefix)}" maxlength="5"></div>
   <div class="field"><label>Open fee</label><input id="setOpen" type="number" min="0" value="${c.fees.open}"></div>
   <div class="field"><label>Youth fee</label><input id="setYouth" type="number" min="0" value="${c.fees.youth}"></div>
  </div>
  <p class="demo-instruction">Youth is free when an Open show is sanctioned the same day. Changes apply to new sanctions only; numbers already issued keep their prefix.</p>
  <a class="btn" data-act="saveSettings">Save</a>
 </div>
 ${App.automationCard?.() || ""}
 <div class="card" style="grid-column:1/-1"><h2>Payments</h2>
  ${App.payOptionFields(c, "set")}
  <a class="btn" data-act="savePayments">Save payment options</a>
  <button class="btn" type="button" data-act="openBilling">Billing</button>
  ${App.auth?.enabled && !App.auth.session?.is_admin && App.auth.session?.workspace === "breed" && App.auth.session?.is_test ? '<button class="btn" type="button" data-act="connectStripeSandbox">Connect Stripe sandbox</button>' : ""}
 </div>
 <div class="card scroll sheet" style="grid-column:1/-1"><h2>Published membership fees (USD)</h2>${Object.entries(c.membershipFees || {}).map(([region, plans]) => `<h3>${esc(region)}</h3><table><thead><tr><th>Plan</th><th>1 year new / renew</th><th>3 years new / renew</th></tr></thead><tbody>${Object.entries(plans).map(([p, fees]) => `<tr><td>${esc(p)}</td><td>${App.money(fees[0])} / ${App.money(fees[1])}</td><td>${App.money(fees[2])} / ${App.money(fees[3])}</td></tr>`).join("")}</tbody></table>`).join("") || "<p>This club has not set its membership fees.</p>"}</div>
 ${B.isRrca(c) ? `<p class="demo-instruction">Youth age out on their 19th birthday. RRCA membership years run July 1-June 30, with a 30-day renewal grace period. Adult voting and membership approval remain club responsibilities. <a href="${B.RULE_SOURCES.rrca}" target="_blank" rel="noopener">RRCA Constitution &amp; By-Laws</a> · <a href="${B.RULE_SOURCES.conduct}" target="_blank" rel="noopener">2026 Code of Conduct</a>.</p>
 <p class="demo-instruction"><a href="${B.RULE_SOURCES.beehiveMembership}" target="_blank" rel="noopener">Beehive membership</a> also uses youth through 18 and adults 19+. Its <a href="${B.RULE_SOURCES.beehive}" target="_blank" rel="noopener">constitution download</a> currently returns an image; unverified policies have not been automated. Sources checked November 9, 2026. Category names verified on <a href="${B.RULE_SOURCES.categories}" target="_blank" rel="noopener">RRCA's Breed Club Services site</a>. A full approved scoring formula is still needed.</p>
 ` : ""}
 ${App.auth?.enabled ? "" : `<div class="card"><h2>Reset data</h2><p class="demo-instruction">With npm start, records auto-save to the ignored local JSON file; a direct file preview saves only in the browser. Reset replaces member, show and payment records with the starting sample data but preserves imported breeders and secretary inquiries/minutes. Club settings and area rosters are retained when secretary records exist. Download a backup first.</p><a class="btn danger" data-act="resetDemo">Reset data</a></div>`}
</div>`, { title: "Settings" });
  };
  App.actions.saveSettings = () => {
    const c = App.db.club;
    const prefix = App.$("#setPrefix").value.trim().toUpperCase();
    if (!/^[A-Z]{1,5}$/.test(prefix)) return App.toast("The prefix should be 1–5 letters");
    const before = `${c.prefix} · $${c.fees.open}/$${c.fees.youth}`;
    c.prefix = prefix;
    c.fees.open = Math.max(0, +App.$("#setOpen").value || 0);
    c.fees.youth = Math.max(0, +App.$("#setYouth").value || 0);
    App.audit("Settings changed", `Sanction prefix & fees: ${before} → ${c.prefix} · $${c.fees.open}/$${c.fees.youth}`);
    App.toast("Settings saved");
    App.render();
  };
  const PAY_FIELDS = {
    PayPal: ["PayPal", "url", "https://paypal.me/yourclub"], Venmo: ["Venmo", "url", "https://venmo.com/yourclub"],
    Zelle: ["Zelle", "text", "Email or phone registered with Zelle"],
  };
  App.payOptionFields = (c, prefix) => {
    const links = c.payLinks || {};
    return `<p class="demo-instruction">Credit card and check are always offered. Switch on any others your members can use.</p>
<div class="pay-opts">
 <div class="pay-opt fixed"><b>Credit card</b><span class="chip ok">Always on</span></div>
 <div class="pay-opt fixed"><b>Check</b><span class="chip ok">Always on</span></div>
 ${Object.entries(PAY_FIELDS).map(([m, [label, type, hint]]) => `<div class="pay-opt"><label class="pay-switch"><input type="checkbox" id="${prefix}On${m}" ${links[m] ? "checked" : ""} onchange="App.$('#${prefix}${m}').disabled=!this.checked;if(this.checked)App.$('#${prefix}${m}').focus()"> ${label}</label><input id="${prefix}${m}" type="${type}" aria-label="${label}" placeholder="${hint}" value="${esc(links[m] || "")}" ${links[m] ? "" : "disabled"}></div>`).join("")}
</div>
<div class="grid g11"><div class="field"><label for="${prefix}CheckTo">Checks payable to</label><input id="${prefix}CheckTo" value="${esc(c.checkTo || c.name || "")}"></div>
<div class="field"><label for="${prefix}Mail">Mail checks to</label><input id="${prefix}Mail" value="${esc(c.mail ?? c.secretary?.mail ?? "")}"></div></div>`;
  };
  App.readPayOptions = (prefix) => {
    const out = {};
    for (const [m, [label]] of Object.entries(PAY_FIELDS)) {
      const on = App.$(`#${prefix}On${m}`).checked, value = App.$(`#${prefix}${m}`).value.trim();
      if (on && !value) throw new Error(`Enter your ${label} ${m === "Zelle" ? "email or phone number" : "link"}, or switch ${label} off.`);
      out[m] = on ? value : "";
    }
    out.checkTo = App.$(`#${prefix}CheckTo`).value.trim();
    out.mail = App.$(`#${prefix}Mail`).value.trim();
    return out;
  };
  App.actions.savePayments = () => {
    try {
      B.savePaymentSettings(App.db, App.readPayOptions("set"));
      App.audit("Payment options changed", B.payOptions(App.db.club).join(", "));
      App.toast("Payment options saved");
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
})();
