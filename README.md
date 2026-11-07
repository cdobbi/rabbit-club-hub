# Breed Club Hub (demo)

A demo of a simpler portal for ARBA rabbit **breed clubs**: membership, sanctions, show reports, and audit-ready records. It's themed for the Rhinelander Rabbit Club of America (RRCA). **Member accounts, shows, results, and financial records are fictional.** The separate Breeders page uses factual public listings from [RRCA's directory](https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/), not private membership records. It is a snapshot, not a live feed; contact the club for listing updates.

> A product of **HopNcode** and **Warren Ledger**. © 2026 All rights reserved.

## Run it

No install or build step. Open `index.html` in a browser. Anything you add is saved in that browser's local storage. Use **Reset demo** (top bar or Settings) to restore the seed data.

```
npm test   # record-integrity tests (Node 18+)
```

## What's in it

### One app, three workspaces

The default entry page offers three clearly labeled demo workspaces. A persistent workspace selector lets a person demonstrate more than one role without duplicating the records.

- **ShowClubHub** (forest green): the area all-breed club's secretary chooses their demo club, views its own separate fictional member roster, publishes shows with ARBA-assigned numbers, sees the breed club's issued numbers, and records report handoffs.
- **BreedClubHub** (rust): the breed-club secretary manages that club's memberships, confirms payments, issues prefixed sanctions, reviews report handoffs and processes demo report status.
- **MemberClubHub** (navy-purple): members/exhibitors find account details, renew, request breed sanctions and view public shows/results.

ShowClubHub publishes to the **same directory used by the sanction search**. Once the breed secretary confirms payment and approves, issued numbers are visible on the same event in ShowClubHub. ARBA numbers are not issued here, and previously issued breed numbers are never rewritten.

The report button is available only for a completed show with a paid, issued breed sanction. It records a simulated handoff to this demo's single connected breed club (RRCA). Only filename/size and handoff metadata are stored; no file contents are uploaded, stored or emailed. BreedClubHub sees the handoff for review; it is not automatically marked processed and points are not calculated. Handed-off reports no longer get simulated overdue reminders. Handoffs, separate show-club rosters and published catalogs are included in JSON backup/restore; handoff metadata is also in show CSV exports.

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
- **Join / Renew**: one page, with people, contact details, fee and payment preference together. Applications are saved locally for demo review, included in JSON backups, and linked from admin Quick actions. They do not activate membership, send email or collect payment. Use fictional data only.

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
tests/              node:test suite
```

## License

Proprietary. See [LICENSE](LICENSE).
