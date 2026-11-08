/* Breed Club Hub demo: app core (state, helpers, routing).
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH;
  const hostedPreview = (location.protocol === "http:" || location.protocol === "https:") &&
    location.hostname !== "localhost" && location.hostname !== "127.0.0.1";
  const sampleMode = hostedPreview || new URLSearchParams(location.search).get("sample") === "1";
  const KEY = sampleMode ? "bch-sample-v2" : "bch-demo-v1";

  function load() {
    try {
      const s = localStorage.getItem(KEY);
      if (s) return B.ensureWorkspaces(JSON.parse(s));
    } catch (e) { /* fall back to seed */ }
    return sampleMode ? B.buildSampleSeed() : B.buildSeed();
  }

  const App = {
    db: load(),
    sampleMode,
    hostedPreview,
    demoSessions: {},
    views: {},
    ui: { memberTab: "all", sTab: "waiting", meWho: 0, ds: "sanctions", dsSearch: "", highlight: [] },
    $: (s) => document.querySelector(s),
    $$: (s) => [...document.querySelectorAll(s)],
  };
  window.App = App;

  App.save = () => localStorage.setItem(KEY, JSON.stringify(App.db));
  App.reset = () => { App.db = B.resetDemoRecords(App.db); App.save(); };
  App.audit = (action, detail, actor) => {
    const showClub = App.workspace === "show" ? App.db.showClubs.find((c) => c.id === App.ui.showClubId) || App.db.showClubs[0] : null;
    App.db.audit.unshift({ at: new Date().toISOString(), who: actor || (showClub ? showClub.secretary : App.db.club.adminName), action, detail });
    App.save();
  };

  App.esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  App.money = (n) => "$" + Number(n || 0).toFixed(2);
  App.fmt = (iso) => (iso ? new Date(iso.length > 10 ? iso : iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
  App.fmtShort = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  App.today = () => B.TODAY;
  App.days = (a, b) => B.daysBetween(a, b);
  App.initials = (n) => n.split(/\s+/).filter((w) => /[A-Za-z]/.test(w[0])).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  App.addYears = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setFullYear(d.getFullYear() + n); return d.toISOString().slice(0, 10); };

  App.status = (h) => {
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

  const ADMIN_NAV = [["admin", "Dashboard"], ["members", "Members"], ["sanctions", "Shows & Sanctions"], ["records", "Records & Audit"], ["comms", "Communications"], ["settings", "Settings"]];
  const WORKSPACES = {
    breed: { name: "BreedClubHub", route: "admin", label: "Breed-club secretary" },
    show: { name: "ShowClubHub", route: "showadmin", label: "Area show-club secretary" },
    member: { name: "MemberClubHub", route: "me", label: "Member / exhibitor" },
    entry: { name: "Club Hub", route: "welcome", label: "Choose your workspace" },
  };
  function workspaceLinks(workspace) {
    return `<div class="workspace-links" aria-label="Workspace selector">${Object.entries(WORKSPACES).filter(([k]) => k !== "entry").map(([k, w]) => `<a href="#signin/${k}" data-go="signin/${k}" ${workspace === k ? 'aria-current="true"' : ""}>${w.name}</a>`).join("")}<a href="#welcome" data-go="welcome">All workspaces</a><a href="#pricing" data-go="pricing" ${location.hash === "#pricing" ? 'aria-current="page"' : ""}>Service pricing</a></div>`;
  }
  function navigation(items, on) {
    return `<button class="nav-toggle" aria-expanded="false" aria-controls="site-nav" data-act="toggleNav">☰ <span>Menu</span></button>
<nav id="site-nav" aria-label="Main navigation">${items.map(([r, l]) => `<a href="#${r}" data-go="${r}" class="${on === r ? "on" : ""}" ${on === r ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
  }
  function adminHeader(on) {
    return `<a class="logo" href="https://rhinelanderrabbits.com/" target="_blank" rel="noopener" aria-label="Visit the RRCA website"><span>${App.esc(App.db.club.abbr)}</span></a><a class="workspace-brand" href="#admin" data-go="admin">BreedClubHub</a>
${navigation(ADMIN_NAV, on)}
<div class="who"><a data-go="home" style="opacity:.85">View public site ↗</a><a data-act="demoSignOut" data-workspace="breed">Sign out</a><div class="avatar" title="${App.esc(App.db.club.adminName)}">${App.initials(App.db.club.adminName)}</div></div>`;
  }
  function publicHeader(on) {
    const nav = [["home", "Home"], ["results", "Results &amp; Standings"], ["events", "Shows"], ["registershows", "Enter a show"], ["breeders", "Breeders"], ["join", "Join / Renew"], ["host", "Request a Sanction"]];
    return `<a class="logo" href="https://rhinelanderrabbits.com/" target="_blank" rel="noopener" aria-label="Visit the RRCA website"><span>${App.esc(App.db.club.abbr)}</span></a><a class="workspace-brand" href="#me" data-go="me">MemberClubHub</a>
${navigation(nav, on)}
<div class="who"><a data-go="me">My account</a><a data-act="demoSignOut" data-workspace="member">Sign out</a></div>`;
  }
  function showHeader(on) {
    return `<a class="workspace-brand" href="#showadmin" data-go="showadmin">ShowClubHub</a>
${navigation([["showadmin", "Show operations"], ["showentries", "Exhibitor entries"], ["showmembers", "Club members"], ["showpublish", "Publish a show"], ["showworkflow", "Show workflow"]], on)}
<div class="who"><a data-act="demoSignOut" data-workspace="show">Sign out</a></div>`;
  }

  App.render = () => {
    const hash = location.hash.slice(1) || "welcome";
    const [name, arg] = hash.split("/");
    if (["secretary", "showsecretary", "clubminutes"].includes(name)) {
      App.$("#app").innerHTML = '<h1>Page unavailable</h1><p>Minutes and inquiries are hidden for now.</p><a href="#welcome" data-go="welcome">Choose a workspace</a>';
      document.title = "Page unavailable · Club Hub";
      return;
    }
    const view = App.views[name] || App.views.admin;
    const result = view(arg);
    const area = result.area;
    const workspace = result.workspace || (result.admin ? "breed" : "member");
    const protectedView = workspace === "breed" || workspace === "show" || ["me", "registershows", "registershow", "host"].includes(name);
    if (name !== "signin" && protectedView && !App.demoSessions[workspace]) {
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
    App.workspace = workspace;
    App.$("#hdr").classList.remove("nav-open");
    App.$("#app").className = ["admin", "me", "join", "results", "home", "welcome", "pricing", "showadmin", "showmembers", "showpublish", "showworkflow", "registershows", "registershow", "showentries"].includes(name) ? "compact " + name + "-page" : "";
    App.$("#hdr").innerHTML = workspace === "entry" || result.signin ? `<a class="workspace-brand" href="#welcome" data-go="welcome">${result.signin ? WORKSPACES[workspace].name : "Club Hub · demo"}</a>` : workspace === "show" ? showHeader(area) : result.admin ? adminHeader(area) : publicHeader(area);
    App.$("#workspace-switcher").innerHTML = workspaceLinks(workspace);
    App.$("#data-origin").textContent = App.sampleMode ? "Fictional samples · separate from your working data" : App.db.breeders.length ? `Actual public breeders (${App.db.breeders.length}) · demo records elsewhere` : "Demo records · no breeders imported";
    App.$("#app").innerHTML = result.html;
    document.title = (result.title ? result.title + " · " : "") + WORKSPACES[workspace].name + " (demo)";
    if (result.after) result.after();
    if (!result.keepScroll) window.scrollTo(0, 0);
  };

  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]");
    if (g) { e.preventDefault(); App.go(g.dataset.go); return; }
    const a = e.target.closest("[data-act]");
    if (a && App.actions[a.dataset.act]) { e.preventDefault(); App.actions[a.dataset.act](a, e); }
  });

  App.actions = {
    demoSignOut(el) {
      delete App.demoSessions[el.dataset.workspace];
      App.ui.signinNext = null;
      App.go("signin/" + el.dataset.workspace);
    },
    toggleNav(el) {
      const open = App.$("#hdr").classList.toggle("nav-open");
      el.setAttribute("aria-expanded", String(open));
    },
    resetDemo() {
      if (App.db.registrations.length) { App.toast("Reset disabled while show registrations exist. Export a backup and use a separate demo file."); return; }
      if (!confirm("Reset demo member/show/payment records to fictional seed data? Imported breeders and saved office records are kept, including their referenced club settings and rosters. Other added records will be erased; download a backup first.")) return;
      App.reset();
      App.toast("Demo data reset");
      App.render();
    },
    placeholder() { App.toast("Not built in this demo yet"); },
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
