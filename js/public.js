/* Breed Club Hub demo: public and member pages.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const pub = (area, html, title) => ({ admin: false, area, html, title });
  const ME = "H1";

  V.home = () => {
    const d = db(), t = App.today();
    const next = d.events.filter((e) => e.status === "sanctioned" && e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
    return pub("home", `
<div class="hero"><h1>${esc(d.club.name)}</h1><p>The national specialty club for Rhinelander rabbits: standings, show results and everything you need to show with us.</p>
<a class="btn" style="background:#fff;color:var(--brand)" data-go="join">Join or renew</a> <a class="btn" style="background:rgba(255,255,255,.2)" data-go="signin">Member sign in</a></div>
<div class="grid g3" style="margin-bottom:24px">
 <a class="big" data-go="results"><div class="ic">🏆</div><h2>Results &amp; Standings</h2><p>Sweepstakes, quality points, Rabbit of the Year, nationals and convention.</p></a>
 <a class="big" data-go="events"><div class="ic">📅</div><h2>Upcoming shows</h2><p>${next.length} sanctioned shows coming up.${next[0] ? ` Next: ${esc(next[0].club)}, ${esc(next[0].city)} ${next[0].state} · ${App.fmtShort(next[0].date)}.` : ""}</p></a>
 <a class="big" data-go="host"><div class="ic">📋</div><h2>Request a sanction</h2><p>Showing at an area club's show? Get Rhinelander sanctioned there so your wins earn sweepstakes points.</p></a>
</div>
<div class="card"><h2>${d.club.pointsYear} Open Sweepstakes: top 5</h2><table><tbody>
${d.standings.Open.slice(0, 5).map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r[0])}</b></td><td>${r[1]}</td><td style="text-align:right">${r[3].toLocaleString()} pts</td></tr>`).join("")}
</tbody></table><p style="margin-bottom:0"><a data-go="results">See full standings →</a></p></div>`, "Home");
  };

  V.results = () => {
    const div = App.ui.div || "Open";
    const list = db().standings[div];
    return pub("results", `<h1>Results &amp; Standings</h1><p class="sub">${db().club.pointsYear} points year</p>
<div class="tabs"><a class="on">Sweepstakes</a><a data-act="placeholder">Quality points</a><a data-act="placeholder">Rabbit of the Year</a><a data-act="placeholder">Herdsman</a><a data-act="placeholder">Nationals</a><a data-act="placeholder">Convention</a></div>
<div class="tabs">${["Open", "Youth"].map((x) => `<a class="${div === x ? "on" : ""}" onclick="App.ui.div='${x}';App.render()">${x}</a>`).join("")}</div>
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>#</th><th>Exhibitor</th><th>State</th><th>Shows</th><th style="text-align:right">Points</th></tr></thead><tbody>
${list.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r[0])}</b></td><td>${r[1]}</td><td>${r[2]}</td><td style="text-align:right">${r[3].toLocaleString()}.0</td></tr>`).join("")}
</tbody></table></div>`, "Standings");
  };

  V.events = () => {
    const d = db(), t = App.today(), tab = App.ui.evTab || "upcoming";
    const sanc = d.events.filter((e) => e.status === "sanctioned");
    const up = sanc.filter((e) => e.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
    const past = sanc.filter((e) => e.date < t).sort((a, b) => (a.date < b.date ? 1 : -1));
    return pub("events", `<h1>Shows</h1><p class="sub">${esc(d.club.abbr)}-sanctioned shows.</p>
<div class="tabs"><a class="${tab === "upcoming" ? "on" : ""}" onclick="App.ui.evTab='upcoming';App.render()">Upcoming (${up.length})</a><a class="${tab === "status" ? "on" : ""}" onclick="App.ui.evTab='status';App.render()">Report status</a></div>
${tab === "upcoming" ? `<div class="grid g3">${up.map((e) => `<div class="card"><span class="chip">${App.fmt(e.date)}</span><h2 style="margin:10px 0 2px">${esc(e.club)}</h2><p class="sub" style="margin:0 0 8px">${esc(e.city)}, ${e.state}</p><small>${e.shows.map((s) => esc(s.name)).join(" · ")}<br>Show secretary: ${esc(e.secretary)}</small></div>`).join("") || `<p class="sub">No upcoming shows.</p>`}</div>`
    : `<p class="sub" style="margin-top:-8px">A show report is the results. The area club's show secretary sends it within 30 days, then points post.</p>
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Area club</th><th>Shows</th><th>Report</th></tr></thead><tbody>
${past.map((e) => `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state}</small></td><td>${e.shows.length}</td><td>${e.report === "processed" ? `<span class="chip ok">In · ${App.fmtShort(e.reportOn)}</span>` : `<span class="chip warn">Waiting ${App.days(e.date, t)} days</span>`}</td></tr>`).join("")}
</tbody></table></div>`}`, "Shows");
  };

  V.breeders = () => pub("breeders", `<h1>Breeder directory</h1><p class="sub">Members raising Rhinelanders. Contact them directly about rabbits for sale.</p>
<div class="grid g3">${[["Avery Rabbitry", "Jordan Avery", "Sample City, UT", "Black and blue Rhinelanders. Youth welcome."], ["Calder Ranch Rabbits", "Tess Calder", "Dixon, CA", "Show stock from winning lines."], ["Lakeview Rhinelanders", "Rosalind Pike", "Iron River, WI", "Small herd, juniors most of the year."]]
  .map((b) => `<div class="card"><h2 style="margin:0">${b[0]}</h2><p class="sub" style="margin:2px 0 8px">${b[1]} · ${b[2]}</p><small>${b[3]}</small><p style="margin-bottom:0"><a data-act="placeholder">Contact</a></p></div>`).join("")}</div>`, "Breeders");

  /* ---------- Request a sanction (portal) ---------- */
  V.host = () => {
    const me = App.household(ME);
    const r = App.ui.rq || (App.ui.rq = { q: "", eventPick: null, club: "", city: "", state: "", date: "", secretary: "", secEmail: "", shows: [], name: me.people[0].name, email: me.email, pay: "PayPal", from: "" });
    const c = db().club;
    const fake = { shows: r.shows };
    const total = r.shows.reduce((t, s) => t + B.feeFor(c, fake, s), 0);
    const payInfo = r.pay === "PayPal" ? `Send to <b>${esc(c.secretary.paypal)}</b> with the show name in the note.` : `Payable to ${esc(c.abbr)}. Mail to <b>${esc(c.secretary.name)}, ${esc(c.secretary.mail)}</b>.`;
    return pub("host", `
<div class="rq">
<div style="margin-bottom:8px"><h1 style="font-size:24px">Request a Rhinelander sanction</h1>
<p class="sub" style="margin:0;font-size:14px">So your Rhinelander wins at an area club's show count toward ${esc(c.abbr)} sweepstakes. Prefer email? <a href="mailto:${esc(c.secretary.email)}">${esc(c.secretary.email)}</a></p></div>
<div class="steps5">
 <div class="step" tabindex="0"><span class="chip">1</span> You request<div class="tip">List each show at the area club's event and the ARBA sanction number it was given.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">2</span> You pay ${esc(c.abbr)}<div class="tip">Check or PayPal. Open $${c.fees.open} · Youth $${c.fees.youth}, or free with an Open.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">3</span> We confirm payment<div class="tip">The ${esc(c.abbr)} secretary checks your payment came in and approves the request.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">4</span> Show secretary is told<div class="tip">We email the area club's show secretary the ${esc(c.abbr)} sanction numbers (like ${esc(c.prefix)}ZOA0601). You get a copy.</div></div><span>→</span>
 <div class="step" tabindex="0"><span class="chip">5</span> After the show<div class="tip">The area club's show secretary sends the show report (who won and placed) to ${esc(c.abbr)} and the exhibitors within 30 days. Then points post. Nothing for you to send.</div></div>
</div>
<div class="rq-grid">
 <div class="card">
  <h2>1. Which show?</h2>
  ${r.club ? `<div class="note" style="margin-bottom:8px;padding:8px 12px">✓ <b>${esc(r.club)}</b> · ${r.date ? App.fmt(r.date) : "date?"} · ${esc(r.city)}${r.state ? ", " + esc(r.state) : ""}${r.secretary ? " · Show secretary " + esc(r.secretary) : ""} <a onclick="App.ui.rq.club='';App.ui.rq.shows=[];App.render()">change</a></div>
  <div class="srow" style="font-size:11px;text-transform:uppercase;color:var(--muted);font-weight:600"><span>Show name <span title="Use the names from the area club's catalog. Clubs name shows anything: Open B, Battle of the Blues, Full Arch Frenzy…" style="cursor:help">ⓘ</span></span><span>Type</span><span>ARBA #</span><span>Fee</span><span></span></div>
  ${r.shows.map((s, i) => `<div class="srow"><input placeholder="e.g. Open A" value="${esc(s.name)}" oninput="App.ui.rq.shows[${i}].name=this.value"><select onchange="App.ui.rq.shows[${i}].type=this.value;App.render()"><option ${s.type === "Open" ? "selected" : ""}>Open</option><option ${s.type === "Youth" ? "selected" : ""}>Youth</option></select><input class="mono" placeholder="ZOA0601" value="${esc(s.arba)}" oninput="this.value=this.value.toUpperCase().replace(/\\s/g,'');App.ui.rq.shows[${i}].arba=this.value"><span class="chip">${B.feeFor(c, fake, s) ? "$" + B.feeFor(c, fake, s) : "free"}</span><a title="Remove" style="color:var(--muted)" onclick="App.ui.rq.shows.splice(${i},1);App.render()">✕</a></div>`).join("")}
  <a style="font-size:14px" onclick="App.ui.rq.shows.push({name:'',type:'Open',arba:''});App.render()">+ Add another show</a>`
  : `<input id="showq" placeholder="Search area club or city (try Sagebrush, Ogden, Zanesville)" value="${esc(r.q)}" oninput="App.ui.rq.q=this.value;App.showSearch()">
  <div id="showResults" style="margin-top:8px"></div>
  <p class="sub" style="font-size:13px;margin:8px 0 0">Not listed? <a onclick="App.ui.rq.club=App.ui.rq.q||'New show';App.ui.rq.shows=[{name:'Open A',type:'Open',arba:''}];App.render()">Enter the show by hand</a>.</p>`}
 </div>
 <div class="card">
  <h2>2. About you</h2>
  <input placeholder="Your name" value="${esc(r.name)}" oninput="App.ui.rq.name=this.value" style="margin-bottom:6px"><input placeholder="Your email" value="${esc(r.email)}" oninput="App.ui.rq.email=this.value">
  <h2 style="margin-top:14px">3. How will you pay?</h2>
  <div class="paypick">${["PayPal", "Check"].map((p) => `<label class="${r.pay === p ? "on" : ""}" onclick="App.ui.rq.pay='${p}';App.render()"><input type="radio" name="pay" ${r.pay === p ? "checked" : ""}> ${p}</label>`).join("")}</div>
  <p style="font-size:13px;margin:6px 0">${payInfo}</p>
  <input placeholder="Paying from another account or name? (optional)" value="${esc(r.from)}" oninput="App.ui.rq.from=this.value">
  <div class="rq-total"><b>Total ${App.money(total)}${r.shows.length ? " · " + r.shows.length + " show" + (r.shows.length > 1 ? "s" : "") : ""}</b><a class="btn" data-act="sendRequest">Send request</a></div>
 </div>
</div>
</div>`, "Request a sanction");
  };
  // A small directory of area-club shows the portal can look up (catalog data the show secretaries publish).
  const CATALOG = [
    { club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-12-12", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com", shows: [["Open A", "Open", "ZOA0711"], ["Open B", "Open", "ZOA0712"], ["Youth A", "Youth", "ZYA0713"]] },
    { club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2027-01-09", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com", shows: [["Open A", "Open", "YOA3201"], ["Youth A", "Youth", "YYA3202"]] },
    { club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2027-01-23", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com", shows: [["Open A", "Open", "YOA3020"], ["Battle of the Blues", "Open", "YOS3021"]] },
  ];
  App.showSearch = () => {
    const q = App.ui.rq.q.toLowerCase().trim();
    const hits = q.length < 2 ? [] : CATALOG.filter((s) => (s.club + " " + s.city + " " + s.state).toLowerCase().includes(q));
    App.$("#showResults").innerHTML = hits.map((s, i) => `<div class="match" style="cursor:pointer" onclick="App.pickShow(${CATALOG.indexOf(s)})"><div style="flex:1"><b>${esc(s.club)}</b><br><small style="color:var(--muted)">${App.fmt(s.date)} · ${esc(s.city)}, ${s.state} · ${s.shows.length} shows</small></div><span class="btn sm">Choose</span></div>`).join("") || (q.length >= 2 ? `<p class="sub" style="font-size:13px;margin:0">No match. You can enter it by hand.</p>` : "");
  };
  App.pickShow = (i) => {
    const s = CATALOG[i], r = App.ui.rq;
    Object.assign(r, { club: s.club, city: s.city, state: s.state, date: s.date, secretary: s.secretary, secEmail: s.secEmail, shows: s.shows.map(([name, type, arba]) => ({ name, type, arba })) });
    App.render();
  };
  App.actions.sendRequest = () => {
    const r = App.ui.rq, d = App.db;
    const shows = r.shows.filter((s) => s.name.trim() && s.arba.trim());
    if (!r.club || !shows.length) return App.toast("Choose a show and list at least one sanction with its ARBA #");
    if (!r.name.trim() || !/^\S+@\S+\.\S+$/.test(r.email)) return App.toast("Enter your name and a valid email");
    const taken = shows.find((s) => d.sanctions.some((x) => x.arba === s.arba) || d.events.some((e) => e.status === "requested" && e.shows.some((y) => y.arba === s.arba)));
    if (taken) return App.toast(`${taken.arba} is already sanctioned or requested`);
    const e = { id: B.nextId(d, "E"), club: r.club, city: r.city, state: r.state, date: r.date || App.today(), secretary: r.secretary || "(not given)", secEmail: r.secEmail || "",
      requestedBy: r.name.trim(), requesterEmail: r.email.trim(), source: "Portal", receivedOn: App.today(), status: "requested", paid: false, report: "upcoming", reportOn: null,
      note: r.from ? "Paying from: " + r.from : "", shows: shows.map((s) => ({ name: s.name.trim(), type: s.type, arba: s.arba })) };
    d.events.push(e);
    App.audit("Sanction request received (Portal)", `${e.club} · ${e.shows.length} show(s) · ${App.money(App.total(e))} by ${r.pay} · from ${e.requestedBy}`);
    App.ui.rq = null;
    App.toast(`Request sent. ${r.pay === "PayPal" ? "PayPal" : "Check"} instructions emailed to you.`);
    App.render();
  };

  V.signin = () => pub(null, `<div class="login card"><h1>Sign in</h1><p class="sub">Members and club officers use the same sign-in.</p>
<label>Email</label><input value="${esc(App.household(ME).email)}"><p></p>
<a class="btn block" data-go="me">Email me a sign-in link</a>
<p style="text-align:center;color:var(--muted);font-size:13px">No password to remember. Prefer a password? <a data-go="me">Use password</a></p>
<p style="text-align:center;font-size:13px;margin-bottom:0">Not a member yet? <a data-go="join">Join the club</a></p></div>`, "Sign in");

  /* ---------- Member account ---------- */
  const MEMBER_VIEW = [
    { ex: "Jordan Avery", div: "Open", pts: 487, place: "5th", shows: 4,
      list: [["2026-10-03", "Golden Bear RF · Open B", "BOB", "Senior Doe · AV-21"], ["2026-09-26", "Prairie Wind RC · Battle of the Blues", "BOS", "Senior Buck · AV-09"], ["2026-08-01", "North Woods RC · Open A", "2nd", "Junior Doe · AV-30"]],
      rabbits: [["AV-21", "Senior Doe", "Black", "3 BOB", 196], ["AV-09", "Senior Buck", "Blue", "BOS · 2nd × 3", 171], ["AV-30", "Junior Doe", "Black", "2nd × 2", 120]] },
    { ex: "Lily Avery", div: "Youth", pts: 318, place: "2nd", shows: 3,
      list: [["2026-09-26", "Prairie Wind RC · Youth A", "BOB", "Senior Doe · LA-12"], ["2026-09-12", "Keystone RB · Youth B", "1st", "Junior Buck · LA-15"], ["2026-07-11", "Great Lakes RCC · Youth A", "BOS", "Senior Doe · LA-12"]],
      rabbits: [["LA-12", "Senior Doe", "Black", "2 BOB · 1 BOS", 210], ["LA-15", "Junior Buck", "Blue", "1st × 2", 108]] },
  ];
  V.me = () => {
    const h = App.household(ME), who = App.ui.meWho, d = MEMBER_VIEW[who];
    const showers = [h.people[0], h.people[2]];
    const s = App.status(h);
    return pub(null, `
<div class="row" style="flex-wrap:wrap"><div><h1>Hi ${esc(showers[who].name.split(" ")[0])} 👋</h1><p class="sub">${esc(h.name)} · ${esc(h.plan)} membership</p></div>
<div class="tabs" style="margin:0"><span style="align-self:center;font-size:13px;color:var(--muted);margin-right:4px">Showing:</span>${showers.map((p, i) => `<a class="${who === i ? "on" : ""}" onclick="App.ui.meWho=${i};App.render()">${esc(p.name.split(" ")[0])}</a>`).join("")}</div></div>
<div class="grid">
 <div class="member-summary">
  <div class="card" style="border-color:var(--ok)"><h2>Membership ${App.statusChip(s)}</h2><p class="sub" style="margin:0 0 12px">Good through ${App.fmt(h.expires)}<br>${esc(h.plan)} · covers ${h.people.length} people</p><a class="btn sm ok" data-go="join">Renew early</a></div>
  <div class="card"><div class="row"><h2>Points: ${db().club.pointsYear} ${d.div}</h2><a data-go="results">Standings →</a></div>
   <p class="sub" style="margin:-8px 0 10px;font-size:13px">Shows under the name <b>${esc(d.ex)}</b></p>
   <div class="member-stats"><div class="stat">${d.pts}<small>sweepstakes pts</small></div><div class="stat">${d.place}<small>${d.div} overall</small></div><div class="stat">${d.shows}<small>shows</small></div></div></div>
 </div>
 <div class="grid g11">
  <div class="card scroll"><h2>My shows</h2><table><tbody>${d.list.map((r) => `<tr><td>${App.fmtShort(r[0])}</td><td>${esc(r[1])}</td><td><span class="chip ${/BOB|BOS/.test(r[2]) ? "ok" : ""}">${r[2]}</span></td><td><small>${esc(r[3])}</small></td></tr>`).join("")}</tbody></table></div>
  <div class="card scroll"><h2>My rabbits</h2><table><thead><tr><th>Ear #</th><th>Class</th><th>Variety</th><th>Wins</th><th style="text-align:right">Pts</th></tr></thead><tbody>${d.rabbits.map((r) => `<tr><td class="mono">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td style="text-align:right">${r[4]}</td></tr>`).join("")}</tbody></table></div>
 </div>
 <div class="member-community">
  <div class="card"><h2>Household &amp; account</h2>${h.people.map((p) => `<div class="person"><div class="avatar" style="background:var(--chip)">${App.initials(p.name)}</div><div>${esc(p.name)}<br><small style="color:var(--muted)">${esc(p.division)}</small></div></div>`).join("")}<p style="margin-bottom:0"><a data-act="placeholder">Edit my contact info</a> · <a data-go="signin">Sign out</a></p></div>
  <div class="card"><h2>Club business</h2>
   <div class="person"><div style="flex:1"><b>Member survey: 2027 nationals location</b><br><small style="color:var(--muted)">Anonymous · closes Nov 30</small></div><a class="btn sm ghost" data-act="placeholder">Answer</a></div>
   <div class="person"><div style="flex:1"><b>Officer election: Secretary &amp; Treasurer</b><br><small style="color:var(--muted)">Secret ballot · closes Dec 15</small></div><a class="btn sm ghost" data-act="placeholder">Vote</a></div>
   <div class="person"><div style="flex:1"><b>Announcement</b><br><small style="color:var(--muted)">Winter newsletter deadline is Dec 1. Send photos to the editor.</small></div></div>
  </div>
 </div>
</div>`, "My account");
  };

  /* ---------- Join ---------- */
  const PLANS = { Individual: 15, Family: 25, Youth: 10, Partnership: 20 };
  V.join = () => {
    const j = App.ui.join || (App.ui.join = { step: 1, plan: "Family", years: 1, people: [""] });
    const steps = `<div class="steps">${[1, 2, 3].map((i) => `<div class="${j.step >= i ? "on" : ""}"></div>`).join("")}</div>`;
    let body;
    if (j.step === 1) body = `<div class="card"><h2>1. Choose a membership</h2><div class="grid g4">
${Object.entries(PLANS).map(([p, c]) => `<div class="plan ${j.plan === p ? "on" : ""}" onclick="App.ui.join.plan='${p}';App.ui.join.people=[''];App.render()"><div>${p}</div><b>$${c}</b><small>/yr</small></div>`).join("")}</div>
<div class="row" style="margin-top:16px"><div><label>Years</label><select style="width:120px" onchange="App.ui.join.years=+this.value">${[1, 2, 3].map((y) => `<option ${j.years === y ? "selected" : ""}>${y}</option>`).join("")}</select></div><a class="btn" onclick="App.ui.join.step=2;App.render()">Next</a></div></div>`;
    else if (j.step === 2) body = `<div class="card"><h2>2. Who's on it?</h2>
${j.people.map((p, i) => `<div class="grid" style="grid-template-columns:1fr 160px;gap:8px;margin-bottom:8px"><input placeholder="Full name" value="${esc(p)}" oninput="App.ui.join.people[${i}]=this.value"><input type="date" title="Birthday (youth only)"></div>`).join("")}
${["Family", "Partnership"].includes(j.plan) ? `<p><a onclick="App.ui.join.people.push('');App.render()">+ Add ${j.plan === "Family" ? "family member" : "partner"}</a></p>` : ""}
<div class="grid g11" style="gap:8px;margin-top:10px"><input placeholder="Email"><input placeholder="Phone"><input placeholder="Street address" style="grid-column:span 2"><input placeholder="City"><div class="grid g11" style="gap:8px"><input placeholder="State"><input placeholder="ZIP"></div></div>
<details style="margin-top:14px"><summary style="cursor:pointer;color:var(--brand)">Optional: rabbitry name, committee interest, breeder directory</summary><div style="padding-top:10px"><input placeholder="Rabbitry name"></div></details>
<div class="row" style="margin-top:16px"><a class="btn ghost" onclick="App.ui.join.step=1;App.render()">Back</a><a class="btn" onclick="App.ui.join.step=3;App.render()">Next</a></div></div>`;
    else body = `<div class="card"><h2>3. Pay</h2><div class="kv" style="margin-bottom:16px"><div>Membership</div><div>${j.plan} · ${j.years} year${j.years > 1 ? "s" : ""}</div><div>People</div><div>${j.people.filter(Boolean).length || 1}</div><div>Total</div><div><b>${App.money(PLANS[j.plan] * j.years)}</b></div></div>
<p style="font-size:14px">PayPal to <b>${esc(db().club.secretary.paypal)}</b>, or a check to <b>${esc(db().club.secretary.name)}, ${esc(db().club.secretary.mail)}</b>.</p>
<div class="row"><a class="btn ghost" onclick="App.ui.join.step=2;App.render()">Back</a><a class="btn" data-act="submitJoin">Submit application</a></div></div>`;
    return pub("join", `<div style="max-width:720px;margin:0 auto"><h1>Join or renew</h1><p class="sub">Takes about 2 minutes.</p>${steps}${body}</div>`, "Join");
  };
  App.actions.submitJoin = () => {
    App.ui.join = null;
    App.toast("Application sent. The secretary will confirm once payment arrives.");
    App.go("home");
  };
})();
