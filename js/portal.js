/* Club-specific demo workflows. Not authentication or server authorization. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const host = () => db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
  const view = (workspace, area, title, html) => ({ workspace, admin: workspace === "breed", area, title, html });
  const link = (route, label) => `<a href="#${esc(route)}" data-go="${esc(route)}">${label}</a>`;
  const empty = (columns, text) => `<tr><td colspan="${columns}">${text}</td></tr>`;
  const sheet = (headings, rows, id = "", sortColumns = null, sortKey = id) => `<div class="card scroll sheet${headings.length <= 3 ? " small-sheet" : ""}" tabindex="0" aria-label="Data table"><table${sortColumns ? ` class="sortable-table" data-sort-table="${sortKey}"` : ""}><thead><tr>${sortColumns ? App.sortableHeadings(headings, sortColumns) : headings.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody ${id ? `id="${id}"` : ""}>${rows}</tbody></table></div>`;
  const search = (id, label) => `<div class="toolbar"><input type="search" aria-label="${label}" placeholder="${label}..." oninput="App.filterRows('#${id}',this.value)"></div>`;
  const options = (values, selected) => values.map(([value, label]) => `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`).join("");
  const hostPicker = () => `<p class="sub">Host club: ${esc(host()?.name)}</p>`;
  const monthsBefore = (date, months) => {
    const [year, month, day] = date.split("-").map(Number);
    const end = new Date(Date.UTC(year, month - 1 - months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 - months, Math.min(day, end))).toISOString().slice(0, 10);
  };
  const memberNav = (on) => `<div class="tabs" aria-label="My account">${[["me", "Overview"], ["memberships", "Memberships"], ["registershows", "My shows / entries"], ...(db().rabbits ? [["rabbits", "My rabbits"]] : []), ["mysanctions", "Sanctions"], ["myresults", "Show reports"], ["points", "Sweeps"]].map(([r, label]) => `<a href="#${r}" data-go="${r}" class="${r === on ? "on" : ""}" ${r === on ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</div>`;
  const breedClubs = () => B.membershipClubs(db()).filter((c) => c.key === "breed");
  const partiallyRefunded = (id) => db().payments.some((p) => p.eventId === id && p.refunded > 0 && p.refunded < p.amount);
  App.memberNav = memberNav;
  const owedRows = () => {
    const h = App.household(App.memberId()), rows = [];
    for (const r of db().registrations.filter((r) => r.householdId === App.memberId())) {
      const b = B.entryBalance(db(), r);
      if (!b?.due) continue;
      const show = db().showCatalog.find((e) => e.id === r.catalogId);
      rows.push([show?.club || r.showClubId, `Show entries · ${show ? App.fmt(show.date) : ""} · ${b.entries} rabbit-show ${b.entries === 1 ? "entry" : "entries"}`, b.due, r.id]);
    }
    for (const a of db().applications.filter((a) => (a.householdId === App.memberId() || a.requesterHouseholdId === App.memberId()) && (a.clubKey || "breed") === "breed" && a.status === "Pending review" && !["Recorded", "Partially refunded"].includes(a.paymentStatus) && a.amount > 0)) {
      rows.push([db().club.name, `Membership dues · ${a.plan} · ${a.years} yr`, a.amount]);
    }
    for (const e of db().events.filter((e) => e.status === "requested" && !e.paid && !partiallyRefunded(e.id) && (e.requesterHouseholdId === App.memberId() || (!e.requesterHouseholdId && e.requesterEmail?.toLowerCase() === h.email.toLowerCase())))) {
      rows.push([db().club.name, `Breed sanction request · ${e.club} · ${App.fmt(e.date)}`, App.total(e)]);
    }
    return rows;
  };
  const simulateForm = App.simulatePaymentForm = (kind, id, names) => {
    const application = kind === "Membership" ? db().applications.find((item) => item.id === id) : null;
    if ((kind === "Sanction" || (kind === "Membership" && (!application?.clubKey || application.clubKey === "breed"))) &&
        App.auth?.enabled && App.auth.session?.workspace === "member" && App.auth.session?.is_test) {
      return `<form class="payment-form" data-kind="${esc(kind)}" data-id="${esc(id)}" onsubmit="event.preventDefault();App.actions.simulateCardPayment(this)"><button class="btn sm" type="submit">Pay with Stripe sandbox</button></form>`;
    }
    const event = kind === "Sanction" ? db().events.find((item) => item.id === id) : null;
    const payer = (kind === "Entry" && names) || event?.requestedBy || (application?.requesterHouseholdId && App.household(application.requesterHouseholdId)?.people[0]?.name) || application?.people[0]?.name || App.household(App.memberId())?.people[0]?.name || names || "";
    const beneficiary = names || payer;
    const action = kind === "Entry" ? "simulateStripeEntryPayment" : "simulateCardPayment";
    return `<form class="payment-form" data-kind="${esc(kind)}" data-id="${esc(id)}" onsubmit="event.preventDefault();App.actions.${action}(this)"><label>Who is this payment for?<input class="prefilled" name="beneficiary" maxlength="200" required value="${esc(beneficiary)}"${kind === "Entry" ? " readonly" : ""}></label><label>Payer's name<input class="prefilled" name="payer" maxlength="200" required value="${esc(payer)}"${kind === "Entry" ? " readonly" : ""}></label><label>Card number<input class="prefilled" value="4242 4242 4242 4242" readonly autocomplete="off"></label><label>Expiration<input class="prefilled" value="12/34" readonly autocomplete="off"></label><label>Security code<input class="prefilled" value="123" readonly autocomplete="off"></label><button class="btn sm" type="submit">Record card payment</button></form>`;
  };

  V.memberships = () => {
    const h = App.household(App.memberId());
    const sampleBreedRows = breedClubs().map((c) => {
      const expires = h.expires;
      const pending = B.clubApplications(db(), c.key, App.memberId()).find((a) => a.status === "Pending review");
      const status = h.active ? expires && expires < App.today() ? "Expired" : "Current" : pending ? "Pending review" : "Not joined";
      return `<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td>${status}</td><td data-sort-value="${esc(h.active ? expires || "" : "")}">${h.active ? expires ? App.fmt(expires) : "Lifetime" : "-"}</td><td>${pending ? "Application pending" : h.active ? `<a data-act="startRenewal" data-club="${esc(c.key)}">Renew</a>` : link("join/" + c.key, "Apply")}</td></tr>`;
    }).join("");
    const liveBreedRows = () => db().breedClubs.map((c) => {
      const m = db().memberships.find((x) => x.club_id === c.id);
      const pending = db().allApplications.some((a) => a.clubKey === "breed" && a.clubId === c.id && a.status === "Pending review");
      if (!m && !pending) return "";
      const status = m?.active ? m.expires && m.expires < App.today() ? "Expired" : "Current" : pending ? "Pending review" : "Not joined";
      const action = pending ? "Application pending" : m?.active ? '<a data-go="clubs">Renew</a>' : '<a data-go="clubs">Join</a>';
      return `<tr><td>${esc(c.name)}</td><td>Breed club</td><td>${status}</td><td data-sort-value="${esc(m?.active ? m.expires || "" : "")}">${m?.active ? m.expires ? App.fmt(m.expires) : "Lifetime" : "-"}</td><td>${action}</td></tr>`;
    }).join("");
    const breedRows = db().memberships ? liveBreedRows() : sampleBreedRows;
    const hostRows = db().showClubs.map((club) => {
      const members = club.members.filter((member) => member.householdId === App.memberId());
      if (!members.length) return "";
      const dates = [...new Set(members.map((member) => member.expires || ""))];
      const expires = dates.length === 1 ? dates[0] : "";
      const status = dates.length > 1 ? "Varies" : !expires ? "Not recorded" : expires < App.today() ? "Expired" : "Current";
      const pending = B.clubApplications(db(), club.id, App.memberId()).some((a) => a.status === "Pending review");
      const action = pending ? "Application pending" : dates.length === 1 && expires ? `<a data-act="startRenewal" data-club="${esc(club.id)}">Renew</a>` : "Contact club";
      return `<tr><td>${esc(club.name)}</td><td>Host club</td><td>${status}</td><td data-sort-value="${esc(expires)}">${dates.length > 1 ? "Varies" : expires ? App.fmt(expires) : "Not recorded"}</td><td>${action}</td></tr>`;
    }).join("");
    const applications = (db().allApplications || db().applications).filter((a) => a.householdId === App.memberId() || a.requesterHouseholdId === App.memberId()).slice().reverse();
    const clubOf = (a) => (a.clubKey || "breed") === "breed" ? db().breedClubs?.find((c) => c.id === a.clubId) || db().club : db().showClubs.find((c) => c.id === a.clubKey) || db().club;
    const appClubName = (a) => clubOf(a).name;
    const cardDue = applications.filter((a) => a.status === "Pending review" && a.payment === "Card (demo)" && !["Recorded", "Partially refunded"].includes(a.paymentStatus) && a.amount > 0);
    const dueSection = cardDue.length ? `<h2 class="section-title">Pay membership dues</h2>${cardDue.map((a) => `<div class="card"><b>${esc(appClubName(a))} · ${esc(a.plan)} · ${App.money(a.amount)}</b>${simulateForm("Membership", a.id, a.people.map((p) => p.name).join(", "))}</div>`).join("")}` : "";
    return view("member", "memberships", "My memberships", `<div class="row" style="flex-wrap:wrap"><h1>My memberships</h1>${App.joinClubButton?.() || ""}</div>${memberNav("memberships")}
${dueSection}
${sheet(["Club", "Type", "Membership", "Good through", "Action"], breedRows + hostRows, "", ["text", "text", "text", "text"], "my-memberships")}
<h2 class="section-title">My applications &amp; dues</h2>${sheet(["Date", "Club", "Plan", "Dues", "Payment", "Application"], applications.map((a) => `<tr><td data-sort-value="${esc(a.date)}">${App.fmt(a.date)}</td><td>${esc(appClubName(a))}</td><td data-sort-value="${esc(a.plan)}">${esc(a.plan)}<br><small>For: ${esc(a.people.map((p) => p.name).join(", "))}</small></td><td class="num" data-sort-value="${esc(Number.isFinite(a.amount) ? a.amount : "")}">${App.money(a.amount)}</td><td data-sort-value="${esc(a.paymentStatus === "Recorded" || a.paymentStatus === "Partially refunded" ? a.paymentStatus : a.status === "Pending review" ? a.payment === "Check" ? "Waiting for check" : "Not received yet" : a.paymentStatus || "Not recorded")}">${a.paymentStatus === "Partially refunded" ? "Partially refunded" : a.paymentStatus === "Recorded" ? (db().payments.some((p) => p.applicationId === a.id && p.method === "Card (demo)") ? "Payment entry saved" : "Received") : a.status === "Pending review" ? a.payment === "Card (demo)" && a.amount > 0 ? "Card payment due<br><small>Use Pay membership dues above.</small>" : a.payment === "Check" ? `Waiting for check<br><small>Mail to ${esc(clubOf(a).mail ?? clubOf(a).secretary?.mail ?? "")}; include application ${esc(a.id)} and the names above.</small>` : `Not received yet<br><small>${App.payHow(a.payment, (a.clubKey || "breed") === "breed" ? undefined : db().showClubs.find((c) => c.id === a.clubKey))}</small>` : esc(a.paymentStatus || "Not recorded")}</td><td>${esc(a.status)}${App.auth?.enabled && a.status === "Pending review" ? `<br><button type="button" class="btn sm ghost" data-act="cancelApplication" data-id="${esc(a.id)}">Cancel application</button>` : ""}</td></tr>`).join("") || empty(6, "No applications submitted from this account."), "", ["text", "text", "text", "number", "text", "text"], "my-applications")}
`);
  };
  V.me = () => {
    const h = App.household(App.memberId());
    const entries = db().registrations.filter((r) => r.householdId === App.memberId() && r.status !== "Withdrawn");
    const points = B.pointsLedger(db(), { householdId: App.memberId(), year: db().club.pointsYear });
    const totals = B.POINT_CATEGORIES.map((category) => `<tr><td>${link("points/" + category, esc(category))}</td><td class="num">${points.filter((p) => p.category === category).reduce((sum, p) => sum + p.points, 0)}</td></tr>`).join("");
    const owing = owedRows(), owingTotal = owing.reduce((sum, row) => sum + row[2], 0);
    return view("member", "me", "My account", `<h1>Welcome, ${esc(h.people[0].name.split(" ")[0])}</h1>${memberNav("me")}${App.alertsCard?.() || ""}
<div class="grid g11"><section class="card ripple"><h2>Memberships</h2><p>${link("memberships", "View memberships")}</p></section>
<section class="card"><h2>My show entries</h2><p>${entries.length} active registrations</p><p>${link("registershows", "View registered rabbits and entry status")}</p><p>${link("mysanctions", "View my sanctions and approvals")}</p></section></div>
<h2 class="section-title">My household's points · ${db().club.pointsYear}-${Number(db().club.pointsYear) + 1}</h2>${sheet(["Category", "Reviewed total"], totals)}
<div class="grid g11"><section class="card"><h2>Account contacts</h2><p>${esc(h.email)}<br>${esc(h.phone)}</p><p>${h.people.map((p) => `${esc(p.name)} · ${p.division === "Youth" && p.dob && B.ageOn(p.dob, App.today()) >= 19 ? "Adult (aged out at 19; contact secretary)" : esc(p.division)}`).join("<br>")}</p><details><summary>Edit account information</summary><form onsubmit="event.preventDefault();App.actions.saveMemberAccount(this)"><label>Email<input name="email" type="email" maxlength="254" required value="${esc(h.email)}"></label><label>Phone (optional, 10 digits)<input name="phone" type="tel" maxlength="100" value="${esc(h.phone)}"></label><label>Mailing address<input name="address" maxlength="500" required value="${esc(h.address)}"></label><label>State<input name="state" maxlength="100" required value="${esc(h.state)}"></label><button class="btn sm" type="submit">Save account information</button></form></details></section>
<section class="card"><h2>What I owe</h2>${owing.length ? `<table><tbody>${owing.map(([to, what, amount, regId]) => `<tr><td>${esc(to)}<br><small>${esc(what)}</small>${regId && !App.sampleMode ? `<br><button type="button" class="btn sm" data-act="payEntryFees" data-id="${esc(regId)}">Pay entry fees</button>` : ""}</td><td class="num">${App.money(amount)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="num"><b>${App.money(owingTotal)}</b></td></tr></tbody></table>` : "<p>Nothing owed.</p>"}${[...new Set(owing.map((row) => row[0]))].map((name) => db().showClubs.find((c) => c.name === name)).filter(Boolean).map((c) => App.payLine(c)).join("")}${owing.some((row) => row[0] === db().club.name) ? `<p>${link("memberships", "Membership payments")} · ${link("mysanctions", "Sanction payments")}</p>` : ""}</section></div>`);
  };
  App.actions.saveMemberAccount = (form) => {
    if (!App.demoSessions.member) return App.toast("Sign in before updating your account.");
    if (!form.reportValidity()) return;
    try {
      const fields = Object.fromEntries(new FormData(form));
      const email = B.contactEmail(fields.email), phone = B.contactPhone(fields.phone, true);
      const address = fields.address.trim(), state = fields.state.trim();
      if (!address || address.length > 500 || !state || state.length > 100) throw new Error("Enter a mailing address and state.");
      const h = App.household(App.memberId());
      const oldEmail = h.email?.toLowerCase();
      for (const event of db().events) {
        if (oldEmail && !event.requesterHouseholdId && event.requesterEmail?.toLowerCase() === oldEmail) event.requesterHouseholdId = App.memberId();
      }
      Object.assign(h, { email, phone, address, state });
      App.audit("Account information updated", h.id, h.people[0].name);
      App.toast("Account information saved.");
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  V.mysanctions = () => {
    const h = App.household(App.memberId());
    const entryNumbers = new Set(db().registrations.filter((r) => r.householdId === App.memberId() && r.status !== "Withdrawn").flatMap((r) => r.rabbits.flatMap((rabbit) => rabbit.shows)));
    const resultNumbers = new Set(B.pointsLedger(db(), { householdId: App.memberId() }).map((r) => r.sanctionNumber));
    db().sanctions.filter((s) => resultNumbers.has(s.number)).forEach((s) => entryNumbers.add(s.arba));
    const events = db().events.filter((e) => e.requesterHouseholdId === App.memberId() || (!e.requesterHouseholdId && e.requesterEmail?.toLowerCase() === h.email.toLowerCase()) || e.shows.some((s) => entryNumbers.has(s.arba)));
    return view("member", "mysanctions", "My sanctions", `<h1>My sanctions</h1><p class="demo-instruction">Your requests and sanctions covering your registered shows or reviewed results. A sanction approves a breed at a show, not an individual rabbit.</p>${memberNav("mysanctions")}<p>${link("host", "Request a breed sanction")}</p>${sheet(["Date", "Host club", "Show", "Division", "Breed sanction", "Approval"], events.flatMap((e) => e.shows.map((s, i) => {
      const issued = db().sanctions.find((r) => r.eventId === e.id && r.arba === s.arba);
      return `<tr><td>${App.fmt(e.date)}</td><td>${esc(e.club)}</td><td>${esc(s.name)}</td><td>${esc(s.type)}</td><td class="mono">${issued ? esc(issued.number) : "-"}</td><td>${issued ? "Approved" : e.status === "cancelled" ? "Cancelled" : e.status === "declined" ? "Declined" : partiallyRefunded(e.id) ? "Partially refunded" : e.paid ? db().payments.some((p) => p.eventId === e.id && p.method === "Card (demo)") ? "Payment entry saved · waiting for approval" : "Paid · waiting for approval" : e.paymentMethod === "Check" ? "Waiting for check" : "Waiting for payment"}${App.auth?.enabled && e.status === "requested" && i === 0 && e.requesterHouseholdId === App.memberId() ? `<br><button type="button" class="btn sm ghost" data-act="cancelRequest" data-id="${esc(e.id)}">Cancel request</button>` : ""}</td></tr>`;
    })).join("") || empty(6, "No requests or approved sanctions linked to your account yet."))}`);
  };
  V.mysanctions = ((original) => () => {
    const page = original();
    const h = App.household(App.memberId());
    const pending = db().events.filter((e) => (e.requesterHouseholdId === App.memberId() || (!e.requesterHouseholdId && e.requesterEmail?.toLowerCase() === h.email.toLowerCase())) && e.status === "requested" && !e.paid && !partiallyRefunded(e.id) && e.paymentMethod === "Card (demo)" && App.total(e) > 0);
    if (pending.length) page.html += `<h2 class="section-title">Pay sanction requests</h2>${pending.map((e) => `<div class="card"><b>${esc(e.club)} · ${App.fmt(e.date)} · ${App.money(App.total(e))}</b>${simulateForm("Sanction", e.id, e.beneficiary)}</div>`).join("")}`;
    const checks = db().events.filter((e) => e.requesterHouseholdId === App.memberId() && e.status === "requested" && !e.paid && e.paymentMethod !== "Card (demo)");
    if (checks.length) page.html += `<h2 class="section-title">Payments awaiting receipt</h2>${checks.map((e) => `<div class="card">${esc(e.club)} · ${App.fmt(e.date)} · For: ${esc(e.beneficiary || "Not specified")}<br>${e.paymentMethod === "Check" ? `Mail to ${esc(db().club.secretary.mail)} and include request ${esc(e.id)} and the name above.` : `Pay by ${App.payHow(e.paymentMethod)} and include request ${esc(e.id)} and the name above.`}</div>`).join("")}`;
    return page;
  })(V.mysanctions);
  App.actions.simulateCardPayment = (form) => {
    try {
      const fields = new FormData(form);
      const payment = B.simulateCardPayment(db(), form.dataset.kind, form.dataset.id, fields.get("payer"), fields.get("beneficiary"), App.today());
      App.audit("Simulated card payment", `${payment.ref} · ${App.money(payment.amount)} · ${payment.note}`);
      App.toast("Payment entry saved. Waiting for club approval.");
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  const exampleApplications = [["Dec 2, 2026", "Morgan Ellis · Open", "New · Individual · 1 yr", "morgan.ellis@example.com", "(555) 010-0142", "$15.00", "Waiting for check", "Pending review"], ["Nov 28, 2026", "Casey Brooks · Youth · age 14", "New · Youth · 1 yr", "casey.brooks@example.com", "(555) 010-0177", "$6.00", "Card payment recorded", "Pending review"], ["Nov 19, 2026", "Taylor Reed · Open", "Renew · Family · 3 yr", "taylor.reed@example.com", "(555) 010-0119", "$75.00", "Payment recorded", "Approved"]].map((r) => `<tr class="ex-row"><td>${r[0]}</td><td>${r[1]}<br><small>${r[2]}</small></td><td>${r[3]}<br>${r[4]}</td><td class="num">${r[5]}<br>${r[6]}</td><td>${r[7]}</td></tr>`).join("");
  function applicationReview(key) {
    const scope = B.officeScope(db(), key), isHost = key !== "breed";
    const list = B.clubApplications(db(), key).slice().reverse();
    const rows = list.map((a) => {
      const matches = a.matchEvidence ? B.findMembershipMatches(db(), key, a.matchEvidence) : [];
      const matched = matches.length === 1 && matches[0].household.id === a.currentMembershipId && matches[0].person.name === a.recipientName;
      const review = a.status === "Pending review" ? `<details><summary>Review application</summary>
<form data-id="${esc(a.id)}" data-club="${esc(key)}" onsubmit="event.preventDefault();App.actions.reviewClubApplication(this)">
<label>Decision<select name="decision"><option>Approved</option><option>Declined</option></select></label>
${a.recipientExisting && a.recipientExisting !== "no" ? matched ? `<p>Matched membership: ${esc(a.currentMembershipId)} · ${esc(a.recipientName)}</p>` : `<label>Match membership for ${esc(a.recipientName)}<select name="targetHouseholdId"><option value="">Choose after reviewing</option>${a.recipientExisting === "unknown" && a.action !== "renew" ? '<option value="new">Confirm new membership</option>' : ""}${options(db().households.map((h) => [h.id, `${h.id} · ${h.name} · ${h.people.map((p) => p.name).join(", ")}`]), "")}</select></label><p>Provided membership number: ${esc(a.recipientNumber || "Unknown")}. Confirm the correct record before approving.</p>` : ""}
${a.paymentStatus === "Recorded" ? "<p>Payment already recorded; no second receipt will be added.</p>" : `<label>Received by<select name="method">${options([["Check", "Check"], ["PayPal", "PayPal"], ["Venmo", "Venmo"], ["Zelle", "Zelle"], ["Cash", "Cash"], ["No fee", "No fee"]], a.payment)}</select></label>
<label>Payment reference<input name="ref" maxlength="200" placeholder="Required for approval"></label>`}<button class="btn sm" type="submit">Save review</button></form></details>` : esc(a.status) + (a.expires ? "<br>Through " + App.fmt(a.expires) : "");
      const people = a.people.map((p) => `${esc(p.name)} · ${esc(p.division)}${p.division === "Youth" && p.dob ? " · age " + B.ageOn(p.dob, App.today()) : ""}`).join("<br>");
      const amount = Number.isFinite(a.amount) ? App.money(a.amount) : "Needs dues review";
      return `<tr><td data-sort-value="${esc(a.date)}">${App.fmt(a.date)}</td><td data-sort-value="${esc(a.people.map((p) => p.name).join(", "))}">${people}<br><small>${esc(a.action)} · ${esc(a.plan)} · ${esc(a.years)} yr</small></td>
<td data-sort-value="${esc(a.email)}"><a href="mailto:${esc(a.email)}">${esc(a.email)}</a><br><a href="${esc(App.mailTo(a.email, `Your ${scope.name} membership application`, [`Hi ${a.people[0].name.split(" ")[0]},`, "", `Your ${a.plan} membership application for ${scope.name} ${a.status === "Pending review" ? "is being reviewed" : "was " + a.status.toLowerCase()}.`, ...(a.status === "Approved" && a.expires ? [`Your membership is good through ${App.fmt(a.expires)}.`] : []), "", "Thank you,", scope.name]))}">Email about this application</a><br>${esc(a.phone)}<details><summary>Mailing details</summary>${esc(a.address)}, ${esc(a.state)}<br>${esc(a.country)}</details></td>
<td class="num" data-sort-value="${esc(Number.isFinite(a.amount) ? a.amount : "")}">${amount}<br>${db().payments.some((p) => p.applicationId === a.id && p.method === "Card (demo)") ? `Payment entry saved<br><small>${esc((db().payments.find((p) => p.applicationId === a.id && p.method === "Card (demo)").note || "").replace(/^Simulated payment by /, "Payer: "))}</small>` : a.status === "Pending review" && a.payment === "Check" ? "Waiting for check" : esc(a.paymentStatus || "Not recorded")}${!isHost && !(App.auth?.enabled && App.auth.session?.is_test) && a.status === "Pending review" && a.payment === "Card (demo)" && a.paymentStatus !== "Recorded" && a.amount > 0 ? `<details><summary>Card payment</summary>${simulateForm("Membership", a.id, a.people.map((p) => p.name).join(", "))}</details>` : ""}${a.committee || a.directoryListing || a.notes ? `<details><summary>Their answers</summary>${a.committee ? "Interested in a committee<br>" : ""}${a.directoryListing ? "Wants a directory listing<br>" : ""}${esc(a.notes || "")}</details>` : ""}</td><td data-sort-value="${esc(a.status)}">${review}</td></tr>`;
    }).join("");
    return view(isHost ? "show" : "breed", isHost ? "showmembers" : "members", "Membership applications", `<h1>Membership applications</h1><p class="demo-instruction">${esc(scope.name)} · Record dues received before approving.</p>${isHost ? hostPicker() : ""}
<p>${link(isHost ? "showmembers" : "members", "Back to members")}</p>${search("application-rows", "Search this club's applications")}
${!rows && !isHost ? '<p class="pts-note">New membership applications appear here for review.</p>' : ""}${sheet(["Submitted", "Applicant / plan", "Contact", "Dues / payment", "Review"], rows || (isHost ? empty(5, "No applications for this club.") : exampleApplications), "application-rows", ["text", "text", "text", "number", "text"], isHost ? "host-applications" : "breed-applications")}`);
  }
  V.reviewapplications = () => applicationReview("breed");
  V.showapplications = () => host() ? applicationReview(host().id) : view("show", "showmembers", "Applications", "<h1>No host clubs on file</h1>");
  App.actions.reviewClubApplication = (form) => {
    try {
      const f = Object.fromEntries(new FormData(form));
      const a = B.reviewMembership(db(), form.dataset.club, form.dataset.id, f.decision, { method: f.method, ref: f.ref, targetHouseholdId: f.targetHouseholdId }, App.today());
      App.audit("Club membership reviewed", `${a.id} · ${form.dataset.club} · ${a.status}`);
      App.toast("Club review saved.");
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };

  function pointsPage(breed, category) {
    const stateKey = breed ? "breedPoints" : "memberPoints";
    const f = App.ui[stateKey] || (App.ui[stateKey] = { category: "Sweepstakes", year: String(db().club.pointsYear), division: "", variety: "", personId: "", eventType: "" });
    if (B.POINT_CATEGORIES.includes(category)) f.category = category;
    if (["Nationals", "Convention"].includes(category)) f.eventType = category;
    const rows = B.pointsLedger(db(), Object.assign({}, f, { householdId: breed ? undefined : App.memberId(), includeDrafts: breed }));
    const people = (breed ? db().households : [App.household(App.memberId())]).flatMap((h) => h.people);
    const field = (key, label, values) => `<label>${label}<select onchange="App.ui.${stateKey}.${key}=this.value;App.go('${breed ? "clubpoints" : "points"}');App.render()">${options(values, f[key])}</select></label>`;
    const years = [...new Set([String(db().club.pointsYear), ...db().pointEntries.map((r) => String(Number(r.date.slice(0, 4)) - (r.date.slice(5) < "07-01" ? 1 : 0)))])].sort().reverse();
    const notify = (r) => {
      const to = db().households.find((h) => h.id === r.householdId)?.email;
      if (!to || r.status === "Draft") return "";
      const subject = `${db().club.abbr} points posted: ${r.show} (${r.date})`;
      const body = `Hello,\n\nThe show report for ${r.show} on ${r.date} has arrived and your points have been posted.\n\nSign in to MemberClubHub and open Sweeps to see your totals.\n\n${db().club.name}`;
      return ` · <a href="mailto:${esc(to)}?subject=${encodeURIComponent(subject)}&amp;body=${encodeURIComponent(body)}">Email member</a>`;
    };
    const base = breed ? "clubpoints" : "points";
    const catCards = breed ? `<div class="pts-cats">${B.POINT_CATEGORIES.map((c) => {
      const total = B.pointsLedger(db(), Object.assign({}, f, { category: c })).reduce((sum, r) => sum + r.points, 0);
      return `<a class="card pts-cat${c === f.category ? " on" : ""}" href="#${base}/${esc(c)}" data-go="${base}/${esc(c)}"><b>${total.toLocaleString()}</b><span>${esc(c)}</span></a>`;
    }).join("")}</div>` : "";
    const sampleRows = [["Nov 14, 2026", "Alex Rivera", "Front Range Fall Show", "TLDMA0041 · Show", "A214", "Open · Black", "Best Opposite Sex", 6, 14], ["Nov 14, 2026", "Jordan Lee", "Front Range Fall Show", "TLDMA0041 · Show", "B087", "Youth · Blue", "1st Place", 5, 5], ["Oct 24, 2026", "Alex Rivera", "Foothills Classic", "TLDMA0033 · Show", "A214", "Open · Black", "Best of Breed", 8, 8]];
    const preview = breed && !rows.length ? `<p class="pts-note">Your members' points appear here as show reports post.</p>${sheet(["Date", "Member", "Show / sanction", "Ear #", "Division / variety", "Award", "Points", "Running total", "Status"], sampleRows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}<br><small>${r[3]}</small></td><td class="mono">${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td><td class="num">${r[7]}</td><td class="num">${r[8]}</td><td>Posted</td></tr>`).join(""), "", null, "point-preview").replace('class="card scroll sheet"', 'class="card scroll sheet pts-preview"')}` : "";
    const totals = B.POINT_CATEGORIES.map((c) => {
      const total = B.pointsLedger(db(), Object.assign({}, f, { category: c, householdId: breed ? undefined : App.memberId() })).reduce((sum, r) => sum + r.points, 0);
      return `<tr><td>${link(base + "/" + c, esc(c))}</td><td class="num">${total.toLocaleString()}</td></tr>`;
    }).join("");
    return view(breed ? "breed" : "member", breed ? "clubpoints" : "points", breed ? "Member points" : "Sweeps", `<h1>${breed ? "Member points" : "Sweeps"}</h1><p class="sub">${esc(db().club.name)}</p>${breed ? catCards : memberNav("points")}
<div class="ledger-filters"><label>Points category<select aria-label="Points category" onchange="App.go('${base}/'+encodeURIComponent(this.value))">${options(B.POINT_CATEGORIES.map((c) => [c, c]), f.category)}</select></label>${field("year", "Points year (July-June)", years.map((y) => [y, `${y}-${Number(y) + 1}`]))}${field("personId", breed ? "Member" : "Exhibitor", [["", breed ? "All members" : "My household"], ...people.map((p) => [p.id, p.name])])}${field("division", "Division", [["", "Open and Youth"], ["Open", "Open"], ["Youth", "Youth"]])}${field("variety", "Variety", [["", "Overall (Black + Blue)"], ["Black", "Black"], ["Blue", "Blue"]])}${field("eventType", "Results", [["", "All shows"], ["Show", "Regular shows"], ["Nationals", "Nationals"], ["Convention", "Convention"]])}</div>
<details class="ledger-help"><summary>Quality Points eligibility</summary><p>Quality Points require at least 5 rabbits and 3 exhibitors in the breed at the host show.</p></details>
<p class="demo-instruction">Each total comes from a posted show report.</p>
${breed ? `<div class="pts-bar">${link("pointentry", "+ Enter score-sheet / report points")}${search("point-rows", "Search points")}</div>` : search("point-rows", "Search points")}
${preview || sheet(["Date", breed ? "Member" : "Exhibitor", "Show / sanction", "Ear #", "Division / variety", "Award", "Points", "Running total", breed ? "Review" : "Status"], rows.map((r) => `<tr><td>${App.fmt(r.date)}</td><td>${esc(people.find((p) => p.id === r.personId)?.name || r.personId)}</td><td>${esc(r.show)}<br><small>${esc(r.sanctionNumber)} · ${esc(r.eventType)}</small></td><td class="mono">${esc(r.ear)}</td><td>${esc(r.division)} · ${esc(r.variety)}</td><td>${esc(r.award)}</td><td class="num">${r.points}</td><td class="num">${r.status === "Draft" ? "—" : r.runningTotal}</td><td${breed ? ` title="${esc(r.source)}"` : ""}>${r.status === "Draft" ? "Needs review (not included)" : esc(r.status)}${breed ? "<br>" + link("pointentry/" + r.id, "Edit") + notify(r) : ""}</td></tr>`).join("") || empty(9, "No points for these filters."), "point-rows")}
${breed ? "" : `<h2 class="section-title">Category totals</h2>${sheet(["Category", "Points"], totals)}`}`);
  }
  V.points = (category) => pointsPage(false, category);
  V.results = (category) => pointsPage(false, category);
  V.clubpoints = (category) => pointsPage(true, category);
  V.pointentry = (id) => {
    const existing = id && db().pointEntries.find((r) => r.id === id);
    if (id && !existing) return view("breed", "clubpoints", "Points", '<h1>Points record not found</h1>');
    const p = existing || Object.assign({ personId: db().households[0]?.people[0]?.id || "", category: "Sweepstakes", sanctionNumber: db().sanctions[0]?.number, variety: "Black", eventType: "Show", points: "", ear: "", award: "", source: "", rabbitCount: "", exhibitorCount: "" }, App.ui.pointPrefill);
    const select = (name, label, values) => `<label>${label}<select name="${name}">${options(values, p[name])}</select></label>`;
    const input = (name, label, type = "text") => `<label>${label}<input name="${name}" type="${type}" value="${esc(p[name])}" required ${type === "number" ? 'min="0" step="any"' : 'maxlength="300"'}></label>`;
    return view("breed", "clubpoints", "Score-sheet points", `<h1>${existing ? "Edit" : "Enter"} score-sheet points</h1><p class="demo-instruction">Enter awarded points for one rabbit and show.</p>
<form class="card points-form" data-id="${esc(id || "")}" onsubmit="event.preventDefault();App.actions.savePoints(this)"><div class="grid g3">
${select("personId", "Member", db().households.flatMap((h) => h.people.map((r) => [r.id, r.name + " / " + h.name])))}
${select("sanctionNumber", "Show sanction", db().sanctions.map((s) => [s, db().events.find((e) => e.id === s.eventId)]).filter(([, e]) => e.date <= App.today()).sort((a, b) => b[1].date.localeCompare(a[1].date)).map(([s, e]) => [s.number, `${App.fmt(e.date)} · ${e.club} · ${s.show} · ${s.number}`]))}
${select("category", "Category", B.POINT_CATEGORIES.map((c) => [c, c]))}${select("variety", "Variety", [["Black", "Black"], ["Blue", "Blue"]])}${select("eventType", "Event type", [["Show", "Show"], ["Nationals", "Nationals"], ["Convention", "Convention"]])}
${input("ear", "Ear #")}${input("award", "Placement / award")}${input("points", "Awarded points", "number")}${input("rabbitCount", "Rabbits in breed", "number")}${input("exhibitorCount", "Show exhibitors in breed", "number")}${input("source", "Report / score-sheet reference")}
</div><p class="demo-instruction">Membership must be current on the show date. Youth must be younger than 19.</p><div class="quick-actions"><button class="btn sm" type="submit">Save points</button>${link("clubpoints", "Back to points")}</div></form>`);
  };
  App.actions.savePoints = (form) => {
    try {
      const f = Object.fromEntries(new FormData(form));
      const h = db().households.find((r) => r.people.some((p) => p.id === f.personId));
      const s = db().sanctions.find((r) => r.number === f.sanctionNumber);
      if (!h || !s) throw new Error("Choose a member and an issued sanction.");
      const e = db().events.find((r) => r.id === s.eventId);
      const r = B.savePointEntry(db(), Object.assign(f, { householdId: h.id, date: e.date, division: s.type, status: "Reviewed",
        points: Number(f.points), rabbitCount: Number(f.rabbitCount), exhibitorCount: Number(f.exhibitorCount) }), form.dataset.id || undefined, App.today());
      App.audit("Points ledger saved", `${r.id} · ${r.category} · ${r.status}`);
      App.go("clubpoints/" + r.category);
      App.toast("Points saved");
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };

  const exampleNote = '<p class="pts-note">Your sanctions appear here as they are issued.</p>';
  const exampleSanctionHistory = [["Nov 14, 2026", "Front Range Rabbit Fanciers", "Front Range Fall Show", "Open", "TLDMA0041", "Nov 2, 2026", "Received; awaiting review"], ["Oct 24, 2026", "Foothills Rabbit Breeders", "Foothills Classic", "Youth", "TLDMA0033", "Oct 5, 2026", "Not received"], ["Oct 3, 2026", "Front Range Rabbit Fanciers", "Front Range Harvest Show", "Open", "TLDMA0021", "Sep 14, 2026", "Processed"]].map((r) => `<tr class="ex-row"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td class="mono">${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td></tr>`).join("");
  V.sanctionhistory = () => view("breed", "sanctionhistory", "Sanction history", `<h1>Sanction history</h1><p class="sub">Issued sanctions only, with their report history. ${link("sanctions", "Current requests and reports")}</p>${App.breedHostFilter()}${search("sanction-history", "Search issued sanctions")}${db().sanctions.length ? "" : exampleNote}${sheet(["Show date", "Host club", "Show", "Division", "Sanction #", "Issued", "Report"], db().sanctions.filter((s) => App.matchesBreedHost(db().events.find((e) => e.id === s.eventId))).sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).map((s) => {
    const e = db().events.find((r) => r.id === s.eventId);
    return `<tr><td data-sort-value="${esc(e.date)}">${App.fmt(e.date)}</td><td>${esc(e.club)}</td><td>${esc(s.show)}</td><td>${esc(s.type)}</td><td class="mono">${esc(s.number)}</td><td data-sort-value="${esc(s.issuedOn)}">${App.fmt(s.issuedOn)}</td><td>${esc(e.report === "processed" ? "Processed" : e.reportHandoffOverride?.status === "issue" ? "Handoff issue reported" : B.reportReceived(e) ? "Received; awaiting review" : "Not received")}</td></tr>`;
  }).join("") || (db().sanctions.length ? empty(7, "No issued sanctions.") : exampleSanctionHistory), "sanction-history", ["text", "text", "text", "text", "text", "text", "text"], "sanction-history")}`);

  V.showmembers = () => {
    const c = host();
    if (!c) return view("show", "showmembers", "Members", "<h1>No host clubs on file</h1>");
    return view("show", "showmembers", "Host club memberships", `<div class="row"><h1>Members</h1><button class="btn ghost" type="button" data-act="openMembershipReminder" data-scope="host">Email renewal reminder</button></div><p class="sub"><a href="#join/${esc(c.id)}" data-go="join/${esc(c.id)}">Join link to share</a></p><p class="demo-instruction">Only memberships to this host club. Breed-club rosters and dues are not shown. Members apply through this club's own join page.</p><p>${link("showapplications", `Review applications (${B.clubApplications(db(), c.id).filter((a) => a.status === "Pending review").length} pending)`)} · ${link("hostsettings", "Membership dues / voting link")}</p>${search("host-members", "Search this club's members")}${sheet(["Member", "Email", "Phone", "Division / role", "Good through", "Status"], c.members.map((m) => `<tr><td>${esc(m.name)}</td><td><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></td><td>${esc(m.phone || "-")}</td><td>${esc(m.division || m.role)}</td><td data-sort-value="${esc(m.expires || "")}">${App.fmt(m.expires)}</td><td>${m.expires < App.today() ? "Expired" : "Current"}</td></tr>`).join("") || empty(6, "No members for this club."), "host-members", ["text", "text", null, "text", "text", "text"])}`);
  };
  V.hostcontacts = (kind = "judges") => {
    const c = host();
    if (!c) return view("show", "hostcontacts", "Club contacts", "<h1>No host clubs on file</h1>");
    if (!["judges", "officers"].includes(kind)) kind = "judges";
    const title = kind === "judges" ? "Judges" : "Officers & directors";
    const edit = App.ui.hostContact?.clubId === c.id && App.ui.hostContact.kind === kind ? c[kind].find((r) => r.id === App.ui.hostContact.id) : null;
    const contact = edit || { name: "", email: "", phone: "", bio: "" };
    return view("show", "hostcontacts", title, `<h1>${title}</h1><div class="tabs">${link("hostcontacts/judges", "Judges")}${link("hostcontacts/officers", "Officers &amp; directors")}${link("judgehistory", "Judging dates")}</div>
<details class="card" ${edit ? "open" : ""}><summary>${edit ? "Edit contact" : "Add contact"}</summary><form data-kind="${kind}" data-id="${esc(edit?.id || "")}" onsubmit="event.preventDefault();App.actions.saveHostContact(this)"><div class="grid g3">${[["name", "Name", "text"], ["email", "Email", "email"], ["phone", "Phone (optional, 10 digits)", "tel"]].map(([name, label, type]) => `<label>${label}<input name="${name}" type="${type}" maxlength="200" ${name !== "phone" ? "required" : ""} value="${esc(contact[name])}"></label>`).join("")}</div><label>${kind === "judges" ? "Short biography" : "Office / director role"}<textarea name="bio" maxlength="1000" rows="2">${esc(contact.bio)}</textarea></label><button class="btn sm" type="submit">${edit ? "Save contact" : "Add contact"}</button></form></details>
${kind === "judges" ? '<p><button class="btn ghost sm" type="button" data-act="openJudgeEmail">Email all judges</button></p>' : ""}
${sheet(["Name", "Email", "Phone", kind === "judges" ? "Short bio" : "Office / role", kind === "judges" ? "Last judged here" : "Edit"], c[kind].map((r) => {
      const last = c.judgingHistory.filter((h) => h.judgeId === r.id && h.date <= App.today()).map((h) => h.date).sort().pop();
      return `<tr><td data-sort-value="${esc(r.name)}">${esc(r.name)}<br><a data-act="editHostContact" data-kind="${kind}" data-id="${esc(r.id)}">Edit</a></td><td data-sort-value="${esc(r.email)}"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${kind === "judges" ? `<br><small>${r.demoEmailVerified ? "Verification entry saved" : "Email not verified"}</small>${r.demoEmailVerified ? "" : `<br><button class="btn sm ghost" type="button" data-act="simulateJudgeVerification" data-id="${esc(r.id)}">Record verification</button>`}` : ""}</td><td data-sort-value="${esc(r.phone || "")}">${esc(r.phone || "-")}</td><td>${esc(r.bio)}</td><td data-sort-value="${esc(last || "")}">${kind === "judges" ? last ? App.fmt(last) : "Not recorded" : "-"}</td></tr>`;
    }).join("") || empty(5, "No contacts entered yet."), "", kind === "judges" ? ["text", "text", "text", "text", "text"] : null, "host-judges")}`);
  };
  App.actions.editHostContact = (el) => { App.ui.hostContact = { clubId: host().id, kind: el.dataset.kind, id: el.dataset.id }; App.render(); };
  App.actions.simulateJudgeVerification = (el) => {
    const judge = host()?.judges.find((j) => j.id === el.dataset.id);
    if (!judge) return App.toast("Judge not found for this host club.");
    try { B.contactEmail(judge.email); }
    catch (error) { return App.toast(error.message); }
    judge.demoEmailVerified = true;
    App.audit("Judge email verification simulated", `${host().id} · ${judge.id}`);
    App.toast("Verification entry saved.");
    App.render();
  };
  App.actions.saveHostContact = (form) => {
    try {
      const row = B.saveHostContact(db(), host().id, form.dataset.kind, Object.fromEntries(new FormData(form)), form.dataset.id || undefined);
      App.ui.hostContact = null;
      App.audit("Host contact saved", `${host().id} · ${row.id}`);
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  V.judgehistory = () => {
    const c = host();
    if (!c) return view("show", "hostcontacts", "Judging dates", "<h1>No host clubs on file</h1>");
    const range = Number(App.ui.judgeRange || 12);
    const cutoffIso = monthsBefore(App.today(), range);
    const history = c.judgingHistory.slice().sort((a, b) => b.date.localeCompare(a.date));
    const counts = c.judges.map((judge) => ({ judge, count: history.filter((r) => r.judgeId === judge.id && r.date >= cutoffIso && r.date <= App.today()).length }));
    const max = Math.max(1, ...counts.map((r) => r.count));
    return view("show", "hostcontacts", "Judging dates", `<h1>Judging dates</h1><p class="demo-instruction">Completed and scheduled assignments. Future dates do not count as last judged.</p><button class="btn ghost" type="button" data-act="openJudgeEmail">Email all judges</button><p>${link("hostcontacts/judges", "Judge contacts / last judged")}</p>
<div class="toolbar" aria-label="Judge history range">${[3, 6, 12].map((months) => `<button type="button" class="btn ${range === months ? "" : "ghost"} sm" onclick="App.ui.judgeRange=${months};App.render()">${months} months</button>`).join("")}</div>
<section class="judge-chart"><h2>Completed assignments in the selected ${range}-month snapshot</h2>${counts.map(({ judge, count }) => `<div class="judge-chart-row"><span>${esc(judge.name)}</span><div class="judge-chart-track"><div class="judge-chart-bar" style="width:${Math.round(count / max * 100)}%"></div></div><b>${count}</b></div>`).join("")}</section>
${sheet(["Date", "Judge", "Show", "Assignment"], history.map((r) => `<tr><td>${App.fmt(r.date)}</td><td>${esc(c.judges.find((j) => j.id === r.judgeId)?.name || "Judge")}</td><td>${esc(r.show)}</td><td>${r.date > App.today() ? "Scheduled" : "Completed"}</td></tr>`).join("") || empty(4, "No judging dates recorded."))}
<h2 class="section-title">Add a judging date</h2><form class="card" onsubmit="event.preventDefault();App.actions.addJudgingDate(this)"><div class="grid g3"><label>Judge<select name="judgeId" required>${options(c.judges.map((j) => [j.id, j.name]), "")}</select></label><label>Date<input name="date" type="date" required></label><label>Show<input name="show" required maxlength="200"></label></div><button class="btn sm" type="submit" ${!c.judges.length ? "disabled" : ""}>Save judging date</button></form>`);
  };
  App.actions.addJudgingDate = (form) => {
    try {
      const r = B.addJudgingDate(db(), host().id, Object.fromEntries(new FormData(form)));
      App.audit("Judging date saved", `${host().id} · ${r.date}`);
      App.render();
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  V.hostsettings = () => {
    const c = host();
    if (!c) return view("show", "showmembers", "Club settings", "<h1>No host clubs on file</h1>");
    return view("show", "showmembers", "Dues & voting", `<h1>Membership dues, entry fee &amp; voting</h1>${hostPicker()}<form class="card" onsubmit="event.preventDefault();App.actions.saveHostSettings(this)"><div class="grid g3">${["Individual", "Youth", "Family"].map((p) => `<label>${p} annual dues (USD)<input name="${p}" type="number" step="0.01" min="0" required value="${esc(c.dues?.[p] ?? "")}"></label>`).join("")}<label>Show entry fee per rabbit per show (USD)<input name="entryFee" type="number" step="0.01" min="0" value="${esc(c.entryFee ?? "")}"></label></div><label>Member ballot link (optional; HTTPS)<input name="votingUrl" type="url" maxlength="2000" value="${esc(c.votingUrl)}"></label><p class="demo-instruction">Use a voting provider that verifies each member's eligibility and protects ballot secrecy. A link is not a voting system.</p><h2 class="section-title">Payment options</h2>${App.payOptionFields(c, "hset")}<button class="btn sm" type="submit">Save this club's settings</button> <button class="btn sm" type="button" data-act="openBilling">Billing</button></form>`);
  };
  App.actions.saveHostSettings = (form) => {
    try {
      const f = Object.fromEntries(new FormData(form));
      for (const p of ["Individual", "Youth", "Family"]) f[p] = Number(f[p]);
      f.entryFee = f.entryFee === "" ? undefined : Number(f.entryFee);
      Object.assign(f, App.readPayOptions("hset"));
      B.saveHostSettings(db(), host().id, f);
      App.audit("Host settings saved", host().id);
      App.toast("Dues, entry fee and voting link saved for this host club.");
      App.go("showmembers");
    } catch (error) { App.reportError(error); App.toast(error.message); }
  };
  V.showhistory = () => {
    const c = host();
    if (!c) return view("show", "showhistory", "Show history", "<h1>No host clubs on file</h1>");
    const breedClubs = B.reportBreedClubs(db());
    const examples = App.sampleMode ? (db().hostHistoryExamples || []).filter((r) => r.club === c.name) : [];
    const dates = [...new Set([...db().showCatalog.filter((e) => e.club === c.name).map((e) => e.date), ...breedClubs.flatMap((b) => b.events.filter((e) => e.club === c.name).map((e) => e.date)), ...examples.map((r) => r.date)])].filter((date) => date <= App.today()).sort().reverse();
    const range = Number(App.ui.historyRange || 12);
    const rows = dates.map((date) => {
      const ids = new Set(db().showCatalog.filter((e) => e.club === c.name && e.date === date).map((e) => e.id));
      const registrations = db().registrations.filter((r) => r.showClubId === c.id && ids.has(r.catalogId));
      const entries = registrations.filter((r) => r.status !== "Withdrawn");
      const rabbits = new Set(entries.flatMap((r) => r.rabbits.map((rabbit) => [r.householdId, r.exhibitorId, rabbit.ear.toUpperCase()].join("|"))));
      const exhibitors = new Set(entries.map((r) => [r.householdId, r.exhibitorId].join("|")));
      const example = examples.find((r) => r.date === date);
      return {
        date,
        rabbits: example && !registrations.length ? example.rabbits : ids.size ? rabbits.size : null,
        exhibitors: example && !registrations.length ? example.exhibitors : ids.size ? exhibitors.size : null,
        registrations: example && !registrations.length ? example.registrations : ids.size ? entries.length : null,
      };
    });
    const chartRows = rows.filter((r) => r.date >= monthsBefore(App.today(), range));
    const max = (key) => Math.max(1, ...chartRows.map((r) => r[key] ?? 0));
    const chart = (title, key, color) => `<section class="history-chart"><h2>${title}</h2>${chartRows.map((r) => `<div class="history-chart-row"><span>${App.fmt(r.date)}</span><div class="history-chart-track">${r[key] === null ? "" : `<div class="history-chart-bar" style="width:${Math.round(r[key] / max(key) * 100)}%;background:${color}"></div>`}</div><b>${r[key] ?? "Not recorded"}</b></div>`).join("") || "<p>No shows in this period.</p>"}</section>`;
    return view("show", "showhistory", "Show history", `<h1>Show history &amp; entry totals</h1><p class="demo-instruction">Registration totals, not attendance counts. Withdrawn registrations are excluded; the same rabbit or exhibitor is counted once per event date.${examples.length ? " Historical example totals are shown where no registrations are recorded." : ""}</p>
<div class="toolbar" aria-label="Show history snapshot">${[3, 6, 12].map((months) => `<button type="button" class="btn ${range === months ? "" : "ghost"} sm" onclick="App.ui.historyRange=${months};App.render()">${months} months</button>`).join("")}</div>
<div class="history-charts">${chart("Rabbits registered", "rabbits", "var(--brand)")}${chart("Exhibitors registered", "exhibitors", "#7a5a35")}${chart("Registrations", "registrations", "#66758a")}</div>
<p class="demo-instruction">Registration totals are for the entire show date, not individual BreedClubs.</p>
${sheet(["Date", "BreedClub", "Rabbits registered", "Exhibitors registered", "Registrations", "Report"], (examples.length ? rows.slice(0, 5) : rows).flatMap((row) => {
      const reports = breedClubs.flatMap((b) => b.events.filter((e) => e.club === c.name && e.date === row.date).map((e) => ({ abbr: b.abbr, status: e.report === "processed" ? "Processed" : e.reportHandoffOverride?.status === "issue" ? "Handoff issue reported" : e.reportHandoffOverride?.status === "received" ? "Received" : e.reportDelivery ? "Handoff entry saved" : "Not received" })));
      const example = examples.find((r) => r.date === row.date);
      const reportRows = reports.length ? reports : example?.reports ? [{ abbr: example.reports.split(":")[0], status: example.reports.split(":").slice(1).join(":").trim() + " (example)" }] : [{ abbr: "No BreedClub report", status: "No handoff record" }];
      return reportRows.map((report) => `<tr><td data-sort-value="${esc(row.date)}">${App.fmt(row.date)}</td><td>${esc(report.abbr)}</td>${[row.rabbits, row.exhibitors, row.registrations].map((total) => `<td class="num" data-sort-value="${esc(total ?? "")}">${total ?? "Not recorded"}</td>`).join("")}<td>${esc(report.status)}</td></tr>`);
    }).join("") || empty(6, "No shows published yet."), "", ["text", "text", "number", "number", "number", "text"], "show-history-totals")}
<p>${link("showentries", "Review this club's entries")}</p>`);
  };
})();
