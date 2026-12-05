/* Breed Club Hub demo: fictional seed data and shared record rules.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function (root) {
  const TODAY = "2026-11-07";
  const PAYMENT_METHODS = ["PayPal", "Venmo", "Zelle", "Check", "Card (demo)"];
  function personName(value, optional = false) {
    const name = officeText(value ?? "", "a person's name", 200, optional);
    if (name && (!/[\p{L}]/u.test(name) || !/^[\p{L}\p{M}\s.'’\-]+$/u.test(name))) throw new Error("Enter a person's name using letters, spaces, apostrophes, hyphens or periods; no numbers.");
    return name;
  }
  function contactEmail(value, optional = false) {
    const email = officeText(value ?? "", "an email address", 254, optional);
    if (email) {
      const parts = email.split("@");
      if (parts.length !== 2 || parts[0].length > 64 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(parts[0]) || parts[0].startsWith(".") || parts[0].endsWith(".") || parts[0].includes("..") ||
          !/^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(parts[1])) throw new Error("Enter a valid email address.");
    }
    return email;
  }
  function contactPhone(value, optional = false) {
    const phone = officeText(value ?? "", "a phone number", 100, optional);
    if (phone && (!/^[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, "").length !== 10)) throw new Error("Enter a phone number with exactly 10 digits.");
    return phone;
  }
  const DEFAULT_PAY_LINKS = { PayPal: "https://www.paypal.com/", Venmo: "https://venmo.com/", Zelle: "https://www.zellepay.com/" };
  const SERVICE_PRICING = { breedPercent: 12.5, breedStandardPercent: 20, breedIntroYears: 1, showEvent: 49, showStandardEvent: 110, showIntroYears: 3, launchInMonths: 6, member: 0, currency: "USD", status: "Introductory production pricing" };
  function breedServiceFee(amount) {
    if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter a nonnegative fee amount.");
    return Math.round(Math.round(amount * 100) * SERVICE_PRICING.breedPercent / 100) / 100;
  }
  const MEMBERSHIP_FEES = {
    Domestic: { Individual: [15, 10, 30, 25], Youth: [11, 6, 20, 15], "Husband/Wife": [20, 15, 45, 40], Family: [30, 25, 75, 70] },
    Foreign: { Individual: [25, 20, 55, 50], Youth: [20, 15, 45, 40], "Husband/Wife": [30, 25, 75, 70], Family: [40, 35, 95, 90] },
  };
  function membershipFee(plan, years, action, region) {
    const fees = MEMBERSHIP_FEES[region]?.[plan];
    if (!fees || ![1, 3].includes(years) || !["new", "renew"].includes(action)) throw new Error("Select a published membership plan, 1 or 3 years, new or renewal, and Domestic or Foreign.");
    return fees[(years === 3 ? 2 : 0) + (action === "renew" ? 1 : 0)];
  }
  function membershipPeopleError(plan, people) {
    const adults = people.filter((p) => p.division === "Adult").length;
    const youth = people.filter((p) => p.division === "Youth").length;
    if (people.some((p) => !p.name.trim() || !["Adult", "Youth"].includes(p.division))) return "Enter a name and division for each person.";
    if (plan === "Individual" && (adults !== 1 || youth !== 0)) return "Individual covers one adult.";
    if (plan === "Youth" && (youth !== 1 || adults !== 0)) return "Youth covers one youth.";
    if (plan === "Husband/Wife" && (adults !== 2 || youth !== 0)) return "Husband/Wife covers two adults in the same household.";
    if (plan === "Family" && (adults !== 2 || youth > 3)) return "Family covers two adults and up to three children.";
    return "";
  }

  const POINT_CATEGORIES = ["Sweepstakes", "Quality Points", "Rabbit of the Year", "Herdsman"];
  const RULE_SOURCES = {
    rrca: "https://rhinelanderrabbits.com/constitution-and-by-laws/",
    conduct: "https://docs.google.com/document/d/18Z69PSjX6JzKJ7qjXI3gR6HZFbUBFELjSa5_aHwPMyA/edit",
    beehive: "https://beehivestaterabbits.com/official-files",
    beehiveMembership: "https://beehivestaterabbits.com/become-a-member",
    categories: "https://rrca.breedclubservices.com/",
  };
  function ageOn(dob, date) {
    officeDate(dob);
    officeDate(date);
    if (dob > date) throw new Error("A birthday cannot be in the future.");
    return Number(date.slice(0, 4)) - Number(dob.slice(0, 4)) - (date.slice(5) < dob.slice(5) ? 1 : 0);
  }
  function ageEligibilityError(people, date) {
    for (const p of people) {
      if (p.division === "Youth" && !p.dob) return "Enter a youth birthday to verify eligibility; youth age out on their 19th birthday.";
      if (p.dob) {
        const adult = ageOn(p.dob, date) >= 19;
        if (adult !== (p.division === "Adult")) return `${p.name}: choose ${adult ? "Adult" : "Youth"} based on age on ${date}. Youth age out at 19.`;
      }
    }
    return "";
  }
  function membershipClubs(db) {
    return [{ key: "breed", name: db.club.name, type: "Breed club" },
      ...db.showClubs.map((c) => ({ key: c.id, name: c.name, type: "Host club" }))];
  }
  function clubApplications(db, key, householdId) {
    officeScope(db, key);
    return db.applications.filter((a) => (a.clubKey || "breed") === key && (!householdId || a.householdId === householdId));
  }
  function findMembershipMatches(db, key, lookup) {
    officeScope(db, key);
    const normalize = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
    const name = normalize(lookup.name), email = normalize(lookup.email), number = normalize(lookup.number);
    const phone = String(lookup.phone || "").replace(/\D/g, "");
    if (!name || (name.split(" ").length < 2 && !email && !number && phone.length < 7)) return [];
    if (lookup.phone && phone.length < 7) return [];
    const fullName = name.includes(" ");
    const club = key === "breed" ? null : db.showClubs.find((c) => c.id === key);
    const matches = [];
    for (const h of db.households) {
      if (key === "breed" && !h.active && !h.expires) continue;
      const roster = club ? club.members.filter((m) => m.householdId === h.id) : [];
      if (club && !roster.length) continue;
      for (const person of h.people) {
        const personName = normalize(person.name);
        if (fullName ? personName !== name : personName.split(" ")[0] !== name) continue;
        const member = club && roster.find((m) => normalize(m.name) === personName);
        if (club && !member) continue;
        if (number && ![h.id, member?.id].some((id) => normalize(id) === number)) continue;
        if (email && ![member?.email, person.email, key === "breed" ? h.email : ""].some((value) => normalize(value) === email)) continue;
        if (phone && ![member?.phone, person.phone, key === "breed" ? h.phone : ""].some((value) => String(value || "").replace(/\D/g, "") === phone)) continue;
        matches.push({ household: h, person, expires: club ? member.expires : h.expires });
      }
    }
    return matches;
  }
  function membershipExpiry(date, years, existing) {
    officeDate(date);
    const end = Number(date.slice(0, 4)) + (date.slice(5) >= "07-01" ? 1 : 0);
    const base = existing && existing >= date ? Number(existing.slice(0, 4)) : end;
    return `${base + years - (existing && existing >= date ? 0 : 1)}-06-30`;
  }
  function applicationAmount(db, input) {
    officeScope(db, input.clubKey);
    if (input.clubKey === "breed") {
      const h = db.households.find((r) => r.id === (input.householdId || input.currentMembershipId));
      if (input.action === "renew" && h?.expires && daysSince(h.expires, input.date) > 30) throw new Error("The RRCA 30-day renewal grace period has ended. Select New membership at the published new-member rate.");
      return membershipFee(input.plan, input.years, input.action, input.region);
    }
    const club = db.showClubs.find((c) => c.id === input.clubKey);
    if (input.years !== 1 || !["new", "renew"].includes(input.action) || !["Individual", "Youth", "Family"].includes(input.plan)) throw new Error("Host club memberships use an annual Individual, Youth or Family plan.");
    const fee = club.dues?.[input.plan];
    if (!Number.isFinite(fee) || fee < 0) throw new Error("This host club has not set dues for that plan. Contact its secretary.");
    return fee;
  }
  function daysSince(from, to) {
    return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
  }
  function submitMembership(db, input, date) {
    const club = officeScope(db, input.clubKey);
    officeDate(date);
    const forOther = input.recipientChoice === "other";
    const requesterId = input.requesterHouseholdId || input.householdId;
    if (!db.households.some((h) => h.id === requesterId) || (!forOther && !db.households.some((h) => h.id === input.householdId))) throw new Error("Select your member account before applying.");
    if (forOther && !["yes", "no", "unknown"].includes(input.recipientExisting)) throw new Error("Choose whether the person is already a member.");
    if (forOther && input.matchEvidence) {
      const matches = findMembershipMatches(db, input.clubKey, input.matchEvidence);
      if (matches.length !== 1 || matches[0].household.id !== input.currentMembershipId || matches[0].person.name !== input.recipientName) throw new Error("The member match changed. Start again or ask the secretary for help.");
    }
    if (forOther && input.recipientExisting === "no" && input.action === "renew") throw new Error("Choose a new membership for someone who is not already a member.");
    if (!Array.isArray(input.people) || !input.people.length) throw new Error("Add the people covered by this membership.");
    const people = input.people.map((p) => ({
      name: personName(p.name), division: p.division, dob: p.dob || "",
    }));
    const recipientName = forOther ? personName(input.recipientName) : "";
    if (forOther && !people.some((p) => p.name.toLowerCase() === recipientName.toLowerCase())) throw new Error("Include the named recipient among the people covered.");
    const extension = forOther && input.recipientExisting !== "no" && (input.action === "renew" || !!input.matchEvidence);
    const err = extension ? "" : input.clubKey === "breed" ? membershipPeopleError(input.plan, people) :
      people.some((p) => !["Adult", "Youth"].includes(p.division)) ? "Choose Adult or Youth." :
      input.plan === "Family" ? (people.length < 2 || people.length > 10 ? "Host family memberships cover 2 to 10 people sharing an address." : "") :
      people.length !== 1 || people[0].division !== (input.plan === "Youth" ? "Youth" : "Adult") ? "Choose one person in the plan's division." : "";
    if (err) throw new Error(err);
    const ageError = extension ? "" : ageEligibilityError(people, date);
    if (ageError) throw new Error(ageError);
    if (input.clubKey === "breed" && input.consent !== true) throw new Error("Acknowledge the RRCA rules and Code of Conduct before applying.");
    if (!forOther && clubApplications(db, input.clubKey, input.householdId).some((a) => a.status === "Pending review")) throw new Error("You already have an application waiting for this club. View it under Memberships.");
    const email = contactEmail(input.email);
    if (!PAYMENT_METHODS.includes(input.payment)) throw new Error("Select a payment preference.");
    const row = {
      clubKey: input.clubKey, householdId: forOther ? (input.matchEvidence ? input.currentMembershipId : null) : input.householdId, requesterHouseholdId: requesterId, date, people, email,
      ...(forOther ? { recipientName, recipientExisting: input.recipientExisting, recipientNumber: officeText(input.recipientNumber ?? "", "the membership number", 200, true), currentMembershipId: input.currentMembershipId || "", ...(input.matchEvidence ? { matchEvidence: input.matchEvidence } : {}) } : {}),
      action: input.action, plan: input.plan, years: input.years, region: input.region,
      phone: contactPhone(input.phone, true),
      address: officeText(input.address, "a shared mailing address", 500),
      state: officeText(input.state, "a state or province", 100),
      country: officeText(input.country, "a country", 100),
      rabbitry: officeText(input.rabbitry, "a rabbitry name", 200, true),
      committee: input.committee === true, directoryListing: input.directoryListing === true,
      notes: officeText(input.notes ?? "", "a note", 1000, true),
      payment: input.payment, consent: input.consent === true, status: "Pending review", paymentStatus: "Not recorded",
    };
    if (input.clubKey === "breed" && (input.region === "Domestic") !== /^(usa|us|united states|united states of america)$/i.test(row.country)) throw new Error("The country does not match the membership fee schedule. Contact the club secretary.");
    row.amount = applicationAmount(db, row);
    row.clubName = club.name;
    row.id = nextId(db, "J");
    db.applications.push(row);
    return row;
  }
  function reviewMembership(db, key, id, decision, payment, date) {
    const a = clubApplications(db, key).find((r) => r.id === id);
    if (!a || a.status !== "Pending review") throw new Error("Select a pending application belonging to this club.");
    if (!["Approved", "Declined"].includes(decision)) throw new Error("Choose Approved or Declined.");
    officeDate(date);
    if (decision === "Declined") { a.status = decision; a.reviewedOn = date; return a; }
    const extension = !!a.recipientExisting && a.recipientExisting !== "no" && (a.action === "renew" || !!a.matchEvidence);
    const ageError = extension ? "" : ageEligibilityError(a.people, date);
    if (ageError) throw new Error(ageError);
    const recorded = a.paymentStatus === "Recorded" && db.payments.find((p) => p.applicationId === a.id && p.clubKey === key);
    if (a.paymentStatus === "Recorded" && !recorded && key === "breed") throw new Error("The recorded payment is missing. Review this application before approving.");
    if (!recorded && (!payment || !["PayPal", "Venmo", "Zelle", "Check", "Cash", "No fee"].includes(payment.method))) throw new Error("Record the payment method before approving.");
    if (!Number.isFinite(a.amount) || a.amount < 0 || (!recorded && a.amount > 0 && payment.method === "No fee") || (recorded && recorded.amount !== a.amount)) throw new Error("Record payment for the full dues amount before approving.");
    const ref = recorded ? recorded.ref : officeText(payment.ref, "a payment reference (or no-fee reason)", 200);
    let h = a.householdId && db.households.find((r) => r.id === a.householdId);
    if (a.recipientExisting && a.recipientExisting !== "no") {
      const matches = a.matchEvidence ? findMembershipMatches(db, key, a.matchEvidence) : [];
      const matchedId = matches.length === 1 && matches[0].person.name === a.recipientName && matches[0].household.id === a.currentMembershipId ? a.currentMembershipId : "";
      const target = payment?.targetHouseholdId || matchedId;
      if (!target) throw new Error("Select the correct membership or confirm a new membership before approving.");
      if (target === "new") {
        if (a.recipientExisting === "yes" || a.action === "renew") throw new Error("Choose the existing membership for this renewal.");
      } else {
        h = db.households.find((row) => row.id === target);
        if (!h || !h.people.some((p) => p.name.trim().toLowerCase() === a.recipientName.toLowerCase())) throw new Error("The selected membership must include the named recipient. Resolve the match before approving.");
        if (key !== "breed" && !db.showClubs.find((c) => c.id === key).members.some((m) => m.householdId === h.id)) throw new Error("The selected membership is not in this host club.");
      }
    }
    if (h && a.recipientExisting && applicationAmount(db, Object.assign({}, a, { householdId: h.id })) !== a.amount) throw new Error("The dues need review for this membership before approval.");
    if (key === "breed") {
      if (![1, 3].includes(a.years)) throw new Error("Choose a supported membership term before approval.");
      if (h?.active && !h.expires) throw new Error("This membership has no expiration date. Review it before accepting a renewal.");
      if (extension && (!h || h.plan !== a.plan || (h.region || "Domestic") !== a.region || !h.expires)) throw new Error("Confirm the recipient's current membership plan, region and expiration before approving.");
      if (h?.active && h.expires && h.expires >= date && a.action !== "renew") throw new Error("This membership is current. Use a renewal so its existing time is preserved.");
      const error = membershipPeopleError(a.plan, extension ? h.people : a.people);
      if (error) throw new Error(error);
      if (!extension && h?.people.some((p) => !a.people.some((next) => next.name === p.name) &&
          (db.registrations.some((r) => r.exhibitorId === p.id) || db.pointEntries.some((r) => r.personId === p.id)))) throw new Error("Keep people with linked show entries or points on this membership; contact details and historical links must be preserved.");
      if (!h) {
        h = { id: nextId(db, "H"), joined: date, notes: "", active: true };
        db.households.push(h);
      }
      a.householdId = h.id;
      if (recorded) recorded.householdId = h.id;
      const existing = a.action === "renew" ? h.expires : null;
      a.expires = membershipExpiry(date, a.years, existing);
      if (extension) Object.assign(h, { expires: a.expires, active: true });
      else Object.assign(h, { name: a.people.length > 1 ? a.people[0].name.split(" ").pop() + " household" : a.people[0].name,
        plan: a.plan, region: a.region, email: a.email, phone: a.phone, address: a.address, state: a.state, expires: a.expires, active: true,
        people: a.people.map((p) => Object.assign({}, p, { id: h.people?.find((old) => old.name === p.name)?.id || nextId(db, "PERSON") })) });
      if (!recorded) addPayment(db, { date, kind: "Membership", householdId: h.id, clubKey: key, applicationId: a.id, amount: a.amount, method: payment.method, ref, note: a.plan + " membership" });
    } else {
      const c = db.showClubs.find((r) => r.id === key);
      if (extension && !h) throw new Error("Confirm the existing host club membership before approving.");
      if (!h) {
        h = { id: nextId(db, "H"), name: a.people[0].name, plan: "Complimentary", joined: date, notes: "", active: false, people: a.people.map((p) => Object.assign({}, p, { id: nextId(db, "PERSON") })) };
        db.households.push(h);
      }
      const prior = c.members.find((r) => r.householdId === h.id);
      if (prior?.expires >= date && a.action !== "renew") throw new Error("This membership is current. Use a renewal so its existing time is preserved.");
      if (extension && !prior) throw new Error("Confirm the existing host club membership before approving.");
      a.householdId = h.id;
      const base = a.action === "renew" && prior?.expires > date ? prior.expires : date;
      const d = new Date(base + "T12:00:00Z");
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      a.expires = d.toISOString().slice(0, 10);
      if (extension) c.members.filter((r) => r.householdId === a.householdId).forEach((r) => { r.expires = a.expires; });
      else {
        c.members = c.members.filter((r) => r.householdId !== a.householdId);
        a.people.forEach((p, i) => c.members.push({ id: `${a.id}-${i + 1}`, householdId: a.householdId, name: p.name, division: p.division, dob: p.dob, email: a.email, phone: a.phone, address: a.address, role: "Member", expires: a.expires, applicationId: a.id }));
      }
      db.clubPayments.push({ id: nextId(db, "CP"), clubKey: key, householdId: a.householdId, applicationId: a.id, date, amount: a.amount, method: payment.method, ref, kind: "Membership" });
    }
    Object.assign(a, { status: "Approved", paymentStatus: "Recorded", reviewedOn: date, paymentRef: ref });
    return a;
  }

  function simulateCardPayment(db, kind, id, payer, beneficiary, date) {
    officeDate(date);
    payer = personName(payer);
    beneficiary = officeText(beneficiary, "who the payment is for", 200);
    if (kind === "Membership") {
      const a = clubApplications(db, "breed").find((row) => row.id === id);
      if (!a || a.status !== "Pending review" || a.payment !== "Card (demo)" || a.paymentStatus === "Recorded" || db.payments.some((p) => p.applicationId === id)) throw new Error("This application cannot receive a simulated card payment.");
      if (!Number.isFinite(a.amount) || a.amount <= 0) throw new Error("This application has no amount to pay.");
      if (!a.people.some((p) => p.name.trim().toLowerCase() === beneficiary.toLowerCase())) throw new Error("The person must match someone covered by this application. Choose the correct application or contact the secretary.");
      const payment = addPayment(db, { date, kind, householdId: a.householdId, clubKey: "breed", applicationId: id, amount: a.amount, method: "Card (demo)", ref: "Demo-" + id, payer, beneficiary, note: "Simulated payment by " + payer + " for " + beneficiary });
      Object.assign(a, { paymentStatus: "Recorded", paymentRef: payment.ref });
      return payment;
    }
    if (kind === "Sanction") {
      const e = db.events.find((row) => row.id === id);
      if (!e || e.status !== "requested" || e.paid || e.paymentMethod !== "Card (demo)" || db.payments.some((p) => p.eventId === id)) throw new Error("This request cannot receive a simulated card payment.");
      if (e.beneficiary && e.beneficiary.trim().toLowerCase() !== beneficiary.toLowerCase()) throw new Error("The name must match who this request is for. Choose the correct request or contact the secretary.");
      const amount = eventTotal(db.club, e);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("This request has no amount to pay.");
      const payment = addPayment(db, { date, kind, eventId: id, amount, method: "Card (demo)", ref: "Demo-" + id, payer, beneficiary, note: "Simulated payment by " + payer + " for " + beneficiary });
      e.paid = true;
      return payment;
    }
    throw new Error("Choose a membership or sanction request.");
  }

  function pointFields(db, input, checkEligibility = true) {
    const h = db.households.find((r) => r.id === input.householdId);
    const person = h?.people.find((r) => r.id === input.personId);
    if (!person) throw new Error("Choose a member and exhibitor belonging to this breed club.");
    if (!POINT_CATEGORIES.includes(input.category) || !["Open", "Youth"].includes(input.division) ||
        !["Black", "Blue"].includes(input.variety) || !["Show", "Nationals", "Convention"].includes(input.eventType)) throw new Error("Choose a category, Open/Youth, variety and event type.");
    const date = officeDate(input.date);
    const sanction = db.sanctions.find((s) => s.number === input.sanctionNumber);
    const event = sanction && db.events.find((e) => e.id === sanction.eventId);
    if (!event || event.date !== date || sanction.type !== input.division || event.status !== "sanctioned") throw new Error("Choose an issued sanction matching this date and Open/Youth division.");
    if (!Number.isFinite(input.points) || input.points < 0) throw new Error("Enter nonnegative, club-reviewed points from the source report.");
    if (!["Draft", "Reviewed"].includes(input.status)) throw new Error("Choose Draft or Reviewed.");
    if (!Number.isSafeInteger(input.rabbitCount) || input.rabbitCount < 1 || !Number.isSafeInteger(input.exhibitorCount) || input.exhibitorCount < 1) throw new Error("Enter positive whole rabbit and exhibitor counts from the report.");
    if (checkEligibility && input.status === "Reviewed") {
      if (!h.active || h.joined > date || (h.expires && h.expires < date)) throw new Error("Membership eligibility on the show date needs secretary review before points can be marked Reviewed.");
      if (input.division === "Youth" && (!person.dob || ageOn(person.dob, date) >= 19)) throw new Error("Youth points require an exhibitor younger than 19 on the show date.");
      if (input.category === "Quality Points" && (input.rabbitCount < 5 || input.exhibitorCount < 3)) throw new Error("RRCA Quality Points require at least 5 rabbits and 3 exhibitors.");
    }
    return {
      householdId: h.id, personId: person.id, date, sanctionNumber: sanction.number,
      show: event.club + " / " + sanction.show, division: input.division, variety: input.variety,
      category: input.category, eventType: input.eventType, points: input.points, status: input.status,
      rabbitCount: input.rabbitCount, exhibitorCount: input.exhibitorCount,
      ear: officeText(input.ear, "an ear number", 100),
      award: officeText(input.award, "a placement or award", 100),
      source: officeText(input.source, "the report / score-sheet reference", 300),
    };
  }
  function savePointEntry(db, input, id, onDate = TODAY) {
    const fields = pointFields(db, input);
    officeDate(onDate);
    if (fields.status === "Reviewed" && fields.date > onDate) throw new Error("Points can be saved after the show has taken place.");
    const existing = id && db.pointEntries.find((r) => r.id === id);
    if (id && !existing) throw new Error("Points record not found.");
    if (db.pointEntries.some((r) => r.id !== id && r.personId === fields.personId && r.ear.toUpperCase() === fields.ear.toUpperCase() &&
        r.sanctionNumber === fields.sanctionNumber && r.category === fields.category)) throw new Error("This rabbit already has a points row for that sanction and category. Edit the existing row.");
    if (existing) { Object.assign(existing, fields); return existing; }
    const row = Object.assign({ id: nextId(db, "PT") }, fields);
    db.pointEntries.push(row);
    return row;
  }
  function pointsLedger(db, filters = {}) {
    const rows = db.pointEntries.filter((r) => (!filters.householdId || r.householdId === filters.householdId) &&
      (!filters.personId || r.personId === filters.personId) && (!filters.category || r.category === filters.category) &&
      (!filters.division || r.division === filters.division) && (!filters.variety || r.variety === filters.variety) &&
      (!filters.eventType || r.eventType === filters.eventType) &&
      (!filters.year || (r.date >= `${filters.year}-07-01` && r.date <= `${Number(filters.year) + 1}-06-30`)) &&
      (filters.includeDrafts || r.status === "Reviewed"))
      .slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const totals = new Map();
    return rows.map((r) => {
      const key = [r.personId, r.division, r.category].join("|");
      const total = (totals.get(key) || 0) + (r.status === "Reviewed" ? r.points : 0);
      totals.set(key, total);
      return Object.assign({}, r, { runningTotal: total });
    });
  }
  function standings(db, { category = "Sweepstakes", year, division = "Open", variety = "" } = {}) {
    if (!POINT_CATEGORIES.includes(category)) throw new Error("Choose a points category.");
    const people = new Map(db.households.flatMap((h) => h.people.map((p) => [p.id, { name: p.name, state: h.state || "", householdId: h.id }])));
    const rows = pointsLedger(db, { category, year: String(year ?? db.club.pointsYear), division, variety });
    const groups = new Map();
    for (const r of rows) {
      const key = category === "Rabbit of the Year" ? r.personId + "|" + r.ear.toUpperCase() : r.personId;
      const who = people.get(r.personId) || { name: r.personId, state: "", householdId: r.householdId };
      const g = groups.get(key) || { personId: r.personId, householdId: who.householdId, name: who.name, state: who.state, ear: r.ear, sanctions: new Set(), total: 0, bob: 0, bos: 0, bobPoints: 0, bosPoints: 0, rabbitCounts: new Map() };
      g.sanctions.add(r.sanctionNumber);
      g.total += r.points;
      if (r.award === "BOB") { g.bob += 1; g.bobPoints += r.points; }
      if (r.award === "BOS") { g.bos += 1; g.bosPoints += r.points; }
      g.rabbitCounts.set(r.ear, (g.rabbitCounts.get(r.ear) || 0) + 1);
      groups.set(key, g);
    }
    const list = [...groups.values()].map(({ sanctions, rabbitCounts, ...g }) => ({ ...g, shows: sanctions.size,
      rabbits: [...rabbitCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    let place = 0, last;
    for (const g of list) { if (g.total !== last) { place += 1; last = g.total; } g.place = place; }
    return list;
  }
  function saveHostContact(db, key, kind, input, id) {
    const c = db.showClubs.find((r) => r.id === key);
    if (!c || !["judges", "officers"].includes(kind)) throw new Error("Choose a host club and Judges or Officers.");
    const fields = { name: personName(input.name), email: contactEmail(input.email),
      phone: contactPhone(input.phone, true),
      bio: officeText(input.bio, kind === "judges" ? "a short judge bio" : "an officer role", 1000, true) };
    const existing = id && c[kind].find((r) => r.id === id);
    if (id && !existing) throw new Error("That contact does not belong to this club.");
    if (existing) {
      if (kind === "judges" && existing.email.toLowerCase() !== fields.email.toLowerCase()) existing.demoEmailVerified = false;
      Object.assign(existing, fields);
      return existing;
    }
    const row = Object.assign({ id: nextId(db, "HC") }, fields);
    c[kind].push(row);
    return row;
  }
  function addJudgingDate(db, key, input) {
    const c = db.showClubs.find((r) => r.id === key);
    if (!c || !c.judges.some((j) => j.id === input.judgeId)) throw new Error("Choose a judge from this club's directory.");
    const row = { judgeId: input.judgeId, date: officeDate(input.date), show: officeText(input.show, "a show name", 200) };
    if (c.judgingHistory.some((r) => r.judgeId === row.judgeId && r.date === row.date && r.show === row.show)) throw new Error("This judging date is already recorded.");
    row.id = nextId(db, "JD");
    c.judgingHistory.push(row);
    return row;
  }
  function votingLink(value) {
    const urlText = officeText(value, "a voting link", 2000, true);
    if (urlText) {
      let url;
      try { url = new URL(urlText); } catch { throw new Error("Enter a complete HTTPS voting URL."); }
      if (url.protocol !== "https:") throw new Error("Voting links must use HTTPS.");
    }
    return urlText;
  }
  function paymentLink(value, label) {
    const text = officeText(value ?? "", `a ${label} link`, 2000, true);
    if (text) {
      let url;
      try { url = new URL(text); } catch { throw new Error(`Enter a complete HTTPS ${label} link.`); }
      if (url.protocol !== "https:") throw new Error(`${label} links must use HTTPS.`);
    }
    return text;
  }
  function savePaymentSettings(db, input) {
    const payLinks = Object.fromEntries(["PayPal", "Venmo", "Zelle"].map((m) => [m, paymentLink(input[m], m)]));
    const checkTo = officeText(input.checkTo ?? "", "who checks are payable to", 200);
    const mail = officeText(input.mail ?? "", "a mailing address for checks", 300);
    Object.assign(db.club, { payLinks, checkTo });
    db.club.secretary.mail = mail;
    return db.club;
  }
  function paymentMethods(club) { return PAYMENT_METHODS.filter((m) => m === "Check" || club.payLinks?.[m]); }
  function saveHostSettings(db, key, input) {
    const c = db.showClubs.find((r) => r.id === key);
    if (!c) throw new Error("Choose a host club.");
    const dues = Object.fromEntries(["Individual", "Youth", "Family"].map((p) => {
      const amount = input[p];
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Enter nonnegative annual dues for every plan.");
      return [p, amount];
    }));
    const votingUrl = votingLink(input.votingUrl);
    const entryFee = input.entryFee === undefined ? c.entryFee : input.entryFee;
    if (entryFee !== undefined && (!Number.isFinite(entryFee) || entryFee < 0)) throw new Error("Enter a nonnegative entry fee per rabbit per show.");
    Object.assign(c, { dues, votingUrl });
    if (entryFee !== undefined) c.entryFee = entryFee;
    return c;
  }
  function entryBalance(db, registration) {
    const club = db.showClubs.find((c) => c.id === registration.showClubId);
    if (!club || !Number.isFinite(club.entryFee) || registration.status === "Withdrawn") return null;
    const entries = registration.rabbits.reduce((n, rabbit) => n + rabbit.shows.length, 0);
    const owed = Math.round(club.entryFee * entries * 100) / 100, paid = registration.entryPayment?.amount || 0;
    return { entries, owed, paid, due: Math.max(0, Math.round((owed - paid) * 100) / 100) };
  }
  function recordEntryPayment(db, clubId, id, input, date) {
    const r = db.registrations.find((r) => r.id === id && r.showClubId === clubId);
    if (!r || r.status === "Withdrawn") throw new Error("Choose an active registration belonging to this host club.");
    if (r.entryPayment) throw new Error("Payment is already recorded for this entry.");
    if (!Number.isFinite(input.amount) || input.amount <= 0 || !["Cash", "Check", "PayPal", "Venmo", "Zelle"].includes(input.method)) throw new Error("Enter a positive received amount and a payment method.");
    const payment = { date: officeDate(date), amount: input.amount, method: input.method, ref: officeText(input.ref, "a payment reference", 200) };
    r.entryPayment = payment;
    return r;
  }
  function simulateStripeEntryPayment(db, householdId, id, date) {
    const r = db.registrations.find((entry) => entry.id === id && entry.householdId === householdId);
    if (!r || r.status === "Withdrawn") throw new Error("Choose an active registration for your household.");
    if (r.entryPayment) throw new Error("Payment is already recorded for this entry.");
    const balance = entryBalance(db, r);
    if (!balance || balance.due <= 0) throw new Error("There is no entry fee due for this registration.");
    r.entryPayment = { date: officeDate(date), amount: balance.due, method: "Stripe (demo)", ref: "Demo-" + r.id };
    return r;
  }

  function feeFor(club, event, show) {
    if (show.type === "Open") return club.fees.open;
    return event.shows.some((s) => s.type === "Open") ? 0 : club.fees.youth;
  }

  function eventTotal(club, event) {
    return event.shows.reduce((t, s) => t + feeFor(club, event, s), 0);
  }

  function nextId(db, letter) {
    db.seq += 1;
    return letter + db.seq;
  }

  function issueSanctions(db, event, onDate) {
    if (event.status !== "requested" || !event.paid) throw new Error("Record the payment before approving this request.");
    event.status = "sanctioned";
    event.issuedOn = onDate;
    for (const s of event.shows) {
      db.sanctions.push({
        id: nextId(db, "S"),
        eventId: event.id,
        show: s.name,
        type: s.type,
        arba: s.arba,
        prefix: db.club.prefix,
        number: db.club.prefix + s.arba,
        fee: feeFor(db.club, event, s),
        issuedOn: onDate,
      });
    }
  }

  function addPayment(db, p) {
    const pay = Object.assign({ id: nextId(db, "P") }, p);
    db.payments.push(pay);
    return pay;
  }

  const demoBreedContacts = {
    "demo-meadow": { secretary: { name: "Avery Brooks", email: "secretary@meadow-breed.example" }, president: { name: "Cameron Lane", email: "president@meadow-breed.example" } },
    "demo-highland": { secretary: { name: "Parker Ellis", email: "secretary@highland-breed.example" }, president: { name: "Reese Morgan", email: "president@highland-breed.example" } },
  };

  function seedHostBreedClubs() {
    const shows = [
      { key: "GL", club: "Great Lakes Rabbit & Cavy Club", city: "Coldwater", state: "MI", date: "2026-07-11",
        shows: [{ name: "Open A", type: "Open", arba: "YOA0951" }, { name: "Youth A", type: "Youth", arba: "YYA0952" }, { name: "Youth B", type: "Youth", arba: "YYA0954" }] },
      { key: "GB", club: "Golden Bear Rabbit Fanciers", city: "Dixon", state: "CA", date: "2026-10-03",
        shows: [{ name: "Open A", type: "Open", arba: "XOA2817" }, { name: "Open B", type: "Open", arba: "XOA2819" }, { name: "Youth A", type: "Youth", arba: "XYA2818" }] },
    ];
    return [
      { id: "demo-meadow", name: "Meadow Rabbit Breed Club", abbr: "MRBC", prefix: "MD" },
    ].map((breed) => {
      const events = shows.map((show) => ({
        id: `${breed.id}-${show.key}`, club: show.club, city: show.city, state: show.state, date: show.date,
        shows: show.shows.map((s) => ({ ...s })), status: "sanctioned", paid: true, report: "pending", reportOn: null,
      }));
      const sanctions = events.flatMap((event) => event.shows.map((show) => ({
        eventId: event.id, arba: show.arba, number: breed.prefix + show.arba,
      })));
      return { ...breed, secretary: { ...demoBreedContacts[breed.id].secretary }, president: { ...demoBreedContacts[breed.id].president }, events, sanctions };
    });
  }

  function reportBreedClubs(db) {
    return [{ id: "breed", name: db.club.name, abbr: db.club.abbr, secretary: db.club.secretary, president: db.club.president, events: db.events, sanctions: db.sanctions }, ...db.demoBreedClubs];
  }

  function reportContext(db, eventId) {
    for (const breed of reportBreedClubs(db)) {
      const event = breed.events.find((e) => e.id === eventId);
      if (event) return { breed, event };
    }
    return null;
  }

  function addHostReportExamples(db) {
    if (db.hostReportExamplesVersion === 1) return;
    const host = db.showClubs.find((c) => c.name === "Great Lakes Rabbit & Cavy Club");
    const meadow = db.demoBreedClubs.find((b) => b.id === "demo-meadow");
    if (!host || !meadow || db.club.abbr !== "RRCA") return;
    const eventId = "DEMO-RRCA-GL2", sanctionId = "DEMO-RRCA-S-GL2", paymentId = "DEMO-RRCA-P-GL2", arba = "ZOA9047";
    const examples = [
      ["GL2", "2026-03-14", "Kalamazoo", "XOA9041", "processed"],
      ["GL3", "2026-05-09", "Lansing", "XOA9042", "pending"],
      ["GL4", "2026-08-15", "Jackson", "XOA9043", "pending"],
      ["GL5", "2026-10-17", "Grand Rapids", "XOA9044", "pending"],
    ];
    if (db.events.some((e) => e.id === eventId || e.shows.some((s) => s.arba === arba)) ||
        db.sanctions.some((s) => s.id === sanctionId || s.number === db.club.prefix + arba) ||
        db.payments.some((p) => p.id === paymentId) ||
        examples.some(([key, , , number]) => meadow.events.some((e) => e.id === `demo-meadow-${key}`) ||
          meadow.sanctions.some((s) => s.number === meadow.prefix + number))) throw new Error("Cannot add example shows because their identifiers are already in use.");
    const show = { name: "Open A", type: "Open", arba };
    db.events.push({ id: eventId, club: host.name, city: "Lansing", state: "MI", date: "2026-09-19",
      secretary: host.secretary, secEmail: host.email, requestedBy: "Morgan Ellis", requesterEmail: "morgan.ellis@example.com",
      source: "Portal", receivedOn: "2026-08-15", status: "sanctioned", paid: true, issuedOn: "2026-08-20",
      report: "processed", reportOn: "2026-10-01", reminders: [], shows: [show] });
    db.sanctions.push({ id: sanctionId, eventId, show: show.name, type: show.type, arba, prefix: db.club.prefix,
      number: db.club.prefix + arba, fee: db.club.fees.open, issuedOn: "2026-08-20" });
    db.payments.push({ id: paymentId, date: "2026-08-19", kind: "Sanction", eventId, amount: db.club.fees.open,
      method: "Check", ref: "DEMO-GL2", note: host.name });
    for (const [key, date, city, number, report] of examples) {
      const id = `demo-meadow-${key}`;
      const show = { name: "Open A", type: "Open", arba: number };
      const event = { id, club: host.name, city, state: "MI", date, shows: [show], status: "sanctioned", paid: true,
        report, reportOn: report === "processed" ? date : null };
      if (key === "GL3") event.reportDelivery = { on: "2026-05-10", by: host.secretary, fromClubId: host.id, toClub: meadow.abbr, kind: "csv", simulated: true };
      if (key === "GL4") event.reportHandoffOverride = { status: "issue", source: "host", on: "2026-08-16", by: host.secretary, note: "Delivery needs checking." };
      meadow.events.push(event);
      meadow.sanctions.push({ eventId: id, arba: number, number: meadow.prefix + number });
    }
    db.hostReportExamplesVersion = 1;
  }

  function ensureWorkspaces(db) {
    if (db.club && !db.club.payLinks) Object.assign(db.club, { payLinks: { ...DEFAULT_PAY_LINKS }, checkTo: db.club.name });
    if (db.demoBreedClubs === undefined) db.demoBreedClubs = seedHostBreedClubs();
    if (db.club?.abbr === "RRCA" && db.club.president === undefined) db.club.president = { name: "Morgan Bell", email: "president@rrca.example" };
    for (const breed of db.demoBreedClubs) {
      const contacts = demoBreedContacts[breed.id];
      if (contacts) {
        if (breed.secretary === undefined) breed.secretary = { ...contacts.secretary };
        if (breed.president === undefined) breed.president = { ...contacts.president };
      }
    }
    if (!db.showClubs) {
      const clubs = [...new Map(db.events.map((e) => [e.club, e])).values()];
      db.showClubs = clubs.map((e, i) => ({
        id: "SC" + (i + 1), name: e.club, secretary: e.secretary, email: e.secEmail,
        members: [
          { id: "SC" + (i + 1) + "-1", name: e.secretary, email: e.secEmail, role: "Secretary", expires: "2027-12-31" },
          { id: "SC" + (i + 1) + "-2", name: "Morgan Hale", email: "morgan.sc" + (i + 1) + "@example.com", role: "Member", expires: "2027-12-31" },
        ],
      }));
    }
    if (!db.showCatalog) {
      db.showCatalog = [
        { id: "CAT1", club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-12-12", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com", shows: [{ name: "Open A", type: "Open", arba: "ZOA0711" }, { name: "Open B", type: "Open", arba: "ZOA0712" }, { name: "Youth A", type: "Youth", arba: "ZYA0713" }, { name: "Full Arch Frenzy", type: "Open", arba: "ZOS0714" }] },
        { id: "CAT2", club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2027-01-09", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com", shows: [{ name: "Open A", type: "Open", arba: "YOA3201" }, { name: "Youth A", type: "Youth", arba: "YYA3202" }] },
        { id: "CAT3", club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2027-01-23", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com", shows: [{ name: "Open A", type: "Open", arba: "YOA3020" }, { name: "Battle of the Blues", type: "Open", arba: "YOS3021" }] },
      ];
    }
    if (db.breeders === undefined) db.breeders = [];
    if (db.clubOffice === undefined) db.clubOffice = { inquiries: [], minutes: [] };
    if (db.registrations === undefined) db.registrations = [];
    if (db.applications === undefined) db.applications = [];
    if (db.clubPayments === undefined) db.clubPayments = [];
    if (db.pointEntries === undefined) db.pointEntries = [];
    for (const c of db.showClubs) {
      if (c.judges === undefined) c.judges = [];
      if (c.judgingHistory === undefined) c.judgingHistory = [];
      if (c.officers === undefined) c.officers = [];
      if (c.votingUrl === undefined) c.votingUrl = "";
    }
    if (db.memberResults === undefined) db.memberResults = [
      { ex: "Jordan Avery", div: "Open", pts: 487, place: "5th", shows: 4, origin: "seed",
        list: [["2026-10-03", "Golden Bear RF · Open B", "BOB", "Senior Doe · AV-21"], ["2026-09-26", "Prairie Wind RC · Battle of the Blues", "BOS", "Senior Buck · AV-09"], ["2026-08-01", "North Woods RC · Open A", "2nd", "Junior Doe · AV-30"]],
        rabbits: [["AV-21", "Senior Doe", "Black", "3 BOB", 196], ["AV-09", "Senior Buck", "Blue", "BOS · 2nd × 3", 171], ["AV-30", "Junior Doe", "Black", "2nd × 2", 120]] },
      { ex: "Lily Avery", div: "Youth", pts: 318, place: "2nd", shows: 3, origin: "seed",
        list: [["2026-09-26", "Prairie Wind RC · Youth A", "BOB", "Senior Doe · LA-12"], ["2026-09-12", "Keystone RB · Youth B", "1st", "Junior Buck · LA-15"], ["2026-07-11", "Great Lakes RCC · Youth A", "BOS", "Senior Doe · LA-12"]],
        rabbits: [["LA-12", "Senior Doe", "Black", "2 BOB · 1 BOS", 210], ["LA-15", "Junior Buck", "Blue", "1st × 2", 108]] },
    ];
    if (db.clubBusiness === undefined) db.clubBusiness = [
      { id: "CB1", title: "Member survey: 2027 nationals location", detail: "Anonymous · closes Nov 30", action: "Answer", origin: "seed" },
      { id: "CB2", title: "Officer election: Secretary & Treasurer", detail: "Secret ballot · closes Dec 15", action: "Vote", origin: "seed" },
      { id: "CB3", title: "Announcement", detail: "Winter newsletter deadline is Dec 1. Send photos to the editor.", action: "", origin: "seed" },
    ];
    return db;
  }

  function validateDatabase(db) {
    const arrays = ["households", "payments", "events", "sanctions", "exhibitors", "orphanReports", "audit"];
    if (!db || db.version !== 1 || !Number.isSafeInteger(db.seq) || db.seq < 0 || !db.club || typeof db.club.adminName !== "string" ||
        typeof db.club.abbr !== "string" || !db.club.secretary || !db.club.fees ||
        !Number.isFinite(db.club.fees.open) || !Number.isFinite(db.club.fees.youth) ||
        !db.standings || !Array.isArray(db.standings.Open) || !Array.isArray(db.standings.Youth) ||
        arrays.some((key) => !Array.isArray(db[key]))) throw new Error("Not a complete Club Hub data file. Required records or schema version are missing.");
    if (db.households.some((h) => !h || typeof h.id !== "string" || typeof h.name !== "string" || !Array.isArray(h.people) || h.people.some((p) => !p || typeof p.name !== "string")) ||
        db.events.some((e) => !e || typeof e.id !== "string" || typeof e.club !== "string" || !Array.isArray(e.shows) || e.shows.some((s) => !s || typeof s.arba !== "string")) ||
        arrays.filter((key) => !["households", "events"].includes(key)).some((key) => db[key].some((row) => !row || typeof row !== "object"))) throw new Error("The data file contains invalid membership, show or record rows.");
    if ((db.showClubs !== undefined && (!Array.isArray(db.showClubs) || db.showClubs.some((c) => !c || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.members)))) ||
        (db.showCatalog !== undefined && (!Array.isArray(db.showCatalog) || db.showCatalog.some((e) => !e || typeof e.id !== "string" || !Array.isArray(e.shows)))) ||
        (db.applications !== undefined && !Array.isArray(db.applications))) throw new Error("The data file contains invalid workspace records.");
    if (db.hostHistoryExamples !== undefined && (!Array.isArray(db.hostHistoryExamples) || db.hostHistoryExamples.some((r) =>
      !r || typeof r.club !== "string" || typeof r.date !== "string" || typeof r.reports !== "string" ||
      ["rabbits", "exhibitors", "registrations"].some((key) => !Number.isSafeInteger(r[key]) || r[key] < 0)))) throw new Error("Invalid example show-history records.");
    if (db.demoBreedClubs !== undefined && (!Array.isArray(db.demoBreedClubs) || db.demoBreedClubs.some((c) =>
      !c || typeof c.id !== "string" || !c.id || c.id === "breed" || typeof c.name !== "string" || !c.name ||
      typeof c.abbr !== "string" || !c.abbr || !Array.isArray(c.events) || !Array.isArray(c.sanctions) ||
      c.events.some((e) => !e || typeof e.id !== "string" || typeof e.club !== "string" || typeof e.date !== "string" ||
        typeof e.city !== "string" || typeof e.state !== "string" || !Array.isArray(e.shows) ||
        e.shows.some((s) => !s || typeof s.name !== "string" || typeof s.type !== "string" || typeof s.arba !== "string")) ||
      c.sanctions.some((s) => !s || typeof s.eventId !== "string" || typeof s.arba !== "string" || typeof s.number !== "string" ||
        !c.events.some((e) => e.id === s.eventId && e.shows.some((show) => show.arba === s.arba)))))) throw new Error("Invalid fictional breed-club show records.");
    if (db.breeders !== undefined && (!Array.isArray(db.breeders) || db.breeders.some((b) => !b ||
        ["id", "name", "rabbitry", "city", "state", "email", "phone", "source", "importedOn"].some((k) => typeof b[k] !== "string") ||
        b.origin !== "actual-public" || !b.name.trim() || !/^\S+@\S+\.\S+$/.test(b.email)) ||
        new Set(db.breeders.map((b) => b.id)).size !== db.breeders.length)) throw new Error("Breeders must be valid, uniquely identified actual public listings; breeder seed data is not accepted.");
    if ((db.memberResults !== undefined && (!Array.isArray(db.memberResults) || db.memberResults.some((r) => !r || typeof r.ex !== "string" || !Array.isArray(r.list) || !Array.isArray(r.rabbits)))) ||
        (db.clubBusiness !== undefined && (!Array.isArray(db.clubBusiness) || db.clubBusiness.some((r) => !r || typeof r.title !== "string" || typeof r.detail !== "string")))) throw new Error("Invalid member result or club business records.");
    ensureWorkspaces(db);
    const reportClubs = reportBreedClubs(db);
    const exampleEvents = db.demoBreedClubs.flatMap((c) => c.events);
    if (new Set(reportClubs.map((c) => c.id)).size !== reportClubs.length ||
        new Set(exampleEvents.map((e) => e.id)).size !== exampleEvents.length ||
        exampleEvents.some((e) => db.events.some((existing) => existing.id === e.id))) throw new Error("Duplicate breed-club or report event IDs.");
    for (const e of reportClubs.flatMap((c) => c.events)) {
      const r = e.reportHandoffOverride;
      if (r !== undefined) {
        if (!r || !["issue", "received"].includes(r.status) || !["host", "breed"].includes(r.source) || (r.source === "breed" && r.status !== "received")) throw new Error("Invalid manual report handoff status.");
        officeDate(r.on);
        officeText(r.by, "who updated the handoff", 200);
        officeText(r.note, "a handoff note", 1000);
      }
    }
    validateClubOffice(db);
    validateRegistrations(db);
    validatePortalRecords(db);
    return db;
  }

  function validatePortalRecords(db) {
    for (const [method, link] of Object.entries(db.club?.payLinks || {})) paymentLink(link, method);
    for (const key of ["applications", "clubPayments", "pointEntries"]) {
      if (!Array.isArray(db[key]) || db[key].some((r) => !r || typeof r.id !== "string") ||
          new Set(db[key].map((r) => r.id)).size !== db[key].length) throw new Error(`Invalid ${key} records or duplicate IDs.`);
    }
    for (const a of db.applications) {
      officeScope(db, a.clubKey || "breed");
      if (!Array.isArray(a.people) || !a.people.length || a.people.some((p) => !p || typeof p.name !== "string") ||
          ((a.clubKey || a.amount !== undefined) && (!Number.isFinite(a.amount) || a.amount < 0)) || !["Pending review", "Approved", "Declined"].includes(a.status) ||
          (a.householdId && !db.households.some((h) => h.id === a.householdId)) ||
          (a.requesterHouseholdId && !db.households.some((h) => h.id === a.requesterHouseholdId))) throw new Error("Invalid club membership application.");
    }
    for (const p of db.clubPayments) {
      if (!db.showClubs.some((c) => c.id === p.clubKey) || !Number.isFinite(p.amount) || p.amount < 0 ||
          !db.applications.some((a) => a.id === p.applicationId && a.clubKey === p.clubKey && a.householdId === p.householdId)) throw new Error("Invalid host club payment link.");
      officeDate(p.date);
    }
    const pointKeys = new Set();
    for (const p of db.pointEntries) {
      pointFields(db, p, false);
      const key = [p.personId, p.ear.toUpperCase(), p.sanctionNumber, p.category].join("|");
      if (pointKeys.has(key)) throw new Error("Duplicate rabbit/show/category points row.");
      pointKeys.add(key);
    }
    for (const c of db.showClubs) {
      if (["judges", "officers", "judgingHistory"].some((key) => !Array.isArray(c[key]))) throw new Error("Invalid host club contact/history records.");
      for (const kind of ["judges", "officers"]) {
        if (new Set(c[kind].map((r) => r.id)).size !== c[kind].length) throw new Error("Duplicate host contact IDs.");
        for (const r of c[kind]) {
          if (!r || typeof r.id !== "string") throw new Error("Invalid host contact.");
          for (const field of ["name", "email", "phone", "bio"]) officeText(r[field], "host contact details", field === "bio" ? 1000 : 254, field === "bio" || field === "phone");
          if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(r.email)) throw new Error("Invalid host contact email.");
          if (r.demoEmailVerified !== undefined && typeof r.demoEmailVerified !== "boolean") throw new Error("Invalid demo email verification status.");
        }
      }
      for (const r of c.judgingHistory) {
        if (!r || !c.judges.some((j) => j.id === r.judgeId)) throw new Error("Judging history must reference this club's judge.");
        officeDate(r.date);
        officeText(r.show, "a show name", 200);
      }
      if (c.dues !== undefined && (!c.dues || ["Individual", "Youth", "Family"].some((p) => !Number.isFinite(c.dues[p]) || c.dues[p] < 0))) throw new Error("Host dues need a nonnegative amount for every plan.");
      if (c.entryFee !== undefined && (!Number.isFinite(c.entryFee) || c.entryFee < 0)) throw new Error("Host entry fee must be a nonnegative amount.");
      votingLink(c.votingUrl);
    }
  }

  function officeScope(db, key) {
    if (key === "breed") return { workspace: "breed", clubId: db.club.abbr, name: db.club.name };
    const club = db.showClubs.find((c) => c.id === key);
    if (!club) throw new Error("Select a club on file for the secretary desk.");
    return { workspace: "show", clubId: club.id, name: club.name };
  }

  function officeText(value, label, maximum, optional = false) {
    if (typeof value !== "string" || (!optional && !value.trim()) || value.length > maximum) throw new Error(`Enter ${label} (${maximum} characters maximum).`);
    return value.trim();
  }

  function officeDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error("Enter a valid calendar date.");
    return value;
  }

  function officeFields(kind, input) {
    if (!input || typeof input !== "object") throw new Error("Enter a club secretary record.");
    const row = { date: officeDate(input.date) };
    if (kind === "inquiries") {
      row.from = officeText(input.from, "the sender's name", 200);
      row.email = officeText(input.email, "a reply email or leave it blank", 254, true);
      if (row.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(row.email)) throw new Error("Enter a valid reply email.");
      row.subject = officeText(input.subject, "an inquiry subject", 200);
      row.notes = officeText(input.notes, "inquiry notes", 10000, true);
      if (!["Open", "Resolved"].includes(input.status)) throw new Error("Select Open or Resolved for the inquiry.");
      row.status = input.status;
    } else if (kind === "minutes") {
      row.title = officeText(input.title, "a meeting title", 200);
      row.body = officeText(input.body, "meeting minutes", 20000);
    } else throw new Error("Select inquiries or minutes.");
    return row;
  }

  function officeRows(db, key, kind, publishedOnly = false) {
    const scope = officeScope(db, key);
    if (!["inquiries", "minutes"].includes(kind) || (publishedOnly && kind !== "minutes")) throw new Error("Select inquiries or minutes.");
    return db.clubOffice[kind].filter((r) => r.workspace === scope.workspace && r.clubId === scope.clubId && (!publishedOnly || r.published));
  }

  function saveOfficeRecord(db, key, kind, input, id) {
    const scope = officeScope(db, key), fields = officeFields(kind, input);
    if (kind === "inquiries") {
      personName(fields.from);
      contactEmail(fields.email, true);
    }
    const existing = id ? officeRows(db, key, kind).find((r) => r.id === id) : null;
    if (id && !existing) throw new Error("That record does not belong to this club.");
    if (existing?.published) throw new Error("Unshare these minutes before editing the draft.");
    if (existing) Object.assign(existing, fields);
    else {
      const row = Object.assign({ id: nextId(db, kind === "minutes" ? "M" : "I"), workspace: scope.workspace, clubId: scope.clubId }, fields);
      if (kind === "minutes") row.published = false;
      db.clubOffice[kind].push(row);
      return row;
    }
    return existing;
  }

  function shareMinutes(db, key, id, published) {
    const row = officeRows(db, key, "minutes").find((r) => r.id === id);
    if (!row || typeof published !== "boolean") throw new Error("Select this club's minutes and a valid sharing choice.");
    row.published = published;
    return row;
  }

  function validateClubOffice(db) {
    const office = db.clubOffice;
    if (!office || !Array.isArray(office.inquiries) || !Array.isArray(office.minutes)) throw new Error("Invalid club secretary records.");
    const ids = new Set();
    for (const kind of ["inquiries", "minutes"]) {
      for (const row of office[kind]) {
        if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id)) throw new Error("Club secretary records need unique IDs.");
        ids.add(row.id);
        const scope = officeScope(db, row.workspace === "breed" ? "breed" : row.clubId);
        if (row.workspace !== scope.workspace || row.clubId !== scope.clubId) throw new Error("Invalid secretary record club.");
        officeFields(kind, row);
        if (kind === "minutes" && typeof row.published !== "boolean") throw new Error("Minutes need an explicit sharing status.");
      }
    }
  }

  function resetDemoRecords(db) {
    if (db.registrations?.length) throw new Error("Data reset is disabled while show registrations exist. Export a full backup and use a separate data file to avoid losing linked entries.");
    if (db.applications?.length || db.pointEntries?.length || db.clubPayments?.length ||
        db.showClubs?.some((c) => c.judges?.length || c.officers?.length || c.judgingHistory?.length || c.dues || c.votingUrl)) throw new Error("Data reset is disabled while club applications, points or host duty records exist. Export a backup and use a separate demo file.");
    const seed = buildSeed();
    seed.breeders = structuredClone(db.breeders || []);
    if (db.breederSource) seed.breederSource = structuredClone(db.breederSource);
    if (db.clubOffice && (db.clubOffice.inquiries.length || db.clubOffice.minutes.length)) {
      seed.clubOffice = structuredClone(db.clubOffice);
      seed.club = structuredClone(db.club);
      seed.showClubs = structuredClone(db.showClubs);
      seed.seq = Math.max(seed.seq, db.seq);
    }
    return seed;
  }

  function entryEvent(db, id) {
    const event = db.showCatalog.find((e) => e.id === id);
    if (!event || !db.showClubs.some((c) => c.id === event.showClubId && c.name === event.club)) throw new Error("Select a show published by a participating host club.");
    return event;
  }
  function publishedHostEvents(db, date) {
    return db.showCatalog.filter((e) => e.date >= date &&
      db.showClubs.some((c) => c.id === e.showClubId && c.name === e.club)).slice().sort((a, b) => a.date.localeCompare(b.date));
  }
  function openEntryEvents(db, date) {
    return publishedHostEvents(db, date).filter((e) => e.entriesOpen === true);
  }
  function setEntriesOpen(db, eventId, clubId, open, date) {
    const event = db.showCatalog.find((e) => e.id === eventId), club = db.showClubs.find((c) => c.id === clubId);
    if (!event || !club || event.club !== club.name) throw new Error("This published show does not belong to the selected host club.");
    if (typeof open !== "boolean" || (open && event.date < date)) throw new Error("Only current or future shows can open entries.");
    event.showClubId = clubId;
    event.entriesOpen = open;
    return event;
  }
  function addDemoPublishedShows(db) {
    const examples = [
      ["CATD1", "Great Lakes Rabbit & Cavy Club", "Coldwater", "MI", "2026-12-19", [["Open A", "Open", "GLA9101"], ["Youth A", "Youth", "GLY9102"]]],
      ["CATD2", "Great Lakes Rabbit & Cavy Club", "Kalamazoo", "MI", "2027-02-13", [["Open A", "Open", "GLA9201"], ["Open B", "Open", "GLA9202"]]],
      ["CATD3", "Golden Bear Rabbit Fanciers", "Dixon", "CA", "2026-12-05", [["Open A", "Open", "GBA9101"], ["Youth A", "Youth", "GBY9102"]]],
      ["CATD4", "Golden Bear Rabbit Fanciers", "Sacramento", "CA", "2027-01-30", [["Open A", "Open", "GBA9201"], ["Open B", "Open", "GBA9202"]]],
    ];
    const used = new Set([...db.events, ...db.showCatalog].flatMap((e) => e.shows.map((s) => s.arba)));
    let complete = true;
    for (const [id, name, city, state, date, shows] of examples) {
      if (db.showCatalog.some((e) => e.id === id)) continue;
      const club = db.showClubs.find((c) => c.name === name);
      if (!club) {
        console.warn("Cannot add demo shows: host club not found:", name);
        complete = false;
        continue;
      }
      const newShows = shows.map(([show, type, preferred]) => {
        let arba = preferred;
        for (let i = 0; used.has(arba) && i < 10000; i++) arba = preferred.slice(0, 3) + String(i).padStart(4, "0");
        if (used.has(arba)) return null;
        used.add(arba);
        return { name: show, type, arba };
      });
      if (newShows.some((show) => !show)) {
        console.warn("Cannot add demo shows: no sample ARBA numbers available for", name);
        complete = false;
        continue;
      }
      db.showCatalog.push({ id, club: name, city, state, date, secretary: club.secretary, secEmail: club.email,
        showClubId: club.id, entriesOpen: true, shows: newShows });
    }
    return complete;
  }
  function registrationFields(db, event, input) {
    if (!input || typeof input !== "object") throw new Error("Enter an exhibitor and rabbits.");
    const household = db.households.find((h) => h.id === input.householdId);
    const person = household?.people.find((p) => p.id === input.exhibitorId);
    if (!person) throw new Error("Choose an exhibitor from your household.");
    const email = officeText(input.email, "a contact email", 254);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new Error("Enter a valid contact email.");
    if (!Array.isArray(input.rabbits) || !input.rabbits.length) throw new Error("Add at least one rabbit.");
    const pairs = new Set();
    const rabbits = input.rabbits.map((r) => {
      if (!r || typeof r !== "object") throw new Error("Enter valid rabbit details.");
      const ear = officeText(r.ear, "an ear / tattoo number", 100).toUpperCase();
      const breed = officeText(r.breed, "a breed", 100), variety = officeText(r.variety, "a variety", 100);
      const className = officeText(r.className, "a class", 100);
      if (!["Buck", "Doe"].includes(r.sex)) throw new Error("Choose Buck or Doe.");
      if (!Array.isArray(r.shows) || !r.shows.length) throw new Error("Select at least one show for every rabbit.");
      for (const number of r.shows) {
        const show = event.shows.find((s) => s.arba === number);
        if (!show) throw new Error("Select only shows published for this event.");
        if (show.type === "Youth" && (person.division !== "Youth" || !person.dob || ageOn(person.dob, event.date) >= 19)) throw new Error("Youth shows require a Youth exhibitor younger than 19 on the show date with a birthday on file.");
        const pair = ear + "\n" + number;
        if (pairs.has(pair)) throw new Error("The same rabbit cannot be entered twice in the same show.");
        pairs.add(pair);
      }
      return { ear, breed, variety, className, sex: r.sex, shows: [...r.shows] };
    });
    return { householdId: household.id, exhibitorId: person.id, exhibitor: person.name, email, rabbits };
  }
  function submitRegistration(db, eventId, input, date) {
    const event = entryEvent(db, eventId);
    if (!event.entriesOpen || event.date < date) throw new Error("Entries are closed for this show.");
    contactEmail(input.email);
    const fields = registrationFields(db, event, input);
    const previous = db.registrations.filter((r) => r.catalogId === eventId && r.exhibitorId === fields.exhibitorId && r.householdId === fields.householdId && r.status !== "Withdrawn");
    if (fields.rabbits.some((rabbit) => previous.some((r) => r.rabbits.some((old) => old.ear.trim().toUpperCase() === rabbit.ear && old.shows.some((s) => rabbit.shows.includes(s)))))) throw new Error("This exhibitor already has that rabbit entered in the same show. Withdraw the earlier registration before replacing it.");
    const submittedOn = officeDate(date);
    const row = Object.assign({ id: nextId(db, "REG"), catalogId: event.id, showClubId: event.showClubId, date: submittedOn, status: "Pending review", reviewNote: "" }, fields);
    db.registrations.push(row);
    return row;
  }
  function reviewRegistration(db, clubId, id, status, note) {
    const row = db.registrations.find((r) => r.id === id && r.showClubId === clubId);
    if (!row) throw new Error("That registration does not belong to this host club.");
    if (row.status === "Withdrawn" || !["Reviewed (demo)", "Needs correction"].includes(status)) throw new Error("Choose a review status for a non-withdrawn registration.");
    const reviewNote = officeText(note, "a review note", 2000, status !== "Needs correction");
    row.status = status;
    row.reviewNote = reviewNote;
    return row;
  }
  function withdrawRegistration(db, householdId, id) {
    const row = db.registrations.find((r) => r.id === id && r.householdId === householdId);
    if (!row || row.status === "Withdrawn") throw new Error("Select a current registration for your household.");
    row.status = "Withdrawn";
    return row;
  }
  function validateRegistrations(db) {
    if (!Array.isArray(db.registrations)) throw new Error("Invalid show registration records.");
    for (const e of db.showCatalog) {
      if (e.entriesOpen !== undefined && typeof e.entriesOpen !== "boolean") throw new Error("Show entry availability must be true or false.");
      if (e.entriesOpen || e.showClubId !== undefined) entryEvent(db, e.id);
    }
    const ids = new Set(), activeEntries = new Set();
    for (const r of db.registrations) {
      if (!r || typeof r.id !== "string" || !r.id || ids.has(r.id)) throw new Error("Show registrations need unique IDs.");
      ids.add(r.id);
      const event = entryEvent(db, r.catalogId);
      if (event.showClubId !== r.showClubId || !["Pending review", "Reviewed (demo)", "Needs correction", "Withdrawn"].includes(r.status)) throw new Error("Invalid show registration club or status.");
      const fields = registrationFields(db, event, r);
      if (r.status !== "Withdrawn") {
        for (const rabbit of fields.rabbits) for (const number of rabbit.shows) {
          const key = JSON.stringify([r.catalogId, r.householdId, r.exhibitorId, rabbit.ear, number]);
          if (activeEntries.has(key)) throw new Error("Duplicate active rabbit/show registration.");
          activeEntries.add(key);
        }
      }
      officeDate(r.date);
      officeText(r.reviewNote, "a review note", 2000, r.status !== "Needs correction");
      officeText(r.exhibitor, "an exhibitor name", 200);
      if (r.entryPayment !== undefined) {
        const p = r.entryPayment;
        if (!p || !Number.isFinite(p.amount) || p.amount <= 0 || !["Cash", "Check", "PayPal", "Venmo", "Zelle", "Stripe (demo)"].includes(p.method)) throw new Error("Invalid recorded entry payment.");
        officeDate(p.date);
        officeText(p.ref, "a payment reference", 200);
      }
    }
  }

  function handoffReport(db, eventId, showClubId, file, onDate) {
    const context = reportContext(db, eventId), event = context?.event;
    const club = db.showClubs.find((c) => c.id === showClubId);
    if (!event || !club || event.club !== club.name) throw new Error("This show does not belong to the selected host club.");
    if (event.date > onDate) throw new Error("Reports can be handed off after the show date.");
    if (!event.paid || event.status !== "sanctioned" || !context.breed.sanctions.some((s) => s.eventId === event.id)) throw new Error("The breed sanction must be paid and issued before this handoff.");
    if (event.report === "processed" || event.reportDelivery) throw new Error("This report is already received or processed.");
    const selectionOnly = file && ["csv", "ocr"].includes(file.kind) && file.name === undefined && file.size === undefined;
    if (!selectionOnly && (!file || typeof file.name !== "string" || !file.name.trim() || !Number.isFinite(file.size) || file.size <= 0)) throw new Error("Choose a nonempty show report file.");
    event.reportDelivery = { on: onDate, by: club.secretary, fromClubId: club.id, toClub: context.breed.abbr,
      ...(selectionOnly ? { kind: file.kind } : { filename: file.name, size: file.size }), simulated: true };
    delete event.reportHandoffOverride;
    return event.reportDelivery;
  }

  function reportReceived(event) {
    if (event.reportHandoffOverride) return event.reportHandoffOverride.status === "received";
    return !!event.reportDelivery || event.report === "processed";
  }

  function setReportHandoffStatus(db, eventId, clubId, status, note, onDate) {
    const context = reportContext(db, eventId), event = context?.event;
    const club = clubId === "breed" ? null : db.showClubs.find((c) => c.id === clubId);
    if (!event || (clubId === "breed" ? context.breed.id !== "breed" : !club || event.club !== club.name)) throw new Error("This show does not belong to the selected host club.");
    if (event.status !== "sanctioned" || !event.paid || !context.breed.sanctions.some((s) => s.eventId === event.id) || event.date > onDate) throw new Error("A paid, issued sanction and completed show are required.");
    if (!["issue", "received"].includes(status) || (clubId === "breed" && status !== "received")) throw new Error("Choose a valid handoff status.");
    const update = { status, source: club ? "host" : "breed", on: officeDate(onDate),
      by: officeText(club ? club.secretary : db.club.adminName, "who updated the handoff", 200),
      note: officeText(note, "a handoff note", 1000) };
    event.reportHandoffOverride = update;
    return update;
  }

  function buildSeed() {
    const db = {
      version: 1,
      seq: 1000,
      club: {
        name: "Rhinelander Rabbit Club of America",
        abbr: "RRCA",
        prefix: "RH",
        fees: { open: 12, youth: 4 },
        pointsYear: 2026,
        adminName: "Jordan Avery",
        payLinks: { ...DEFAULT_PAY_LINKS },
        checkTo: "Rhinelander Rabbit Club of America",
        secretary: { name: "Jordan Avery", email: "secretary@rrca.example", paypal: "paypal@rrca.example", mail: "PO Box 100, Logan, UT 84321" },
      },
      households: [],
      payments: [],
      events: [],
      sanctions: [],
      exhibitors: [],
      orphanReports: [],
      standings: { Open: [], Youth: [] },
      audit: [],
    };

    const H = (id, name, plan, joined, expires, email, phone, address, state, people, notes) =>
      db.households.push({ id, name, plan, joined, expires, email, phone: "202-" + phone, address, state, notes: notes || "", active: true,
        people: people.map((p, i) => ({ id: id + "-" + (i + 1), name: p[0], division: p[1], dob: p[2] || "" })) });

    H("H1", "Avery household", "Family", "2025-09-30", "2027-06-30", "avery.family@example.com", "555-0101", "12 Juniper Ln, Logan, UT 84321", "UT",
      [["Jordan Avery", "Adult"], ["Sam Avery", "Adult"], ["Lily Avery", "Youth", "2010-08-02"]], "$10 credit from an overpayment (late check).");
    H("H2", "Hartwell household", "Family", "2017-05-05", "2027-06-30", "hartwell.farm@example.com", "555-0102", "880 County Rd 9, Kenton, OH 43326", "OH",
      [["Ellis Hartwell", "Adult"], ["Mara Hartwell", "Adult"], ["Wren Hartwell", "Youth", "2011-03-14"]]);
    H("H3", "Calder household", "Family", "2026-07-01", "2029-06-30", "calder.ranch@example.com", "555-0103", "PO Box 58, Dixon, CA 95620", "CA",
      [["Tess Calder", "Adult"], ["Owen Calder", "Adult"], ["Bea Calder", "Youth", "2012-01-20"], ["Finn Calder", "Youth", "2013-06-09"]]);
    H("H4", "Rosalind Pike", "Life", "2015-08-13", null, "roz.pike@example.com", "555-0104", "41 Lakeview Rd, Iron River, WI 54847", "WI",
      [["Rosalind Pike", "Adult"]], "Goes by Roz.");
    H("H5", "Quill partnership", "Partnership", "2026-07-01", "2028-06-30", "quill.rabbitry@example.com", "555-0105", "PO Box 651, Redwood Valley, CA 95470", "CA",
      [["Nora Quill", "Adult"], ["June Quill", "Adult"]]);
    H("H6", "Gideon Marsh", "Individual", "2024-07-01", "2027-06-30", "gmarsh@example.com", "555-0106", "7 Pautz Rd, Maribel, WI 54227", "WI", [["Gideon Marsh", "Adult"]]);
    H("H7", "Ivy Bramble", "Youth", "2023-07-01", "2027-06-30", "bramble.bunnies@example.com", "555-0107", "100 Silver St, Paola, KS 66071", "KS", [["Ivy Bramble", "Youth", "2009-11-30"]]);
    H("H8", "Dana Whitlock", "Individual", "2026-09-19", "2029-06-30", "dwhitlock@example.com", "555-0108", "17 Rathbun Rd, Burt, MI 48417", "MI", [["Dana Whitlock", "Adult"]]);
    H("H9", "Pat Ellery", "Individual", "2020-06-30", "2026-06-30", "pellery@example.com", "555-0109", "44 Flatwoods Rd, Camden, TN 38320", "TN", [["Pat Ellery", "Adult"]]);
    H("H10", "Corin Vale", "Individual", "2023-11-02", "2027-06-30", "cvale@example.com", "555-0110", "17 County 41 Blvd, Red Wing, MN 55066", "MN", [["Corin Vale", "Adult"]], "Shows as Cory.");
    H("H11", "Harper Lindqvist", "Individual", "2025-12-31", "2026-12-31", "hlindqvist@example.com", "555-0111", "9 Mill Pond Rd, Queensbury, NY 12804", "NY", [["Harper Lindqvist", "Adult"]]);
    H("H12", "Milo Ferris", "Youth", "2025-12-31", "2026-12-31", "ferris.family@example.com", "555-0112", "2 Orchard Way, Beaver Springs, PA 17812", "PA", [["Milo Ferris", "Youth", "2012-04-18"]]);
    H("H13", "Ruth Okafor", "Complimentary", "2026-07-01", null, "rokafor@example.com", "555-0113", "63 Deer Rd, Amherst, WI 54406", "WI", [["Ruth Okafor", "Adult"]], "Newsletter editor.");
    H("H14", "Theo Banks", "Individual", "2022-04-01", "2026-03-31", "tbanks@example.com", "555-0114", "39 CR 31, Ault, CO 80610", "CO", [["Theo Banks", "Adult"]], "Imported from the old spreadsheet.");

    const memberPays = [
      ["H1", "2026-07-01", "Check", "#2214"], ["H2", "2026-06-12", "PayPal", "PP-88231"], ["H3", "2026-07-01", "PayPal", "PP-88410"],
      ["H4", "2015-08-13", "Check", "#0412"], ["H5", "2026-07-01", "Check", "#1001"], ["H6", "2026-06-20", "PayPal", "PP-87702"],
      ["H7", "2026-06-25", "Cash", "At nationals"], ["H8", "2026-09-19", "PayPal", "PP-90155"], ["H9", "2025-06-30", "Check", "#3390"],
      ["H10", "2026-06-02", "Check", "#5121"], ["H11", "2025-12-31", "PayPal", "PP-80117"], ["H12", "2025-12-31", "Check", "#0777"],
    ];
    for (const [hid, date, method, ref] of memberPays) {
      const h = db.households.find((x) => x.id === hid);
      const historicalAmounts = { Family: 25, Individual: 15, Youth: 10, Partnership: 20, Life: 250 };
      addPayment(db, { date, kind: "Membership", householdId: hid, amount: historicalAmounts[h.plan], method, ref, note: h.plan + " membership (historical sample)" });
    }

    const E = (o) => {
      const e = Object.assign({ id: nextId(db, "E"), status: "requested", paid: false, report: "upcoming", reportOn: null, reminders: [], receivedOn: o.receivedOn || o.date }, o);
      e.shows = o.shows.map(([name, type, arba]) => ({ name, type, arba }));
      db.events.push(e);
      return e;
    };
    const sanctioned = (e, issued, method, ref, paidOn) => {
      addPayment(db, { date: paidOn, kind: "Sanction", eventId: e.id, amount: eventTotal(db.club, e), method, ref, note: e.club });
      e.paid = true;
      issueSanctions(db, e, issued);
    };

    let e;
    e = E({ club: "Great Lakes Rabbit & Cavy Club", city: "Coldwater", state: "MI", date: "2026-07-11", secretary: "Rita Gomez", secEmail: "glrcc.secretary@example.com",
      requestedBy: "Dana Whitlock", requesterEmail: "dwhitlock@example.com", source: "Portal", receivedOn: "2026-06-18", report: "pending",
            reminders: [{ on: "2026-08-10", by: "Automatic" }, { on: "2026-09-09", by: "Automatic" }, { on: "2026-10-12", by: "Jordan Avery" }],
            shows: [["Open A", "Open", "YOA0951"], ["Youth A", "Youth", "YYA0952"], ["Youth B", "Youth", "YYA0954"]] });
    sanctioned(e, "2026-06-21", "PayPal", "PP-86001", "2026-06-20");

    e = E({ club: "North Woods Rabbit Club", city: "Rhinelander", state: "WI", date: "2026-08-01", secretary: "Hal Brekke", secEmail: "northwoods.shows@example.com",
      requestedBy: "Gideon Marsh", requesterEmail: "gmarsh@example.com", source: "Mail", receivedOn: "2026-07-02", report: "processed", reportOn: "2026-08-20",
      shows: [["Open A", "Open", "XOA2201"], ["Open B", "Open", "XOA2203"]] });
    sanctioned(e, "2026-07-06", "Check", "#1042", "2026-07-06");

    e = E({ club: "Keystone Rabbit Breeders", city: "Greensburg", state: "PA", date: "2026-09-12", secretary: "Lou Varga", secEmail: "keystone.rb@example.com",
      requestedBy: "Milo Ferris", requesterEmail: "ferris.family@example.com", source: "Portal", receivedOn: "2026-08-15", report: "pending",
            reminders: [{ on: "2026-10-12", by: "Automatic" }],
            shows: [["Youth A", "Youth", "YYA1031"], ["Youth B", "Youth", "ZYA0409"]] });
    sanctioned(e, "2026-08-18", "PayPal", "PP-89012", "2026-08-17");

    e = E({ club: "Prairie Wind Rabbit Club", city: "Wabash", state: "IN", date: "2026-09-26", secretary: "Joy Pruett", secEmail: "prairiewind.rc@example.com",
      requestedBy: "Rosalind Pike", requesterEmail: "roz.pike@example.com", source: "Email", receivedOn: "2026-08-30", report: "processed", reportOn: "2026-10-15",
      shows: [["Open A", "Open", "ZOA0311"], ["Battle of the Blues", "Open", "ZOS0312"]] });
    sanctioned(e, "2026-09-02", "PayPal", "PP-89640", "2026-09-01");

    e = E({ club: "Golden Bear Rabbit Fanciers", city: "Dixon", state: "CA", date: "2026-10-03", secretary: "Mae Ortiz", secEmail: "goldenbear.rf@example.com",
      requestedBy: "Tess Calder", requesterEmail: "calder.ranch@example.com", source: "Portal", receivedOn: "2026-09-10", report: "pending",
            reminders: [{ on: "2026-11-02", by: "Automatic" }],
            shows: [["Open A", "Open", "XOA2817"], ["Open B", "Open", "XOA2819"], ["Youth A", "Youth", "XYA2818"]] });
    sanctioned(e, "2026-09-12", "PayPal", "PP-90320", "2026-09-11");

    e = E({ club: "Mohawk Valley Rabbit & Cavy Breeders", city: "Queensbury", state: "NY", date: "2026-10-31", secretary: "Greta Saunders", secEmail: "mohawk.rcb@example.com",
      requestedBy: "Harper Lindqvist", requesterEmail: "hlindqvist@example.com", source: "Mail", receivedOn: "2026-10-05", report: "pending",
      shows: [["Open A", "Open", "YOA4862"], ["Open B", "Open", "YOA4864"], ["Youth A", "Youth", "YYA4863"], ["Full Arch Frenzy", "Open", "ZOS0527"]] });
    sanctioned(e, "2026-10-08", "Check", "#2290", "2026-10-08");

    e = E({ club: "Buckeye Country Rabbit Breeders", city: "Zanesville", state: "OH", date: "2026-11-29", secretary: "Nate Rowe", secEmail: "buckeye.rb@example.com",
      requestedBy: "Ellis Hartwell", requesterEmail: "hartwell.farm@example.com", source: "Phone", receivedOn: "2026-11-01",
      shows: [["Open A", "Open", "YOA2943"]] });
    sanctioned(e, "2026-11-02", "Check", "#4410", "2026-11-02");

    e = E({ club: "Show-Me State Rabbit Producers", city: "Sedalia", state: "MO", date: "2026-12-05", secretary: "Peg Sutter", secEmail: "showme.rp@example.com",
      requestedBy: "Gideon Marsh", requesterEmail: "gmarsh@example.com", source: "Portal", receivedOn: "2026-11-03",
      shows: [["Convention Open", "Open", "ZOA0572"]] });
    sanctioned(e, "2026-11-04", "PayPal", "PP-91877", "2026-11-04");

    e = E({ club: "Sagebrush Valley Rabbit Club", city: "Evanston", state: "WY", date: "2026-11-14", secretary: "Janelle Rios", secEmail: "sagebrush.rc@example.com",
      requestedBy: "Corin Vale", requesterEmail: "cvale@example.com", source: "Portal", receivedOn: "2026-11-05",
      shows: [["Open A", "Open", "ZOA0601"], ["Open B", "Open", "ZOA0602"], ["Youth A", "Youth", "ZYA0603"], ["Full Arch Frenzy", "Open", "ZOS0604"]] });
    addPayment(db, { date: "2026-11-06", kind: "Sanction", eventId: e.id, amount: eventTotal(db.club, e), method: "PayPal", ref: "PP-92010", note: e.club });
    e.paid = true;

    E({ club: "Wasatch Front Rabbit Breeders", city: "Ogden", state: "UT", date: "2026-11-21", secretary: "Cole Jensen", secEmail: "wasatch.rb@example.com",
      requestedBy: "Pat Ellery", requesterEmail: "pellery@example.com", source: "Mail", receivedOn: "2026-11-04",
      shows: [["Open A", "Open", "YOA3110"], ["Open B", "Open", "YOA3112"], ["Youth A", "Youth", "YYA3111"]] });

    db.orphanReports.push({ id: "R1", club: "Beehive Rabbit Breeders", city: "Provo", state: "UT", date: "2026-10-24", receivedOn: "2026-11-02",
      shows: "Open A (XOA3301), Youth A (XYA3302)", resolved: false });

    const X = (name, householdId, state, shows, lastShown) => db.exhibitors.push({ name, householdId, state, shows, lastShown, nonMember: false });
    X("Jordan Avery", "H1", "UT", 4, "2026-10-03"); X("Lily Avery", "H1", "UT", 3, "2026-09-26");
    X("Wren Hartwell", "H2", "OH", 5, "2026-10-31"); X("Bea Calder", "H3", "CA", 4, "2026-10-03"); X("Finn Calder", "H3", "CA", 2, "2026-10-03");
    X("Nora & June Quill", "H5", "CA", 4, "2026-10-03"); X("Gideon Marsh", "H6", "WI", 6, "2026-10-31"); X("Dana Whitlock", "H8", "MI", 3, "2026-07-11");
    X("Ivy Bramble", "H7", "KS", 2, "2026-09-26");
    X("Roz Pike", null, "WI", 5, "2026-09-26"); X("Cory Vale", null, "MN", 4, "2026-09-26");
    X("Sadie Kowalski", null, "NY", 6, "2026-10-31"); X("Ben Orr", null, "IN", 1, "2026-09-26"); X("Ada Lin", null, "PA", 2, "2026-09-12");

    db.standings.Open = [["Gideon Marsh", "WI", 6, 1148], ["Nora & June Quill", "CA", 4, 1093], ["Roz Pike", "WI", 5, 972], ["Sadie Kowalski", "NY", 6, 663],
      ["Jordan Avery", "UT", 4, 487], ["Cory Vale", "MN", 4, 329], ["Dana Whitlock", "MI", 3, 279], ["Ben Orr", "IN", 1, 48]];
    db.standings.Youth = [["Wren Hartwell", "OH", 5, 412], ["Lily Avery", "UT", 3, 318], ["Bea Calder", "CA", 4, 205], ["Ada Lin", "PA", 2, 166],
      ["Finn Calder", "CA", 2, 150], ["Ivy Bramble", "KS", 2, 96]];

    const A = (at, action, detail) => db.audit.push({ at, who: "Jordan Avery", action, detail });
    A("2026-11-06T16:40:00Z", "Payment recorded", "PayPal PP-92010 · $36.00 · Sagebrush Valley Rabbit Club request");
    A("2026-11-04T18:12:00Z", "Sanctions issued", "Show-Me State Rabbit Producers · RHZOA0572");
    A("2026-11-02T15:03:00Z", "Sanction entered manually (Phone)", "Buckeye Country Rabbit Breeders · RHYOA2943 · check #4410");
    A("2026-11-02T14:55:00Z", "Show report received", "Beehive Rabbit Breeders, Oct 24: no RRCA sanction on file; points held");
    A("2026-10-08T17:20:00Z", "Sanction entered manually (Mail)", "Mohawk Valley Rabbit & Cavy Breeders · 4 sanctions · check #2290");
    A("2026-09-19T20:01:00Z", "Member added", "Dana Whitlock · Individual through 06/30/2029");

    ensureWorkspaces(db);
    addHostReportExamples(db);
    for (const event of db.showCatalog) {
      const club = db.showClubs.find((c) => c.name === event.club);
      if (club) setEntriesOpen(db, event.id, club.id, true, TODAY);
    }
    addDemoPublishedShows(db);
    return db;
  }

  const api = { TODAY, personName, contactEmail, contactPhone, PAYMENT_METHODS, paymentMethods, savePaymentSettings, SERVICE_PRICING, breedServiceFee, MEMBERSHIP_FEES, membershipFee, membershipPeopleError, POINT_CATEGORIES, RULE_SOURCES, ageOn, ageEligibilityError, membershipClubs, clubApplications, findMembershipMatches, membershipExpiry, applicationAmount, submitMembership, reviewMembership, simulateCardPayment, savePointEntry, pointsLedger, standings, saveHostContact, addJudgingDate, saveHostSettings, entryBalance, recordEntryPayment, simulateStripeEntryPayment, ensureWorkspaces, reportBreedClubs, reportContext, addHostReportExamples, addDemoPublishedShows, validateDatabase, entryEvent, publishedHostEvents, openEntryEvents, setEntriesOpen, submitRegistration, reviewRegistration, withdrawRegistration, officeScope, officeRows, saveOfficeRecord, shareMinutes, resetDemoRecords, handoffReport, reportReceived, setReportHandoffStatus, feeFor, eventTotal, issueSanctions, addPayment, nextId, buildSeed };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
