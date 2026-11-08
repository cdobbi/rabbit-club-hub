/* Breed Club Hub demo: fictional seed data and shared record rules.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function (root) {
  const TODAY = "2026-11-07";
  const SERVICE_PRICING = { breedPercent: 12.5, breedStandardPercent: 20, breedIntroYears: 1, showEvent: 49, showStandardEvent: 110, showIntroYears: 3, launchInMonths: 6, member: 0, currency: "USD", status: "Introductory production pricing" };
  function breedServiceFee(amount) {
    if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a nonnegative fee amount.");
    return Math.round(Math.round(amount * 100) * SERVICE_PRICING.breedPercent / 100) / 100;
  }
  const MEMBERSHIP_FEES = {
    Domestic: { Individual: [15, 10, 30, 25], Youth: [11, 6, 20, 15], "Husband/Wife": [20, 15, 45, 40], Family: [30, 25, 75, 70] },
    Foreign: { Individual: [25, 20, 55, 50], Youth: [20, 15, 45, 40], "Husband/Wife": [30, 25, 75, 70], Family: [40, 35, 95, 90] },
  };
  function membershipFee(plan, years, action, region) {
    const fees = MEMBERSHIP_FEES[region]?.[plan];
    if (!fees || ![1, 3].includes(years) || !["new", "renew"].includes(action)) throw new Error("Select a published membership plan, 1 or 3 years, new or renewal, and Domestic or Foreign.");
    return fees[(years === 3 ? 2 : 0) + (action === "renew" ? 1 : 0)];
  }
  function membershipPeopleError(plan, people) {
    const adults = people.filter((p) => p.division === "Adult").length;
    const youth = people.filter((p) => p.division === "Youth").length;
    if (people.some((p) => !p.name.trim() || !["Adult", "Youth"].includes(p.division))) return "Enter a name and division for each person.";
    if (plan === "Individual" && (adults !== 1 || youth !== 0)) return "Individual covers one adult.";
    if (plan === "Youth" && (youth !== 1 || adults !== 0)) return "Youth covers one youth.";
    if (plan === "Husband/Wife" && (adults !== 2 || youth !== 0)) return "Husband/Wife covers two adults in the same household.";
    if (plan === "Family" && (adults !== 2 || youth > 3)) return "Family covers two adults and up to three children.";
    return "";
  }

  function feeFor(club, event, show) {
    if (show.type === "Open") return club.fees.open;
    return event.shows.some((s) => s.type === "Open") ? 0 : club.fees.youth;
  }

  function eventTotal(club, event) {
    return event.shows.reduce((t, s) => t + feeFor(club, event, s), 0);
  }

  function nextId(db, letter) {
    db.seq += 1;
    return letter + db.seq;
  }

  function issueSanctions(db, event, onDate) {
    event.status = "sanctioned";
    event.issuedOn = onDate;
    for (const s of event.shows) {
      db.sanctions.push({
        id: nextId(db, "S"),
        eventId: event.id,
        show: s.name,
        type: s.type,
        arba: s.arba,
        prefix: db.club.prefix,
        number: db.club.prefix + s.arba,
        fee: feeFor(db.club, event, s),
        issuedOn: onDate,
      });
    }
  }

  function addPayment(db, p) {
    const pay = Object.assign({ id: nextId(db, "P") }, p);
    db.payments.push(pay);
    return pay;
  }

  function ensureWorkspaces(db) {
    if (!db.showClubs) {
      const clubs = [...new Map(db.events.map((e) => [e.club, e])).values()];
      db.showClubs = clubs.map((e, i) => ({
        id: "SC" + (i + 1), name: e.club, secretary: e.secretary, email: e.secEmail,
        members: [
          { id: "SC" + (i + 1) + "-1", name: e.secretary, email: e.secEmail, role: "Secretary", expires: "2027-12-31" },
          { id: "SC" + (i + 1) + "-2", name: "Morgan Sample", email: "morgan.sc" + (i + 1) + "@example.com", role: "Member", expires: "2027-12-31" },
        ],
      }));
    }
    if (!db.showCatalog) {
      db.showCatalog = [
        { id: "CAT1", club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-12-12", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com", shows: [{ name: "Open A", type: "Open", arba: "ZOA0711" }, { name: "Open B", type: "Open", arba: "ZOA0712" }, { name: "Youth A", type: "Youth", arba: "ZYA0713" }, { name: "Full Arch Frenzy", type: "Open", arba: "ZOS0714" }] },
        { id: "CAT2", club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2027-01-09", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com", shows: [{ name: "Open A", type: "Open", arba: "YOA3201" }, { name: "Youth A", type: "Youth", arba: "YYA3202" }] },
        { id: "CAT3", club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2027-01-23", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com", shows: [{ name: "Open A", type: "Open", arba: "YOA3020" }, { name: "Battle of the Blues", type: "Open", arba: "YOS3021" }] },
      ];
    }
    if (db.breeders === undefined) db.breeders = [];
    if (db.clubOffice === undefined) db.clubOffice = { inquiries: [], minutes: [] };
    if (db.registrations === undefined) db.registrations = [];
    if (db.memberResults === undefined) db.memberResults = [
      { ex: "Jordan Avery", div: "Open", pts: 487, place: "5th", shows: 4, origin: "seed",
        list: [["2026-10-03", "Golden Bear RF · Open B", "BOB", "Senior Doe · AV-21"], ["2026-09-26", "Prairie Wind RC · Battle of the Blues", "BOS", "Senior Buck · AV-09"], ["2026-08-01", "North Woods RC · Open A", "2nd", "Junior Doe · AV-30"]],
        rabbits: [["AV-21", "Senior Doe", "Black", "3 BOB", 196], ["AV-09", "Senior Buck", "Blue", "BOS · 2nd × 3", 171], ["AV-30", "Junior Doe", "Black", "2nd × 2", 120]] },
      { ex: "Lily Avery", div: "Youth", pts: 318, place: "2nd", shows: 3, origin: "seed",
        list: [["2026-09-26", "Prairie Wind RC · Youth A", "BOB", "Senior Doe · LA-12"], ["2026-09-12", "Keystone RB · Youth B", "1st", "Junior Buck · LA-15"], ["2026-07-11", "Great Lakes RCC · Youth A", "BOS", "Senior Doe · LA-12"]],
        rabbits: [["LA-12", "Senior Doe", "Black", "2 BOB · 1 BOS", 210], ["LA-15", "Junior Buck", "Blue", "1st × 2", 108]] },
    ];
    if (db.clubBusiness === undefined) db.clubBusiness = [
      { id: "CB1", title: "Member survey: 2027 nationals location", detail: "Anonymous · closes Nov 30", action: "Answer", origin: "seed" },
      { id: "CB2", title: "Officer election: Secretary & Treasurer", detail: "Secret ballot · closes Dec 15", action: "Vote", origin: "seed" },
      { id: "CB3", title: "Announcement", detail: "Winter newsletter deadline is Dec 1. Send photos to the editor.", action: "", origin: "seed" },
    ];
    return db;
  }

  function validateDatabase(db) {
    const arrays = ["households", "payments", "events", "sanctions", "exhibitors", "orphanReports", "audit"];
    if (!db || db.version !== 1 || !Number.isSafeInteger(db.seq) || db.seq < 0 || !db.club || typeof db.club.adminName !== "string" ||
        typeof db.club.abbr !== "string" || !db.club.secretary || !db.club.fees ||
        !Number.isFinite(db.club.fees.open) || !Number.isFinite(db.club.fees.youth) ||
        !db.standings || !Array.isArray(db.standings.Open) || !Array.isArray(db.standings.Youth) ||
        arrays.some((key) => !Array.isArray(db[key]))) throw new Error("Not a complete Club Hub data file. Required records or schema version are missing.");
    if (db.households.some((h) => !h || typeof h.id !== "string" || typeof h.name !== "string" || !Array.isArray(h.people) || h.people.some((p) => !p || typeof p.name !== "string")) ||
        db.events.some((e) => !e || typeof e.id !== "string" || typeof e.club !== "string" || !Array.isArray(e.shows) || e.shows.some((s) => !s || typeof s.arba !== "string")) ||
        arrays.filter((key) => !["households", "events"].includes(key)).some((key) => db[key].some((row) => !row || typeof row !== "object"))) throw new Error("The data file contains invalid membership, show or record rows.");
    if ((db.showClubs !== undefined && (!Array.isArray(db.showClubs) || db.showClubs.some((c) => !c || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.members)))) ||
        (db.showCatalog !== undefined && (!Array.isArray(db.showCatalog) || db.showCatalog.some((e) => !e || typeof e.id !== "string" || !Array.isArray(e.shows)))) ||
        (db.applications !== undefined && !Array.isArray(db.applications))) throw new Error("The data file contains invalid workspace records.");
    if (db.breeders !== undefined && (!Array.isArray(db.breeders) || db.breeders.some((b) => !b ||
        ["id", "name", "rabbitry", "city", "state", "email", "phone", "source", "importedOn"].some((k) => typeof b[k] !== "string") ||
        b.origin !== "actual-public" || !b.name.trim() || !/^\S+@\S+\.\S+$/.test(b.email)) ||
        new Set(db.breeders.map((b) => b.id)).size !== db.breeders.length)) throw new Error("Breeders must be valid, uniquely identified actual public listings; breeder seed data is not accepted.");
    if ((db.memberResults !== undefined && (!Array.isArray(db.memberResults) || db.memberResults.some((r) => !r || typeof r.ex !== "string" || !Array.isArray(r.list) || !Array.isArray(r.rabbits)))) ||
        (db.clubBusiness !== undefined && (!Array.isArray(db.clubBusiness) || db.clubBusiness.some((r) => !r || typeof r.title !== "string" || typeof r.detail !== "string")))) throw new Error("Invalid member result or club business records.");
    ensureWorkspaces(db);
    validateClubOffice(db);
    validateRegistrations(db);
    return db;
  }

  function officeScope(db, key) {
    if (key === "breed") return { workspace: "breed", clubId: db.club.abbr, name: db.club.name };
    const club = db.showClubs.find((c) => c.id === key);
    if (!club) throw new Error("Select a club on file for the secretary desk.");
    return { workspace: "show", clubId: club.id, name: club.name };
  }

  function officeText(value, label, maximum, optional = false) {
    if (typeof value !== "string" || (!optional && !value.trim()) || value.length > maximum) throw new Error(`Enter ${label} (${maximum} characters maximum).`);
    return value.trim();
  }

  function officeDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error("Enter a valid calendar date.");
    return value;
  }

  function officeFields(kind, input) {
    if (!input || typeof input !== "object") throw new Error("Enter a club secretary record.");
    const row = { date: officeDate(input.date) };
    if (kind === "inquiries") {
      row.from = officeText(input.from, "the sender's name", 200);
      row.email = officeText(input.email, "a reply email or leave it blank", 254, true);
      if (row.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(row.email)) throw new Error("Enter a valid reply email.");
      row.subject = officeText(input.subject, "an inquiry subject", 200);
      row.notes = officeText(input.notes, "inquiry notes", 10000, true);
      if (!["Open", "Resolved"].includes(input.status)) throw new Error("Select Open or Resolved for the inquiry.");
      row.status = input.status;
    } else if (kind === "minutes") {
      row.title = officeText(input.title, "a meeting title", 200);
      row.body = officeText(input.body, "meeting minutes", 20000);
    } else throw new Error("Select inquiries or minutes.");
    return row;
  }

  function officeRows(db, key, kind, publishedOnly = false) {
    const scope = officeScope(db, key);
    if (!["inquiries", "minutes"].includes(kind) || (publishedOnly && kind !== "minutes")) throw new Error("Select inquiries or minutes.");
    return db.clubOffice[kind].filter((r) => r.workspace === scope.workspace && r.clubId === scope.clubId && (!publishedOnly || r.published));
  }

  function saveOfficeRecord(db, key, kind, input, id) {
    const scope = officeScope(db, key), fields = officeFields(kind, input);
    const existing = id ? officeRows(db, key, kind).find((r) => r.id === id) : null;
    if (id && !existing) throw new Error("That record does not belong to this club.");
    if (existing?.published) throw new Error("Unshare these minutes before editing the draft.");
    if (existing) Object.assign(existing, fields);
    else {
      const row = Object.assign({ id: nextId(db, kind === "minutes" ? "M" : "I"), workspace: scope.workspace, clubId: scope.clubId }, fields);
      if (kind === "minutes") row.published = false;
      db.clubOffice[kind].push(row);
      return row;
    }
    return existing;
  }

  function shareMinutes(db, key, id, published) {
    const row = officeRows(db, key, "minutes").find((r) => r.id === id);
    if (!row || typeof published !== "boolean") throw new Error("Select this club's minutes and a valid sharing choice.");
    row.published = published;
    return row;
  }

  function validateClubOffice(db) {
    const office = db.clubOffice;
    if (!office || !Array.isArray(office.inquiries) || !Array.isArray(office.minutes)) throw new Error("Invalid club secretary records.");
    const ids = new Set();
    for (const kind of ["inquiries", "minutes"]) {
      for (const row of office[kind]) {
        if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id)) throw new Error("Club secretary records need unique IDs.");
        ids.add(row.id);
        const scope = officeScope(db, row.workspace === "breed" ? "breed" : row.clubId);
        if (row.workspace !== scope.workspace || row.clubId !== scope.clubId) throw new Error("Invalid secretary record club.");
        officeFields(kind, row);
        if (kind === "minutes" && typeof row.published !== "boolean") throw new Error("Minutes need an explicit sharing status.");
      }
    }
  }

  function resetDemoRecords(db) {
    if (db.registrations?.length) throw new Error("Demo reset is disabled while show registrations exist. Export a full backup and use a separate demo file to avoid losing linked entries.");
    const seed = buildSeed();
    seed.breeders = structuredClone(db.breeders || []);
    if (db.breederSource) seed.breederSource = structuredClone(db.breederSource);
    if (db.clubOffice && (db.clubOffice.inquiries.length || db.clubOffice.minutes.length)) {
      seed.clubOffice = structuredClone(db.clubOffice);
      seed.club = structuredClone(db.club);
      seed.showClubs = structuredClone(db.showClubs);
      seed.seq = Math.max(seed.seq, db.seq);
    }
    return seed;
  }

  function entryEvent(db, id) {
    const event = db.showCatalog.find((e) => e.id === id);
    if (!event || !db.showClubs.some((c) => c.id === event.showClubId && c.name === event.club)) throw new Error("Select a show published by a participating host club.");
    return event;
  }
  function openEntryEvents(db, date) {
    return db.showCatalog.filter((e) => e.entriesOpen === true && e.date >= date &&
      db.showClubs.some((c) => c.id === e.showClubId && c.name === e.club)).slice().sort((a, b) => a.date.localeCompare(b.date));
  }
  function setEntriesOpen(db, eventId, clubId, open, date) {
    const event = db.showCatalog.find((e) => e.id === eventId), club = db.showClubs.find((c) => c.id === clubId);
    if (!event || !club || event.club !== club.name) throw new Error("This published show does not belong to the selected host club.");
    if (typeof open !== "boolean" || (open && event.date < date)) throw new Error("Only current or future shows can open demo entries.");
    event.showClubId = clubId;
    event.entriesOpen = open;
    return event;
  }
  function registrationFields(db, event, input) {
    if (!input || typeof input !== "object") throw new Error("Enter an exhibitor and rabbits.");
    const household = db.households.find((h) => h.id === input.householdId);
    const person = household?.people.find((p) => p.id === input.exhibitorId);
    if (!person) throw new Error("Choose an exhibitor from your demo household.");
    const email = officeText(input.email, "a contact email", 254);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new Error("Enter a valid contact email.");
    if (!Array.isArray(input.rabbits) || !input.rabbits.length) throw new Error("Add at least one rabbit.");
    const pairs = new Set();
    const rabbits = input.rabbits.map((r) => {
      if (!r || typeof r !== "object") throw new Error("Enter valid rabbit details.");
      const ear = officeText(r.ear, "an ear / tattoo number", 100).toUpperCase();
      const breed = officeText(r.breed, "a breed", 100), variety = officeText(r.variety, "a variety", 100);
      const className = officeText(r.className, "a class", 100);
      if (!["Buck", "Doe"].includes(r.sex)) throw new Error("Choose Buck or Doe.");
      if (!Array.isArray(r.shows) || !r.shows.length) throw new Error("Select at least one show for every rabbit.");
      for (const number of r.shows) {
        const show = event.shows.find((s) => s.arba === number);
        if (!show) throw new Error("Select only shows published for this event.");
        if (show.type === "Youth" && person.division !== "Youth") throw new Error("Youth shows require a Youth exhibitor.");
        const pair = ear + "\n" + number;
        if (pairs.has(pair)) throw new Error("The same rabbit cannot be entered twice in the same show.");
        pairs.add(pair);
      }
      return { ear, breed, variety, className, sex: r.sex, shows: [...r.shows] };
    });
    return { householdId: household.id, exhibitorId: person.id, exhibitor: person.name, email, rabbits };
  }
  function submitRegistration(db, eventId, input, date) {
    const event = entryEvent(db, eventId);
    if (!event.entriesOpen || event.date < date) throw new Error("Demo entries are closed for this show.");
    const fields = registrationFields(db, event, input);
    const previous = db.registrations.filter((r) => r.catalogId === eventId && r.exhibitorId === fields.exhibitorId && r.householdId === fields.householdId && r.status !== "Withdrawn");
    if (fields.rabbits.some((rabbit) => previous.some((r) => r.rabbits.some((old) => old.ear.trim().toUpperCase() === rabbit.ear && old.shows.some((s) => rabbit.shows.includes(s)))))) throw new Error("This exhibitor already has that rabbit entered in the same show. Withdraw the earlier registration before replacing it.");
    const submittedOn = officeDate(date);
    const row = Object.assign({ id: nextId(db, "REG"), catalogId: event.id, showClubId: event.showClubId, date: submittedOn, status: "Pending review", reviewNote: "" }, fields);
    db.registrations.push(row);
    return row;
  }
  function reviewRegistration(db, clubId, id, status, note) {
    const row = db.registrations.find((r) => r.id === id && r.showClubId === clubId);
    if (!row) throw new Error("That registration does not belong to this host club.");
    if (row.status === "Withdrawn" || !["Reviewed (demo)", "Needs correction"].includes(status)) throw new Error("Choose a review status for a non-withdrawn registration.");
    const reviewNote = officeText(note, "a review note", 2000, status !== "Needs correction");
    row.status = status;
    row.reviewNote = reviewNote;
    return row;
  }
  function withdrawRegistration(db, householdId, id) {
    const row = db.registrations.find((r) => r.id === id && r.householdId === householdId);
    if (!row || row.status === "Withdrawn") throw new Error("Select a current registration for your household.");
    row.status = "Withdrawn";
    return row;
  }
  function validateRegistrations(db) {
    if (!Array.isArray(db.registrations)) throw new Error("Invalid show registration records.");
    for (const e of db.showCatalog) {
      if (e.entriesOpen !== undefined && typeof e.entriesOpen !== "boolean") throw new Error("Show entry availability must be true or false.");
      if (e.entriesOpen || e.showClubId !== undefined) entryEvent(db, e.id);
    }
    const ids = new Set(), activeEntries = new Set();
    for (const r of db.registrations) {
      if (!r || typeof r.id !== "string" || !r.id || ids.has(r.id)) throw new Error("Show registrations need unique IDs.");
      ids.add(r.id);
      const event = entryEvent(db, r.catalogId);
      if (event.showClubId !== r.showClubId || !["Pending review", "Reviewed (demo)", "Needs correction", "Withdrawn"].includes(r.status)) throw new Error("Invalid show registration club or status.");
      const fields = registrationFields(db, event, r);
      if (r.status !== "Withdrawn") {
        for (const rabbit of fields.rabbits) for (const number of rabbit.shows) {
          const key = JSON.stringify([r.catalogId, r.householdId, r.exhibitorId, rabbit.ear, number]);
          if (activeEntries.has(key)) throw new Error("Duplicate active rabbit/show registration.");
          activeEntries.add(key);
        }
      }
      officeDate(r.date);
      officeText(r.reviewNote, "a review note", 2000, r.status !== "Needs correction");
      officeText(r.exhibitor, "an exhibitor name", 200);
    }
  }

  function handoffReport(db, eventId, showClubId, file, onDate) {
    const event = db.events.find((e) => e.id === eventId);
    const club = db.showClubs.find((c) => c.id === showClubId);
    if (!event || !club || event.club !== club.name) throw new Error("This show does not belong to the selected host club.");
    if (event.date > onDate) throw new Error("Reports can be handed off after the show date.");
    if (!event.paid || event.status !== "sanctioned" || !db.sanctions.some((s) => s.eventId === event.id)) throw new Error("The breed sanction must be paid and issued before this handoff.");
    if (event.report === "processed" || event.reportDelivery) throw new Error("This report is already received or processed.");
    if (!file || !file.name.trim() || !Number.isFinite(file.size) || file.size <= 0) throw new Error("Choose a nonempty show report file.");
    event.reportDelivery = { on: onDate, by: club.secretary, fromClubId: club.id, toClub: db.club.abbr, filename: file.name, size: file.size, simulated: true };
    return event.reportDelivery;
  }

  function buildSeed() {
    const db = {
      version: 1,
      seq: 1000,
      club: {
        name: "Rhinelander Rabbit Club of America",
        abbr: "RRCA",
        prefix: "RH",
        fees: { open: 12, youth: 4 },
        pointsYear: 2026,
        adminName: "Jordan Avery",
        secretary: { name: "Jordan Avery", email: "secretary@rrca-demo.example", paypal: "paypal@rrca-demo.example", mail: "PO Box 100, Sample City, UT 84000" },
      },
      households: [],
      payments: [],
      events: [],
      sanctions: [],
      exhibitors: [],
      orphanReports: [],
      standings: { Open: [], Youth: [] },
      audit: [],
    };

    const H = (id, name, plan, joined, expires, email, phone, address, state, people, notes) =>
      db.households.push({ id, name, plan, joined, expires, email, phone, address, state, notes: notes || "", active: true,
        people: people.map((p, i) => ({ id: id + "-" + (i + 1), name: p[0], division: p[1], dob: p[2] || "" })) });

    H("H1", "Avery household", "Family", "2025-09-30", "2027-06-30", "avery.family@example.com", "555-0101", "12 Juniper Ln, Sample City, UT 84000", "UT",
      [["Jordan Avery", "Adult"], ["Sam Avery", "Adult"], ["Lily Avery", "Youth", "2010-08-02"]], "$10 credit from an overpayment (late check).");
    H("H2", "Hartwell household", "Family", "2017-05-05", "2027-06-30", "hartwell.farm@example.com", "555-0102", "880 County Rd 9, Kenton, OH 43326", "OH",
      [["Ellis Hartwell", "Adult"], ["Mara Hartwell", "Adult"], ["Wren Hartwell", "Youth", "2011-03-14"]]);
    H("H3", "Calder household", "Family", "2026-07-01", "2029-06-30", "calder.ranch@example.com", "555-0103", "PO Box 58, Dixon, CA 95620", "CA",
      [["Tess Calder", "Adult"], ["Owen Calder", "Adult"], ["Bea Calder", "Youth", "2012-01-20"], ["Finn Calder", "Youth", "2013-06-09"]]);
    H("H4", "Rosalind Pike", "Life", "2015-08-13", null, "roz.pike@example.com", "555-0104", "41 Lakeview Rd, Iron River, WI 54847", "WI",
      [["Rosalind Pike", "Adult"]], "Goes by Roz.");
    H("H5", "Quill partnership", "Partnership", "2026-07-01", "2028-06-30", "quill.rabbitry@example.com", "555-0105", "PO Box 651, Redwood Valley, CA 95470", "CA",
      [["Nora Quill", "Adult"], ["June Quill", "Adult"]]);
    H("H6", "Gideon Marsh", "Individual", "2024-07-01", "2027-06-30", "gmarsh@example.com", "555-0106", "7 Pautz Rd, Maribel, WI 54227", "WI", [["Gideon Marsh", "Adult"]]);
    H("H7", "Ivy Bramble", "Youth", "2023-07-01", "2027-06-30", "bramble.bunnies@example.com", "555-0107", "100 Silver St, Paola, KS 66071", "KS", [["Ivy Bramble", "Youth", "2009-11-30"]]);
    H("H8", "Dana Whitlock", "Individual", "2026-09-19", "2029-06-30", "dwhitlock@example.com", "555-0108", "17 Rathbun Rd, Burt, MI 48417", "MI", [["Dana Whitlock", "Adult"]]);
    H("H9", "Pat Ellery", "Individual", "2020-06-30", "2026-06-30", "pellery@example.com", "555-0109", "44 Flatwoods Rd, Camden, TN 38320", "TN", [["Pat Ellery", "Adult"]]);
    H("H10", "Corin Vale", "Individual", "2023-11-02", "2027-06-30", "cvale@example.com", "555-0110", "17 County 41 Blvd, Red Wing, MN 55066", "MN", [["Corin Vale", "Adult"]], "Shows as Cory.");
    H("H11", "Harper Lindqvist", "Individual", "2025-12-31", "2026-12-31", "hlindqvist@example.com", "555-0111", "9 Mill Pond Rd, Queensbury, NY 12804", "NY", [["Harper Lindqvist", "Adult"]]);
    H("H12", "Milo Ferris", "Youth", "2025-12-31", "2026-12-31", "ferris.family@example.com", "555-0112", "2 Orchard Way, Beaver Springs, PA 17812", "PA", [["Milo Ferris", "Youth", "2012-04-18"]]);
    H("H13", "Ruth Okafor", "Complimentary", "2026-07-01", null, "rokafor@example.com", "555-0113", "63 Deer Rd, Amherst, WI 54406", "WI", [["Ruth Okafor", "Adult"]], "Newsletter editor.");
    H("H14", "Theo Banks", "Individual", "2022-04-01", "2026-03-31", "tbanks@example.com", "555-0114", "39 CR 31, Ault, CO 80610", "CO", [["Theo Banks", "Adult"]], "Imported from the old spreadsheet.");

    const memberPays = [
      ["H1", "2026-07-01", "Check", "#2214"], ["H2", "2026-06-12", "PayPal", "PP-88231"], ["H3", "2026-07-01", "PayPal", "PP-88410"],
      ["H4", "2015-08-13", "Check", "#0412"], ["H5", "2026-07-01", "Check", "#1001"], ["H6", "2026-06-20", "PayPal", "PP-87702"],
      ["H7", "2026-06-25", "Cash", "At nationals"], ["H8", "2026-09-19", "PayPal", "PP-90155"], ["H9", "2025-06-30", "Check", "#3390"],
      ["H10", "2026-06-02", "Check", "#5121"], ["H11", "2025-12-31", "PayPal", "PP-80117"], ["H12", "2025-12-31", "Check", "#0777"],
    ];
    for (const [hid, date, method, ref] of memberPays) {
      const h = db.households.find((x) => x.id === hid);
      const historicalAmounts = { Family: 25, Individual: 15, Youth: 10, Partnership: 20, Life: 250 };
      addPayment(db, { date, kind: "Membership", householdId: hid, amount: historicalAmounts[h.plan], method, ref, note: h.plan + " membership (historical sample)" });
    }

    const E = (o) => {
      const e = Object.assign({ id: nextId(db, "E"), status: "requested", paid: false, report: "upcoming", reportOn: null, reminders: [], receivedOn: o.receivedOn || o.date }, o);
      e.shows = o.shows.map(([name, type, arba]) => ({ name, type, arba }));
      db.events.push(e);
      return e;
    };
    const sanctioned = (e, issued, method, ref, paidOn) => {
      addPayment(db, { date: paidOn, kind: "Sanction", eventId: e.id, amount: eventTotal(db.club, e), method, ref, note: e.club });
      e.paid = true;
      issueSanctions(db, e, issued);
    };

    let e;
    e = E({ club: "Great Lakes Rabbit & Cavy Club", city: "Coldwater", state: "MI", date: "2026-07-11", secretary: "Rita Gomez", secEmail: "glrcc.secretary@example.com",
      requestedBy: "Dana Whitlock", requesterEmail: "dwhitlock@example.com", source: "Portal", receivedOn: "2026-06-18", report: "pending",
            reminders: [{ on: "2026-08-10", by: "Automatic" }, { on: "2026-09-09", by: "Automatic" }, { on: "2026-10-12", by: "Jordan Avery" }],
            shows: [["Open A", "Open", "YOA0951"], ["Youth A", "Youth", "YYA0952"], ["Youth B", "Youth", "YYA0954"]] });
    sanctioned(e, "2026-06-21", "PayPal", "PP-86001", "2026-06-20");

    e = E({ club: "North Woods Rabbit Club", city: "Rhinelander", state: "WI", date: "2026-08-01", secretary: "Hal Brekke", secEmail: "northwoods.shows@example.com",
      requestedBy: "Gideon Marsh", requesterEmail: "gmarsh@example.com", source: "Mail", receivedOn: "2026-07-02", report: "processed", reportOn: "2026-08-20",
      shows: [["Open A", "Open", "XOA2201"], ["Open B", "Open", "XOA2203"]] });
    sanctioned(e, "2026-07-06", "Check", "#1042", "2026-07-06");

    e = E({ club: "Keystone Rabbit Breeders", city: "Greensburg", state: "PA", date: "2026-09-12", secretary: "Lou Varga", secEmail: "keystone.rb@example.com",
      requestedBy: "Milo Ferris", requesterEmail: "ferris.family@example.com", source: "Portal", receivedOn: "2026-08-15", report: "pending",
            reminders: [{ on: "2026-10-12", by: "Automatic" }],
            shows: [["Youth A", "Youth", "YYA1031"], ["Youth B", "Youth", "ZYA0409"]] });
    sanctioned(e, "2026-08-18", "PayPal", "PP-89012", "2026-08-17");

    e = E({ club: "Prairie Wind Rabbit Club", city: "Wabash", state: "IN", date: "2026-09-26", secretary: "Joy Pruett", secEmail: "prairiewind.rc@example.com",
      requestedBy: "Rosalind Pike", requesterEmail: "roz.pike@example.com", source: "Email", receivedOn: "2026-08-30", report: "processed", reportOn: "2026-10-15",
      shows: [["Open A", "Open", "ZOA0311"], ["Battle of the Blues", "Open", "ZOS0312"]] });
    sanctioned(e, "2026-09-02", "PayPal", "PP-89640", "2026-09-01");

    e = E({ club: "Golden Bear Rabbit Fanciers", city: "Dixon", state: "CA", date: "2026-10-03", secretary: "Mae Ortiz", secEmail: "goldenbear.rf@example.com",
      requestedBy: "Tess Calder", requesterEmail: "calder.ranch@example.com", source: "Portal", receivedOn: "2026-09-10", report: "pending",
            reminders: [{ on: "2026-11-02", by: "Automatic" }],
            shows: [["Open A", "Open", "XOA2817"], ["Open B", "Open", "XOA2819"], ["Youth A", "Youth", "XYA2818"]] });
    sanctioned(e, "2026-09-12", "PayPal", "PP-90320", "2026-09-11");

    e = E({ club: "Mohawk Valley Rabbit & Cavy Breeders", city: "Queensbury", state: "NY", date: "2026-10-31", secretary: "Greta Saunders", secEmail: "mohawk.rcb@example.com",
      requestedBy: "Harper Lindqvist", requesterEmail: "hlindqvist@example.com", source: "Mail", receivedOn: "2026-10-05", report: "pending",
      shows: [["Open A", "Open", "YOA4862"], ["Open B", "Open", "YOA4864"], ["Youth A", "Youth", "YYA4863"], ["Full Arch Frenzy", "Open", "ZOS0527"]] });
    sanctioned(e, "2026-10-08", "Check", "#2290", "2026-10-08");

    e = E({ club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2026-11-29", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com",
      requestedBy: "Ellis Hartwell", requesterEmail: "hartwell.farm@example.com", source: "Phone", receivedOn: "2026-11-01",
      shows: [["Open A", "Open", "YOA2943"]] });
    sanctioned(e, "2026-11-02", "Check", "#4410", "2026-11-02");

    e = E({ club: "Show-Me State Rabbit Producers", city: "Sedalia", state: "MO", date: "2026-12-05", secretary: "Peg Sutter", secEmail: "showme.rp@example.com",
      requestedBy: "Gideon Marsh", requesterEmail: "gmarsh@example.com", source: "Portal", receivedOn: "2026-11-03",
      shows: [["Convention Open", "Open", "ZOA0572"]] });
    sanctioned(e, "2026-11-04", "PayPal", "PP-91877", "2026-11-04");

    e = E({ club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-11-14", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com",
      requestedBy: "Corin Vale", requesterEmail: "cvale@example.com", source: "Portal", receivedOn: "2026-11-05",
      shows: [["Open A", "Open", "ZOA0601"], ["Open B", "Open", "ZOA0602"], ["Youth A", "Youth", "ZYA0603"], ["Full Arch Frenzy", "Open", "ZOS0604"]] });
    addPayment(db, { date: "2026-11-06", kind: "Sanction", eventId: e.id, amount: eventTotal(db.club, e), method: "PayPal", ref: "PP-92010", note: e.club });
    e.paid = true;

    E({ club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2026-11-21", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com",
      requestedBy: "Pat Ellery", requesterEmail: "pellery@example.com", source: "Mail", receivedOn: "2026-11-04",
      shows: [["Open A", "Open", "YOA3110"], ["Open B", "Open", "YOA3112"], ["Youth A", "Youth", "YYA3111"]] });

    db.orphanReports.push({ id: "R1", club: "Beehive Rabbit Breeders", city: "Provo", state: "UT", date: "2026-10-24", receivedOn: "2026-11-02",
      shows: "Open A (XOA3301), Youth A (XYA3302)", resolved: false });

    const X = (name, householdId, state, shows, lastShown) => db.exhibitors.push({ name, householdId, state, shows, lastShown, nonMember: false });
    X("Jordan Avery", "H1", "UT", 4, "2026-10-03"); X("Lily Avery", "H1", "UT", 3, "2026-09-26");
    X("Wren Hartwell", "H2", "OH", 5, "2026-10-31"); X("Bea Calder", "H3", "CA", 4, "2026-10-03"); X("Finn Calder", "H3", "CA", 2, "2026-10-03");
    X("Nora & June Quill", "H5", "CA", 4, "2026-10-03"); X("Gideon Marsh", "H6", "WI", 6, "2026-10-31"); X("Dana Whitlock", "H8", "MI", 3, "2026-07-11");
    X("Ivy Bramble", "H7", "KS", 2, "2026-09-26");
    X("Roz Pike", null, "WI", 5, "2026-09-26"); X("Cory Vale", null, "MN", 4, "2026-09-26");
    X("Sadie Kowalski", null, "NY", 6, "2026-10-31"); X("Ben Orr", null, "IN", 1, "2026-09-26"); X("Ada Lin", null, "PA", 2, "2026-09-12");

    db.standings.Open = [["Gideon Marsh", "WI", 6, 1148], ["Nora & June Quill", "CA", 4, 1093], ["Roz Pike", "WI", 5, 972], ["Sadie Kowalski", "NY", 6, 663],
      ["Jordan Avery", "UT", 4, 487], ["Cory Vale", "MN", 4, 329], ["Dana Whitlock", "MI", 3, 279], ["Ben Orr", "IN", 1, 48]];
    db.standings.Youth = [["Wren Hartwell", "OH", 5, 412], ["Lily Avery", "UT", 3, 318], ["Bea Calder", "CA", 4, 205], ["Ada Lin", "PA", 2, 166],
      ["Finn Calder", "CA", 2, 150], ["Ivy Bramble", "KS", 2, 96]];

    const A = (at, action, detail) => db.audit.push({ at, who: "Jordan Avery", action, detail });
    A("2026-11-06T16:40:00Z", "Payment recorded", "PayPal PP-92010 · $36.00 · Sagebrush Valley Rabbit Club request");
    A("2026-11-04T18:12:00Z", "Sanctions issued", "Show-Me State Rabbit Producers · RHZOA0572");
    A("2026-11-02T15:03:00Z", "Sanction entered manually (Phone)", "Buckeye Country Rabbit Breeders · RHYOA2943 · check #4410");
    A("2026-11-02T14:55:00Z", "Show report received", "Beehive Rabbit Breeders, Oct 24: no RRCA sanction on file; points held");
    A("2026-10-08T17:20:00Z", "Sanction entered manually (Mail)", "Mohawk Valley Rabbit & Cavy Breeders · 4 sanctions · check #2290");
    A("2026-09-19T20:01:00Z", "Member added", "Dana Whitlock · Individual through 06/30/2029");

    ensureWorkspaces(db);
    for (const event of db.showCatalog) {
      const club = db.showClubs.find((c) => c.name === event.club);
      if (club) setEntriesOpen(db, event.id, club.id, true, TODAY);
    }
    return db;
  }

  const api = { TODAY, SERVICE_PRICING, breedServiceFee, MEMBERSHIP_FEES, membershipFee, membershipPeopleError, ensureWorkspaces, validateDatabase, entryEvent, openEntryEvents, setEntriesOpen, submitRegistration, reviewRegistration, withdrawRegistration, officeScope, officeRows, saveOfficeRecord, shareMinutes, resetDemoRecords, handoffReport, feeFor, eventTotal, issueSanctions, addPayment, nextId, buildSeed };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
