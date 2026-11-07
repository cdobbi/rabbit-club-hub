/* Breed Club Hub demo: public and member pages.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const B = window.BCH, V = App.views, esc = App.esc;
  const db = () => App.db;
  const pub = (area, html, title, after) => ({ admin: false, area, html, title, after });
  const ME = "H1";
  const showTile = (e) => `<article class="card tile"><span class="chip">${App.fmt(e.date)}</span><h2>${esc(e.club)}</h2><p>${esc(e.city)}, ${esc(e.state)}</p><small>${e.shows.map((s) => esc(s.name)).join(" · ")}<br>Secretary: ${esc(e.secretary)}</small></article>`;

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
<div class="row section-heading"><h2>Upcoming shows</h2><a data-go="events">All shows →</a></div>
<div class="tile-grid" style="margin-bottom:16px">${next.map(showTile).join("") || "<p>No upcoming shows.</p>"}</div>
<div class="card"><h2>${d.club.pointsYear} Open Sweepstakes: top 5</h2><table><tbody>
${d.standings.Open.slice(0, 5).map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r[0])}</b></td><td>${r[1]}</td><td style="text-align:right">${r[3].toLocaleString()} pts</td></tr>`).join("")}
</tbody></table><p style="margin-bottom:0"><a data-go="results">See full standings →</a></p></div>`, "Home");
  };

  V.results = () => {
    const div = App.ui.div || "Open";
    const list = db().standings[div];
    return pub("results", `<h1>Results &amp; Standings</h1><p class="sub">${db().club.pointsYear} points year · Sample standings; RRCA's calculation rules are not yet verified.</p>
<div class="tabs"><a class="on">Sweepstakes</a><a data-act="placeholder">Quality points</a><a data-act="placeholder">Rabbit of the Year</a><a data-act="placeholder">Herdsman</a><a data-act="placeholder">Nationals</a><a data-act="placeholder">Convention</a></div>
<div class="tabs">${["Open", "Youth"].map((x) => `<a class="${div === x ? "on" : ""}" onclick="App.ui.div='${x}';App.render()">${x}</a>`).join("")}</div>
<div class="card scroll sheet" style="padding:0"><table><thead><tr><th>#</th><th>Exhibitor</th><th>State</th><th>Shows</th><th style="text-align:right">Points</th></tr></thead><tbody>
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
${tab === "upcoming" ? `<div class="tile-grid">${up.map(showTile).join("") || `<p class="sub">No upcoming shows.</p>`}</div>`
    : `<p class="sub" style="margin-top:-8px">A show report is the results. The area club's show secretary sends it within 30 days, then points post.</p>
<div class="card scroll" style="padding:0 10px"><table><thead><tr><th>Show date</th><th>Area club</th><th>Shows</th><th>Report</th></tr></thead><tbody>
${past.map((e) => `<tr><td>${App.fmt(e.date)}</td><td><b>${esc(e.club)}</b><br><small style="color:var(--muted)">${esc(e.city)}, ${e.state}</small></td><td>${e.shows.length}</td><td>${e.report === "processed" ? `<span class="chip ok">In · ${App.fmtShort(e.reportOn)}</span>` : `<span class="chip warn">Waiting ${App.days(e.date, t)} days</span>`}</td></tr>`).join("")}
</tbody></table></div>`}`, "Shows");
  };

  const BREEDERS = [
    ["Claire and Chelsea Ballard", "", "Jonesboro", "AR", "ballardsbunns@hotmail.com"],
    ["Beverly & Jessica Bailey", "", "Redwood Valley", "CA", "redwoodcolony@yahoo.com"],
    ["John & Tacy Currey", "Currey Ranch", "Dixon", "CA", "CR.Rabbits@curreyranch.com"],
    ["Lorena Ferchaud", "Rough and Ready Rhinelanders", "Rough and Ready", "CA", "lorena.ferchaud@gmail.com"],
    ["Helen Ordway", "", "Bakersfield", "CA", "heordway@gmail.com"],
    ["Jennifer Peterson", "FireStorm", "Dixon", "IL", "jenpeterson2025@gmail.com"],
    ["Troy Richardson", "HammerDown Rabbitry", "Cambridge City", "IN", "troyrichardson42@gmail.com"],
    ["Lily Hamilton", "Hamilton Rabbitry", "Crown Point", "IN", "hamiltonfarmcp@gmail.com"],
    ["Luke Vickrey", "", "Markle", "IN", "outlaw-goats@gmail.com"],
    ["Micah Lowe", "", "Farmersburg", "IN", "daniellelowe8@gmail.com"],
    ["Freya Barnes", "BC Bunnies", "Paola", "KS", "bcbunniesks@gmail.com"],
    ["Amy Gehlen/Melissa Morgan", "", "Bucyrus", "KS", "unbridledfarmsks@gmail.com"],
    ["Bryah Stithem", "Pumpkin King Rabbitry", "Weskan", "KS", "michellestithem@gmail.com"],
    ["Sarah Buckley", "", "Brunswick", "ME", "sarahsrabbits207@gmail.com"],
    ["Pat & Charlotte Schmidt", "", "Spencer", "MA", "PLS1976@aol.com"],
    ["Kristin Bolan", "", "Burt", "MI", "kristin.bolan@yahoo.com"],
    ["Mary Pouttu", "Pouttu Farm", "Ortonville", "MI", "mpouttu64@yahoo.com"],
    ["Evelyn Halsey", "", "Springport", "MI", "halseyrabbits@gmail.com"],
    ["Gail Smith", "", "Sprakers", "NY", "rabbitbusness58@gmail.com"],
    ["Paige Smith", "Narrow Gate Farm (Paige's Rhinelanders)", "Kernersville", "NC", "psfrog@msn.com"],
    ["Jina, Earnest, Jillian, Owen, & Willow Kearns", "", "Kenton", "OH", "kearnsheritagefarm@gmail.com"],
    ["Corrie and Seth David", "Beaver Creek Rabbitry", "Lisbon", "OH", "beavercreekrabbitry@yahoo.com"],
    ["Tina Stephenson", "Toy Room", "Cincinnati", "OH", "christina.g.classen@gmail.com"],
    ["Franny McCloskey", "", "Bucks County", "PA", "buckisyellow@gmail.com"],
    ["Hidden Hollow Lops", "", "Gap", "PA", "hiddenhollowlopspa@gmail.com"],
    ["Bailey Ledesma/Javier Perez", "", "Bedias", "TX", "bailey.ledesma@gmail.com"],
    ["Robert, Christi, & Lily Dobbins", "Rhinelander Rabbitry", "Payson", "UT", "rhinelanderselect@gmail.com"],
    ["Scott Rudolph", "", "Graham", "WA", "rabbitsnlabs@yahoo.com"],
    ["Martha Adams", "Adams Rex", "Iron River", "WI", "madamrex@gmail.com"],
    ["Harleigh Carlson", "Harleigh's Happy Hoppers", "Amherst", "WI", "harleigh@glacialhillsfarm.com"],
    ["Susan Klumb", "Random Ranch Rabbitry", "Random Lake", "WI", "randomranchrabbitry@yahoo.com"],
    ["Roy & Barb Semb", "", "Whitehall", "WI", "sembrabbits@gmail.com"],
  ];
  V.breeders = () => pub("breeders", `<h1>Breeders</h1><p class="sub">Public listings from <a href="https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/" target="_blank" rel="noopener">RRCA's breeder directory</a>. A reference snapshot, not a live feed.</p>
<div class="toolbar"><input aria-label="Find a breeder" placeholder="Find a breeder by name, rabbitry, city or state…" oninput="App.$$('.breeder-tile').forEach(e=>e.hidden=!e.textContent.toLowerCase().includes(this.value.toLowerCase()))"></div>
<div class="tile-grid">${BREEDERS.map(([name, rabbitry, city, state, email]) => `<article class="card tile breeder-tile"><span class="chip">${state}</span><h2>${esc(rabbitry || name)}</h2>${rabbitry ? `<small>${esc(name)}</small>` : ""}<p>${esc(city)}, ${state}</p><a href="mailto:${esc(email)}">Email breeder</a></article>`).join("")}</div>`, "Breeders");

  /* ---------- Request a sanction (portal) ---------- */
  V.host = () => {
    const me = App.household(ME);
    const r = App.ui.rq || (App.ui.rq = { q: "", eventPick: null, club: "", city: "", state: "", date: "", secretary: "", secEmail: "", shows: [], name: me.people[0].name, email: me.email, pay: "PayPal", from: "" });
    const c = db().club;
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
  <input id="show" placeholder="Search area club, city or date (e.g. Sagebrush)" value="${esc(r.q)}" oninput="App.showFill(this.value)">
  <div id="showfill" style="margin-top:10px"></div>
 </div>
 <div class="card">
  <h2>2. About you</h2>
  <input placeholder="Your name" value="${esc(r.name)}" oninput="App.ui.rq.name=this.value" style="margin-bottom:6px"><input placeholder="Your email" value="${esc(r.email)}" oninput="App.ui.rq.email=this.value">
  <h2 style="margin-top:14px">3. How will you pay?</h2>
  <div class="paypick">${["PayPal", "Check"].map((p) => `<label class="${r.pay === p ? "on" : ""}" onclick="App.ui.rq.pay='${p}';App.render()"><input type="radio" name="pay" ${r.pay === p ? "checked" : ""}> ${p}</label>`).join("")}</div>
  <p style="font-size:13px;margin:6px 0">${payInfo}</p>
  <input placeholder="Paying from another account or name? (optional)" value="${esc(r.from)}" oninput="App.ui.rq.from=this.value">
  <div class="rq-total"><b id="tot"></b><a class="btn" data-act="sendRequest">Send request</a></div>
 </div>
</div>
</div>`, "Request a sanction", App.drawShowFill);
  };
  // A small directory of area-club shows the portal can look up (catalog data the show secretaries publish).
  const CATALOG = [
    { club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-12-12", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com", shows: [["Open A", "Open", "ZOA0711"], ["Open B", "Open", "ZOA0712"], ["Youth A", "Youth", "ZYA0713"], ["Full Arch Frenzy", "Open", "ZOS0714"]] },
    { club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2027-01-09", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com", shows: [["Open A", "Open", "YOA3201"], ["Youth A", "Youth", "YYA3202"]] },
    { club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2027-01-23", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com", shows: [["Open A", "Open", "YOA3020"], ["Battle of the Blues", "Open", "YOS3021"]] },
  ];
  const matches = (s, q) => (s.club + " " + s.city + " " + s.state + " " + App.fmt(s.date) + " " + s.date).toLowerCase().includes(q);
  App.showFill = (v) => {
    const r = App.ui.rq, q = v.toLowerCase().trim();
    r.q = v;
    const hit = q.length >= 3 ? CATALOG.find((s) => matches(s, q)) : null;
    if (!hit) Object.assign(r, { club: "", shows: [] });
    else if (hit.club !== r.club || hit.date !== r.date)
      Object.assign(r, { club: hit.club, city: hit.city, state: hit.state, date: hit.date, secretary: hit.secretary, secEmail: hit.secEmail, shows: hit.shows.map(([name, type, arba]) => ({ name, type, arba })) });
    App.drawShowFill();
  };
  App.drawShowFill = () => {
    const r = App.ui.rq, c = db().club, el = App.$("#showfill");
    if (!el) return;
    const fake = { shows: r.shows };
    const fee = (s) => B.feeFor(c, fake, s);
    if (r.club) {
      el.innerHTML = `<div class="note" style="margin-bottom:8px;padding:8px 12px">✓ <b>${esc(r.club)}</b> · ${App.fmt(r.date)} · ${esc(r.city)}, ${esc(r.state)} · Show secretary ${esc(r.secretary)}</div>
<div class="srow" style="font-size:11px;text-transform:uppercase;color:var(--muted);font-weight:600"><span>Show name <span title="Use the names from the area club's catalog. Clubs name shows anything: Open B, Battle of the Blues, Full Arch Frenzy…" style="cursor:help">ⓘ</span></span><span>Type</span><span>ARBA #</span><span>Fee</span><span></span></div>
${r.shows.map((s, i) => `<div class="srow"><input placeholder="e.g. Open A" value="${esc(s.name)}" oninput="App.ui.rq.shows[${i}].name=this.value"><select onchange="App.ui.rq.shows[${i}].type=this.value;App.drawShowFill()"><option ${s.type === "Open" ? "selected" : ""}>Open</option><option ${s.type === "Youth" ? "selected" : ""}>Youth</option></select><input class="mono" placeholder="ZOA0601" value="${esc(s.arba)}" oninput="this.value=this.value.toUpperCase().replace(/\\s/g,'');App.ui.rq.shows[${i}].arba=this.value"><span class="chip">${fee(s) ? "$" + fee(s) : "free"}</span><a title="Remove" style="color:var(--muted)" onclick="App.ui.rq.shows.splice(${i},1);App.drawShowFill()">✕</a></div>`).join("")}
<a style="font-size:14px" onclick="App.ui.rq.shows.push({name:'',type:'Open',arba:''});App.drawShowFill()">+ Add another show</a>`;
    } else {
      el.innerHTML = `<p class="sub" style="font-size:13px;margin:0">${r.q.trim().length >= 3 ? "No show found. Try the area club's name or city, or email the secretary." : "Find the show, then list each show that day you want Rhinelander sanctioned at, with its ARBA number."}</p>`;
    }
    const total = r.shows.reduce((t, s) => t + fee(s), 0);
    App.$("#tot").textContent = `Total ${App.money(total)}${r.shows.length ? " · " + r.shows.length + " show" + (r.shows.length > 1 ? "s" : "") : ""}`;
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
  <div class="card" style="border-color:var(--ok)"><h2>Membership ${App.statusChip(s)}</h2><p class="sub" style="margin:0 0 12px">Good through ${App.fmt(h.expires)}<br>${esc(h.plan)} · covers ${h.people.length} people</p><a class="btn sm ok" data-act="startRenewal">Renew early</a></div>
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

  /* ---------- Join / renew: one page ---------- */
  const newJoin = () => ({ action: "new", plan: "Individual", years: 1, region: "Domestic", people: [{ name: "", division: "Adult", dob: "" }], email: "", phone: "", address: "", state: "", country: "USA", payment: "PayPal", rabbitry: "", err: "" });
  App.actions.startRenewal = () => {
    const h = App.household(ME);
    App.ui.join = Object.assign(newJoin(), { action: "renew", plan: h.plan, people: h.people.map(({ name, division, dob }) => ({ name, division, dob })), email: h.email, phone: h.phone, address: h.address, state: h.state });
    App.go("join");
  };
  V.join = () => {
    const j = App.ui.join || (App.ui.join = newJoin());
    const select = (key, label, choices) => `<div><label for="join-${key}">${label}</label><select id="join-${key}" onchange="App.ui.join.${key}=${key === "years" ? "+this.value" : "this.value"};App.render()">${choices.map(([v, l]) => `<option value="${v}" ${j[key] === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
    const input = (key, label, type = "text", required = true) => `<div><label for="join-${key}">${label}</label><input id="join-${key}" type="${type}" ${required ? "required" : ""} value="${esc(j[key])}" oninput="App.ui.join.${key}=this.value"></div>`;
    const descriptions = { Individual: "One adult.", Youth: "One youth.", "Husband/Wife": "Two adults in the same household.", Family: "Two adults and up to three children." };
    return pub("join", `<h1>Join or renew</h1><p class="sub">Everything on one page. Demo only: use fictional contact information; no payment is collected.</p>
${j.err ? `<div class="err" role="alert">${esc(j.err)}</div>` : ""}
<form id="join-form" onsubmit="event.preventDefault();App.actions.submitJoin()">
<div class="card join-options">${select("action", "Membership", [["new", "New membership"], ["renew", "Renewal"]])}${select("plan", "Plan", Object.keys(B.MEMBERSHIP_FEES.Domestic).map((p) => [p, p]))}${select("years", "Term", [[1, "1 year"], [3, "3 years"]])}${select("region", "Fee schedule", [["Domestic", "Domestic (U.S.)"], ["Foreign", "Foreign"]])}</div>
<div class="grid join-body">
 <div class="card"><h2>People on the membership</h2><p class="sub eligibility">${descriptions[j.plan]} Shared mailing address.</p>
 <div class="join-person headings"><span>Name</span><span>Division</span><span>Youth birthday</span><span></span></div>
 ${j.people.map((p, i) => `<div class="join-person"><input required aria-label="Person ${i + 1} full name" placeholder="Full name" value="${esc(p.name)}" oninput="App.ui.join.people[${i}].name=this.value"><select aria-label="Person ${i + 1} division" onchange="App.ui.join.people[${i}].division=this.value;App.render()">${["Adult", "Youth"].map((v) => `<option ${p.division === v ? "selected" : ""}>${v}</option>`).join("")}</select><input type="date" aria-label="Person ${i + 1} youth birthday" ${p.division === "Youth" ? "required" : "disabled"} value="${esc(p.dob)}" oninput="App.ui.join.people[${i}].dob=this.value">${j.people.length > 1 ? `<button type="button" class="remove-person" aria-label="Remove person ${i + 1}" onclick="App.ui.join.people.splice(${i},1);App.render()">×</button>` : "<span></span>"}</div>`).join("")}
 ${j.people.length < (j.plan === "Family" ? 5 : j.plan === "Husband/Wife" ? 2 : 1) ? `<button type="button" class="btn sm ghost" onclick="App.ui.join.people.push({name:'',division:App.ui.join.people.filter(p=>p.division==='Adult').length<2?'Adult':'Youth',dob:''});App.render()">+ Add person</button>` : ""}
 <div class="grid contact-grid">${input("email", "Email", "email")}${input("phone", "Phone", "tel", false)}${input("rabbitry", "Rabbitry (optional)", "text", false)}${input("address", "Mailing address (street, city, ZIP)")}${input("state", "State / province")}${input("country", "Country")}</div>
 </div>
 <div class="card join-payment"><h2>Fee &amp; payment</h2><div class="row"><span>${j.action === "new" ? "New" : "Renewal"} · ${j.years} year${j.years === 3 ? "s" : ""}</span><strong class="stat">${App.money(B.membershipFee(j.plan, j.years, j.action, j.region))}</strong></div>
 <p class="sub eligibility">${j.region} · USD · ${esc(j.plan)}</p>
 ${select("payment", "Payment preference", [["PayPal", "PayPal"], ["Check", "Check"]])}
 <p class="payment-info">This demo does not take payments. For a real application and payment instructions, use <a href="https://rhinelanderrabbits.com/join-the-rrca/" target="_blank" rel="noopener">RRCA's official Join page</a>.</p>
 <p class="sub eligibility">Published fees: 1-year and discounted 3-year terms, with separate new and renewal rates. No invented 2-year option.</p>
 <button class="btn block" type="submit">Save demo application</button>
 <p class="sub eligibility" style="margin-top:8px">Saved in this browser for secretary review, not sent to RRCA. Membership is not activated.</p>
 </div>
</div></form>`, "Join / Renew");
  };
  App.actions.submitJoin = () => {
    const j = App.ui.join;
    if (!App.$("#join-form").reportValidity()) return;
    const err = B.membershipPeopleError(j.plan, j.people);
    if (err) { j.err = err; return App.render(); }
    if ((j.region === "Domestic") !== /^(usa|us|united states|united states of america)$/i.test(j.country.trim())) {
      j.err = "Choose Domestic for a U.S. address, or Foreign for another country.";
      return App.render();
    }
    const amount = B.membershipFee(j.plan, j.years, j.action, j.region);
    const application = Object.assign({}, j, { id: B.nextId(db(), "J"), date: App.today(), amount, status: "Pending review", people: j.people.map((p) => Object.assign({}, p)) });
    delete application.err;
    (db().applications || (db().applications = [])).push(application);
    App.audit("Demo membership application saved", `${application.id} · ${j.action} · ${j.plan} · ${App.money(amount)}`);
    App.ui.join = null;
    App.toast("Demo application saved locally. No payment or email sent.");
    App.go("applications");
  };
  V.applications = () => pub("join", `<h1>Demo applications</h1><p class="sub">Browser-local review records. Nothing has been sent or charged.</p><div class="card scroll sheet"><table><thead><tr><th>People</th><th>Membership</th><th>Contact</th><th>Fee (USD)</th><th>Status</th></tr></thead><tbody>${(db().applications || []).map((j) => `<tr><td>${j.people.map((p) => `${esc(p.name)} (${esc(p.division)}${p.dob ? ", " + esc(p.dob) : ""})`).join("<br>")}</td><td>${esc(j.action)} · ${esc(j.plan)} · ${j.years} yr<br>${esc(j.region)} · ${esc(j.payment)}</td><td>${esc(j.email)}<br>${esc(j.phone)}<br>${esc(j.address)}, ${esc(j.state)}, ${esc(j.country)}${j.rabbitry ? "<br>" + esc(j.rabbitry) : ""}</td><td>${App.money(j.amount)}</td><td>${esc(j.status)}</td></tr>`).join("") || '<tr><td colspan="5">No demo applications yet.</td></tr>'}</tbody></table></div><p><a data-go="join">Join / renew</a> · <a data-go="admin">Secretary dashboard</a></p>`, "Demo applications");
})();
