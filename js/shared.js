/* Rabbit Club Hub: pages and actions that save to the shared PostgreSQL records.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const live = () => !!(App.auth?.enabled && App.auth.session && !App.auth.session.is_admin);
  const link = (route, label) => `<a href="#${esc(route)}" data-go="${esc(route)}">${label}</a>`;
  const sheet = (headings, rows, empty) => `<div class="card scroll sheet" tabindex="0" aria-label="Data table"><table><thead><tr>${headings.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${headings.length}">${empty}</td></tr>`}</tbody></table></div>`;
  const clubFor = (e) => db().breedClubs?.find((c) => c.id === e.breedClubId) || db().club;
  App.total = (e) => B.eventTotal(clubFor(e), e);
  App.fee = (e, s) => B.feeFor(clubFor(e), e, s);

  const replace = (name, fn) => {
    const original = App.actions[name];
    App.actions[name] = (...args) => (live() ? fn(...args) : original?.(...args));
  };
  const posted = (r) => db().pointEntries
    .filter((p) => p.personId === r.memberId && p.sanctionNumber === r.sanctionNumber && p.ear.toUpperCase() === r.ear.toUpperCase() && p.status === "Reviewed")
    .map((p) => `${esc(p.category)} ${p.points}`).join("<br>") || "Not posted yet";
  const resultCells = (r) => `<td>${esc(r.show)}<br><small>${esc(r.division)}</small></td><td class="mono">${esc(r.sanctionNumber)}</td><td>${esc(r.variety)}</td><td class="mono">${esc(r.ear)}</td><td>${esc(r.award)}</td><td>${r.rabbitCount} / ${r.exhibitorCount}</td><td>${posted(r)}</td>`;

  replace("sendRequest", async () => {
    if (!App.guardSteps("rq-steps")) return;
    const r = App.ui.rq;
    const shows = r.shows.filter((s) => s.name.trim() && s.arba.trim());
    if (!r.club || !r.eventPick || !shows.length) return App.toast("Choose a show and list at least one sanction with its ARBA #");
    const result = await App.workflow("requestSanction", {
      breedClubId: db().club.id, showId: r.eventPick, arbas: shows.map((s) => s.arba),
      name: r.name, email: r.email, beneficiary: r.beneficiary, pay: r.pay, from: r.from,
    });
    if (!result) return;
    App.ui.rq = null;
    delete App.ui.steps["rq-steps"];
    App.toast(r.pay === "Card (demo)" ? "Request saved. Payment form available under My sanctions." : "Request saved. Waiting for the check.");
    App.go("mysanctions");
  });

  const originalCard = App.actions.simulateCardPayment;
  App.actions.simulateCardPayment = async (form) => {
    const kind = form.dataset.kind;
    if (!live() || !["Sanction", "Membership"].includes(kind)) return originalCard(form);
    const fields = new FormData(form);
    const result = kind === "Sanction"
      ? await App.workflow("payRequest", { requestId: form.dataset.id, payer: fields.get("payer"), beneficiary: fields.get("beneficiary") })
      : await App.workflow("payMembership", { applicationId: form.dataset.id, payer: fields.get("payer"), beneficiary: fields.get("beneficiary") });
    if (!result) return;
    App.toast(kind === "Sanction" ? "Payment entry saved. Waiting for club approval." : "Payment entry saved. Waiting for club review.");
    App.render();
  };

  App.plans = (list) => (live() ? list.filter((plan) => !["Family", "Husband/Wife"].includes(plan)) : list);
  App.applyClub = () => {
    const d = App.db;
    if (!d.memberships) return;
    const m = d.memberships.find((x) => x.club_id === d.club.id);
    Object.assign(d.households[0], { active: !!m && m.active, plan: m?.plan || "Individual", region: m?.region || "Domestic", joined: m?.joined || "", expires: m?.expires || "" });
    d.applications = d.allApplications.filter((a) => a.clubKey !== "breed" || a.clubId === d.club.id);
  };

  replace("submitJoin", async () => {
    const j = App.ui.join;
    if (!App.guardSteps("join-steps")) return;
    if (!App.$("#join-form").reportValidity()) return;
    const result = await App.workflow("submitMembership", { ...j, breedClubId: db().club.id });
    if (!result) return;
    App.ui.join = null;
    delete App.ui.steps["join-steps"];
    App.toast("Application saved for this club.");
    App.go(j.clubKey === "breed" ? "memberships" : "welcome");
  });

  replace("reviewClubApplication", async (form) => {
    const f = Object.fromEntries(new FormData(form));
    const result = await App.workflow("reviewMembership", { id: form.dataset.id, decision: f.decision, method: f.method, ref: f.ref, targetHouseholdId: f.targetHouseholdId });
    if (!result) return;
    App.toast("Club review saved.");
    App.render();
  });

  replace("renew", async (el) => {
    const result = await App.workflow("renewMember", {
      id: el.dataset.id, years: App.$("#rnYears").value, plan: App.$("#rnPlan").value, region: App.$("#rnRegion").value,
      method: App.$("#rnMethod").value, ref: App.$("#rnRef").value.trim(),
    });
    if (!result) return;
    App.ui.renewing = null;
    App.toast("Renewed through " + App.fmt(result.expires));
    App.render();
  });

  replace("toggleActive", async (el) => {
    const result = await App.workflow("setMemberActive", { id: el.dataset.id });
    if (result) App.render();
  });

  replace("saveMember", async () => {
    const result = await App.workflow("addMember", { ...App.ui.nm });
    if (!result) return;
    App.ui.nm = null;
    delete App.ui.steps["member-steps"];
    App.toast("Member added");
    App.go("m/" + result.id);
  });

  replace("saveMemberAccount", async (form) => {
    if (!form.reportValidity()) return;
    const result = await App.workflow("saveMemberAccount", Object.fromEntries(new FormData(form)));
    if (!result) return;
    App.toast("Account information saved.");
    App.render();
  });

  replace("markPaid", async (el) => {
    const id = el.dataset.id;
    const result = await App.workflow("payRequest", { requestId: id, method: App.$("#pm-" + id).value, ref: App.$("#pr-" + id).value.trim() });
    if (!result) return;
    App.toast("Payment recorded. Ready to approve.");
    App.render();
  });

  replace("approve", async (el) => {
    const id = el.dataset.id;
    const result = await App.workflow("approveRequest", { requestId: id });
    if (!result) return;
    App.ui.highlight = db().sanctions.filter((s) => s.eventId === id).map((s) => s.id);
    App.ui.sTab = "all";
    App.toast(`Approved. ${result.numbers.length} numbers available in HostClubHub.`);
    App.go("sanctions");
  });

  replace("decline", async (el) => {
    const e = App.event(el.dataset.id);
    if (!e || !confirm(`Decline the request for ${e.club}?`)) return;
    const result = await App.workflow("declineRequest", { requestId: e.id });
    if (result) App.render();
  });

  replace("publishShow", async () => {
    const p = App.ui.publish;
    if (!App.guardSteps("publish-steps")) return;
    if (!App.$("#publish-form").reportValidity()) return;
    const result = await App.workflow("publishShow", { date: p.date, city: p.city, state: p.state, shows: p.shows });
    if (!result) return;
    App.ui.publish = null;
    delete App.ui.steps["publish-steps"];
    App.toast("Show published. Members can now find these ARBA numbers.");
    App.go("showadmin");
  });

  replace("saveSettings", async () => {
    const result = await App.workflow("saveSettings", { prefix: App.$("#setPrefix").value, open: App.$("#setOpen").value, youth: App.$("#setYouth").value });
    if (!result) return;
    App.toast("Settings saved");
    App.render();
  });

  replace("savePayments", async () => {
    const result = await App.workflow("saveSettings", { payments: {
      PayPal: App.$("#setPayPal").value, Venmo: App.$("#setVenmo").value, Zelle: App.$("#setZelle").value,
      checkTo: App.$("#setCheckTo").value, mail: App.$("#setMail").value,
    } });
    if (!result) return;
    App.toast("Payment options saved");
    App.render();
  });

  replace("savePoints", async (form) => {
    const result = await App.workflow("savePoint", { ...Object.fromEntries(new FormData(form)), id: form.dataset.id || "" });
    if (!result) return;
    App.ui.pointPrefill = null;
    App.go("clubpoints/" + result.category);
    App.toast("Points saved");
  });

  replace("submitEntry", async () => {
    if (!App.guardSteps("entry-steps")) return;
    if (!App.$("#rabbit-entry-form").reportValidity()) return;
    const draft = App.captureEntryDraft();
    const result = await App.workflow("submitRegistration", { catalogId: draft.catalogId, exhibitorId: draft.exhibitorId, email: draft.email, rabbits: draft.rabbits });
    if (!result) return;
    App.ui.entryDraft = null;
    delete App.ui.steps["entry-steps"];
    App.toast("Registration saved for show-secretary review.");
    App.go("registershows");
  });

  replace("withdrawEntry", async (el) => {
    if (!confirm("Withdraw this registration?")) return;
    const result = await App.workflow("withdrawRegistration", { id: el.dataset.id });
    if (result) App.render();
  });

  replace("recordEntryPayment", async (form) => {
    const fields = Object.fromEntries(new FormData(form));
    const result = await App.workflow("recordEntryPayment", { id: form.dataset.id, amount: fields.amount, method: fields.method, ref: fields.ref });
    if (!result) return;
    App.toast("Receipt recorded for this entry.");
    App.refreshHostEntry(form);
  });

  replace("reviewEntry", async (form) => {
    const fields = Object.fromEntries(new FormData(form));
    const result = await App.workflow("reviewRegistration", { id: form.dataset.id, status: fields.status, note: fields.note });
    if (!result) return;
    App.toast("Review saved. MemberClubHub can see it.");
    App.refreshHostEntry(form);
  });

  replace("toggleShowEntries", async (el) => {
    const result = await App.workflow("toggleShowEntries", { id: el.dataset.id });
    if (result) App.render();
  });

  replace("saveHostContact", async (form) => {
    const result = await App.workflow("saveHostContact", { ...Object.fromEntries(new FormData(form)), kind: form.dataset.kind, id: form.dataset.id || "" });
    if (!result) return;
    App.ui.hostContact = null;
    App.render();
  });

  replace("simulateJudgeVerification", async (el) => {
    const result = await App.workflow("verifyJudge", { id: el.dataset.id });
    if (!result) return;
    App.toast("Verification entry saved.");
    App.render();
  });

  replace("addJudgingDate", async (form) => {
    const result = await App.workflow("addJudgingDate", Object.fromEntries(new FormData(form)));
    if (result) App.render();
  });

  replace("saveHostSettings", async (form) => {
    const result = await App.workflow("saveHostSettings", Object.fromEntries(new FormData(form)));
    if (!result) return;
    App.toast("Dues, entry fee and voting link saved for this host club.");
    App.go("showmembers");
  });

  const toBase64 = async (file) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  replace("handoffReport", async () => {
    const upload = App.ui.reportUpload;
    if (!upload || upload.sending) return;
    const box = App.$("#report-transfer"), progress = App.$("#report-transfer-progress"), message = App.$("#report-transfer-result");
    const dialog = App.$("#report-upload-dialog");
    if (!upload.file) {
      box.hidden = false;
      progress.hidden = true;
      message.hidden = false;
      message.textContent = "Choose a report file before sending.";
      return;
    }
    upload.sending = true;
    dialog.querySelectorAll("button,input,textarea,select").forEach((control) => { control.disabled = true; });
    App.$("#report-upload-send").hidden = true;
    box.hidden = false;
    progress.hidden = false;
    message.hidden = true;
    const result = await App.workflow("uploadReport", { requestId: upload.eventId, filename: upload.file.name, data: await toBase64(upload.file) });
    upload.sending = false;
    progress.hidden = true;
    message.hidden = false;
    if (!result) {
      dialog.querySelectorAll("button,input,textarea,select").forEach((control) => { control.disabled = false; });
      App.$("#report-upload-send").hidden = false;
      message.textContent = "Failed to send: " + (App.lastError || "Try again.");
      return;
    }
    upload.refreshOnClose = true;
    message.textContent = "Report sent to the breed club.";
    App.$("#report-upload-close").disabled = false;
  });

  replace("updateReportHandoff", async (form) => {
    const result = await App.workflow("updateReportHandoff", { id: form.dataset.id, status: form.elements.status.value, note: form.elements.note.value });
    if (!result) return;
    App.toast("Handoff status saved.");
    App.render();
  });

  replace("reportIn", async (el) => {
    const result = await App.workflow("markReportProcessed", { id: el.dataset.id });
    if (!result) return;
    App.toast("Report status marked processed.");
    App.render();
  });

  replace("saveManual", async () => {
    const m = App.ui.ms;
    m.shows = m.shows.filter((s) => s.name.trim() || s.arba.trim());
    let draftError = "";
    if (m.payStatus === "received" && m.sendEmail) {
      try { App.sanctionConfirmationDraft(m); } catch (error) { draftError = error.message; }
    }
    const result = draftError ? null : await App.workflow("saveManualSanction", m);
    if (!result) {
      m.errors = [draftError || App.lastError || "The sanction could not be saved."];
      if (!m.shows.length) m.shows.push({ name: "", type: "Open", arba: "" });
      return App.render();
    }
    const received = m.payStatus === "received", draft = { ...m };
    App.ui.ms = null;
    if (!received) {
      App.toast("Saved. It's waiting in Requests until payment arrives.");
      return App.go("requests");
    }
    App.ui.highlight = db().sanctions.filter((s) => s.eventId === result.id).map((s) => s.id);
    App.ui.sTab = "all";
    App.toast(`${result.issued.length} sanction${result.issued.length > 1 ? "s" : ""} issued and saved`);
    App.go("sanctions");
    if (draft.sendEmail) App.openEmailDraft(App.sanctionConfirmationDraft(draft));
  });

  App.actions.chooseRequestClub = (id) => {
    const club = db().breedClubs?.find((c) => c.id === id);
    if (!club) return;
    db().club = club;
    App.ui.breedClubId = id;
    App.applyClub();
    App.render();
  };

  /* ---------- Host: enter show outcomes ---------- */
  const hostEvent = (id) => [...db().events, ...db().demoBreedClubs.flatMap((b) => b.events)].find((e) => e.id === id);
  const sanctionNumber = (e, arba) => [...db().sanctions, ...db().demoBreedClubs.flatMap((b) => b.sanctions)].find((s) => s.eventId === e.id && s.arba === arba)?.number || arba;
  const blankRow = (e) => ({ memberId: "", arba: e.shows[0].arba, variety: "", ear: "", award: "", rabbitCount: "", exhibitorCount: "" });
  const hostView = (html, title) => ({ workspace: "show", admin: false, area: "showadmin", html, title });

  V.showoutcomes = (id) => {
    const e = hostEvent(id);
    if (!e || e.status !== "sanctioned") return hostView('<h1>Show not found</h1><p><a href="#showadmin" data-go="showadmin">Back to shows</a></p>', "Show outcomes");
    const draft = App.ui.outcomes?.requestId === id ? App.ui.outcomes : (App.ui.outcomes = { requestId: id, rows: [blankRow(e)] });
    const field = (i, key, label, extra = "") => `<label>${label}<input required ${extra} value="${esc(draft.rows[i][key])}" oninput="App.ui.outcomes.rows[${i}].${key}=this.value"></label>`;
    const saved = db().showResults.filter((r) => r.requestId === id);
    return hostView(`<h1>Show outcomes</h1><p class="sub">${esc(e.club)} · ${App.fmt(e.date)} · ${esc(e.city)}, ${esc(e.state)} · ${esc(e.breedClubName)}</p>
<form id="outcomes-form" onsubmit="event.preventDefault();App.actions.sendOutcomes()">
${draft.rows.map((row, i) => `<div class="card"><div class="grid g3">
<label>Exhibitor<select required onchange="App.ui.outcomes.rows[${i}].memberId=this.value"><option value="">Choose exhibitor...</option>${db().exhibitors.map((x) => `<option value="${esc(x.id)}" ${x.id === row.memberId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
<label>Show<select onchange="App.ui.outcomes.rows[${i}].arba=this.value">${e.shows.map((s) => `<option value="${esc(s.arba)}" ${s.arba === row.arba ? "selected" : ""}>${esc(s.name)} · ${esc(s.type)} · ${esc(sanctionNumber(e, s.arba))}</option>`).join("")}</select></label>
${field(i, "variety", "Variety", 'maxlength="100"')}${field(i, "ear", "Ear #", 'maxlength="100"')}${field(i, "award", "Placement / award", 'maxlength="100"')}
${field(i, "rabbitCount", "Rabbits in breed", 'type="number" min="1" step="1"')}${field(i, "exhibitorCount", "Exhibitors in breed", 'type="number" min="1" step="1"')}
</div>${draft.rows.length > 1 ? `<button type="button" class="btn sm ghost" data-act="removeOutcomeRow" data-index="${i}">Remove result</button>` : ""}</div>`).join("")}
<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addOutcomeRow">+ Add another result</button><button class="btn sm" type="submit">Send show outcomes</button>${link("showadmin", "Back to shows")}</div></form>
<h2 class="section-title">Outcomes already sent</h2>${sheet(["Exhibitor", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points"], saved.map((r) => `<tr><td>${esc(r.member)}</td>${resultCells(r)}</tr>`).join(""), "No outcomes sent for this show yet.")}`, "Show outcomes");
  };
  App.actions.addOutcomeRow = () => {
    const e = hostEvent(App.ui.outcomes?.requestId);
    if (!e) return;
    App.ui.outcomes.rows.push(blankRow(e));
    App.render();
  };
  App.actions.removeOutcomeRow = (el) => {
    App.ui.outcomes.rows.splice(Number(el.dataset.index), 1);
    App.render();
  };
  App.actions.sendOutcomes = async () => {
    if (!App.$("#outcomes-form").reportValidity()) return;
    const draft = App.ui.outcomes;
    const result = await App.workflow("enterOutcomes", { requestId: draft.requestId, rows: draft.rows });
    if (!result) return;
    App.ui.outcomes = null;
    App.toast(`${result.saved} result${result.saved === 1 ? "" : "s"} sent to the breed club and exhibitors.`);
    App.go("showadmin");
  };

  /* ---------- Breed club: received show reports ---------- */
  V.showreports = () => {
    App.ui.pointPrefill = null;
    const results = db().showResults || [];
    const groups = [...new Set(results.map((r) => r.requestId))].map((id) => results.filter((r) => r.requestId === id));
    return { admin: true, area: "showreports", title: "Show reports", html: `<h1>Show reports</h1><p class="sub">Outcomes entered by host clubs.</p>
${groups.map((rows) => `<div class="card"><h2>${esc(rows[0].hostClub)} · ${App.fmt(rows[0].date)}</h2><p class="sub">${esc(rows[0].city)}, ${esc(rows[0].state)} · received ${App.fmt(rows[0].enteredOn)}</p>
${sheet(["Exhibitor", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points", ""], rows.map((r) => `<tr><td>${esc(r.member)}</td>${resultCells(r)}<td><a data-act="pointsFromResult" data-id="${esc(r.id)}">Enter points</a></td></tr>`).join(""), "")}</div>`).join("") || '<div class="card"><p class="sub" style="margin:0">No show reports received yet.</p></div>'}` };
  };
  App.actions.pointsFromResult = (el) => {
    const r = (db().showResults || []).find((x) => x.id === el.dataset.id);
    if (!r) return;
    App.ui.pointPrefill = {
      personId: r.memberId, sanctionNumber: r.sanctionNumber, ear: r.ear, award: r.award, rabbitCount: r.rabbitCount,
      exhibitorCount: r.exhibitorCount, source: `Show report · ${r.hostClub} · ${r.date}`, ...(["Black", "Blue"].includes(r.variety) ? { variety: r.variety } : {}),
    };
    App.go("pointentry");
  };

  /* ---------- Member: my show reports ---------- */
  V.myresults = () => {
    const results = db().showResults || [];
    return { admin: false, area: "myresults", title: "Show reports", html: `<h1>My show reports</h1>${App.memberNav("myresults")}
${sheet(["Date", "Host club", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points"],
      results.map((r) => `<tr><td>${App.fmt(r.date)}</td><td>${esc(r.hostClub)}<br><small>${esc(r.breedClub)}</small></td>${resultCells(r)}</tr>`).join(""), "No show reports yet.")}
<p>${link("points", "View my points and Sweepstakes totals")}</p>` };
  };
})();
