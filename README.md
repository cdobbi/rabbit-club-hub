# Breed Club Hub (demo)

A demo of a simpler portal for ARBA rabbit **breed clubs**: membership, sanctions, show reports, and audit-ready records. It's themed for the Rhinelander Rabbit Club of America (RRCA). **Every person, address, and record in it is fictional.**

> A product of **HopNcode** and **Warren Ledger**. © 2026 All rights reserved.

## Run it

No install or build step. Open `index.html` in a browser. Anything you add is saved in that browser's local storage. Use **Reset demo** (top bar or Settings) to restore the seed data.

```
npm test   # record-integrity tests (Node 18+)
```

## What's in it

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
- Home, standings, upcoming shows, and report status.
- **Request a sanction**: 5 steps with hover explanations; fits on one screen.
- **Member account**: membership, points, shows, rabbits, household, and club business.
- **Join**: a 3-step flow.

## How sanctions work here

1. An exhibitor (or anyone) asks the breed club to sanction its breed at an area club's show, and lists each show with the ARBA sanction number the area club received.
2. They pay the breed club (Open $12; Youth $4, or free with an Open sanction the same day).
3. The secretary confirms payment and approves. Each breed-club number is the club prefix plus the ARBA number (e.g. `RH` + `ZOA0601` = `RHZOA0601`).
4. The show secretary is emailed the numbers.
5. After the show, the area club's show secretary sends the show report (results) within 30 days. A report that arrives before its sanction is on file is held until the sanction is entered. Late show secretaries get reminders automatically (30 days after the show, then every 30 days), and admins can send one any time or remind every overdue secretary at once. Each reminder is logged on the show and in the audit log.

## How points work

The show report from the area club lists **results**: each class, how many were shown and by how many exhibitors, the placings with ear numbers, and the Best of Variety, Best of Breed and Best Opposite winners. It does **not** carry the breed club's sweepstakes points. The breed club's pointskeeper (the RRCA constitution allows the Secretary/Treasurer or a Sweepstakes Chairman to do it) figures them from that report using the club's own rules, which the Board sets. Quality points and herdsman are figured the same way from the BOB/BOS wins.

The standings in this demo are sample numbers. A real version would need RRCA's written sweepstakes rules to calculate them.

## Project layout

```
index.html          page shell, demo bar and watermark
css/styles.css      styles, including the watermark
js/data.js          fictional seed data and shared fee/sanction rules
js/integrity.js     records checks (shared with the tests)
js/core.js          state, helpers, routing
js/admin.js         admin pages
js/records.js       Records & Audit, CSV/JSON export and restore
js/public.js        public and member pages
tests/              node:test suite
```

## License

Proprietary. See [LICENSE](LICENSE).
