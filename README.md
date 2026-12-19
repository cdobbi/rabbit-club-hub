# Rabbit Club Hub

Rabbit Club Hub connects host clubs, breed clubs, and their members and exhibitors around memberships, shows, sanctions, reports, and points. The separate sample mode uses fictional records.

> A product of **HopNcode** and **Warren Ledger**. © 2026 All rights reserved.

## Hubs and shared workflow

- **HostClubHub** is for the host club's secretary and other authorized club managers. They manage their own club's members and contacts, publish shows and ARBA numbers, review entries, enter show results, and send reports to breed clubs and exhibitors.
- **BreedClubHub** is for a breed club's board and secretaries managing their own club. They manage its members, dues, sanctions, reports, and points. Its **Host clubs** cards help them choose an area club when entering a sanction. The breed club is not looking for membership in another breed club; its relationship with ARBA is a charter.
- **MemberClubHub** is for members and exhibitors. They manage their account and rabbits, find clubs and shows, apply or renew, enter shows, request breed sanctions, and see their results and points.
- **Administration** is separate from the breed-club workspace and manages accounts and activity.

The shared workflow is: a host publishes a show; a member requests a breed sanction; the breed club records payment and approves the request, or uses its configured automatic approval; the host enters results or uploads a report after the show; and the breed club and exhibitor can view the relevant records. ARBA numbers are supplied by the host, not issued by this app.

In PostgreSQL mode, the existing report-upload action stores the file without extracting results. The Secretary desk has a separate local photo-OCR and confirmation workflow described below. Host-entered results are stored separately. If a manually submitted result is identical to one already saved for that show (or to another row in the same submission) — same show, exhibitor, ear, variety, award and counts — nothing is saved until the host confirms those rows are not duplicates; different awards for the same rabbit are not flagged. After sending, the host is told how many results were held for the breed club's points review (for example, an ineligible membership or a duplicate points row); when no points table is configured, no points are posted automatically. A breed club can configure a sweepstakes points table for eligible results to be posted automatically; other points can be entered by the breed club. Card payments are simulated by default; the optional Stripe sandbox is limited to test accounts and test clubs. Workflow emails open in the user's email app; account-verification, host entry-review and confirmed control-sheet result emails are sent by the server when SMTP is configured.

The descriptions below include historical local and sample-mode behavior. Those sections do not all describe the current PostgreSQL workflow.

## PostgreSQL accounts

Set `DATABASE_URL` to use the PostgreSQL account service with the local server. Startup creates the account tables; they can also be created with `npm run db:migrate`. Keep the connection URL private. The sign-in and account-creation forms use PostgreSQL in this mode; the administrator can view and manage accounts and generate one-time password-reset links.
Every new account must verify its email before signing in. Passwords must contain at least 8 characters. The same email can have separate accounts in the three hubs; only one hub is signed in at a time in a browser. Exhibitors use MemberClubHub without joining the host club. Host and breed club signups do not require an access code; select a club from the searchable list or enter an unlisted club. The first verified account for a host club, and a breed club account whose email matches the club's ARBA directory contact email, are approved automatically and become the club's secretary. Other breed club accounts, and any later account for a club, wait for the secretary, president or administrator to approve them under **Club access**. The administrator, secretary or president can assign, swap or clear the secretary and president at any time; the secretary or president can also remove users, and the administrator can approve a club's first account. All approved users share the same club workspace. Existing club accounts retain their access, and the administrator can designate their first officers. A user can request access to and switch between multiple clubs in the same hub from **Club access**. Configure email delivery before enabling account creation.

### Verification email configuration

Render account creation requires `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. Set `SMTP_HOST=smtp.gmail.com` and `SMTP_PORT=587` for Gmail. `SMTP_USER` is the full Gmail address, `SMTP_PASS` is a Google app password rather than the account password, and `SMTP_FROM` is the address shown as the sender. Create the app password only through the Google account's 2-Step Verification settings. Keep every value in Render Environment variables; do not add credentials to the repository or email them in a chat.

Only `hopncode@gmail.com` is authorized for administrator access. The private Administration page lists accounts and email-verification status, and supports locking/unlocking, reversible archiving, and one-time password-reset links. Its Activity tab shows sign-in history, current session state, and active-time totals; active time counts only while the app is visible and the user has interacted within the last five minutes. Activity history is retained indefinitely and can only be viewed by the authorized administrator. Tracking starts with this feature; earlier active time cannot be reconstructed. Archived accounts and their records are preserved until restored; there is no automatic deletion. For local first-administrator setup, set `ADMIN_BOOTSTRAP_EMAIL=hopncode@gmail.com` before starting the server. The administration link is at the top-right of the header; the administrator can create their account there. Setup accepts local connections only and is disabled once the authorized administrator exists. Existing administrator privileges for other email addresses are revoked during account-service migration. Alternatively, an existing account at the authorized email can be promoted with `npm run db:first-admin -- hopncode@gmail.com <workspace>`, using `member`, `show`, or `breed` for the workspace. The national breed clubs (names, contacts, fees and logo links from ARBA's National Specialty Clubs page) load from `private-data/national-clubs.json`, which git ignores, with `npm run db:import-national-clubs`; running it again updates the same clubs. The area clubs from ARBA's Club Search list load the same way from `private-data/host-clubs.json` (club name, city, state and charter type only) with `npm run db:import-host-clubs`; rabbit State Specialty clubs are listed with the breed clubs, while local rabbit clubs are listed with host clubs.

PostgreSQL also stores shared club, member, membership, show, sanction request, show result and points records, with membership fees stored per club. In PostgreSQL account mode, host, breed and member accounts read and save those records through the server (`workflow.js`), and each account sees only what its role allows. Other screens still use local-only records that are not saved. Outside a club workspace, administrators use the local JSON records.

From Administration's **Club access**, the administrator can open an existing host or breed club workspace and edit that club's shared records. Selecting another club replaces the active club; the Administration link returns to the administrator screen. Directory entries without a workspace are not created by this feature. MemberClubHub accounts remain separate.

National club cards use their stored logo links, with verified club-site links for American Chinchilla and Champagne d'Argent when no logo is stored.
In a breed-club workspace, the header logo links to that club's directory website when one is available; otherwise it is not a link.

Failed activity updates show an error and retry on the regular activity timer or when the browser reconnects.

In MemberClubHub, **Clubs** opens with breed clubs selected, except when choosing a host club for a renewal. Participating clubs offer an in-house application; other clubs link to their website or contact information when available. The Texas Californian Rabbit Specialty Club card links to its official membership page. Some contact emails come from the [Texas Rabbit Breeders Association](https://www.trba.net/clubs), [Ohio State Netherland Dwarf Rabbit Club](https://osndrc.weebly.com/), and [American Satin Rabbit Breeders Association](https://asrba.org/affiliated-clubs/); published contacts can change. Hover, focus or tap a card to see its available details.

Only Rhinelander Rabbit Club of America applications require acknowledgement of the RRCA rules and Code of Conduct.

Member account pages refresh club records when opened or when returning to the tab. Pages with in-progress edits wait until the next navigation to refresh.

Records marked `is_test` (clubs, breed club cards and accounts) are a permanent set for testing. Real accounts and the public sign-up list never see them, test accounts see only test records, and the app never deletes them.

## Hosting on Render

Create a Render Web Service for this repository (build command `npm install`, start command `npm start`) and a Render PostgreSQL database. Set `DATABASE_URL` to the database's internal connection URL in the service's environment variables; never put it in the code. The server then listens on all interfaces on Render's `PORT`, accepts the service's `RENDER_EXTERNAL_HOSTNAME`, and marks session cookies `Secure`. For a custom domain, list it in `ALLOWED_HOSTS` (comma separated). `DATA_DIR` can point the administrator's local JSON file at a Render disk; without one, that file is replaced on each deploy. First-administrator setup is local-only, so on Render promote the existing account at the authorized email with `npm run db:first-admin -- hopncode@gmail.com <workspace>`. The server limits repeated failed sign-ins for the same email.

## Stripe sandbox

The Stripe integration is test-only. It supports breed-club membership dues and sanction fees, not host-club payments or PayPal. It does not enable live payments or set a production launch date. It accepts only Stripe test keys and rejects live events; only accounts and breed clubs marked `is_test` can use it.

Use a separate test PostgreSQL database and keep credentials out of the repository. Set `STRIPE_SANDBOX_ENABLED=true`, `STRIPE_SECRET_KEY` to the Rabbit Club Hub sandbox's test secret or restricted key, and `STRIPE_WEBHOOK_SECRET` to the corresponding webhook signing secret. Configure Stripe Connect and a connected-account webhook at `/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.expired`, and `charge.refunded`. For local testing, Stripe CLI can forward connected-account events with `stripe listen --forward-connect-to localhost:4173/api/stripe/webhook`; use the signing secret displayed by that command in the server environment.

A test breed club connects a Standard Stripe account from Settings. The club must finish onboarding and be responsible for Stripe processing fees before its test members can pay. Checkout charges the connected account directly without deducting a platform fee. The application records payment only after a signed Stripe confirmation; repeat events do not add another receipt. Refunds are initiated in Stripe's dashboard. A connected-account refund event returns any remaining proportional fee for older payments that had a platform fee and alerts the club to review the related record. A partially refunded payment must be reconciled before another payment can be made. Webhook delivery and failed events must be monitored in Stripe.

Production launch pricing and live payments require a separate implementation and review; no live Stripe key should be used with this sandbox.

## Run it

No install or build step. For the local JSON-file version:

```
npm start
```

Open `http://127.0.0.1:4173/`. The entry screen offers HostClubHub, BreedClubHub and MemberClubHub. Save errors are displayed when they occur. Direct sample-mode entry links are `/?sample=1#signin/show`, `/?sample=1#signin/breed`, and `/?sample=1#signin/member` on the same host.

For the local intro without PostgreSQL, floating club cards use names, locations and logos from `national-clubs.json` and `host-clubs.json` in the data directory. Both imported lists must be present.

Opening `index.html` directly still works for a browser-only preview, but **that mode does not write the JSON file**. The old session-folder prototype is a separate, unchanged preview—not this repository app.

Use **Reset data** (BreedClubHub Settings) only when you intend to replace demo member/show/payment records with the fictional seed. Imported public breeders and manually entered secretary inquiries/minutes are preserved. When secretary records exist, their club settings and area-club rosters are retained too so their club references remain valid.

Reset is disabled if any rabbit show registrations exist (including withdrawn ones), or club applications, points, receipts or host-duty records exist, to protect their linked records.

```
npm test   # record-integrity tests (Node 18+)
```

## Screenshot presentation

Open a workspace-specific slideshow: [HostClubHub](presentation/index.html?workspace=show), [BreedClubHub](presentation/index.html?workspace=breed), or [MemberClubHub](presentation/index.html?workspace=member). The welcome page links to each one. The [complete slideshow](presentation/index.html) is still available. Use Back/Next, left/right arrows or the page selector; Home/End jump to the first/last slide. The information button opens each slide's explanation. Screenshots can be opened full-size, and fullscreen is available where supported.

The complete 35-slide presentation covers the demo workspaces, including recipient matching, renewals, payment and application review, sanctions, points and membership email drafts. Each workspace slideshow selects its own slides from the same collection. It is a dated screenshot snapshot, not a live app or clickable workflow. Captures use fictional sample data, including applications, rabbit registrations, breeder cards and prefilled form examples. Actual public breeder contact data and the ignored local JSON database are not included. Minutes and inquiries are not shown. Information dialogs identify unfinished features rather than claiming production functionality.

### Sign-in and populated sample mode

Each workspace card opens its own themed mock sign-in. In sample mode an example password is prefilled; select **Continue**, then continue through the simulated verification step. HostClubHub lists two fictional email addresses, one for Great Lakes Rabbit & Cavy Club and one for Golden Bear Rabbit Fanciers; use either to view that club. Sign out to try the other account. Both seed clubs have a past, paid, issued sanction whose first show row offers a simulated report handoff until it is handed off or marked processed. Use **Choose a workspace** to return to the landing page and select another workspace. The password is not stored or authenticated. Protected demo views require an in-memory demo session; Sign out clears it. This is a navigation preview, **not authentication or backend authorization**: all data is still shared and accessible locally. Public club information and joining remain accessible.

Sign-in and judge email verification are simulations: no verification email is sent, and the demo cannot establish email ownership. Judge verification must be simulated again if the email address changes. Newly entered person names, email addresses and optional phone numbers are checked; phone numbers must contain exactly 10 digits, with formatting allowed. Existing records are not rewritten.

Presentation rule: pages should look like a finished product, without demo wording. Put explanations in information pop-up modals rather than on the page. Longer forms (join, sanction request, rabbit registration, add member, publish a show) use step-by-step cards: only the current card is open and the next one opens when it is complete. HostClubHub uses grey accents, BreedClubHub dark plum, and MemberClubHub gold, with neutral cards and serif headings. The landing page uses a deep blue background with overlapping ripple lines, echoed in the workspace headers. Email links open a draft in the user's email app.

The **Recent pages** menu near the top links to the five most recently visited other app pages. Its history stays in the current browser tab's session storage and is cleared when that tab closes; normal workspace sign-in still applies.

Open `http://127.0.0.1:4173/?sample=1#welcome`. Sample mode uses a separate browser key (`bch-sample-v2`) and never loads or saves `/api/data`; the working JSON file and imported breeders remain untouched. New forms are populated only in sample mode. Fictional breeder cards are presentation examples, not imported directory records. On the local service, remove `?sample=1` from the URL to return to working-data mode. Clearing this sample key starts a fresh sample preview without changing working records.

The Great Lakes and Golden Bear host demo accounts each have two fictional published events with Open and Youth or additional Open shows. Existing sample-mode data receives these examples once; existing working JSON files are not changed. Fresh working databases also include them.

On GitHub Pages or another non-local HTTP(S) host, the app automatically opens the fictional sample demo without a data service. Changes are saved only in the visitor's browser, are not shared with other visitors, and may be lost if browser storage is cleared. This public preview is not secure authentication and must not be used for real private member information. The local JSON service continues to run only on the local computer.

The entry page uses versioned URLs for its hosted-preview scripts to avoid reusing older cached scripts after this update. GitHub Pages may temporarily cache the entry page itself; if an older page persists after deployment, refresh it with Ctrl+F5 or allow the cache to expire.

The presentation uses relative local assets with no API, external fonts, tracking or login dependency. Keep the complete `presentation/` folder together. It can be hosted as static files, including under a GitHub Pages project path. A GitHub repository URL alone does not run the slideshow: Pages or other website hosting must first be configured. Nothing has been committed, pushed or published as part of creating it.

## Local data file before SQL

### Club memberships, points and host duties

MemberClubHub's **Memberships** page lists the breed-club membership and host-club memberships linked to the demo household. Its account overview lets the demo household update its email, phone and mailing details. Host clubs keep separate rosters, dues and applications in HostClubHub, and each host club shares its own join link (**Memberships** in HostClubHub). The applications and dues table on the member page shows breed-club applications. The demo member account remains the fictional Avery household (`H1`), not a newly authenticated identity. Host and breed approvals, dues and rosters are independent. Applications without an account link from older demos appear only in the receiving breed club's review queue, not in the exhibitor's personal applications.

Click the colored column headings to sort membership tables, the HostClubHub judges table, BreedClubHub's **Sanction history**, the **Shows & Entries** and **Show history** lists, and the **Show history & entry totals** table. Click the same heading again to reverse the order. The two show lists share their sort order.

- BreedClubHub's **Applications** queue contains only breed applications. HostClubHub's **Memberships > Review applications** contains only the selected host club's applications. Approval records a manual dues receipt; it does not collect money. Host dues go to `clubPayments`, never the breed-club payment ledger.
- **Paying the breed club:** new membership applications and sanction requests offer a simulated card payment or a mailed check. After saving, the payment form prefills the payer and beneficiary, which remain editable. Its card number, expiry and security code are fixed example values and are never saved or processed. The secretary sees the simulated receipt and separately approves the request. Checks remain waiting until the secretary records receipt. The mailing address is a placeholder. No real card details or money are collected; Stripe, secure online accounts and verified payment notifications are not connected. Existing records retain their earlier payment choices and links.
- **For someone else:** the join and sanction forms first ask whether the request is for the requester or another person. A membership lookup accepts first and last name, or first name plus email, phone or membership number. A single exact match links the application to that person's membership; multiple matches require more details or secretary review. Demo membership numbers are the local record IDs. The payment form asks for both payer and recipient, and checks include the request ID and recipient. The demo has no shareable payment links or real identity verification.
- **Early renewals:** the recipient card shows the expiration for a matching membership. A paid and approved early renewal extends the existing expiration, preserving the other person's membership details. Memberships without an expiration require secretary review instead of another payment. Name and contact matches are not identity verification; production needs secure access controls and verification before using real records.
- RRCA uses published new/renewal rates and 1-/3-year terms. Approvals use July-June membership years. Renewals after the 30-day grace period require the new-member rate. No historical payments, memberships, standings or issued sanction numbers are repriced.
- Youth eligibility is age-based: younger than 19, with adulthood beginning on the 19th birthday. Youth birthdays are required to check this; school grade is not used. Show entry checks age on the show date. Historical point rows are not rewritten when someone ages out, and membership changes cannot remove exhibitors with linked entries or points.
- RRCA applications require acknowledgement of its rules and 2026 Code of Conduct. Membership rejection/approval remains a club decision. No disciplinary decisions, ballots, reminders or point forfeitures are automated.
- **My account**, **My shows**, **Sanctions** and **Points** present the demo household's own records. A breed sanction covers a breed/show, not acceptance of an individual rabbit. Approved numbers are matched to personal sanction requests or the ARBA numbers in that household's active entries.
- **Points** uses compact desktop ledgers and labeled cards on small screens, with ear number, date, show/sanction, division, variety, award, report reference and running total. All four RRCA categories are selectable: **Sweepstakes**, **Quality Points**, **Rabbit of the Year**, and **Herdsman**. Sweepstakes supports overall, Black and Blue filtering. **Nationals** and **Convention** are event/result filters, not additional point categories. Points years run July-June; Open and Youth running totals remain separate for each exhibitor/category.
- BreedClubHub's **Points** screen allows manual entry/editing of report facts and club-reviewed awarded points. Saved entries require membership eligibility on the show date; Quality Points additionally require at least 5 rabbits and 3 exhibitors. Legacy unreviewed entries remain excluded from totals and appear as **Needs review** until edited and saved. The application does **not** calculate a complete sweepstakes, quality, Rabbit of the Year or Herdsman formula. Source references are text, not uploaded score sheets. The sample ledger is fictional and separate from the retained older sample standings.
- HostClubHub shows compact sanction rows without exhibitor sanction-payment details. Its own entry receipts remain visible to the host and exhibitor. **Judges / officers** stores short judge bios, contact information and officer/director roles. **Judging dates** stores past and scheduled assignments; only completed dates contribute to “last judged.”
- Host and breed membership pages can prepare editable renewal email drafts for one or all members. BreedClubHub's **Email all members** opens a draft directly in the default email app. Judge contacts can prepare a show invitation draft for all judges. The secretary must send the draft; automatic scheduled sending is not implemented. Group recipients after the first are BCC'd.
- **Show history** derives rabbit/exhibitor counts from active registrations, deduplicated per event date. These are not verified attendance counts; historical shows without entry records say **Not recorded**, not zero. In sample mode, the demo host clubs have fictional historical summaries where registration records are absent, and the five most recent past dates are shown; real registration and handoff records take precedence over the examples. Host clubs can save an HTTPS voting-provider link in **Memberships > Membership dues / voting link** for their own members; the provider must enforce eligibility and ballot secrecy. The same page sets an optional **entry fee per rabbit per show**. HostClubHub's **Entries** page shows each exhibitor's running entry total, receipts and balance across active registrations (fee × rabbit-show entries, minus recorded receipts), and MemberClubHub's **My account** lists what the exhibitor owes, labeled by the club it is paid to. Sample exhibitors have varying numbers of rabbits to demonstrate the totals. In sample mode, exhibitors can simulate a Stripe payment for an unpaid registration; it appears automatically in the host's entry and totals alongside manual receipts. Stripe is not connected and no money is collected. When the breed club posts points, **Points** offers an **Email exhibitor** draft in the default email app; nothing is sent automatically.

Sample mode adds fictional points, judge contacts, host dues, membership applications and exhibitor entries for Great Lakes and Golden Bear without modifying the working JSON database. MemberClubHub also has a sample application, show entries, card and check sanction requests, and reviewed points to explore. Sample card payments are simulated. Show-history charts have 3-, 6- and 12-month snapshots; report rows are separated by BreedClub while registration totals remain per show date. Existing working host clubs must configure their own dues before accepting applications; there is no silent fallback to RRCA dues or zero. Colors and raised panels are retained; only data-heavy screens use dense table spacing. **Full backup / Restore** retains all added arrays and links. Reset is blocked while applications, points, registrations, receipts or host duty records exist.

**Privacy boundary:** these are scoped demo views, not production authorization. The local browser and local-machine backup still hold a shared database. Mock account and workspace switching is available for demonstration; do not enter real private member information. Authentication, server-side club permissions, payment processing, automatic score-sheet imports/calculation, attendance/check-in and actual voting remain future work.

#### Published rules checked November 9, 2026

- [RRCA Constitution & By-Laws](https://rhinelanderrabbits.com/constitution-and-by-laws/) and its linked [2024 document](https://rhinelanderrabbits.com/wp-content/uploads/2024/09/2024-RRCA-CBL.pdf): age 19, July-June terms, renewal grace period, adult voting/no proxy voting, club approval and secretary/treasurer responsibilities. The HTML text is readable; the linked PDF is supplied by the club. `rhinelanderrabbits.com` identifies itself as the **Rhinelander Rabbit Club of America** official website, not a different club.
- [RRCA Code of Conduct](https://docs.google.com/document/d/18Z69PSjX6JzKJ7qjXI3gR6HZFbUBFELjSa5_aHwPMyA/edit), linked from its [membership form](https://rrca.breedclubservices.com/Join): prepared February 20, 2026; the form identifies July 1, 2026 as its effective date. It covers sportsmanship, respectful conduct and confidential club review of complaints. The form now records acknowledgement, not automatic enforcement.
- [RRCA on Breed Club Services](https://rrca.breedclubservices.com/), including its Sweepstakes, Quality Points, Rabbit of the Year and Herdsman sections: used to verify category names and the published Quality Points minimum, **not** to copy styling or real exhibitor results.
- [Beehive membership page](https://beehivestaterabbits.com/become-a-member): youth through 18 and adults 19+. Its [Official Files page](https://beehivestaterabbits.com/official-files) advertises a 2023 constitution and charter, but both download targets currently return JPEG images, not the named documents. The complete Beehive bylaws/CCRs therefore could not be verified and have not been treated as universal rules. No alternate CCR document was established. Host sample plans are explicitly fictional, not Beehive's full published plan structure.

The local service automatically saves the complete editable database to **`private-data/club-data.json`** inside the program folder. It contains versioned JSON records for public breeders, breed-club households/people, area-club member rosters, payments, shows, the shared show catalog, issued sanctions, report handoff metadata, applications, sample standings, member results/rabbits, club business, held reports, exhibitor matches and audit history. Record IDs and links are retained for an eventual SQL migration; SQL is not connected yet. Fictional fallback templates remain in the seed module; active records, including imported public breeders, are read from the JSON database rather than hardcoded into views.

### Actual data versus seed data

The 32 publicly listed RRCA breeders were imported from [the RRCA directory](https://rhinelanderrabbits.com/rhinelander-rabbit-breeder/) on November 7, 2026, including published phone numbers where provided. Each record has an ID, `origin: "actual-public"`, source URL and import date. These records live only in the ignored local JSON database and its backups, **not in tracked source code**. Fictional breeders are never accepted as actual-public database records. A fresh checkout in working-data mode therefore shows an empty directory until you restore/import the actual listings; sample mode separately shows explicitly fictional cards.

Actual public breeders appear only on the Breeders page in working-data mode; sample mode shows fictional ones. Breeder publication is not proof of paid/current membership, and listings are not automatically turned into member accounts. Real member spreadsheets, actual show reports, payments and approved points rules are still missing, so those areas keep fictional seed records. Restore and JSON export preserve imported breeders; Reset demo preserves them as well. Explicitly replacing the entire database from a backup can replace the directory, so review that backup first.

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

The following describes the earlier local demo; see **Hubs and shared workflow** above for the PostgreSQL account workflow and intended roles.

The default entry page offers three clearly labeled demo workspaces. Return to the entry page to select another demo; the records are shared.

- **HostClubHub**: the area all-breed club's secretary signs in with a mock club account, views that club's fictional member roster, publishes shows with ARBA-assigned numbers, sees the breed club's issued numbers, and records report handoffs.
- **BreedClubHub**: the breed-club secretary manages that club's memberships, confirms payments, issues prefixed sanctions, reviews report handoffs and processes demo report status.
- **MemberClubHub**: members/exhibitors find account details, renew, request breed sanctions and view public shows/results.

HostClubHub publishes events to the shared local demo catalog. Upcoming published events appear in MemberClubHub and in BreedClubHub's **Shows & Sanctions**. Members can select an event when requesting a sanction; the breed secretary can select one from the **Published host events** dropdown to start a request. The published location, date, secretary and individual show details are copied into the request, and the requester can remove individual shows. Once the breed secretary confirms payment and approves, issued numbers are visible on the same event in HostClubHub. ARBA numbers are not issued here, and previously issued breed numbers are never rewritten.

The shared catalog works only within the same local demo database: browser preview data is not synchronized between users or devices. The connected breed-club workflow is the RRCA demo; the other fictional breed club is a host-side report example, not a connected breed portal. Card-payment buttons simulate Stripe payments only; Stripe is not connected and no money is processed.

In BreedClubHub, the host-club dropdown filters the reports, upcoming shows, processed reports and sanctions on **Sanctions**, as well as **Sanction history**. Choose **All host clubs** to clear the filter. Bulk report reminders apply only to the selected club and open personalized drafts one at a time; the sanctions download remains an all-club export. Approving a request opens a confirmation draft, and manually entered paid sanctions can also open one. These drafts are not recorded as sent.

HostClubHub's breed-club selector starts with **Choose a BreedClub** and shows the selected club's secretary and president contacts, sanctions and report handoffs for the host's shows. It offers RRCA and one fictional breed club; Great Lakes has two RRCA show examples and five fictional-club show examples. Multiple shows on the same date appear together, with their individual ARBA and breed-sanction numbers. The example officer contacts are fictional, and the extra club is a host-side example rather than a connected BreedClubHub workspace. Existing example records from the previously offered second fictional club remain in saved data.

The report button is available only for a completed show with a paid, issued breed sanction. It records a simulated handoff for the selected breed club. HostClubHub shows **In progress**, **Issue in sending**, or **Sent** for the simulated handoff; legacy reports already marked processed show **Processed**. Sent means the handoff record was saved, not that a report file was delivered or reviewed. A selected upload type or filename/size is stored with handoff metadata; no file contents are uploaded, stored or emailed. BreedClubHub sees RRCA handoffs for review; they are not automatically marked processed and points are not calculated. Handed-off RRCA reports no longer get simulated overdue reminders. Handoffs, separate host club rosters and published catalogs are included in the local JSON data file and backup/restore; RRCA handoff metadata is also in show CSV exports.

Choose **Upload report** to open a dialog and select CSV or image/PDF OCR. Selecting either option allows a simulated handoff even if no file is chosen; without selecting an option or loading a file, no report is marked sent. CSV contents are not imported and OCR does not extract text. The sending animation remains visible for at least five seconds and until the save finishes. For sent or processed reports, **Report an issue** opens the contact links. BreedClubHub can **Confirm delivery** for RRCA in its waiting and processed report lists; confirmation requires a note, is recorded in the audit history and does not mark the report reviewed or calculate points.

The report dialog links to the webmaster and, when a single president is recorded under the host club's Officers & directors, to that president or both recipients. The links open the user's email application with the subject “Issue in sending.”

This is **not authentication or club-level authorization**. Mock accounts do not prove an ARBA charter or protect data. All private membership data must stay out of the demo. Host club roster import/editing, multiple connected breed clubs and real report delivery remain future backend work. The workspace names are provisional: an initial public web search did not establish availability, and domain/trademark clearance is still needed.

### Exhibitor registration at participating area clubs

**HostClubHub → Shows & sanctions** includes compact clickable work-summary cards and an event-wide **Show preview**. The preview counts each registered rabbit and exhibitor once across that event's individual shows, alongside their separately saved check-in totals. Under **Entries**, the host can check in an exhibitor and select the rabbits present, then **Save check-in**. Check-in records arrival before judging, usually that morning; it does not review an entry, record payment or complete results. Withdrawn registrations are excluded from totals.

Summary cards count pending entry reviews and membership applications, sanction requests awaiting approval, dated-today-or-earlier registered individual shows without confirmed results, distinct show-to-breed-club deliveries, unpaid entry/application balances, and registration corrections/report-handoff issues. Reports sent deduplicates confirmed outcomes and handoffs for the same date, individual ARBA show and recipient club; it is not an email-delivery count. Cards open the related existing pages; sanctions/report links select the first relevant breed club. Visible overview/entry pages refresh through the existing shared-record mechanisms without replacing edited forms.

Reports, results, financial/points ledgers and rabbit-registration screens share a compact spreadsheet style across MemberClubHub, HostClubHub and BreedClubHub. Tables retain their column headers on phones and scroll horizontally rather than becoming stacked cards. Entry forms use tight grid cells without changing their fields, validation or step controls.

Data rows alternate white and pale green. Printed show reports use an original traditional show-program layout: compact show and exhibitor details, breed sections, repeating column headings and landscape Letter pages. Downloaded HTML uses the same layout and colors. Enable background graphics in the browser's print dialog to retain row shading.

MemberClubHub's **Enter a show** page has a compact list of upcoming published host events searchable by club, city, state or show name. **My shows** in the account links directly to this page without enlarging the dashboard. An event must be explicitly opened for entries by its host club before rabbits can be entered. HostClubHub's **Show operations** cards open/close entries, and **Exhibitor entries** shows that club's review queue. Newly published shows start closed. Fresh fictional seed data includes three example participating clubs; legacy files do not silently opt in. These examples are not claims of actual club partnerships.

Exhibitors select a person from the demo household, a contact email and one or more rabbits (ear/tattoo, breed, variety, sex and class per the show catalog), selecting the individual Open/Youth/specialty shows for each rabbit. Youth shows require a Youth exhibitor. Duplicate rabbit/show entries for an exhibitor are rejected while the earlier registration is active. Neither breed-club membership nor an area-club membership is automatically created or required by this demo.

Submission saves **Pending review** to `registrations` in the local JSON database. HostClubHub groups entries into searchable, collapsible exhibitor rows, with payment and review controls inside each row. The host club secretary records **Reviewed (demo)** or **Needs correction** with a note; the member sees the same status. In PostgreSQL mode, saving a review also shows an alert on that member's MemberClubHub overview and emails the entry's contact email over the SMTP settings above. If email is not configured or fails, the review stays saved and the host sees a warning. Reviewed does not mean accepted into a real show. Exhibitors can withdraw; a correction is made by withdrawing and submitting a replacement while entries remain open. Closing entries blocks new submissions without deleting existing registrations or preventing review.

This is distinct from buying/requesting a breed sanction. Manual entry receipts and youth age checks are available, but live entry-payment processing, complete official breed/class eligibility validation, entry deadlines and real-show acceptance are not implemented. PostgreSQL entry reviews and confirmed control-sheet results can send emails when SMTP is configured. Use fictional data until permissions and each club's rules are configured. Local JSON backup/restore includes registrations, rabbit/show selections and confirmed control-sheet results; the existing registration CSV exports remain unchanged. Demo reset is blocked while registrations exist to protect their linked household/catalog records; use a separate demo data file rather than erasing entries.

### Control sheets, photo review and result documents

In **HostClubHub → Entries → Secretary desk**, choose an individual show. Control sheets and remark cards are populated from its active registrations, with ear numbers and stable exhibitor numbers rather than exhibitor names. The writer records placements, specials and comments alongside the judge.

After the show date, **Read photo / review results** accepts PNG, JPEG and WebP photos up to 10 MB. Install dependencies with `npm install` and run the Node server for OCR. Sharp normalizes orientation and size; Tesseract reads the image in an isolated local process using the bundled English model. Photos are not sent to an external recognition service or retained by this step. PDF OCR is not supported here; the original file-upload workflow remains separate.

The secretary can read multiple photos and edit every result. OCR only suggests exact matches for an ear number followed by its exhibitor number; ambiguous or unrecognized rows remain for manual review. Handwriting recognition is not guaranteed. The secretary must review every rabbit in the selected show, mark Shown/No show/Disqualified/Unworthy, record the judge and writer, and confirm the selected breed-club recipients. Nothing posts until confirmation. Duplicate class placements, out-of-range placements, contradictory specials and repeated show submissions are rejected. Existing manually entered outcomes must be reviewed before using this new import path.

Confirmed results populate printable control sheets and remark cards. **Show awards** lists judge-recorded specials and display totals without choosing tie winners. Display points use the ARBA class multipliers (6, 4, 3, 2, 1 for first through fifth). **Exhibitor reports** provides self-contained HTML documents that can be opened and printed or saved as PDF in a browser. Applicable leg examples have a diagonal **FOR DEMO PURPOSES ONLY** watermark and a separate not-official notice. No official ARBA barcode, logo or authorization is claimed.

Breed-club Settings offer an editable starter points table using those class multipliers. This is a starting proposal, not a universal sweepstakes or herdsman rule. An empty club table stays inactive until the secretary reviews and saves the rules. Existing tables are preserved. Each rule specifies its count basis (breed, class or award group). For confirmed sheets, the highest matching award earns one sweepstakes points row per rabbit and sanction, subject to membership, division and duplicate checks. Results without configured or eligible rules remain for club review. Club-specific herdsman and other formulas must be supplied and configured separately.

In PostgreSQL mode, confirmed results are stored per host show. Selected breed clubs receive the result records and a notification, without leg documents. The exhibitor's account receives only its household's report rows and demo leg documents. Individual registration-contact emails receive their own report and any demo legs as HTML attachments after the transaction commits; SMTP failures are shown to the host and do not undo saved records. These documents also remain accessible in **MemberClubHub → My show reports**.

Demo certificates include the RabbitClubHub program logo and a compact purple-and-gold **RabbitClubHub · RCH** heading. The watermark and not-official notice remain. Downloaded and emailed HTML certificates embed the logo so the file can be opened independently.

After secretary confirmation, the posting page shows the saved results immediately. Other open same-origin browser-demo tabs receive the shared saved records through storage events. Visible account-backed Secretary desk, breed-club Show reports, member Show reports and points pages check for updates every two seconds using their existing authorized records endpoint. File-backed local result pages use the same interval and respect pending saves. Unchanged results do not rerender, and edited forms defer updates until navigation; hidden tabs catch up when reopened. A downloaded document is a saved snapshot, not a live page.

Local/sample mode saves confirmed results with the local records and can post eligible points for its primary breed-club workspace. Other example clubs remain points-review cases, and no email is sent in sample mode. Official e-leg issuance awaits ARBA's requirements and approval; complete breed/class eligibility and host-defined display award/tie rules still require confirmation.

**Deferred phase: full show management.** Paid entries, official class rules, judging, results and show finances remain future work. Local entry submission/review is not a complete show-management engine.

### Umbrella-name check

Checked November 7, 2026: **Club Hub / ClubHub is already used**, including [Club Hub's school-management web/mobile platform](https://clubhub.co/product). Exact-name web searches did not establish existing use of **RabbitClubHub / Rabbit Club Hub**, but lack of a search match is not domain availability or trademark clearance. No name change or domain purchase has been made; current workspace names remain provisional.

### Service pricing

Service pricing is hidden from the demo navigation for now. The intro presents the proposed pricing:

| Service | Proposed app fee | Who pays |
|---|---|---|
| HostClubHub | $0.25 per entry and 10% of membership dues | Host club |
| BreedClubHub | 15% of membership dues and sanction fees | Breed club |
| MemberClubHub | Free | No member app-service fee |

The intro offers 50% off fees during testing, and all services free for life to clubs that test two shows.

Billing will not start before July 2027 and will remain disabled until explicitly activated. Fees will apply to payments received on or after July 1, 2027, including cash and checks; refunded payments will receive a proportional credit. Clubs will receive member payments and be billed separately each month. The app adds no member subscription. This billing workflow, payment methods, and email notifications are not yet implemented. Full HostClubHub entry/judging/report-generation scope remains deferred.

Club Settings show an inactive-billing notice with the planned Stripe, PayPal, Venmo and Zelle options; none of those buttons can collect a service payment yet.

The billing notice includes an example comparing 25% secretary compensation and PayPal Checkout with the 18% app fee and Stripe's standard domestic card rate. Service pricing does not change the club's published dues or reprice historical payments.

### Email links

Clicking an email link opens the system's configured default mail app with the recipient and any supplied CC/BCC, subject and body. A configured mail handler is required.

Nothing is sent automatically; the user reviews and sends from their own account. The breed-club Communications page can also prepare a message to members. Demo `.example.com` contacts are fictional and are not deliverable. Actual public breeder contacts remain in the ignored JSON file, not source code. No email credentials or access tokens are stored by this app.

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
| Breed review | Delivery versus processing, membership matching and approved club point rules | Review status demo; actual import/calculation deferred |

HostClubHub's **Show workflow** page exposes this plan without presenting future features as working. The simplest next step is to examine an authorized, redacted ShowPro exhibitor report and breed-club report, establish the exact output fields and ARBA reporting requirements, then build an original import/review workflow around those outcomes. Keep the existing show software in use until output reconciliation passes. Do not assume ShowPro awards, ARBA display points and RRCA sweepstakes use identical formulas.

**Admin**
- **Dashboard**: a to-do list (held show reports, paid requests to approve, overdue reports, show names to review, renewals) and a records-check summary. Linking a show name identifies a membership in the demo; it does not import a report or calculate points.
- **Members**: one row per membership (households and partnerships together), renewals with payments, deactivate or reactivate.
- **Shows & Sanctions**: reports waiting, upcoming, processed, and every sanction number issued.
- **Requests**: portal and mailed-in requests; record the payment, then approve and email the show secretary.
- **Enter a sanction by hand**: for requests that arrived by mail, email, phone, or at a show. Validates ARBA numbers, blocks duplicates, records payment or a pending check or simulated card request, and can release a held show report. Show names can be A, B or C, with division entered separately.
- **Records & Audit**: every stored record (memberships, people, payments, shows, sanctions, held reports, exhibitors, audit log), searchable, with:
  - 11 automatic **records checks**: unique sanction numbers, prefix + ARBA format, fees reconcile with payments, every payment linked to a member or show, and more
  - **CSV downloads** per record set or all at once, plus the check results
  - **Full JSON backup** and restore
  - a print-friendly view
- **Settings**: sanction prefix and fees, plans, and demo reset.

**Public & members**
- Compact home, spreadsheet-style sample standings, upcoming show tiles, and report status.
- **Breeders**: searchable, compact tiles, only on the dedicated directory page.
- HostClubHub navigation links sit below the header and wrap on smaller screens. Other workspaces use a keyboard-accessible Menu disclosure on smaller screens. The RRCA logo opens the official club website.
- **Request a sanction**: 5 steps with hover explanations; compact two-column layout on desktop. Smaller screens scroll naturally rather than clipping fields.
- **Member account** and **Admin dashboard**: compact cards and tables for first-screen essentials.
- **Join / Renew**: one page, with people, contact details, fee and payment preference together. Applications are saved locally for demo review, included in the data file/JSON backups, and linked from admin Quick actions. They do not activate membership, send email or collect payment. Use fictional data only.

## Membership pricing

Public Join/Renew, admin Add member, admin Renew, and Settings share the published [RRCA fee schedule](https://rhinelanderrabbits.com/join-the-rrca/) checked November 7, 2026. All amounts are USD. Only 1-year and 3-year terms are offered; the 3-year rate is not three times the annual fee.

The public membership application uses the U.S. rate for new applications without a Domestic/Foreign dropdown. Existing membership records and their recorded fee schedules are not changed.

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
index.html          page shell
css/styles.css      styles
js/data.js          fictional seed data and shared fee/sanction rules
js/breeds.js        ARBA breed varieties/groups and classes for control sheets
js/integrity.js     records checks (shared with the tests)
js/core.js          state, helpers, routing
js/email.js         email-link validation
js/admin.js         admin pages
js/records.js       Records & Audit, CSV/JSON export and restore
js/public.js        public and member pages
js/workspaces.js    entry page and host club workspace
js/entries.js       exhibitor registrations and host entry receipts/review
js/portal.js        separate club memberships, points ledgers and host duties
js/storage.js       file-mode auto-save and visible errors
server.js           loopback-only local JSON-file service
private-data/       ignored local data (created on first start)
tests/              node:test suite
```

## License

Proprietary. See [LICENSE](LICENSE).
