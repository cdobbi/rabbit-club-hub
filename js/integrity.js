/* Breed Club Hub demo: record integrity checks for audits.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function (root) {
  const B = root.BCH || (typeof require !== "undefined" ? require("./data.js") : {});

  function daysBetween(a, b) {
    return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
  }

  function runChecks(db, today) {
    today = today || B.TODAY;
    const out = [];
    const add = (id, label, level, message, items) => out.push({ id, label, level, message, items: items || [] });
    const events = new Map(db.events.map((e) => [e.id, e]));
    const households = new Map(db.households.map((h) => [h.id, h]));
    const money = (n) => "$" + Number(n).toFixed(2);

    const seen = new Map();
    const dups = [];
    for (const s of db.sanctions) {
      if (seen.has(s.number)) dups.push(s.number);
      seen.set(s.number, s);
    }
    add("unique-numbers", "Every sanction number is unique", dups.length ? "fail" : "ok",
      dups.length ? dups.length + " duplicate sanction number(s)" : db.sanctions.length + " sanction numbers, no duplicates", dups);

    const badNum = db.sanctions.filter((s) => s.number !== s.prefix + s.arba).map((s) => s.number + " ≠ " + s.prefix + s.arba);
    add("number-format", "Sanction numbers are the club prefix plus the ARBA number", badNum.length ? "fail" : "ok",
      badNum.length ? badNum.length + " number(s) don't match their ARBA number" : "All match (e.g. RH + ZOA0601 = RHZOA0601)", badNum);

    const orphanS = db.sanctions.filter((s) => !events.has(s.eventId) || events.get(s.eventId).status !== "sanctioned").map((s) => s.number);
    add("sanction-event", "Every sanction belongs to a show on file", orphanS.length ? "fail" : "ok",
      orphanS.length ? orphanS.length + " sanction(s) without a show" : "All sanctions are tied to a show", orphanS);

    const unpaid = [];
    for (const e of db.events.filter((x) => x.status === "sanctioned")) {
      const fees = db.sanctions.filter((s) => s.eventId === e.id).reduce((t, s) => t + s.fee, 0);
      const paid = db.payments.filter((p) => p.eventId === e.id).reduce((t, p) => t + p.amount, 0);
      if (fees > 0 && Math.abs(fees - paid) > 0.001) unpaid.push(e.club + " " + e.date + ": fees " + money(fees) + ", paid " + money(paid));
    }
    add("event-paid", "Every sanctioned show's fees were paid in full", unpaid.length ? "fail" : "ok",
      unpaid.length ? unpaid.length + " show(s) where fees and payments differ" : "Fees and payments match for every sanctioned show", unpaid);

    const sanctionedIds = new Set(db.events.filter((e) => e.status === "sanctioned").map((e) => e.id));
    const feeTotal = db.sanctions.reduce((t, s) => t + s.fee, 0);
    const paidTotal = db.payments.filter((p) => p.kind === "Sanction" && sanctionedIds.has(p.eventId)).reduce((t, p) => t + p.amount, 0);
    const pendingTotal = db.payments.filter((p) => p.kind === "Sanction" && !sanctionedIds.has(p.eventId)).reduce((t, p) => t + p.amount, 0);
    add("fees-reconcile", "Sanction fees reconcile with sanction payments", Math.abs(feeTotal - paidTotal) > 0.001 ? "fail" : "ok",
      "Fees " + money(feeTotal) + " · payments " + money(paidTotal) + (pendingTotal ? " · " + money(pendingTotal) + " received for requests not yet approved" : ""));

    const applicationIds = new Set((db.applications || []).map((a) => a.id));
    const badLinks = db.payments.filter((p) => (p.householdId && !households.has(p.householdId)) || (p.eventId && !events.has(p.eventId)) || (p.applicationId && !applicationIds.has(p.applicationId)) || (!p.householdId && !p.eventId && !p.applicationId))
      .map((p) => p.id + " " + money(p.amount) + " " + (p.ref || ""));
    add("payment-links", "Every payment is linked to a member or a show", badLinks.length ? "fail" : "ok",
      badLinks.length ? badLinks.length + " payment(s) not linked to anything" : db.payments.length + " payments, all linked", badLinks);

    const empty = db.households.filter((h) => !h.people || !h.people.length).map((h) => h.name);
    add("household-people", "Every membership has at least one person", empty.length ? "fail" : "ok",
      empty.length ? empty.length + " membership(s) with nobody on them" : db.households.length + " memberships, " + db.households.reduce((t, h) => t + h.people.length, 0) + " people", empty);

    const noPay = db.households.filter((h) => h.plan !== "Complimentary" && !db.payments.some((p) => p.householdId === h.id)).map((h) => h.name + " (" + h.plan + ")");
    add("household-payment", "Every paid membership has a payment on file", noPay.length ? "warn" : "ok",
      noPay.length ? noPay.length + " membership(s) with no payment recorded" : "All paid memberships have a payment", noPay);

    const orphanR = db.orphanReports.filter((r) => !r.resolved).map((r) => r.club + ", " + r.date + ": " + r.shows);
    add("orphan-reports", "Every show report received has a sanction on file", orphanR.length ? "warn" : "ok",
      orphanR.length ? orphanR.length + " report(s) held: points don't count until the sanction is entered" : "No reports waiting on a sanction", orphanR);

    const unlinked = db.exhibitors.filter((x) => !x.householdId && !x.nonMember).map((x) => x.name + " (" + x.shows + " shows)");
    add("unlinked-exhibitors", "Every show name is linked to a membership or marked non-member", unlinked.length ? "warn" : "ok",
      unlinked.length ? unlinked.length + " show name(s) need review" : "All show names are reviewed", unlinked);

    const late = db.events.filter((e) => e.status === "sanctioned" && e.report === "pending" && !B.reportReceived(e) && daysBetween(e.date, today) > 30)
      .map((e) => e.club + ", " + e.date + " (" + daysBetween(e.date, today) + " days, " + (e.reminders || []).length + " reminder(s) sent)");
    add("reports-overdue", "Show reports arrive within 30 days", late.length ? "warn" : "ok",
      late.length ? late.length + " show report(s) more than 30 days late" : "No overdue show reports", late);

    return out;
  }

  const api = { runChecks, daysBetween };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
