/* Connected demo workspaces. No authentication or email delivery.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const showView = (area, html, title) => ({ workspace: "show", admin: false, area, html, title });
  const currentClub = () => db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
  const clubPicker = () => `<p class="sub">Host club: ${esc(currentClub().name)}</p>`;
  App.hostSummary = () => {
    const c = currentClub(), registrations = db().registrations.filter((r) => r.showClubId === c.id && r.status !== "Withdrawn");
    const applications = B.clubApplications(db(), c.id).filter((a) => a.status === "Pending review");
    const requests = B.reportBreedClubs(db()).flatMap((breed) => breed.events.filter((e) => e.club === c.name).map((event) => ({ breedId: breed.id, event })));
    const pending = requests.filter(({ event }) => event.status === "requested");
    const issues = requests.filter(({ event }) => ["save-error", "invalid"].includes(App.ui.reportHandoffStates?.[event.id]) || event.reportHandoffOverride?.status === "issue");
    const sent = new Set();
    const deliveries = requests.filter(({ event }) => (event.reportDelivery || event.report === "processed") && !["save-error", "invalid"].includes(App.ui.reportHandoffStates?.[event.id]));
    for (const { breedId, event } of deliveries) {
      for (const show of event.shows) sent.add(JSON.stringify([event.date, show.arba, breedId]));
    }
    for (const result of (db().showResults || []).filter((r) => r.hostClubId === c.id)) {
      const recipient = requests.find(({ event }) => event.id === result.requestId);
      sent.add(JSON.stringify([result.date, result.arba, recipient?.breedId || result.breedClubId || result.requestId]));
      if (recipient && !deliveries.includes(recipient)) deliveries.push(recipient);
    }
    const unconfirmed = db().showCatalog.filter((e) => e.showClubId === c.id && e.date <= App.today()).flatMap((e) =>
      e.shows.filter((show) => registrations.some((r) => r.catalogId === e.id && r.rabbits.some((rabbit) => rabbit.shows.includes(show.arba))) &&
        !(db().sheetResults || []).some((b) => b.showId === e.id && b.arba === show.arba)).map((show) => ({ event: e, show })));
    const unpaidEntries = registrations.filter((r) => B.entryBalance(db(), r)?.due > 0);
    const unpaidApplications = applications.filter((a) => a.amount > 0 && !["Recorded", "Partially refunded"].includes(a.paymentStatus));
    const corrections = registrations.filter((r) => r.status === "Needs correction");
    return { entries: registrations.filter((r) => r.status === "Pending review").length, applications: applications.length,
      sanctions: pending.length, results: unconfirmed.length, reports: sent.size,
      unpaid: unpaidEntries.length + unpaidApplications.length, issues: issues.length + corrections.length,
      pending, deliveries, unconfirmed, reportIssues: issues, unpaidEntries };
  };
  const summaryCards = () => {
    const counts = App.hostSummary();
    return `<div class="host-summary-cards no-print">${[
      ["entries", "Entries to review", "showentries"], ["applications", "Membership applications", "showapplications"],
      ["sanctions", "Sanctions awaiting approval", "showadmin"], ["results", "Shows needing results", "secretarydesk"],
      ["reports", "Reports sent", "showadmin"], ["unpaid", "Unpaid balances", "showentries"], ["issues", "Issues to resolve", "showadmin"],
    ].map(([kind, label, route]) => `<a class="host-summary-card" href="#${route}" data-act="openHostSummary" data-kind="${kind}"><b>${counts[kind]}</b><span>${label}</span></a>`).join("")}</div>`;
  };
  const showPreview = () => {
    const c = currentClub(), events = db().showCatalog.filter((e) => e.showClubId === c.id).slice().sort((a, b) => a.date.localeCompare(b.date));
    const event = events.find((e) => e.id === App.ui.hostPreviewShowId) || events.find((e) => e.date >= App.today()) || events[events.length - 1];
    if (!event) return '<section class="host-show-preview no-print"><h2>Show preview</h2><p>No shows published.</p></section>';
    App.ui.hostPreviewShowId = event.id;
    const counts = B.hostEventPreview(db(), c.id, event.id);
    return `<section class="host-show-preview no-print"><h2>Show preview</h2>
<label>Event<select aria-label="Show preview event" onchange="App.ui.hostPreviewShowId=this.value;App.render()">${events.map((e) => `<option value="${esc(e.id)}" ${e.id === event.id ? "selected" : ""}>${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)} · ${e.shows.map((show) => esc(show.name)).join(", ")}</option>`).join("")}</select></label>
<dl aria-live="polite">${[["rabbits", "Rabbits registered"], ["checkedRabbits", "Rabbits checked in"], ["exhibitors", "Exhibitors registered"], ["checkedExhibitors", "Exhibitors checked in"]].map(([key, label]) => `<div><dt>${label}</dt><dd>${counts[key]}</dd></div>`).join("")}</dl></section>`;
  };
  App.actions.openHostSummary = (button) => {
    const kind = button.dataset.kind, counts = App.hostSummary();
    if (kind === "entries") return App.go("showentries");
    if (kind === "applications") return App.go("showapplications");
    if (kind === "results") {
      const next = counts.unconfirmed[0];
      if (next) App.ui.sheetShow = `${next.event.id}|${next.show.arba}`;
      return App.go("secretarydesk");
    }
    if (kind === "unpaid") return App.go(counts.unpaidEntries.length ? "showentries" : "showapplications");
    if (kind === "issues" && !counts.reportIssues.length) return App.go("showentries");
    const context = (kind === "sanctions" ? counts.pending : kind === "issues" ? counts.reportIssues : counts.deliveries)[0];
    if (context) App.ui.hostBreedClubId = context.breedId;
    App.ui.hostSummaryJump = true;
    App.go("showadmin");
  };

  V.welcome = () => {
    return { workspace: "entry", title: "Choose your workspace", html: `
<h1>Choose your workspace</h1>
<p class="demo-instruction">Standings, entries, sanctions and payments. Enter it once.</p>
<div class="workspace-cards">
 <a class="card workspace-card show" href="#signin/show" data-go="signin/show"><span class="workspace-role">Host club secretary</span><h2>HostClubHub</h2><b>Sign in →</b></a>
 <a class="card workspace-card breed" href="#signin/breed" data-go="signin/breed"><span class="workspace-role">Breed-club secretary</span><h2>BreedClubHub</h2><b>Sign in →</b></a>
 <a class="card workspace-card member" href="#signin/member" data-go="signin/member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><b>Sign in →</b></a>
</div>
<div class="welcome-tools"><a href="presentation/index.html?workspace=show">HostClubHub slideshow</a><a href="presentation/index.html?workspace=breed">BreedClubHub slideshow</a><a href="presentation/index.html?workspace=member">MemberClubHub slideshow</a></div>` };
  };

  V.pricing = () => {
    const p = B.SERVICE_PRICING;
    return { workspace: "entry", title: "Service pricing", html: `
<h1>Simple pricing for your club</h1><p class="sub">Billing will not start before July 2027.</p>
<div class="workspace-cards pricing-cards">
 <article class="card workspace-card show"><span class="workspace-role">Host club</span><h2>HostClubHub</h2><div class="price">${p.hostMembershipPercent}%<small>of membership dues</small></div><p>Show pricing to be determined.</p><p>Manage shows, review rabbit entries, find sanctions and organize reports.</p></article>
 <article class="card workspace-card breed"><span class="workspace-role">National breed club</span><h2>BreedClubHub</h2><div class="price">${p.breedPercent}%<small>of paid dues &amp; sanction fees processed</small></div><p>Manage memberships, payment records, sanctions and report review.</p><p>No processing fee on unpaid applications or free sanctions.</p></article>
 <article class="card workspace-card member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><div class="price">Free<small>for members and exhibitors</small></div><p>Your memberships, renewals, show registrations, rabbits and results in one place.</p><p>No member app subscription. Club dues, sanction fees and show entry fees are separate.</p></article>
</div>
<p class="sub" style="margin-top:16px">Prices in ${esc(p.currency)}. Club fees and payment-provider charges are separate.</p>` };
  };

  V.showadmin = () => {
    const c = currentClub();
    if (!c) return showView("showadmin", "<h1>No host clubs on file</h1>", "My shows");
    const breedClubs = B.reportBreedClubs(db()).filter((b) => b.name);
    const breed = breedClubs.find((b) => b.id === App.ui.hostBreedClubId);
    const events = breed ? breed.events.filter((e) => e.club === c.name).sort((a, b) => a.date.localeCompare(b.date)) : [];
    const published = db().showCatalog.filter((e) => e.club === c.name);
    const cutoff = App.addYears(App.today(), -1);
    const sort = App.ui.showSort || "date";
    const direction = App.ui.showSortDirection === "asc" ? 1 : -1;
    const entryCount = (event) => db().registrations.filter((r) => r.catalogId === event.id && r.status !== "Withdrawn").reduce((sum, r) => sum + r.rabbits.reduce((n, rabbit) => n + rabbit.shows.length, 0), 0);
    const sortEvent = (a, b) => {
      let av, bv;
      if (sort === "location") { av = `${a.city}, ${a.state}`; bv = `${b.city}, ${b.state}`; }
      else if (sort === "shows") { av = a.shows.map((s) => s.name).join(", "); bv = b.shows.map((s) => s.name).join(", "); }
      else if (sort === "entries") { av = entryCount(a); bv = entryCount(b); }
      else { av = a.date; bv = b.date; }
      if (typeof av === "number") return (av - bv) * direction;
      return av.localeCompare(bv) * direction;
    };
    const recent = published.filter((e) => e.date >= cutoff).sort(sortEvent);
    const history = published.filter((e) => e.date < cutoff).sort(sortEvent);
    const eventRows = (events) => events.map((e) => `<tr><td>${App.fmt(e.date)}</td><td>${esc(e.city)}, ${esc(e.state)}</td><td>${e.shows.map((s) => `${esc(s.name)} · <span class="mono">${esc(s.arba)}</span>`).join("<br>")}</td><td>${entryCount(e)}</td><td>${e.entriesOpen && e.date >= App.today() ? "Open" : "Closed"}</td><td><button class="btn sm ghost" data-act="toggleShowEntries" data-id="${esc(e.id)}">${e.entriesOpen ? "Close entries" : "Open entries"}</button></td></tr>`).join("");
    const showHeadings = () => [["date", "Date"], ["location", "Location"], ["shows", "Shows / ARBA numbers"], ["entries", "Entries"]].map(([key, label]) =>
      `<th scope="col" aria-sort="${sort === key ? direction === 1 ? "ascending" : "descending" : "none"}"><button type="button" class="sort-heading" data-act="sortShows" data-key="${key}">${label}</button></th>`).join("") + "<th>Rabbit entries</th><th>Action</th>";
    const result = showView("showadmin", `<h1>${esc(c.name)}</h1>${showPreview()}${summaryCards()}${App.alertsCard?.() || ""}
<div class="demo-instruction">Publish ARBA numbers for each show. Breed sanction numbers appear after approval.</div>
<p class="showadmin-links"><a href="#showhistory" data-go="showhistory">Show history / entry totals</a></p>
<div class="row section-heading"><h2>Shows &amp; Entries</h2><a href="#showentries" data-go="showentries">Review exhibitor entries (${db().registrations.filter((r) => r.showClubId === c.id && r.status === "Pending review").length} pending)</a></div>
<div class="card scroll sheet"><table class="sortable-table"><thead><tr>${showHeadings()}</tr></thead><tbody>${eventRows(recent) || '<tr><td colspan="6">No shows published for the last year.</td></tr>'}</tbody></table></div>
<details class="card" style="margin-top:12px" ${App.ui.showHistoryOpen ? "open" : ""} ontoggle="App.ui.showHistoryOpen=this.open"><summary><strong>Show history</strong></summary><div class="card scroll sheet" style="margin-top:8px"><table class="sortable-table"><thead><tr>${showHeadings()}</tr></thead><tbody>${eventRows(history) || '<tr><td colspan="6">No older show history.</td></tr>'}</tbody></table></div></details>
<div class="row section-heading" id="host-report-section"><h2>Breed sanctions &amp; report handoff</h2><a class="btn sm ghost" data-go="showpublish">+ Publish a show</a></div>
${App.breedClubToolbar?.(breed) || `<div class="toolbar"><label for="host-breed-club">BreedClub</label><select id="host-breed-club" onchange="App.ui.hostBreedClubId=this.value;App.render()"><option value=""${breed ? "" : " selected"}>Choose a BreedClub</option>${breedClubs.map((b) => `<option value="${esc(b.id)}"${b.id === breed?.id ? " selected" : ""}>${esc(b.name)} (${esc(b.abbr)})</option>`).join("")}</select></div>`}
${App.unlistedPanel?.() || ""}
${breed ? `<p>${[["Secretary", breed.secretary], ["President", breed.president]].map(([role, contact]) => `${role}: ${esc(contact?.name || "Not available")} · ${contact?.email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email) ? `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>` : "Email not available"}`).join("<br>")}</p>` : ""}
${App.unlistedSelected?.() ? "" : `<div class="card scroll sheet" tabindex="0" aria-label="Sanctions"><table><thead><tr><th>Date / location</th><th>Show</th><th>Division</th><th>ARBA #</th><th>Breed sanction #</th><th>Breed club</th><th>Report handoff</th></tr></thead><tbody>
${events.map((e) => {
      const sanctions = breed.sanctions.filter((s) => s.eventId === e.id);
      const eligible = e.status === "sanctioned" && e.paid && sanctions.length && e.date <= App.today();
      const state = App.ui.reportHandoffStates?.[e.id];
      const status = state === "save-error" || state === "invalid" ? "Issue in saving" : state === "saving" ? "In progress" : e.report === "processed" ? "Processed" : e.reportHandoffOverride?.status === "issue" ? "Issue in sending" : e.reportHandoffOverride?.status === "received" ? "Received" : e.reportDelivery ? "Handoff entry saved" : "In progress";
      const numbers = e.shows.map((s) => {
        const issued = sanctions.find((n) => n.arba === s.arba);
        return issued ? esc(issued.number) : "Pending approval";
      });
      return `<tr><td>${App.fmt(e.date)}<br><small>${esc(e.city)}, ${esc(e.state)}</small></td><td>${e.shows.map((s) => esc(s.name)).join("<br>")}</td><td>${e.shows.map((s) => esc(s.type)).join("<br>")}</td><td class="mono">${e.shows.map((s) => esc(s.arba)).join("<br>")}</td><td class="mono">${numbers.join("<br>")}</td><td>${esc(breed.abbr)}</td>
<td>${status}${eligible ? `<br><button type="button" class="report-link" data-act="openReportUpload" data-id="${esc(e.id)}">${!e.reportDelivery && e.report !== "processed" && !B.reportReceived(e) ? "Upload report" : "Report an issue"}</button><br><a data-go="showoutcomes/${esc(e.id)}">Enter show outcomes</a>` : ""}</td></tr>`;
    }).join("") || (breed ? '<tr><td colspan="7">No breed-sanction requests for this host club yet.</td></tr>' : '<tr><td colspan="7">Choose a BreedClub to view sanctions and report handoffs.</td></tr>')}
</tbody></table></div>`}
<dialog id="report-upload-dialog" aria-labelledby="report-upload-title" oncancel="if(App.ui.reportUpload?.sending)event.preventDefault()" onclose="App.actions.reportUploadClosed()"></dialog>
`, "My shows");
    result.after = () => {
      if (!App.ui.hostSummaryJump) return;
      App.ui.hostSummaryJump = false;
      requestAnimationFrame(() => document.getElementById("host-report-section")?.scrollIntoView({ block: "start" }));
    };
    return result;
  };
  App.actions.sortShows = (el) => {
    const key = el.dataset.key;
    App.ui.showSortDirection = (App.ui.showSort || "date") === key && App.ui.showSortDirection !== "asc" ? "asc" : (App.ui.showSort || "date") === key ? "desc" : "asc";
    App.ui.showSort = key;
    App.render();
  };
  App.actions.openReportUpload = (el) => {
    const context = B.reportContext(db(), el.dataset.id), event = context?.event, club = currentClub();
    if (!event || !club || event.club !== club.name) return App.toast("This show does not belong to the selected host club.");
    const presidents = club.officers.filter((officer) => officer.bio.trim().toLowerCase() === "president");
    const president = presidents.length === 1 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(presidents[0].email) ? presidents[0] : null;
    const canSend = !event.reportDelivery && event.report !== "processed" && !B.reportReceived(event);
    App.ui.reportUpload = { eventId: event.id, file: null, kind: null, ready: false };
    const dialog = App.$("#report-upload-dialog"), manual = event.reportHandoffOverride;
    dialog.innerHTML = `<h2 id="report-upload-title">${canSend ? "Upload report" : "Report an issue"}</h2><p>${esc(event.club)} · ${App.fmt(event.date)}</p>
${canSend ? `<div class="quick-actions"><button type="button" class="btn ghost" data-act="chooseReportFile" data-kind="csv">CSV</button><button type="button" class="btn ghost" data-act="chooseReportFile" data-kind="ocr">Image or PDF</button></div>
<input id="report-csv" type="file" accept=".csv,text/csv" hidden onchange="App.actions.reportFileSelected(this)">
<input id="report-ocr" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff" hidden onchange="App.actions.reportFileSelected(this)">
<p id="report-upload-status" role="status" aria-live="polite"></p>
<button id="report-upload-send" type="button" class="btn" data-act="handoffReport">Save handoff</button>
<span id="report-transfer" role="status" aria-live="polite" hidden><span id="report-transfer-progress">Saving handoff <span class="bunny-transfer" aria-hidden="true"><span>🐇</span><span>🐇</span><span>🐇</span><span>🐇</span><span>🐇</span></span></span><span id="report-transfer-result" hidden></span></span>` : ""}
${manual ? `<p>Manual update · ${manual.source === "host" ? "Host club" : "Breed club"} · ${esc(manual.by)} · ${App.fmt(manual.on)}<br>${esc(manual.note)}</p>` : ""}
<button id="report-upload-close" type="button" class="btn ghost" data-act="closeReportUpload">Close</button>
<p>Webmaster: <a href="mailto:HopNcode@gmail.com?subject=Issue%20in%20sending">HopNcode@gmail.com</a><br>
${president ? `Host club president: ${esc(president.name)} · <a href="mailto:${esc(encodeURIComponent(president.email))}?subject=Issue%20in%20sending">${esc(president.email)}</a><br><a href="mailto:HopNcode@gmail.com,${esc(encodeURIComponent(president.email))}?subject=Issue%20in%20sending">Email both</a>` : presidents.length > 1 ? "Multiple host club presidents are on file; update Officers &amp; directors." : "Host club president email is not on file."}</p>`;
    dialog.showModal();
  };
  App.actions.chooseReportFile = (el) => {
    const upload = App.ui.reportUpload;
    if (!upload || !["csv", "ocr"].includes(el.dataset.kind)) return;
    upload.selection = (upload.selection || 0) + 1;
    upload.file = null;
    upload.kind = el.dataset.kind;
    upload.ready = true;
    App.$("#report-upload-status").textContent = upload.kind === "csv" ? "CSV selected." : "Image or PDF (OCR) selected.";
    App.$("#report-transfer").hidden = true;
    const input = App.$("#report-" + el.dataset.kind);
    input.value = "";
    input.click();
  };
  App.actions.reportFileSelected = async (input) => {
    const upload = App.ui.reportUpload, file = input.files[0], kind = input.id === "report-csv" ? "csv" : "ocr";
    if (!upload || !file) return;
    const selection = upload.selection = (upload.selection || 0) + 1;
    upload.file = null;
    upload.kind = kind;
    upload.ready = false;
    App.$("#report-upload-status").textContent = "Loading report…";
    try {
      if (!file.size || !(kind === "csv" ? /\.csv$/i : /\.(pdf|png|jpe?g|webp|tiff?)$/i).test(file.name)) throw new Error(kind === "csv" ? "Choose a nonempty CSV file." : "Choose a nonempty image or PDF file.");
      if (kind === "csv") {
        if (!(await file.text()).trim()) throw new Error("The CSV file is empty.");
      } else {
        if (!(await file.arrayBuffer()).byteLength) throw new Error("The image or PDF file is empty.");
      }
      if (App.ui.reportUpload !== upload || upload.selection !== selection) return;
      upload.file = file;
      upload.ready = true;
      App.$("#report-upload-status").textContent = `${file.name} selected.`;
    } catch (error) {
      if (App.ui.reportUpload !== upload || upload.selection !== selection) return;
      App.reportError(error);
      App.$("#report-upload-status").textContent = "Could not load report: " + error.message;
    }
  };
  App.actions.closeReportUpload = () => {
    App.$("#report-upload-dialog").close();
  };
  App.actions.reportUploadClosed = () => {
    const refresh = App.ui.reportUpload?.refreshOnClose;
    App.ui.reportUpload = null;
    if (refresh && location.hash.split("/")[0] === "#showadmin") App.render();
  };
  App.actions.handoffReport = async () => {
    const upload = App.ui.reportUpload, c = currentClub();
    if (!upload || upload.sending) return;
    const states = App.ui.reportHandoffStates || (App.ui.reportHandoffStates = {});
    let delivery;
    if (upload.ready && (upload.file || upload.kind)) {
      try {
        const report = upload.file ? { name: upload.file.name, size: upload.file.size } : { kind: upload.kind };
        delivery = B.handoffReport(db(), upload.eventId, c.id, report, App.today());
      } catch (e) {
        App.reportError(e);
        App.$("#report-transfer").hidden = false;
        App.$("#report-transfer-progress").hidden = true;
        App.$("#report-transfer-result").hidden = false;
        App.$("#report-transfer-result").textContent = "Failed to send: " + e.message;
        return;
      }
    }
    const eventId = upload.eventId;
    upload.sending = true;
    if (delivery) states[eventId] = "saving";
    const dialog = App.$("#report-upload-dialog");
    dialog.querySelectorAll("button,input,textarea,select").forEach((control) => { control.disabled = true; });
    App.$("#report-upload-send").hidden = true;
    App.$("#report-transfer").hidden = false;
    App.$("#report-transfer-progress").hidden = false;
    App.$("#report-transfer-result").hidden = true;
    const minimumTime = new Promise((resolve) => setTimeout(resolve, 5000));
    let failed = false;
    try {
      if (delivery) App.audit("Simulated report handoff", `${c.name} → ${delivery.toClub} · ${delivery.filename || (delivery.kind === "csv" ? "CSV selected" : "OCR selected")}`);
      await Promise.all([delivery ? App.flushData() : Promise.resolve(), minimumTime]);
    } catch (error) {
      App.reportError(error);
      failed = true;
      await minimumTime;
    }
    if (delivery && (failed || App.dataSaveFailed())) states[eventId] = "save-error";
    else if (delivery) delete states[eventId];
    if (App.ui.reportUpload !== upload || App.$("#report-upload-dialog") !== dialog) return;
    upload.sending = false;
    App.$("#report-transfer-progress").hidden = true;
    App.$("#report-transfer-result").hidden = false;
    if (!delivery) {
      dialog.querySelectorAll("button,input,textarea,select").forEach((control) => { control.disabled = false; });
      App.$("#report-upload-send").hidden = false;
      App.$("#report-transfer-result").textContent = "Choose a report before saving a handoff.";
      return;
    }
    upload.refreshOnClose = true;
    App.$("#report-transfer-result").textContent = failed || App.dataSaveFailed() ? "Failed to save handoff." : "Handoff entry saved.";
    App.$("#report-upload-close").disabled = false;
  };

  App.actions.updateReportHandoff = async (form) => {
    const source = form.dataset.source;
    if (!["host", "breed"].includes(source) || App.workspace !== (source === "host" ? "show" : "breed")) {
      App.toast("Open the appropriate club workspace to update this handoff.");
      return;
    }
    let update;
    try {
      update = B.setReportHandoffStatus(db(), form.dataset.id, source === "breed" ? "breed" : currentClub().id,
        form.elements.status.value, form.elements.note.value, App.today());
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
      return;
    }
    const states = App.ui.reportHandoffStates || (App.ui.reportHandoffStates = {});
    states[form.dataset.id] = "saving";
    App.audit("Report handoff status updated", `${B.reportContext(db(), form.dataset.id).event.club} · ${update.status} · ${update.source} · ${update.note}`, update.by);
    App.render();
    await App.flushData();
    if (App.dataSaveFailed()) {
      states[form.dataset.id] = "save-error";
    } else {
      delete states[form.dataset.id];
      App.toast("Handoff status saved.");
    }
    if (["#showadmin", "#sanctions"].includes(location.hash.split("/")[0])) App.render();
  };

  V.showworkflow = () => showView("showworkflow", `<h1>One show. One set of records.</h1>
<p class="demo-instruction">The eventual goal: who entered, what won, which breeds were sanctioned, who received the reports, and what still needs attention?</p>
<p class="demo-instruction">Publish ARBA numbers once; members select shows and the breed secretary confirms payment and adds the prefix. Members submit rabbits to participating shows; host secretaries review the same entries. Membership and sanctions remain separate.</p>
<p class="demo-instruction">Record exhibitor and rabbit check-in in Entries before judging. Hosts send show reports by entering the show outcomes or uploading a report file. Breed clubs review results and apply their approved points rules.</p>
<div class="card scroll sheet"><table><thead><tr><th>Workflow</th><th>Status</th></tr></thead><tbody>
<tr><td>Shows and sanctions</td><td><a data-go="showadmin">Shows</a></td></tr>
<tr><td>Entries</td><td><a href="#showentries" data-go="showentries">Entries</a></td></tr>
<tr><td>Judging and reports</td><td>Future work</td></tr>
<tr><td>Report handoff</td><td><a data-go="showadmin">Send a show report</a></td></tr>
<tr><td>Show status</td><td><a data-go="showadmin">Show status</a> / <a data-go="sanctions">breed review</a></td></tr>
<tr><td>Points</td><td>Points</td></tr>
</tbody></table></div>
<p class="demo-instruction">Research: <a href="https://www.showprogram.com/" target="_blank" rel="noopener">ShowPro publisher</a> and <a href="https://www.kwcages.com/showpro-rabbit-show-program.html" target="_blank" rel="noopener">published ShowPro III features</a>. This is our own workflow design, not copied software.</p>`, "Show workflow");

  V.showpublish = () => {
    const c = currentClub();
    if (!c) return showView("showpublish", "<h1>No host clubs on file</h1>", "Publish a show");
    const p = App.ui.publish || (App.ui.publish = { date: "", city: "", state: "", shows: [{ name: "Open A", type: "Open", arba: "" }], err: "" });
    return showView("showpublish", `<h1>Publish a show</h1><p class="demo-instruction">Enter the ARBA-assigned numbers; this app does not issue ARBA sanctions.</p>${clubPicker()}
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
