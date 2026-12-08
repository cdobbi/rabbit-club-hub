(function (root) {
  const slides = [
    ["entry", "Start here", "Choose your workspace", "welcome", "One connected app with separate entry points for host clubs, breed clubs and exhibitors. Choose the workspace for what you are here to do.", ""],
    ["member", "MemberClubHub", "Sign in to MemberClubHub", "signin-member", "Choosing MemberClubHub takes the member to sign-in before their account and show registrations.", ""],
    ["member", "MemberClubHub", "My account", "me", "See membership status, show entries, sanctions and household points in one place.", ""],
    ["member", "MemberClubHub", "Club information", "home", "A simple club home page brings shows, membership and results together.", ""],
    ["member", "MemberClubHub", "Who is the membership for?", "join-recipient", "Choose yourself or another individual. A matching membership displays its expiration date before you continue.", "A unique match can use first and last name, or first name plus email, phone or membership number. Ambiguous matches need secretary review."],
    ["member", "MemberClubHub", "Join or renew", "join", "Choose a plan and term, then complete the membership and payment steps. An early renewal adds time after the existing expiration date.", "Checks wait for receipt to be recorded. Membership changes require secretary approval."],
    ["member", "MemberClubHub", "Find a participating show", "registershows", "A small searchable list identifies host club shows accepting rabbit registrations.", ""],
    ["member", "MemberClubHub", "Register rabbits", "registershow-CAT1", "Select the exhibitor, enter rabbit details and choose the individual shows. The host club secretary reviews the same record.", ""],
    ["member", "MemberClubHub", "Request a breed sanction", "host", "Choose who the request is for, find the show and provide its ARBA numbers and payment details.", "The requester, payer and beneficiary can be different people. Card payment is simulated; check receipt and secretary approval are separate steps."],
    ["member", "MemberClubHub", "My sanctions", "mysanctions", "See sanction numbers and approval status alongside the shows they belong to.", ""],
    ["member", "MemberClubHub", "Upcoming shows", "events", "Compact show tiles keep dates, locations and secretary information easy to scan.", ""],
    ["member", "MemberClubHub", "Standings", "results", "Compare standings by category and division.", ""],
    ["member", "MemberClubHub", "My points", "points", "Filter household points by year, exhibitor, division and category, with show-level details and totals.", ""],
    ["member", "MemberClubHub", "Breeder directory", "breeders", "A dedicated directory separates breeder listings from memberships.", ""],
    ["member", "MemberClubHub", "My memberships", "applications", "See current memberships and any applications and dues submitted from the account.", ""],
    ["show", "HostClubHub", "Sign in to HostClubHub", "signin-show", "Choosing HostClubHub takes the host club secretary to sign-in before show operations.", ""],
    ["show", "HostClubHub", "Show operations", "showadmin", "Publish ARBA numbers once, see breed-issued numbers, open entries and hand off reports from the same show records.", "Report handoff is simulated."],
    ["show", "HostClubHub", "Exhibitor entry review", "showentries", "The host club secretary sees rabbit registrations submitted through MemberClubHub and can request corrections.", "Review status is visible to the exhibitor."],
    ["show", "HostClubHub", "Host club members", "showmembers", "Each host club has its own roster, distinct from the breed club's memberships.", ""],
    ["show", "HostClubHub", "Publish a show", "showpublish", "Enter the assigned ARBA numbers for Open, Youth and specialty shows. Members find the same numbers later.", "The app does not issue ARBA numbers. Newly published shows start closed for rabbit entries."],
    ["show", "HostClubHub", "The complete show workflow", "showworkflow", "The goal is one record of who entered, what won, which breeds were sanctioned and who needs reports.", "Judging, check-in, paid entries and generated reports remain future work."],
    ["breed", "BreedClubHub", "Sign in to BreedClubHub", "signin-breed", "Choosing BreedClubHub takes the breed-club secretary to sign-in before the dashboard.", ""],
    ["breed", "BreedClubHub", "Secretary dashboard", "admin", "A prioritized queue highlights requests, missing reports, member matches and renewals, without a separate bulky secretary desk.", ""],
    ["breed", "BreedClubHub", "Membership roster", "members", "One row per household membership, with current, renewing and expired views.", ""],
    ["breed", "BreedClubHub", "Review membership applications", "reviewapplications", "Review submitted applications and payment status before approving a membership or renewal.", "Checks need receipt recorded, and card payments are simulated. Ambiguous matches require secretary review."],
    ["breed", "BreedClubHub", "Membership detail", "m-H1", "People, payments and renewal details stay linked to the household.", "Historical payments retain their recorded amounts."],
    ["breed", "BreedClubHub", "Add a membership", "addmember", "A compact administrative form supports membership record entry.", "Published plan rules are used."],
    ["breed", "BreedClubHub", "Review show names", "match", "Review names from host shows and link them to breed-club memberships when appropriate.", ""],
    ["breed", "BreedClubHub", "Shows and sanctions", "sanctions", "Follow report status, issued numbers and outstanding work without hunting through email.", "Receiving a report and processing its results are different states."],
    ["breed", "BreedClubHub", "Request review", "requests", "Payment records and approvals feed the issued numbers seen by the host club's show secretary.", ""],
    ["breed", "BreedClubHub", "Enter a mailed sanction", "newsanction", "Requests received outside the portal can enter the same record system.", "Duplicate ARBA numbers and linked fees are checked."],
    ["breed", "BreedClubHub", "Records and audit", "records", "Search stored records, inspect checks and download CSV or full JSON backups.", "Exports assist human review; they do not replace a financial audit or treasurer's ledger."],
    ["breed", "BreedClubHub", "Communications", "comms", "A place to organize communication workflows without losing the related club records.", ""],
    ["breed", "BreedClubHub", "Club settings", "settings", "Keep club configuration and data controls together.", ""],
    ["entry", "Shared tools", "Draft a membership email", "email", "Prepare a membership email for one member or the whole club.", "The email app opens a draft."]
  ].map(([theme, section, title, image, description, boundary]) => ({ theme, section, title, image: "screenshots/" + image + ".png", description, boundary }));
  root.PRESENTATION_SLIDES = slides;
  root.presentationSlidesFor = (workspace) => {
    if (!workspace) return slides;
    if (!["show", "breed", "member"].includes(workspace)) throw new Error("Unknown workspace.");
    return slides.filter((slide) => slide.theme === workspace ||
      (workspace === "show" && slide.image === "screenshots/email.png"));
  };
  if (typeof module !== "undefined" && module.exports) module.exports = slides;
})(typeof globalThis !== "undefined" ? globalThis : this);
