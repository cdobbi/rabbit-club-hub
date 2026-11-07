/* Connected demo workspaces. No authentication or email delivery.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const showView = (area, html, title) => ({ workspace: "show", admin: false, area, html, title });
  const currentClub = () => db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
  const clubPicker = () => `<div class="toolbar"><label for="show-club">Demo area club</label><select id="show-club" onchange="App.ui.showClubId=this.value;App.ui.publish=null;App.render()">${db().showClubs.map((c) => `<option value="${c.id}" ${c.id === currentClub().id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><small>Fictional rosters; not verified ARBA charter records.</small></div>`;

  V.welcome = () => ({ workspace: "entry", title: "Choose your workspace", html: `
<h1>One app. The right workspace for you.</h1>
<p class="sub">Shows, breed sanctions and memberships stay connected. Choose where you work.</p>
<div class="workspace-cards">
 <a class="card workspace-card show" href="#showadmin" data-go="showadmin"><span class="workspace-role">Area all-breed club</span><h2>ShowClubHub</h2><p>Show operations and a separate club secretary desk.</p><ul><li>Publish shows and ARBA numbers once</li><li>See issued sanctions and hand off reports</li><li>Find your own show-club members</li><li>Log club inquiries and share meeting minutes</li></ul><b>Open show-club workspace →</b></a>
 <a class="card workspace-card breed" href="#admin" data-go="admin"><span class="workspace-role">National breed club</span><h2>BreedClubHub</h2><p>For the breed-club administrator or secretary.</p><ul><li>Manage your club's memberships</li><li>Confirm payments and issue sanctions</li><li>Review reports and follow up</li><li>Log inquiries, share minutes and export records</li></ul><b>Open breed-club workspace →</b></a>
 <a class="card workspace-card member" href="#me" data-go="me"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><p>For members, families and exhibitors.</p><ul><li>Find memberships and renewal details</li><li>Enter rabbits at participating shows (demo)</li><li>Request breed sanctions separately</li><li>Find breeders, results and club information</li></ul><b>Open member workspace →</b></a>
</div>
<div class="note" style="margin-top:16px">These are demo workspaces, not secure logins. Switching workspaces demonstrates the workflow; it does not grant real access. No email or payment is sent. Product names are provisional, not trademark-cleared.</div>` });

  V.pricing = () => {
    const p = B.SERVICE_PRICING;
    const examples = [
      ["Open breed sanction", db().club.fees.open],
      ["New domestic Family membership · 1 year", B.membershipFee("Family", 1, "new", "Domestic")],
      ["Domestic Individual renewal · 1 year", B.membershipFee("Individual", 1, "renew", "Domestic")],
      ["Youth sanction included free with Open", 0],
    ];
    return { workspace: "entry", title: "Service pricing", html: `
<h1>Simple service pricing</h1><p class="sub">${esc(p.status)} · ${esc(p.currency)} · no charges during this local demo. No payment links.</p>
<div class="workspace-cards pricing-cards">
 <article class="card workspace-card show"><span class="workspace-role">Area show club</span><h2>ShowClubHub</h2><div class="price">$${p.showEvent}<small>per hosted event/date</small></div><p>One fee for the event, including its Open, Youth and specialty shows—not per exhibitor or individual ARBA number.</p><p>Show setup, shared sanctions, area-club roster and report-handoff workflow.</p><small>Full entries, judging and report generation are a later phase, not available today. Club memberships/minutes, treasury and director tasks are distinct roles; software supports their records, not their physical work or authority.</small></article>
 <article class="card workspace-card breed"><span class="workspace-role">National breed club</span><h2>BreedClubHub</h2><div class="price">${p.breedPercent}%<small>of paid dues &amp; sanction fees processed</small></div><p>The breed club pays the application service fee. Members and requesters are not charged an extra app fee.</p><p>Memberships, payment records, sanction approvals and report review.</p><small>No fee on free sanctions or unpaid applications. Based on the published 1- or 3-year dues actually paid—not a separate fee per person.</small></article>
 <article class="card workspace-card member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><div class="price">Free<small>no member app-service charge</small></div><p>Account, membership status, renewal, sanction requests, breeder directory and results access.</p><p>Club membership dues, sanction fees and show entry fees still apply separately.</p><small>ShowClubHub's event fee and BreedClubHub's processing fee cover different services; there is no additional member app subscription.</small></article>
</div>
<div class="grid g11 pricing-details" style="margin-top:16px">
 <div class="card scroll sheet"><h2>Breed-club fee examples</h2><table><thead><tr><th>Processed item</th><th>Club fee paid</th><th>App service</th><th>Club retains*</th></tr></thead><tbody>${examples.map(([label, amount]) => `<tr><td>${esc(label)}</td><td>${App.money(amount)}</td><td>${App.money(B.breedServiceFee(amount))}</td><td>${App.money(amount - B.breedServiceFee(amount))}</td></tr>`).join("")}</tbody></table><p class="sub" style="font-size:12px;margin:8px 0 0">*Before any payment-provider costs or other club expenses. Illustration only; no funds are deducted by this demo.</p></div>
 <div class="card"><h2>What changes—and what doesn't</h2><p>On a $12 sanction, the proposed app fee is $1.20 instead of $3 under the 25% arrangement you described. That is 60% less than that reference share—not a claim that every club uses 25%.</p><p>The application creator's fee is not a payment to the secretary. Clubs decide human-secretary compensation separately; software does not replace judging, event work or responsibility for reviewing reports.</p><p class="sub" style="font-size:13px">The reported $150–$250 show-secretary amount is unverified. Public research did not establish a rabbit-show standard, so it is not used as a wage benchmark or promised saving.</p><a href="#join" data-go="join">See RRCA membership dues</a> · <a href="#host" data-go="host">See RRCA sanction fees</a></div>
</div>
<p class="sub" style="margin-top:12px">Proposal only. Billing, payment links, refund handling and payouts are not implemented. Any existing secretary compensation agreement must be handled by the club, not silently redirected by the app.</p>` };
  };

  V.showadmin = () => {
    const c = currentClub();
    if (!c) return showView("showadmin", "<h1>No show clubs on file</h1>", "My shows");
    const events = db().events.filter((e) => e.club === c.name).sort((a, b) => a.date.localeCompare(b.date));
    const published = db().showCatalog.filter((e) => e.club === c.name);
    return showView("showadmin", `<h1>${esc(c.name)}</h1><p class="sub">Show operations · ${esc(c.secretary)} · <a href="#showsecretary" data-go="showsecretary">Club secretary desk: inquiries &amp; minutes</a> · <a href="mailto:${esc(c.email)}">Email secretary</a></p>${clubPicker()}
<div class="note">Publish the ARBA numbers once. Members select the show; the breed secretary confirms payment and adds the breed prefix. You see the issued numbers here—no extra copying back through the exhibitor.</div>
<div class="row section-heading"><h2>Breed sanctions &amp; report handoff</h2><a class="btn sm ghost" data-go="showpublish">+ Publish a show</a></div>
<div class="card scroll sheet"><table><thead><tr><th>Show</th><th>ARBA # → breed #</th><th>Breed club / payment</th><th>Report handoff</th></tr></thead><tbody>
${events.map((e) => {
      const sanctions = db().sanctions.filter((s) => s.eventId === e.id);
      const eligible = e.status === "sanctioned" && e.paid && sanctions.length && e.date <= App.today();
      return `<tr><td><b>${App.fmt(e.date)}</b><br>${esc(e.city)}, ${esc(e.state)}<br><small>Requested by ${esc(e.requestedBy)}</small></td>
<td>${e.shows.map((s) => { const issued = sanctions.find((n) => n.arba === s.arba); return `<div><small>${esc(s.name)} · ${esc(s.type)}</small><br><span class="mono">${esc(s.arba)} → ${issued ? esc(issued.number) : "Awaiting approval"}</span></div>`; }).join("")}</td>
<td><b>${esc(db().club.abbr)} · Rhinelander</b><br><span class="chip ${e.paid ? "ok" : "warn"}">${e.paid ? "Paid" : "Payment pending"}</span><br><small>${e.status === "sanctioned" ? "Issued by breed club" : "Breed approval pending"}</small></td>
<td>${e.report === "processed" ? '<span class="chip ok">Processed by breed club</span>' : e.reportDelivery ? `<span class="chip info">Demo handoff recorded</span><br><small>${esc(e.reportDelivery.filename)} · ${App.fmtShort(e.reportDelivery.on)}<br>Awaiting breed-club processing</small>` : eligible ? `<label class="report-file">Choose report<input id="report-${e.id}" type="file" accept=".pdf,.csv,.xlsx,.xls,.txt" aria-label="Report for ${esc(e.club)} ${e.date}"></label><button class="btn sm" data-act="handoffReport" data-id="${e.id}">Send report to ${esc(db().club.abbr)} (demo)</button>` : `<small>${e.date > App.today() ? "After the show" : "Paid, issued sanction required"}</small>`}</td></tr>`;
    }).join("") || '<tr><td colspan="4">No breed-sanction requests for this area club yet.</td></tr>'}
</tbody></table></div>
<p class="sub" style="margin-top:8px;font-size:13px">Only this demo's connected breed club (RRCA) is shown. The send button records a handoff and filename in the shared record; file contents are not uploaded, stored or emailed. It does not calculate points.</p>
<div class="row section-heading"><h2>Published shows available to members</h2><a href="#showentries" data-go="showentries">Review exhibitor entries (${db().registrations.filter((r) => r.showClubId === c.id && r.status === "Pending review").length} pending)</a></div>
<div class="tile-grid">${published.map((e) => `<article class="card tile"><span class="chip">${App.fmt(e.date)}</span><h2>${esc(e.city)}, ${esc(e.state)}</h2>${e.shows.map((s) => `<p>${esc(s.name)} · <span class="mono">${esc(s.arba)}</span></p>`).join("")}<small>Find this show in MemberClubHub's sanction search.</small><p>Rabbit entries: ${e.entriesOpen && e.date >= App.today() ? "Open (demo)" : "Closed"}</p><button class="btn sm ghost" data-act="toggleShowEntries" data-id="${esc(e.id)}">${e.entriesOpen ? "Close demo entries" : "Open demo entries"}</button></article>`).join("") || '<p class="sub">No shows published yet.</p>'}</div>`, "My shows");
  };
  App.actions.handoffReport = (el) => {
    const c = currentClub(), file = App.$("#report-" + el.dataset.id).files[0];
    try {
      const delivery = B.handoffReport(db(), el.dataset.id, c.id, file ? { name: file.name, size: file.size } : null, App.today());
      App.audit("Demo show report handed off", `${c.name} → ${delivery.toClub} · ${delivery.filename} · no file uploaded or email sent`);
      App.toast("Demo handoff saved. BreedClubHub can now review it; no email sent.");
      App.render();
    } catch (e) {
      App.toast(e.message);
    }
  };
  V.showmembers = () => {
    const c = currentClub();
    if (!c) return showView("showmembers", "<h1>No show clubs on file</h1>", "Club members");
    return showView("showmembers", `<h1>${esc(c.name)} members</h1><p class="sub">This area club's roster only—not RRCA's breed-club membership list.</p>${clubPicker()}
<div class="toolbar"><input aria-label="Search show-club members" placeholder="Search name, email or role…" oninput="App.filterRows('#show-member-rows',this.value)"></div>
<div class="card scroll sheet"><table><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Expires</th></tr></thead><tbody id="show-member-rows">${c.members.map((m) => `<tr><td>${esc(m.name)}</td><td><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></td><td>${esc(m.role)}</td><td>${App.fmt(m.expires)}</td></tr>`).join("") || '<tr><td colspan="4">No members on file for this club.</td></tr>'}</tbody></table></div>
<p class="sub" style="margin-top:8px">Fictional sample roster. Import, membership editing and real access permissions for show clubs are not implemented.</p>`, "Club members");
  };

  V.showworkflow = () => showView("showworkflow", `<h1>One show. One set of records.</h1>
<p class="sub">The eventual goal: who entered, what won, which breeds were sanctioned, who received the reports, and what still needs attention?</p>
<div class="card scroll sheet"><table><thead><tr><th>Question</th><th>Simple shared workflow</th><th>Available here</th></tr></thead><tbody>
<tr><td>Which show and sanctions?</td><td>Publish ARBA numbers once; member selects the show; breed secretary confirms payment and adds the prefix.</td><td><a data-go="showadmin">Working demo</a></td></tr>
<tr><td>Who entered and paid?</td><td>MemberClubHub submits rabbits to participating shows; the area secretary reviews the same entry record. Club membership and sanctions remain separate.</td><td><a href="#showentries" data-go="showentries">Local registration / review demo</a> · payment and check-in not built</td></tr>
<tr><td>What won?</td><td>Record classes, counts, placings, ear numbers and awards once; produce reports from those results.</td><td>Later phase · no judging or report parser yet</td></tr>
<tr><td>Who needs the report?</td><td>Generate exhibitor reports and breed-specific club reports from the same results, using the issued sanctions to identify club recipients.</td><td>Handoff metadata demo only · no files sent</td></tr>
<tr><td>What still needs attention?</td><td>Track pending sanctions, unpaid fees, missing reports and received reports awaiting review separately.</td><td><a data-go="showadmin">Show status</a> / <a data-go="sanctions">breed review</a></td></tr>
<tr><td>Which points count?</td><td>Breed club checks membership eligibility and applies its approved rules after reviewing the results.</td><td>Sample points only · RRCA formula unverified</td></tr>
</tbody></table></div>
<div class="note" style="margin-top:12px">Keep using your existing show software while we test. The next useful input is an authorized sample exhibitor report and breed-club report, with private details removed. We can then confirm the required output fields before building an importer. No ShowPro connection or compatibility is claimed.</div>
<p class="sub" style="margin-top:12px">Research: <a href="https://www.showprogram.com/" target="_blank" rel="noopener">ShowPro publisher</a> and <a href="https://www.kwcages.com/showpro-rabbit-show-program.html" target="_blank" rel="noopener">published ShowPro III features</a>. This is our own workflow design, not copied software.</p>`, "Show workflow");

  V.showpublish = () => {
    const c = currentClub();
    if (!c) return showView("showpublish", "<h1>No show clubs on file</h1>", "Publish a show");
    const p = App.ui.publish || (App.ui.publish = { date: "", city: "", state: "", shows: [{ name: "Open A", type: "Open", arba: "" }], err: "" });
    return showView("showpublish", `<h1>Publish a show</h1><p class="sub">Enter the ARBA-assigned numbers; this app does not issue ARBA sanctions.</p>${clubPicker()}
${p.err ? `<div class="err" role="alert">${esc(p.err)}</div>` : ""}
<form id="publish-form" onsubmit="event.preventDefault();App.actions.publishShow()"><div class="card">
<div class="grid renewal-grid"><div><label for="publish-date">Date</label><input id="publish-date" required type="date" min="${App.today()}" value="${esc(p.date)}" oninput="App.ui.publish.date=this.value"></div><div><label for="publish-city">City</label><input id="publish-city" required value="${esc(p.city)}" oninput="App.ui.publish.city=this.value"></div><div><label for="publish-state">State</label><input id="publish-state" required maxlength="2" value="${esc(p.state)}" oninput="App.ui.publish.state=this.value.toUpperCase()"></div></div>
<h2 style="margin-top:14px">Shows and ARBA numbers</h2>
${p.shows.map((s, i) => `<div class="published-show-row"><input required aria-label="Show ${i + 1} name" value="${esc(s.name)}" oninput="App.ui.publish.shows[${i}].name=this.value"><select aria-label="Show ${i + 1} division" onchange="App.ui.publish.shows[${i}].type=this.value">${["Open", "Youth"].map((t) => `<option ${s.type === t ? "selected" : ""}>${t}</option>`).join("")}</select><input required aria-label="Show ${i + 1} ARBA number" placeholder="ARBA number" value="${esc(s.arba)}" oninput="App.ui.publish.shows[${i}].arba=this.value.toUpperCase().replace(/\\s/g,'')">${p.shows.length > 1 ? `<button type="button" class="remove-person" aria-label="Remove show ${i + 1}" onclick="App.ui.publish.shows.splice(${i},1);App.render()">×</button>` : "<span></span>"}</div>`).join("")}
<div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" onclick="App.ui.publish.shows.push({name:'',type:'Open',arba:''});App.render()">+ Add show</button><button type="submit" class="btn">Publish to demo directory</button></div></div></form>`, "Publish a show");
  };
  App.actions.publishShow = () => {
    const p = App.ui.publish, c = currentClub();
    if (!App.$("#publish-form").reportValidity()) return;
    const numbers = p.shows.map((s) => s.arba.trim().toUpperCase());
    const used = [...db().showCatalog, ...db().events].flatMap((e) => e.shows.map((s) => s.arba));
    if (p.date < App.today() || !p.city.trim() || !/^[A-Z]{2}$/.test(p.state) || p.shows.some((s) => !s.name.trim() || !["Open", "Youth"].includes(s.type)) || numbers.some((n) => !/^[A-Z]{3}\d{4}$/.test(n))) {
      p.err = "Enter a current/future date, city, two-letter state, show names and ARBA numbers like ZOA0601.";
      return App.render();
    }
    if (new Set(numbers).size !== numbers.length || numbers.some((n) => used.includes(n))) {
      p.err = "Each ARBA number must be unique and not already published or requested.";
      return App.render();
    }
    const event = { id: B.nextId(db(), "CAT"), club: c.name, showClubId: c.id, entriesOpen: false, secretary: c.secretary, secEmail: c.email, date: p.date, city: p.city.trim(), state: p.state, shows: p.shows.map((s, i) => ({ name: s.name.trim(), type: s.type, arba: numbers[i] })) };
    db().showCatalog.push(event);
    App.audit("Demo show published", `${c.name} · ${event.date} · ${numbers.join(", ")}`);
    App.ui.publish = null;
    App.toast("Published locally. Members can now find these ARBA numbers.");
    App.go("showadmin");
  };
})();
