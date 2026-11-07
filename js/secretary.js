/* Club secretary records; manual entry, not a connected Gmail inbox. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const key = () => App.workspace === "show" ? (App.ui.showClubId || App.db.showClubs[0]?.id) : "breed";
  const route = (scope) => scope === "breed" ? "secretary" : "showsecretary";
  const reply = (r) => `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent("Re: " + r.subject)}`;
  const roles = `<details class="card office-roles"><summary>Who is responsible for what?</summary>
<p>Guided by the supplied Beehive State RBA excerpts; each club must approve its own duties and permissions.</p>
<ul><li><b>Club secretary:</b> membership applications, club inquiries, accurate minutes and sharing minutes with members.</li>
<li><b>Show-entry secretary:</b> exhibitor entries and show-result reports are a separate show workflow; these excerpts do not define that contract.</li>
<li><b>Treasurer:</b> banking, financial records, budget and tax-report preparation. Payment records here are not a bank ledger.</li>
<li><b>President / vice president:</b> meetings, board leadership and annual record audit.</li>
<li><b>Directors:</b> awards/auction/raffle and funds handoff, social media, equipment, concessions, fundraising and venues within approved budgets.</li></ul>
<p>Directors keep their own reports and correspondence. The secretary is not automatically responsible for their work. No treasury, director tracking or role permissions are implemented here.</p></details>`;

  function desk(scopeKey) {
    const scope = B.officeScope(App.db, scopeKey), show = scope.workspace === "show";
    const inquiries = B.officeRows(App.db, scopeKey, "inquiries");
    const minutes = B.officeRows(App.db, scopeKey, "minutes");
    const editing = App.ui.officeEdit;
    const edit = editing?.key === scopeKey ? editing : null;
    const inquiry = edit?.kind === "inquiries" ? inquiries.find((r) => r.id === edit.id) : null;
    const minute = edit?.kind === "minutes" ? minutes.find((r) => r.id === edit.id) : null;
    return { workspace: scope.workspace, admin: !show, area: route(scopeKey), title: "Club secretary desk", html: `
<h1>Club secretary desk</h1><p class="sub">${esc(scope.name)} · memberships, inquiries and meeting minutes—not show-entry processing.</p>
${show ? `<div class="toolbar"><label for="office-club">Area club</label><select id="office-club" onchange="App.ui.showClubId=this.value;App.ui.officeEdit=null;App.render()">${App.db.showClubs.map((c) => `<option value="${esc(c.id)}" ${c.id === scopeKey ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>` : ""}
<div class="quick-actions office-links"><a class="btn sm ghost" href="#${show ? "showmembers" : "members"}" data-go="${show ? "showmembers" : "members"}">Club memberships</a>
${show ? '<a class="btn sm ghost" href="#showadmin" data-go="showadmin">Show operations</a><small>Area-club application review and roster editing are not built yet.</small>' : '<a class="btn sm ghost" href="#applications" data-go="applications">Membership applications</a>'}
<a class="btn sm ghost" href="#clubminutes/${esc(scopeKey)}" data-go="clubminutes/${esc(scopeKey)}">Member-view minutes</a></div>
<p class="note">Manual local records only—no Gmail inbox sync or automatic replies. Keep official Google documents during the trial; these are working copies unless your club approves otherwise. Use fictional test information, not confidential correspondence. Sharing is a demo view, not secure member-only access.</p>
<div class="grid g11 office-forms">
<form class="card" id="inquiry-form" data-scope="${esc(scopeKey)}" data-id="${esc(inquiry?.id || "")}" onsubmit="event.preventDefault();App.actions.saveInquiry()">
<h2>${inquiry ? "Edit inquiry" : "Log an inquiry"}</h2>
<div class="grid g11"><div><label for="inquiry-date">Received</label><input id="inquiry-date" name="date" type="date" required value="${esc(inquiry?.date || App.today())}"></div>
<div><label for="inquiry-status">Status</label><select id="inquiry-status" name="status">${["Open", "Resolved"].map((s) => `<option ${inquiry?.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div></div>
<div class="grid g11"><div><label for="inquiry-from">From</label><input id="inquiry-from" name="from" required maxlength="200" value="${esc(inquiry?.from || "")}"></div>
<div><label for="inquiry-email">Reply email (optional)</label><input id="inquiry-email" name="email" type="email" maxlength="254" value="${esc(inquiry?.email || "")}"></div></div>
<label for="inquiry-subject">Subject</label><input id="inquiry-subject" name="subject" required maxlength="200" value="${esc(inquiry?.subject || "")}">
<label for="inquiry-notes">Notes / follow-up</label><textarea id="inquiry-notes" name="notes" rows="3" maxlength="10000">${esc(inquiry?.notes || "")}</textarea>
<div class="quick-actions"><button class="btn sm" type="submit">Save inquiry</button>${inquiry ? '<button class="btn sm ghost" type="button" data-act="cancelOfficeEdit">Cancel edit</button>' : ""}</div></form>
<form class="card" id="minutes-form" data-scope="${esc(scopeKey)}" data-id="${esc(minute?.id || "")}" onsubmit="event.preventDefault();App.actions.saveMinutes()">
<h2>${minute ? "Edit minutes draft" : "Draft meeting minutes"}</h2>
<div class="grid g11"><div><label for="minutes-date">Meeting date</label><input id="minutes-date" name="date" type="date" required value="${esc(minute?.date || App.today())}"></div>
<div><label for="minutes-title">Meeting title</label><input id="minutes-title" name="title" required maxlength="200" value="${esc(minute?.title || "")}"></div></div>
<label for="minutes-body">Minutes</label><textarea id="minutes-body" name="body" required rows="9" maxlength="20000">${esc(minute?.body || "")}</textarea>
<small>Save privately as a draft. Share a reviewed copy separately below. Unshare before editing shared minutes.</small>
<div class="quick-actions"><button class="btn sm" type="submit">Save draft</button>${minute ? '<button class="btn sm ghost" type="button" data-act="cancelOfficeEdit">Cancel edit</button>' : ""}</div></form>
</div>
<div class="grid g11 office-lists">
<section class="card"><h2>Inquiries · ${inquiries.filter((r) => r.status === "Open").length} open</h2>${inquiries.map((r) => `<details><summary>${esc(r.subject)} · ${esc(r.status)}</summary><p>${esc(r.from)} · ${App.fmt(r.date)}</p><p class="office-text">${esc(r.notes)}</p><div class="quick-actions"><button class="btn sm ghost" data-act="editOffice" data-kind="inquiries" data-id="${esc(r.id)}">Edit / update status</button>${r.email ? `<a class="btn sm ghost" href="${esc(reply(r))}">Open reply draft</a>` : ""}</div><small>Opening a draft does not send it or resolve this inquiry.</small></details>`).join("") || '<p class="sub">No inquiries logged for this club.</p>'}</section>
<section class="card"><h2>Meeting minutes</h2>${minutes.map((r) => `<details><summary>${esc(r.title)} · ${r.published ? "Shared with members (demo)" : "Draft"}</summary><p>${App.fmt(r.date)}</p><p class="office-text">${esc(r.body)}</p><div class="quick-actions">${!r.published ? `<button class="btn sm ghost" data-act="editOffice" data-kind="minutes" data-id="${esc(r.id)}">Edit draft</button>` : ""}<button class="btn sm ghost" data-act="shareOfficeMinutes" data-id="${esc(r.id)}">${r.published ? "Unshare" : "Share with members (demo)"}</button><button class="btn sm ghost" data-act="downloadMinutes" data-id="${esc(r.id)}">Download text</button></div></details>`).join("") || '<p class="sub">No minutes drafted for this club.</p>'}</section>
</div>${roles}` };
  }
  V.secretary = () => desk("breed");
  V.showsecretary = () => desk(App.ui.showClubId || App.db.showClubs[0]?.id);

  function save(kind, selector) {
    const form = App.$(selector);
    if (!form.reportValidity()) return;
    try {
      const input = Object.fromEntries(new FormData(form));
      const record = B.saveOfficeRecord(App.db, form.dataset.scope, kind, input, form.dataset.id || null);
      App.audit("Club secretary record saved", `${B.officeScope(App.db, form.dataset.scope).name} · ${kind} · ${record.id}`);
      App.ui.officeEdit = null;
      App.toast(kind === "minutes" ? "Minutes draft saved locally; not shared or emailed." : "Inquiry saved locally; no email sent.");
      App.render();
    } catch (error) { App.toast(error.message); }
  }
  App.actions.saveInquiry = () => save("inquiries", "#inquiry-form");
  App.actions.saveMinutes = () => save("minutes", "#minutes-form");
  App.actions.cancelOfficeEdit = () => { App.ui.officeEdit = null; App.render(); };
  App.actions.editOffice = (el) => {
    App.ui.officeEdit = { key: key(), kind: el.dataset.kind, id: el.dataset.id };
    App.render();
    App.$(el.dataset.kind === "minutes" ? "#minutes-title" : "#inquiry-subject").focus();
  };
  App.actions.shareOfficeMinutes = (el) => {
    try {
      const scopeKey = key(), row = B.officeRows(App.db, scopeKey, "minutes").find((r) => r.id === el.dataset.id);
      if (!row) throw new Error("Minutes not found for this club.");
      const published = !row.published;
      if (!confirm(published ? "Share this reviewed copy in the demo member view? There is no secure member-only access. No email will be sent." : "Remove this copy from the demo member view?")) return;
      B.shareMinutes(App.db, scopeKey, row.id, published);
      App.audit(published ? "Minutes shared in demo" : "Minutes unshared", `${B.officeScope(App.db, scopeKey).name} · ${row.id}`);
      App.toast(published ? "Minutes visible in the demo member view; no email sent." : "Minutes returned to draft.");
      App.render();
    } catch (error) { App.toast(error.message); }
  };
  App.actions.downloadMinutes = (el) => {
    try {
      const row = B.officeRows(App.db, key(), "minutes").find((r) => r.id === el.dataset.id);
      if (!row) throw new Error("Minutes not found for this club.");
      App.download(`minutes-${row.id}.txt`, `${B.officeScope(App.db, key()).name}\n${row.title}\n${row.date}\n${row.published ? "Shared demo copy" : "Draft"}\n\n${row.body}`, "text/plain;charset=utf-8");
    } catch (error) { App.toast(error.message); }
  };
  V.clubminutes = (scopeKey = "breed") => {
    try {
      const scope = B.officeScope(App.db, scopeKey);
      const rows = B.officeRows(App.db, scopeKey, "minutes", true).slice().sort((a, b) => b.date.localeCompare(a.date));
      return { workspace: "member", area: "clubminutes", title: "Club minutes", html: `<h1>Club minutes</h1><p class="sub">Shared copies only. Drafts and secretary inquiries do not appear in this view. This demo has no secure member-only access.</p>
<div class="toolbar"><label for="minutes-club">Club</label><select id="minutes-club" onchange="App.go('clubminutes/'+this.value)">${[["breed", App.db.club.name], ...App.db.showClubs.map((c) => [c.id, c.name])].map(([id, name]) => `<option value="${esc(id)}" ${id === scopeKey ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></div>
<h2>${esc(scope.name)}</h2>${rows.map((r) => `<article class="card office-lists"><h2>${esc(r.title)}</h2><p class="sub">${App.fmt(r.date)}</p><div class="office-text">${esc(r.body)}</div></article>`).join("") || '<p class="sub">No minutes shared by this club yet.</p>'}` };
    } catch (error) {
      return { workspace: "member", area: "clubminutes", title: "Club minutes", html: `<div class="err" role="alert">${esc(error.message)}</div><a href="#clubminutes" data-go="clubminutes">Choose a club</a>` };
    }
  };
})();
