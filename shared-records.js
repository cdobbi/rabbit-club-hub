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

module.exports = { migrateSharedRecords };
