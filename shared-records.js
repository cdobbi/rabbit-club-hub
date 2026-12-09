"use strict";

async function migrateSharedRecords(client) {
  await client.query(`
    ALTER TABLE rch_clubs ADD COLUMN IF NOT EXISTS membership_fees jsonb;
    ALTER TABLE rch_clubs ADD COLUMN IF NOT EXISTS rule_sources jsonb;
    CREATE TABLE IF NOT EXISTS rch_members (
      id uuid PRIMARY KEY,
      name text NOT NULL CHECK (length(trim(name)) > 0),
      email text NOT NULL
    );
    ALTER TABLE rch_members ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES rch_accounts(id);
    CREATE UNIQUE INDEX IF NOT EXISTS rch_members_account_id_idx ON rch_members(account_id);
    CREATE TABLE IF NOT EXISTS rch_club_memberships (
      club_id uuid NOT NULL REFERENCES rch_clubs(id),
      member_id uuid NOT NULL REFERENCES rch_members(id),
      PRIMARY KEY (club_id, member_id)
    );
    CREATE INDEX IF NOT EXISTS rch_club_memberships_member_id_idx
      ON rch_club_memberships(member_id);
    CREATE TABLE IF NOT EXISTS rch_shows (
      id uuid PRIMARY KEY,
      host_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      name text NOT NULL CHECK (length(trim(name)) > 0),
      show_date date NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rch_shows_host_date_idx
      ON rch_shows(host_club_id, show_date);
    CREATE TABLE IF NOT EXISTS rch_show_breed_clubs (
      show_id uuid NOT NULL REFERENCES rch_shows(id),
      breed_club_id uuid NOT NULL REFERENCES rch_clubs(id),
      PRIMARY KEY (show_id, breed_club_id)
    );
    CREATE INDEX IF NOT EXISTS rch_show_breed_clubs_breed_id_idx
      ON rch_show_breed_clubs(breed_club_id);
  `);
}

async function readSharedRecords(client, account) {
  const member = account.workspace === "member" && !account.is_admin;
  const administrator = account.is_admin;
  const { rows: clubs } = await client.query(`
    WITH own_clubs AS (
      SELECT id FROM rch_clubs WHERE $1::boolean OR id = $2::uuid
      UNION
      SELECT club_id FROM rch_club_memberships WHERE member_id = $3::uuid
    ), related_clubs AS (
      SELECT id FROM own_clubs
      UNION
      SELECT s.host_club_id FROM rch_shows s
        JOIN rch_show_breed_clubs b ON b.show_id = s.id
        JOIN own_clubs c ON c.id = b.breed_club_id
      UNION
      SELECT b.breed_club_id FROM rch_show_breed_clubs b
        JOIN rch_shows s ON s.id = b.show_id
        JOIN own_clubs c ON c.id = s.host_club_id
    )
    SELECT c.id, c.name, c.workspace, c.membership_fees, c.rule_sources,
           EXISTS (SELECT 1 FROM own_clubs o WHERE o.id = c.id) AS own
    FROM rch_clubs c JOIN related_clubs r ON r.id = c.id
    ORDER BY c.name, c.id
  `, [administrator, account.club_id || null, account.member_id || null]);
  const clubIds = clubs.filter((club) => club.own).map((club) => club.id);
  const { rows: members } = await client.query(`
    SELECT DISTINCT m.id, m.name, m.email
    FROM rch_members m
    LEFT JOIN rch_club_memberships cm ON cm.member_id = m.id
    WHERE $4::boolean OR m.id = $3::uuid OR
          ($2::boolean = false AND cm.club_id = ANY($1::uuid[]))
    ORDER BY m.name, m.id
  `, [clubIds, member, account.member_id || null, administrator]);
  const memberIds = members.map((record) => record.id);
  const { rows: memberships } = await client.query(
    "SELECT club_id, member_id FROM rch_club_memberships WHERE club_id = ANY($1::uuid[]) AND member_id = ANY($2::uuid[]) ORDER BY club_id, member_id",
    [clubIds, memberIds],
  );
  const { rows: shows } = await client.query(`
    SELECT s.id, s.host_club_id, s.name, to_char(s.show_date, 'YYYY-MM-DD') AS show_date,
           COALESCE(array_agg(b.breed_club_id) FILTER (WHERE b.breed_club_id IS NOT NULL), '{}') AS breed_club_ids
    FROM rch_shows s
    LEFT JOIN rch_show_breed_clubs b ON b.show_id = s.id
    WHERE s.host_club_id = ANY($1::uuid[]) OR EXISTS (
      SELECT 1 FROM rch_show_breed_clubs sb WHERE sb.show_id = s.id AND sb.breed_club_id = ANY($1::uuid[])
    )
    GROUP BY s.id
    ORDER BY s.show_date, s.id
  `, [clubIds]);
  return { clubs, members, memberships, shows };
}

module.exports = { migrateSharedRecords, readSharedRecords };
