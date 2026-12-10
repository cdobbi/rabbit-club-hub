"use strict";

const crypto = require("node:crypto");
const B = require("./js/data.js");

const LOCK = 1484751363;

async function migrateWorkflow(client) {
  await client.query(`
    ALTER TABLE rch_clubs ADD COLUMN IF NOT EXISTS settings jsonb;
    ALTER TABLE rch_shows ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT '';
    ALTER TABLE rch_shows ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT '';
    ALTER TABLE rch_shows ADD COLUMN IF NOT EXISTS shows jsonb NOT NULL DEFAULT '[]';
    CREATE SEQUENCE IF NOT EXISTS rch_record_seq;
    CREATE TABLE IF NOT EXISTS rch_sanction_requests (
      id text PRIMARY KEY,
      breed_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      show_id uuid NOT NULL REFERENCES rch_shows(id),
      requester_member_id uuid NOT NULL REFERENCES rch_members(id),
      requested_by text NOT NULL,
      requester_email text NOT NULL,
      beneficiary text NOT NULL,
      payment_method text NOT NULL,
      payment_note text NOT NULL DEFAULT '',
      received_on date NOT NULL,
      status text NOT NULL CHECK (status IN ('requested', 'sanctioned', 'declined')),
      paid boolean NOT NULL DEFAULT false,
      payments jsonb NOT NULL DEFAULT '[]',
      sanctions jsonb NOT NULL DEFAULT '[]',
      issued_on date,
      shows jsonb NOT NULL,
      report_received_on date,
      report_by text
    );
    CREATE INDEX IF NOT EXISTS rch_sanction_requests_breed_idx ON rch_sanction_requests(breed_club_id);
    CREATE INDEX IF NOT EXISTS rch_sanction_requests_host_idx ON rch_sanction_requests(host_club_id);
    CREATE INDEX IF NOT EXISTS rch_sanction_requests_member_idx ON rch_sanction_requests(requester_member_id);
    CREATE TABLE IF NOT EXISTS rch_show_results (
      id text PRIMARY KEY,
      request_id text NOT NULL REFERENCES rch_sanction_requests(id),
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      breed_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      arba text NOT NULL,
      show_name text NOT NULL,
      division text NOT NULL,
      variety text NOT NULL,
      ear text NOT NULL,
      award text NOT NULL,
      rabbit_count integer NOT NULL CHECK (rabbit_count > 0),
      exhibitor_count integer NOT NULL CHECK (exhibitor_count > 0),
      entered_on date NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_show_results_breed_idx ON rch_show_results(breed_club_id);
    CREATE INDEX IF NOT EXISTS rch_show_results_member_idx ON rch_show_results(member_id);
    CREATE INDEX IF NOT EXISTS rch_show_results_host_idx ON rch_show_results(host_club_id);
    CREATE TABLE IF NOT EXISTS rch_point_entries (
      id text PRIMARY KEY,
      breed_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_point_entries_breed_idx ON rch_point_entries(breed_club_id);
    CREATE INDEX IF NOT EXISTS rch_point_entries_member_idx ON rch_point_entries(member_id);
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT '';
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT '';
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS division text NOT NULL DEFAULT 'Adult';
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS dob date;
    ALTER TABLE rch_club_memberships ADD COLUMN IF NOT EXISTS plan text;
    ALTER TABLE rch_club_memberships ADD COLUMN IF NOT EXISTS region text;
    ALTER TABLE rch_club_memberships ADD COLUMN IF NOT EXISTS joined date;
    ALTER TABLE rch_club_memberships ADD COLUMN IF NOT EXISTS expires date;
    ALTER TABLE rch_club_memberships ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS rch_membership_applications (
      id text PRIMARY KEY,
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL,
      payments jsonb NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS rch_membership_applications_club_idx ON rch_membership_applications(club_id);
    CREATE INDEX IF NOT EXISTS rch_membership_applications_member_idx ON rch_membership_applications(member_id);
    CREATE TABLE IF NOT EXISTS rch_club_payments (
      id text PRIMARY KEY,
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_club_payments_club_idx ON rch_club_payments(club_id);
  `);
}

const REQUEST_SQL = `
  SELECT r.id, r.breed_club_id, r.host_club_id, r.show_id, r.requester_member_id, r.requested_by, r.requester_email,
         r.beneficiary, r.payment_method, r.payment_note, to_char(r.received_on, 'YYYY-MM-DD') AS received_on,
         r.status, r.paid, r.payments, r.sanctions, to_char(r.issued_on, 'YYYY-MM-DD') AS issued_on, r.shows,
         to_char(r.report_received_on, 'YYYY-MM-DD') AS report_received_on, r.report_by,
         h.name AS host_name, h.settings AS host_settings, b.name AS breed_name, b.settings AS breed_settings,
         s.city, s.state, to_char(s.show_date, 'YYYY-MM-DD') AS show_date
  FROM rch_sanction_requests r
  JOIN rch_clubs h ON h.id = r.host_club_id
  JOIN rch_clubs b ON b.id = r.breed_club_id
  JOIN rch_shows s ON s.id = r.show_id`;

const RESULT_SQL = `
  SELECT x.id, x.request_id, x.host_club_id, x.breed_club_id, x.member_id, x.arba, x.show_name, x.division, x.variety,
         x.ear, x.award, x.rabbit_count, x.exhibitor_count, to_char(x.entered_on, 'YYYY-MM-DD') AS entered_on,
         m.name AS member_name, h.name AS host_name, b.name AS breed_name, b.settings AS breed_settings,
         r.sanctions AS request_sanctions, s.city, s.state, to_char(s.show_date, 'YYYY-MM-DD') AS show_date
  FROM rch_show_results x
  JOIN rch_members m ON m.id = x.member_id
  JOIN rch_clubs h ON h.id = x.host_club_id
  JOIN rch_clubs b ON b.id = x.breed_club_id
  JOIN rch_sanction_requests r ON r.id = x.request_id
  JOIN rch_shows s ON s.id = r.show_id`;

const pointsYear = () => {
  const today = B.today();
  return Number(today.slice(0, 4)) - (today.slice(5) < "07-01" ? 1 : 0);
};

function clubObject(row) {
  const s = row.settings || {};
  return {
    id: row.id, name: row.name, abbr: s.abbr || "", prefix: s.prefix || "",
    fees: { open: Number(s.fees?.open) || 0, youth: Number(s.fees?.youth) || 0 },
    pointsYear: pointsYear(), adminName: s.secretary?.name || "", payLinks: s.payLinks || {}, checkTo: s.checkTo || row.name,
    secretary: { name: s.secretary?.name || "", email: s.secretary?.email || "", paypal: "", mail: s.secretary?.mail || "" },
    ...(s.president ? { president: s.president } : {}),
    ...(row.membership_fees ? { membershipFees: row.membership_fees } : {}),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MULTI_PERSON_PLANS = ["Family", "Husband/Wife"];

const householdOf = (m, member = true) => ({
  id: m.id, name: m.name, plan: m.plan || "Individual", region: m.region || "Domestic", joined: m.joined || "", expires: m.expires || "",
  email: m.email, phone: m.phone || "", address: m.address || "", state: m.state || "", notes: "", active: member && m.active !== false,
  people: [{ id: m.id, name: m.name, division: m.division || "Adult", dob: m.dob || "" }],
});

function eventOf(r) {
  const secretary = r.host_settings?.secretary || {};
  const event = {
    id: r.id, catalogId: r.show_id, club: r.host_name, city: r.city, state: r.state, date: r.show_date,
    secretary: secretary.name || "(not given)", secEmail: secretary.email || "",
    requestedBy: r.requested_by, requesterEmail: r.requester_email, requesterHouseholdId: r.requester_member_id,
    beneficiary: r.beneficiary, source: "Portal", receivedOn: r.received_on, status: r.status, paid: r.paid,
    paymentMethod: r.payment_method, report: r.status === "sanctioned" && r.show_date < B.today() ? "pending" : "upcoming",
    reportOn: null, note: r.payment_note, shows: r.shows, issuedOn: r.issued_on,
    breedClubId: r.breed_club_id, breedClubName: r.breed_name, hostClubId: r.host_club_id,
  };
  if (r.report_received_on) {
    event.reportDelivery = { on: r.report_received_on, by: r.report_by || r.host_name, fromClubId: r.host_club_id, toClub: r.breed_settings?.abbr || r.breed_name, kind: "entered" };
  }
  return event;
}

function resultOf(x) {
  return {
    id: x.id, requestId: x.request_id, hostClubId: x.host_club_id, hostClub: x.host_name, breedClubId: x.breed_club_id,
    breedClub: x.breed_name, breedAbbr: x.breed_settings?.abbr || "", memberId: x.member_id, member: x.member_name,
    arba: x.arba, show: x.show_name, division: x.division, variety: x.variety, ear: x.ear, award: x.award,
    rabbitCount: x.rabbit_count, exhibitorCount: x.exhibitor_count, enteredOn: x.entered_on, date: x.show_date,
    city: x.city, state: x.state, sanctionNumber: (x.request_sanctions || []).find((s) => s.arba === x.arba)?.number || "",
  };
}

const catalogOf = (s) => ({
  id: s.id, club: s.host_name, showClubId: s.host_club_id, entriesOpen: false,
  secretary: s.host_settings?.secretary?.name || "", secEmail: s.host_settings?.secretary?.email || "",
  date: s.show_date, city: s.city, state: s.state, shows: s.shows,
});

const hostClubOf = (row, members) => ({
  id: row.id, name: row.name, secretary: row.settings?.secretary?.name || "", email: row.settings?.secretary?.email || "",
  members: members.map((m) => ({ id: m.id, householdId: m.id, name: m.name, email: m.email, phone: m.phone || "", address: m.address || "", division: m.division || "Adult", dob: m.dob || "", role: "Member", expires: m.expires || "" })),
  officers: [], judges: [], judgingHistory: [], votingUrl: "", ...(row.settings?.dues ? { dues: row.settings.dues } : {}),
});

function createWorkflow(pool, ErrorClass) {
  const fail = (message) => { throw new ErrorClass(message); };
  const text = (value, label, max = 200) => {
    const v = typeof value === "string" ? value.trim() : "";
    if (!v || v.length > max || /[\u0000-\u001f\u007f]/.test(v)) fail(`Enter ${label} of at most ${max} characters.`);
    return v;
  };
  const whole = (value, label) => {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1) fail(`Enter a whole number of ${label}.`);
    return n;
  };
  const nextId = async (client, prefix) => prefix + (await client.query("SELECT nextval('rch_record_seq') AS n")).rows[0].n;
  const role = (account, workspace) => {
    if (account.workspace !== workspace || account.is_admin) fail("This account cannot do that.");
    if (workspace === "member" ? !account.member_id : !account.club_id) fail("This account is not linked to a club or member record.");
  };
  const clubRow = async (client, id, workspace) => {
    const { rows } = await client.query("SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE id = $1", [id]);
    if (!rows[0] || (workspace && rows[0].workspace !== workspace)) fail("Club not found.");
    return rows[0];
  };
  const requestRows = async (client, where, params) => (await client.query(`${REQUEST_SQL} WHERE ${where} ORDER BY s.show_date, r.id`, params)).rows;
  const resultRows = async (client, where, params) => (await client.query(`${RESULT_SQL} WHERE ${where} ORDER BY s.show_date, x.id`, params)).rows.map(resultOf);
  const pointRows = async (client, where, params) => (await client.query(
    `SELECT id, breed_club_id, member_id, data FROM rch_point_entries WHERE ${where} ORDER BY id`, params,
  )).rows.map((p) => ({ ...p.data, id: p.id, householdId: p.member_id, personId: p.member_id, breedClubId: p.breed_club_id }));
  const publishedShows = async (client, where = "TRUE", params = []) => (await client.query(
    `SELECT s.id, s.host_club_id, s.city, s.state, s.shows, to_char(s.show_date, 'YYYY-MM-DD') AS show_date,
            h.name AS host_name, h.settings AS host_settings
     FROM rch_shows s JOIN rch_clubs h ON h.id = s.host_club_id WHERE ${where} ORDER BY s.show_date, s.id`, params,
  )).rows.map(catalogOf);
  const MEMBER_FIELDS = `m.id, m.name, m.email, m.phone, m.address, m.state, m.division, to_char(m.dob, 'YYYY-MM-DD') AS dob`;
  const MEMBERSHIP_FIELDS = `cm.plan, cm.region, to_char(cm.joined, 'YYYY-MM-DD') AS joined, to_char(cm.expires, 'YYYY-MM-DD') AS expires, cm.active`;
  const clubMembers = async (client, clubId) => (await client.query(
    `SELECT ${MEMBER_FIELDS}, ${MEMBERSHIP_FIELDS} FROM rch_members m JOIN rch_club_memberships cm ON cm.member_id = m.id
     WHERE cm.club_id = $1 ORDER BY m.name, m.id`, [clubId],
  )).rows;
  const membersById = async (client, ids) => ids.length ? (await client.query(
    `SELECT ${MEMBER_FIELDS} FROM rch_members m WHERE m.id = ANY($1::uuid[]) ORDER BY m.name, m.id`, [ids],
  )).rows : [];
  const applicationRows = async (client, where, params) => (await client.query(
    `SELECT id, club_id, member_id, data, payments FROM rch_membership_applications WHERE ${where} ORDER BY id`, params,
  )).rows;
  const applicationOf = (r) => ({ ...r.data, id: r.id, clubId: r.club_id, requesterHouseholdId: r.member_id });
  const clubPaymentRows = async (client, clubId) => (await client.query(
    "SELECT id, member_id, data FROM rch_club_payments WHERE club_id = $1 ORDER BY id", [clubId],
  )).rows.map((p) => ({ ...p.data, id: p.id, householdId: p.member_id }));

  async function clubLegacyData(client, clubId, extraMemberIds = []) {
    const club = await clubRow(client, clubId);
    const members = await clubMembers(client, clubId);
    const apps = await applicationRows(client, "club_id = $1", [clubId]);
    const known = new Set(members.map((m) => m.id));
    const applicantIds = [...new Set([...apps.map((a) => a.member_id), ...apps.map((a) => a.data.householdId), ...extraMemberIds])].filter((id) => UUID.test(id || "") && !known.has(id));
    const applicants = await membersById(client, applicantIds);
    const households = [...members.map((m) => householdOf(m, true)), ...applicants.map((m) => householdOf(m, false))];
    const applications = apps.map(applicationOf);
    const applicationPayments = apps.flatMap((a) => a.payments);
    const base = { version: 1, seq: 0, households, applications, events: [], sanctions: [], pointEntries: [], payments: [], clubPayments: [] };
    if (club.workspace === "breed") {
      const requests = await requestRows(client, "r.breed_club_id = $1", [clubId]);
      return { row: club, members, db: {
        ...base, club: clubObject(club), events: requests.map(eventOf), sanctions: requests.flatMap((r) => r.sanctions),
        payments: [...requests.flatMap((r) => r.payments), ...applicationPayments, ...await clubPaymentRows(client, clubId)],
        pointEntries: await pointRows(client, "breed_club_id = $1", [clubId]),
      } };
    }
    return { row: club, members, db: {
      ...base, club: clubObject({ id: "", name: "", settings: null }), showClubs: [hostClubOf(club, members)],
      clubPayments: [...applicationPayments, ...await clubPaymentRows(client, clubId)],
    } };
  }
  const breedData = (client, clubId, extraMemberIds) => clubLegacyData(client, clubId, extraMemberIds);

  async function records(account) {
    if (!account) fail("Sign in to view club records.");
    if (account.is_admin) fail("Administrators work from the local data file.");
    const client = await pool.connect();
    try {
      const data = { orphanReports: [], exhibitors: [], standings: { Open: [], Youth: [] }, audit: [], demoBreedClubs: [] };
      if (account.workspace === "breed") {
        role(account, "breed");
        const { db } = await breedData(client, account.club_id);
        Object.assign(data, db);
        data.showCatalog = await publishedShows(client);
        data.showClubs = [...new Map(data.showCatalog.map((s) => [s.showClubId, { id: s.showClubId, name: s.club, secretary: s.secretary, email: s.secEmail, members: [], officers: [], judges: [], judgingHistory: [], votingUrl: "" }])).values()];
        data.showResults = await resultRows(client, "x.breed_club_id = $1", [account.club_id]);
      } else if (account.workspace === "show") {
        role(account, "show");
        const host = await clubRow(client, account.club_id, "show");
        const requests = await requestRows(client, "r.host_club_id = $1", [account.club_id]);
        const breedIds = [...new Set(requests.map((r) => r.breed_club_id))];
        const breeds = breedIds.length ? (await client.query(
          "SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE id = ANY($1::uuid[]) ORDER BY name, id", [breedIds],
        )).rows : [];
        const forBreed = (id) => requests.filter((r) => r.breed_club_id === id);
        const [first, ...others] = breeds;
        Object.assign(data, {
          version: 1, seq: 0, club: first ? clubObject(first) : clubObject({ id: "", name: "", settings: null }), households: [],
          events: first ? forBreed(first.id).map(eventOf) : [], sanctions: first ? forBreed(first.id).flatMap((r) => r.sanctions) : [],
          payments: [], pointEntries: [],
        });
        data.demoBreedClubs = others.map((b) => ({
          id: b.id, name: b.name, abbr: b.settings?.abbr || b.name, secretary: clubObject(b).secretary, president: b.settings?.president,
          events: forBreed(b.id).map(eventOf), sanctions: forBreed(b.id).flatMap((r) => r.sanctions),
        }));
        const hostData = await clubLegacyData(client, account.club_id);
        data.showClubs = hostData.db.showClubs;
        data.households = hostData.db.households;
        data.applications = hostData.db.applications;
        data.clubPayments = hostData.db.clubPayments;
        data.showCatalog = await publishedShows(client, "s.host_club_id = $1", [account.club_id]);
        data.showResults = await resultRows(client, "x.host_club_id = $1", [account.club_id]);
        const exhibitors = new Map();
        for (const id of breedIds) for (const m of await clubMembers(client, id)) exhibitors.set(m.id, { id: m.id, name: m.name });
        for (const r of requests) exhibitors.set(r.requester_member_id, { id: r.requester_member_id, name: r.requested_by });
        data.exhibitors = [...exhibitors.values()].sort((a, b) => a.name.localeCompare(b.name));
      } else {
        role(account, "member");
        const { rows: [member] } = await client.query(`SELECT ${MEMBER_FIELDS} FROM rch_members m WHERE m.id = $1`, [account.member_id]);
        const breeds = (await client.query(
          "SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE workspace = 'breed' ORDER BY name, id",
        )).rows;
        const hostRows = (await client.query(
          "SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE workspace = 'show' ORDER BY name, id",
        )).rows;
        const memberships = (await client.query(
          `SELECT cm.club_id, ${MEMBERSHIP_FIELDS} FROM rch_club_memberships cm WHERE cm.member_id = $1`, [account.member_id],
        )).rows;
        const memberOf = new Set(memberships.map((r) => r.club_id));
        const requests = await requestRows(client, "r.requester_member_id = $1", [account.member_id]);
        const chosen = breeds.find((b) => memberOf.has(b.id)) || breeds[0];
        const apps = await applicationRows(client, "member_id = $1 OR data->>'householdId' = $1::text", [account.member_id]);
        const own = memberships.find((r) => chosen && r.club_id === chosen.id);
        Object.assign(data, {
          version: 1, seq: 0, club: chosen ? clubObject(chosen) : clubObject({ id: "", name: "", settings: null }),
          households: [householdOf({ ...member, ...(own || {}) }, !!own)], events: requests.map(eventOf), sanctions: requests.flatMap((r) => r.sanctions),
          payments: [...requests.flatMap((r) => r.payments), ...apps.flatMap((a) => a.payments)], pointEntries: await pointRows(client, "member_id = $1", [account.member_id]),
          showCatalog: (await publishedShows(client)).filter((s) => s.shows.length), breedClubs: breeds.map(clubObject),
          showResults: await resultRows(client, "x.member_id = $1", [account.member_id]),
          memberships, allApplications: apps.map(applicationOf), applications: apps.map(applicationOf), clubPayments: [],
        });
        data.showClubs = hostRows.map((row) => hostClubOf(row, memberships.filter((r) => r.club_id === row.id).map((r) => ({ ...member, ...r }))));
      }
      return data;
    } finally {
      client.release();
    }
  }

  const setSeq = async (client, db) => { db.seq = Number((await client.query("SELECT nextval('rch_record_seq') AS n")).rows[0].n); };
  const upsertMembership = (client, clubId, memberId, m) => client.query(
    `INSERT INTO rch_club_memberships (club_id, member_id, plan, region, joined, expires, active) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (club_id, member_id) DO UPDATE SET plan = EXCLUDED.plan, region = EXCLUDED.region,
       joined = COALESCE(rch_club_memberships.joined, EXCLUDED.joined), expires = EXCLUDED.expires, active = EXCLUDED.active`,
    [clubId, memberId, m.plan || null, m.region || null, m.joined || null, m.expires || null, m.active !== false],
  );
  async function saveApplication(client, db, id) {
    const a = db.applications.find((r) => r.id === id);
    const payments = [...db.payments, ...db.clubPayments].filter((p) => p.applicationId === id);
    const { id: ignoredId, clubId, requesterHouseholdId, ...data } = a;
    await client.query("UPDATE rch_membership_applications SET data = $2, payments = $3 WHERE id = $1", [id, JSON.stringify(data), JSON.stringify(payments)]);
  }
  // Approved applications can name a person who has no account yet; they get an individual member record here.
  async function materializeMember(client, db, application, extension) {
    const h = db.households.find((r) => r.id === application.householdId);
    if (!h) fail("The membership record could not be found.");
    const person = h.people[0];
    const contact = { email: h.email || application.email, phone: h.phone || application.phone || "", address: h.address || application.address || "", state: h.state || application.state || "" };
    if (!UUID.test(h.id)) {
      const id = crypto.randomUUID();
      await client.query(
        "INSERT INTO rch_members (id, name, email, phone, address, state, division, dob) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [id, person.name, contact.email, contact.phone, contact.address, contact.state, person.division || "Adult", person.dob || null],
      );
      for (const p of [...db.payments, ...db.clubPayments]) if (p.householdId === h.id) p.householdId = id;
      h.id = id;
      person.id = id;
      application.householdId = id;
    } else if (!extension) {
      await client.query(
        "UPDATE rch_members SET name = $2, email = $3, phone = $4, address = $5, state = $6, division = $7, dob = $8 WHERE id = $1",
        [h.id, person.name, contact.email, contact.phone, contact.address, contact.state, person.division || "Adult", person.dob || null],
      );
    }
    return h;
  }

  const OPS = {
    async publishShow(client, account, body) {
      role(account, "show");
      const host = await clubRow(client, account.club_id, "show");
      const date = typeof body.date === "string" ? body.date : "";
      const state = typeof body.state === "string" ? body.state.trim().toUpperCase() : "";
      const city = text(body.city, "a city", 100);
      const shows = Array.isArray(body.shows) ? body.shows : [];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < B.today()) fail("Enter a current or future date.");
      if (!/^[A-Z]{2}$/.test(state)) fail("Enter a two-letter state.");
      if (!shows.length || shows.length > 20) fail("List between 1 and 20 shows.");
      const clean = shows.map((s) => {
        if (!["Open", "Youth"].includes(s?.type)) fail("Choose Open or Youth for each show.");
        const arba = typeof s.arba === "string" ? s.arba.replace(/\s/g, "").toUpperCase() : "";
        if (!/^[A-Z]{3}\d{4}$/.test(arba)) fail("Enter ARBA numbers like ZOA0601.");
        return { name: text(s.name, "a show name", 100), type: s.type, arba };
      });
      const numbers = clean.map((s) => s.arba);
      if (new Set(numbers).size !== numbers.length) fail("Each ARBA number must be unique.");
      const { rows: used } = await client.query(
        `SELECT e->>'arba' AS arba FROM rch_shows s, jsonb_array_elements(s.shows) e WHERE e->>'arba' = ANY($1)
         UNION SELECT e->>'arba' FROM rch_sanction_requests r, jsonb_array_elements(r.shows) e WHERE r.status <> 'declined' AND e->>'arba' = ANY($1)`,
        [numbers],
      );
      if (used.length) fail(`${used[0].arba} is already published or requested.`);
      const id = crypto.randomUUID();
      await client.query(
        "INSERT INTO rch_shows (id, host_club_id, name, show_date, city, state, shows) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [id, account.club_id, host.name, date, city, state, JSON.stringify(clean)],
      );
      return { id };
    },

    async requestSanction(client, account, body) {
      role(account, "member");
      const breed = await clubRow(client, body.breedClubId, "breed");
      const { rows: [show] } = await client.query(
        "SELECT id, host_club_id, shows, to_char(show_date, 'YYYY-MM-DD') AS show_date FROM rch_shows WHERE id = $1", [body.showId],
      );
      if (!show || show.show_date < B.today()) fail("Choose an upcoming published event.");
      const chosen = Array.isArray(body.arbas) ? show.shows.filter((s) => body.arbas.includes(s.arba)) : show.shows;
      if (!chosen.length) fail("List at least one sanction with its ARBA #.");
      let name, email;
      try { name = B.personName(body.name); email = B.contactEmail(body.email); } catch (error) { fail(error.message); }
      const beneficiary = text(body.beneficiary, "who the sanction payment is for");
      try { beneficiary.split(/[,;&]/).forEach((n) => B.personName(n)); } catch (error) { fail(error.message); }
      if (!["Card (demo)", "Check"].includes(body.pay)) fail("Choose how you will pay.");
      const { rows: taken } = await client.query(
        `SELECT e->>'arba' AS arba FROM rch_sanction_requests r, jsonb_array_elements(r.shows) e
         WHERE r.status <> 'declined' AND e->>'arba' = ANY($1)`, [chosen.map((s) => s.arba)],
      );
      if (taken.length) fail(`${taken[0].arba} is already sanctioned or requested.`);
      const id = await nextId(client, "E");
      const note = typeof body.from === "string" && body.from.trim() ? "Paying from: " + body.from.trim().slice(0, 200) : "";
      await client.query(
        `INSERT INTO rch_sanction_requests (id, breed_club_id, host_club_id, show_id, requester_member_id, requested_by, requester_email,
           beneficiary, payment_method, payment_note, received_on, status, shows)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'requested', $12)`,
        [id, breed.id, show.host_club_id, show.id, account.member_id, name, email, beneficiary, body.pay, note, B.today(), JSON.stringify(chosen)],
      );
      return { id };
    },

    async payRequest(client, account, body) {
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.requestId]);
      if (!r || r.status !== "requested" || r.paid) fail("This request cannot receive a payment entry.");
      const breed = await clubRow(client, r.breed_club_id, "breed");
      const event = eventOf(r);
      const amount = B.eventTotal(clubObject(breed), event);
      let payment;
      if (account.workspace === "member") {
        role(account, "member");
        if (r.requester_member_id !== account.member_id || r.payment_method !== "Card (demo)") fail("This request cannot receive a card payment entry.");
        if (!(amount > 0)) fail("This request has no amount to pay.");
        let payer, beneficiary;
        try { payer = B.personName(body.payer); beneficiary = B.personName(body.beneficiary); } catch (error) { fail(error.message); }
        if (r.beneficiary.trim().toLowerCase() !== beneficiary.toLowerCase()) fail("The name must match who this request is for.");
        payment = { kind: "Sanction", eventId: r.id, amount, method: "Card (demo)", ref: "Demo-" + r.id, payer, beneficiary, note: "Simulated payment by " + payer + " for " + beneficiary };
      } else {
        role(account, "breed");
        if (account.club_id !== r.breed_club_id) fail("This request belongs to another club.");
        const method = body.method;
        if (!["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order"].includes(method)) fail("Choose how the payment was received.");
        const ref = typeof body.ref === "string" ? body.ref.trim().slice(0, 200) : "";
        if (method === "Check" && !ref) fail("Enter the check number after the check arrives.");
        payment = { kind: "Sanction", eventId: r.id, amount, method, ref, note: r.host_name };
      }
      payment = { id: await nextId(client, "P"), date: B.today(), ...payment };
      await client.query("UPDATE rch_sanction_requests SET paid = true, payments = payments || $2::jsonb WHERE id = $1", [r.id, JSON.stringify([payment])]);
      return { id: payment.id };
    },

    async approveRequest(client, account, body) {
      role(account, "breed");
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.requestId]);
      if (!r || r.breed_club_id !== account.club_id) fail("Request not found.");
      if (r.status !== "requested") fail("This request has already been handled.");
      if (!r.paid) fail("Record the payment before approving this request.");
      const club = clubObject(await clubRow(client, account.club_id, "breed"));
      if (!/^[A-Z]{1,5}$/.test(club.prefix)) fail("Set the sanction prefix in Settings before approving.");
      const event = eventOf(r), issued = [];
      for (const s of r.shows) {
        issued.push({ id: await nextId(client, "S"), eventId: r.id, show: s.name, type: s.type, arba: s.arba, prefix: club.prefix,
          number: club.prefix + s.arba, fee: B.feeFor(club, event, s), issuedOn: B.today() });
      }
      await client.query("UPDATE rch_sanction_requests SET status = 'sanctioned', issued_on = $2, sanctions = $3 WHERE id = $1", [r.id, B.today(), JSON.stringify(issued)]);
      await client.query("INSERT INTO rch_show_breed_clubs (show_id, breed_club_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [r.show_id, r.breed_club_id]);
      return { numbers: issued.map((s) => s.number) };
    },

    async declineRequest(client, account, body) {
      role(account, "breed");
      const { rowCount } = await client.query(
        "UPDATE rch_sanction_requests SET status = 'declined' WHERE id = $1 AND breed_club_id = $2 AND status = 'requested'", [body.requestId, account.club_id],
      );
      if (!rowCount) fail("Request not found.");
      return {};
    },

    async saveSettings(client, account, body) {
      role(account, "breed");
      const row = await clubRow(client, account.club_id, "breed");
      const settings = { ...(row.settings || {}) };
      if (body.prefix !== undefined) {
        const prefix = typeof body.prefix === "string" ? body.prefix.trim().toUpperCase() : "";
        if (!/^[A-Z]{1,5}$/.test(prefix)) fail("The prefix should be 1–5 letters");
        settings.prefix = prefix;
        settings.fees = { open: Math.max(0, Number(body.open) || 0), youth: Math.max(0, Number(body.youth) || 0) };
      }
      if (body.payments) {
        const links = {};
        for (const method of ["PayPal", "Venmo", "Zelle"]) {
          const link = typeof body.payments[method] === "string" ? body.payments[method].trim() : "";
          if (link) {
            let url;
            try { url = new URL(link); } catch { fail(`${method} link must be a web address.`); }
            if (url.protocol !== "https:") fail(`${method} link must start with https://.`);
          }
          links[method] = link;
        }
        settings.payLinks = Object.fromEntries(Object.entries(links).filter(([, link]) => link));
        settings.checkTo = text(body.payments.checkTo, "who checks are payable to");
        settings.secretary = { ...(settings.secretary || {}), mail: text(body.payments.mail, "a mailing address", 500) };
      }
      await client.query("UPDATE rch_clubs SET settings = $2 WHERE id = $1", [account.club_id, JSON.stringify(settings)]);
      return {};
    },

    async enterOutcomes(client, account, body) {
      role(account, "show");
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.requestId]);
      if (!r || r.host_club_id !== account.club_id) fail("This show does not belong to your club.");
      if (r.status !== "sanctioned") fail("The breed sanction must be approved before show outcomes are entered.");
      if (r.show_date > B.today()) fail("Show outcomes can be entered after the show date.");
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length || rows.length > 200) fail("Enter between 1 and 200 results.");
      const entered = B.today();
      for (const row of rows) {
        const show = r.shows.find((s) => s.arba === row.arba);
        if (!show) fail("Choose one of the sanctioned shows.");
        const { rows: [member] } = await client.query("SELECT id FROM rch_members WHERE id = $1", [row.memberId]);
        if (!member) fail("Choose an exhibitor.");
        await client.query(
          `INSERT INTO rch_show_results (id, request_id, host_club_id, breed_club_id, member_id, arba, show_name, division, variety, ear, award,
             rabbit_count, exhibitor_count, entered_on)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [await nextId(client, "R"), r.id, r.host_club_id, r.breed_club_id, member.id, show.arba, show.name, show.type,
            text(row.variety, "a variety", 100), text(row.ear, "an ear number", 100), text(row.award, "a placement or award", 100),
            whole(row.rabbitCount, "rabbits in the breed"), whole(row.exhibitorCount, "exhibitors in the breed"), entered],
        );
      }
      await client.query(
        "UPDATE rch_sanction_requests SET report_received_on = COALESCE(report_received_on, $2), report_by = COALESCE(report_by, $3) WHERE id = $1",
        [r.id, entered, r.host_settings?.secretary?.name || r.host_name],
      );
      return { saved: rows.length };
    },

    async savePoint(client, account, body) {
      role(account, "breed");
      const { db } = await breedData(client, account.club_id);
      db.seq = Number((await client.query("SELECT nextval('rch_record_seq') AS n")).rows[0].n);
      const household = db.households.find((h) => h.people.some((p) => p.id === body.personId));
      const sanction = db.sanctions.find((s) => s.number === body.sanctionNumber);
      if (!household || !sanction) fail("Choose a member and an issued sanction.");
      const event = db.events.find((e) => e.id === sanction.eventId);
      let entry;
      try {
        entry = B.savePointEntry(db, {
          householdId: household.id, personId: body.personId, date: event.date, division: sanction.type, status: "Reviewed",
          sanctionNumber: body.sanctionNumber, category: body.category, variety: body.variety, eventType: body.eventType,
          ear: body.ear, award: body.award, source: body.source, points: Number(body.points),
          rabbitCount: Number(body.rabbitCount), exhibitorCount: Number(body.exhibitorCount),
        }, typeof body.id === "string" && body.id ? body.id : undefined, B.today());
      } catch (error) { fail(error.message); }
      const { id, householdId, personId, breedClubId, ...data } = entry;
      await client.query(
        `INSERT INTO rch_point_entries (id, breed_club_id, member_id, data) VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`, [id, account.club_id, personId, JSON.stringify(data)],
      );
      return { id, category: entry.category };
    },

    async submitMembership(client, account, body) {
      role(account, "member");
      const key = body.clubKey === "breed" ? "breed" : String(body.clubKey || "");
      const clubId = key === "breed" ? body.breedClubId : key;
      if (!UUID.test(clubId || "")) fail("Choose a club.");
      const club = await clubRow(client, clubId);
      if ((key === "breed") !== (club.workspace === "breed")) fail("Choose a club.");
      if (MULTI_PERSON_PLANS.includes(body.plan)) fail("Family and Husband/Wife memberships are not available yet. Choose Individual or Youth.");
      const { db } = await clubLegacyData(client, clubId, [account.member_id]);
      await setSeq(client, db);
      const member = db.households.find((h) => h.id === account.member_id);
      const other = body.recipientChoice === "other";
      if (!other && (!Array.isArray(body.people) || body.people.length !== 1 || String(body.people[0]?.name || "").trim().toLowerCase() !== member.name.toLowerCase())) {
        fail("Enter your name exactly as it appears on your account.");
      }
      let row;
      try {
        row = B.submitMembership(db, { ...body, clubKey: key, requesterHouseholdId: account.member_id, householdId: other ? null : account.member_id }, B.today());
      } catch (error) { fail(error.message); }
      const { id, clubId: ignoredClub, requesterHouseholdId, ...data } = row;
      await client.query("INSERT INTO rch_membership_applications (id, club_id, member_id, data) VALUES ($1, $2, $3, $4)", [id, clubId, account.member_id, JSON.stringify(data)]);
      return { id };
    },

    async payMembership(client, account, body) {
      role(account, "member");
      const { rows: [application] } = await client.query("SELECT club_id, member_id FROM rch_membership_applications WHERE id = $1 FOR UPDATE", [body.applicationId]);
      if (!application || application.member_id !== account.member_id) fail("This application cannot receive a card payment entry.");
      const { db } = await clubLegacyData(client, application.club_id, [account.member_id]);
      await setSeq(client, db);
      let payment;
      try { payment = B.simulateCardPayment(db, "Membership", body.applicationId, body.payer, body.beneficiary, B.today()); } catch (error) { fail(error.message); }
      await saveApplication(client, db, body.applicationId);
      return { id: payment.id };
    },

    async reviewMembership(client, account, body) {
      if (!["breed", "show"].includes(account.workspace)) fail("This account cannot do that.");
      role(account, account.workspace);
      const { rows: [locked] } = await client.query("SELECT id FROM rch_membership_applications WHERE id = $1 AND club_id = $2 FOR UPDATE", [body.id, account.club_id]);
      if (!locked) fail("Select a pending application belonging to this club.");
      const { db } = await clubLegacyData(client, account.club_id);
      await setSeq(client, db);
      const key = account.workspace === "breed" ? "breed" : account.club_id;
      const a = db.applications.find((r) => r.id === body.id);
      try {
        B.reviewMembership(db, key, body.id, body.decision, { method: body.method, ref: body.ref, targetHouseholdId: body.targetHouseholdId }, B.today());
      } catch (error) { fail(error.message); }
      if (a.status === "Approved") {
        const extension = !!a.recipientExisting && a.recipientExisting !== "no" && (a.action === "renew" || !!a.matchEvidence);
        const oldId = a.householdId;
        const h = await materializeMember(client, db, a, extension);
        if (key === "breed") await upsertMembership(client, account.club_id, h.id, { ...h, joined: h.joined || B.today() });
        else {
          const roster = db.showClubs[0].members.find((r) => r.householdId === oldId);
          await upsertMembership(client, account.club_id, h.id, { plan: a.plan, joined: B.today(), expires: roster?.expires || a.expires, active: true });
        }
      }
      await saveApplication(client, db, a.id);
      return { status: a.status };
    },

    async renewMember(client, account, body) {
      role(account, "breed");
      const { db, members } = await clubLegacyData(client, account.club_id);
      await setSeq(client, db);
      const h = members.some((m) => m.id === body.id) && db.households.find((r) => r.id === body.id);
      if (!h) fail("Member not found.");
      const years = Number(body.years), plan = body.plan, region = body.region, today = B.today();
      if (!plan) fail("Choose a published plan before recording a renewal.");
      if (MULTI_PERSON_PLANS.includes(plan)) fail("Family and Husband/Wife memberships are not available yet. Choose Individual or Youth.");
      if (!["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order"].includes(body.method)) fail("Choose how the payment was received.");
      let amount, expires;
      try {
        const peopleError = B.membershipPeopleError(plan, h.people);
        if (peopleError) throw new Error(peopleError);
        const ageError = B.ageEligibilityError(h.people, today);
        if (ageError) throw new Error(ageError);
        const late = h.expires && Math.round((Date.parse(today) - Date.parse(h.expires)) / 86400000) > 30;
        amount = B.membershipFee(db.club, plan, years, late ? "new" : "renew", region);
        expires = B.membershipExpiry(today, years, h.expires);
      } catch (error) { fail(error.message); }
      await upsertMembership(client, account.club_id, h.id, { plan, region, joined: h.joined, expires, active: true });
      const payment = { date: today, kind: "Membership", clubKey: "breed", amount, method: body.method, ref: String(body.ref || "").trim().slice(0, 200), note: `${plan} renewal · ${years} yr · ${region}` };
      await client.query("INSERT INTO rch_club_payments (id, club_id, member_id, data) VALUES ($1, $2, $3, $4)", [db.seq ? `P${db.seq}` : await nextId(client, "P"), account.club_id, h.id, JSON.stringify(payment)]);
      return { expires };
    },

    async setMemberActive(client, account, body) {
      role(account, "breed");
      const { rowCount } = await client.query("UPDATE rch_club_memberships SET active = NOT active WHERE club_id = $1 AND member_id = $2", [account.club_id, body.id]);
      if (!rowCount) fail("Member not found.");
      return {};
    },

    async addMember(client, account, body) {
      role(account, "breed");
      const { db, members } = await clubLegacyData(client, account.club_id);
      await setSeq(client, db);
      const people = (Array.isArray(body.people) ? body.people : []).filter((p) => String(p?.[0] || "").trim());
      if (people.length !== 1) fail("Each membership covers one person right now. Enter one person's name.");
      if (MULTI_PERSON_PLANS.includes(body.plan)) fail("Family and Husband/Wife memberships are not available yet. Choose Individual or Youth.");
      const [name, division, dob] = [String(people[0][0]).trim(), people[0][1], people[0][2] || ""];
      const years = Number(body.years), today = B.today();
      if (!["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order", "Not paid yet"].includes(body.method)) fail("Choose how the payment was received.");
      let email, phone, amount;
      try {
        B.personName(name);
        email = B.contactEmail(body.email);
        phone = B.contactPhone(body.phone, true);
        const peopleError = B.membershipPeopleError(body.plan, [{ name, division }]);
        if (peopleError) throw new Error(peopleError);
        const ageError = B.ageEligibilityError([{ name, division, dob }], today);
        if (ageError) throw new Error(ageError);
        amount = B.membershipFee(db.club, body.plan, years, "new", body.region);
      } catch (error) { fail(error.message); }
      const address = typeof body.address === "string" ? body.address.trim().slice(0, 500) : "";
      const state = typeof body.state === "string" ? body.state.trim().slice(0, 100) : "";
      const { rows: [existing] } = await client.query("SELECT id FROM rch_members WHERE lower(email) = lower($1) ORDER BY account_id IS NULL LIMIT 1", [email]);
      if (existing && members.some((m) => m.id === existing.id)) fail("This person is already a member of this club.");
      const id = existing?.id || crypto.randomUUID();
      if (!existing) {
        await client.query(
          "INSERT INTO rch_members (id, name, email, phone, address, state, division, dob) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
          [id, name, email, phone, address, state, division, dob || null],
        );
      }
      const expires = `${db.club.pointsYear + years}-06-30`;
      await upsertMembership(client, account.club_id, id, { plan: body.plan, region: body.region, joined: today, expires, active: true });
      if (body.method !== "Not paid yet" && amount > 0) {
        const payment = { date: today, kind: "Membership", clubKey: "breed", amount, method: body.method, ref: String(body.ref || "").trim().slice(0, 200), note: `${body.plan} membership` };
        await client.query("INSERT INTO rch_club_payments (id, club_id, member_id, data) VALUES ($1, $2, $3, $4)", [await nextId(client, "P"), account.club_id, id, JSON.stringify(payment)]);
      }
      return { id };
    },

    async saveMemberAccount(client, account, body) {
      role(account, "member");
      let email, phone;
      try { email = B.contactEmail(body.email); phone = B.contactPhone(body.phone, true); } catch (error) { fail(error.message); }
      const address = text(body.address, "a mailing address", 500), state = text(body.state, "a state", 100);
      await client.query("UPDATE rch_members SET email = $2, phone = $3, address = $4, state = $5 WHERE id = $1", [account.member_id, email, phone, address, state]);
      return {};
    },
  };

  async function operate(account, name, body) {
    if (!account) fail("Sign in first.");
    if (account.is_admin) fail("Administrators work from the local data file.");
    const handler = Object.hasOwn(OPS, name) ? OPS[name] : null;
    if (!handler) fail("Unknown action.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK]);
      const result = await handler(client, account, body);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  return { records, operate };
}

module.exports = { migrateWorkflow, createWorkflow };
