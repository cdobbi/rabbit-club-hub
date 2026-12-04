/* Connected demo workspaces. No authentication or email delivery.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const showView = (area, html, title) => ({ workspace: "show", admin: false, area, html, title });
  const currentClub = () => db().showClubs.find((c) => c.id === App.ui.showClubId) || db().showClubs[0];
  const clubPicker = () => `<p class="sub">Host club: ${esc(currentClub().name)}</p>`;

  V.welcome = () => {
    return { workspace: "entry", title: "Choose your workspace", html: `
<h1>Choose your workspace</h1>
<p class="sub">Standings, entries, sanctions and payments. Enter it once.</p>
<div class="workspace-cards">
 <a class="card workspace-card show" href="#signin/show" data-go="signin/show"><span class="workspace-role">Host club secretary</span><h2>HostClubHub</h2><p>Shows, rabbit entries, sanctions and your club roster.</p><b>Sign in →</b></a>
 <a class="card workspace-card breed" href="#signin/breed" data-go="signin/breed"><span class="workspace-role">Breed-club secretary</span><h2>BreedClubHub</h2><p>Memberships, payments, breed sanctions and reports.</p><b>Sign in →</b></a>
 <a class="card workspace-card member" href="#signin/member" data-go="signin/member"><span class="workspace-role">Member / exhibitor</span><h2>MemberClubHub</h2><p>Your membership, show entries, renewals and results.</p><b>Sign in →</b></a>
</div>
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
    const breedClubs = B.reportBreedClubs(db()).filter((b) => ["breed", "demo-meadow"].includes(b.id));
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
    const sortToolbar = (id) => `<div class="toolbar"><label for="${id}">Sort by</label><select id="${id}" onchange="App.ui.showSort=this.value;App.render()">${[["date", "Date"], ["location", "Location"], ["shows", "Shows"], ["entries", "Entries"]].map(([value, label]) => `<option value="${value}" ${sort === value ? "selected" : ""}>${label}</option>`).join("")}</select><button type="button" class="btn ghost sm" onclick="App.ui.showSortDirection=App.ui.showSortDirection==='asc'?'desc':'asc';App.render()">Direction: ${App.ui.showSortDirection === "asc" ? "Ascending" : "Descending"}</button></div>`;
    return showView("showadmin", `<h1>${esc(c.name)}</h1>
<div class="demo-instruction">Publish ARBA numbers for each show. Breed sanction numbers appear after approval.</div>
<p class="showadmin-links"><a href="#showhistory" data-go="showhistory">Show history / entry totals</a></p>
<div class="row section-heading"><h2>Shows &amp; Entries</h2><a href="#showentries" data-go="showentries">Review exhibitor entries (${db().registrations.filter((r) => r.showClubId === c.id && r.status === "Pending review").length} pending)</a></div>
${sortToolbar("show-sort")}
<div class="card scroll sheet"><table><thead><tr><th>Date</th><th>Location</th><th>Shows / ARBA numbers</th><th>Entries</th><th>Rabbit entries</th><th>Action</th></tr></thead><tbody>${eventRows(recent) || '<tr><td colspan="6">No shows published for the last year.</td></tr>'}</tbody></table></div>
<details class="card" style="margin-top:12px" ${App.ui.showHistoryOpen ? "open" : ""} ontoggle="App.ui.showHistoryOpen=this.open"><summary><strong>Show history</strong></summary>${sortToolbar("history-sort")}<div class="card scroll sheet" style="margin-top:8px"><table><thead><tr><th>Date</th><th>Location</th><th>Shows / ARBA numbers</th><th>Entries</th><th>Rabbit entries</th><th>Action</th></tr></thead><tbody>${eventRows(history) || '<tr><td colspan="6">No older show history.</td></tr>'}</tbody></table></div></details>
<div class="row section-heading"><h2>Breed sanctions &amp; report handoff</h2><a class="btn sm ghost" data-go="showpublish">+ Publish a show</a></div>
<div class="toolbar"><label for="host-breed-club">BreedClub</label><select id="host-breed-club" onchange="App.ui.hostBreedClubId=this.value;App.render()"><option value=""${breed ? "" : " selected"}>Choose a BreedClub</option>${breedClubs.map((b) => `<option value="${esc(b.id)}"${b.id === breed?.id ? " selected" : ""}>${esc(b.name)} (${esc(b.abbr)})</option>`).join("")}</select></div>
${breed ? `<p>${[["Secretary", breed.secretary], ["President", breed.president]].map(([role, contact]) => `${role}: ${esc(contact?.name || "Not available")} · ${contact?.email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email) ? `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>` : "Email not available"}`).join("<br>")}</p>` : ""}
<div class="card scroll sheet" tabindex="0" aria-label="Sanctions"><table><thead><tr><th>Date / location</th><th>Show</th><th>Division</th><th>ARBA #</th><th>Breed sanction #</th><th>Breed club</th><th>Report handoff</th></tr></thead><tbody>
${events.map((e) => {
      const sanctions = breed.sanctions.filter((s) => s.eventId === e.id);
      const eligible = e.status === "sanctioned" && e.paid && sanctions.length && e.date <= App.today();
      const state = App.ui.reportHandoffStates?.[e.id];
      const status = state === "save-error" || state === "invalid" ? "Issue in sending" : state === "saving" ? "In progress" : e.reportHandoffOverride?.status === "issue" ? "Issue in sending" : e.reportDelivery || e.reportHandoffOverride?.status === "received" ? "Sent" : e.report === "processed" ? "Processed" : "In progress";
      const numbers = e.shows.map((s) => {
        const issued = sanctions.find((n) => n.arba === s.arba);
        return issued ? esc(issued.number) : "Pending approval";
      });
      return `<tr><td>${App.fmt(e.date)}<br><small>${esc(e.city)}, ${esc(e.state)}</small></td><td>${e.shows.map((s) => esc(s.name)).join("<br>")}</td><td>${e.shows.map((s) => esc(s.type)).join("<br>")}</td><td class="mono">${e.shows.map((s) => esc(s.arba)).join("<br>")}</td><td class="mono">${numbers.join("<br>")}</td><td>${esc(breed.abbr)}</td>
<td>${status}${eligible ? `<br><button type="button" class="report-link" data-act="openReportUpload" data-id="${esc(e.id)}">${!e.reportDelivery && e.report !== "processed" && !B.reportReceived(e) ? "Upload report" : "Report an issue"}</button>` : ""}</td></tr>`;
    }).join("") || (breed ? '<tr><td colspan="7">No breed-sanction requests for this host club yet.</td></tr>' : '<tr><td colspan="7">Choose a BreedClub to view sanctions and report handoffs.</td></tr>')}
</tbody></table></div>
<dialog id="report-upload-dialog" aria-labelledby="report-upload-title" oncancel="if(App.ui.reportUpload?.sending)event.preventDefault()" onclose="App.actions.reportUploadClosed()"></dialog>
`, "My shows");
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
${canSend ? `<p>Choose how to upload the report.</p>
<div class="quick-actions"><button type="button" class="btn ghost" data-act="chooseReportFile" data-kind="csv">CSV</button><button type="button" class="btn ghost" data-act="chooseReportFile" data-kind="ocr">Image or PDF (OCR)</button></div>
<input id="report-csv" type="file" accept=".csv,text/csv" hidden onchange="App.actions.reportFileSelected(this)">
<input id="report-ocr" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff" hidden onchange="App.actions.reportFileSelected(this)">
<p id="report-upload-status" role="status" aria-live="polite"></p>
<button id="report-upload-send" type="button" class="btn" data-act="handoffReport">Send to BreedClub</button>
<span id="report-transfer" role="status" aria-live="polite" hidden><span id="report-transfer-progress">Sending <span class="bunny-transfer" aria-hidden="true"><span>🐇</span><span>🐇</span><span>🐇</span><span>🐇</span><span>🐇</span></span></span><span id="report-transfer-result" hidden></span></span>` : ""}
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
      App.$("#report-upload-status").textContent = kind === "ocr" ? `${file.name} loaded. OCR is simulated; no text was extracted.` : `${file.name} loaded. CSV contents are not imported.`;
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
      if (delivery) App.audit("Show report handed off", `${c.name} → ${delivery.toClub} · ${delivery.filename || (delivery.kind === "csv" ? "CSV selected" : "OCR selected")} · no file uploaded or email sent`);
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
      App.$("#report-transfer-result").textContent = "Not sent. Load a report before sending.";
      return;
    }
    upload.refreshOnClose = true;
    App.$("#report-transfer-result").textContent = failed || App.dataSaveFailed() ? "Failed to send." : "Successfully sent.";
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
