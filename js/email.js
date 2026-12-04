/* Mail-provider chooser. Opening a draft does not send email.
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
  function composeLinks(draft) {
    const gmail = new URL("https://mail.google.com/mail/");
    gmail.searchParams.set("view", "cm");
    gmail.searchParams.set("fs", "1");
    for (const [field, key] of [["to", "to"], ["cc", "cc"], ["bcc", "bcc"], ["subject", "su"], ["body", "body"]]) {
      if (draft[field]) gmail.searchParams.set(key, draft[field]);
    }
    const outlook = (host) => {
      const url = new URL("https://" + host + "/mail/deeplink/compose");
      for (const field of ["to", "cc", "bcc", "subject", "body"]) {
        if (draft[field]) url.searchParams.set(field, draft[field]);
      }
      return url.href;
    };
    const query = new URLSearchParams();
    for (const field of ["cc", "bcc", "subject", "body"]) {
      if (draft[field]) query.set(field, draft[field]);
    }
    return {
      gmail: gmail.href, outlookPersonal: outlook("outlook.live.com"), outlookWork: outlook("outlook.office.com"),
      defaultMail: "mailto:" + draft.to.split(",").map(encodeURIComponent).join(",") + (query.size ? "?" + query.toString() : ""),
    };
  }
  const api = { emailDraft, composeLinks };
  root.BCH = Object.assign(root.BCH || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  let trigger;
  const dialog = document.querySelector("#email-dialog");
  const close = () => dialog.close();
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || !/^mailto:/i.test(link.getAttribute("href")) || link.dataset.mailProvider) return;
    event.preventDefault();
    try {
      const draft = emailDraft(link.getAttribute("href")), urls = composeLinks(draft);
      trigger = link;
      document.querySelector("#email-recipient").textContent = draft.to + (draft.bcc ? " · BCC: " + draft.bcc : "");
      document.querySelector("#email-subject").textContent = draft.subject || "No subject supplied";
      document.querySelector("#email-gmail").href = urls.gmail;
      document.querySelector("#email-outlook").href = document.querySelector("#outlook-account").value === "work" ? urls.outlookWork : urls.outlookPersonal;
      document.querySelector("#email-outlook").dataset.personal = urls.outlookPersonal;
      document.querySelector("#email-outlook").dataset.work = urls.outlookWork;
      document.querySelector("#email-default").href = urls.defaultMail;
      dialog.showModal();
    } catch (error) {
      App.reportError(error);
      App.toast("Cannot open email: " + error.message);
    }
  });
  document.querySelector("#outlook-account").addEventListener("change", (event) => {
    const link = document.querySelector("#email-outlook");
    link.href = event.target.value === "work" ? link.dataset.work : link.dataset.personal;
  });
  document.querySelector("#email-cancel").addEventListener("click", close);
  dialog.addEventListener("close", () => {
    if (trigger?.isConnected) trigger.focus();
  });
  dialog.querySelectorAll("[data-mail-provider]").forEach((link) => link.addEventListener("click", close));
})(typeof globalThis !== "undefined" ? globalThis : this);
