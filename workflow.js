"use strict";

const crypto = require("node:crypto");
const B = require("./js/data.js");
const Results = require("./js/show-results.js");

const LOCK = 1484751363;
const AFTER_COMMIT = Symbol("afterCommit");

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
    ALTER TABLE rch_show_results ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}';
    CREATE TABLE IF NOT EXISTS rch_sheet_results (
      show_id uuid NOT NULL REFERENCES rch_shows(id),
      arba text NOT NULL,
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      data jsonb NOT NULL,
      PRIMARY KEY (show_id, arba)
    );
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
    ALTER TABLE rch_sanction_requests DROP CONSTRAINT IF EXISTS rch_sanction_requests_status_check;
    ALTER TABLE rch_sanction_requests ADD CONSTRAINT rch_sanction_requests_status_check CHECK (status IN ('requested', 'sanctioned', 'declined', 'cancelled'));
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS household_of uuid REFERENCES rch_members(id);
    CREATE INDEX IF NOT EXISTS rch_members_household_idx ON rch_members(household_of);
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
    CREATE TABLE IF NOT EXISTS rch_stripe_clubs (
      club_id uuid PRIMARY KEY REFERENCES rch_clubs(id),
      account_id text NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS rch_stripe_payments (
      id uuid PRIMARY KEY,
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      kind text NOT NULL CHECK (kind IN ('membership', 'sanction')),
      record_id text NOT NULL,
      account_id text NOT NULL,
      amount integer NOT NULL CHECK (amount > 0),
      application_fee integer NOT NULL CHECK (application_fee >= 0),
      session_id text NOT NULL UNIQUE,
      payment_intent text,
      expires_at timestamptz NOT NULL,
      status text NOT NULL CHECK (status IN ('open', 'paid', 'expired', 'review')),
      refunded integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS rch_stripe_open_record_idx
      ON rch_stripe_payments (kind, record_id) WHERE status = 'open';
    CREATE TABLE IF NOT EXISTS rch_club_payments (
      id text PRIMARY KEY,
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_club_payments_club_idx ON rch_club_payments(club_id);
    ALTER TABLE rch_shows ADD COLUMN IF NOT EXISTS entries_open boolean NOT NULL DEFAULT false;
    CREATE TABLE IF NOT EXISTS rch_show_registrations (
      id text PRIMARY KEY,
      show_id uuid NOT NULL REFERENCES rch_shows(id),
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_show_registrations_show_idx ON rch_show_registrations(show_id);
    CREATE INDEX IF NOT EXISTS rch_show_registrations_host_idx ON rch_show_registrations(host_club_id);
    CREATE INDEX IF NOT EXISTS rch_show_registrations_member_idx ON rch_show_registrations(member_id);
    CREATE TABLE IF NOT EXISTS rch_rabbits (
      id text PRIMARY KEY,
      member_id uuid NOT NULL REFERENCES rch_members(id),
      data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_rabbits_member_idx ON rch_rabbits(member_id);
    DROP TABLE IF EXISTS rch_outbox;
    CREATE TABLE IF NOT EXISTS rch_alerts (
      id bigserial PRIMARY KEY,
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      kind text NOT NULL,
      message text NOT NULL,
      data jsonb NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL DEFAULT now(),
      read_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS rch_alerts_club_idx ON rch_alerts(club_id, read_at);
    ALTER TABLE rch_alerts ALTER COLUMN club_id DROP NOT NULL;
    ALTER TABLE rch_alerts ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES rch_members(id);
    CREATE INDEX IF NOT EXISTS rch_alerts_member_idx ON rch_alerts(member_id, read_at);
    ALTER TABLE rch_sanction_requests ALTER COLUMN requester_member_id DROP NOT NULL;
    ALTER TABLE rch_sanction_requests ALTER COLUMN host_club_id DROP NOT NULL;
    ALTER TABLE rch_sanction_requests ALTER COLUMN show_id DROP NOT NULL;
    ALTER TABLE rch_sanction_requests ADD COLUMN IF NOT EXISTS manual jsonb;
    ALTER TABLE rch_sanction_requests ADD COLUMN IF NOT EXISTS handoff jsonb;
    ALTER TABLE rch_sanction_requests ADD COLUMN IF NOT EXISTS processed_on date;
    ALTER TABLE rch_sanction_requests ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'Portal';
    CREATE TABLE IF NOT EXISTS rch_report_files (
      id text PRIMARY KEY,
      request_id text NOT NULL REFERENCES rch_sanction_requests(id),
      filename text NOT NULL,
      content_type text NOT NULL,
      size integer NOT NULL CHECK (size > 0),
      data bytea NOT NULL,
      uploaded_on date NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_report_files_request_idx ON rch_report_files(request_id);
    CREATE TABLE IF NOT EXISTS rch_unlisted_breed_clubs (
      id uuid PRIMARY KEY,
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      name text NOT NULL,
      secretary text NOT NULL,
      email text NOT NULL,
      linked_club_id uuid REFERENCES rch_clubs(id),
      created_on date NOT NULL
    );
    ALTER TABLE rch_show_results ALTER COLUMN request_id DROP NOT NULL;
    ALTER TABLE rch_show_results ALTER COLUMN breed_club_id DROP NOT NULL;
    ALTER TABLE rch_show_results ADD COLUMN IF NOT EXISTS show_id uuid REFERENCES rch_shows(id);
    ALTER TABLE rch_show_results ADD COLUMN IF NOT EXISTS unlisted_id uuid REFERENCES rch_unlisted_breed_clubs(id);
    CREATE INDEX IF NOT EXISTS rch_show_results_unlisted_idx ON rch_show_results(unlisted_id);
    ALTER TABLE rch_unlisted_breed_clubs ADD COLUMN IF NOT EXISTS claim_code text;
  `);
  const { rows: unclaimed } = await client.query("SELECT id FROM rch_unlisted_breed_clubs WHERE claim_code IS NULL");
  for (const row of unclaimed) {
    await client.query("UPDATE rch_unlisted_breed_clubs SET claim_code = $1 WHERE id = $2", [crypto.randomBytes(16).toString("hex"), row.id]);
  }
  await client.query("CREATE UNIQUE INDEX IF NOT EXISTS rch_unlisted_claim_idx ON rch_unlisted_breed_clubs(claim_code)");
  await client.query(`
  CREATE TABLE IF NOT EXISTS rch_national_clubs (
    id uuid PRIMARY KEY,
    name text NOT NULL UNIQUE,
    secretary text,
    email text,
    phone text,
    membership text,
    sanction_fees text,
    open_fee numeric,
    youth_fee numeric,
    requests_to jsonb,
    reports_to jsonb,
    website text,
    logo_url text
  );
  ALTER TABLE rch_clubs ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
  ALTER TABLE rch_national_clubs ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
  ALTER TABLE rch_national_clubs ADD COLUMN IF NOT EXISTS address text;
  ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
  ALTER TABLE rch_accounts ADD COLUMN IF NOT EXISTS national_club_id uuid REFERENCES rch_national_clubs(id);
  CREATE UNIQUE INDEX IF NOT EXISTS rch_accounts_national_idx ON rch_accounts(national_club_id) WHERE national_club_id IS NOT NULL AND status = 'approved';
  ALTER TABLE rch_unlisted_breed_clubs ADD COLUMN IF NOT EXISTS national_id uuid REFERENCES rch_national_clubs(id);
  DROP INDEX IF EXISTS rch_unlisted_host_email_idx;
  CREATE UNIQUE INDEX IF NOT EXISTS rch_unlisted_typed_email_idx ON rch_unlisted_breed_clubs(host_club_id, lower(email)) WHERE national_id IS NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS rch_unlisted_national_idx ON rch_unlisted_breed_clubs(host_club_id, national_id) WHERE national_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS rch_national_host_clubs (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    city text NOT NULL,
    state text NOT NULL DEFAULT '',
    charter_type text NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS rch_national_host_clubs_key ON rch_national_host_clubs(name, city, state);
  ALTER TABLE rch_national_host_clubs ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'host';
  `);
  // Earlier versions saved "(demo)" labels; rename them in place.
  const { rows: jsonColumns } = await client.query(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name LIKE 'rch\\_%' AND data_type = 'jsonb'`,
  );
  for (const { table_name: table, column_name: column } of jsonColumns) {
    await client.query(
      `UPDATE "${table}" SET "${column}" = replace(replace(replace(replace(replace("${column}"::text,
         '"Card (demo)"', '"Card"'), '"Stripe (demo)"', '"Stripe"'), '"Reviewed (demo)"', '"Reviewed"'),
         '"Simulated payment by ', '"Payment by '), '"Demo-', '"Pay-')::jsonb
       WHERE "${column}"::text ~ '\\(demo\\)|"Simulated payment by |"Demo-'`,
    );
  }
  await client.query("UPDATE rch_sanction_requests SET payment_method = 'Card' WHERE payment_method = 'Card (demo)'");
  await client.query("UPDATE rch_sanction_requests SET payment_note = replace(payment_note, 'Simulated payment by ', 'Payment by ') WHERE payment_note LIKE 'Simulated payment by %'");
}

const nationalSql = (testParameter) => `
  SELECT n.id, n.name, n.secretary, n.email, n.phone, n.membership, n.sanction_fees, n.open_fee, n.youth_fee, n.requests_to, n.reports_to, n.website, n.logo_url, n.address,
       (SELECT c.id FROM rch_clubs c WHERE c.national_directory_id = n.id AND c.is_test = ${testParameter}) AS claimed_club_id
  FROM rch_national_clubs n`;

const NATIONAL_LOGO_FALLBACKS = new Map([
  ["American Chinchilla Rabbit Breeders Assoc.", "https://www.acrba.net/img/logo.webp"],
  ["Champagne d'Argent Rabbit Federation", "https://www.cdarf.us/uploads/b/91d3b3a0-1a90-11ed-9585-c3bcd04615ee/good%20CDARF%20logo.jpg"],
]);

// The public list shows only what is needed to pick a club; contacts and fees go to signed-in hosts.
// Test clubs are listed only to test accounts, and test accounts see only test clubs.
async function nationalClubs(client, detailed, test = false, withReal = false, contact = false) {
  // Test accounts browsing the club cards also get the real clubs, so their logos show; real accounts never get test clubs.
  const { rows } = await client.query(nationalSql("$1") + " WHERE n.is_test = $1 OR ($2 AND NOT n.is_test) ORDER BY n.name", [!!test, !!(test && withReal)]);
  return rows.map((n) => ({
  id: n.id, name: n.name, logo: n.logo_url || NATIONAL_LOGO_FALLBACKS.get(n.name) || null, claimedClubId: detailed ? n.claimed_club_id : undefined, taken: !!n.claimed_club_id, website: n.website || "",
  ...(contact && !detailed ? { secretary: n.secretary, email: n.email, phone: n.phone, address: n.address || "" } : {}),
  ...(detailed ? {
    secretary: n.secretary, email: n.email, phone: n.phone, address: n.address || "", membership: n.membership, sanctionFees: n.sanction_fees,
    openFee: n.open_fee === null ? null : Number(n.open_fee), youthFee: n.youth_fee === null ? null : Number(n.youth_fee),
    requestsTo: n.requests_to, reportsTo: n.reports_to,
  } : {}),
  }));
}

// An account that took a national club also takes the results hosts saved for it before it joined.
async function claimNationalClub(client, clubId, nationalId) {
  const { rows } = await client.query(
  `UPDATE rch_unlisted_breed_clubs u SET linked_club_id = $1
   FROM rch_clubs host, rch_clubs breed
   WHERE u.national_id = $2 AND u.linked_club_id IS NULL
     AND host.id = u.host_club_id AND breed.id = $1 AND host.is_test = breed.is_test
   RETURNING u.id`, [clubId, nationalId],
  );
  if (rows.length) {
  await client.query("UPDATE rch_show_results SET breed_club_id = $1 WHERE unlisted_id = ANY($2::uuid[]) AND breed_club_id IS NULL", [clubId, rows.map((r) => r.id)]);
  }
}

async function importNationalClubs(client, list) {
  for (const c of list) {
  await client.query(
    `INSERT INTO rch_national_clubs (id, name, secretary, email, phone, membership, sanction_fees, open_fee, youth_fee, requests_to, reports_to, website, logo_url, address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (name) DO UPDATE SET secretary = $3, email = $4, phone = $5, membership = $6, sanction_fees = $7, open_fee = $8, youth_fee = $9,
       requests_to = $10, reports_to = $11, website = $12, logo_url = $13, address = COALESCE($14, rch_national_clubs.address)`,
    [crypto.randomUUID(), c.name, c.secretary, c.email, c.phone, c.membership, c.sanctionFees, c.openFee, c.youthFee,
      c.requestsTo ? JSON.stringify(c.requestsTo) : null, c.reportsTo ? JSON.stringify(c.reportsTo) : null, c.website, c.logo, c.address || null],
  );
  }
  return list.length;
}

// ARBA lists state breed-specific clubs ("State Specialty") with the area clubs; only those belong with the breed clubs.
const hostClubSection = (c) => c.type === "State Specialty" && !/CAVY/i.test(c.name) ? "breed" : "host";

// The national list of area host clubs comes from ARBA's club search; Club Hub host clubs not on it are added.
// Test host clubs appear only to test accounts.
async function hostClubList(client, test = false) {
  const { rows } = await client.query("SELECT id, name, city, state, charter_type FROM rch_national_host_clubs WHERE section = 'host' ORDER BY name, city");
  const { rows: hub } = await client.query("SELECT id, name FROM rch_clubs WHERE workspace = 'show' AND is_test = $1 ORDER BY name", [!!test]);
  const key = (name) => name.toUpperCase().replace(/\s+/g, " ").trim();
  const onHub = new Set(hub.map((h) => key(h.name)));
  const listed = new Set(rows.map((r) => key(r.name)));
  return [
    ...rows.map((r) => ({ id: r.id, name: r.name, city: r.city, state: r.state, type: r.charter_type, onHub: onHub.has(key(r.name)) })),
    ...hub.filter((h) => !listed.has(key(h.name))).map((h) => ({ id: h.id, name: h.name, city: "", state: "", type: "", onHub: true })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

async function specialtyClubList(client) {
  const { rows } = await client.query("SELECT id, name, city, state, charter_type FROM rch_national_host_clubs WHERE section = 'breed' ORDER BY name, city");
  return rows.map((r) => ({ id: r.id, name: r.name, city: r.city, state: r.state, type: r.charter_type }));
}

async function importHostClubs(client, list) {
  const types = new Set(["Local", "Fair", "Youth", "State", "State Specialty", "Show Circuit"]);
  const clean = (value, max) => typeof value === "string" && value.trim() && value.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
  for (const c of list) {
    const name = clean(c.name, 200), city = clean(c.city, 100), state = c.state === "" ? "" : clean(c.state, 3);
    if (!name || !city || state === null || !types.has(c.type)) throw new Error(`Host club "${c.name}" is not complete.`);
    await client.query(
      `INSERT INTO rch_national_host_clubs (id, name, city, state, charter_type, section) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (name, city, state) DO UPDATE SET charter_type = $5, section = $6`,
      [crypto.randomUUID(), name, city, state, c.type, hostClubSection({ name, type: c.type })],
    );
  }
  return list.length;
}

const REQUEST_SQL = `
  SELECT r.id, r.breed_club_id, r.host_club_id, r.show_id, r.requester_member_id, r.requested_by, r.requester_email,
         r.beneficiary, r.payment_method, r.payment_note, to_char(r.received_on, 'YYYY-MM-DD') AS received_on,
         r.status, r.paid, r.payments, r.sanctions, to_char(r.issued_on, 'YYYY-MM-DD') AS issued_on, r.shows,
         to_char(r.report_received_on, 'YYYY-MM-DD') AS report_received_on, r.report_by, r.manual, r.handoff, r.source,
         to_char(r.processed_on, 'YYYY-MM-DD') AS processed_on,
         (SELECT json_build_object('id', f.id, 'filename', f.filename, 'size', f.size) FROM rch_report_files f WHERE f.request_id = r.id ORDER BY f.id DESC LIMIT 1) AS report_file,
         COALESCE(h.name, r.manual->>'club') AS host_name, h.settings AS host_settings, b.name AS breed_name, b.settings AS breed_settings,
         COALESCE(s.city, r.manual->>'city') AS city, COALESCE(s.state, r.manual->>'state') AS state,
         COALESCE(to_char(s.show_date, 'YYYY-MM-DD'), r.manual->>'date') AS show_date
  FROM rch_sanction_requests r
  LEFT JOIN rch_clubs h ON h.id = r.host_club_id
  JOIN rch_clubs b ON b.id = r.breed_club_id
  LEFT JOIN rch_shows s ON s.id = r.show_id`;

const RESULT_SQL = `
  SELECT x.id, x.request_id, x.host_club_id, x.breed_club_id, x.unlisted_id, x.member_id, x.arba, x.show_name, x.division, x.variety,
         x.ear, x.award, x.rabbit_count, x.exhibitor_count, to_char(x.entered_on, 'YYYY-MM-DD') AS entered_on,
         m.name AS member_name, h.name AS host_name, COALESCE(b.name, u.name) AS breed_name, b.settings AS breed_settings, n.logo_url AS breed_logo,
         x.details, r.sanctions AS request_sanctions, s.city, s.state, to_char(s.show_date, 'YYYY-MM-DD') AS show_date
  FROM rch_show_results x
  JOIN rch_members m ON m.id = x.member_id
  JOIN rch_clubs h ON h.id = x.host_club_id
  LEFT JOIN rch_clubs b ON b.id = x.breed_club_id
  LEFT JOIN rch_unlisted_breed_clubs u ON u.id = x.unlisted_id
  LEFT JOIN rch_national_clubs n ON n.id = COALESCE(u.national_id, (SELECT c.national_directory_id FROM rch_clubs c WHERE c.id = x.breed_club_id))
  LEFT JOIN rch_sanction_requests r ON r.id = x.request_id
  JOIN rch_shows s ON s.id = COALESCE(r.show_id, x.show_id)`;

const pointsYear = () => {
  const today = B.today();
  return Number(today.slice(0, 4)) - (today.slice(5) < "07-01" ? 1 : 0);
};

function clubObject(row) {
  const s = row.settings || {};
  return {
    id: row.id, name: row.name, abbr: s.abbr || "", prefix: s.prefix || "", website: row.website || "",
    fees: { open: Number(s.fees?.open) || 0, youth: Number(s.fees?.youth) || 0 },
    pointsYear: pointsYear(), adminName: s.secretary?.name || "", payLinks: s.payLinks || {}, checkTo: s.checkTo || row.name,
    secretary: { name: s.secretary?.name || "", email: s.secretary?.email || "", paypal: "", mail: s.secretary?.mail || "" },
    ...(s.president ? { president: s.president } : {}),
    autoApprove: s.autoApprove === true, pointsTable: Array.isArray(s.pointsTable) ? s.pointsTable : [],
    ...(row.membership_fees ? { membershipFees: row.membership_fees } : {}),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPORT_TYPES = { csv: "text/csv", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", tif: "image/tiff", tiff: "image/tiff" };
function reportLooksValid(type, data) {
  const starts = (...bytes) => bytes.every((byte, i) => data[i] === byte);
  if (type === "application/pdf") return starts(0x25, 0x50, 0x44, 0x46);
  if (type === "image/png") return starts(0x89, 0x50, 0x4e, 0x47);
  if (type === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (type === "image/webp") return starts(0x52, 0x49, 0x46, 0x46) && data.subarray(8, 12).toString("ascii") === "WEBP";
  if (type === "image/tiff") return starts(0x49, 0x49, 0x2a, 0x00) || starts(0x4d, 0x4d, 0x00, 0x2a);
  return !data.includes(0) && data.toString("utf8").trim().length > 0;
}

// A breed club's sweeps points table: each award earns a base amount plus an amount for every rabbit shown in the breed.
function cleanPointsTable(list) {
  return Results.cleanPointsTable(list);
}

function sweepsPointsFor(table, award, rabbitCount, classCount, awardCount) {
  const rule = (Array.isArray(table) ? table : []).find((t) => t.award.toLowerCase() === String(award).trim().toLowerCase());
  if (!rule) return null;
  const count = rule.basis === "class" ? classCount : rule.basis === "award" ? awardCount : rabbitCount;
  if (!Number.isSafeInteger(count) || count < 0) return null;
  return Math.max(0, Math.round((rule.base + rule.perRabbit * count) * 100) / 100);
}

const householdOf = (m, member = true) => ({
  id: m.id, name: m.extras?.length ? `${m.name.split(" ").pop()} household` : m.name, plan: m.plan || "Individual", region: m.region || "Domestic", joined: m.joined || "", expires: m.expires || "",
  email: m.email, phone: m.phone || "", address: m.address || "", state: m.state || "", notes: "", active: member && m.active !== false,
  people: [{ id: m.id, name: m.name, division: m.division || "Adult", dob: m.dob || "" }, ...(m.extras || []).map((x) => ({ id: x.id, name: x.name, division: x.division || "Adult", dob: x.dob || "" }))],
});

function eventOf(r) {
  const secretary = r.host_settings?.secretary || { name: r.manual?.secretary, email: r.manual?.secEmail };
  const processed = !!r.processed_on;
  const event = {
    id: r.id, catalogId: r.show_id, club: r.host_name, city: r.city, state: r.state, date: r.show_date,
    secretary: secretary.name || "(not given)", secEmail: secretary.email || "",
    requestedBy: r.requested_by, requesterEmail: r.requester_email, requesterHouseholdId: r.requester_member_id,
    beneficiary: r.beneficiary, source: r.source || "Portal", receivedOn: r.received_on, status: r.status, paid: r.paid,
    paymentMethod: r.payment_method, report: processed ? "processed" : r.status === "sanctioned" && r.show_date < B.today() ? "pending" : "upcoming",
    reportOn: r.processed_on, note: r.payment_note, shows: r.shows, issuedOn: r.issued_on,
    breedClubId: r.breed_club_id, breedClubName: r.breed_name, hostClubId: r.host_club_id,
    ...((r.sanctions || []).some((s) => s.approval === "auto") ? { autoApproved: true } : {}),
  };
  if (r.report_received_on) {
    event.reportDelivery = { on: r.report_received_on, by: r.report_by || r.host_name, fromClubId: r.host_club_id, toClub: r.breed_settings?.abbr || r.breed_name,
      kind: r.report_file ? "file" : "entered", ...(r.report_file ? { filename: r.report_file.filename, size: r.report_file.size, fileId: r.report_file.id } : {}) };
  }
  if (r.handoff) event.reportHandoffOverride = r.handoff;
  return event;
}

function resultOf(x) {
  return {
    id: x.id, requestId: x.request_id, hostClubId: x.host_club_id, hostClub: x.host_name, breedClubId: x.breed_club_id, unlistedId: x.unlisted_id,
    breedClub: x.breed_name, breedLogo: x.breed_logo || "", breedAbbr: x.breed_settings?.abbr || "", memberId: x.member_id, member: x.member_name,
    arba: x.arba, show: x.show_name, division: x.division, variety: x.variety, ear: x.ear, award: x.award,
    rabbitCount: x.rabbit_count, exhibitorCount: x.exhibitor_count, enteredOn: x.entered_on, date: x.show_date,
    city: x.city, state: x.state, ...(x.details || {}), sanctionNumber: (x.request_sanctions || []).find((s) => s.arba === x.arba)?.number || "",
  };
}

const catalogOf = (s) => ({
  id: s.id, club: s.host_name, showClubId: s.host_club_id, entriesOpen: !!s.entries_open,
  secretary: s.host_settings?.secretary?.name || "", secEmail: s.host_settings?.secretary?.email || "",
  date: s.show_date, city: s.city, state: s.state, shows: s.shows,
});

const hostClubOf = (row, members) => ({
  id: row.id, name: row.name, secretary: row.settings?.secretary?.name || "", email: row.settings?.secretary?.email || "",
  members: members.map((m) => ({ id: m.id, householdId: m.id, name: m.name, email: m.email, phone: m.phone || "", address: m.address || "", division: m.division || "Adult", dob: m.dob || "", role: "Member", expires: m.expires || "" })),
  officers: row.settings?.officers || [], judges: row.settings?.judges || [], judgingHistory: row.settings?.judgingHistory || [],
  votingUrl: row.settings?.votingUrl || "", ...(row.settings?.dues ? { dues: row.settings.dues } : {}),
  ...(Number.isFinite(row.settings?.entryFee) ? { entryFee: row.settings.entryFee } : {}),
  ...(row.settings?.logo ? { logo: row.settings.logo } : {}),
  payLinks: row.settings?.payLinks || {}, checkTo: row.settings?.checkTo || row.name, mail: row.settings?.mail || "",
});

function createWorkflow(pool, ErrorClass, mailer = { send: async () => ({ status: "not-configured" }) }) {
  const fail = (message) => { throw new ErrorClass(message); };
  const rabbitRows = async (client, memberId) => (await client.query("SELECT id, data FROM rch_rabbits WHERE member_id = $1 ORDER BY lower(data->>'ear'), id", [memberId])).rows.map((r) => ({ id: r.id, ...r.data }));
  function cleanRabbit(body) {
    const sex = body.sex === "Doe" ? "Doe" : body.sex === "Buck" ? "Buck" : fail("Choose Buck or Doe.");
    const dob = typeof body.dob === "string" && body.dob.trim() ? body.dob.trim() : "";
    if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(dob)))) fail("Enter a valid birth date, or leave it blank.");
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) fail("A rabbit's name can be at most 100 characters.");
    return { ear: text(body.ear, "an ear or tattoo number", 100).toUpperCase(), name, breed: text(body.breed, "a breed", 100), variety: text(body.variety, "a variety", 100), sex, dob };
  }
  // Rabbits typed into an entry are kept on the member's list, so they never have to be typed twice.
  async function rememberRabbits(client, memberId, rabbits) {
    const known = await rabbitRows(client, memberId);
    for (const r of rabbits) {
      const ear = String(r.ear || "").trim().toUpperCase();
      if (!ear || known.some((k) => k.ear === ear)) continue;
      const id = await nextId(client, "RB");
      const data = { ear, name: "", breed: r.breed, variety: r.variety, sex: r.sex, dob: "" };
      await client.query("INSERT INTO rch_rabbits (id, member_id, data) VALUES ($1, $2, $3)", [id, memberId, JSON.stringify(data)]);
      known.push({ id, ...data });
    }
  }
  async function addAlert(client, clubId, kind, message, data) {
    if (!clubId) return;
    await client.query("INSERT INTO rch_alerts (club_id, kind, message, data) VALUES ($1, $2, $3, $4)", [clubId, kind, message, JSON.stringify(data || {})]);
  }
  // Member alerts have no club_id, so the club alert queries never return them.
  async function addMemberAlert(client, memberId, kind, message, data) {
    await client.query("DELETE FROM rch_alerts WHERE member_id = $1 AND kind = $2 AND read_at IS NULL AND data->>'registrationId' = $3", [memberId, kind, data.registrationId]);
    await client.query("INSERT INTO rch_alerts (member_id, kind, message, data) VALUES ($1, $2, $3, $4)", [memberId, kind, message, JSON.stringify(data)]);
  }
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
    if (account.workspace !== workspace || (account.is_admin && (workspace === "member" || !account.club_id))) fail("This account cannot do that.");
    if (workspace === "member" ? !account.member_id : !account.club_id) fail("This account is not linked to a club or member record.");
  };
  const clubRow = async (client, id, workspace) => {
    const { rows } = await client.query(
      `SELECT c.id, c.name, c.workspace, c.settings, c.membership_fees, n.website
       FROM rch_clubs c LEFT JOIN rch_national_clubs n ON n.id = c.national_directory_id
       WHERE c.id = $1`, [id],
    );
    if (!rows[0] || (workspace && rows[0].workspace !== workspace)) fail("Club not found.");
    return rows[0];
  };
  const pendingStripe = async (client, kind, id) => {
    const { rowCount } = await client.query(
      `SELECT 1 FROM rch_stripe_payments WHERE kind = $1 AND record_id = $2 AND
       ((status = 'open' AND expires_at > now()) OR (status = 'review' AND refunded < amount) OR
        (status = 'paid' AND refunded > 0 AND refunded < amount))`,
      [kind, id],
    );
    if (rowCount) fail("A Stripe checkout is in progress, a payment needs review, or a partial refund needs review before changing this record.");
  };
  const requestRows = async (client, where, params) => (await client.query(`${REQUEST_SQL} WHERE ${where} ORDER BY COALESCE(s.show_date, NULLIF(r.manual->>'date', '')::date), r.id`, params)).rows;
  const resultRows = async (client, where, params) => (await client.query(`${RESULT_SQL} WHERE ${where} ORDER BY s.show_date, x.id`, params)).rows.map(resultOf);
  const pointRows = async (client, where, params) => (await client.query(
    `SELECT id, breed_club_id, member_id, data FROM rch_point_entries WHERE ${where} ORDER BY id`, params,
  )).rows.map((p) => ({ ...p.data, id: p.id, householdId: p.member_id, personId: p.member_id, breedClubId: p.breed_club_id }));
  const publishedShows = async (client, where = "TRUE", params = []) => (await client.query(
    `SELECT s.id, s.host_club_id, s.city, s.state, s.shows, s.entries_open, to_char(s.show_date, 'YYYY-MM-DD') AS show_date,
            h.name AS host_name, h.settings AS host_settings
     FROM rch_shows s JOIN rch_clubs h ON h.id = s.host_club_id WHERE ${where} ORDER BY s.show_date, s.id`, params,
  )).rows.map(catalogOf);
  const MEMBER_FIELDS = `m.id, m.name, m.email, m.phone, m.address, m.state, m.division, to_char(m.dob, 'YYYY-MM-DD') AS dob`;
  const MEMBERSHIP_FIELDS = `cm.plan, cm.region, to_char(cm.joined, 'YYYY-MM-DD') AS joined, to_char(cm.expires, 'YYYY-MM-DD') AS expires, cm.active`;
  /* Other people in a family or husband/wife membership are stored as member rows pointing at the household's main member. */
  const withExtras = async (client, rows) => {
    if (!rows.length) return rows;
    const { rows: extras } = await client.query(
      `SELECT ${MEMBER_FIELDS}, m.household_of FROM rch_members m WHERE m.household_of = ANY($1::uuid[]) ORDER BY m.name, m.id`, [rows.map((r) => r.id)],
    );
    return rows.map((r) => ({ ...r, extras: extras.filter((x) => x.household_of === r.id) }));
  };
  const clubMembers = async (client, clubId) => withExtras(client, (await client.query(
    `SELECT ${MEMBER_FIELDS}, ${MEMBERSHIP_FIELDS} FROM rch_members m JOIN rch_club_memberships cm ON cm.member_id = m.id
     WHERE cm.club_id = $1 AND m.household_of IS NULL ORDER BY m.name, m.id`, [clubId],
  )).rows);
  const membersById = async (client, ids) => ids.length ? withExtras(client, (await client.query(
    `SELECT ${MEMBER_FIELDS} FROM rch_members m WHERE m.id = ANY($1::uuid[]) ORDER BY m.name, m.id`, [ids],
  )).rows) : [];
  const applicationRows = async (client, where, params) => (await client.query(
    `SELECT id, club_id, member_id, data, payments FROM rch_membership_applications WHERE ${where} ORDER BY id`, params,
  )).rows;
  const applicationOf = (r) => ({ ...r.data, id: r.id, clubId: r.club_id, requesterHouseholdId: r.member_id });
  const clubPaymentRows = async (client, clubId) => (await client.query(
    "SELECT id, member_id, data FROM rch_club_payments WHERE club_id = $1 ORDER BY id", [clubId],
  )).rows.map((p) => ({ ...p.data, id: p.id, householdId: p.member_id }));

  const registrationOf = (r) => ({ ...r.data, id: r.id, catalogId: r.show_id, showClubId: r.host_club_id, householdId: r.member_id, exhibitorId: r.data.exhibitorId || r.member_id });
  const registrationRows = async (client, where, params) => (await client.query(
    `SELECT id, show_id, host_club_id, member_id, data FROM rch_show_registrations WHERE ${where} ORDER BY id`, params,
  )).rows.map(registrationOf);
  const sheetResultRows = async (client, where, params) => (await client.query(
    `SELECT data FROM rch_sheet_results WHERE ${where} ORDER BY show_id, arba`, params,
  )).rows.map((r) => r.data);
  const saveRegistration = (client, row) => {
    const { id, catalogId, showClubId, householdId, ...data } = row;
    return client.query("UPDATE rch_show_registrations SET data = $2 WHERE id = $1", [id, JSON.stringify(data)]);
  };
  async function entriesDb(client, showId, memberId) {
    const [show] = UUID.test(showId || "") ? await publishedShows(client, "s.id = $1", [showId]) : [];
    if (!show) fail("Select a show published by a participating host club.");
    const host = await clubRow(client, show.showClubId, "show");
    const [member] = memberId ? await membersById(client, [memberId]) : [];
    return { host, db: Object.assign(B.buildSeed(), {
      households: member ? [householdOf(member)] : [], showCatalog: [show], showClubs: [hostClubOf(host, [])],
      registrations: await registrationRows(client, "show_id = $1", [showId]),
    }) };
  }
  async function hostSettingsDb(client, clubId) {
    const host = await clubRow(client, clubId, "show");
    return { host, db: Object.assign(B.buildSeed(), { showClubs: [hostClubOf(host, [])] }) };
  }
  async function saveHostSetup(client, clubId, host, c) {
    const settings = { ...(host.settings || {}), officers: c.officers, judges: c.judges, judgingHistory: c.judgingHistory, votingUrl: c.votingUrl,
      ...(c.dues ? { dues: c.dues } : {}), ...(c.entryFee !== undefined ? { entryFee: c.entryFee } : {}),
      payLinks: Object.fromEntries(Object.entries(c.payLinks || {}).filter(([, v]) => v)), checkTo: c.checkTo || "", mail: c.mail || "" };
    await client.query("UPDATE rch_clubs SET settings = $2 WHERE id = $1", [clubId, JSON.stringify(settings)]);
  }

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
    if (account.is_admin && !account.club_id) fail("Choose a club first.");
    const client = await pool.connect();
    try {
      const data = { orphanReports: [], exhibitors: [], standings: { Open: [], Youth: [] }, audit: [], demoBreedClubs: [] };
      if (account.workspace === "breed") {
        role(account, "breed");
        const { db } = await breedData(client, account.club_id);
        Object.assign(data, db);
        data.showCatalog = await publishedShows(client, "h.is_test = $1", [!!account.is_test]);
        data.showClubs = [...new Map(data.showCatalog.map((s) => [s.showClubId, { id: s.showClubId, name: s.club, secretary: s.secretary, email: s.secEmail, members: [], officers: [], judges: [], judgingHistory: [], votingUrl: "" }])).values()];
        data.showResults = await resultRows(client, "x.breed_club_id = $1", [account.club_id]);
        data.hostClubs = await hostClubList(client, account.is_test);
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
        data.registrations = await registrationRows(client, "host_club_id = $1", [account.club_id]);
        data.showResults = await resultRows(client, "x.host_club_id = $1", [account.club_id]);
        data.sheetResults = await sheetResultRows(client, "host_club_id = $1", [account.club_id]);
        const exhibitors = new Map();
        for (const id of breedIds) for (const m of await clubMembers(client, id)) exhibitors.set(m.id, { id: m.id, name: m.name });
        for (const r of requests) if (r.requester_member_id) exhibitors.set(r.requester_member_id, { id: r.requester_member_id, name: r.requested_by });
        for (const m of await membersById(client, [...new Set(data.registrations.map((r) => r.householdId))])) exhibitors.set(m.id, { id: m.id, name: m.name });
        data.exhibitors = [...exhibitors.values()].sort((a, b) => a.name.localeCompare(b.name));
        data.unlistedBreedClubs = (await client.query(
          "SELECT id, name, secretary, email, linked_club_id, claim_code, national_id FROM rch_unlisted_breed_clubs WHERE host_club_id = $1 ORDER BY name, id", [account.club_id],
        )).rows.map((u) => ({ id: u.id, name: u.name, secretary: u.secretary, email: u.email, linkedClubId: u.linked_club_id, claimCode: u.claim_code, nationalId: u.national_id }));
        data.nationalClubs = await nationalClubs(client, true, account.is_test, true);
        data.specialtyClubs = await specialtyClubList(client);
      } else {
        role(account, "member");
        const [member] = await membersById(client, [account.member_id]);
        const breeds = (await client.query(
          "SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE workspace = 'breed' AND is_test = $1 ORDER BY name, id", [!!account.is_test],
        )).rows;
        const hostRows = (await client.query(
          "SELECT id, name, workspace, settings, membership_fees FROM rch_clubs WHERE workspace = 'show' AND is_test = $1 ORDER BY name, id", [!!account.is_test],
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
          showCatalog: (await publishedShows(client, "h.is_test = $1", [!!account.is_test])).filter((s) => s.shows.length), breedClubs: breeds.map(clubObject),
          showResults: await resultRows(client, "x.member_id = $1", [account.member_id]),
          sheetResults: (await sheetResultRows(client,
            "EXISTS (SELECT 1 FROM jsonb_array_elements(data->'rows') AS r WHERE r->>'householdId' = $1)", [account.member_id]))
            .map((r) => ({ ...r, rows: r.rows.filter((x) => x.householdId === account.member_id) })),
          memberships, allApplications: apps.map(applicationOf), applications: apps.map(applicationOf), clubPayments: [],
          registrations: await registrationRows(client, "member_id = $1", [account.member_id]),
          rabbits: await rabbitRows(client, account.member_id),
        });
        data.showClubs = hostRows.map((row) => hostClubOf(row, memberships.filter((r) => r.club_id === row.id).map((r) => ({ ...member, ...r }))));
        data.hostClubs = await hostClubList(client, account.is_test);
        data.nationalClubs = await nationalClubs(client, false, account.is_test, true, true);
        data.specialtyClubs = await specialtyClubList(client);
      }
      if (account.workspace === "member") {
        data.alerts = (await client.query(
          "SELECT id, kind, message, created_at FROM rch_alerts WHERE member_id = $1 AND read_at IS NULL ORDER BY created_at DESC LIMIT 20", [account.member_id],
        )).rows.map((a) => ({ id: String(a.id), kind: a.kind, message: a.message, createdAt: a.created_at.toISOString() }));
      }
      if (["breed", "show"].includes(account.workspace) && account.club_id) {
        data.alerts = (await client.query(
          "SELECT id, kind, message, created_at FROM rch_alerts WHERE club_id = $1 AND read_at IS NULL ORDER BY created_at DESC LIMIT 20", [account.club_id],
        )).rows.map((a) => ({ id: String(a.id), kind: a.kind, message: a.message, createdAt: a.created_at.toISOString() }));
      }
      return data;
    } finally {
      client.release();
    }
  }

  const setSeq = async (client, db) => { db.seq = Number((await client.query("SELECT nextval('rch_record_seq') AS n")).rows[0].n); };
  async function issueNumbers(client, r, breedRow, auto = false) {
    const club = clubObject(breedRow);
    if (!/^[A-Z]{1,5}$/.test(club.prefix)) fail("Set the sanction prefix in Settings before approving.");
    const event = eventOf(r), issued = [];
    for (const s of r.shows) {
      issued.push({ id: await nextId(client, "S"), eventId: r.id, show: s.name, type: s.type, arba: s.arba, prefix: club.prefix,
        number: club.prefix + s.arba, fee: B.feeFor(club, event, s), issuedOn: B.today(), ...(auto ? { approval: "auto" } : {}) });
    }
    await client.query("UPDATE rch_sanction_requests SET status = 'sanctioned', issued_on = $2, sanctions = $3 WHERE id = $1", [r.id, B.today(), JSON.stringify(issued)]);
    if (r.show_id) await client.query("INSERT INTO rch_show_breed_clubs (show_id, breed_club_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [r.show_id, r.breed_club_id]);
    return issued;
  }
  // Posts a sweeps points row from the breed club's own table when every eligibility check passes; otherwise the result waits for the secretary.
  async function autoPostSweeps(client, request, part, memberId, row) {
    const table = request.breed_settings?.pointsTable;
    if (!Array.isArray(table) || !table.length) return "off";
    const points = sweepsPointsFor(table, row.award, row.rabbitCount, row.classCount, row.awardCount);
    const issued = (request.sanctions || []).find((s) => s.arba === part.arba);
    if (points === null || !issued) return "review";
    const date = request.show_date;
    const { rows: [m] } = await client.query(
      `SELECT to_char(m.dob, 'YYYY-MM-DD') AS dob, cm.active, to_char(cm.joined, 'YYYY-MM-DD') AS joined, to_char(cm.expires, 'YYYY-MM-DD') AS expires
       FROM rch_members m JOIN rch_club_memberships cm ON cm.member_id = m.id AND cm.club_id = $2 WHERE m.id = $1`, [memberId, request.breed_club_id],
    );
    if (!m || m.active === false || (m.joined && m.joined > date) || (m.expires && m.expires < date)) return "review";
    if (part.type === "Youth" && (!m.dob || B.ageOn(m.dob, date) >= 19)) return "review";
    const { rows: duplicate } = await client.query(
      `SELECT 1 FROM rch_point_entries WHERE member_id = $1 AND data->>'sanctionNumber' = $2 AND upper(data->>'ear') = upper($3) AND data->>'category' = 'Sweepstakes'`,
      [memberId, issued.number, row.ear],
    );
    if (duplicate.length) return "review";
    await client.query(
      "INSERT INTO rch_point_entries (id, breed_club_id, member_id, data) VALUES ($1, $2, $3, $4)",
      [await nextId(client, "PT"), request.breed_club_id, memberId, JSON.stringify({
        date, sanctionNumber: issued.number, show: request.host_name + " / " + part.name, division: part.type, variety: row.variety,
        category: "Sweepstakes", eventType: "Show", points, status: "Reviewed", rabbitCount: row.rabbitCount, exhibitorCount: row.exhibitorCount,
        ear: row.ear, award: row.award, source: "Host show report (posted automatically)", autoPosted: true })],
    );
    return "posted";
  }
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
    if (!extension && (application.people || []).length > 1) await syncHousehold(client, h, application.people, person, contact);
    return h;
  }

  /* Saves everyone else on a family membership as linked member rows, keeping the ones already on file. */
  async function syncHousehold(client, h, people, main, contact) {
    const { rows: existing } = await client.query("SELECT id, lower(name) AS name FROM rch_members WHERE household_of = $1", [h.id]);
    const keep = new Set();
    for (const p of people) {
      if (p.name.trim().toLowerCase() === main.name.trim().toLowerCase()) continue;
      const found = existing.find((r) => r.name === p.name.trim().toLowerCase());
      const id = found?.id || crypto.randomUUID();
      keep.add(id);
      if (found) await client.query("UPDATE rch_members SET division = $2, dob = $3, email = $4, phone = $5, address = $6, state = $7 WHERE id = $1", [id, p.division || "Adult", p.dob || null, contact.email, contact.phone, contact.address, contact.state]);
      else await client.query("INSERT INTO rch_members (id, name, email, phone, address, state, division, dob, household_of) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)", [id, p.name.trim(), contact.email, contact.phone, contact.address, contact.state, p.division || "Adult", p.dob || null, h.id]);
      const match = h.people.find((o) => o.name.trim().toLowerCase() === p.name.trim().toLowerCase());
      if (match) match.id = id; else h.people.push({ id, name: p.name.trim(), division: p.division || "Adult", dob: p.dob || "" });
    }
    for (const r of existing.filter((r) => !keep.has(r.id))) {
      await client.query("SAVEPOINT drop_person");
      try { await client.query("DELETE FROM rch_members WHERE id = $1", [r.id]); } catch { await client.query("ROLLBACK TO SAVEPOINT drop_person"); }
    }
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
         UNION SELECT e->>'arba' FROM rch_sanction_requests r, jsonb_array_elements(r.shows) e WHERE r.status NOT IN ('declined', 'cancelled') AND e->>'arba' = ANY($1)`,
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
      if (!B.payOptions({ payLinks: breed.settings?.payLinks }).includes(body.pay)) fail("Choose how you will pay.");
      const { rows: taken } = await client.query(
        `SELECT e->>'arba' AS arba FROM rch_sanction_requests r, jsonb_array_elements(r.shows) e
         WHERE r.status NOT IN ('declined', 'cancelled') AND e->>'arba' = ANY($1)`, [chosen.map((s) => s.arba)],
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
      if (account.workspace === "member" ? r.requester_member_id !== account.member_id : r.breed_club_id !== account.club_id) {
        fail("This request cannot receive a payment entry.");
      }
      await pendingStripe(client, "sanction", r.id);
      const breed = await clubRow(client, r.breed_club_id, "breed");
      const event = eventOf(r);
      const amount = B.eventTotal(clubObject(breed), event);
      let payment;
      if (account.workspace === "member") {
        role(account, "member");
        if (account.is_test) fail("Use Stripe checkout for test card payments.");
        if (r.requester_member_id !== account.member_id || r.payment_method !== "Card") fail("This request cannot receive a card payment entry.");
        if (!(amount > 0)) fail("This request has no amount to pay.");
        let payer, beneficiary;
        try { payer = B.personName(body.payer); beneficiary = B.personName(body.beneficiary); } catch (error) { fail(error.message); }
        if (r.beneficiary.trim().toLowerCase() !== beneficiary.toLowerCase()) fail("The name must match who this request is for.");
        payment = { kind: "Sanction", eventId: r.id, amount, method: "Card", ref: "Pay-" + r.id, payer, beneficiary, note: "Payment by " + payer + " for " + beneficiary };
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
      // Breed clubs that turn on auto-approval get the sanction as soon as every requirement is met; otherwise it waits for the secretary.
      let autoApproved = false, review = "";
      if (breed.settings?.autoApprove === true) {
        if (r.show_date < B.today()) review = "The show date has passed, so the secretary needs to review this sanction.";
        else {
          try { await issueNumbers(client, r, breed, true); autoApproved = true; }
          catch (error) { if (!(error instanceof ErrorClass)) throw error; review = error.message; }
        }
      }
      return { id: payment.id, autoApproved, ...(review ? { review } : {}) };
    },

    async approveRequest(client, account, body) {
      role(account, "breed");
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.requestId]);
      if (!r || r.breed_club_id !== account.club_id) fail("Request not found.");
      if (r.status !== "requested") fail("This request has already been handled.");
      if (!r.paid) fail("Record the payment before approving this request.");
      const issued = await issueNumbers(client, r, await clubRow(client, account.club_id, "breed"));
      return { numbers: issued.map((s) => s.number) };
    },

    async declineRequest(client, account, body) {
      role(account, "breed");
      const { rowCount } = await client.query(
        "UPDATE rch_sanction_requests SET status = 'declined' WHERE id = $1 AND breed_club_id = $2 AND status = 'requested'", [body.requestId, account.club_id],
      );
      if (!rowCount) fail("Request not found.");
      await pendingStripe(client, "sanction", body.requestId);
      return {};
    },

    async saveManualSanction(client, account, body) {
      role(account, "breed");
      const breedRow = await clubRow(client, account.club_id, "breed");
      const club = clubObject(breedRow), today = B.today(), errors = [];
      const dateOk = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
      const shows = (Array.isArray(body.shows) ? body.shows : []).map((s) => ({
        name: String(s?.name || "").trim(), type: s?.type, arba: String(s?.arba || "").replace(/\s/g, "").toUpperCase(),
      })).filter((s) => s.name || s.arba);
      const clubName = String(body.club || "").trim(), city = String(body.city || "").trim(), state = String(body.state || "").trim();
      let requestedBy = "", requesterEmail = "", secEmail = "", secretary = "";
      if (!clubName || clubName.length > 200) errors.push("Enter the host club putting on the show.");
      if (!dateOk(body.date)) errors.push("Enter the show date.");
      try { secretary = B.personName(body.secretary); } catch (error) { errors.push(error.message); }
      try { requestedBy = B.personName(body.requestedBy, true); } catch (error) { errors.push(error.message); }
      try { secEmail = B.contactEmail(body.secEmail, true); requesterEmail = B.contactEmail(body.requesterEmail, true); } catch (error) { errors.push(error.message); }
      if (!shows.length) errors.push("Add at least one sanction.");
      if (!["Mail", "Email", "Phone", "At a show", "Other"].includes(body.source)) errors.push("Choose how the request came in.");
      if (!dateOk(body.receivedOn)) errors.push("Enter the date received.");
      const received = body.payStatus === "received";
      if (received && !["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order"].includes(body.method)) errors.push("Choose how the payment was received.");
      if (received && body.method === "Check" && !String(body.ref || "").trim()) errors.push("Enter the check number.");
      if (received && !dateOk(body.paidOn)) errors.push("Enter the date paid or mailed.");
      if (!received && !["Check", "Card"].includes(body.method)) errors.push("Choose check or card payment.");
      let show = null;
      if (body.catalogId) {
        [show] = UUID.test(body.catalogId) ? await publishedShows(client, "s.id = $1", [body.catalogId]) : [];
        if (!show || show.club !== clubName || show.date !== body.date || show.city !== city || show.state !== state ||
            shows.some((s) => !show.shows.some((p) => p.arba === s.arba && p.name === s.name && p.type === s.type))) errors.push("The published event changed. Select it again before saving.");
      }
      const { rows: taken } = await client.query(
        `SELECT DISTINCT e->>'arba' AS arba FROM rch_sanction_requests r, jsonb_array_elements(r.shows) e WHERE r.status NOT IN ('declined', 'cancelled') AND e->>'arba' = ANY($1)`,
        [shows.map((s) => s.arba)],
      );
      const seen = new Set();
      shows.forEach((s, i) => {
        if (!s.name || s.name.length > 100) errors.push(`Row ${i + 1}: enter the show name.`);
        if (!["Open", "Youth"].includes(s.type)) errors.push(`Row ${i + 1}: choose Open or Youth.`);
        if (!/^[A-Z0-9]{5,10}$/.test(s.arba)) errors.push(`Row ${i + 1}: the ARBA # should look like ZOA0601.`);
        else if (taken.some((t) => t.arba === s.arba)) errors.push(`Row ${i + 1}: ${s.arba} is already sanctioned or requested.`);
        else if (seen.has(s.arba)) errors.push(`Row ${i + 1}: ${s.arba} is listed twice.`);
        seen.add(s.arba);
      });
      if (errors.length) fail(errors[0] + (errors.length > 1 ? ` (${errors.length - 1} more to fix)` : ""));
      const id = await nextId(client, "E");
      const name = requestedBy || "(not given)";
      await client.query(
        `INSERT INTO rch_sanction_requests (id, breed_club_id, host_club_id, show_id, requester_member_id, requested_by, requester_email, beneficiary,
           payment_method, payment_note, received_on, status, shows, manual, source)
         VALUES ($1, $2, $3, $4, NULL, $5, $6, $5, $7, $8, $9, 'requested', $10, $11, $12)`,
        [id, account.club_id, show?.showClubId || null, show?.id || null, name, requesterEmail, body.method, String(body.note || "").trim().slice(0, 200), body.receivedOn,
          JSON.stringify(shows), JSON.stringify({ club: clubName, city, state, date: body.date, secretary, secEmail }), body.source],
      );
      if (!received) return { id, issued: [] };
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1`, [id]);
      const payment = { id: await nextId(client, "P"), date: body.paidOn, kind: "Sanction", eventId: id, amount: B.eventTotal(club, eventOf(r)), method: body.method, ref: String(body.ref || "").trim().slice(0, 200), note: clubName };
      await client.query("UPDATE rch_sanction_requests SET paid = true, payments = $2 WHERE id = $1", [id, JSON.stringify([payment])]);
      r.paid = true;
      const issued = await issueNumbers(client, r, breedRow);
      return { id, issued: issued.map((s) => s.number) };
    },

    async markReportProcessed(client, account, body) {
      role(account, "breed");
      const { rowCount } = await client.query(
        "UPDATE rch_sanction_requests SET processed_on = $3 WHERE id = $1 AND breed_club_id = $2 AND status = 'sanctioned'", [body.id, account.club_id, B.today()],
      );
      if (!rowCount) fail("Show not found.");
      return {};
    },

    async updateReportHandoff(client, account, body) {
      if (!["show", "breed"].includes(account.workspace)) fail("This account cannot do that.");
      role(account, account.workspace);
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.id]);
      const host = account.workspace === "show";
      if (!r || (host ? r.host_club_id : r.breed_club_id) !== account.club_id) fail("This show does not belong to your club.");
      if (!["issue", "received"].includes(body.status) || (!host && body.status !== "received")) fail("Choose a valid handoff status.");
      if (r.status !== "sanctioned" || !r.paid || r.show_date > B.today()) fail("A paid, issued sanction and completed show are required.");
      const by = host ? r.host_settings?.secretary?.name || r.host_name : clubObject(await clubRow(client, account.club_id, "breed")).adminName || r.breed_name;
      const handoff = { status: body.status, source: host ? "host" : "breed", on: B.today(), by, note: text(body.note, "a handoff note", 1000) };
      await client.query("UPDATE rch_sanction_requests SET handoff = $2 WHERE id = $1", [r.id, JSON.stringify(handoff)]);
      return {};
    },

    async confirmSheetResults(client, account, body) {
      role(account, "show");
      const [event] = UUID.test(body.showId || "") ? await publishedShows(client, "s.id = $1 AND s.host_club_id = $2", [body.showId, account.club_id]) : [];
      const show = event?.shows.find((s) => s.arba === body.arba);
      if (!event || !show) fail("Choose one of your published shows.");
      if (event.date > B.today()) fail("Results can be confirmed after the show date.");
      if ((await client.query("SELECT 1 FROM rch_sheet_results WHERE show_id = $1 AND arba = $2", [event.id, show.arba])).rows.length) fail("Results for this show are already confirmed.");
      if ((await client.query(
        `SELECT 1 FROM rch_show_results x LEFT JOIN rch_sanction_requests r ON r.id = x.request_id
         WHERE x.host_club_id = $1 AND x.arba = $2 AND COALESCE(x.show_id, r.show_id) = $3 LIMIT 1`,
        [account.club_id, show.arba, event.id],
      )).rows.length) fail("Outcomes for this show were already entered. Review those records before importing another control sheet.");
      const registrations = await registrationRows(client, "show_id = $1 AND host_club_id = $2", [event.id, account.club_id]);
      const entries = Results.lineup(registrations, event, show);
      let confirmed;
      try { confirmed = Results.confirm(entries, body.rows, body); }
      catch (error) { fail(error.message); }
      const host = await clubRow(client, account.club_id, "show");
      const requests = await requestRows(client, "r.show_id = $1 AND r.host_club_id = $2", [event.id, account.club_id]);
      const routes = body.routes && typeof body.routes === "object" ? body.routes : {};
      const savedOn = B.today();
      const bundle = { ...confirmed, showId: event.id, hostClubId: account.club_id, hostClub: host.name, show: show.name,
        arba: show.arba, division: show.type, date: event.date, city: event.city, state: event.state,
        secretary: host.settings?.secretary?.name || event.secretary || "", secretaryEmail: host.settings?.secretary?.email || event.secEmail || "", savedOn };
      let pointsPosted = 0, pointsForReview = 0, unrouted = 0;
      for (const breed of new Set(confirmed.rows.map((r) => r.breed))) {
        const selected = routes[breed];
        if (!selected) { unrouted++; continue; }
        const request = requests.find((r) => r.id === selected && r.status === "sanctioned" && r.paid && r.shows.some((s) => s.arba === show.arba));
        if (!request) fail(`Choose a paid, issued breed sanction for ${breed}.`);
        const part = request.shows.find((s) => s.arba === show.arba);
        for (const row of confirmed.rows.filter((r) => r.breed === breed && r.status === "Shown")) {
          const breedRows = confirmed.rows.filter((r) => r.breed === breed && r.status !== "NS");
          const resultAwards = [`${row.placement}${row.placement === 1 ? "st" : row.placement === 2 ? "nd" : row.placement === 3 ? "rd" : "th"} Place`, ...row.specials];
          const candidates = resultAwards.map((award) => {
            const win = row.wins.find((w) => w.award === award);
            return { ...row, award, rabbitCount: breedRows.length,
              exhibitorCount: new Set(breedRows.map((x) => x.householdId + "|" + x.memberId)).size,
              awardCount: win?.rabbitCount || row.classCount };
          });
          for (const result of candidates) await client.query(
            `INSERT INTO rch_show_results (id, request_id, host_club_id, breed_club_id, member_id, arba, show_name, division,
             variety, ear, award, rabbit_count, exhibitor_count, entered_on, details)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
            [await nextId(client, "R"), request.id, account.club_id, request.breed_club_id, row.memberId, show.arba, show.name, show.type,
              row.variety, row.ear, result.award, result.rabbitCount, result.exhibitorCount, savedOn,
              JSON.stringify({ classCount: row.classCount, awardCount: result.awardCount, placement: row.placement,
                className: row.className, sex: row.sex, judge: confirmed.judge, comments: row.comments })],
          );
          const table = request.breed_settings?.pointsTable || [];
          const ranked = candidates.map((r) => ({ row: r, points: sweepsPointsFor(table, r.award, r.rabbitCount, r.classCount, r.awardCount) }))
            .filter((r) => r.points !== null).sort((a, b) => b.points - a.points);
          const outcome = await autoPostSweeps(client, request, part, row.memberId, ranked[0]?.row || candidates[0]);
          row.clubPoints = [{ club: request.breed_name, points: outcome === "posted" ? ranked[0]?.points : null,
            status: outcome === "posted" ? "Posted" : outcome === "off" ? "Rules not configured" : "Needs club review" }];
          if (outcome === "posted") pointsPosted++;
          else pointsForReview++;
        }
        await client.query("UPDATE rch_sanction_requests SET report_received_on = COALESCE(report_received_on, $2), report_by = COALESCE(report_by, $3) WHERE id = $1",
          [request.id, savedOn, bundle.secretary || host.name]);
        await addAlert(client, request.breed_club_id, "show-results", `${host.name} sent confirmed ${breed} results for ${show.name}.`, { requestId: request.id });
      }
      await client.query("INSERT INTO rch_sheet_results (show_id, arba, host_club_id, data) VALUES ($1,$2,$3,$4)", [event.id, show.arba, account.club_id, JSON.stringify(bundle)]);
      for (const registrationId of new Set(confirmed.rows.map((r) => r.registrationId))) {
        const row = confirmed.rows.find((r) => r.registrationId === registrationId);
        await addMemberAlert(client, row.householdId, "show-results", `${host.name} posted ${show.name} results. Your show report and any leg certificates are ready in My show reports.`, { registrationId });
      }
      const result = { saved: confirmed.rows.length, pointsPosted, pointsForReview, unrouted };
      result[AFTER_COMMIT] = async () => {
        let sent = 0, failed = 0, unconfigured = 0;
        for (const registrationId of new Set(confirmed.rows.map((r) => r.registrationId))) {
          const rows = confirmed.rows.filter((r) => r.registrationId === registrationId);
          const registration = registrations.find((r) => r.id === registrationId);
          if (!registration.email) { failed++; console.error("Show results email not sent: registration has no contact email."); continue; }
          const suffix = show.arba.replace(/[^A-Za-z0-9]/g, "");
          const attachments = [{
            filename: "show-report-" + suffix + ".html", content: Results.documentHtml("Show report", Results.report(bundle, rows)), contentType: "text/html",
          }];
          const legs = rows.filter((r) => r.demoLeg);
          if (legs.length) attachments.push({
            filename: "demo-legs-" + suffix + ".html", content: Results.documentHtml("Demo leg certificates", legs.map((r) => Results.leg(bundle, r)).join("")), contentType: "text/html",
          });
          const delivery = await mailer.send({ to: registration.email, subject: `${host.name}: ${show.name} results`,
            text: `${host.name} posted your ${show.name} results. Your report is attached and stored in MemberClubHub. Any attached leg certificates are not official ARBA certificates.`,
            attachments });
          if (delivery.status === "sent") sent++;
          else if (delivery.status === "not-configured") unconfigured++;
          else { failed++; console.error("Show results email not sent:", delivery.error || delivery.status); }
        }
        return { sent, failed, unconfigured };
      };
      return result;
    },

    async uploadReport(client, account, body) {
      role(account, "show");
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.requestId]);
      if (!r || r.host_club_id !== account.club_id) fail("This show does not belong to your club.");
      if (r.status !== "sanctioned" || !r.paid) fail("The breed sanction must be paid and issued before this handoff.");
      if (r.show_date > B.today()) fail("Reports can be handed off after the show date.");
      if (r.report_received_on || r.processed_on) fail("This report is already received or processed.");
      const filename = text(body.filename, "a file name", 200);
      const type = REPORT_TYPES[(filename.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1]];
      if (!type || typeof body.data !== "string") fail("Choose a CSV, PDF or image report.");
      const data = Buffer.from(body.data, "base64");
      if (!data.length) fail("The report file is empty.");
      if (data.length > 10 * 1024 * 1024) fail("The report file is larger than 10 MB.");
      if (!reportLooksValid(type, data)) fail("The file does not look like a valid report of that type.");
      await client.query(
        "INSERT INTO rch_report_files (id, request_id, filename, content_type, size, data, uploaded_on) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [await nextId(client, "F"), r.id, filename.replace(/[\u0000-\u001f\u007f"\\/]/g, "_"), type, data.length, data, B.today()],
      );
      await client.query("UPDATE rch_sanction_requests SET report_received_on = $2, report_by = $3, handoff = NULL WHERE id = $1", [r.id, B.today(), r.host_settings?.secretary?.name || r.host_name]);
      return { filename };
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
        let links;
        try { links = B.paymentLinks ? B.paymentLinks(body.payments) : {}; } catch (error) { fail(error.message); }
        settings.payLinks = Object.fromEntries(Object.entries(links).filter(([, link]) => link));
        settings.checkTo = text(body.payments.checkTo, "who checks are payable to");
        settings.secretary = { ...(settings.secretary || {}), mail: text(body.payments.mail, "a mailing address", 500) };
      }
      if (body.automation) {
        settings.autoApprove = body.automation.autoApprove === true;
        try { settings.pointsTable = cleanPointsTable(body.automation.pointsTable || []); } catch (error) { fail(error.message); }
      }
      await client.query("UPDATE rch_clubs SET settings = $2 WHERE id = $1", [account.club_id, JSON.stringify(settings)]);
      return {};
    },

    async addUnlistedBreedClub(client, account, body) {
      role(account, "show");
      let secretary, email;
      try { secretary = B.personName(body.secretary); email = B.contactEmail(body.email); } catch (error) { fail(error.message); }
      if (!email) fail("Enter the breed club secretary's email.");
      const name = text(body.name, "the breed club's name");
      const { rows: [onHub] } = await client.query(
        `SELECT c.name FROM rch_accounts a JOIN rch_clubs c ON c.id = a.club_id WHERE a.workspace = 'breed' AND lower(a.email) = lower($1)`, [email],
      );
      if (onHub) fail(`${onHub.name} is already on Club Hub. Choose it from the list.`);
      const { rows: [dup] } = await client.query("SELECT name FROM rch_unlisted_breed_clubs WHERE host_club_id = $1 AND lower(email) = lower($2)", [account.club_id, email]);
      if (dup) fail(`${dup.name} is already in your list with that email.`);
      const id = crypto.randomUUID();
      await client.query(
        "INSERT INTO rch_unlisted_breed_clubs (id, host_club_id, name, secretary, email, created_on, claim_code) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [id, account.club_id, name, secretary, email, B.today(), crypto.randomBytes(16).toString("hex")],
      );
      return { id };
    },

    async chooseNationalClub(client, account, body) {
      role(account, "show");
      const { rows: [club] } = await client.query(nationalSql("$2") + " WHERE n.id = $1 AND n.is_test = $2", [UUID.test(body.nationalId || "") ? body.nationalId : null, !!account.is_test]);
      if (!club) fail("Breed club not found.");
      const { rows: [have] } = await client.query("SELECT id FROM rch_unlisted_breed_clubs WHERE host_club_id = $1 AND national_id = $2", [account.club_id, club.id]);
      if (have) return { id: have.id };
      const email = club.reports_to?.email || club.email;
      if (!email) fail("This breed club has no email on file.");
      const id = crypto.randomUUID();
      await client.query(
        `INSERT INTO rch_unlisted_breed_clubs (id, host_club_id, name, secretary, email, created_on, claim_code, national_id, linked_club_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, account.club_id, club.name, club.reports_to?.name || club.secretary || club.name, email, B.today(), crypto.randomBytes(16).toString("hex"), club.id, club.claimed_club_id],
      );
      return { id };
    },

    async claimUnlistedResults(client, account, body) {
      role(account, "breed");
      const code = typeof body.code === "string" && /^[0-9a-f]{32}$/.test(body.code) ? body.code : null;
      const { rows: [club] } = code ? await client.query("SELECT id, linked_club_id FROM rch_unlisted_breed_clubs WHERE claim_code = $1", [code]) : { rows: [] };
      if (!club || (club.linked_club_id && club.linked_club_id !== account.club_id)) fail("This link is not valid or has already been used.");
      await client.query("UPDATE rch_unlisted_breed_clubs SET linked_club_id = $1 WHERE id = $2", [account.club_id, club.id]);
      await client.query("UPDATE rch_show_results SET breed_club_id = $1 WHERE unlisted_id = $2", [account.club_id, club.id]);
      return { linked: true };
    },

    async enterUnlistedOutcomes(client, account, body) {
      role(account, "show");
      const { rows: [club] } = await client.query("SELECT id, linked_club_id FROM rch_unlisted_breed_clubs WHERE id = $1 AND host_club_id = $2", [UUID.test(body.unlistedId || "") ? body.unlistedId : null, account.club_id]);
      if (!club) fail("Breed club not found.");
      const [show] = UUID.test(body.showId || "") ? await publishedShows(client, "s.id = $1 AND s.host_club_id = $2", [body.showId, account.club_id]) : [];
      if (!show) fail("Choose one of your published shows.");
      if (show.date > B.today()) fail("Show outcomes can be entered after the show date.");
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length || rows.length > 200) fail("Enter between 1 and 200 results.");
      for (const row of rows) {
        const part = show.shows.find((s) => s.arba === row.arba);
        if (!part) fail("Choose one of the shows listed for this event.");
        const { rows: [member] } = await client.query("SELECT id FROM rch_members WHERE id = $1", [UUID.test(row.memberId || "") ? row.memberId : null]);
        if (!member) fail("Choose an exhibitor.");
        await client.query(
          `INSERT INTO rch_show_results (id, request_id, host_club_id, breed_club_id, unlisted_id, show_id, member_id, arba, show_name, division, variety, ear, award,
             rabbit_count, exhibitor_count, entered_on)
           VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [await nextId(client, "R"), account.club_id, club.linked_club_id, club.id, show.id, member.id, part.arba, part.name, part.type,
            text(row.variety, "a variety", 100), text(row.ear, "an ear number", 100), text(row.award, "a placement or award", 100),
            whole(row.rabbitCount, "rabbits in the breed"), whole(row.exhibitorCount, "exhibitors in the breed"), B.today()],
        );
      }
      return { saved: rows.length };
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
      const posted = { posted: 0, review: 0 };
      const prepared = [];
      for (const row of rows) {
        const show = r.shows.find((s) => s.arba === row.arba);
        if (!show) fail("Choose one of the sanctioned shows.");
        const { rows: [member] } = await client.query("SELECT id FROM rch_members WHERE id = $1", [row.memberId]);
        if (!member) fail("Choose an exhibitor.");
        const result = {
          variety: text(row.variety, "a variety", 100), ear: text(row.ear, "an ear number", 100), award: text(row.award, "a placement or award", 100),
          rabbitCount: whole(row.rabbitCount, "rabbits in the breed"), exhibitorCount: whole(row.exhibitorCount, "exhibitors in the breed"),
        };
        prepared.push({ show, member, result });
      }
      // An identical row (same show, exhibitor, ear, variety, award and counts) is a possible duplicate: nothing is saved until the host confirms those rows.
      const duplicateKey = (arba, memberId, x) => [arba, memberId, x.ear, x.variety, x.award, x.rabbitCount, x.exhibitorCount].join("\u0001").toLowerCase();
      const seen = new Set((await client.query(
        "SELECT arba, member_id, ear, variety, award, rabbit_count AS \"rabbitCount\", exhibitor_count AS \"exhibitorCount\" FROM rch_show_results WHERE request_id = $1", [r.id],
      )).rows.map((x) => duplicateKey(x.arba, x.member_id, x)));
      const confirmed = new Set(Array.isArray(body.confirmedDuplicates) ? body.confirmedDuplicates.filter(Number.isInteger) : []);
      const duplicates = [];
      prepared.forEach(({ show, member, result }, index) => {
        const key = duplicateKey(show.arba, member.id, result);
        if (seen.has(key) && !confirmed.has(index)) duplicates.push(index);
        seen.add(key);
      });
      if (duplicates.length) return { saved: 0, duplicates };
      for (const { show, member, result } of prepared) {
        await client.query(
          `INSERT INTO rch_show_results (id, request_id, host_club_id, breed_club_id, member_id, arba, show_name, division, variety, ear, award,
             rabbit_count, exhibitor_count, entered_on)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [await nextId(client, "R"), r.id, r.host_club_id, r.breed_club_id, member.id, show.arba, show.name, show.type,
            result.variety, result.ear, result.award, result.rabbitCount, result.exhibitorCount, entered],
        );
        const outcome = await autoPostSweeps(client, r, show, member.id, result);
        if (outcome in posted) posted[outcome]++;
      }
      await client.query(
        "UPDATE rch_sanction_requests SET report_received_on = COALESCE(report_received_on, $2), report_by = COALESCE(report_by, $3), handoff = NULL WHERE id = $1",
        [r.id, entered, r.host_settings?.secretary?.name || r.host_name],
      );
      return { saved: rows.length, pointsPosted: posted.posted, pointsForReview: posted.review };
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
      if (!B.payOptions({ payLinks: club.settings?.payLinks }).includes(body.payment)) fail("Choose one of this club's payment options.");
      const { db } = await clubLegacyData(client, clubId, [account.member_id]);
      await setSeq(client, db);
      const member = db.households.find((h) => h.id === account.member_id);
      const other = body.recipientChoice === "other";
      if (!other) {
        const people = Array.isArray(body.people) ? body.people : [];
        const mine = people.findIndex((p) => String(p?.name || "").trim().toLowerCase() === member.name.toLowerCase());
        if (mine < 0) fail("Enter your name exactly as it appears on your account.");
        body = { ...body, people: [people[mine], ...people.filter((p, i) => i !== mine)] };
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
      const { rows: [application] } = await client.query(
        "SELECT a.club_id, a.member_id, c.workspace FROM rch_membership_applications a JOIN rch_clubs c ON c.id = a.club_id WHERE a.id = $1 FOR UPDATE OF a",
        [body.applicationId],
      );
      if (!application || application.member_id !== account.member_id) fail("This application cannot receive a card payment entry.");
      if (account.is_test && application.workspace === "breed") fail("Use Stripe checkout for test card payments.");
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
      await pendingStripe(client, "membership", body.id);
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
      if (!people.length) fail("Enter at least one person's name.");
      const [name, division, dob] = [String(people[0][0]).trim(), people[0][1], people[0][2] || ""];
      const everyone = people.map((p) => ({ name: String(p[0]).trim(), division: p[1], dob: p[2] || "" }));
      const years = Number(body.years), today = B.today();
      if (!["Check", "PayPal", "Venmo", "Zelle", "Cash", "Money order", "Not paid yet"].includes(body.method)) fail("Choose how the payment was received.");
      let email, phone, amount;
      try {
        B.personName(name);
        email = B.contactEmail(body.email);
        phone = B.contactPhone(body.phone, true);
        for (const p of everyone) B.personName(p.name);
        const peopleError = B.membershipPeopleError(body.plan, everyone);
        if (peopleError) throw new Error(peopleError);
        const ageError = B.ageEligibilityError(everyone, today);
        if (ageError) throw new Error(ageError);
        amount = B.membershipFee(db.club, body.plan, years, "new", body.region);
      } catch (error) { fail(error.message); }
      const address = typeof body.address === "string" ? body.address.trim().slice(0, 500) : "";
      const state = typeof body.state === "string" ? body.state.trim().slice(0, 100) : "";
      const { rows: [existing] } = await client.query("SELECT id FROM rch_members WHERE lower(email) = lower($1) AND household_of IS NULL ORDER BY account_id IS NULL LIMIT 1", [email]);
      if (existing && members.some((m) => m.id === existing.id)) fail("This person is already a member of this club.");
      const id = existing?.id || crypto.randomUUID();
      if (!existing) {
        await client.query(
          "INSERT INTO rch_members (id, name, email, phone, address, state, division, dob) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
          [id, name, email, phone, address, state, division, dob || null],
        );
      }
      if (everyone.length > 1) await syncHousehold(client, { id, people: [{ id, name, division, dob }] }, everyone, { name }, { email, phone, address, state });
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

    async toggleShowEntries(client, account, body) {
      role(account, "show");
      const { rows: [show] } = await client.query("SELECT entries_open FROM rch_shows WHERE id = $1 AND host_club_id = $2 FOR UPDATE", [body.id, account.club_id]);
      if (!show) fail("Published show not found.");
      const { db } = await entriesDb(client, body.id, null);
      try { B.setEntriesOpen(db, body.id, account.club_id, !show.entries_open, B.today()); } catch (error) { fail(error.message); }
      await client.query("UPDATE rch_shows SET entries_open = $2 WHERE id = $1", [body.id, !show.entries_open]);
      return { open: !show.entries_open };
    },

    async submitRegistration(client, account, body) {
      role(account, "member");
      const { db } = await entriesDb(client, body.catalogId, account.member_id);
      await setSeq(client, db);
      let row;
      try {
        row = B.submitRegistration(db, body.catalogId, { ...body, householdId: account.member_id, exhibitorId: body.exhibitorId }, B.today());
      } catch (error) { fail(error.message); }
      const { id, catalogId, showClubId, householdId, ...data } = row;
      await client.query(
        "INSERT INTO rch_show_registrations (id, show_id, host_club_id, member_id, data) VALUES ($1, $2, $3, $4, $5)",
        [id, catalogId, showClubId, account.member_id, JSON.stringify(data)],
      );
      await rememberRabbits(client, account.member_id, row.rabbits);
      return { id };
    },

    async updateRegistration(client, account, body) {
      role(account, "member");
      const { rows: [reg] } = await client.query("SELECT show_id, host_club_id FROM rch_show_registrations WHERE id = $1 AND member_id = $2 FOR UPDATE", [body.id, account.member_id]);
      if (!reg) fail("Select a current registration for your household.");
      const { db } = await entriesDb(client, reg.show_id, account.member_id);
      let row;
      try { row = B.updateRegistration(db, account.member_id, body.id, { ...body, exhibitorId: body.exhibitorId }, B.today()); } catch (error) { fail(error.message); }
      await saveRegistration(client, row);
      await rememberRabbits(client, account.member_id, row.rabbits);
      const show = db.showCatalog[0];
      await addAlert(client, reg.host_club_id, "entry-edited", `${row.exhibitor} changed their entry for the ${show?.date || ""} show. It is waiting for your review again.`, { registrationId: body.id });
      return {};
    },

    async cancelRequest(client, account, body) {
      role(account, "member");
      const { rows: [r] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [body.id]);
      if (!r || r.requester_member_id !== account.member_id) fail("Request not found.");
      if (r.status !== "requested") fail("Only a request that is still waiting for approval can be cancelled.");
      await pendingStripe(client, "sanction", body.id);
      await client.query("UPDATE rch_sanction_requests SET status = 'cancelled' WHERE id = $1", [r.id]);
      await addAlert(client, r.breed_club_id, "request-cancelled",
        `${r.requested_by || "A member"} cancelled the sanction request for ${r.host_name} on ${r.show_date}.${r.paid ? " It had already been paid, so a refund may be needed." : ""}`, { requestId: r.id });
      return {};
    },

    async cancelApplication(client, account, body) {
      role(account, "member");
      const { rows: [a] } = await client.query("SELECT club_id, data FROM rch_membership_applications WHERE id = $1 AND member_id = $2 FOR UPDATE", [body.id, account.member_id]);
      if (!a) fail("Application not found.");
      if (a.data.status !== "Pending review") fail("Only an application that is still pending review can be cancelled.");
      await pendingStripe(client, "membership", body.id);
      await client.query("UPDATE rch_membership_applications SET data = $2 WHERE id = $1", [body.id, JSON.stringify({ ...a.data, status: "Cancelled" })]);
      const people = (a.data.people || []).map((p) => p.name).join(", ");
      await addAlert(client, a.club_id, "application-cancelled", `${people || "A member"} cancelled their membership application.${a.data.paymentStatus === "Recorded" ? " Dues had been recorded, so a refund may be needed." : ""}`, { applicationId: body.id });
      return {};
    },

    async saveRabbit(client, account, body) {
      role(account, "member");
      const data = cleanRabbit(body);
      const known = await rabbitRows(client, account.member_id);
      if (known.some((k) => k.ear === data.ear && k.id !== body.id)) fail("A rabbit with that ear number is already on your list.");
      if (body.id) {
        const { rowCount } = await client.query("UPDATE rch_rabbits SET data = $3 WHERE id = $1 AND member_id = $2", [body.id, account.member_id, JSON.stringify(data)]);
        if (!rowCount) fail("Choose a rabbit from your list.");
        return { id: body.id };
      }
      const id = await nextId(client, "RB");
      await client.query("INSERT INTO rch_rabbits (id, member_id, data) VALUES ($1, $2, $3)", [id, account.member_id, JSON.stringify(data)]);
      return { id };
    },

    async deleteRabbit(client, account, body) {
      role(account, "member");
      await client.query("DELETE FROM rch_rabbits WHERE id = $1 AND member_id = $2", [body.id, account.member_id]);
      return {};
    },

    // Online entry-fee payment is not live yet: tell the host club that a member tried, so it can follow up.
    async entryPaymentAttempt(client, account, body) {
      role(account, "member");
      const { rows: [reg] } = await client.query("SELECT show_id, host_club_id FROM rch_show_registrations WHERE id = $1 AND member_id = $2", [body.id, account.member_id]);
      if (!reg) fail("Select a current registration for your household.");
      const { db } = await entriesDb(client, reg.show_id, account.member_id);
      const row = db.registrations.find((r) => r.id === body.id);
      const balance = row && B.entryBalance(db, row);
      if (!balance?.due) fail("Nothing is due on this registration.");
      const show = db.showCatalog[0];
      const message = `${row.exhibitor} tried to pay ${B.money ? B.money(balance.due) : "$" + balance.due.toFixed(2)} in entry fees by card for the ${show?.date || ""} show. This was a virtual payment: nothing was charged. Contact the exhibitor about paying you directly.`;
      const { rowCount } = await client.query(
        "UPDATE rch_alerts SET message = $3, created_at = now() WHERE club_id = $1 AND read_at IS NULL AND kind = 'entry-payment' AND data->>'registrationId' = $2",
        [reg.host_club_id, body.id, message],
      );
      if (!rowCount) await client.query("INSERT INTO rch_alerts (club_id, kind, message, data) VALUES ($1, 'entry-payment', $2, $3)", [reg.host_club_id, message, JSON.stringify({ registrationId: body.id })]);
      return {};
    },

    async dismissAlert(client, account, body) {
      if (account.workspace === "member") {
        role(account, "member");
        await client.query("UPDATE rch_alerts SET read_at = now() WHERE id = $1 AND member_id = $2", [Number(body.id) || 0, account.member_id]);
        return {};
      }
      if (!["breed", "show"].includes(account.workspace)) fail("This account cannot do that.");
      await client.query("UPDATE rch_alerts SET read_at = now() WHERE id = $1 AND club_id = $2", [Number(body.id) || 0, account.club_id]);
      return {};
    },

    async withdrawRegistration(client, account, body) {
      role(account, "member");
      const { rows: [reg] } = await client.query("SELECT show_id FROM rch_show_registrations WHERE id = $1 AND member_id = $2 FOR UPDATE", [body.id, account.member_id]);
      if (!reg) fail("Select a current registration for your household.");
      const { db } = await entriesDb(client, reg.show_id, account.member_id);
      let row;
      try { row = B.withdrawRegistration(db, account.member_id, body.id); } catch (error) { fail(error.message); }
      await saveRegistration(client, row);
      return {};
    },

    async recordEntryPayment(client, account, body) {
      role(account, "show");
      const { rows: [reg] } = await client.query("SELECT show_id FROM rch_show_registrations WHERE id = $1 AND host_club_id = $2 FOR UPDATE", [body.id, account.club_id]);
      if (!reg) fail("Choose an active registration belonging to this host club.");
      const { db } = await entriesDb(client, reg.show_id, null);
      let row;
      try { row = B.recordEntryPayment(db, account.club_id, body.id, { amount: Number(body.amount), method: body.method, ref: body.ref }, B.today()); } catch (error) { fail(error.message); }
      await saveRegistration(client, row);
      return {};
    },

    async saveEntryCheckIn(client, account, body) {
      role(account, "show");
      const { rows: [reg] } = await client.query("SELECT show_id FROM rch_show_registrations WHERE id = $1 AND host_club_id = $2 FOR UPDATE", [body.id, account.club_id]);
      if (!reg) fail("Choose an active registration belonging to this host club.");
      const { db } = await entriesDb(client, reg.show_id, null);
      let row;
      try { row = B.saveEntryCheckIn(db, account.club_id, body.id, body); } catch (error) { fail(error.message); }
      await saveRegistration(client, row);
      return {};
    },

    async reviewRegistration(client, account, body) {
      role(account, "show");
      const { rows: [reg] } = await client.query("SELECT show_id, member_id FROM rch_show_registrations WHERE id = $1 AND host_club_id = $2 FOR UPDATE", [body.id, account.club_id]);
      if (!reg) fail("That registration does not belong to this host club.");
      const { db } = await entriesDb(client, reg.show_id, null);
      let row;
      try { row = B.reviewRegistration(db, account.club_id, body.id, body.status, body.note); } catch (error) { fail(error.message); }
      await saveRegistration(client, row);
      const show = db.showCatalog[0];
      const outcome = row.status === "Needs correction" ? "needs correction" : "has been reviewed";
      const message = `${show.club} says the entry for ${row.exhibitor} for the ${show.date} show ${outcome}.${row.reviewNote ? " Note: " + row.reviewNote : ""}`;
      await addMemberAlert(client, reg.member_id, "entry-review", message, { registrationId: body.id });
      const result = {};
      // The email is sent after the status is committed, so a mail failure never undoes the review.
      result[AFTER_COMMIT] = async () => {
        const sent = await mailer.send({
          to: row.email,
          subject: `Entry review update from ${show.club}`,
          text: `Hello,\n\n${message}\n\nSign in to MemberClubHub to see your entry.\n\nRabbit Club Hub`,
        });
        if (sent.status !== "sent") console.error("Entry review email not sent:", sent.error || sent.status);
        return sent.status === "sent" ? "sent" : sent.status === "not-configured" ? "not-configured" : "failed";
      };
      return result;
    },

    async saveHostContact(client, account, body) {
      role(account, "show");
      const { host, db } = await hostSettingsDb(client, account.club_id);
      await setSeq(client, db);
      let row;
      try { row = B.saveHostContact(db, account.club_id, body.kind, body, body.id || undefined); } catch (error) { fail(error.message); }
      await saveHostSetup(client, account.club_id, host, db.showClubs[0]);
      return { id: row.id };
    },

    async verifyJudge(client, account, body) {
      role(account, "show");
      const { host, db } = await hostSettingsDb(client, account.club_id);
      const judge = db.showClubs[0].judges.find((j) => j.id === body.id);
      if (!judge) fail("Judge not found for this host club.");
      try { B.contactEmail(judge.email); } catch (error) { fail(error.message); }
      judge.demoEmailVerified = true;
      await saveHostSetup(client, account.club_id, host, db.showClubs[0]);
      return {};
    },

    async addJudgingDate(client, account, body) {
      role(account, "show");
      const { host, db } = await hostSettingsDb(client, account.club_id);
      await setSeq(client, db);
      try { B.addJudgingDate(db, account.club_id, body); } catch (error) { fail(error.message); }
      await saveHostSetup(client, account.club_id, host, db.showClubs[0]);
      return {};
    },

    async saveHostSettings(client, account, body) {
      role(account, "show");
      const { host, db } = await hostSettingsDb(client, account.club_id);
      const input = { Individual: Number(body.Individual), Youth: Number(body.Youth), Family: Number(body.Family), votingUrl: body.votingUrl,
        entryFee: body.entryFee === undefined || body.entryFee === "" ? undefined : Number(body.entryFee),
        ...(body.payments ? { PayPal: body.payments.PayPal, Venmo: body.payments.Venmo, Zelle: body.payments.Zelle, checkTo: body.payments.checkTo, mail: body.payments.mail } : {}) };
      try { B.saveHostSettings(db, account.club_id, input); } catch (error) { fail(error.message); }
      await saveHostSetup(client, account.club_id, host, db.showClubs[0]);
      return {};
    },

    async saveHostLogo(client, account, body) {
      role(account, "show");
      const logo = typeof body.logo === "string" ? body.logo : "";
      if (logo && (logo.length > 200000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo))) fail("Choose a PNG, JPEG or WebP logo.");
      const { host } = await hostSettingsDb(client, account.club_id);
      const settings = { ...(host.settings || {}) };
      if (logo) settings.logo = logo; else delete settings.logo;
      await client.query("UPDATE rch_clubs SET settings = $2 WHERE id = $1", [account.club_id, JSON.stringify(settings)]);
      return {};
    },
  };

  async function operate(account, name, body) {
    if (!account) fail("Sign in first.");
    if (account.is_admin && !account.club_id) fail("Choose a club first.");
    const handler = Object.hasOwn(OPS, name) ? OPS[name] : null;
    if (!handler) fail("Unknown action.");
    const client = await pool.connect();
    let result;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK]);
      result = await handler(client, account, body);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    if (result && result[AFTER_COMMIT]) {
      let email = "failed";
      try { email = await result[AFTER_COMMIT](); } catch (error) { console.error("Workflow follow-up email not sent:", error.message || error); }
      return { ...result, email };
    }
    return result;
  }

  async function readReportFile(account, id) {
    if (!account || (account.is_admin && !account.club_id)) fail("Sign in to download reports.");
    const { rows: [file] } = await pool.query(
      `SELECT f.filename, f.content_type, f.data, r.host_club_id, r.breed_club_id FROM rch_report_files f
       JOIN rch_sanction_requests r ON r.id = f.request_id WHERE f.id = $1`, [id],
    );
    const allowed = file && ((account.workspace === "breed" && file.breed_club_id === account.club_id) || (account.workspace === "show" && file.host_club_id === account.club_id));
    if (!allowed) fail("Report not found.");
    return file;
  }

  async function completeStripePayment(client, payment, intent) {
    let valid = false;
    if (payment.kind === "membership") {
      const { rows: [application] } = await client.query(
        "SELECT data, payments FROM rch_membership_applications WHERE id = $1 AND club_id = $2 AND member_id = $3 FOR UPDATE",
        [payment.record_id, payment.club_id, payment.member_id],
      );
      const a = application?.data;
      valid = !!a && a.status === "Pending review" && a.payment === "Card" &&
        a.paymentStatus !== "Recorded" && Math.round(a.amount * 100) === payment.amount;
      if (valid) {
        const receipt = { id: await nextId(client, "P"), date: B.today(), kind: "Membership", householdId: a.householdId,
          clubKey: "breed", applicationId: payment.record_id, amount: payment.amount / 100, method: "Stripe (test)",
          ref: intent, note: "Stripe test payment" };
        await client.query("UPDATE rch_membership_applications SET data = $2, payments = payments || $3::jsonb WHERE id = $1",
          [payment.record_id, JSON.stringify({ ...a, paymentStatus: "Recorded", paymentRef: intent }), JSON.stringify([receipt])]);
      }
    } else {
      const { rows: [request] } = await client.query(`${REQUEST_SQL} WHERE r.id = $1 FOR UPDATE OF r`, [payment.record_id]);
      const club = request && await clubRow(client, payment.club_id, "breed");
      valid = !!request && request.breed_club_id === payment.club_id && request.requester_member_id === payment.member_id &&
        request.status === "requested" && !request.paid && request.payment_method === "Card" &&
        Math.round(B.eventTotal(clubObject(club), eventOf(request)) * 100) === payment.amount;
      if (valid) {
        const receipt = { id: await nextId(client, "P"), date: B.today(), kind: "Sanction", eventId: request.id,
          amount: payment.amount / 100, method: "Stripe (test)", ref: intent, note: "Stripe test payment" };
        await client.query("UPDATE rch_sanction_requests SET paid = true, payments = payments || $2::jsonb WHERE id = $1",
          [request.id, JSON.stringify([receipt])]);
        if (club.settings?.autoApprove === true && request.show_date >= B.today()) {
          try { await issueNumbers(client, request, club, true); }
          catch (error) {
            if (!(error instanceof ErrorClass)) throw error;
            await addAlert(client, payment.club_id, "stripe-review", `Stripe test payment received; sanction needs review: ${error.message}`, { requestId: request.id });
          }
        }
      }
    }
    if (!valid) {
      await addAlert(client, payment.club_id, "stripe-review",
        "A Stripe test payment was received after its record changed. Review the payment and refund if needed.",
        { kind: payment.kind, recordId: payment.record_id, paymentIntent: intent });
    }
    return valid;
  }

  async function recordStripeRefund(client, payment, refunded) {
    if (refunded <= payment.refunded) return;
    if (payment.kind === "membership") {
      const { rows: [application] } = await client.query(
        "SELECT data, payments FROM rch_membership_applications WHERE id = $1 FOR UPDATE", [payment.record_id],
      );
      if (application) {
        const data = application.data.paymentRef === payment.payment_intent
          ? { ...application.data, paymentStatus: refunded === payment.amount ? "Refunded" : "Partially refunded" }
          : application.data;
        const payments = application.payments.map((p) => p.ref === payment.payment_intent ? { ...p, refunded: refunded / 100 } : p);
        await client.query("UPDATE rch_membership_applications SET data = $2, payments = $3 WHERE id = $1",
          [payment.record_id, JSON.stringify(data), JSON.stringify(payments)]);
      }
    } else {
      const { rows: [request] } = await client.query("SELECT payments FROM rch_sanction_requests WHERE id = $1 FOR UPDATE", [payment.record_id]);
      if (request) {
        const payments = request.payments.map((p) => p.ref === payment.payment_intent ? { ...p, refunded: refunded / 100 } : p);
        await client.query("UPDATE rch_sanction_requests SET paid = CASE WHEN status = 'requested' THEN false ELSE paid END, payments = $2 WHERE id = $1",
          [payment.record_id, JSON.stringify(payments)]);
      }
    }
    await client.query("UPDATE rch_stripe_payments SET refunded = $2 WHERE id = $1", [payment.id, refunded]);
    await addAlert(client, payment.club_id, "stripe-refund", "A Stripe test payment was refunded. Review the related membership or sanction.",
      { kind: payment.kind, recordId: payment.record_id, refunded: refunded / 100 });
  }

  return { records, operate, readReportFile, completeStripePayment, recordStripeRefund };
}

module.exports = { migrateWorkflow, createWorkflow, nationalClubs, claimNationalClub, importNationalClubs, hostClubList, specialtyClubList, importHostClubs, hostClubSection, cleanPointsTable, sweepsPointsFor };
