# Breed Club Hub (demo)

A demo of a simpler portal for ARBA rabbit **breed clubs**: membership, sanctions, show reports, and audit-ready records. It's themed for the Rhinelander Rabbit Club of America (RRCA). **Member accounts, shows, results, and financial records are fictional.** The separate Breeders page uses factual public listings from [RRCA's directory](https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/), not private membership records. It is a snapshot, not a live feed; contact the club for listing updates.

> A product of **HopNcode** and **Warren Ledger**. © 2026 All rights reserved.

## Run it

No install or build step. For the local JSON-file version:

```
npm start
```

Open `http://127.0.0.1:4173/`. The entry screen offers ShowClubHub, BreedClubHub and MemberClubHub. The top bar shows when data is saving, saved or not saved.

Opening `index.html` directly still works for a browser-only preview, but **that mode does not write the JSON file**. The old session-folder prototype is a separate, unchanged preview—not this repository app.

Use **Reset demo** (top bar or Settings) only when you intend to replace the current data with the fictional seed.

```
npm test   # record-integrity tests (Node 18+)
```

## Local data file before SQL

The local service automatically saves the complete editable database to **`private-data/club-data.json`** inside the program folder. It contains versioned JSON records for breed-club households/people, area-club member rosters, payments, shows, the shared show catalog, issued sanctions, report handoff metadata, applications, sample standings, held reports, exhibitor matches and audit history. Record IDs and links are retained for an eventual SQL migration; SQL is not connected yet. Fixed illustrative member-results and public breeder-reference content remain bundled seed/reference resources.

- `private-data/` is ignored by Git, including the primary file, previous-save `.bak` and temporary write file. **Never force-add private data to Git.** Ignoring files is not encryption or authentication.
- Writes use a temporary file, disk flush and replacement; the previous complete file is retained as `club-data.json.bak`. Make separate backups outside the repository too.
- A stale save from another browser window or an externally changed file is rejected, not silently overwritten. Download the unsaved copy before reloading. Save errors remain visible with retry/download controls.
- Missing files initialize with fictional demo data. An existing invalid file stops startup; it is never replaced with seed data as a fallback.
- The service binds only to `127.0.0.1`, rejects cross-origin writes and never serves the private data directory as static files. It is for local testing, not shared hosting.
- JSON **Full backup / Restore** in Records & Audit includes the same database. Restore replaces the current data after confirmation and is auto-saved in file mode. Browser-only changes from the previous preview are not silently imported; export its full backup and restore it here if needed.
- Report handoffs currently store metadata only—not attached report contents. Emails, actual points calculation, secure login and club-level authorization remain unimplemented.

**Do not use real private member records for the parallel multi-user trial yet.** The file is plain text, browser workspaces are not access controls, and local operating-system permissions determine who can read it. Production authorization, privacy safeguards and a reviewed migration/import process are needed first. No real member spreadsheet has been imported.

## What's in it

### One app, three workspaces

The default entry page offers three clearly labeled demo workspaces. A persistent workspace selector lets a person demonstrate more than one role without duplicating the records.

- **ShowClubHub** (forest green): the area all-breed club's secretary chooses their demo club, views its own separate fictional member roster, publishes shows with ARBA-assigned numbers, sees the breed club's issued numbers, and records report handoffs.
- **BreedClubHub** (rust): the breed-club secretary manages that club's memberships, confirms payments, issues prefixed sanctions, reviews report handoffs and processes demo report status.
- **MemberClubHub** (navy-purple): members/exhibitors find account details, renew, request breed sanctions and view public shows/results.

ShowClubHub publishes to the **same directory used by the sanction search**. Once the breed secretary confirms payment and approves, issued numbers are visible on the same event in ShowClubHub. ARBA numbers are not issued here, and previously issued breed numbers are never rewritten.

The report button is available only for a completed show with a paid, issued breed sanction. It records a simulated handoff to this demo's single connected breed club (RRCA). Only filename/size and handoff metadata are stored; no file contents are uploaded, stored or emailed. BreedClubHub sees the handoff for review; it is not automatically marked processed and points are not calculated. Handed-off reports no longer get simulated overdue reminders. Handoffs, separate show-club rosters and published catalogs are included in the local JSON data file and backup/restore; handoff metadata is also in show CSV exports.

This is **not authentication or club-level authorization**. Demo club switching does not prove an ARBA charter or grant real access. All private membership data must stay out of the demo. Show-club roster import/editing, multiple connected breed clubs and real report delivery remain future backend work. The workspace names are provisional: an initial public web search did not establish availability, and domain/trademark clearance is still needed.

**Deferred phase: full show management.** Revisit exhibitor entries, classes, judging, results and show finances later. The current scope is the shared sanction/report handoff and clear club/member entry points, not a new show-management engine.

**Admin**
- **Dashboard**: a to-do list (held show reports, paid requests to approve, overdue reports, exhibitors to match, renewals) and a records-check summary.
- **Members**: one row per membership (households and partnerships together), renewals with payments, deactivate or reactivate.
- **Shows & Sanctions**: reports waiting, upcoming, processed, and every sanction number issued.
- **Requests**: portal and mailed-in requests; record the payment, then approve and email the show secretary.
- **Enter a sanction by hand**: for requests that arrived by mail, email, phone, or at a show. Validates ARBA numbers, blocks duplicates, records the check or PayPal payment, and can release a held show report.
- **Records & Audit**: every stored record (memberships, people, payments, shows, sanctions, held reports, exhibitors, audit log), searchable, with:
  - 11 automatic **records checks**: unique sanction numbers, prefix + ARBA format, fees reconcile with payments, every payment linked to a member or show, and more
  - **CSV downloads** per record set or all at once, plus the check results
  - **Full JSON backup** and restore
  - a print-friendly view
- **Settings**: sanction prefix and fees, plans, and demo reset.

**Public & members**
- Compact home, spreadsheet-style sample standings, upcoming show tiles, and report status.
- **Breeders**: searchable, compact tiles, only on the dedicated directory page.
- Plain navigation links; smaller screens use a keyboard-accessible Menu disclosure. The RRCA logo opens the official club website.
- **Request a sanction**: 5 steps with hover explanations; compact two-column layout on desktop. Smaller screens scroll naturally rather than clipping fields.
- **Member account** and **Admin dashboard**: compact cards and tables for first-screen essentials.
- **Join / Renew**: one page, with people, contact details, fee and payment preference together. Applications are saved locally for demo review, included in the data file/JSON backups, and linked from admin Quick actions. They do not activate membership, send email or collect payment. Use fictional data only.

## Membership pricing

Public Join/Renew, admin Add member, admin Renew, and Settings share the published [RRCA fee schedule](https://rhinelanderrabbits.com/join-the-rrca/) checked November 7, 2026. All amounts are USD. Only 1-year and 3-year terms are offered; the 3-year rate is not three times the annual fee.

| Plan | Domestic 1 yr new / renew | Domestic 3 yr new / renew | Foreign 1 yr new / renew | Foreign 3 yr new / renew |
|---|---|---|---|---|
| Individual | $15 / $10 | $30 / $25 | $25 / $20 | $55 / $50 |
| Youth | $11 / $6 | $20 / $15 | $20 / $15 | $45 / $40 |
| Husband/Wife | $20 / $15 | $45 / $40 | $30 / $25 | $75 / $70 |
| Family | $30 / $25 | $75 / $70 | $40 / $35 | $95 / $90 |

Husband/Wife covers two adults in the same household. Family covers two adults and up to three children. Existing historical demo payments and legacy Life/Complimentary/Partnership records are preserved. A legacy Partnership renewal requires an explicit choice of an eligible published plan; unsupported plans never silently receive a zero fee.

## How sanctions work here

1. An exhibitor (or anyone) asks the breed club to sanction its breed at an area club's show, and lists each show with the ARBA sanction number the area club received.
2. They pay the breed club (Open $12; Youth $4, or free with an Open sanction the same day).
3. The secretary confirms payment and approves. Each breed-club number is the club prefix plus the ARBA number (e.g. `RH` + `ZOA0601` = `RHZOA0601`).
4. The show secretary is emailed the numbers.
5. After the show, the area club's show secretary sends the show report (results) within 30 days. A report that arrives before its sanction is on file is held until the sanction is entered. Admins can simulate a reminder individually or for every overdue secretary at once. Each reminder is logged on the show and in the audit log. Actual email delivery and scheduled reminders are not implemented.

## How points work

The show report from the area club lists **results**: each class, how many were shown and by how many exhibitors, the placings with ear numbers, and the Best of Variety, Best of Breed and Best Opposite winners. It does **not** carry the breed club's sweepstakes points. The breed club's pointskeeper (the RRCA constitution allows the Secretary/Treasurer or a Sweepstakes Chairman to do it) figures them from that report using the club's own rules, which the Board sets. Quality points and herdsman are figured the same way from the BOB/BOS wins.

The standings in this demo are sample numbers. A real version would need RRCA's written sweepstakes rules to calculate them.

## Project layout

```
index.html          page shell and demo bar
css/styles.css      styles
js/data.js          fictional seed data and shared fee/sanction rules
js/integrity.js     records checks (shared with the tests)
js/core.js          state, helpers, routing
js/admin.js         admin pages
js/records.js       Records & Audit, CSV/JSON export and restore
js/public.js        public and member pages
js/workspaces.js    entry page and show-club workspace
js/storage.js       file-mode auto-save and visible errors
server.js           loopback-only local JSON-file service
private-data/       ignored local data (created on first start)
tests/              node:test suite
```

## License

Proprietary. See [LICENSE](LICENSE).
