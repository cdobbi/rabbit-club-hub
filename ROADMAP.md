# Reducing secretary and exhibitor busywork

Saved November 7, 2026 for a future work session. These are proposed next steps, not implemented features or approved production requirements.

This is a historical planning document. Some statements about missing accounts, rabbit profiles, entry editing, report uploads, and automatic points predate the PostgreSQL workflow. See README.md for the current intended hub roles and workflow.

## Guiding goal

Enter information once and let the show secretary, breed-club secretary and exhibitor work from the same linked records. People should handle exceptions and approvals, not copy information between emails and spreadsheets.

## Recommended next priorities

### Decisions recorded December 3, 2026

- Memberships in MemberClubHub are for **breed clubs only**. Host clubs keep their own separate roster, dues, applications and voting link in HostClubHub, and share their own join link. A **My clubs** selector is only needed if more than one breed club connects.
- Youth status stays by **birthday (age 19)**, matching the RRCA by-laws checked; school grade is not used.
- Payments stay **inside each club**: entry fees to the host club, dues and sanction fees to the breed club. MemberClubHub's **What I owe** only lists amounts by club; it collects no money.
- Report flow: the host club sends the show report to the breed club, the breed club posts the points (ear number, points, date, Open/Youth) and opens an **Email exhibitor** draft, and the exhibitor checks **Points** in their account.
- Host entry fees are one amount per rabbit per show per host club, as other show software and club show pages do.
- Left for later: check-in, automatic dues reminders, merch e-commerce, real email sending and real report upload. A RingMaster Show Sweepstakes Report was shared as a sample format (exhibitor, class points, BOB/BOS points, total); it has no ear numbers and contains a real exhibitor's name and address, so redact it before adding it to the repository.

### Official judging sheets (recorded December 17, 2026)

First version built as the **Secretary desk** (HostClubHub → Entries → Secretary desk), from published descriptions of the sheets. Match it to a real control sheet when one is supplied. The desk has four links at the top: Exhibitor key, Class counts, Control sheets and Remark cards. Control sheets and remark cards show one breed at a time, with Print this breed and Print all breeds.

Two different sheets are used at a show. Only the first is wanted here.

1. **Official judging sheet (needed).** The host club's show secretary prepares one for each breed, listing every rabbit in that breed's lineup. The secretary gives the sheets to the runner/writer, who stands next to the judge. The writer first verifies that each rabbit in the breed is present, then marks off the rabbits standing as the judge judges. These are the official score sheets and stay with the show.
   - The sheets should be populated automatically from the rabbits exhibitors have registered for the show, so the host show secretary does not have to build the lineups by hand.
2. **Cage-top results sheet (not what is needed).** The writer records the judge's comments and placings on this sheet, and it is left on top of the cage for the exhibitor to take.

Breeds are not all sheeted the same way. Kept as a table in `js/breeds.js`. Sources: the 103rd ARBA Convention open rabbit class counts (ShowProgram, supplied by an area host show secretary) for varieties, groups and the order they are called, and the ARBA Official Breed ID Guide - Rabbit (revised January 2026) for four-class and six-class breeds.
- **No varieties or groups** (e.g. Californian, Rhinelander): class rows only; specials are Best of Breed and Best Opposite Sex only.
- **Varieties (colors)** (e.g. Dutch, Polish, Satin, Giant Angora): each variety is judged separately, then Best of Variety.
- **Groups** (lops: Broken then Solid; Angoras: Colored and White; Harlequin; Jersey Wooly): every color in the group is in one class, so each row needs a color; Best of Group is picked.
- **Groups and varieties** (Netherland Dwarf and Mini Rex, numbered Group 1 Self to Group 5/6): judge each variety, pick Best of Variety, then Best of Group after each group. The ARBA Breed ID Guide lists Mini Rex by variety only; the convention show used groups, and the table follows the convention show.
- Which colors belong to which group for Jersey Wooly comes from published summaries, not the Standard of Perfection itself, and should be checked.

Decisions on the first version, from an area host show secretary and the user (December 17, 2026). The secretaries' comments and the reference documents are kept in [SECRETARY-INPUT.md](SECRETARY-INPUT.md):
- Ear number comes before the exhibitor on the control sheet, which shows an exhibitor number and no name.
- Exhibitor numbers are assigned automatically per show in order of first entry. A withdrawn exhibitor keeps their number reserved so no other number changes.
- The remark card shows the exhibitor number only.
- A secretary-only exhibitor key (number to name) and a count of registered and cancelled entries are on the Secretary desk; the key is its own link and does not print with the sheets.
- Sheet header: the club's logo box on the left (an upload box until a logo is saved), the club name and show details beside it, and the navy circled-rabbit RabbitClubHub logo (`assets/rabbitclubhub-logo.png`) flush right on the same card. Uploaded logos are PNG, JPEG or WebP, shrunk to a small size, and saved on the club's account (`settings.logo`, `saveHostLogo` in `workflow.js`) so they show on any computer. The host-club directory (`private-data/host-clubs.json`) has no logos, so every host club starts with the upload box.
- Every printed page ends with a small centered line: "A product of RabbitClubHub.com™ and Warren-Ledger.com™ · © 2026". It is a page-margin line, which Chrome and Edge print at the very bottom of each page; Firefox and Safari may not print it.

Earlier notes from the previous session, kept for context:

- MemberClubHub is the single place members sign in to see information and memberships across participating breed clubs and area clubs.
- Add a small **My clubs** selector while preserving the current design and three workspaces.
- Show each selected club's membership status, renewal and club updates separately.
- Reuse account contact information and rabbit records; keep each club's dues, expiration, household coverage, records and officer permissions separate.
- Keep participating-show discovery and registration shared; entering a show must not automatically create a club membership.
- Each secretary manages only their own club's roster.
- Start with explicitly fictional linked memberships. Real authentication and club permissions remain prerequisites for live use.

Do not implement the rest of these earlier notes until the user resumes the work. This takes precedence over the suggested priorities below.

1. **Reusable exhibitor and rabbit profiles** — reuse contact details and rabbit records across shows instead of typing them again. The current registration form captures rabbit details per submission; reusable profiles are still future work.
2. **Self-service entry corrections** — allow exhibitors to correct tattoos, classes and show selections before a club-defined deadline. Keep a change history and notify the secretary of relevant changes. The current demo requires withdrawal and replacement.
3. **Actual report upload and review** — store report contents, validate required fields and give the breed club a clear review queue. Current report handoffs store metadata only.

## Further opportunities

| Improvement | Work it removes | Important boundary |
|---|---|---|
| One show sanction checklist | Chasing breed clubs for payment status and issued numbers | Build on shared records; multiple connected breed clubs and real payment verification are not implemented. |
| Direct breed-specific report delivery | Exhibitors acting as messengers and secretaries manually splitting/emailing results | Establish report formats and recipients before generation or delivery. |
| Automatic membership checks | Manually matching show names to memberships | Flag uncertain matches for review; do not assume public breeders are current members. |
| Approved points calculations | Rebuilding standings in spreadsheets | Use each breed club's approved rules; RRCA's formula is still unverified. |
| Shared status and targeted reminders | Repeated entry/payment/report follow-up messages | Remind only whoever needs to act; actual email delivery and scheduling are not implemented. |
| Treasurer reconciliation exports | Repeated preparation of payment summaries | Assist reconciliation without replacing the treasurer's bank ledger or financial authority. |

## Before a real multi-club trial

- Implement secure accounts, club permissions and privacy safeguards before using private member data across users.
- Obtain authorized, redacted exhibitor and breed-club reports to establish required outputs.
- Confirm each participating area's entry fees, deadlines, breed/class eligibility and correction rules.
- Obtain each breed club's approved membership eligibility and points rules.
- Reconcile outputs against the existing workflow before replacing it.
- Keep club secretary, show-entry secretary, treasurer and director responsibilities distinct.

## Existing demo foundation

The app already has connected workspaces, local JSON storage, membership/sanction records, club inquiry/minute desks, and local rabbit registration with area-secretary review. Registration review is not real-show acceptance. Payments, secure permissions, report-content delivery and actual points calculations remain future work.

When the user resumes, start with all memberships in MemberClubHub, then revisit reusable profiles, entry corrections and report upload/review. Do not treat this roadmap as authorization to implement every item at once.

## Working rules

- Present pages as a finished product without demo wording. Put all explanations in information pop-up modals, not on the page.
- Keep it simple. Reuse existing pages and records; don't rebuild what already works.
- Keep the current design and colors.
- The landing page does one thing: choose a workspace. Joining or choosing clubs happens inside MemberClubHub.
- "All memberships" is mostly built in **Memberships** (every club with its status, good-through date and Renew/Apply). The next step is a small **My clubs** selector there, using existing records.
- Don't add features, UI or scope without asking first.
- Don't commit, push or run tests unless asked.
