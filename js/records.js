/* Rabbit Club Hub: Records & Audit (view everything stored, run checks, download).
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const hName = (id) => (App.household(id) || {}).name || "";
  const eClub = (id) => (App.event(id) || {}).club || "";

  const DATASETS = {
    applications: { label: "Breed membership applications", rows: () => B.clubApplications(db(), "breed"), cols: [
      ["ID", (r) => r.id], ["Submitted", (r) => r.date], ["Household", (r) => r.householdId], ["Requested by household", (r) => r.requesterHouseholdId], ["People", (r) => r.people.map((p) => p.name).join("; ")], ["Provided membership number", (r) => r.recipientNumber],
      ["Plan", (r) => r.plan], ["Dues", (r) => r.amount === undefined ? "Needs dues review" : r.amount], ["Payment", (r) => r.paymentStatus || "Not recorded"], ["Status", (r) => r.status], ["Expires", (r) => r.expires]] },
    points: { label: "Breed points ledger", rows: () => B.pointsLedger(db(), { includeDrafts: true }), cols: [
      ["ID", (r) => r.id], ["Member", (r) => hName(r.householdId)], ["Person ID", (r) => r.personId], ["Date", (r) => r.date], ["Show", (r) => r.show],
      ["Sanction", (r) => r.sanctionNumber], ["Ear", (r) => r.ear], ["Division", (r) => r.division], ["Variety", (r) => r.variety], ["Category", (r) => r.category],
      ["Event type", (r) => r.eventType], ["Award", (r) => r.award], ["Points", (r) => r.points], ["Running total", (r) => r.runningTotal],
      ["Rabbits in breed", (r) => r.rabbitCount], ["Show exhibitors in breed", (r) => r.exhibitorCount], ["Source", (r) => r.source], ["Status", (r) => r.status === "Draft" ? "Needs review" : r.status]] },
    registrations: { label: "Rabbit show registrations", rows: () => db().registrations, cols: [
      ["ID", (r) => r.id], ["Published event", (r) => r.catalogId], ["Host club ID", (r) => r.showClubId],
      ["Household ID", (r) => r.householdId], ["Exhibitor", (r) => r.exhibitor], ["Email", (r) => r.email], ["Submitted", (r) => r.date], ["Status", (r) => r.status],
      ["Review note", (r) => r.reviewNote], ["Rabbits / selected shows", (r) => JSON.stringify(r.rabbits)]] },
    breeders: { label: App.sampleMode ? "Sample breeders" : "Actual public breeders", rows: () => App.sampleMode ? B.SAMPLE_BREEDERS : db().breeders, cols: [
      ["ID", (b) => b.id], ["Name", (b) => b.name], ["Rabbitry", (b) => b.rabbitry], ["City", (b) => b.city], ["State", (b) => b.state],
      ["Email", (b) => b.email], ["Phone", (b) => b.phone], ["Data origin", (b) => b.origin], ["Source", (b) => b.source], ["Imported", (b) => b.importedOn]] },
    households: { label: "Memberships", rows: () => db().households, cols: [
      ["ID", (h) => h.id], ["Name", (h) => h.name], ["Plan", (h) => h.plan], ["Status", (h) => App.status(h)], ["Joined", (h) => h.joined], ["Expires", (h) => h.expires || "Lifetime"],
      ["People", (h) => h.people.length], ["Email", (h) => h.email], ["Phone", (h) => h.phone], ["Address", (h) => h.address], ["State", (h) => h.state], ["Notes", (h) => h.notes]] },
    people: { label: "People", rows: () => db().households.flatMap((h) => h.people.map((p) => Object.assign({ hid: h.id }, p))), cols: [
      ["ID", (p) => p.id], ["Name", (p) => p.name], ["Division", (p) => p.division], ["Birth date", (p) => p.dob], ["Membership ID", (p) => p.hid], ["Membership", (p) => hName(p.hid)]] },
    payments: { label: "Payments", rows: () => db().payments.slice().sort((a, b) => (a.date < b.date ? 1 : -1)), cols: [
      ["ID", (p) => p.id], ["Date", (p) => p.date], ["Kind", (p) => p.kind], ["Amount", (p) => Number(p.amount).toFixed(2)], ["Method", (p) => p.method], ["Reference", (p) => p.ref],
      ["Payer", (p) => p.payer], ["For", (p) => p.beneficiary || (p.householdId ? hName(p.householdId) : eClub(p.eventId))], ["Linked record", (p) => p.applicationId || p.eventId || p.householdId || ""], ["Note", (p) => p.note]] },
    events: { label: "Shows & requests", rows: () => db().events.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), cols: [
      ["ID", (e) => e.id], ["Show date", (e) => e.date], ["Host club", (e) => e.club], ["City", (e) => e.city], ["State", (e) => e.state], ["Show secretary", (e) => e.secretary], ["Secretary email", (e) => e.secEmail],
      ["Requested by", (e) => e.requestedBy], ["For", (e) => e.beneficiary], ["Came in by", (e) => e.source], ["Received", (e) => e.receivedOn], ["Status", (e) => e.status], ["Paid", (e) => (e.paid ? "Yes" : "No")],
      ["Total fees", (e) => App.total(e).toFixed(2)], ["Show report", (e) => e.report], ["Report processed", (e) => e.reportOn || ""], ["Handoff date", (e) => e.reportDelivery?.on || ""], ["Demo report filename", (e) => e.reportDelivery?.filename || ""], ["Manual handoff status", (e) => e.reportHandoffOverride?.status || ""], ["Manual handoff source", (e) => e.reportHandoffOverride?.source || ""], ["Manual handoff by", (e) => e.reportHandoffOverride?.by || ""], ["Manual handoff date", (e) => e.reportHandoffOverride?.on || ""], ["Manual handoff note", (e) => e.reportHandoffOverride?.note || ""], ["Reminders sent", (e) => (e.reminders || []).map((r) => r.on + " (" + r.by + ")").join("; ")], ["Shows", (e) => e.shows.map((s) => s.name + " (" + s.arba + ")").join("; ")]] },
    sanctions: { label: "Sanctions", rows: () => db().sanctions, cols: [
      ["Sanction #", (s) => s.number], ["ARBA #", (s) => s.arba], ["Prefix", (s) => s.prefix], ["Show", (s) => s.show], ["Type", (s) => s.type], ["Fee", (s) => s.fee.toFixed(2)],
      ["Host club", (s) => eClub(s.eventId)], ["Show date", (s) => (App.event(s.eventId) || {}).date], ["Came in by", (s) => (App.event(s.eventId) || {}).source], ["Issued", (s) => s.issuedOn], ["Show record", (s) => s.eventId]] },
    reports: { label: "Held reports", rows: () => db().orphanReports, cols: [
      ["ID", (r) => r.id], ["Host club", (r) => r.club], ["Show date", (r) => r.date], ["Received", (r) => r.receivedOn], ["Shows", (r) => r.shows], ["Status", (r) => (r.resolved ? "Released" : "Held: no sanction on file")]] },
    exhibitors: { label: "Show names", rows: () => db().exhibitors, cols: [
      ["Show name", (x) => x.name], ["State", (x) => x.state], ["Shows", (x) => x.shows], ["Last shown", (x) => x.lastShown],
      ["Linked membership", (x) => (x.householdId ? hName(x.householdId) : x.nonMember ? "Non-member" : "Not matched")]] },
    audit: { label: "Audit log", rows: () => db().audit, cols: [
      ["When", (a) => a.at.replace("T", " ").slice(0, 16)], ["Who", (a) => a.who], ["Action", (a) => a.action], ["Details", (a) => a.detail]] },
  };

  function csvCell(v) {
    const s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(key) {
    const ds = DATASETS[key];
    return [ds.cols.map((c) => csvCell(c[0])).join(",")].concat(ds.rows().map((r) => ds.cols.map((c) => csvCell(c[1](r))).join(","))).join("\r\n");
  }
  const stamp = () => App.db.club.abbr + "-" + App.today();

  V.records = (key) => {
    if (key && DATASETS[key]) App.ui.ds = key;
    if (!DATASETS[App.ui.ds]) App.ui.ds = "sanctions";
    const k = App.ui.ds, ds = DATASETS[k], rows = ds.rows();
    const checks = B.runChecks(db(), App.today());
    const counts = { ok: 0, warn: 0, fail: 0 };
    checks.forEach((c) => counts[c.level]++);
    const icon = { ok: "✓", warn: "!", fail: "✕" };
    return { admin: true, area: "records", title: "Records & Audit", html: `
<div class="row" style="flex-wrap:wrap"><div><h1>Records &amp; Audit</h1><p class="demo-instruction">Everything the club has on file, cross-checked, and ready to download for an audit or to double-check.</p></div>
<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" data-act="dlAll">⬇ Download all (CSV)</a><a class="btn ghost" data-act="dlBackup">⬇ Full backup (JSON)</a>${App.auth?.enabled ? "" : '<label class="btn ghost" style="margin:0;color:var(--ink);font-size:15px">⬆ Restore<input type="file" accept=".json" style="display:none" onchange="App.restore(this)"></label>'}<a class="btn ghost" onclick="window.print()">🖨 Print</a></div></div>

<div class="card checks" style="margin-bottom:20px">
 <div class="row"><h2 style="margin:0">Records check</h2><div><span class="chip ok">${counts.ok} passed</span> ${counts.warn ? `<span class="chip warn">${counts.warn} to review</span>` : ""} ${counts.fail ? `<span class="chip bad">${counts.fail} problem${counts.fail > 1 ? "s" : ""}</span>` : ""}</div></div>
 <p class="sub" style="font-size:13px;margin:4px 0 8px">Run ${App.fmt(App.today())} across ${db().households.length} memberships, ${db().payments.length} payments, ${db().events.length} shows and ${db().sanctions.length} sanctions.</p>
 ${checks.map((c) => `<div class="chk"><div class="ico ${c.level}">${icon[c.level]}</div><div style="flex:1"><b>${esc(c.label)}</b><br><small style="color:var(--muted)">${esc(c.message)}</small>
 ${c.items.length ? `<details><summary>Show ${c.items.length}</summary><ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></details>` : ""}</div></div>`).join("")}
 <p class="no-print" style="margin:12px 0 0"><a class="btn sm ghost" data-act="dlChecks">⬇ Download this check (CSV)</a></p>
</div>

<div class="tabs ds-tabs no-print">${Object.entries(DATASETS).map(([key, d]) => `<a class="${k === key ? "on" : ""}" data-go="records/${key}">${d.label} (${d.rows().length})</a>`).join("")}</div>
<div class="toolbar no-print"><input placeholder="Search ${esc(ds.label.toLowerCase())}…" oninput="App.filterRows('#dsrows', this.value)"><a class="btn ghost" data-act="dlOne" data-key="${k}">⬇ Download ${esc(ds.label)} (CSV)</a></div>
<div class="card scroll" style="padding:0 10px"><table><thead><tr>${ds.cols.map((c) => `<th>${esc(c[0] === "Demo report filename" ? "Report filename" : c[0])}</th>`).join("")}</tr></thead><tbody id="dsrows">
${rows.map((r) => `<tr>${ds.cols.map((c) => `<td>${esc(c[1](r))}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${ds.cols.length}" class="sub">Nothing on file.</td></tr>`}
</tbody></table></div>
<p class="sub" style="font-size:13px;margin-top:12px">${rows.length} ${esc(ds.label.toLowerCase())} on file.</p><p class="demo-instruction">Downloads open in Excel or Google Sheets.</p>` };
  };

  App.actions.dlOne = (el) => {
    const key = el.dataset.key;
    App.download(`${stamp()}-${key}.csv`, toCSV(key));
    App.audit("Records downloaded", DATASETS[key].label + " (CSV)");
  };
  App.actions.dlAll = () => {
    const keys = Object.keys(DATASETS);
    keys.forEach((key, i) => setTimeout(() => App.download(`${stamp()}-${key}.csv`, toCSV(key)), i * 350));
    App.audit("Records downloaded", "All record sets (" + keys.length + " CSV files)");
    App.toast("Downloading " + keys.length + " files…");
  };
  App.actions.dlChecks = () => {
    const rows = B.runChecks(App.db, App.today());
    const csv = ["Check,Result,Summary,Details"].concat(rows.map((c) => [c.label, c.level, c.message, c.items.join("; ")].map(csvCell).join(","))).join("\r\n");
    App.download(`${stamp()}-records-check.csv`, csv);
    App.audit("Records downloaded", "Records check (CSV)");
  };
  App.actions.dlBackup = () => {
    const data = Object.assign({ _notice: "Rabbit Club Hub backup. A product of HopNcode and Warren Ledger. All rights reserved.", exportedAt: new Date().toISOString() }, App.db);
    App.download(`${stamp()}-backup.json`, JSON.stringify(data, null, 2), "application/json");
    App.audit("Records downloaded", "Full backup (JSON)");
  };
  App.restore = (input) => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        B.validateDatabase(data);
        if (!confirm(`Replace everything with the backup from ${data.exportedAt ? App.fmt(data.exportedAt.slice(0, 10)) : "that file"}?`)) return;
        delete data._notice; delete data.exportedAt;
        App.db = B.ensureWorkspaces(data);
        App.audit("Backup restored", file.name);
        App.toast("Backup restored");
        App.render();
      } catch (e) {
        App.reportError(e);
        App.toast("That file isn't a valid backup: " + e.message);
      }
    };
    reader.readAsText(file);
  };
  App.toCSV = toCSV;
})();
