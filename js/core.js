/* Rabbit Club Hub: app core (state, helpers, routing).
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH;
  const serverBacked = document.querySelector?.('meta[name="rch-server"]')?.content === "1";
  const hostedPreview = (location.protocol === "http:" || location.protocol === "https:") &&
    location.hostname !== "localhost" && location.hostname !== "127.0.0.1" && !serverBacked;
  const sampleMode = hostedPreview || new URLSearchParams(location.search).get("sample") === "1";
  const KEY = sampleMode ? "bch-sample-empty-v1" : "bch-empty-v1";
  let loadError;

  function load() {
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        const records = B.ensureWorkspaces(JSON.parse(s));
        return sampleMode ? B.populateClubSamples(records) : records;
      }
    } catch (e) { loadError = e; }
    return sampleMode ? B.buildSampleSeed() : B.buildSeed();
  }

  const initialUi = () => ({ memberTab: "all", sTab: "waiting", meWho: 0, ds: "sanctions", dsSearch: "", highlight: [], steps: {} });
  const App = {
    db: load(),
    sampleMode,
    hostedPreview,
    demoSessions: {},
    views: {},
    ui: initialUi(),
    $: (s) => document.querySelector(s),
    $$: (s) => [...document.querySelectorAll(s)],
  };
  window.App = App;
  App.resetClubUi = () => { App.ui = initialUi(); };

  App.memberId = () => App.auth?.enabled ? App.auth.session?.member_id : App.demoSessions.memberId;
  App.save = () => localStorage.setItem(KEY, JSON.stringify(App.db));
  App.reset = () => { App.db = B.resetDemoRecords(App.db); App.save(); };
  App.audit = (action, detail, actor) => {
    const showClub = App.workspace === "show" ? App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0] : null;
    App.db.audit.unshift({ at: new Date().toISOString(), who: actor || (showClub ? showClub.secretary : App.db.club.adminName), action, detail });
    App.save();
  };

  App.esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  App.breedHostFilter = () => {
    const names = [...new Set([...App.db.showClubs.map((c) => c.name), ...App.db.events.map((e) => e.club)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (!names.includes(App.ui.breedHostClub)) App.ui.breedHostClub = "";
    return `<div class="toolbar"><label for="breed-host-club">Host club</label><select id="breed-host-club" onchange="App.ui.breedHostClub=this.value;App.render()"><option value="">All host clubs</option>${names.map((name) => `<option value="${App.esc(name)}" ${name === App.ui.breedHostClub ? "selected" : ""}>${App.esc(name)}</option>`).join("")}</select></div>`;
  };
  App.matchesBreedHost = (event) => !App.ui.breedHostClub || event?.club === App.ui.breedHostClub;
  App.money = (n) => "$" + Number(n || 0).toFixed(2);
  App.sortableHeadings = (headings, columns) => headings.map((heading, index) => {
    const type = columns[index];
    return type ? `<th scope="col" aria-sort="none"><button type="button" class="sort-heading" data-act="sortTable" data-index="${index}" data-type="${type}">${heading}</button></th>` : `<th scope="col">${heading}</th>`;
  }).join("");
  App.applyTableSort = (table) => {
    const state = App.ui.tableSort?.[table.dataset.sortTable];
    if (!state) return;
    const body = table.tBodies[0], headings = [...table.tHead.rows[0].cells];
    headings.forEach((heading, index) => {
      if (heading.querySelector('[data-act="sortTable"]')) heading.setAttribute("aria-sort", index === state.index ? state.direction : "none");
    });
    const rows = [...body.rows].filter((row) => row.cells.length === headings.length);
    const value = (row) => (row.cells[state.index].dataset.sortValue ?? row.cells[state.index].textContent).trim();
    rows.sort((a, b) => {
      const left = value(a), right = value(b);
      if (!left || !right) return left ? -1 : right ? 1 : 0;
      const comparison = state.type === "number" ? Number(left) - Number(right) : left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
      return state.direction === "ascending" ? comparison : -comparison;
    });
    rows.forEach((row) => body.appendChild(row));
  };
  /* Step-by-step cards: only the current card is open; the next opens once this one is complete. */
  App.stepChecks = {};
  App.stepOpen = (i, title, summary = "", check = "") => `<section class="step-card" data-check="${check}"><button type="button" class="step-head" data-act="stepGo" data-index="${i}" aria-expanded="false"><span class="step-num">${i + 1}</span><span class="step-title">${App.esc(title)}</span><span class="step-sum">${summary}</span></button><div class="step-body">`;
  App.stepClose = (last = false) => `${last ? "" : '<button type="button" class="btn step-next" data-act="stepNext">Continue</button>'}</div></section>`;
  const stepState = (id) => App.ui.steps[id] || (App.ui.steps[id] = { open: 0, max: 0 });
  const stepCards = (stepper) => [...stepper.querySelectorAll(":scope > .step-card")];
  App.stepError = (card) => {
    const field = [...card.querySelectorAll("input,select,textarea")].find((f) => !f.disabled && !f.checkValidity());
    if (field) return { field, message: field.validationMessage || "Complete this section first." };
    const message = App.stepChecks[card.dataset.check]?.(card);
    return message ? { message } : null;
  };
  App.guardSteps = (id) => {
    const stepper = App.$("#" + id);
    if (!stepper?.querySelectorAll) return true;
    const cards = stepCards(stepper);
    for (let i = 0; i < cards.length; i++) {
      const error = App.stepError(cards[i]);
      if (!error) continue;
      const s = stepState(id);
      s.open = i; s.max = Math.max(s.max, i);
      App.ui.stepFocus = true;
      App.render();
      App.toast(error.message);
      return false;
    }
    return true;
  };
  App.initSteppers = () => {
    const root = App.$("#app");
    root.querySelectorAll?.(".stepper").forEach((stepper) => {
      const cards = stepCards(stepper), s = stepState(stepper.id);
      s.open = Math.min(s.open, cards.length - 1);
      s.max = Math.min(Math.max(s.max, s.open), cards.length - 1);
      cards.forEach((card, i) => {
        const state = i === s.open ? "open" : i <= s.max ? "done" : "locked", head = card.querySelector(".step-head");
        card.classList.remove("open", "done", "locked");
        card.classList.add(state);
        head.setAttribute("aria-expanded", String(state === "open"));
        head.disabled = state === "locked";
        card.querySelector(".step-num").textContent = state === "done" ? "✓" : String(i + 1);
      });
    });
    if (App.ui.stepFocus) {
      App.ui.stepFocus = false;
      root.querySelector?.(".step-card.open")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  };
  App.fmt = (iso) => (iso ? new Date(iso.length > 10 ? iso : iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
  App.fmtShort = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  App.today = () => B.today();
  App.days = (a, b) => B.daysBetween(a, b);
  App.initials = (n) => n.split(/\s+/).filter((w) => /[A-Za-z]/.test(w[0])).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  App.addYears = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setFullYear(d.getFullYear() + n); return d.toISOString().slice(0, 10); };

  App.status = (h) => {
    if (h.active === undefined) return "Not recorded";
    if (!h.active) return "Inactive";
    if (!h.expires) return "Current";
    if (h.expires < App.today()) return "Expired";
    return App.days(App.today(), h.expires) <= 60 ? "Renewing soon" : "Current";
  };
  App.statusChip = (s) => `<span class="chip ${s === "Current" ? "ok" : s === "Renewing soon" ? "warn" : "bad"}">${s}</span>`;
  App.sourceChip = (s) => `<span class="chip ${s === "Portal" ? "info" : ""}">${App.esc(s)}</span>`;
  App.event = (id) => App.db.events.find((e) => e.id === id);
  App.household = (id) => App.db.households.find((h) => h.id === id);
  App.total = (e) => B.eventTotal(App.db.club, e);
  App.fee = (e, s) => B.feeFor(App.db.club, e, s);

  App.toast = (msg) => {
    const t = App.$("#toast");
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(t._h);
    t._h = setTimeout(() => (t.style.display = "none"), 2600);
  };
  /* Every visible error, and the server-down banner, carries a notice to email the developer. */
  const DEV_EMAIL = "HopNcode@gmail.com";
  App.devMailto = (detail, ask, subject = "Rabbit Club Hub problem") => {
    const body = ask || `I ran into a problem in Rabbit Club Hub.\n\nWhat I was doing when it happened:\n\n\nWhat I saw: ${String(detail || "").replace(/\s+/g, " ").trim().slice(0, 300)}\nPage: ${location.hash || "#"}\nTime: ${new Date().toString()}\n\n(Please do not include passwords.)`;
    return `mailto:${DEV_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent("Hi Christi,\n\n" + body)}`;
  };
  /* Opens the user's own email app with the message already filled in; the app never sends mail itself. */
  App.mailTo = (to, subject, lines, bcc = []) => `mailto:${encodeURIComponent(to || "")}?${bcc.length ? "bcc=" + bcc.map(encodeURIComponent).join(",") + "&" : ""}subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
  const devNote = (detail) => `Something went wrong? Please email Christi at <a href="${App.devMailto(detail)}">${DEV_EMAIL}</a> and describe what you were doing when this appeared, so it can be fixed.`;
  App.syncDevNotes = () => {
    document.querySelectorAll(".err").forEach((el) => {
      const next = el.nextElementSibling, has = next?.classList.contains("dev-note");
      const detail = el.textContent.replace(/\s+/g, " ").trim();
      if (el.hidden || !detail) { if (has) next.hidden = true; return; }
      const note = has ? next : el.insertAdjacentElement("afterend", Object.assign(document.createElement("p"), { className: "dev-note" }));
      note.hidden = false;
      if (note.dataset.detail !== detail) { note.dataset.detail = detail; note.innerHTML = devNote(detail); }
    });
  };
  new MutationObserver(() => App.syncDevNotes()).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  App.reportError = (error) => {
    console.error("Application error:", error);
    const banner = App.$("#app-error"), detail = App.$("#app-error-detail");
    const message = typeof error?.message === "string" ? error.message : typeof error === "string" ? error : "";
    detail.textContent = message ? ` ${message}` : " Please try again.";
    const contact = App.$("#app-error-contact");
    if (contact) contact.innerHTML = devNote(message);
    banner.hidden = false;
  };
  window.addEventListener("error", (event) => {
    App.reportError(event.error || (event.target !== window ? "A required resource could not be loaded." : event.message));
  }, true);
  window.addEventListener("unhandledrejection", (event) => App.reportError(event.reason));
  if (loadError) App.reportError(loadError);
  App.go = (route) => { if (location.hash === "#" + route) App.render(); else location.hash = route; };

  App.download = (filename, text, type) => {
    const blob = new Blob([text], { type: type || "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  const ADMIN_NAV = [["admin", "Dashboard"], ["members", "Members"], ["reviewapplications", "Applications"], ["clubpoints", "Points"], ["sanctions", "Sanctions"], ["showreports", "Show reports"], ["sanctionhistory", "Sanction history"], ["payments", "Payments"], ["records", "Records & Audit"], ["comms", "Communications"], ["settings", "Settings"]];
  const WORKSPACES = {
    breed: { name: "BreedClubHub", route: "admin", label: "Breed-club secretary" },
    show: { name: "HostClubHub", route: "showadmin", label: "Host club secretary" },
    member: { name: "MemberClubHub", route: "me", label: "Member / exhibitor" },
    entry: { name: "Rabbit Club Hub", route: "welcome", label: "Choose your workspace" },
  };
  function workspaceLinks(workspace) {
    return workspace === "entry" ? "" : '<div class="workspace-links"><a href="#welcome" data-go="welcome">Choose a workspace</a></div>';
  }
  function navigation(items, on) {
    return `<button class="nav-toggle" aria-expanded="false" aria-controls="site-nav" data-act="toggleNav">☰ <span>Menu</span></button>
<nav id="site-nav" aria-label="Main navigation">${items.map(([r, l]) => `<a href="#${r}" data-go="${r}" class="${on === r ? "on" : ""}" ${on === r ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
  }
  function adminHeader(on) {
    const club = App.db.club;
    const logo = `<span>${App.esc(club.abbr)}</span>`;
    const website = /^https?:\/\//i.test(club.website || "") ? club.website : "";
    return `${website ? `<a class="logo" href="${App.esc(website)}" target="_blank" rel="noopener noreferrer" aria-label="Visit ${App.esc(club.name)} website">${logo}</a>` : `<span class="logo">${logo}</span>`}<a class="workspace-brand" href="#admin" data-go="admin">BreedClubHub</a>
${navigation(App.db.hostClubs ? [...ADMIN_NAV.slice(0, 6), ["hostclubs", "Host clubs"], ...ADMIN_NAV.slice(6)] : ADMIN_NAV, on)}
<div class="who"><a data-act="demoSignOut" data-workspace="breed">Sign out</a><div class="avatar" title="${App.esc(App.db.club.adminName)}">${App.initials(App.db.club.adminName)}</div></div>`;
  }
  function publicHeader(on) {
    const nav = [["me", "My account"], ["memberships", "Memberships"], ["registershows", "My shows"], ...(App.db.rabbits ? [["rabbits", "My rabbits"]] : []), ["mysanctions", "Sanctions"], ["myresults", "Show reports"], ["points", "Sweeps"], ["standings", "Standings"], ["breeders", "Breeders"], ...(App.db.hostClubs ? [["clubs", "Clubs"]] : [])];
    return `<a class="workspace-brand" href="#me" data-go="me">MemberClubHub</a>
${navigation(nav, on)}
<div class="who"><a href="#me" data-go="me">My account</a><a data-act="demoSignOut" data-workspace="member">Sign out</a></div>`;
  }
  function showHeader() {
    return `<a class="workspace-brand" href="#showadmin" data-go="showadmin">HostClubHub</a>
<div class="who"><a data-act="demoSignOut" data-workspace="show">Sign out</a></div>`;
  }
  function showNavigation(on) {
    const items = [["showadmin", "Shows & sanctions"], ["showentries", "Entries"], ["showmembers", "Memberships"], ["hostcontacts", "Judges / officers"], ["showhistory", "Show history"], ...(App.db.nationalClubs ? [["hostbreedclubs", "Breed clubs"]] : [])];
    return `<nav aria-label="Main navigation">${items.map(([r, l]) => `<a href="#${r}" data-go="${r}" class="${on === r ? "on" : ""}" ${on === r ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
  }

  const demoGuides = {
    welcome: "Choose the workspace for your role. HostClubHub manages shows and entries; BreedClubHub manages memberships and sanctions; MemberClubHub brings together memberships, entries and results.",
    signin: "Sign-in and email verification are simulated. No email is sent and the account is not authenticated.",
    home: "Choose a section to explore shows, memberships, sanctions or points.",
    events: "Choose Upcoming, Results or Report status, and filter by state.",
    standings: "Choose a category, then Open or Youth, to see the ranked standings.",
    breeders: "Search the directory by name, rabbitry, city or state.",
    host: "Find a show, enter the requested details and submit a sanction request. Card payments are simulated; no money is collected.",
    join: "Choose a club and membership plan, then complete and save the application. To identify another member, enter a first and last name, or a first name with an email, phone number, or membership number. Card payments are simulated; no money is collected.",
    applications: "Choose a club to apply, or review your membership applications.",
    memberships: "Choose a club to apply, or review memberships and applications. Card payments are simulated; no money is collected.",
    joinclub: "Choose who the membership is for and a club type, then select a club to join.",
    me: "Use the account links to explore memberships, show entries, sanctions and points.",
    rabbits: "Add, edit or remove rabbits here. Rabbits entered in a show are also saved here.",
    mysanctions: "Review linked sanctions, or select Request a breed sanction. Card payments are simulated; no money is collected.",
    points: "Choose a points category and use the filters to explore the results.",
    results: "Choose a points category and use the filters to explore the results.",
    registershows: "Choose an open show to enter rabbits, or expand an existing registration. The host club records your entry fee when it receives it.",
    registershow: "Select an exhibitor, add rabbits and choose their shows before submitting.",
    showadmin: "View your host club's shows, sanctions and report handoffs. To send a show report, enter the show outcomes (the breed club and each exhibitor receive them) or upload a report file (the breed club receives it).",
    showpublish: "Enter the show details and ARBA numbers, then publish.",
    showworkflow: "Follow the links in the table to explore the available show workflows.",
    showentries: "Search and expand an exhibitor to review entries or record a receipt.",
    secretarydesk: "Choose a show and print populated control sheets or remark cards. The writer records placements and specials. After the show, Read photo / review results reads photos locally; review every rabbit before posting. Confirmed results fill the sheets, remark cards, show awards and exhibitor reports. Save the printable reports and watermarked demo leg certificates from Exhibitor reports. Exhibitor numbers stay reserved after withdrawals; the exhibitor key is secretary-only.",
    sheetreview: "Photograph one sheet at a time with the ear number and exhibitor number clearly visible. Local OCR suggests rows; it may miss handwriting. Add more photos or edit the results, mark absences, record the judge and writer, and select each breed's report recipient. Confirm only after reviewing the entire show. Specials are recorded by the judge, not inferred from points. Display points use ARBA's class multipliers; each club's saved rules control its own sweepstakes points, using its highest matching award per rabbit. Demo legs are not official ARBA certificates. Display award eligibility and ties must be decided by the host.",
    showmembers: "Search your club's members, or open Review applications. Group email drafts put recipients after the first in BCC.",
    showapplications: "Expand a pending application to review it.",
    hostcontacts: "Choose Judges or Officers & directors to view, add or edit contacts. Recording verification only marks the email as verified; no message is sent. Group email drafts put recipients after the first in BCC.",
    judgehistory: "View judging dates or add an assignment for your host club.",
    hostsettings: "Enter your club's dues and optional voting link, then save.",
    showhistory: "View your host club's recorded shows and registration totals.",
    admin: "Use the dashboard links to explore applications, members, sanctions and points. Card payment records are simulated; no money is collected.",
    members: "Search or filter memberships, then select a row to open its details. Group email drafts put recipients after the first in BCC.",
    m: "Review the membership details and use the available actions to edit or renew. Card payment records are simulated; no money is collected.",
    addmember: "Complete the membership and contact fields to add a member.",
    match: "Review each show name, choose its breed-club membership, or mark it as not a member.",
    sanctions: "Choose a tab to review reports, upcoming shows or issued sanctions. Show reports sent by host clubs appear under Reports waiting: open the report or download the file, then mark it processed.",
    requests: "Open a request and record the payment before approving or declining it. Card payments are simulated; no money is collected.",
    newsanction: "Enter the request, show and sanction details, then save the record.",
    payments: "Search payments, select a payment method to filter them, or open Payment options.",
    comms: "Explore the communication examples.",
    settings: "Review club settings and use the Save button to update sanction settings.",
    records: "Choose a dataset to search or download, or review the records check. Card payment entries are simulated; no money is collected.",
    reviewapplications: "Expand a pending application to record a decision and receipt. Card payments are simulated; no money is collected.",
    clubpoints: "Choose a points category and filters, or select Enter score-sheet points.",
    pointentry: "Choose the exhibitor and sanction, enter the awarded points, then save.",
    sanctionhistory: "Search the issued sanctions and review their report status.",
  };

  let recentPages;
  const recentKey = `${KEY}-recent-pages`;
  function renderRecentPages(hash, name, result, workspace) {
    if (!recentPages) {
      try {
        const saved = window.sessionStorage.getItem(recentKey);
        const parsed = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item.route !== "string" || typeof item.title !== "string" || typeof item.workspace !== "string")) throw new Error("Recent page history is invalid.");
        recentPages = parsed.slice(0, 6);
      } catch (error) {
        App.reportError(error);
        recentPages = [];
      }
    }
    if (name !== "signin" && name !== "welcome" && App.views[name] && result.title &&
        (recentPages[0]?.route !== hash || recentPages[0]?.title !== result.title || recentPages[0]?.workspace !== workspace)) {
      recentPages = [{ route: hash, title: result.title, workspace }, ...recentPages.filter((item) => item.route !== hash)].slice(0, 6);
      try { window.sessionStorage.setItem(recentKey, JSON.stringify(recentPages)); }
      catch (error) { App.reportError(error); }
    }
    const links = recentPages.filter((item) => item.route !== hash).slice(0, 5);
    App.$("#recent-pages").innerHTML = `<details><summary>Recent pages</summary><div>${links.map((item) => `<a href="#${App.esc(item.route)}" data-go="${App.esc(item.route)}">${App.esc(item.title)} · ${App.esc(WORKSPACES[item.workspace]?.name || item.workspace)}</a>`).join("") || "<span>No recent pages yet.</span>"}</div></details>`;
  }

  App.render = () => {
    const hash = location.hash.slice(1) || "welcome";
    const [name, rawArg] = hash.split("/");
    let arg;
    try { arg = rawArg === undefined ? undefined : decodeURIComponent(rawArg); }
    catch {
      App.$("#app").innerHTML = '<h1>Invalid page address</h1><p>The page address contains invalid encoded text.</p><a href="#welcome" data-go="welcome">Choose a workspace</a>';
      return;
    }
    const signinWorkspace = ["member", "show", "breed"].includes(arg) ? arg : "member";
    if (App.ui.signinVerification && (name !== "signin" || signinWorkspace !== App.ui.signinVerification.workspace)) delete App.ui.signinVerification;
    if (["secretary", "showsecretary", "clubminutes"].includes(name)) {
      App.$("#app").innerHTML = '<h1>Page unavailable</h1><p>Minutes and inquiries are hidden for now.</p><a href="#welcome" data-go="welcome">Choose a workspace</a>';
      document.title = "Page unavailable · Club Hub";
      return;
    }
    if (name === "pricing") {
      App.go("welcome");
      return;
    }
    if (App.auth?.session?.is_admin && App.auth.session.club_id && App.auth.session.workspace === "show" && name === "signin" && arg === "show") {
      App.go("showadmin");
      return;
    }
    if (App.auth?.enabled && !App.auth.session?.is_admin &&
        ["show", "breed"].includes(App.auth.session?.workspace) && !App.auth.session.club_id &&
        !["clubaccess", "chooseclub", "choosehostclub", "requestunlistedclub", "welcome", "signin", "checkemail"].includes(name)) {
      App.go("clubaccess");
      return;
    }
    const MEMBER_VIEWS = ["me", "memberships", "applications", "mysanctions", "myresults", "points", "registershows", "registershow", "host", "clubs", "joinclub", "rabbits"];
    if (App.auth?.enabled && MEMBER_VIEWS.includes(name) && !App.auth.session?.is_admin && App.auth.session?.workspace !== "member") {
      App.ui.signinNext = { workspace: "member", route: hash };
      App.go(App.auth.session ? WORKSPACES[App.auth.session.workspace].route : "signin/member");
      return;
    }
    const view = App.views[name] || App.views.admin;
    const result = view(arg);
    const area = result.area;
    const workspace = result.workspace || (result.admin ? "breed" : "member");
    const protectedView = workspace === "breed" || workspace === "show" || MEMBER_VIEWS.includes(name);
    const workspaceSignedIn = App.auth?.enabled
      ? App.auth.session?.workspace === workspace && (!App.auth.session?.is_admin || !!App.auth.session.club_id)
      : App.demoSessions[workspace];
    if (!["signin", "createaccount", "chooseclub", "choosehostclub", "checkemail"].includes(name) && protectedView && !workspaceSignedIn) {
      if (App.auth?.session?.is_admin) { App.go("accountapprovals"); return; }
      App.ui.signinNext = { workspace, route: hash };
      App.go("signin/" + workspace);
      return;
    }
    if (App.sampleMode && B.sampleUI && !App.ui.samplePrepared?.[hash]) {
      B.sampleUI(App, name, arg);
      (App.ui.samplePrepared || (App.ui.samplePrepared = {}))[hash] = true;
      const prepared = view(arg);
      Object.assign(result, prepared);
    }
    document.body.dataset.workspace = workspace;
    App.syncBackdrop?.(name === "opening" || (App.auth?.enabled && ["signin", "createaccount", "welcome"].includes(name)), name === "welcome" || name === "opening");
    document.body.classList?.toggle("opening-on", name === "opening");
    App.workspace = workspace;
    App.$("#hdr").classList.remove("nav-open");
    App.$("#app").className = ["admin", "accountapprovals", "resetpassword", "me", "join", "results", "standings", "home", "welcome", "pricing", "showadmin", "showmembers", "showpublish", "showworkflow", "registershows", "registershow", "showentries", "memberships", "mysanctions", "points", "clubpoints", "pointentry", "reviewapplications", "showapplications", "sanctionhistory", "hostcontacts", "judgehistory", "hostsettings", "showhistory"].includes(name) ? "compact " + name + "-page" : "";
    App.$("#hdr").innerHTML = workspace === "entry" || result.signin ? `<a class="workspace-brand" href="#welcome" data-go="welcome">${WORKSPACES[workspace].name}</a>` : workspace === "show" ? showHeader() : result.admin ? adminHeader(area) : publicHeader(area);
    if (App.auth?.enabled && !App.auth.session?.is_admin && ["show", "breed"].includes(App.auth.session?.workspace)) {
      App.$("#hdr").insertAdjacentHTML("beforeend", '<a href="#clubaccess" data-go="clubaccess">Club access</a>');
    }
    const adminRoute = App.auth?.session?.is_admin ? "accountapprovals" : "adminsignin";
    App.$("#hdr").insertAdjacentHTML("beforeend", `<a class="admin-link" href="#${adminRoute}" data-go="${adminRoute}">Administration</a>`);
    App.$("#host-navigation").innerHTML = workspace === "show" && !result.signin ? showNavigation(area) : "";
    App.$("#workspace-switcher").innerHTML = workspaceLinks(workspace);
    renderRecentPages(hash, name, result, workspace);
    const guide = App.auth?.enabled && name === "signin" ? null : demoGuides[name];
    const notes = [];
    const page = result.html.replace(/<(p|div|small|aside)\b[^>]*\bclass="[^"]*\bdemo-instruction\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g, (match, tag, inner) => { notes.push(inner.trim()); return ""; });
    if (guide) notes.unshift(App.esc(guide));
    const heading = /<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/i.exec(page);
    const helpable = notes.length && heading && !/not found|no host clubs/i.test(heading[1]);
    App.ui.help = helpable ? { title: heading[1].replace(/<[^>]+>/g, "").trim(), notes } : null;
    App.$("#app").innerHTML = helpable ? page.replace(heading[0], heading[0].replace(/<\/h1>$/i, ' <button type="button" class="help-btn" data-act="showHelp" aria-label="How this page works" title="How this page works">💡</button></h1>')) : page;
    App.$("#app").querySelectorAll?.("table").forEach((table) => {
      const headings = [...table.querySelectorAll(":scope > thead > tr > th")];
      if (!headings.length) return;
      table.classList.add("responsive-table");
      table.querySelectorAll(":scope > tbody > tr").forEach((row) => {
        [...row.children].forEach((cell, index) => {
          if (cell.colSpan === 1 && headings[index]) cell.dataset.label = headings[index].textContent.trim();
          if (cell.querySelector("details, form")) cell.classList.add("responsive-detail");
        });
        if (table.dataset.sortTable) App.applyTableSort(table);
      });
    });
    document.title = (result.title ? result.title + " · " : "") + WORKSPACES[workspace].name;
    if (result.after) result.after();
    const keepScroll = result.keepScroll || App.ui.stepFocus;
    App.initSteppers();
    if (!keepScroll) window.scrollTo(0, 0);
  };

  document.addEventListener("click", (e) => {
    const header = App.$("#hdr");
    if (header.classList.contains("nav-open") && !header.contains(e.target)) {
      App.actions.toggleNav(App.$(".nav-toggle"));
    }
    const g = e.target.closest("[data-go]");
    if (g) { e.preventDefault(); App.go(g.dataset.go); return; }
    const a = e.target.closest("[data-act]");
    if (a && App.actions[a.dataset.act]) { e.preventDefault(); App.actions[a.dataset.act](a, e); }
  });

  const validEmail = (email) => typeof email === "string" && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email);
  App.prepareEmailDraft = ({ to, cc = [], bcc = [], subject, body }) => {
    if (!to.length || [...to, ...cc, ...bcc].some((email) => !validEmail(email))) throw new Error("A recipient has a missing or invalid email address. Update the contact before continuing.");
    if (/[\r\n]/.test(subject)) throw new Error("An email subject cannot contain line breaks.");
    const fields = { ...(cc.length ? { cc: cc.join(",") } : {}), ...(bcc.length ? { bcc: bcc.join(",") } : {}), subject, body };
    const query = Object.entries(fields).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
    return `mailto:${to.map(encodeURIComponent).join(",")}?${query}`;
  };
  App.openEmailDraft = (href) => {
    const anchor = document.createElement("a");
    anchor.href = href;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };
  const openGroupDraft = (dialog, addresses, subject, body) => {
    if (!addresses.length) { App.toast("No recipients are on file."); return; }
    if (addresses.some((email) => !validEmail(email))) { App.toast("A recipient has a missing or invalid email address. Update the contact before continuing."); return; }
    if (!subject.trim() || !body.trim()) { App.toast("Enter a subject and message."); return; }
    const [to, ...bcc] = [...new Set(addresses.map((email) => email.trim()))];
    let href;
    try { href = App.prepareEmailDraft({ to: [to], bcc, subject: subject.trim(), body: body.trim() }); }
    catch (error) { App.toast(error.message); return; }
    if (dialog) App.$(dialog).close();
    App.openEmailDraft(href);
  };
  App.actions = {
    sortTable(el) {
      const table = el.closest("table"), key = table.dataset.sortTable;
      const index = Number(el.dataset.index), previous = App.ui.tableSort?.[key];
      (App.ui.tableSort || (App.ui.tableSort = {}))[key] = {
        index, type: el.dataset.type,
        direction: previous?.index === index && previous.direction === "ascending" ? "descending" : "ascending",
      };
      App.applyTableSort(table);
    },
    openBilling() {
      App.$("#billing-dialog").showModal();
    },
    emailAllBreedMembers() {
      const members = App.db.households.filter((h) => h.active);
      const clubName = App.db.club.name;
      openGroupDraft(null, members.map((member) => member.email), `Message from ${clubName}`, `Hello,\n\n\n\nThank you,\n${clubName}`);
    },
    openMembershipReminder(el) {
      const scope = el.dataset.scope;
      const host = scope === "host" ? App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0] : null;
      if (scope === "host" && !host) { App.toast("No host club is available."); return; }
      const members = scope === "host"
        ? host.members.map((m) => ({ id: m.id, name: m.name, email: m.email, expires: m.expires }))
        : App.db.households.filter((h) => h.active).map((h) => ({ id: h.id, name: h.name, email: h.email, expires: h.expires }));
      const clubName = scope === "host" ? host.name : App.db.club.name;
      const due = members.filter((m) => m.expires && (m.expires <= App.today() || App.days(App.today(), m.expires) <= 60));
      App.ui.membershipEmail = { scope, clubName, members, due };
      const generalMessage = el.dataset.emailKind === "message";
      App.$("#membership-email-title").textContent = generalMessage ? "Email members" : "Membership renewal email";
      const select = App.$("#membership-email-member");
      select.innerHTML = members.map((m) => `<option value="${App.esc(m.id)}">${App.esc(m.name)}${due.includes(m) ? " (renewal due)" : ""} — ${App.esc(m.email)}</option>`).join("");
      if (due.length) select.value = due[0].id;
      App.$("#membership-email-subject").value = generalMessage ? `Message from ${clubName}` : `${clubName} membership renewal reminder`;
      App.$("#membership-email-body").value = generalMessage ? `Hello,\n\n\n\nThank you,\n${clubName}` : `Hello,\n\nThis is a reminder that your ${clubName} membership dues may be due for renewal. Please renew or contact the club secretary for current payment and renewal instructions.\n\nThank you,\n${clubName}`;
      App.$("#membership-email-dialog").showModal();
    },
    closeMembershipEmail() {
      App.$("#membership-email-dialog").close();
    },
    openJudgeEmail() {
      const club = App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0];
      if (!club) { App.toast("No host club is available."); return; }
      const form = App.$("#judge-email-form");
      form.elements.show.value = "";
      form.elements.date.value = App.today();
      form.elements.subject.value = `${club.name} judging request`;
      form.elements.body.value = `Hello,\n\n${club.name} is requesting judges for an upcoming show. Please reply with availability.\n\nThank you,\n${club.secretary}`;
      App.ui.judgeEmailClubId = club.id;
      App.$("#judge-email-dialog").showModal();
    },
    closeJudgeEmail() {
      App.$("#judge-email-dialog").close();
    },
    sendJudgeEmail(form) {
      const club = App.db.showClubs.find((c) => c.id === App.ui.judgeEmailClubId);
      if (!club) return App.toast("No host club is available.");
      const subject = form.elements.subject.value.trim();
      const show = form.elements.show.value.trim();
      const date = form.elements.date.value;
      const body = form.elements.body.value.trim();
      if (!show || !date) return App.toast("Enter the show and show date.");
      openGroupDraft("#judge-email-dialog", club.judges.map((judge) => judge.email), subject, `${body}\n\nShow: ${show}\nDate: ${App.fmt(date)}`);
    },
    sendAllMembershipReminders() {
      const state = App.ui.membershipEmail;
      if (!state?.members.length) return App.toast("No members are on file.");
      const form = App.$("#membership-email-form");
      const subject = form.elements.subject.value.trim();
      const body = form.elements.body.value.trim();
      openGroupDraft("#membership-email-dialog", state.members.map((m) => m.email), subject, body);
    },
    sendMembershipReminder(form) {
      const state = App.ui.membershipEmail;
      if (!state) return;
      const member = state.members.find((m) => m.id === form.elements.member.value);
      if (!member || !validEmail(member.email)) return App.toast("Choose a member with a valid email address.");
      const subject = form.elements.subject.value.trim();
      const body = form.elements.body.value.trim();
      openGroupDraft("#membership-email-dialog", [member.email], subject, body);
    },
    showHelp() {
      if (!App.ui.help) return;
      App.$("#help-title").innerHTML = App.ui.help.title;
      App.$("#help-body").innerHTML = "<ul>" + App.ui.help.notes.map((note) => `<li>${note}</li>`).join("") + "</ul>";
      App.$("#help-dialog").showModal();
    },
    stepGo(el) {
      const stepper = el.closest(".stepper"), s = stepState(stepper.id), i = Number(el.dataset.index);
      if (i > s.max) return;
      s.open = i;
      App.ui.stepFocus = true;
      App.render();
    },
    stepNext(el) {
      const stepper = el.closest(".stepper"), card = el.closest(".step-card"), i = stepCards(stepper).indexOf(card);
      const error = App.stepError(card);
      if (error) { if (error.field) error.field.reportValidity(); else App.toast(error.message); return; }
      const s = stepState(stepper.id);
      s.open = i + 1;
      s.max = Math.max(s.max, s.open);
      App.ui.stepFocus = true;
      App.render();
    },
    demoSignOut(el) {
      if (App.auth?.enabled) return App.actions.signOutAccount();
      delete App.demoSessions[el.dataset.workspace];
      if (el.dataset.workspace === "member") delete App.demoSessions.memberId;
      if (el.dataset.workspace === "show") {
        delete App.ui.showClubId;
        delete App.ui.hostBreedClubId;
        App.ui.publish = null;
        App.ui.hostContact = null;
      }
      App.ui.signinNext = null;
      delete App.ui.signinVerification;
      App.go("signin/" + el.dataset.workspace);
    },
    toggleNav(el) {
      const open = App.$("#hdr").classList.toggle("nav-open");
      el.setAttribute("aria-expanded", String(open));
    },
    resetDemo() {
      if (App.db.registrations.length) { App.toast("Reset disabled while show registrations exist. Export a backup and use a separate data file."); return; }
      if (!confirm("Reset member, show and payment records to the starting sample data? Imported breeders and saved office records are kept, including their referenced club settings and rosters. Other added records will be erased; download a backup first.")) return;
      try {
        App.reset();
        App.toast("Data reset");
        App.render();
      } catch (error) { App.reportError(error); App.toast(error.message); }
    },
    placeholder() { App.toast("Not available yet"); },
  };

  App.start = () => {
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && App.$("#hdr").classList.contains("nav-open")) {
        const toggle = App.$(".nav-toggle");
        App.actions.toggleNav(toggle);
        toggle.focus();
      }
    });
    window.addEventListener("hashchange", App.render);
    App.render();
  };
})();
