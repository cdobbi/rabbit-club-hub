/* Fictional preview data, kept separate from the working JSON database. */
(function (root) {
  const B = root.BCH || require("./data.js");
  const breeders = [
    { name: "Morgan Sample", rabbitry: "Sample Ridge Rabbitry", city: "Sample City", state: "UT", email: "ridge@example.com", phone: "" },
    { name: "Taylor Example", rabbitry: "Example Meadow Rabbits", city: "Example Town", state: "WY", email: "meadow@example.com", phone: "" },
    { name: "Alex Demo", rabbitry: "Demo Valley Rabbitry", city: "Demo City", state: "OH", email: "valley@example.com", phone: "" },
  ];
  function populateClubSamples(db) {
    if (db.portalSampleVersion === 2) return db;
    for (const c of db.showClubs) {
      if (!c.dues) c.dues = { Individual: 20, Youth: 10, Family: 30 };
      if (!Number.isFinite(c.entryFee)) c.entryFee = 4;
    }
    const c = db.showClubs.find((r) => r.id === db.showCatalog[0].showClubId);
    if (c && !c.judges.length) {
      const judge = B.saveHostContact(db, c.id, "judges", { name: "Taylor Sample", email: "judge@example.com", phone: "555-0120", bio: "Fictional judge. Full-arch breed experience; enjoys teaching new exhibitors." });
      B.addJudgingDate(db, c.id, { judgeId: judge.id, date: "2026-03-14", show: "Spring sample show" });
      B.addJudgingDate(db, c.id, { judgeId: judge.id, date: "2026-12-12", show: "Winter sample show" });
      for (const [name, role] of [["Morgan Example", "President"], ["Casey Sample", "Vice President"], ["Riley Example", "Director"]]) {
        B.saveHostContact(db, c.id, "officers", { name, email: role.toLowerCase().replace(/ /g, "") + "@example.com", phone: "555-0121", bio: role + " (fictional sample)" });
      }
    }
    if (!db.pointEntries.length) {
      const examples = [
        ["H1", "H1-1", "RHYOA0951", "AV-21", "Black", 32, "Show"],
        ["H1", "H1-1", "RHXOA2201", "AV-09", "Blue", 24, "Nationals"],
        ["H1", "H1-1", "RHZOA0311", "AV-21", "Black", 42, "Convention"],
        ["H1", "H1-3", "RHYYA0952", "LA-12", "Black", 18, "Show"],
        ["H1", "H1-3", "RHYYA1031", "LA-15", "Blue", 21, "Nationals"],
        ["H2", "H2-1", "RHXOA2203", "EH-10", "Black", 36, "Show"],
      ];
      for (const [householdId, personId, number, ear, variety, points, eventType] of examples) {
        const s = db.sanctions.find((r) => r.number === number);
        const e = s && db.events.find((r) => r.id === s.eventId);
        if (!e) throw new Error("Sample ledger requires its linked issued sanction.");
        for (const category of B.POINT_CATEGORIES) {
          B.savePointEntry(db, { householdId, personId, sanctionNumber: number, date: e.date, division: s.type,
            ear, variety, category, eventType, points: category === "Sweepstakes" ? points : category === "Quality Points" ? 2 : category === "Rabbit of the Year" ? 12 : 1,
            award: "BOB", status: "Reviewed", rabbitCount: 8, exhibitorCount: 4, source: "Fictional ledger example; not an official calculation" });
        }
      }
    }
    db.portalSampleVersion = 2;
    return db;
  }
  function buildSampleSeed() {
    const db = B.buildSeed(), h = db.households[0];
    db.applications = [
      { id: "J-SAMPLE", date: B.TODAY, action: "new", plan: "Individual", years: 1, region: "Domestic", payment: "Check", amount: B.membershipFee("Individual", 1, "new", "Domestic"), people: [{ name: "Casey Example", division: "Adult", dob: "" }], email: "casey@example.com", phone: "555-0100", address: "100 Sample Lane", state: "UT", country: "USA", rabbitry: "Example Rabbitry", status: "Pending review" },
      { id: "J-SAMPLE2", date: B.TODAY, action: "renew", plan: "Youth", years: 1, region: "Domestic", payment: "PayPal", amount: B.membershipFee("Youth", 1, "renew", "Domestic"), people: [{ name: "Robin Example", division: "Youth", dob: "2013-05-10" }], email: "robin@example.com", phone: "555-0101", address: "200 Sample Lane", state: "WY", country: "USA", rabbitry: "", status: "Pending review" },
    ];
    for (const e of db.showCatalog) {
      const person = h.people[0];
      B.submitRegistration(db, e.id, { householdId: h.id, exhibitorId: person.id, email: h.email,
        rabbits: [{ ear: "DEMO-" + e.id, breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: [e.shows[0].arba] }] }, B.TODAY);
    }
    return B.validateDatabase(populateClubSamples(db));
  }
  function sampleUI(App, name, arg) {
    const h = App.db.households[0], event = App.db.showCatalog[0];
    if (!App.ui.showClubId) App.ui.showClubId = event.showClubId;
    if (name === "join" && App.ui.join.clubKey === "breed" && !App.ui.join.people[0].name) Object.assign(App.ui.join, {
      plan: "Family", people: h.people.map(({ name, division, dob }) => ({ name, division, dob })),
      email: h.email, phone: h.phone, address: h.address, state: h.state, country: "USA", rabbitry: "Demo Rabbitry",
    });
    if (name === "addmember" && !App.ui.nm.people[0][0]) Object.assign(App.ui.nm, {
      people: [["Casey Example", "Adult"]], email: "casey@example.com", phone: "555-0100", address: "100 Sample Lane", state: "UT", ref: "DEMO-100",
    });
    if (name === "showpublish" && !App.ui.publish.city) Object.assign(App.ui.publish, {
      date: "2027-02-20", city: "Sample City", state: "WY", shows: [{ name: "Open A", type: "Open", arba: "YOA9001" }, { name: "Youth A", type: "Youth", arba: "YYA9002" }],
    });
    if (name === "host" && !App.ui.rq.club) Object.assign(App.ui.rq, {
      q: event.club, eventPick: event.id, club: event.club, city: event.city, state: event.state, date: event.date,
      secretary: event.secretary, secEmail: event.secEmail, shows: structuredClone(event.shows),
    });
    if (name === "newsanction" && !arg && !App.ui.ms.club) Object.assign(App.ui.ms, {
      club: "Sample Valley Rabbit Club", city: "Sample City", state: "UT", date: "2027-02-27",
      secretary: "Taylor Example", secEmail: "taylor@example.com", requestedBy: "Casey Example", requesterEmail: "casey@example.com",
      shows: [{ name: "Open A", type: "Open", arba: "YOA9010" }, { name: "Youth A", type: "Youth", arba: "YYA9011" }], ref: "DEMO-CHECK-104", note: "Fictional mailed request.",
    });
    if (name === "registershow" && App.ui.entryDraft && !App.ui.entryDraft.rabbits[0].ear) {
      const e = B.entryEvent(App.db, arg);
      App.ui.entryDraft.rabbits = [{ ear: "DEMO-NEW", breed: "Rhinelander", variety: "Blue", sex: "Buck", className: "Senior", shows: [e.shows[0].arba] }];
    }
  }
  const api = { buildSampleSeed, populateClubSamples, sampleUI, SAMPLE_BREEDERS: breeders };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
