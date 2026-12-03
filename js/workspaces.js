/* Connected demo workspaces. No authentication or email delivery.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const showView = (area, html, title) => ({ workspace: "show", admin: false, area, html, title });
  const currentClub = () => db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
  const clubPicker = () => `<div class="toolbar"><label for="show-club">Host club</label><select id="show-club" onchange="App.ui.showClubId=this.value;App.ui.publish=null;App.render()">${db().showClubs.map((c) => `<option value="${c.id}" ${c.id === currentClub().id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><small class="demo-instruction">Fictional rosters; not verified ARBA charter records.</small></div>`;

  V.welcome = () => {
    const d = db(), t = B.TODAY, rows = B.pointsLedger(d, { year: String(d.club.pointsYear) });
    const exhibitors = new Set(rows.map((r) => r.personId)).size, shows = new Set(rows.map((r) => r.sanctionNumber)).size;
    const waiting = d.events.filter((e) => e.status === "sanctioned" && e.date < t && e.report !== "processed").length;
    const snapshot = exhibitors ? `<a class="snapshot" href="#standings" data-go="standings"><span><b>${exhibitors}</b> exhibitors ranked</span><span><b>${shows}</b> shows reported</span><span><b>${waiting}</b> reports waiting</span><span class="go">See live standings →</span></a>` : "";
    return { workspace: "entry", title: "Choose your workspace", html: `
<h1>Choose your workspace</h1>
<p class="sub">Standings, entries, sanctions and payments. Enter it once.</p>
<div class="workspace-cards">
 <a class="card workspace-card show" href="#signin/show" data-go="signin/show"><span class="workspace-role">Host club secretary</span><h2>HostClubHub</h2><p>Shows, rabbit entries, sanctions and your club roster.</p><b>Sign in →</b></a>
 <a class="card workspace-card breed" href="#signin/breed" data-go="signin/breed"><span class="workspace-role">Breed-club secretary</span><h2>BreedClubHub</h2><p>Memberships, payments, breed sanctions and reports.</p><b>Sign in →</b></a>
 <a class="card workspace-card member" href="#signin/member" data-go="signin/member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><p>Your membership, show entries, renewals and results.</p><b>Sign in →</b></a>
</div>
${snapshot}
<div class="welcome-tools"><a href="presentation/index.html">Slideshow</a><a href="?sample=1#welcome">Sample data</a></div>
<p class="demo-instruction">Pick the workspace that matches your role. Use sample or fictional details only. Workspaces are previews, not secure logins. No payments or automatic emails are sent. Product names are provisional.</p>` };
  };

  V.pricing = () => {
    const p = B.SERVICE_PRICING;
    return { workspace: "entry", title: "Service pricing", html: `
<h1>Simple pricing for your club</h1><p class="sub">Production launch planned in about ${p.launchInMonths} months. Sign up now to lock in introductory pricing.</p>
<div class="workspace-cards pricing-cards">
 <article class="card workspace-card show"><span class="workspace-role">Host club</span><h2>HostClubHub</h2><div class="price">$${p.showEvent}<small>per hosted event</small></div><p><b>Sign up now and keep this price for ${p.showIntroYears} years.</b><br>Then $${p.showStandardEvent} per hosted event.</p><p>One event fee covers its Open, Youth and specialty shows.</p><p>Manage shows, review rabbit entries, find sanctions and organize reports.</p></article>
 <article class="card workspace-card breed"><span class="workspace-role">National breed club</span><h2>BreedClubHub</h2><div class="price">${p.breedPercent}%<small>of paid dues &amp; sanction fees processed</small></div><p><b>Sign up now and keep this rate for ${p.breedIntroYears} year.</b><br>Then ${p.breedStandardPercent}% of paid dues and sanction fees processed.</p><p>Manage memberships, payment records, sanctions and report review.</p><p>No processing fee on unpaid applications or free sanctions.</p></article>
 <article class="card workspace-card member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><div class="price">Free<small>for members and exhibitors</small></div><p>Your memberships, renewals, show registrations, rabbits and results in one place.</p><p>No member app subscription. Club dues, sanction fees and show entry fees are separate.</p></article>
</div>
<p class="sub" style="margin-top:16px">Introductory periods begin at production launch. Prices in ${esc(p.currency)}. Club fees and payment-provider charges are separate.</p>
<p class="sub" style="font-size:13px">Preview only. No sign-ups or payments are processed here.</p>` };
  };

  V.showadmin = () => {
    const c = currentClub();
    if (!c) return showView("showadmin", "<h1>No host clubs on file</h1>", "My shows");
    const events = db().events.filter((e) => e.club === c.name).sort((a, b) => a.date.localeCompare(b.date));
    const published = db().showCatalog.filter((e) => e.club === c.name);
    return showView("showadmin", `<h1>${esc(c.name)}</h1><p class="sub">Show operations · ${esc(c.secretary)} · <a href="mailto:${esc(c.email)}">Email secretary</a></p>${clubPicker()}
<div class="demo-instruction">Publish ARBA numbers for each show. Breed sanction numbers appear after approval.</div>
<p class="showadmin-links"><a href="mailto:${esc(db().club.secretary.email)}">Email ${esc(db().club.abbr)} breed-club secretary</a> · <a href="#showhistory" data-go="showhistory">Show history / entry totals</a></p>
<div class="row section-heading"><h2>Breed sanctions &amp; report handoff</h2><a class="btn sm ghost" data-go="showpublish">+ Publish a show</a></div>
<div class="card scroll sheet" tabindex="0" aria-label="Sanctions"><table><thead><tr><th>Date / location</th><th>Show</th><th>Division</th><th>ARBA #</th><th>Breed sanction #</th><th>Breed club</th><th>Report handoff</th></tr></thead><tbody>
${events.flatMap((e) => {
      const sanctions = db().sanctions.filter((s) => s.eventId === e.id);
      const eligible = e.status === "sanctioned" && e.paid && sanctions.length && e.date <= App.today();
      return e.shows.map((s, i) => {
        const issued = sanctions.find((n) => n.arba === s.arba);
        return `<tr><td>${App.fmt(e.date)}<br><small>${esc(e.city)}, ${esc(e.state)}</small></td><td>${esc(s.name)}</td><td>${esc(s.type)}</td><td class="mono">${esc(s.arba)}</td><td class="mono">${issued ? esc(issued.number) : "Pending approval"}</td><td>${esc(db().club.abbr)}</td>
<td>${e.report === "processed" ? "Processed by breed club" : e.reportDelivery ? `Handoff recorded<br><small>${esc(e.reportDelivery.filename)} · ${App.fmtShort(e.reportDelivery.on)}<br>Awaiting review</small>` : eligible ? i === 0 ? `<label class="report-file">Choose report<input id="report-${e.id}" type="file" accept=".pdf,.csv,.xlsx,.xls,.txt" aria-label="Report for ${esc(e.club)} ${e.date}"></label><button class="btn sm" data-act="handoffReport" data-id="${e.id}">Send to ${esc(db().club.abbr)}</button>` : "Send report from first show" : `<small>${e.date > App.today() ? "After the show" : "Awaiting issued sanction"}</small>`}</td></tr>`;
      });
    }).join("") || '<tr><td colspan="7">No breed-sanction requests for this host club yet.</td></tr>'}
</tbody></table></div>
<p class="demo-instruction">The handoff records the filename only; report files are not sent or stored.</p>
<div class="row section-heading"><h2>Published shows available to members</h2><a href="#showentries" data-go="showentries">Review exhibitor entries (${db().registrations.filter((r) => r.showClubId === c.id && r.status === "Pending review").length} pending)</a></div>
<div class="card scroll sheet"><table><thead><tr><th>Date</th><th>Location</th><th>Shows / ARBA numbers</th><th>Rabbit entries</th><th>Action</th></tr></thead><tbody>${published.map((e) => `<tr><td>${App.fmt(e.date)}</td><td>${esc(e.city)}, ${esc(e.state)}</td><td>${e.shows.map((s) => `${esc(s.name)} · <span class="mono">${esc(s.arba)}</span>`).join("<br>")}</td><td>${e.entriesOpen && e.date >= App.today() ? "Open" : "Closed"}</td><td><button class="btn sm ghost" data-act="toggleShowEntries" data-id="${esc(e.id)}">${e.entriesOpen ? "Close entries" : "Open entries"}</button></td></tr>`).join("") || '<tr><td colspan="5">No shows published yet.</td></tr>'}</tbody></table></div>`, "My shows");
  };
  App.actions.handoffReport = (el) => {
    const c = currentClub(), file = App.$("#report-" + el.dataset.id).files[0];
    try {
      const delivery = B.handoffReport(db(), el.dataset.id, c.id, file ? { name: file.name, size: file.size } : null, App.today());
      App.audit("Show report handed off", `${c.name} → ${delivery.toClub} · ${delivery.filename} · no file uploaded or email sent`);
      App.toast("Handoff saved. BreedClubHub can now review it; no email sent.");
      App.render();
    } catch (e) {
      App.toast(e.message);
    }
  };

  V.showworkflow = () => showView("showworkflow", `<h1>One show. One set of records.</h1>
<p class="sub">The eventual goal: who entered, what won, which breeds were sanctioned, who received the reports, and what still needs attention?</p>
<div class="card scroll sheet"><table><thead><tr><th>Question</th><th>Simple shared workflow</th><th>Available here</th></tr></thead><tbody>
<tr><td>Which show and sanctions?</td><td>Publish ARBA numbers once; member selects the show; breed secretary confirms payment and adds the prefix.</td><td><a data-go="showadmin">Available</a></td></tr>
<tr><td>Who entered and paid?</td><td>MemberClubHub submits rabbits to participating shows; the host club secretary reviews the same entry record. Club membership and sanctions remain separate.</td><td><a href="#showentries" data-go="showentries">Entries</a> · payment and check-in not built</td></tr>
<tr><td>What won?</td><td>Record classes, counts, placings, ear numbers and awards once; produce reports from those results.</td><td>Later phase · no judging or report parser yet</td></tr>
<tr><td>Who needs the report?</td><td>Generate exhibitor reports and breed-specific club reports from the same results, using the issued sanctions to identify club recipients.</td><td>Handoff details only · no files sent</td></tr>
<tr><td>What still needs attention?</td><td>Track pending sanctions, unpaid fees, missing reports and received reports awaiting review separately.</td><td><a data-go="showadmin">Show status</a> / <a data-go="sanctions">breed review</a></td></tr>
<tr><td>Which points count?</td><td>Breed club checks membership eligibility and applies its approved rules after reviewing the results.</td><td>Sample points only · RRCA formula unverified</td></tr>
</tbody></table></div>
<div class="note" style="margin-top:12px">Keep using your existing show software while we test. The next useful input is an authorized sample exhibitor report and breed-club report, with private details removed. We can then confirm the required output fields before building an importer. No ShowPro connection or compatibility is claimed.</div>
<p class="sub" style="margin-top:12px">Research: <a href="https://www.showprogram.com/" target="_blank" rel="noopener">ShowPro publisher</a> and <a href="https://www.kwcages.com/showpro-rabbit-show-program.html" target="_blank" rel="noopener">published ShowPro III features</a>. This is our own workflow design, not copied software.</p>`, "Show workflow");

  V.showpublish = () => {
    const c = currentClub();
    if (!c) return showView("showpublish", "<h1>No host clubs on file</h1>", "Publish a show");
    const p = App.ui.publish || (App.ui.publish = { date: "", city: "", state: "", shows: [{ name: "Open A", type: "Open", arba: "" }], err: "" });
    return showView("showpublish", `<h1>Publish a show</h1><p class="sub">Enter the ARBA-assigned numbers; this app does not issue ARBA sanctions.</p>${clubPicker()}
${p.err ? `<div class="err" role="alert">${esc(p.err)}</div>` : ""}
<form id="publish-form" onsubmit="event.preventDefault();App.actions.publishShow()"><div class="stepper" id="publish-steps">
${App.stepOpen(0, "When and where", p.city ? `${esc(p.city)}, ${esc(p.state)}` : "")}
<div class="grid renewal-grid"><div><label for="publish-date">Date</label><input id="publish-date" required type="date" min="${App.today()}" value="${esc(p.date)}" oninput="App.ui.publish.date=this.value"></div><div><label for="publish-city">City</label><input id="publish-city" required value="${esc(p.city)}" oninput="App.ui.publish.city=this.value"></div><div><label for="publish-state">State</label><input id="publish-state" required maxlength="2" value="${esc(p.state)}" oninput="App.ui.publish.state=this.value.toUpperCase()"></div></div>
${App.stepClose()}
${App.stepOpen(1, "Shows and ARBA numbers", `${p.shows.length} show${p.shows.length === 1 ? "" : "s"}`)}
${p.shows.map((s, i) => `<div class="published-show-row"><input required aria-label="Show ${i + 1} name" value="${esc(s.name)}" oninput="App.ui.publish.shows[${i}].name=this.value"><select aria-label="Show ${i + 1} division" onchange="App.ui.publish.shows[${i}].type=this.value">${["Open", "Youth"].map((t) => `<option ${s.type === t ? "selected" : ""}>${t}</option>`).join("")}</select><input required aria-label="Show ${i + 1} ARBA number" placeholder="ARBA number" value="${esc(s.arba)}" oninput="App.ui.publish.shows[${i}].arba=this.value.toUpperCase().replace(/\\s/g,'')">${p.shows.length > 1 ? `<button type="button" class="remove-person" aria-label="Remove show ${i + 1}" onclick="App.ui.publish.shows.splice(${i},1);App.render()">×</button>` : "<span></span>"}</div>`).join("")}
<div class="row" style="margin-top:12px"><button type="button" class="btn sm ghost" onclick="App.ui.publish.shows.push({name:'',type:'Open',arba:''});App.render()">+ Add show</button><button type="submit" class="btn">Publish show</button></div>${App.stepClose(true)}</div></form>`, "Publish a show");
  };
  App.actions.publishShow = () => {
    const p = App.ui.publish, c = currentClub();
    if (!App.guardSteps("publish-steps")) return;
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
    App.audit("Show published", `${c.name} · ${event.date} · ${numbers.join(", ")}`);
    App.ui.publish = null;
    delete App.ui.steps["publish-steps"];
    App.toast("Published locally. Members can now find these ARBA numbers.");
    App.go("showadmin");
  };
})();
