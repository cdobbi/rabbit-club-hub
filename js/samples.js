(function (root) {
  const B = root.BCH || (typeof require !== "undefined" ? require("./data.js") : null);
  const api = {
    buildSampleSeed: () => B.buildSeed(),
    populateClubSamples: (db) => db,
    SAMPLE_BREEDERS: [],
  };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
