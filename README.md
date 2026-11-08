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

Use **Reset demo** (top bar or Settings) only when you intend to replace demo member/show/payment records with the fictional seed. Imported public breeders and manually entered secretary inquiries/minutes are preserved. When secretary records exist, their club settings and area-club rosters are retained too so their club references remain valid.

Reset is disabled if any rabbit show registrations exist, including withdrawn ones, to protect their linked records.

```
npm test   # record-integrity tests (Node 18+)
```

## Screenshot presentation

Open [the browser slideshow](presentation/index.html) directly, or visit `http://127.0.0.1:4173/presentation/` while the local service is running. The welcome page also links to it. Use Back/Next, left/right arrows or the page selector; Home/End jump to the first/last slide. Screenshots can be opened full-size, and fullscreen is available where supported.

The 32-slide presentation covers the visible demo pages plus the email chooser, grouped by workspace, with sign-in immediately before each workspace. It is a dated screenshot snapshot, not a live app or clickable workflow. Captures use the isolated populated sample mode, including fictional applications, rabbit registrations, breeder cards and prefilled form examples. Actual public breeder contact data and the ignored local JSON database are not included. Minutes and inquiries are not shown. Related captions identify unfinished features rather than claiming production functionality.

### Sign-in and populated sample mode

Each workspace card and workspace-switch link opens its own themed sign-in preview. Use **Continue to demo**, not a password. Protected demo views require that workspace's in-memory demo session; Sign out clears it. This is a navigation preview, **not authentication or backend authorization**. Public club information and joining remain accessible.

Open `http://127.0.0.1:4173/?sample=1#welcome` or use **Sample demo** on the compact welcome page. Sample mode uses a separate browser key (`bch-sample-v2`) and never loads or saves `/api/data`; the working JSON file and imported breeders remain untouched. New forms are populated only in sample mode. Fictional breeder cards are presentation examples, not imported directory records. On the local service, remove `?sample=1` from the URL to return to working-data mode. Clearing this sample key starts a fresh sample preview without changing working records.

On GitHub Pages or another non-local HTTP(S) host, the app automatically opens the fictional sample demo without a data service. Changes are saved only in the visitor's browser, are not shared with other visitors, and may be lost if browser storage is cleared. This public preview is not secure authentication and must not be used for real private member information. The local JSON service continues to run only on the local computer.

The entry page uses versioned URLs for its hosted-preview scripts to avoid reusing older cached scripts after this update. GitHub Pages may temporarily cache the entry page itself; if an older page persists after deployment, refresh it with Ctrl+F5 or allow the cache to expire.

The presentation uses relative local assets with no API, external fonts, tracking or login dependency. Keep the complete `presentation/` folder together. It can be hosted as static files, including under a GitHub Pages project path. A GitHub repository URL alone does not run the slideshow: Pages or other website hosting must first be configured. Nothing has been committed, pushed or published as part of creating it.

## Local data file before SQL

The local service automatically saves the complete editable database to **`private-data/club-data.json`** inside the program folder. It contains versioned JSON records for public breeders, breed-club households/people, area-club member rosters, payments, shows, the shared show catalog, issued sanctions, report handoff metadata, applications, sample standings, member results/rabbits, club business, held reports, exhibitor matches and audit history. Record IDs and links are retained for an eventual SQL migration; SQL is not connected yet. Fictional fallback templates remain in the seed module; active records, including imported public breeders, are read from the JSON database rather than hardcoded into views.

### Actual data versus seed data

The 32 publicly listed RRCA breeders were imported from [the RRCA directory](https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/) on November 7, 2026, including published phone numbers where provided. Each record has an ID, `origin: "actual-public"`, source URL and import date. These records live only in the ignored local JSON database and its backups, **not in tracked source code**. Fictional breeders are never accepted as actual-public database records. A fresh checkout in working-data mode therefore shows an empty directory until you restore/import the actual listings; sample mode separately shows explicitly fictional cards.

The top bar distinguishes actual public breeders from demo records elsewhere. Breeder publication is not proof of paid/current membership, and listings are not automatically turned into member accounts. Real member spreadsheets, actual show reports, payments and approved points rules are still missing, so those areas keep fictional seed records. Restore and JSON export preserve imported breeders; Reset demo preserves them as well. Explicitly replacing the entire database from a backup can replace the directory, so review that backup first.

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

### Exhibitor registration at participating area clubs

MemberClubHub's **Enter a show** page has a compact list searchable by club, city, state or show name. **My shows** in the account links directly to this page without enlarging the dashboard. Only current/future events explicitly opened for entries by their area club appear. ShowClubHub's **Show operations** cards open/close entries, and **Exhibitor entries** shows that club's review queue. Newly published shows start closed. Fresh fictional seed data includes three example participating clubs; legacy files do not silently opt in. These examples are not claims of actual club partnerships.

Exhibitors select a person from the demo household, a contact email and one or more rabbits (ear/tattoo, breed, variety, sex and class per the show catalog), selecting the individual Open/Youth/specialty shows for each rabbit. Youth shows require a Youth exhibitor. Duplicate rabbit/show entries for an exhibitor are rejected while the earlier registration is active. Neither breed-club membership nor an area-club membership is automatically created or required by this demo.

Submission saves **Pending review** to `registrations` in the local JSON database. The area secretary records **Reviewed (demo)** or **Needs correction** with a note; the member sees the same status. Reviewed does not mean accepted into a real show. Exhibitors can withdraw; a correction is made by withdrawing and submitting a replacement while entries remain open. Closing entries blocks new submissions without deleting existing registrations or preventing review.

This is distinct from buying/requesting a breed sanction. No payments, automatic emails, official breed/class eligibility validation, entry deadlines or real-show acceptance are implemented. Use fictional data until permissions and each club's rules are configured. Local JSON backup/restore and Records & Audit CSV exports include registrations and their rabbit/show selections. Demo reset is blocked while registrations exist to protect their linked household/catalog records; use a separate demo data file rather than erasing entries.

**Deferred phase: full show management.** Paid entries, check-in, official class rules, judging, results and show finances remain future work. Local entry submission/review is not a complete show-management engine.

### Umbrella-name check

Checked November 7, 2026: **Club Hub / ClubHub is already used**, including [Club Hub's school-management web/mobile platform](https://clubhub.co/product). Exact-name web searches did not establish existing use of **RabbitClubHub / Rabbit Club Hub**, but lack of a search match is not domain availability or trademark clearance. No name change or domain purchase has been made; current workspace names remain provisional.

### Service pricing

One **Service pricing** page is linked from every workspace. The approved introductory proposal is:

| Service | Proposed app fee | Who pays |
|---|---|---|
| ShowClubHub | Sign up now: $49 per hosted event for 3 years, then $110 per hosted event | Area show club |
| BreedClubHub | Sign up now: 12.5% of paid membership dues and sanction fees processed for 1 year, then 20% | Breed club |
| MemberClubHub | Free | No member app-service fee |

Production is planned in about six months. Introductory periods begin at production launch, not during this preview. All amounts are USD. Club dues, sanction charges and show entry fees are separate; the app adds no member subscription. Free sanctions and unpaid applications have no processing fee. A paid three-year membership uses the dues actually paid, not three times the one-year fee. Pricing is descriptive only: there is no service sign-up, billing, fund deduction, payment link, payout or refund system in this demo. Full ShowClubHub entry/judging/report-generation scope remains deferred.

Pricing copy is customer-facing, without conversational comparisons, wage estimates or development-process notes. Service pricing does not change the club's published dues, reprice historical payments or redirect secretary compensation.

### Email links

Clicking an email link anywhere in the app opens a keyboard-accessible chooser for **Gmail**, **Outlook personal (Outlook.com/Hotmail)**, **Outlook work/school (Microsoft 365)**, or the operating system's default mail app. Web-provider choices open a new tab with a draft carrying the recipient and any supplied CC/BCC, subject and body; Cancel/Escape closes the chooser without opening a provider. Account sign-in and a configured default-mail handler may be required.

Provider compose links are not email delivery APIs. Nothing is sent automatically; the user reviews and sends from their own account. Demo `.example.com` contacts are fictional and are not deliverable. Actual public breeder contacts remain in the ignored JSON file, not source code. Provider login/account policies may affect opening drafts. No Gmail/Outlook credentials or access tokens are stored by this app.

### Scope clarified by the supplied club-duty excerpts

The supplied Beehive State RBA excerpts describe club officers and directors, not a complete show-entry secretary contract. They distinguish:

- Club secretary: membership applications, club-email inquiries, meeting minutes and sharing minutes with members.
- Treasurer: funds, banking, detailed financial records, budget and tax-report preparation; officers conduct an annual audit.
- Directors: approved-budget responsibilities, correspondence and reports; awards/auction/raffle records and funds handoff, social media, equipment inventory/rentals/logistics, concessions, fundraising and venue bids.

These inform role boundaries rather than assigning every job to a secretary. They are one club's excerpts, not verified RRCA bylaws or a universal ARBA job description; clipped sections have not been inferred. The app does not conduct meetings, hold funds, replace an audit, move equipment, run concessions or satisfy licensing obligations. The excerpts contain no visible compensation schedule and do not verify the reported show-secretary wage.

**Minutes and inquiries are hidden for now**, including the separate secretary desk, member minutes page and CSV tabs. Old desk/minutes URLs display an unavailable page instead of exposing records. No replacement desk has been added.

Existing `clubOffice.inquiries` and `clubOffice.minutes` records, workspace/club IDs and publication flags are preserved in the local JSON file and full backup/restore. Reset continues preserving them and their referenced settings/rosters. Hiding UI does not delete data or modify previously shared records. Nothing reads or synchronizes Gmail or Google documents.

### ShowPro research and the eventual outcome

Checked November 7, 2026. [ShowPro's publisher](https://www.showprogram.com/) identifies ShowPro III as rabbit-show secretary software and links to [the published product description](https://www.kwcages.com/showpro-rabbit-show-program.html). The description documents:

- Pre-entry, day-of-show and cooped-show support.
- Manual payment posting, with services such as PayPal/Venmo/Zelle used outside the program.
- Automated email confirmations, exhibitor/show reports, breed-club reports and digital E-Legs.
- Show catalog creation, importing from the previous show, and maintaining breeds/varieties, judges and sanctions.
- Windows/Mac operation under separately purchased FileMaker. Online entry, conventions and larger shows are separately contracted capabilities.

These are verified advertised capabilities, not a hands-on review of an installed ShowPro system. The public sources inspected do not document an API or sufficient report/export schemas to implement a verified integration. We have not imported ShowPro data or copied its code, screens or proprietary forms.

**Our eventual answered question:** For this show, who entered, what won, which breed sanctions were paid/issued, which exhibitors and breed clubs received the appropriate report, and what is still unresolved?

| Stage | Shared data / outcome | Current scope |
|---|---|---|
| Show setup | Event, individual shows, ARBA numbers, breed sanctions, payment confirmation | Working demo |
| Entries and check-in | Exhibitor, animals/classes, entry fees, payment status; reuse information instead of typing it again | Deferred |
| Judging/results | Class and exhibitor counts, placings, ear numbers, awards; one canonical result record | Deferred |
| Reports | Generate exhibitor and breed-specific club outputs from the same results; recipients derive from issued sanctions | Metadata-only handoff demo; real generation/delivery deferred |
| Breed review | Receipt versus processing, membership matching and approved club point rules | Review status demo; actual import/calculation deferred |

ShowClubHub's **Show workflow** page exposes this plan without presenting future features as working. The simplest next step is to examine an authorized, redacted ShowPro exhibitor report and breed-club report, establish the exact output fields and ARBA reporting requirements, then build an original import/review workflow around those outcomes. Keep the existing show software in use until output reconciliation passes. Do not assume ShowPro awards, ARBA display points and RRCA sweepstakes use identical formulas.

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
js/email.js         shared Gmail/Outlook/default-mail draft chooser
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
