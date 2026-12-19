# Secretary input and reference documents

Documents and comments from show secretaries, and the reference documents used to build the control sheets, remark cards and class counts. Secretaries are not named. Add new input here, newest last.

## Documents

| Document | Source | Received | What it gave us | Local copy |
|---|---|---|---|---|
| Class counts, 103rd ARBA Convention open rabbit show (Reno, 10/15/2026), produced by ShowProgram | https://www.showprogram.com/static/downloads/open-rabbit.pdf, shared by an area host show secretary | December 17, 2026 | Breeds, groups and varieties in the order they are called to the table, and the layout of a class counts report: breed total, group and variety totals, and each class as "10 SENIOR BUCK (10 EXH.)". Contains no exhibitor names. | [reference/showprogram-open-rabbit-class-counts.pdf](reference/showprogram-open-rabbit-class-counts.pdf) |
| ARBA Official Breed ID Guide - Rabbit (revised January 2026) | https://arba.net/wp-content/uploads/2026/02/BreedIDGuideUpdated-January2026.pdf | December 17, 2026 | Showroom varieties or groups and four-class or six-class breeds. | [reference/arba-breed-id-guide-rabbit-2026-01.pdf](reference/arba-breed-id-guide-rabbit-2026-01.pdf) |

Pages read online (not copied): [Official ARBA Show Rules](https://arba.net/official-arba-show-rules-2/) (specials, minimums, display counts); The Nature Trail on [control sheets](https://thenaturetrail.com/care/control-sheet/), [judging order](https://thenaturetrail.com/care/judging-order/) and [variety and group specials](https://thenaturetrail.com/care/variety-group-specials/); the National Mini Rex Club's [How Groups Work](https://www.nmrrc.net/how-groups-work.html); the [ShowPro III page at KW Cages](https://www.kwcages.com/rabbit-shows/showpro-rabbit-show-program.html).

Both PDFs are public downloads kept here for reference. Check their terms before publishing the repository.

## Comments from secretaries

**An area host show secretary, on the first version of the control sheet (December 17, 2026):**
> I'm trying to remember. I think I would swap the column for exhibitor and ear number though. And actually for the control sheet I think they prefer to not know who the exhibitor is at all? So maybe an exhibitor number assigned at entry would be better

Applied: ear number comes first; the control sheet shows an exhibitor number and no name. Numbers are assigned automatically per show in order of first entry, and a withdrawn exhibitor keeps their number. The remark card shows the exhibitor number only. The Secretary desk has a secretary-only Exhibitor key link and a registered/cancelled count; neither prints with the sheets.

**The same secretary, sharing the class counts document (December 17, 2026, 2:19 PM):**
> This document would at least give you the varieties and the order that they get called to the table

Applied: the breed table in `js/breeds.js` follows this document, including numbered groups for Mini Rex and Netherland Dwarf, and Broken before Solid for lops. It is also the model for the Class counts view.

**Relayed to the user (December 17, 2026):** some breeds' control sheets look different because some are shown by groups and colors instead of varieties and color.

Applied: control sheets follow each breed's structure (no varieties, varieties, groups, or groups and varieties), with a Color column where colors share a class.

## Still to confirm with a secretary

**Document presentation (December 19, 2026):** the Secretary desk, control sheets, class counts, remark cards and exhibitor documents use a compact spreadsheet-leaning layout: fine gridlines, shaded headers, tight rows, small headings, square corners and no nested report-card framing. All existing information, club identification and the demo-leg watermark are retained. Matching MemberClubHub reports and downloadable documents share this presentation; photo review is unchanged.

**Certificate branding and report updates:** demo legs include the program logo with a compact purple-and-gold RabbitClubHub · RCH heading. Reports populate from secretary-confirmed results, not unreviewed OCR. Saved demo records update other open tabs immediately; authorized account report pages check for changes every two seconds without replacing edited forms. Demonstrations use fictional records.

**Global data presentation:** MemberClubHub, HostClubHub and BreedClubHub share compact spreadsheet-style report, results, financial and points tables. Column headers remain visible on phones, with horizontal scrolling instead of stacked cards. Rabbit-entry and saved-rabbit forms use compact grid cells while retaining their existing fields, steps and controls. Unrelated page styling and certificate branding are unchanged.

**Printed show reports:** an original traditional show-program layout uses a compact show header, exhibitor/judge/secretary details, breed-grouped rabbit rows and all existing result fields. Reports use landscape Letter pages, repeating column headings and intact result rows. Data grids alternate white and pale green, including saved HTML reports; printing retains those colors when background graphics are enabled.

- The new photo-review and result-document workflow uses the supplied leg/report examples for information requirements, not their logos or proprietary artwork. Leg examples are watermarked **FOR DEMO PURPOSES ONLY** until ARBA's e-leg requirements are confirmed.
- The starter points table uses ARBA display class multipliers as an editable proposal. Each breed club must review and save its own rules before automatic points posting.
- Confirm OCR readability using clear photos of completed control sheets. The secretary must correct and confirm every result; unmatched handwriting is not treated as a successful extraction.

- A real, current control sheet and remark card, to match their exact columns and wording.
- Whether "registered" and "cancelled" counts should be rabbits (current) or exhibitors.
- Whether Mini Rex is shown by groups at local shows as at the convention, since the ARBA Breed ID Guide lists it by variety.
- Which colors belong to which group for Jersey Wooly.
