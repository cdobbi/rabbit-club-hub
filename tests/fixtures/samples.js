/* Fictional preview data for tests, kept separate from the app. */
(function (root) {
  require("./sample-seed.js").install();
  const B = require("../../js/data.js");
  const breeders = [
    { name: "Morgan Ellis", rabbitry: "Ridgeline Rabbitry", city: "Logan", state: "UT", email: "ridge@example.com", phone: "" },
    { name: "Taylor Brooks", rabbitry: "Meadow Run Rabbits", city: "Casper", state: "WY", email: "meadow@example.com", phone: "" },
    { name: "Alex Rowan", rabbitry: "Rowan Valley Rabbitry", city: "Zanesville", state: "OH", email: "valley@example.com", phone: "" },
  ];
  function addHostHistoryExamples(db) {
    if (db.hostHistoryExamples !== undefined) return;
    db.hostHistoryExamples = [
      ["Great Lakes Rabbit & Cavy Club", "2026-10-17", 84, 27, 29, ""],
      ["Great Lakes Rabbit & Cavy Club", "2026-09-19", 112, 34, 36, ""],
      ["Great Lakes Rabbit & Cavy Club", "2026-08-15", 76, 24, 25, ""],
      ["Great Lakes Rabbit & Cavy Club", "2026-07-11", 93, 30, 32, ""],
      ["Great Lakes Rabbit & Cavy Club", "2026-05-09", 65, 21, 22, ""],
      ["Golden Bear Rabbit Fanciers", "2026-10-03", 105, 33, 35, ""],
      ["Golden Bear Rabbit Fanciers", "2026-09-05", 81, 26, 28, "RRCA: Processed"],
      ["Golden Bear Rabbit Fanciers", "2026-07-18", 69, 22, 23, "RRCA: Handed off"],
      ["Golden Bear Rabbit Fanciers", "2026-05-23", 94, 29, 30, "RRCA: Processed"],
      ["Golden Bear Rabbit Fanciers", "2026-03-07", 72, 23, 24, "RRCA: Processed"],
    ].map(([club, date, rabbits, exhibitors, registrations, reports]) => ({ club, date, rabbits, exhibitors, registrations, reports }));
  }
  function addHostEntryExamples(db) {
    if (db.sampleHostEntriesVersion === 3) return;
    const examples = [
      ["CATD1", "Great Lakes Rabbit & Cavy Club", ["H2", "H3", "H5", "H6"], ["GL-DEMO-1", "GL-DEMO-2", "GL-DEMO-3", "GL-DEMO-4"]],
      ["CATD3", "Golden Bear Rabbit Fanciers", ["H1", "H4"], ["GB-DEMO-1", "GB-DEMO-2"]],
    ];
    let complete = true;
    for (const [eventId, clubName, householdIds, ears] of examples) {
      const event = B.openEntryEvents(db, B.TODAY).find((e) => e.id === eventId && e.club === clubName);
      const show = event?.shows.find((s) => s.type === "Open");
      if (!event || !show) {
        console.warn("Cannot add sample exhibitor entries: the demo show is unavailable:", clubName);
        complete = false;
        continue;
      }
      const households = householdIds.map((id) => db.households.find((h) => h.id === id));
      const people = households.map((h) => h?.people.find((p) => p.division === "Adult"));
      if (households.some((h) => !h) || people.some((p) => !p)) {
        console.warn("Cannot add sample exhibitor entries: a demo exhibitor is unavailable:", clubName);
        complete = false;
        continue;
      }
      for (let i = 0; i < households.length; i++) {
        const household = households[i], person = people[i];
        const ear = ears[i];
        const existing = db.registrations.filter((r) => r.catalogId === event.id && r.householdId === household.id &&
          r.exhibitorId === person.id && r.status !== "Withdrawn");
        const rabbit = (index) => ({ ear: index ? `${ear}-${index + 1}` : ear,
          breed: i === 1 ? "Holland Lop" : "Rhinelander", variety: i === 1 ? "Broken" : "Black",
          sex: i === 2 ? "Buck" : "Doe", className: "Senior", shows: [show.arba] });
        if (existing.length) {
          const original = existing[0];
          if (i > 0 && existing.length === 1 && !original.entryPayment && original.email === `${ear.toLowerCase()}@example.com` &&
              original.rabbits.length === 1 && original.rabbits[0].ear === ear &&
              original.rabbits[0].shows.length === 1 && original.rabbits[0].shows[0] === show.arba) {
            B.submitRegistration(db, event.id, { householdId: household.id, exhibitorId: person.id,
              email: original.email, rabbits: Array.from({ length: i }, (_, index) => rabbit(index + 1)) }, B.TODAY);
          }
          continue;
        }
        const row = B.submitRegistration(db, event.id, { householdId: household.id, exhibitorId: person.id,
          email: `${ear.toLowerCase()}@example.com`,
          rabbits: Array.from({ length: i + 1 }, (_, index) => rabbit(index)) }, B.TODAY);
        if (i === 1) B.reviewRegistration(db, event.showClubId, row.id, "Reviewed (demo)", "");
        if (i === 2) B.reviewRegistration(db, event.showClubId, row.id, "Needs correction", "Please confirm the rabbit's variety.");
      }
    }
    if (complete) db.sampleHostEntriesVersion = 3;
  }
  function addHostJudgeExamples(db) {
    if (db.sampleHostJudgesVersion === 1) return;
    for (const [clubName, judges, history] of [
      ["Great Lakes Rabbit & Cavy Club",
        [["Taylor Whitfield", "judge@example.com", "202-555-0120", "Full-arch breed experience; enjoys teaching new exhibitors."],
         ["Renee Alvarado", "renee.alvarado@example.com", "202-555-0122", "ARBA-licensed all-breed judge; specializes in commercial and fancy breeds."],
         ["Marcus Tolliver", "marcus.tolliver@example.com", "202-555-0123", "Longtime breeder and judge; mentors youth exhibitors."]],
        [["2026-09-19", "Late Summer Show", 1], ["2026-06-13", "Spring Classic", 2], ["2026-03-14", "Spring Classic", 0]]],
      ["Golden Bear Rabbit Fanciers",
        [["Dana Mercer", "dana.mercer@example.com", "202-555-0140", "ARBA-licensed judge for fancy and commercial breeds."],
         ["Samuel Ortiz", "samuel.ortiz@example.com", "202-555-0141", "Experienced rabbit breeder and youth show judge."],
         ["Leah Kim", "leah.kim@example.com", "202-555-0142", "All-breed judge with specialty show experience."]],
        [["2026-10-03", "Fall Show", 0], ["2026-08-22", "Summer Show", 1], ["2026-05-16", "Spring Show", 2]]],
    ]) {
      const club = db.showClubs.find((c) => c.name === clubName);
      if (!club) continue;
      if (club.judges.length) continue;
      const added = judges.map(([name, email, phone, bio]) => B.saveHostContact(db, club.id, "judges", { name, email, phone, bio }));
      for (const [date, show, judgeIndex] of history) {
        const judge = added[judgeIndex];
        if (judge && !club.judgingHistory.some((h) => h.judgeId === judge.id && h.date === date && h.show === show)) {
          B.addJudgingDate(db, club.id, { judgeId: judge.id, date, show });
        }
      }
    }
    db.sampleHostJudgesVersion = 1;
  }
  function addMemberExamples(db) {
    if (db.sampleMemberExamplesVersion === 1) return;
    const household = db.households.find((h) => h.id === "H1");
    const person = household?.people.find((p) => p.id === "H1-1" && p.division === "Adult");
    if (!household || !person) {
      console.warn("Cannot add member sample data: the demo household or adult exhibitor is unavailable.");
      return;
    }

    if (!db.applications.some((a) => a.requesterHouseholdId === household.id && a.people.some((p) => p.name === "Jamie Sample"))) {
      B.submitMembership(db, { clubKey: "breed", householdId: null, requesterHouseholdId: household.id,
        recipientChoice: "other", recipientExisting: "no", recipientName: "Jamie Sample", action: "new", plan: "Individual",
        years: 1, region: "Domestic", people: [{ name: "Jamie Sample", division: "Adult", dob: "" }],
        email: "jamie.sample@example.com", phone: "202-555-0182", address: "100 Sample Lane, Logan, UT 84321",
        state: "UT", country: "USA", rabbitry: "", payment: "Card (demo)", consent: true }, B.TODAY);
    }

    const event = B.openEntryEvents(db, B.TODAY).find((e) => e.id === "CATD2");
    if (event && event.shows.length >= 2 && event.shows.every((s) => s.type === "Open")) {
      const ears = ["MEM-DEMO-1", "MEM-DEMO-2"];
      const duplicate = db.registrations.some((r) => r.catalogId === event.id && r.exhibitorId === person.id &&
        r.status !== "Withdrawn" && r.rabbits.some((rabbit) => ears.includes(rabbit.ear.toUpperCase())));
      if (!duplicate) B.submitRegistration(db, event.id, { householdId: household.id, exhibitorId: person.id,
        email: "member.preview@example.com", rabbits: ears.map((ear, i) => ({ ear, breed: "Rhinelander",
          variety: i ? "Blue" : "Black", sex: i ? "Buck" : "Doe", className: "Senior", shows: event.shows.map((show) => show.arba) })) }, B.TODAY);

      for (const [index, method] of [[0, "Card (demo)"], [1, "Check"]]) {
        const show = event.shows[index];
        const taken = db.sanctions.some((s) => s.arba === show.arba) ||
          db.events.some((e) => e.status === "requested" && e.shows.some((s) => s.arba === show.arba));
        if (taken) continue;
        db.events.push({ id: B.nextId(db, "E"), catalogId: event.id, club: event.club, city: event.city,
          state: event.state, date: event.date, secretary: event.secretary, secEmail: event.secEmail,
          requestedBy: person.name, requesterEmail: "member.preview@example.com", requesterHouseholdId: household.id,
          beneficiary: person.name, source: "Portal", receivedOn: B.TODAY, status: "requested", paid: false,
          paymentMethod: method, report: "upcoming", reportOn: null, reminders: [], note: "", shows: [{ ...show }] });
      }
    } else console.warn("Cannot add member show and sanction examples: the demo event is unavailable or entries are closed.");

    const sanction = db.sanctions.find((s) => s.number === "RHYOA4862" && s.type === "Open");
    const show = sanction && db.events.find((e) => e.id === sanction.eventId && e.status === "sanctioned");
    if (show && show.date <= B.TODAY && household.active && household.joined <= show.date && (!household.expires || household.expires >= show.date)) {
      for (const [category, points] of [["Sweepstakes", 12], ["Quality Points", 2], ["Rabbit of the Year", 4], ["Herdsman", 1]]) {
        if (db.pointEntries.some((r) => r.personId === person.id && r.ear.toUpperCase() === "MEM-DEMO-3" && r.sanctionNumber === sanction.number && r.category === category)) continue;
        B.savePointEntry(db, { householdId: household.id, personId: person.id, sanctionNumber: sanction.number,
          date: show.date, division: "Open", ear: "MEM-DEMO-3", variety: "Black", category, eventType: "Show",
          points, award: "BOB", status: "Reviewed", rabbitCount: 8, exhibitorCount: 4, source: "Fictional show report" });
      }
    } else console.warn("Cannot add member points examples: the demo sanction or eligible membership is unavailable.");
    db.sampleMemberExamplesVersion = 1;
  }
  function addHostMembershipExamples(db) {
    if (db.sampleHostMembershipExamplesVersion === 1) return;
    if (!db.households.some((h) => h.id === "H1")) {
      console.warn("Cannot add host membership examples: the demo requester is unavailable.");
      return;
    }
    for (const [clubName, name, email, state] of [
      ["Great Lakes Rabbit & Cavy Club", "Alex Sample", "alex.sample@example.com", "MI"],
      ["Golden Bear Rabbit Fanciers", "Riley Sample", "riley.sample@example.com", "CA"],
    ]) {
      const club = db.showClubs.find((c) => c.name === clubName);
      if (!club || !Number.isFinite(club.dues?.Individual)) {
        console.warn("Cannot add host membership example: the club or its individual dues are unavailable:", clubName);
        continue;
      }
      if (db.applications.some((a) => a.clubKey === club.id && a.email?.toLowerCase() === email)) continue;
      B.submitMembership(db, { clubKey: club.id, householdId: null, requesterHouseholdId: "H1",
        recipientChoice: "other", recipientExisting: "no", recipientName: name, action: "new", plan: "Individual",
        years: 1, region: "Domestic", people: [{ name, division: "Adult", dob: "" }], email,
        phone: "202-555-0183", address: "100 Sample Lane", state, country: "USA", rabbitry: "",
        payment: "Check" }, B.TODAY);
    }
    db.sampleHostMembershipExamplesVersion = 1;
  }
  function addMemberHostMemberships(db) {
    if (db.sampleMemberHostMembershipsVersion === 1) return;
    const household = db.households.find((h) => h.id === "H1"), person = household?.people[0];
    if (!person) {
      console.warn("Cannot add member host memberships: the demo household is unavailable.");
      return;
    }
    for (const name of ["Great Lakes Rabbit & Cavy Club", "Golden Bear Rabbit Fanciers"]) {
      const club = db.showClubs.find((c) => c.name === name);
      if (!club) {
        console.warn("Cannot add member host membership: the demo club is unavailable:", name);
        continue;
      }
      if (club.members.some((member) => member.householdId === household.id)) continue;
      club.members.push({ id: B.nextId(db, "HM"), householdId: household.id, name: person.name,
        division: person.division, dob: person.dob, email: household.email, phone: household.phone,
        address: household.address, role: "Member", expires: "2027-12-31" });
    }
    db.sampleMemberHostMembershipsVersion = 1;
  }
  function populateClubSamples(db) {
    B.addHostReportExamples(db);
    addHostHistoryExamples(db);
    if (!db.samplePublishedShowsVersion && B.addDemoPublishedShows(db)) db.samplePublishedShowsVersion = 1;
    addHostEntryExamples(db);
    addHostJudgeExamples(db);
    if (!db.sampleHostPresidentVersion) {
      for (const [clubName, name, email] of [
        ["Great Lakes Rabbit & Cavy Club", "Alex Hart", "glrcc.president@example.com"],
        ["Golden Bear Rabbit Fanciers", "Riley West", "goldenbear.president@example.com"],
      ]) {
        const club = db.showClubs.find((c) => c.name === clubName);
        if (club && !club.officers.some((officer) => officer.bio.trim().toLowerCase() === "president")) {
          B.saveHostContact(db, club.id, "officers", { name, email, phone: "", bio: "President" });
        }
      }
      db.sampleHostPresidentVersion = 1;
    }
    if (db.portalSampleVersion === 3) { addMemberExamples(db); addHostMembershipExamples(db); addMemberHostMemberships(db); return db; }
    for (const c of db.showClubs) {
      if (!c.dues) c.dues = { Individual: 20, Youth: 10, Family: 30 };
      if (!Number.isFinite(c.entryFee)) c.entryFee = 4;
    }
    const sampleClub = db.showClubs.find((r) => r.id === db.showCatalog[0].showClubId);
    if (sampleClub && sampleClub.members.length < 6) {
      for (const [name, role, expires] of [["Hannah Brooks", "Member", "2027-06-30"], ["Dale Whitaker", "Member", "2027-06-30"], ["Priya Nair", "Youth", "2027-06-30"],
        ["Eli Thornton", "Member", "2026-10-31"], ["Marcy Lowell", "Member", "2027-06-30"], ["Owen Pratt", "Family", "2027-06-30"]]) {
        sampleClub.members.push({ id: `${sampleClub.id}-${sampleClub.members.length + 1}`, name, email: name.toLowerCase().replace(/ /g, ".") + "@example.com", phone: "202-555-0130", role, expires });
      }
    }
    const c = db.showClubs.find((r) => r.id === db.showCatalog[0].showClubId);
    if (c && !c.judges.length) {
      const judge = B.saveHostContact(db, c.id, "judges", { name: "Taylor Whitfield", email: "judge@example.com", phone: "202-555-0120", bio: "Full-arch breed experience; enjoys teaching new exhibitors." });
      B.addJudgingDate(db, c.id, { judgeId: judge.id, date: "2026-03-14", show: "Spring Classic" });
      B.addJudgingDate(db, c.id, { judgeId: judge.id, date: "2025-11-08", show: "Fall Show" });
      B.addJudgingDate(db, c.id, { judgeId: judge.id, date: "2026-12-12", show: "Winter Show" });
      const second = B.saveHostContact(db, c.id, "judges", { name: "Renee Alvarado", email: "renee.alvarado@example.com", phone: "202-555-0122", bio: "ARBA-licensed all-breed judge; specializes in commercial and fancy breeds." });
      B.addJudgingDate(db, c.id, { judgeId: second.id, date: "2026-09-19", show: "Late Summer Show" });
      B.addJudgingDate(db, c.id, { judgeId: second.id, date: "2025-12-06", show: "Winter Show" });
      const third = B.saveHostContact(db, c.id, "judges", { name: "Marcus Tolliver", email: "marcus.tolliver@example.com", phone: "202-555-0123", bio: "Longtime breeder and judge; mentors youth exhibitors." });
      B.addJudgingDate(db, c.id, { judgeId: third.id, date: "2026-06-13", show: "Spring Classic" });
      for (const [name, role] of [["Morgan Hale", "President"], ["Casey Lindgren", "Vice President"], ["Riley Chen", "Director"]]) {
        B.saveHostContact(db, c.id, "officers", { name, email: role.toLowerCase().replace(/ /g, "") + "@example.com", phone: "202-555-0121", bio: role });
      }
    }
    const examples = [
      ["H1", "H1-1", "RHYOA0951", "AV-21", "Black", 32, "Show", "BOB"], ["H1", "H1-1", "RHXOA2201", "AV-09", "Blue", 24, "Nationals", "BOB"],
      ["H1", "H1-1", "RHZOA0311", "AV-21", "Black", 42, "Convention", "BOB"], ["H1", "H1-1", "RHXOA2817", "AV-21", "Black", 28, "Show", "BOS"],
      ["H1", "H1-1", "RHYOA4862", "AV-09", "Blue", 36, "Show", "BOB"], ["H1", "H1-1", "RHXOA2203", "AV-14", "Blue", 18, "Show", "2nd place"],
      ["H1", "H1-3", "RHYYA0952", "LA-12", "Black", 18, "Show", "BOB"], ["H1", "H1-3", "RHYYA1031", "LA-15", "Blue", 21, "Nationals", "BOS"],
      ["H1", "H1-3", "RHXYA2818", "LA-12", "Black", 26, "Show", "BOB"], ["H1", "H1-3", "RHYYA4863", "LA-15", "Blue", 22, "Show", "BOS"], ["H1", "H1-3", "RHZYA0409", "LA-12", "Black", 15, "Show", "2nd place"],
      ["H2", "H2-1", "RHXOA2203", "EH-10", "Black", 36, "Show", "BOB"], ["H2", "H2-1", "RHYOA0951", "EH-10", "Black", 20, "Show", "BOS"],
      ["H2", "H2-1", "RHZOA0311", "EH-11", "Blue", 30, "Convention", "BOB"], ["H2", "H2-1", "RHXOA2817", "EH-10", "Black", 34, "Show", "BOB"], ["H2", "H2-1", "RHYOA4864", "EH-11", "Blue", 25, "Show", "BOS"],
      ["H2", "H2-3", "RHYYA0952", "WH-03", "Blue", 22, "Show", "BOS"], ["H2", "H2-3", "RHYYA1031", "WH-03", "Blue", 28, "Nationals", "BOB"],
      ["H2", "H2-3", "RHXYA2818", "WH-04", "Black", 17, "Show", "2nd place"], ["H2", "H2-3", "RHYYA4863", "WH-03", "Blue", 19, "Show", "BOS"],
      ["H3", "H3-1", "RHYOA0951", "TC-07", "Black", 26, "Show", "BOB"], ["H3", "H3-1", "RHXOA2201", "TC-07", "Black", 31, "Nationals", "BOB"],
      ["H3", "H3-1", "RHZOS0312", "TC-08", "Blue", 22, "Convention", "BOS"], ["H3", "H3-1", "RHYOA4862", "TC-07", "Black", 27, "Show", "BOS"],
      ["H3", "H3-3", "RHYYA0952", "BC-02", "Black", 14, "Show", "2nd place"], ["H3", "H3-3", "RHZYA0409", "BC-02", "Black", 20, "Show", "BOS"], ["H3", "H3-3", "RHXYA2818", "BC-05", "Blue", 23, "Show", "BOS"],
      ["H3", "H3-4", "RHYYA1031", "FC-01", "Blue", 16, "Nationals", "2nd place"], ["H3", "H3-4", "RHYYA4863", "FC-01", "Blue", 21, "Show", "BOB"],
      ["H5", "H5-1", "RHXOA2201", "NQ-12", "Blue", 19, "Nationals", "BOS"], ["H5", "H5-1", "RHZOA0311", "NQ-12", "Blue", 24, "Convention", "BOS"], ["H5", "H5-1", "RHXOA2819", "NQ-13", "Black", 27, "Show", "BOB"],
      ["H6", "H6-1", "RHYOA0951", "GM-04", "Black", 17, "Show", "2nd place"], ["H6", "H6-1", "RHXOA2203", "GM-04", "Black", 23, "Show", "BOS"], ["H6", "H6-1", "RHYOA4864", "GM-06", "Black", 30, "Show", "BOB"],
      ["H7", "H7-1", "RHYYA0952", "IB-01", "Blue", 12, "Show", "2nd place"], ["H7", "H7-1", "RHZYA0409", "IB-01", "Blue", 18, "Show", "BOS"], ["H7", "H7-1", "RHYYA4863", "IB-02", "Black", 15, "Show", "2nd place"],
      ["H8", "H8-1", "RHZOA0311", "DW-05", "Black", 21, "Convention", "2nd place"], ["H8", "H8-1", "RHXOA2819", "DW-05", "Black", 25, "Show", "BOS"],
      ["H10", "H10-1", "RHXOA2201", "CV-02", "Black", 16, "Nationals", "2nd place"], ["H10", "H10-1", "RHZOS0527", "CV-03", "Blue", 20, "Show", "BOB"],
      ["H12", "H12-1", "RHYYA1031", "MF-01", "Black", 14, "Nationals", "2nd place"], ["H12", "H12-1", "RHXYA2818", "MF-01", "Black", 19, "Show", "BOS"],
    ];
    const categoryPoints = { "Sweepstakes": (p) => p, "Quality Points": (p) => (p >= 30 ? 3 : 2), "Rabbit of the Year": (p) => Math.max(2, Math.round(p / 3)), "Herdsman": (p) => (p >= 25 ? 2 : 1) };
    for (const [householdId, personId, number, ear, variety, points, eventType, award] of examples) {
      const s = db.sanctions.find((r) => r.number === number);
      const e = s && db.events.find((r) => r.id === s.eventId);
      if (!e) throw new Error("Sample ledger requires its linked issued sanction.");
      for (const category of B.POINT_CATEGORIES) {
        if (category !== "Sweepstakes" && !["BOB", "BOS"].includes(award)) continue;
        if (db.pointEntries.some((r) => r.personId === personId && r.ear === ear && r.sanctionNumber === number && r.category === category)) continue;
        B.savePointEntry(db, { householdId, personId, sanctionNumber: number, date: e.date, division: s.type,
          ear, variety, category, eventType, points: categoryPoints[category](points), award, status: "Reviewed", rabbitCount: 8, exhibitorCount: 4,
          source: `Show report ${number}` });
      }
    }
    const pending = db.sanctions.find((r) => r.number === "RHXOA2819"), pendingEvent = pending && db.events.find((r) => r.id === pending.eventId);
    if (pendingEvent && !db.pointEntries.some((r) => r.status === "Draft")) {
      B.savePointEntry(db, { householdId: "H6", personId: "H6-1", sanctionNumber: pending.number, date: pendingEvent.date, division: pending.type, ear: "GM-07",
        variety: "Black", category: "Sweepstakes", eventType: "Show", points: 14, award: "2nd place", status: "Draft", rabbitCount: 8, exhibitorCount: 4,
        source: "Report line awaiting club review" });
    }
    db.portalSampleVersion = 3;
    addMemberExamples(db);
    addHostMembershipExamples(db);
    addMemberHostMemberships(db);
    return db;
  }
  function buildSampleSeed() {
    const db = B.buildSeed(), h = db.households[0];
    db.applications = [
      { id: "J-SAMPLE", date: B.TODAY, action: "new", plan: "Individual", years: 1, region: "Domestic", payment: "Check", amount: B.membershipFee(db.club, "Individual", 1, "new", "Domestic"), people: [{ name: "Casey Morgan", division: "Adult", dob: "" }], email: "casey@example.com", phone: "202-555-0100", address: "100 Maple Lane", state: "UT", country: "USA", rabbitry: "Morgan Rabbitry", status: "Pending review" },
      { id: "J-SAMPLE2", date: B.TODAY, action: "renew", plan: "Youth", years: 1, region: "Domestic", payment: "PayPal", amount: B.membershipFee(db.club, "Youth", 1, "renew", "Domestic"), people: [{ name: "Robin Keller", division: "Youth", dob: "2013-05-10" }], email: "robin@example.com", phone: "202-555-0101", address: "200 Cedar Lane", state: "WY", country: "USA", rabbitry: "", status: "Pending review" },
    ];
    for (const e of db.showCatalog.filter((e) => !e.id.startsWith("CATD"))) {
      const person = h.people[0];
      B.submitRegistration(db, e.id, { householdId: h.id, exhibitorId: person.id, email: h.email,
        rabbits: [{ ear: "AV-3" + e.id.slice(3), breed: "Rhinelander", variety: "Black", sex: "Doe", className: "Senior", shows: [e.shows[0].arba] }] }, B.TODAY);
    }
    return B.validateDatabase(populateClubSamples(db));
  }
  function sampleUI(App, name, arg) {
    const h = App.db.households[0], event = App.db.showCatalog[0];
    if (!App.ui.showClubId) App.ui.showClubId = event.showClubId;
    if (name === "join" && App.ui.join.clubKey === "breed" && !App.ui.join.people[0].name) Object.assign(App.ui.join, {
      plan: "Family", people: h.people.map(({ name, division, dob }) => ({ name, division, dob })),
      email: h.email, phone: h.phone, address: h.address, state: h.state, country: "USA", rabbitry: "Morgan Rabbitry",
    });
    if (name === "addmember" && !App.ui.nm.people[0][0]) Object.assign(App.ui.nm, {
      people: [["Casey Morgan", "Adult"]], email: "casey@example.com", phone: "202-555-0100", address: "100 Maple Lane", state: "UT", ref: "CHK-1004",
    });
    if (name === "showpublish" && !App.ui.publish.city) Object.assign(App.ui.publish, {
      date: "2027-02-20", city: "Logan", state: "WY", shows: [{ name: "Open A", type: "Open", arba: "YOA9001" }, { name: "Youth A", type: "Youth", arba: "YYA9002" }],
    });
    if (name === "host" && !App.ui.rq.club) Object.assign(App.ui.rq, {
      q: event.club, eventPick: event.id, club: event.club, city: event.city, state: event.state, date: event.date,
      secretary: event.secretary, secEmail: event.secEmail, shows: structuredClone(event.shows),
    });
    if (name === "newsanction" && !arg && !App.ui.ms.club) Object.assign(App.ui.ms, {
      club: "Aspen Valley Rabbit Club", city: "Logan", state: "UT", date: "2027-02-27",
      secretary: "Taylor Brooks", secEmail: "taylor@example.com", requestedBy: "Casey Morgan", requesterEmail: "casey@example.com",
      shows: [{ name: "A", type: "Open", arba: "YOA9010" }, { name: "A", type: "Youth", arba: "YYA9011" }], ref: "CHK-104", note: "Mailed request.",
    });
    if (name === "registershow" && App.ui.entryDraft && !App.ui.entryDraft.rabbits[0].ear) {
      const e = B.entryEvent(App.db, arg);
      App.ui.entryDraft.rabbits = [{ ear: "AV-40", breed: "Rhinelander", variety: "Blue", sex: "Buck", className: "Senior", shows: [e.shows[0].arba] }];
    }
  }
  const api = { buildSampleSeed, populateClubSamples, sampleUI, SAMPLE_BREEDERS: breeders };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
