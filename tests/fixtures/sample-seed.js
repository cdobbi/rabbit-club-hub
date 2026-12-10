// Sample records for tests only; the app itself ships with no sample data.
// install() freezes the clock at the date these tests were written for and gives BCH the sample seed.
const { mock } = require("node:test");
const B = require("../../js/data.js");

const TODAY = "2026-11-07";
let installed = false;

function install() {
  if (installed) return;
  installed = true;
  mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 7, 12) });
  Object.assign(B, { buildSeed, ensureWorkspaces, addHostReportExamples, addDemoPublishedShows });
}
module.exports = { install };

const { addPayment, nextId, eventTotal, issueSanctions, setEntriesOpen } = B;
const DEFAULT_PAY_LINKS = { PayPal: "https://www.paypal.com/", Venmo: "https://venmo.com/", Zelle: "https://www.zellepay.com/" };
const MEMBERSHIP_FEES = {
  Domestic: { Individual: [15, 10, 30, 25], Youth: [11, 6, 20, 15], "Husband/Wife": [20, 15, 45, 40], Family: [30, 25, 75, 70] },
  Foreign: { Individual: [25, 20, 55, 50], Youth: [20, 15, 45, 40], "Husband/Wife": [30, 25, 75, 70], Family: [40, 35, 95, 90] },
};

  const demoBreedContacts = {
    "demo-meadow": { secretary: { name: "Avery Brooks", email: "secretary@meadow-breed.example" }, president: { name: "Cameron Lane", email: "president@meadow-breed.example" } },
    "demo-highland": { secretary: { name: "Parker Ellis", email: "secretary@highland-breed.example" }, president: { name: "Reese Morgan", email: "president@highland-breed.example" } },
  };

  function seedHostBreedClubs() {
    const shows = [
      { key: "GL", club: "Great Lakes Rabbit & Cavy Club", city: "Coldwater", state: "MI", date: "2026-07-11",
        shows: [{ name: "Open A", type: "Open", arba: "YOA0951" }, { name: "Youth A", type: "Youth", arba: "YYA0952" }, { name: "Youth B", type: "Youth", arba: "YYA0954" }] },
      { key: "GB", club: "Golden Bear Rabbit Fanciers", city: "Dixon", state: "CA", date: "2026-10-03",
        shows: [{ name: "Open A", type: "Open", arba: "XOA2817" }, { name: "Open B", type: "Open", arba: "XOA2819" }, { name: "Youth A", type: "Youth", arba: "XYA2818" }] },
    ];
    return [
      { id: "demo-meadow", name: "Meadow Rabbit Breed Club", abbr: "MRBC", prefix: "MD" },
    ].map((breed) => {
      const events = shows.map((show) => ({
        id: `${breed.id}-${show.key}`, club: show.club, city: show.city, state: show.state, date: show.date,
        shows: show.shows.map((s) => ({ ...s })), status: "sanctioned", paid: true, report: "pending", reportOn: null,
      }));
      const sanctions = events.flatMap((event) => event.shows.map((show) => ({
        eventId: event.id, arba: show.arba, number: breed.prefix + show.arba,
      })));
      return { ...breed, secretary: { ...demoBreedContacts[breed.id].secretary }, president: { ...demoBreedContacts[breed.id].president }, events, sanctions };
    });
  }

  function addHostReportExamples(db) {
    if (db.hostReportExamplesVersion === 1) return;
    const host = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
    const meadow = db.demoBreedClubs.find((b) => b.id === "demo-meadow");
    if (!host || !meadow || db.club.abbr !== "RRCA") return;
    const eventId = "DEMO-RRCA-GL2", sanctionId = "DEMO-RRCA-S-GL2", paymentId = "DEMO-RRCA-P-GL2", arba = "ZOA9047";
    const examples = [
      ["GL2", "2026-03-14", "Kalamazoo", "XOA9041", "processed"],
      ["GL3", "2026-05-09", "Lansing", "XOA9042", "pending"],
      ["GL4", "2026-08-15", "Jackson", "XOA9043", "pending"],
      ["GL5", "2026-10-17", "Grand Rapids", "XOA9044", "pending"],
    ];
    if (db.events.some((e) => e.id === eventId || e.shows.some((s) => s.arba === arba)) ||
        db.sanctions.some((s) => s.id === sanctionId || s.number === db.club.prefix + arba) ||
        db.payments.some((p) => p.id === paymentId) ||
        examples.some(([key, , , number]) => meadow.events.some((e) => e.id === `demo-meadow-${key}`) ||
          meadow.sanctions.some((s) => s.number === meadow.prefix + number))) throw new Error("Cannot add example shows because their identifiers are already in use.");
    const show = { name: "Open A", type: "Open", arba };
    db.events.push({ id: eventId, club: host.name, city: "Lansing", state: "MI", date: "2026-09-19",
      secretary: host.secretary, secEmail: host.email, requestedBy: "Morgan Ellis", requesterEmail: "morgan.ellis@example.com",
      source: "Portal", receivedOn: "2026-08-15", status: "sanctioned", paid: true, issuedOn: "2026-08-20",
      report: "processed", reportOn: "2026-10-01", reminders: [], shows: [show] });
    db.sanctions.push({ id: sanctionId, eventId, show: show.name, type: show.type, arba, prefix: db.club.prefix,
      number: db.club.prefix + arba, fee: db.club.fees.open, issuedOn: "2026-08-20" });
    db.payments.push({ id: paymentId, date: "2026-08-19", kind: "Sanction", eventId, amount: db.club.fees.open,
      method: "Check", ref: "DEMO-GL2", note: host.name });
    for (const [key, date, city, number, report] of examples) {
      const id = `demo-meadow-${key}`;
      const show = { name: "Open A", type: "Open", arba: number };
      const event = { id, club: host.name, city, state: "MI", date, shows: [show], status: "sanctioned", paid: true,
        report, reportOn: report === "processed" ? date : null };
      if (key === "GL3") event.reportDelivery = { on: "2026-05-10", by: host.secretary, fromClubId: host.id, toClub: meadow.abbr, kind: "csv", simulated: true };
      if (key === "GL4") event.reportHandoffOverride = { status: "issue", source: "host", on: "2026-08-16", by: host.secretary, note: "Delivery needs checking." };
      meadow.events.push(event);
      meadow.sanctions.push({ eventId: id, arba: number, number: meadow.prefix + number });
    }
    db.hostReportExamplesVersion = 1;
  }

  function ensureWorkspaces(db) {
    if (db.club && !db.club.payLinks) Object.assign(db.club, { payLinks: { ...DEFAULT_PAY_LINKS }, checkTo: db.club.name });
    if (db.demoBreedClubs === undefined) db.demoBreedClubs = seedHostBreedClubs();
    if (db.club?.abbr === "RRCA" && db.club.president === undefined) db.club.president = { name: "Morgan Bell", email: "president@rrca.example" };
    for (const breed of db.demoBreedClubs) {
      const contacts = demoBreedContacts[breed.id];
      if (contacts) {
        if (breed.secretary === undefined) breed.secretary = { ...contacts.secretary };
        if (breed.president === undefined) breed.president = { ...contacts.president };
      }
    }
    if (!db.showClubs) {
      const clubs = [...new Map(db.events.map((e) => [e.club, e])).values()];
      db.showClubs = clubs.map((e, i) => ({
        id: "SC" + (i + 1), name: e.club, secretary: e.secretary, email: e.secEmail,
        members: [
          { id: "SC" + (i + 1) + "-1", name: e.secretary, email: e.secEmail, role: "Secretary", expires: "2027-12-31" },
          { id: "SC" + (i + 1) + "-2", name: "Morgan Hale", email: "morgan.sc" + (i + 1) + "@example.com", role: "Member", expires: "2027-12-31" },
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
    if (db.applications === undefined) db.applications = [];
    if (db.clubPayments === undefined) db.clubPayments = [];
    if (db.pointEntries === undefined) db.pointEntries = [];
    for (const c of db.showClubs) {
      if (c.judges === undefined) c.judges = [];
      if (c.judgingHistory === undefined) c.judgingHistory = [];
      if (c.officers === undefined) c.officers = [];
      if (c.votingUrl === undefined) c.votingUrl = "";
    }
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

  function addDemoPublishedShows(db) {
    const examples = [
      ["CATD1", "Great Lakes Rabbit & Cavy Club", "Coldwater", "MI", "2026-12-19", [["Open A", "Open", "GLA9101"], ["Youth A", "Youth", "GLY9102"]]],
      ["CATD2", "Great Lakes Rabbit & Cavy Club", "Kalamazoo", "MI", "2027-02-13", [["Open A", "Open", "GLA9201"], ["Open B", "Open", "GLA9202"]]],
      ["CATD3", "Golden Bear Rabbit Fanciers", "Dixon", "CA", "2026-12-05", [["Open A", "Open", "GBA9101"], ["Youth A", "Youth", "GBY9102"]]],
      ["CATD4", "Golden Bear Rabbit Fanciers", "Sacramento", "CA", "2027-01-30", [["Open A", "Open", "GBA9201"], ["Open B", "Open", "GBA9202"]]],
    ];
    const used = new Set([...db.events, ...db.showCatalog].flatMap((e) => e.shows.map((s) => s.arba)));
    let complete = true;
    for (const [id, name, city, state, date, shows] of examples) {
      if (db.showCatalog.some((e) => e.id === id)) continue;
      const club = db.showClubs.find((c) => c.name === name);
      if (!club) {
        console.warn("Cannot add demo shows: host club not found:", name);
        complete = false;
        continue;
      }
      const newShows = shows.map(([show, type, preferred]) => {
        let arba = preferred;
        for (let i = 0; used.has(arba) && i < 10000; i++) arba = preferred.slice(0, 3) + String(i).padStart(4, "0");
        if (used.has(arba)) return null;
        used.add(arba);
        return { name: show, type, arba };
      });
      if (newShows.some((show) => !show)) {
        console.warn("Cannot add demo shows: no sample ARBA numbers available for", name);
        complete = false;
        continue;
      }
      db.showCatalog.push({ id, club: name, city, state, date, secretary: club.secretary, secEmail: club.email,
        showClubId: club.id, entriesOpen: true, shows: newShows });
    }
    return complete;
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
        membershipFees: structuredClone(MEMBERSHIP_FEES),
        pointsYear: 2026,
        adminName: "Jordan Avery",
        payLinks: { ...DEFAULT_PAY_LINKS },
        checkTo: "Rhinelander Rabbit Club of America",
        secretary: { name: "Jordan Avery", email: "secretary@rrca.example", paypal: "paypal@rrca.example", mail: "PO Box 100, Logan, UT 84321" },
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
      db.households.push({ id, name, plan, joined, expires, email, phone: "202-" + phone, address, state, notes: notes || "", active: true,
        people: people.map((p, i) => ({ id: id + "-" + (i + 1), name: p[0], division: p[1], dob: p[2] || "" })) });

    H("H1", "Avery household", "Family", "2025-09-30", "2027-06-30", "avery.family@example.com", "555-0101", "12 Juniper Ln, Logan, UT 84321", "UT",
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
    addHostReportExamples(db);
    for (const event of db.showCatalog) {
      const club = db.showClubs.find((c) => c.name === event.club);
      if (club) setEntriesOpen(db, event.id, club.id, true, TODAY);
    }
    addDemoPublishedShows(db);
    return db;
  }
