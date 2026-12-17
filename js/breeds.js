/* ARBA rabbit breed structures for control sheets: which breeds are sheeted by variety (color) or by group, and the order they are called.
   Sources: the 103rd ARBA Convention open rabbit class counts (ShowProgram, 10/15/2026) for varieties, groups and their order, and the
   ARBA Official Breed ID Guide - Rabbit (revised January 2026) for four/six classes. Which colors belong to which group for Jersey Wooly
   follows published Standard of Perfection summaries and should be checked against the Standard. */
(function (root) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const v = (name, ...match) => ({ name, match });
  const broken = (name) => ({ name, match: ["broken", "tri color", "tricolor", "tri colored"], first: true });
  const none = (name, classes) => ({ name, classes });
  const varieties = (name, classes, list, fallback) => ({ name, classes, fallback, varieties: list.map((x) => (typeof x === "string" ? v(x) : x)) });
  const groups = (name, classes, list, fallback) => ({ name, classes, groups: list, fallback });
  // Breeds judged by numbered groups, each holding its own varieties (Mini Rex, Netherland Dwarf).
  const grouped = (name, classes, list, fallback) => groups(name, classes, list.map(([group, items]) => ({ name: group, varieties: items.map((x) => (typeof x === "string" ? v(x) : x)) })), fallback);
  const lop = (name, classes) => groups(name, classes, [broken("Broken"), v("Solid")], "Solid");
  const angora = (name, classes) => groups(name, classes, [v("Colored"), { name: "White", exact: true, whole: ["white"], match: ["blue eyed white", "ruby eyed white"] }], "Colored");
  const selfs = ["Black", "Blue", "Chocolate", "Lilac", "Blue Eyed White", "Ruby Eyed White"];

  const BREEDS = [
    varieties("American", 6, ["Blue", "White"]),
    lop("American Fuzzy Lop", 4),
    none("American Sable", 4),
    angora("English Angora", 4),
    angora("French Angora", 4),
    angora("Satin Angora", 4),
    varieties("Giant Angora", 6, ["Chestnut", "Colored", "Ruby Eyed White", "White"], "Colored"),
    none("Argente Brun", 6),
    varieties("Belgian Hare", 4, ["Rufus", "Tan"]),
    varieties("Beveren", 6, ["Black", "Blue", "White"]),
    none("Blanc de Hotot", 6),
    none("Blue Holicer", 4),
    varieties("Britannia Petite", 4, ["Black", "Blue Eyed White", broken("Broken"), "Chestnut Agouti", "Himalayan", "Otter", "Ruby Eyed White", "Sable Marten", "Siamese Sable", "Tortoise Shell"]),
    none("Californian", 6),
    none("Champagne d'Argent", 6),
    varieties("Checkered Giant", 6, ["Black", "Blue"]),
    none("American Chinchilla", 6),
    none("Giant Chinchilla", 6),
    none("Standard Chinchilla", 4),
    none("Cinnamon", 6),
    none("Creme d'Argent", 6),
    none("Czech Frosty", 4),
    varieties("Dutch", 4, ["Black", "Blue", "Chinchilla", "Chocolate", "Golden Yellow", "Gray", "Lilac", "Steel", "Tortoise"]),
    none("Dwarf Hotot", 4),
    varieties("Dwarf Papillon", 4, ["Black", "Blue", "Chocolate", "Lilac", "Tortoise"]),
    varieties("English Spot", 4, ["Black", "Blue", "Chocolate", "Gold", "Gray", "Lilac", "Tortoise"]),
    varieties("Flemish Giant", 6, ["Black", "Blue", "Fawn", "Light Gray", "Sandy", "Steel Gray", "White"]),
    none("Florida White", 4),
    groups("Harlequin", 4, [v("Japanese"), v("Magpie")]),
    varieties("Havana", 4, ["Black", "Blue", broken("Broken"), "Chocolate", "Lilac"]),
    varieties("Himalayan", 4, ["Black", "Blue", "Chocolate", "Lilac"]),
    lop("Holland Lop", 4),
    lop("English Lop", 6),
    lop("French Lop", 6),
    lop("Mini Lop", 4),
    groups("Jersey Wooly", 4, [
      v("Agouti", "chestnut", "chinchilla", "chocolate agouti", "lynx", "opal", "squirrel"),
      v("Any Other Variety", "orange", "pointed white"),
      broken("Broken"),
      v("Self", ...selfs.map((x) => x.toLowerCase())),
      v("Shaded", "sable point", "siamese sable", "seal", "smoke pearl", "tortoise"),
      v("Tan Pattern", "otter", "sable marten", "silver marten", "smoke pearl marten"),
    ], "Any Other Variety"),
    none("Lilac", 4),
    varieties("Lionhead", 4, ["Black", "Chocolate", "Ruby Eyed White", "Seal", "Siamese Sable", "Smoke Pearl", "Tortoise"]),
    none("Mini Californian", 4),
    grouped("Mini Rex", 4, [
      ["Self", ["Black", "Blue", "Blue Eyed White", "Chocolate", "Lilac", "White"]],
      ["Shaded", ["Sable", "Sable Point", "Seal", "Smoke Pearl", "Tortoise"]],
      ["Agouti", ["Amber", "Castor", "Chinchilla", "Lynx", "Opal"]],
      ["Tan Pattern", ["Otter", "Sable Marten", "Silver Marten", "Smoke Pearl Marten"]],
      ["Any Other Variety", ["Himalayan", "Red"]],
      ["Broken", [broken("Broken")]],
    ], "Any Other Variety"),
    varieties("Mini Satin", 4, ["Black", "Blue", broken("Broken"), "Chinchilla", "Chocolate", "Chocolate Agouti", "Copper", "Himalayan", "Lilac", "Lynx", "Opal", "Otter", "Red", "Sable", "Siamese", "Silver Marten", "Smoke Pearl", "Squirrel", "Tortoise", "White"]),
    grouped("Netherland Dwarf", 4, [
      ["Self", selfs],
      ["Shaded", ["Sable Point", "Siamese Sable", "Siamese Smoke Pearl", "Tortoise Shell"]],
      ["Agouti", ["Chestnut", "Chinchilla", "Chocolate Agouti", "Lynx", "Opal", "Squirrel"]],
      ["Tan Pattern", ["Fox", "Otter", "Sable Marten", "Silver Marten", "Smoke Pearl Marten", "Tan"]],
      ["Any Other Variety", [broken("Broken"), "Fawn", "Himalayan", "Lutino", "Orange", "Steel"]],
    ], "Any Other Variety"),
    varieties("New Zealand", 6, ["Black", "Blue", broken("Broken"), "Red", "White"]),
    varieties("Palomino", 6, ["Golden", "Lynx"]),
    varieties("Polish", 4, ["Black", "Blue", "Blue Eyed White", broken("Broken"), "Chocolate", "Lilac", "Ruby Eyed White"]),
    varieties("Rex", 4, ["Amber", "Black", "Blue", broken("Broken"), "Castor", "Chinchilla", "Chocolate", "Himalayan", "Lilac", "Lynx", "Opal", "Otter", "Red", "Sable", "Seal", "White"]),
    varieties("Rhinelander", 4, ["Black", "Blue"]),
    varieties("Satin", 6, ["Black", "Blue", broken("Broken"), "Chinchilla", "Chocolate", "Copper", "Himalayan", "Lilac", "Otter", "Red", "Siamese", "White"]),
    varieties("Silver", 4, ["Black", "Brown", "Fawn"]),
    varieties("Silver Fox", 6, ["Black", "Chocolate"]),
    varieties("Silver Marten", 4, ["Black", "Blue", "Chocolate", "Lilac", "Sable"]),
    varieties("Tan", 4, ["Black", "Blue", "Chocolate", "Lilac"]),
    none("Thrianta", 4),
  ];
  // The show document spells some breeds without the apostrophe (Champagne Dargent), so both spellings match.
  const BY_NAME = new Map(BREEDS.flatMap((b) => [[norm(b.name), b], [norm(b.name.replace(/'/g, "")), b]]));
  const breedDefinition = (breed) => BY_NAME.get(norm(breed));

  // The color's last word is normally the pattern ("Black Otter"), so the match that ends last wins; ties go to the longer name.
  // Broken colors name the pattern first ("Broken Black"), so they are checked before everything else.
  const pick = (items, text) => {
    const padded = " " + text + " ";
    const terms = (item) => [...(item.exact ? [] : [item.name]), ...(item.match || []), ...(item.whole || []).filter((t) => norm(t) === text)].map(norm).filter((t) => t && padded.includes(" " + t + " "));
    const first = items.find((item) => item.first && terms(item).length);
    if (first) return first;
    let best = null, bestEnd = -1, bestLength = -1;
    for (const item of items) {
      for (const term of terms(item)) {
        const end = padded.lastIndexOf(" " + term + " ") + term.length;
        if (end > bestEnd || (end === bestEnd && term.length > bestLength)) { best = item; bestEnd = end; bestLength = term.length; }
      }
    }
    return best;
  };

  /* Where a rabbit of this breed and color sits on a control sheet. structure is none, variety, group, groupvariety or unknown
     (a breed that is not listed, which is sheeted by the color as typed). order sorts groups, then varieties, in ARBA's listed order. */
  function showDivision(breed, color) {
    const def = breedDefinition(breed);
    const typed = String(color || "").trim();
    const text = norm(color);
    const base = { breed: def ? def.name : String(breed || "").trim(), classes: def ? def.classes : 0 };
    if (!def) return { ...base, structure: "unknown", group: "", variety: typed, order: [0, 0] };
    if (!def.varieties && !def.groups) return { ...base, structure: "none", group: "", variety: "", order: [0, 0] };
    if (def.varieties) {
      const hit = pick(def.varieties, text) || def.varieties.find((x) => x.name === def.fallback);
      return { ...base, structure: "variety", group: "", variety: hit ? hit.name : typed, order: [0, hit ? def.varieties.indexOf(hit) : def.varieties.length] };
    }
    if (def.groups.some((g) => g.varieties)) {
      const flat = def.groups.flatMap((g, gi) => g.varieties.map((x, vi) => ({ ...x, gi, vi })));
      const hit = pick(flat, text);
      if (hit) return { ...base, structure: "groupvariety", group: def.groups[hit.gi].name, variety: hit.name, order: [hit.gi, hit.vi] };
      const gi = Math.max(0, def.groups.findIndex((g) => g.name === def.fallback));
      return { ...base, structure: "groupvariety", group: def.groups[gi].name, variety: typed, order: [gi, def.groups[gi].varieties.length] };
    }
    const hit = pick(def.groups, text);
    const gi = hit ? def.groups.indexOf(hit) : def.groups.findIndex((g) => g.name === def.fallback);
    if (gi < 0) return { ...base, structure: "group", group: "Other", variety: "", order: [def.groups.length, 0] };
    return { ...base, structure: "group", group: def.groups[gi].name, variety: "", order: [gi, 0] };
  }

  const api = { BREEDS, breedDefinition, showDivision };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
