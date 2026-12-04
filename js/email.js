/* Validate email links before opening the default mail app.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function (root) {
  function emailDraft(mailto) {
    if (typeof mailto !== "string" || !/^mailto:/i.test(mailto)) throw new Error("Not a valid email link.");
    const separator = mailto.indexOf("?");
    const address = decodeURIComponent(mailto.slice(7, separator < 0 ? undefined : separator));
    const query = new URLSearchParams(separator < 0 ? "" : mailto.slice(separator + 1));
    const recipients = (value) => {
      if (!value) return "";
      const list = value.split(/[;,]/).map((v) => v.trim());
      if (list.some((v) => !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v))) throw new Error("This email link contains an invalid address.");
      return list.join(",");
    };
    const draft = {
      to: recipients([address, query.get("to")].filter(Boolean).join(",")),
      cc: recipients(query.get("cc")), bcc: recipients(query.get("bcc")),
      subject: query.get("subject") || "", body: query.get("body") || "",
    };
    if (!draft.to) throw new Error("This email link has no recipient.");
    if (/[\r\n]/.test(draft.subject)) throw new Error("An email subject cannot contain line breaks.");
    return draft;
  }
  const api = { emailDraft };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || !/^mailto:/i.test(link.getAttribute("href"))) return;
    try {
      emailDraft(link.getAttribute("href"));
    } catch (error) {
      event.preventDefault();
      App.reportError(error);
      App.toast("Cannot open email: " + error.message);
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
