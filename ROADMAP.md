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

Proposed, not implemented. Do not build until the user approves the design.

Two different sheets are used at a show. Only the first is wanted here.

1. **Official judging sheet (needed).** The host club's show secretary prepares one for each breed, listing every rabbit in that breed's lineup. The secretary gives the sheets to the runner/writer, who stands next to the judge. The writer first verifies that each rabbit in the breed is present, then marks off the rabbits standing as the judge judges. These are the official score sheets and stay with the show.
   - The sheets should be populated automatically from the rabbits exhibitors have registered for the show, so the host show secretary does not have to build the lineups by hand.
2. **Cage-top results sheet (not what is needed).** The writer records the judge's comments and placings on this sheet, and it is left on top of the cage for the exhibitor to take.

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
