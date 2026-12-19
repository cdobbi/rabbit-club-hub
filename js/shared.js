/* Rabbit Club Hub: pages and actions that save to the shared PostgreSQL records.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const live = () => !!(App.auth?.enabled && App.auth.session && (!App.auth.session.is_admin || App.auth.session.club_id));
  const link = (route, label) => `<a href="#${esc(route)}" data-go="${esc(route)}">${label}</a>`;
  const sheet = (headings, rows, empty) => `<div class="card scroll sheet" tabindex="0" aria-label="Data table"><table><thead><tr>${headings.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${headings.length}">${empty}</td></tr>`}</tbody></table></div>`;
  const clubFor = (e) => db().breedClubs?.find((c) => c.id === e.breedClubId) || db().club;
  App.total = (e) => B.eventTotal(clubFor(e), e);
  App.fee = (e, s) => B.feeFor(clubFor(e), e, s);

  const replace = (name, fn) => {
    const original = App.actions[name];
    App.actions[name] = (...args) => (live() ? fn(...args) : original?.(...args));
  };
  const sanctionOf = (r) => r.sanctionNumber || db().sanctions?.find((s) => s.arba === r.arba)?.number || "";
  const posted = (r) => db().pointEntries
    .filter((p) => p.personId === r.memberId && p.sanctionNumber === sanctionOf(r) && p.ear.toUpperCase() === r.ear.toUpperCase() && p.status === "Reviewed")
    .map((p) => `${esc(p.category)} ${p.points}`).join("<br>") || "Not posted yet";
  const mark = (logo) => logo ? `<img class="club-mark" src="${esc(logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  const resultCells = (r) => `<td>${esc(r.show)}<br><small>${esc(r.division)}</small></td><td class="mono">${esc(sanctionOf(r))}</td><td>${esc(r.variety)}</td><td class="mono">${esc(r.ear)}</td><td>${esc(r.award)}</td><td>${r.rabbitCount} / ${r.exhibitorCount}</td><td>${posted(r)}</td>`;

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
    const application = kind === "Membership" ? (db().allApplications || db().applications).find((item) => item.id === form.dataset.id) : null;
    if (App.auth.session.is_test && (kind === "Sanction" || !application?.clubKey || application.clubKey === "breed")) {
      const button = form.querySelector("button");
      button.disabled = true;
      try {
        const result = await App.accountRequest("stripe/checkout", { kind: kind.toLowerCase(), id: form.dataset.id });
        window.location.assign(result.url);
      } catch (error) {
        App.reportError(error);
        App.toast(error.message);
        button.disabled = false;
      }
      return;
    }
    const fields = new FormData(form);
    const result = kind === "Sanction"
      ? await App.workflow("payRequest", { requestId: form.dataset.id, payer: fields.get("payer"), beneficiary: fields.get("beneficiary") })
      : await App.workflow("payMembership", { applicationId: form.dataset.id, payer: fields.get("payer"), beneficiary: fields.get("beneficiary") });
    if (!result) return;
    App.toast(kind === "Sanction" ? (result.autoApproved ? "Payment received. Your sanction was approved automatically." : "Payment entry saved. Waiting for club approval.") : "Payment entry saved. Waiting for club review.");
    App.render();
  };

  App.actions.connectStripeSandbox = async () => {
    try {
      const result = await App.accountRequest("stripe/onboard", {});
      window.location.assign(result.url);
    } catch (error) {
      App.reportError(error);
      App.toast(error.message);
    }
  };

  App.plans = (list) => list;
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
    App.go("memberships");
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
    App.toast(result.autoApproved ? "Payment recorded. Sanction approved automatically." : result.review ? "Payment recorded. " + result.review : "Payment recorded. Ready to approve.");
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
    let payments;
    try { payments = App.readPayOptions("set"); } catch (error) { return App.toast(error.message); }
    const result = await App.workflow("saveSettings", { payments });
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
    const result = draft.editId
      ? await App.workflow("updateRegistration", { id: draft.editId, exhibitorId: draft.exhibitorId, email: draft.email, rabbits: draft.rabbits })
      : await App.workflow("submitRegistration", { catalogId: draft.catalogId, exhibitorId: draft.exhibitorId, email: draft.email, rabbits: draft.rabbits });
    if (!result) return;
    App.ui.entryDraft = null;
    delete App.ui.steps["entry-steps"];
    App.toast(draft.editId ? "Entry updated. It is waiting for the show secretary's review again." : "Registration saved for show-secretary review.");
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
    if (result.email === "sent") App.toast("Review saved. The exhibitor was alerted and emailed.");
    else {
      App.toast("Review saved. MemberClubHub can see it.");
      alert(`The review was saved and the exhibitor will see an alert in MemberClubHub, but the email was ${result.email === "not-configured" ? "not sent because email is not set up on the server" : "not sent because delivery failed"}. Please contact the exhibitor another way.`);
    }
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
    let payments;
    try { payments = App.readPayOptions("hset"); } catch (error) { return App.toast(error.message); }
    const result = await App.workflow("saveHostSettings", { ...Object.fromEntries(new FormData(form)), payments });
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
    let result = await App.workflow("enterOutcomes", { requestId: draft.requestId, rows: draft.rows });
    if (result?.duplicates) {
      const list = result.duplicates.map((i) => {
        const row = draft.rows[i];
        return `Row ${i + 1}: ${db().exhibitors.find((x) => x.id === row.memberId)?.name || "Exhibitor"} · ear ${String(row.ear).toUpperCase()} · ${row.variety} · ${row.award}`;
      }).join("\n");
      if (!window.confirm(`These results match a result already entered. Please double-check whether they are duplicates:\n\n${list}\n\nSelect OK only if they are not duplicates and should be saved as separate results.`)) return;
      result = await App.workflow("enterOutcomes", { requestId: draft.requestId, rows: draft.rows, confirmedDuplicates: result.duplicates });
      if (result?.duplicates) return App.toast("Other results now match an existing result. Review them and send again.");
    }
    if (!result) return;
    App.ui.outcomes = null;
    const e = hostEvent(draft.requestId);
    const emails = [...new Set(db().registrations.filter((r) => e && r.catalogId === e.catalogId && r.status !== "Withdrawn" && r.email).map((r) => r.email))];
    if (emails.length) {
      const lines = [`Hello,`, "", `${e.club} has posted results for the show on ${App.fmt(e.date)}:`, "", ...draft.rows.map((r) => `${r.award} · ear ${String(r.ear).toUpperCase()} · ${r.variety}`), "", `Thank you for showing with us.`, e.club];
      setTimeout(() => featureNotice(`<p>Results are saved. Email the exhibitors who entered this show; your email app opens with the message already written.</p><p><a class="btn" href="${esc(App.mailTo("", `Results from ${e.club}`, lines, emails))}">Email the exhibitors</a></p>`, "Results saved"), 300);
    }
    App.toast(`${result.saved} result${result.saved === 1 ? "" : "s"} sent to the breed club and exhibitors.${result.pointsPosted ? ` ${result.pointsPosted} sweeps points row${result.pointsPosted === 1 ? "" : "s"} posted automatically.` : ""}${result.pointsForReview ? ` ${result.pointsForReview} result${result.pointsForReview === 1 ? " needs" : "s need"} points review by the breed club.` : ""}`);
    App.go("showadmin");
  };

  /* ---------- Host: breed clubs that are not on Club Hub yet ---------- */
  const unlistedClubs = () => db().unlistedBreedClubs || [];
  const selectedUnlisted = () => unlistedClubs().find((c) => "unlisted:" + c.id === App.ui.hostBreedClubId);
  const resultsFor = (id) => (db().showResults || []).filter((r) => r.unlistedId === id);
  App.unlistedSelected = () => live() && (App.ui.hostBreedClubId === "__new" || !!selectedUnlisted());
  App.unlistedPanel = () => {
    if (!live()) return "";
    if (App.ui.hostBreedClubId === "__new") {
      return `<form id="unlisted-form" class="card" onsubmit="event.preventDefault();App.actions.addUnlistedBreedClub()"><div class="grid g3">
<label>Breed club name<input id="unlisted-name" required maxlength="200" value="${esc(App.ui.unlistedName || "")}"></label><label>Secretary's name<input id="unlisted-secretary" required maxlength="200"></label><label>Secretary's email<input id="unlisted-email" type="email" required maxlength="254"></label></div>
<button class="btn sm" type="submit">Save breed club</button></form>`;
    }
    const club = selectedUnlisted();
    if (!club) return "";
    return `<div class="card"><h2>${mark((db().nationalClubs || []).find((n) => n.id === club.nationalId)?.logo)}${esc(club.name)}</h2>${club.nationalId ? "" : `<p>Secretary: ${esc(club.secretary)} · <a href="mailto:${esc(club.email)}">${esc(club.email)}</a></p>`}${nationalDetails(club)}
<div class="quick-actions"><a class="btn sm" data-go="unlistedoutcomes/${esc(club.id)}">Enter show outcomes</a><button type="button" class="btn sm ghost" data-act="emailUnlistedReport" data-id="${esc(club.id)}">Email report</button></div></div>
${sheet(["Date", "Show / division", "Exhibitor", "Variety", "Ear #", "Award", "Rabbits / exhibitors"],
      resultsFor(club.id).map((r) => `<tr><td>${App.fmt(r.date)}</td><td>${esc(r.show)}<br><small>${esc(r.division)}</small></td><td>${esc(r.member)}</td><td>${esc(r.variety)}</td><td class="mono">${esc(r.ear)}</td><td>${esc(r.award)}</td><td>${r.rabbitCount} / ${r.exhibitorCount}</td></tr>`).join(""), "No outcomes entered for this breed club yet.")}`;
  };
  App.actions.addUnlistedBreedClub = async () => {
    if (!App.$("#unlisted-form").reportValidity()) return;
    const result = await App.workflow("addUnlistedBreedClub", { name: App.$("#unlisted-name").value, secretary: App.$("#unlisted-secretary").value, email: App.$("#unlisted-email").value });
    if (!result) return;
    App.ui.unlistedName = "";
    App.ui.hostBreedClubId = "unlisted:" + result.id;
    App.toast("Breed club saved.");
    App.render();
  };

  V.unlistedoutcomes = (id) => {
    const club = unlistedClubs().find((c) => c.id === id);
    if (!club) return hostView('<h1>Breed club not found</h1><p><a href="#showadmin" data-go="showadmin">Back to shows</a></p>', "Show outcomes");
    const shows = db().showCatalog.filter((s) => s.date <= App.today() && s.shows.length);
    const draft = App.ui.unlistedOutcomes?.unlistedId === id ? App.ui.unlistedOutcomes : (App.ui.unlistedOutcomes = { unlistedId: id, showId: shows[0]?.id || "", rows: [] });
    const show = shows.find((s) => s.id === draft.showId) || shows[0];
    if (show) draft.showId = show.id;
    if (show && !draft.rows.length) draft.rows.push(blankRow(show));
    const path = "App.ui.unlistedOutcomes.rows";
    const field = (i, key, label, extra = "") => `<label>${label}<input required ${extra} value="${esc(draft.rows[i][key])}" oninput="${path}[${i}].${key}=this.value"></label>`;
    if (!show) return hostView(`<h1>Show outcomes</h1><p class="sub">${esc(club.name)}</p><p>No published shows on or before today.</p><p><a href="#showadmin" data-go="showadmin">Back to shows</a></p>`, "Show outcomes");
    return hostView(`<h1>Show outcomes</h1><p class="sub">${esc(club.name)}</p>
<form id="unlisted-outcomes-form" onsubmit="event.preventDefault();App.actions.sendUnlistedOutcomes()">
<div class="card"><label>Show<select onchange="App.actions.chooseUnlistedShow(this.value)">${shows.map((s) => `<option value="${esc(s.id)}" ${s.id === show.id ? "selected" : ""}>${App.fmt(s.date)} · ${esc(s.city)}, ${esc(s.state)} · ${esc(s.shows.map((x) => x.name).join(", "))}</option>`).join("")}</select></label></div>
${draft.rows.map((row, i) => `<div class="card"><div class="grid g3">
<label>Exhibitor<select required onchange="${path}[${i}].memberId=this.value"><option value="">Choose exhibitor...</option>${db().exhibitors.map((x) => `<option value="${esc(x.id)}" ${x.id === row.memberId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
<label>Show<select onchange="${path}[${i}].arba=this.value">${show.shows.map((s) => `<option value="${esc(s.arba)}" ${s.arba === row.arba ? "selected" : ""}>${esc(s.name)} · ${esc(s.type)} · ${esc(s.arba)}</option>`).join("")}</select></label>
${field(i, "variety", "Variety", 'maxlength="100"')}${field(i, "ear", "Ear #", 'maxlength="100"')}${field(i, "award", "Placement / award", 'maxlength="100"')}
${field(i, "rabbitCount", "Rabbits in breed", 'type="number" min="1" step="1"')}${field(i, "exhibitorCount", "Exhibitors in breed", 'type="number" min="1" step="1"')}
</div>${draft.rows.length > 1 ? `<button type="button" class="btn sm ghost" data-act="removeUnlistedRow" data-index="${i}">Remove result</button>` : ""}</div>`).join("")}
<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addUnlistedRow">+ Add another result</button><button class="btn sm" type="submit">Save show outcomes</button>${link("showadmin", "Back to shows")}</div></form>`, "Show outcomes");
  };
  App.actions.chooseUnlistedShow = (id) => {
    const draft = App.ui.unlistedOutcomes, show = db().showCatalog.find((s) => s.id === id);
    if (!draft || !show) return;
    draft.showId = id;
    draft.rows.forEach((row) => { if (!show.shows.some((s) => s.arba === row.arba)) row.arba = show.shows[0].arba; });
    App.render();
  };
  App.actions.addUnlistedRow = () => {
    const show = db().showCatalog.find((s) => s.id === App.ui.unlistedOutcomes?.showId);
    if (!show) return;
    App.ui.unlistedOutcomes.rows.push(blankRow(show));
    App.render();
  };
  App.actions.removeUnlistedRow = (el) => {
    App.ui.unlistedOutcomes.rows.splice(Number(el.dataset.index), 1);
    App.render();
  };
  App.actions.sendUnlistedOutcomes = async () => {
    if (!App.$("#unlisted-outcomes-form").reportValidity()) return;
    const draft = App.ui.unlistedOutcomes;
    const result = await App.workflow("enterUnlistedOutcomes", { unlistedId: draft.unlistedId, showId: draft.showId, rows: draft.rows });
    if (!result) return;
    App.ui.unlistedOutcomes = null;
    App.ui.hostBreedClubId = "unlisted:" + draft.unlistedId;
    App.toast(`${result.saved} result${result.saved === 1 ? "" : "s"} saved.`);
    App.go("showadmin");
  };
  App.actions.emailUnlistedReport = (el) => {
    const club = unlistedClubs().find((c) => c.id === el.dataset.id);
    const rows = resultsFor(el.dataset.id).slice().sort((a, b) => a.date.localeCompare(b.date) || a.show.localeCompare(b.show));
    if (!club || !rows.length) return App.toast("Enter show outcomes first.");
    const host = db().showClubs[0];
    const closing = `\nTo see these results on Club Hub, sign up or sign in with this link:\n${location.origin}/?claim=${club.claimCode}#signin/breed\n\nThank you,\n${host.secretary || host.name}, ${host.name}`;
    let body = `Hello ${club.secretary},\n\nShow results from ${host.name}:\n`, used = 0;
    for (const r of rows) {
      const line = `\n${App.fmt(r.date)} · ${r.show} (${r.arba}) · ${r.member} · ${r.variety} · Ear ${r.ear} · ${r.award} · ${r.rabbitCount} rabbits / ${r.exhibitorCount} exhibitors`;
      if (encodeURIComponent(body + line + `\n(and ${rows.length - used - 1} more)` + closing).length > 1900) break;
      body += line;
      used += 1;
    }
    if (used < rows.length) body += `\n(and ${rows.length - used} more results)`;
    try { App.openEmailDraft(App.prepareEmailDraft({ to: [club.email], subject: `Show report: ${host.name}`, body: body + "\n" + closing })); }
    catch (error) { App.toast(error.message); }
  };

  /* ---------- National breed clubs: host picker (modal) and sign-up chooser (page) ---------- */
  const initials = (name) => {
    const words = name.split(/[\s,]+/).filter((w) => w && !/^(the|of|and|american|national|rabbit|rabbits|club|breeders|breeder|association|assoc\.?|society|specialty|federation|international|america|inc\.?|cobreeders|nsc)$/i.test(w));
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || name).slice(0, 2)).toUpperCase();
  };
  const logoSpan = (name, logo) => `<span class="club-logo">${logo ? `<img src="${esc(logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-i="${esc(initials(name))}" onerror="this.outerHTML='&lt;b&gt;'+this.dataset.i+'&lt;/b&gt;'">` : `<b>${esc(initials(name))}</b>`}</span>`;
  const cardHtml = (act, id, name, logo, note) => `<button type="button" class="club-card" data-act="${act}" data-id="${esc(id)}" data-name="${esc(name.toLowerCase())}">${logoSpan(name, logo)}<span class="club-name${name.length > 48 ? " xlong" : name.length > 32 ? " long" : ""}">${esc(name)}</span>${note ? `<small>${esc(note)}</small>` : ""}</button>`;
  const searchBox = `<input type="search" class="club-search" placeholder="Search clubs" aria-label="Search breed clubs" oninput="App.filterClubCards(this)">`;
  App.filterClubCards = (input) => {
    const q = input.value.trim().toLowerCase();
    input.closest("[data-club-list]").querySelectorAll(".club-card").forEach((card) => { card.hidden = !!q && !card.dataset.name.includes(q); });
  };
  const contactLine = (c) => !c ? "Not listed" : c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Online form</a>` : [c.name && esc(c.name), c.email && `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`, c.phone && esc(c.phone)].filter(Boolean).join(" · ") || "Not listed";
  const nationalDetails = (club) => {
    const n = club.nationalId && (db().nationalClubs || []).find((x) => x.id === club.nationalId);
    if (!n) return "";
    const fees = n.openFee != null && n.youthFee != null ? `Open $${n.openFee} · Youth $${n.youthFee}` : n.sanctionFees || "Not listed";
    return `<p>Sanction fees: ${esc(fees)}<br>Send sanction requests to: ${contactLine(n.requestsTo)}<br>Send show reports to: ${contactLine(n.reportsTo)}${n.website ? `<br><a href="${esc(n.website)}" target="_blank" rel="noopener noreferrer">${esc(n.website)}</a>` : ""}</p>${n.membership ? `<details><summary>Membership fees</summary><p>${esc(n.membership)}</p></details>` : ""}`;
  };
  const hostCards = () => {
    const national = db().nationalClubs || [];
    const claimed = new Set(national.map((n) => n.claimedClubId).filter(Boolean));
    const typed = new Set(unlistedClubs().filter((u) => !u.nationalId).map((u) => u.name.toLowerCase()));
    const known = new Set(national.map((n) => n.name.toLowerCase()));
    return [
      '<button type="button" class="club-card club-add" data-act="enterClubManually" data-name="add a breed club not listed"><span class="club-logo"><b>+</b></span><span class="club-name">Add a breed club</span></button>',
      ...national.map((n) => cardHtml("pickNationalClub", n.id, n.name, n.logo, n.claimedClubId ? "On Club Hub" : "")),
      ...(db().specialtyClubs || []).filter((c) => !typed.has(c.name.toLowerCase()) && !known.has(c.name.toLowerCase())).map((c) => cardHtml("pickSpecialtyClub", c.id, c.name, specialtyLogo(c.name), hostNote(c))),
      ...B.reportBreedClubs(db()).filter((b) => b.name && !claimed.has(b.id)).map((b) => cardHtml("pickHubClub", b.id, b.name, null, "On Club Hub")),
      ...unlistedClubs().filter((u) => !u.nationalId).map((u) => cardHtml("pickTypedClub", u.id, u.name, null, u.linkedClubId ? "On Club Hub" : "")),
    ].join("");
  };
  App.breedClubToolbar = (breed) => live() ? `<div class="toolbar"><label>Breed club</label><strong>${esc(breed?.name || selectedUnlisted()?.name || (App.ui.hostBreedClubId === "__new" ? "New breed club" : "None chosen"))}</strong><button type="button" class="btn sm" data-act="openClubPicker">Find a breed club</button></div>` : "";
  const pickerDialog = () => {
    let dialog = App.$("#club-picker-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "club-picker-dialog";
      dialog.setAttribute("aria-label", "Find a breed club");
      document.body.append(dialog);
    }
    return dialog;
  };
  App.actions.openClubPicker = () => {
    const dialog = pickerDialog();
    dialog.innerHTML = `<div data-club-list><div class="toolbar"><h2 style="margin:0;flex:1">Find a breed club</h2><button type="button" class="btn sm ghost" data-act="closeClubPicker">Close</button></div>
<div class="toolbar">${searchBox}<button type="button" class="btn sm" data-act="enterClubManually">Enter a club that isn't listed</button></div><div class="club-cards">${hostCards()}</div></div>`;
    dialog.showModal();
    dialog.querySelector("input").focus();
  };
  App.actions.closeClubPicker = () => App.$("#club-picker-dialog")?.close();
  const chooseHostClub = (id) => { App.actions.closeClubPicker(); App.ui.hostBreedClubId = id; App.render(); };
  App.actions.pickNationalClub = async (el) => {
    const club = (db().nationalClubs || []).find((n) => n.id === el.dataset.id);
    if (!club) return;
    if (club.claimedClubId && B.reportBreedClubs(db()).some((b) => b.id === club.claimedClubId)) return chooseHostClub(club.claimedClubId);
    const result = await App.workflow("chooseNationalClub", { nationalId: club.id });
    if (result) chooseHostClub("unlisted:" + result.id);
  };
  App.actions.pickHubClub = (el) => chooseHostClub(el.dataset.id);
  App.actions.pickTypedClub = (el) => chooseHostClub("unlisted:" + el.dataset.id);
  App.actions.enterClubManually = () => { App.ui.unlistedName = ""; chooseHostClub("__new"); };
  // Local and state breed clubs are not in the national table, so the host fills in the secretary's details with the name already entered.
  App.actions.pickSpecialtyClub = (el) => {
    App.ui.unlistedName = (db().specialtyClubs || []).find((c) => c.id === el.dataset.id)?.name || "";
    chooseHostClub("__new");
  };

  const loadNationalClubs = async () => {
    if (App.ui.nationalClubs || App.ui.nationalLoading) return;
    App.ui.nationalLoading = true;
    try {
      const result = await App.accountRequest("national-clubs");
      App.ui.nationalClubs = result.clubs;
      App.ui.unlistedBreedClubs = result.unlistedClubs;
    }
    catch (error) { App.toast(error.message); }
    App.ui.nationalLoading = false;
    if (App.ui.nationalClubs) App.render();
  };
  App.breedSignupField = () => {
    const chosen = App.ui.signupClub;
    if (chosen?.nationalId || chosen?.breedClubId) return `<label>Breed club</label><div class="club-cards" style="grid-template-columns:124px">${cardHtml("chooseSignupClub", chosen.nationalId || chosen.breedClubId, chosen.name, chosen.logo, "")}</div>`;
    if (chosen) return `<label for="account-club-name">Club name</label><input id="account-club-name" maxlength="200" required value="${esc(chosen.name || "")}"><p style="font-size:13px"><a data-act="chooseSignupClub">Choose from the list</a></p>`;
    return `<label>Breed club</label><p><button type="button" class="btn sm" data-act="chooseSignupClub">Choose your breed club</button></p>`;
  };
  App.actions.chooseSignupClub = () => {
    delete App.ui.clubSelectionPurpose;
    const email = App.$("#account-email")?.value;
    App.ui.signupDraft = { email: email || App.ui.signupDraft?.email || "" };
    App.go("chooseclub");
  };
  V.chooseclub = () => {
    loadNationalClubs();
    const clubs = [...(App.ui.nationalClubs || []), ...(App.ui.unlistedBreedClubs || [])];
    return { workspace: "breed", signin: true, title: "Choose your breed club", html: `<div class="club-chooser" data-club-list><h1>Choose your breed club</h1>
<div class="toolbar">${searchBox}<button type="button" class="btn sm" data-act="signupClubNotListed">My club isn't listed</button></div>
${App.ui.nationalClubs ? `<div class="club-cards">${clubs.map((n) => cardHtml("pickSignupClub", n.id, n.name, n.logo, "")).join("")}</div>` : '<p class="sub">Loading…</p>'}
<p><a href="#${App.ui.clubSelectionPurpose === "request" ? "clubaccess" : "createaccount/breed"}" data-go="${App.ui.clubSelectionPurpose === "request" ? "clubaccess" : "createaccount/breed"}">Back</a></p></div>` };
  };
  App.actions.pickSignupClub = async (el) => {
    const club = (App.ui.nationalClubs || []).find((n) => n.id === el.dataset.id);
    const unlisted = (App.ui.unlistedBreedClubs || []).find((n) => n.id === el.dataset.id);
    if (unlisted) {
      if (App.ui.clubSelectionPurpose === "request") return App.requestSelectedClub({ clubId: unlisted.id });
      App.ui.signupClub = { breedClubId: unlisted.id, name: unlisted.name };
      return App.go("createaccount/breed");
    }
    if (!club) return;
    if (App.ui.clubSelectionPurpose === "request") return App.requestSelectedClub({ nationalClubId: club.id });
    App.ui.signupClub = { nationalId: club.id, name: club.name, logo: club.logo };
    App.go("createaccount/breed");
  };
  App.actions.signupClubNotListed = () => {
    if (App.ui.clubSelectionPurpose === "request") return App.go("requestunlistedclub");
    App.ui.signupClub = { name: "" };
    App.go("createaccount/breed");
  };

  const loadSignupHostClubs = async () => {
    if (App.ui.signupHostClubs || App.ui.signupHostLoading || App.ui.signupHostError) return;
    App.ui.signupHostLoading = true;
    try { App.ui.signupHostClubs = (await App.accountRequest("host-clubs")).clubs; }
    catch (error) { App.ui.signupHostError = error.message; App.reportError(error); }
    finally {
      App.ui.signupHostLoading = false;
      if (location.hash === "#choosehostclub") App.render();
    }
  };
  App.hostSignupField = () => {
    const chosen = App.ui.signupHostClub;
    if (chosen?.hostId) return `<label>Host club</label><div class="club-cards" style="grid-template-columns:124px">${cardHtml("chooseSignupHostClub", chosen.hostId, chosen.name, "", chosen.note)}</div>`;
    if (chosen) return `<label for="account-club-name">Club name</label><input id="account-club-name" maxlength="200" required value="${esc(chosen.name || "")}"><p style="font-size:13px"><a data-act="chooseSignupHostClub">Choose from the list</a></p>`;
    return `<label>Club name</label><p><button type="button" class="btn sm" data-act="chooseSignupHostClub">Choose your host club</button></p>`;
  };
  App.actions.chooseSignupHostClub = () => {
    delete App.ui.clubSelectionPurpose;
    const email = App.$("#account-email")?.value;
    App.ui.signupDraft = { email: email || App.ui.signupDraft?.email || "" };
    App.go("choosehostclub");
  };
  V.choosehostclub = () => {
    loadSignupHostClubs();
    const clubs = App.ui.signupHostClubs || [];
    return { workspace: "show", signin: true, title: "Choose your host club", html: `<div class="club-chooser" data-club-list><h1>Choose your host club</h1>
<div class="toolbar"><input type="search" class="club-search" placeholder="Search clubs" aria-label="Search host clubs" oninput="App.filterClubCards(this)"><button type="button" class="btn sm" data-act="signupHostNotListed">My club isn't listed</button></div>
${App.ui.signupHostError ? `<p class="err">${esc(App.ui.signupHostError)}</p><button type="button" class="btn sm" data-act="retrySignupHostClubs">Retry</button>` : App.ui.signupHostClubs ? `<div class="club-cards">${clubs.map((c) => cardHtml("pickSignupHostClub", c.id, c.name, "", hostNote(c))).join("")}</div>` : '<p class="sub">Loading…</p>'}
<p><a href="#${App.ui.clubSelectionPurpose === "request" ? "clubaccess" : "createaccount/show"}" data-go="${App.ui.clubSelectionPurpose === "request" ? "clubaccess" : "createaccount/show"}">Back</a></p></div>` };
  };
  App.actions.retrySignupHostClubs = () => { delete App.ui.signupHostError; loadSignupHostClubs(); };
  App.actions.pickSignupHostClub = async (el) => {
    const club = (App.ui.signupHostClubs || []).find((c) => c.id === el.dataset.id);
    if (!club) return;
    if (App.ui.clubSelectionPurpose === "request") return App.requestSelectedClub({ hostClubId: club.id });
    App.ui.signupHostClub = { hostId: club.id, name: club.name, note: hostNote(club) };
    App.go("createaccount/show");
  };
  App.actions.signupHostNotListed = () => {
    if (App.ui.clubSelectionPurpose === "request") return App.go("requestunlistedclub");
    App.ui.signupHostClub = { name: "" };
    App.go("createaccount/show");
  };

  /* ---------- Breed club: received show reports ---------- */
  const exampleReport = `<p class="pts-note">Show reports from host clubs appear here as they are received.</p><div class="card"><h2>Front Range Rabbit Fanciers · Nov 14, 2026</h2><p class="sub">Denver, CO · received Nov 16, 2026</p>
${sheet(["Exhibitor", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points", ""], [["Alex Rivera", "Fall Show · Open", "TLDMA0041", "Black", "A214", "Best of Breed", "14 / 6", "19"], ["Jordan Lee", "Fall Show · Youth", "TLDMA0042", "Blue", "B087", "1st Place", "9 / 4", "5"], ["Morgan Ellis", "Fall Show · Open", "TLDMA0041", "Black", "C310", "Best Opposite Sex", "14 / 6", "16"]].map((r) => `<tr class="ex-row">${r.map((c) => `<td>${c}</td>`).join("")}<td></td></tr>`).join(""))}</div>`;
  V.showreports = () => {
    App.ui.pointPrefill = null;
    const results = db().showResults || [];
    const keyOf = (r) => r.requestId || `${r.hostClubId}|${r.date}`;
    const groups = [...new Set(results.map(keyOf))].map((key) => results.filter((r) => keyOf(r) === key));
    return { admin: true, area: "showreports", title: "Show reports", html: `<h1>Show reports</h1><p class="sub">Outcomes entered by host clubs.</p>
${groups.map((rows) => `<div class="card club-show-report"><h2>${mark(rows[0].breedLogo)}${esc(rows[0].hostClub)} · ${App.fmt(rows[0].date)}</h2><p class="sub">${esc(rows[0].city)}, ${esc(rows[0].state)} · received ${App.fmt(rows[0].enteredOn)}</p>
${sheet(["Exhibitor", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points", ""], rows.map((r) => `<tr><td>${esc(r.member)}</td>${resultCells(r)}<td><a data-act="pointsFromResult" data-id="${esc(r.id)}">Enter points</a></td></tr>`).join(""), "")}</div>`).join("") || exampleReport}` };
  };
  App.actions.pointsFromResult = (el) => {
    const r = (db().showResults || []).find((x) => x.id === el.dataset.id);
    if (!r) return;
    App.ui.pointPrefill = {
      personId: r.memberId, sanctionNumber: sanctionOf(r), ear: r.ear, award: r.award, rabbitCount: r.rabbitCount,
      exhibitorCount: r.exhibitorCount, source: `Show report · ${r.hostClub} · ${r.date}`, ...(["Black", "Blue"].includes(r.variety) ? { variety: r.variety } : {}),
    };
    App.go("pointentry");
  };

  /* ---------- Member: my show reports ---------- */
  V.myresults = () => {
    const members = new Set([App.memberId(), ...(App.household(App.memberId())?.people || []).map((p) => p.id)]);
    const results = (db().showResults || []).filter((r) => live() || members.has(r.memberId));
    return { admin: false, area: "myresults", title: "Show reports", html: `<h1>My show reports</h1>${App.memberNav("myresults")}
${sheet(["Date", "Host club", "Show / division", "Sanction #", "Variety", "Ear #", "Award", "Rabbits / exhibitors", "Points"],
      results.map((r) => `<tr><td>${App.fmt(r.date)}</td><td>${esc(r.hostClub)}<br><small>${mark(r.breedLogo)}${esc(r.breedClub)}</small></td>${resultCells(r)}</tr>`).join(""), "No show reports yet.")}
<p>${link("points", "View my points and Sweepstakes totals")}</p>` };
  };

  /* ---------- Breed club settings: automatic approval and the sweeps points table ---------- */
  const sweepRows = () => {
    if (!App.ui.sweepRows) App.ui.sweepRows = (db().club.pointsTable?.length ? db().club.pointsTable : window.RCHResults.starterPoints()).map((r) => ({ ...r }));
    return App.ui.sweepRows;
  };
  App.automationCard = () => `<div class="card"><h2>Automation</h2>
<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input id="setAutoApprove" type="checkbox" style="width:auto" ${(App.ui.autoApprove ?? db().club.autoApprove) ? "checked" : ""} onchange="App.ui.autoApprove=this.checked"> Approve sanctions automatically</label>
<h3>Sweeps points table</h3>
<table><thead><tr><th scope="col">Award</th><th scope="col">Base points</th><th scope="col">Points per rabbit shown</th><th scope="col">Count basis</th><th></th></tr></thead><tbody>${sweepRows().map((r, i) => `<tr><td><input aria-label="Award" value="${esc(r.award)}" maxlength="40" placeholder="BOB" oninput="App.ui.sweepRows[${i}].award=this.value"></td><td><input aria-label="Base points" type="number" step="0.01" value="${esc(r.base)}" oninput="App.ui.sweepRows[${i}].base=this.value"></td><td><input aria-label="Points per rabbit shown" type="number" min="0" step="0.01" value="${esc(r.perRabbit)}" oninput="App.ui.sweepRows[${i}].perRabbit=this.value"></td><td><select aria-label="Count basis" onchange="App.ui.sweepRows[${i}].basis=this.value">${[["breed", "Breed"], ["class", "Class"], ["award", "Award group"]].map(([id, label]) => `<option value="${id}" ${(r.basis || "breed") === id ? "selected" : ""}>${label}</option>`).join("")}</select></td><td><button type="button" class="btn sm ghost" data-act="removeSweepRow" data-index="${i}">Remove</button></td></tr>`).join("")}</tbody></table>
${!db().club.pointsTable?.length ? '<label><input id="setPointsReviewed" type="checkbox"> I reviewed these starter rules for this club; use the highest matching award per rabbit.</label>' : ""}
<div class="quick-actions"><button type="button" class="btn sm ghost" data-act="addSweepRow">+ Add award</button><button type="button" class="btn" data-act="saveAutomation">Save automation</button></div></div>`;
  App.actions.addSweepRow = () => { sweepRows().push({ award: "", base: 0, perRabbit: 0 }); App.render(); };
  App.actions.removeSweepRow = (el) => { sweepRows().splice(Number(el.dataset.index), 1); App.render(); };
  App.actions.saveAutomation = async () => {
    if (App.$("#setPointsReviewed") && !App.$("#setPointsReviewed").checked) return App.toast("Review the starter rules and confirm they are appropriate for this club before saving.");
    const automation = { autoApprove: App.$("#setAutoApprove").checked, pointsTable: sweepRows().filter((r) => String(r.award).trim()) };
    if (live()) {
      const result = await App.workflow("saveSettings", { automation });
      if (!result) return;
    } else {
      try { db().club.pointsTable = window.RCHResults.cleanPointsTable(automation.pointsTable); }
      catch (error) { App.reportError(error); return App.toast(error.message); }
      db().club.autoApprove = automation.autoApprove;
      App.audit("Club points rules saved", db().club.name);
    }
    App.ui.sweepRows = null;
    App.ui.autoApprove = undefined;
    App.toast("Automation saved");
    App.render();
  };

  /* ---------- Club pages (cards for browsing) and the faint cards drifting behind sign-in ---------- */
  const titleCase = (text) => text.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (match, before, letter) => before + letter.toUpperCase());
  const hostNote = (h, showHub = true) => [[titleCase(h.city || ""), h.state].filter(Boolean).join(", "), showHub && h.onHub ? "On Club Hub" : ""].filter(Boolean).join(" · ");
  /* State and local breed clubs show their breed's national club logo. Only clear matches are used. */
  const BREED_LOGOS = [["MINI REX", "National Mini Rex Rabbit Club"], ["REX", "National Rex Rabbit Club"], ["FUZZY LOP", "American Fuzzy Lop Rabbit Club"], ["HOLLAND LOP", "Holland Lop Rabbit Specialty Club"], ["MINI LOP", "Lop Rabbit Club of America"], ["LOP", "Lop Rabbit Club of America"], ["CHECKERED GIANT", "American Checkered Giant Rabbit Club"], ["FLEMISH", "National Federation of Flemish Giant Rabbit Breeders, Inc."], ["NEW ZEALAND", "American Federation of New Zealand Rabbit Breeders"], ["NETHERLAND DWARF", "American Netherland Dwarf Rabbit Club"], ["DUTCH", "American Dutch Rabbit Club"], ["POLISH", "American Polish Rabbit Club"], ["LIONHEAD", "North American Lionhead Rabbit Club"], ["CALIFORNIAN", "National Californian Rabbit Specialty Club"], ["TAN", "American Tan Rabbit Specialty Club"], ["SATIN", "American Satin Rabbit Breeders Association"], ["ANGORA", "National Angora Rabbit Breeders Club"], ["SILVER MARTEN", "Silver Marten Rabbit Club"], ["SILVER FOX", "National Silver Fox Rabbit Club"], ["HARLEQUIN", "American Harlequin Rabbit Club"], ["HIMALAYAN", "American Himalayan Rabbit Association"], ["ENGLISH SPOT", "American English Spot Rabbit Club"], ["BEVEREN", "American Beveren Rabbit Club"], ["DWARF HOTOT", "American Dwarf Hotot Rabbit Club"], ["HOTOT", "Hotot Rabbit Breeders International"], ["JERSEY WOOLY", "National Jersey Wooly Rabbit Club"], ["PALOMINO", "Palomino Rabbit CoBreeders Association"], ["RHINELANDER", "Rhinelander Rabbit Club of America"], ["THRIANTA", "American Thrianta Rabbit Breeders Assoc."], ["GIANT CHINCHILLA", "Giant Chinchilla Rabbit Association"], ["STANDARD CHINCHILLA", "American Standard Chinchilla Rabbit Breeders Assoc."], ["CZECH FROSTY", "Czech Frosty Rabbit Club"], ["BLUE HOLICER", "Blue Holicer Rabbit Club"], ["CREME D ARGENT", "Creme d'Argent Rabbit Federation"], ["BRITANNIA", "American Britannia Petite Rabbit Society"], ["PAPILLON", "Dwarf Papillon Rabbit Club of America"]];
  const CLUB_CONTACTS = new Map([
    ["ALAMO AREA RABBIT CLUB|TX", { email: "aarc.secretary@yahoo.com" }],
    ["LLANO ESTACADO RBA|TX", { email: "tplamb86@yahoo.com" }],
    ["MID-TEX RBA|TX", { email: "midtexsecretary@gmail.com" }],
    ["SOUTHWEST RBA|TX", { email: "dwarfh@verizon.net" }],
    ["SOUTHWEST REGIONAL RABBIT BREEDERS ASSOCIATION/TEXAS|TX", { email: "swrrbatxtreasurer@gmail.com" }],
    ["TEXAS PANHANDLE RABBIT BREEDERS ASSOCIATION|TX", { email: "fireandicerabbitry@gmail.com" }],
    ["TEXAS RBA|TX", { email: "texasrabbitbreeders@gmail.com" }],
    ["LONE STAR NETHERLAND DWARF SPECIALTY CLUB|TX", { email: "rnrsmith727@gmail.com" }],
    ["LONE STAR POLISH RABBIT FANCIERS|TX", { email: "lonestarpolishrabbit@gmail.com" }],
    ["OHIO STATE NETHERLAND DWARF RABBIT CLUB|OH", { email: "osndrc@gmail.com" }],
    ["TEXAS CALIFORNIAN RABBIT SPECIALTY CLUB|TX", { email: "wcwright108@gmail.com", website: "https://texascals.org/membership/" }],
    ["TEXAS FLEMISH GIANT RBA|TX", { email: "txflemishgiantrba@gmail.com" }],
    ["TEXAS LOP RABBIT SPECIALTY CLUB|TX", { email: "nail.roni@yahoo.com" }],
    ["TEXAS MINI REX RABBIT CLUB|TX", { email: "fbbarn@gmail.com" }],
    ["TEXAS NEW ZEALAND RABBIT BREEDERS CLUB|TX", { email: "morgankarenloyd@gmail.com" }],
    ["TEXAS REX RABBIT CLUB|TX", { email: "philnjill@msn.com" }],
    ["TEXAS SATINS|TX", { email: "mibotello@yahoo.com" }],
    ["TEXAS TAN RABBIT SPECIALTY CLUB|TX", { email: "ttrscsec@gmail.com" }],
    ["WISCONSIN SATIN BREEDERS ASSOCIATION|WI", { email: "pjholmes930@gmail.com" }],
  ]);
  const clubContacts = (club) => CLUB_CONTACTS.get(`${club.name.toUpperCase()}|${(club.state || "").toUpperCase()}`) || {};
  const specialtyLogo = (name, nationals = db().nationalClubs || []) => {
    const text = String(name).toUpperCase().replace(/[^A-Z ]/g, " ");
    const hit = BREED_LOGOS.find(([key]) => new RegExp("\\b" + key + (key === "TAN" || key === "LOP" ? "\\b" : "")).test(text));
    return hit ? nationals.find((n) => sameName(n.name, hit[1]))?.logo || "" : "";
  };
  const sameName = (a, b) => String(a).toUpperCase().replace(/\s+/g, " ").trim() === String(b).toUpperCase().replace(/\s+/g, " ").trim();
  const joinBtn = (kind, id, label = "Join") => `<button type="button" class="club-site" data-act="joinPick" data-kind="${kind}" data-id="${esc(id)}">${label}</button>`;
  const isMember = (kind, id) => {
    const h = App.household?.(App.memberId());
    if (!h) return false;
    if (kind === "breed") return db().memberships ? !!db().memberships.find((m) => m.club_id === id)?.active : !!h.active && id === db().club.id;
    return !!db().showClubs.find((c) => c.id === id)?.members.some((m) => m.householdId === App.memberId());
  };
  const hubAction = (kind, name) => {
    const club = (kind === "breed" ? db().breedClubs || [] : db().showClubs || []).find((c) => sameName(c.name, name));
    return club ? isMember(kind, club.id) ? '<span class="club-member">Member</span>' + joinBtn(kind, club.id, "Renew") : joinBtn(kind, club.id) : "";
  };
  const siteLink = (url) => /^https?:\/\//i.test(url || "") ? `<a class="club-site" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Join on website</a>` : "";
  const outsideAction = (club) => siteLink(club.website) || (club.email ? `<a class="club-site" href="mailto:${esc(club.email)}">Email club</a>` : club.phone ? `<a class="club-site" href="tel:${esc(String(club.phone).replace(/[^\d+]/g, ""))}">Call club</a>` : "");
  /* Everything on file about a club opens as a panel when the card is hovered, focused or tapped. */
  const infoLines = (rows) => rows.filter(([, value]) => value).map(([label, value, kind]) => {
    const text = esc(value);
    const html = kind === "mail" ? `<a href="mailto:${text}">${text}</a>` : kind === "web" && /^https?:\/\//i.test(value) ? `<a href="${text}" target="_blank" rel="noopener noreferrer">${text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a>` : kind === "tel" ? `<a href="tel:${esc(String(value).replace(/[^\d+]/g, ""))}">${text}</a>` : text;
    return `<div><span>${label}</span>${html}</div>`;
  }).join("");
  const plainCard = (name, logo, note, action = "", info = "") => `<div class="club-card static${info ? " has-info" : ""}"${info ? ' tabindex="0"' : ""} data-name="${esc((name + " " + (note || "")).toLowerCase())}">${logoSpan(name, logo)}<span class="club-name${name.length > 48 ? " xlong" : name.length > 32 ? " long" : ""}">${esc(name)}</span>${note ? `<small>${esc(note)}</small>` : ""}${action}${info ? `<div class="club-info" role="group" aria-label="About ${esc(name)}"><b>${esc(name)}</b>${info}</div>` : ""}</div>`;
  const nationalInfo = (n) => infoLines([["Secretary", n.secretary], ["Email", n.email, "mail"], ["Phone", n.phone, "tel"], ["Address", n.address], ["Website", n.website, "web"]]);
  const localInfo = (c, showHub = true) => infoLines([["Location", [titleCase(c.city || ""), c.state].filter(Boolean).join(", ")], ["Club Hub", showHub && c.onHub ? "On Club Hub" : ""], ["Secretary", typeof c.secretary === "string" ? c.secretary : c.secretary?.name], ["Email", c.email || c.secretary?.email, "mail"], ["Phone", c.phone, "tel"], ["Address", c.address || c.mail || c.secretary?.mail], ["Website", c.website, "web"]]);
  if (!App.clubInfoBound) {
    App.clubInfoBound = true;
    document.addEventListener("click", (event) => {
      const card = event.target.closest?.(".club-card.has-info");
      document.querySelectorAll(".club-card.open").forEach((c) => { if (c !== card) c.classList.remove("open"); });
      if (card && !event.target.closest("a,button,.club-info")) { App.toggleClubInfo(card); App.placeClubInfo(card); }
    });
    document.addEventListener("mouseover", (event) => { const card = event.target.closest?.(".club-card.has-info"); if (card) App.placeClubInfo(card); });
    document.addEventListener("focusin", (event) => { const card = event.target.closest?.(".club-card.has-info"); if (card) App.placeClubInfo(card); });
  }
  App.toggleClubInfo = (card) => card.classList.toggle("open");
  App.placeClubInfo = (card) => {
    const panel = card.querySelector(".club-info");
    if (!panel) return;
    panel.style.transform = "";
    panel.style.display = "block";
    const box = panel.getBoundingClientRect();
    panel.style.display = "";
    const shift = box.left < 8 ? 8 - box.left : box.right > innerWidth - 8 ? innerWidth - 8 - box.right : 0;
    if (shift) panel.style.transform = `translateX(calc(-50% + ${shift}px))`;
  };
  const breedCards = (joinable) => [
    ...(db().nationalClubs || []).map((n) => { const action = joinable ? hubAction("breed", n.name) : ""; const onHub = n.claimedClubId || n.taken || !!action; return { name: n.name, html: plainCard(n.name, n.logo, !joinable && onHub ? "On Club Hub" : "", joinable ? action || outsideAction(n) : "", nationalInfo(n)) }; }),
    ...(db().specialtyClubs || []).map((s) => { const club = joinable && (db().breedClubs || []).find((c) => sameName(c.name, s.name)), contacts = clubContacts(s); const details = { ...s, ...club, website: s.website || club?.website || contacts.website, email: s.email || club?.email || club?.secretary?.email || contacts.email, onHub: !!club }; return { name: s.name, html: plainCard(s.name, specialtyLogo(s.name), hostNote(details, !joinable), club ? hubAction("breed", s.name) : joinable ? outsideAction(details) : "", localInfo(details, !joinable)) }; }),
    ...(joinable ? db().breedClubs || [] : []).filter((c) => ![...(db().nationalClubs || []), ...(db().specialtyClubs || [])].some((listed) => sameName(listed.name, c.name))).map((c) => ({ name: c.name, html: plainCard(c.name, "", "", hubAction("breed", c.name), localInfo({ ...c, onHub: true }, false)) })),
  ].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })).map((card) => card.html).join("");
  const hostClubCards = (joinable) => (db().hostClubs || []).map((h) => {
    const club = h.onHub && (db().showClubs || []).find((c) => sameName(c.name, h.name));
    const details = { ...h, ...club, email: h.email || club?.email || club?.secretary?.email || clubContacts(h).email };
    return plainCard(h.name, "", hostNote(h, !joinable), joinable ? (club && hubAction("host", h.name)) || outsideAction(details) : "", localInfo(details, !joinable));
  }).join("");
  const cardGrid = (cards, empty) => cards ? `<div class="club-cards">${cards}</div>` : `<p class="sub">${empty}</p>`;
  const JOIN_FIELDS = ["recipient", "name", "memberEmail", "memberPhone", "number", "existing"];
  const who = () => App.ui.joinWho || (App.ui.joinWho = {});
  window.addEventListener("hashchange", () => {
    if (location.hash.split("/")[0] === "#clubs") {
      App.ui.joinType = App.ui.joinTypeOnEntry || "breed";
      delete App.ui.joinTypeOnEntry;
    }
  });
  const joinClubPicker = (area) => {
    const type = App.ui.joinType || "breed", w = who();
    const radio = (group, value, label, checked, onchange) => `<label><input type="radio" name="${group}" value="${value}" ${checked ? "checked" : ""} onchange="${onchange}"> ${label}</label>`;
    const cards = type === "breed" ? cardGrid(breedCards(true), "No breed clubs are available.") : type === "host" ? cardGrid(hostClubCards(true), "No host clubs are available.") : "";
    const field = (label, name, attrs = "") => `<label>${label}<input name="${name}" ${attrs} value="${esc(w[name] || "")}"></label>`;
    const title = area === "clubs" ? "Clubs" : "Join a club";
    return { workspace: "member", admin: false, area, title, html: `<h1>${title}</h1><p class="sub join-back"><a href="#memberships" data-go="memberships">← My memberships</a></p>
<form id="join-who" onsubmit="return false" oninput="App.rememberJoinWho(this)">
<fieldset class="join-type"><legend>Who is this for?</legend>${radio("recipient", "self", "Me", w.recipient === "self", "App.rememberJoinWho(this.form);App.render()")}${radio("recipient", "other", "Another individual", w.recipient === "other", "App.rememberJoinWho(this.form);App.render()")}</fieldset>
${w.recipient === "other" ? `<div class="join-other">${field("Name", "name", 'maxlength="200" autocomplete="off"')}${field("Member's email (optional)", "memberEmail", 'type="email" maxlength="254"')}${field("Member's phone (optional, 10 digits)", "memberPhone", 'type="tel" maxlength="100"')}${field("Membership number (optional)", "number", 'maxlength="200"')}<label>Already a member?<select name="existing">${[["", "Choose one"], ["no", "No"], ["yes", "Yes"], ["unknown", "Not sure"]].map(([v, l]) => `<option value="${v}" ${w.existing === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>` : ""}
<fieldset class="join-type"><legend>What kind of club?</legend>${radio("join-type", "breed", "Breed club", type === "breed", "App.ui.joinType=this.value;App.render()")}${radio("join-type", "host", "Host club", type === "host", "App.ui.joinType=this.value;App.render()")}</fieldset>
<p id="join-who-error" class="err" role="alert" hidden></p>
</form>
${type ? `<div class="toolbar"><input type="search" aria-label="Search clubs" placeholder="Search ${type === "breed" ? "breed" : "host"} clubs by name, city or state…" oninput="App.filterJoinCards(this.value)"></div>${type === "breed" ? '<p class="join-note">Clubs that take membership on their own website show <b>Join on website</b> at the bottom of the card. Click it to submit your request and pay your fees there.</p>' : ""}<div data-join-list>${cards}</div>` : ""}` };
  };
  V.joinclub = () => joinClubPicker("memberships");
  App.rememberJoinWho = (form) => {
    const w = who();
    for (const name of JOIN_FIELDS) if (form.elements[name]) w[name] = form.elements[name].value;
  };
  App.filterJoinCards = (query) => {
    const q = query.trim().toLowerCase();
    App.$$("[data-join-list] .club-card").forEach((card) => { card.hidden = !!q && !card.dataset.name.includes(q); });
  };
  App.actions.joinPick = (el) => {
    const w = who(), error = (message) => { const e = App.$("#join-who-error"); if (e) { e.textContent = message; e.hidden = false; e.scrollIntoView?.({ block: "center" }); } };
    if (!w.recipient) return error("Choose Me or Another individual first.");
    const snapshot = { elements: Object.fromEntries(JOIN_FIELDS.map((name) => [name, { value: w[name] || "" }])) };
    const key = el.dataset.kind === "breed" ? "breed" : el.dataset.id;
    if (el.dataset.kind === "breed" && el.dataset.id !== db().club.id) App.actions.chooseRequestClub(el.dataset.id);
    const draft = App.ui.join = App.newJoin(key);
    if (!App.applyRecipient("join", draft, snapshot, error)) { App.ui.join = null; return; }
    App.go("join/" + key);
  };
  /* Alerts for host and breed clubs (for example, a member tried to pay entry fees online). */
  App.alertsCard = () => (db().alerts || []).length ? `<div class="card alerts-card"><h2>Alerts</h2>${db().alerts.map((a) => `<div class="alert-row"><div>${esc(a.message)}<br><small>${App.fmt(a.createdAt.slice(0, 10))}</small></div><button type="button" class="btn sm ghost" data-act="dismissAlert" data-id="${esc(a.id)}">Dismiss</button></div>`).join("")}</div>` : "";
  App.actions.dismissAlert = async (el) => { if (await App.workflow("dismissAlert", { id: el.dataset.id })) App.render(); };
  const featureNotice = (html, title = "Coming soon") => {
    let dialog = App.$("#feature-dialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "feature-dialog"; document.body.append(dialog); }
    dialog.innerHTML = `<h2>${title}</h2>${html}<button class="btn" type="button" onclick="this.closest('dialog').close()">OK</button>`;
    dialog.showModal();
  };
  App.actions.payEntryFees = async (el) => {
    const reg = db().registrations.find((r) => r.id === el.dataset.id);
    const club = reg && db().showClubs.find((c) => c.id === reg.showClubId);
    await App.workflow("entryPaymentAttempt", { id: el.dataset.id });
    featureNotice(`<p>Paying entry fees online is currently being implemented.</p>${club ? App.payLine?.(club) || "" : ""}`);
  };
  App.actions.cancelRequest = async (el) => {
    if (!window.confirm("Cancel this sanction request? The breed club will be told.")) return;
    if (await App.workflow("cancelRequest", { id: el.dataset.id })) { App.toast("Request cancelled."); App.render(); }
  };
  App.actions.cancelApplication = async (el) => {
    if (!window.confirm("Cancel this membership application? The club will be told.")) return;
    if (await App.workflow("cancelApplication", { id: el.dataset.id })) { App.toast("Application cancelled."); App.render(); }
  };

  /* ---------- My rabbits ---------- */
  V.rabbits = () => {
    const rabbits = db().rabbits || [], edit = rabbits.find((r) => r.id === App.ui.rabbitEdit) || null;
    const field = (name, label, attrs = "") => `<label>${label}<input name="${name}" ${attrs} value="${esc(edit?.[name] || "")}"></label>`;
    return { workspace: "member", admin: false, area: "rabbits", title: "My rabbits", html: `<h1>My rabbits</h1>${App.memberNav("rabbits")}
<p class="sub">Save your rabbits once and pick them when you enter a show. Rabbits you enter are added here automatically.</p>
<form class="card rabbit-form" onsubmit="event.preventDefault();App.actions.saveRabbit(this)"><h2>${edit ? "Edit rabbit" : "Add a rabbit"}</h2>
<div class="grid rabbit-fields">${field("ear", "Ear / tattoo #", 'required maxlength="100"')}${field("name", "Name (optional)", 'maxlength="100"')}${field("breed", "Breed", 'required maxlength="100"')}${field("variety", "Variety", 'required maxlength="100"')}
<label>Sex<select name="sex">${["Buck", "Doe"].map((x) => `<option ${edit?.sex === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>${field("dob", "Birth date (optional)", 'type="date"')}</div>
<div class="quick-actions"><button class="btn sm" type="submit">${edit ? "Save changes" : "Add rabbit"}</button>${edit ? '<button class="btn sm ghost" type="button" data-act="cancelRabbitEdit">Cancel</button>' : ""}</div></form>
${sheet(["Ear #", "Name", "Breed", "Variety", "Sex", "Born", ""], rabbits.map((r) => `<tr><td class="mono">${esc(r.ear)}</td><td>${esc(r.name || "")}</td><td>${esc(r.breed)}</td><td>${esc(r.variety)}</td><td>${esc(r.sex)}</td><td>${r.dob ? App.fmt(r.dob) : ""}</td><td><button type="button" class="btn sm ghost" data-act="editRabbit" data-id="${esc(r.id)}">Edit</button> <button type="button" class="btn sm ghost" data-act="deleteRabbit" data-id="${esc(r.id)}">Remove</button></td></tr>`).join(""), "No rabbits saved yet. Add one above, or enter a show and your rabbits are saved for you.")}` };
  };
  App.actions.editRabbit = (el) => { App.ui.rabbitEdit = el.dataset.id; App.render(); window.scrollTo(0, 0); };
  App.actions.cancelRabbitEdit = () => { App.ui.rabbitEdit = null; App.render(); };
  App.actions.saveRabbit = async (form) => {
    const result = await App.workflow("saveRabbit", { ...Object.fromEntries(new FormData(form)), id: App.ui.rabbitEdit || "" });
    if (!result) return;
    App.ui.rabbitEdit = null;
    App.toast("Rabbit saved");
    App.render();
  };
  App.actions.deleteRabbit = async (el) => {
    const rabbit = (db().rabbits || []).find((r) => r.id === el.dataset.id);
    if (!window.confirm(`Remove ${rabbit ? "ear # " + rabbit.ear : "this rabbit"} from your list? Past entries are not changed.`)) return;
    if (await App.workflow("deleteRabbit", { id: el.dataset.id })) { App.toast("Rabbit removed"); App.render(); }
  };
  App.joinClubButton = () => App.db.hostClubs ? '<a class="btn" data-go="clubs">+ Join a club</a>' : "";
  V.hostbreedclubs = () => ({ workspace: "show", admin: false, area: "hostbreedclubs", title: "Breed clubs",
    html: `<h1>Breed clubs</h1>${cardGrid(breedCards(), "No breed clubs are available.")}` });
  /* Breed clubs sanction the shows area (host) clubs put on: picking a host club card starts a sanction for it. */
  const sanctionCards = () => [
    '<button type="button" class="club-card club-add" data-act="sanctionHostClub" data-id="__new" data-name="add a host club not listed"><span class="club-logo"><b>+</b></span><span class="club-name">Add a host club</span></button>',
    ...(db().hostClubs || []).map((h) => cardHtml("sanctionHostClub", h.id, h.name, "", hostNote(h))),
  ].join("");
  V.hostclubs = () => ({ admin: true, area: "hostclubs", title: "Host clubs",
    html: `<h1>Host clubs</h1><p class="sub">Choose the host club putting on the show to sanction it.</p><div data-club-list><div class="toolbar">${searchBox.replace("Search breed clubs", "Search host clubs")}</div><div class="club-cards">${sanctionCards()}</div></div>` });
  App.actions.sanctionHostClub = (el) => {
    App.$("#host-picker-dialog")?.close();
    const h = el.dataset.id === "__new" ? null : (db().hostClubs || []).find((x) => x.id === el.dataset.id);
    App.ui.ms = App.newManualDraft();
    if (h) Object.assign(App.ui.ms, { club: h.name, city: titleCase(h.city || ""), state: h.state || "" });
    App.go("newsanction");
    if (h) App.prefillClub(h.name);
  };
  App.actions.openHostClubPicker = () => {
    let dialog = App.$("#host-picker-dialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "host-picker-dialog"; dialog.setAttribute("aria-label", "Find a host club"); document.body.append(dialog); }
    dialog.innerHTML = `<div data-club-list><div class="toolbar"><h2 style="margin:0;flex:1">Find a host club</h2><button type="button" class="btn sm ghost" onclick="this.closest('dialog').close()">Close</button></div>
<div class="toolbar">${searchBox.replace("Search breed clubs", "Search host clubs")}</div><div class="club-cards">${sanctionCards()}</div></div>`;
    dialog.showModal();
    dialog.querySelector("input").focus();
  };
  V.clubs = () => joinClubPicker("clubs");

  const drift = { clubs: null, loading: false, layer: null, kind: "" };
  const pickDriftClub = () => {
    const wanted = drift.kind === "breed" ? [drift.clubs.breed] : drift.kind === "host" ? [drift.clubs.host] : [drift.clubs.breed, drift.clubs.host];
    const kinds = wanted.filter((list) => list.length);
    const list = kinds[Math.floor(Math.random() * kinds.length)];
    return list[Math.floor(Math.random() * list.length)];
  };
  const LANES = 8;
  const FLOWS = ["ltr", "rtl", "ltr", "rtl", "ltr", "rtl", "ltr", "rtl", "diag", "diag", "diag"];
  // The duration is set once: changing it while a card is running makes the card jump.
  const launch = (el, first) => {
    const club = pickDriftClub();
    el.innerHTML = plainCard(club.name, club.logo, club.note);
    el.style.setProperty("--top", el.classList.contains("diag") ? 5 + Math.random() * 75 + "%" : 3 + (Number(el.dataset.lane) + Math.random() * 0.4) * (86 / LANES) + "%");
    el.style.setProperty("--rise", 75 + Math.random() * 25 + "vh");
    el.style.setProperty("--x", 2 + Math.random() * 86 + "%");
    if (first) {
      const seconds = 26 + Math.random() * 20;
      el.style.animationDuration = seconds + "s";
      el.style.animationDelay = -Math.random() * seconds + "s";
    }
  };
  const fillDrift = () => {
    if (!drift.clubs || !drift.layer || drift.layer.querySelector(".drift")) return;
    const pool = drift.kind === "breed" ? drift.clubs.breed.length : drift.kind === "host" ? drift.clubs.host.length : drift.clubs.breed.length + drift.clubs.host.length;
    const count = Math.min(FLOWS.length, pool);
    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      el.className = "drift " + FLOWS[i];
      el.dataset.lane = i;
      el.addEventListener("animationiteration", () => launch(el, false));
      launch(el, true);
      drift.layer.append(el);
    }
  };
  const loadDriftClubs = async () => {
    if (drift.clubs || drift.loading) return;
    drift.loading = true;
    try {
      let breed, host;
      if (!App.auth?.enabled && location.hash === "#opening" && ["localhost", "127.0.0.1"].includes(location.hostname)) {
        const response = await fetch("/api/intro-clubs");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Intro club lists could not be loaded.");
        breed = { clubs: data.breed };
        host = { clubs: data.host, specialty: data.specialty };
      } else {
        [breed, host] = await Promise.all([App.accountRequest("national-clubs"), App.accountRequest("host-clubs")]);
      }
      drift.clubs = {
        breed: [...breed.clubs.map((n) => ({ name: n.name, logo: n.logo, note: "" })), ...(host.specialty || []).map((s) => ({ name: s.name, logo: specialtyLogo(s.name, breed.clubs), note: hostNote(s) }))],
        host: host.clubs.map((h) => ({ name: h.name, logo: "", note: hostNote(h) })),
      };
    } catch (error) {
      App.reportError(error);
      App.toast("Club backdrop could not be loaded.");
    }
    drift.loading = false;
    fillDrift();
  };
  App.syncBackdrop = (on, home, kind = "both") => {
    document.body.classList?.toggle("club-backdrop-on", !!on);
    document.body.classList?.toggle("club-backdrop-home", !!on && !!home);
    if (!on) return;
    if (!drift.layer) {
      drift.layer = document.createElement("div");
      drift.layer.id = "club-backdrop";
      drift.layer.setAttribute("aria-hidden", "true");
      document.body.prepend(drift.layer);
    }
    if (drift.kind !== kind) {
      drift.kind = kind;
      drift.layer.querySelectorAll(".drift").forEach((card) => card.remove());
    }
    drift.clubs ? fillDrift() : loadDriftClubs();
  };
})();
