/* File-backed local demo mode, with explicit save/error status.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
(function () {
  const browserSave = App.save, start = App.start;
  let revision, token, pending = null, active = null, blocked = false;
  let activityTrackingStarted = false, activityActive = false, activityErrorShown = false;
  let activityRequest = Promise.resolve();
  let lastActivityAt = Date.now();
  let recordsRequest = 0, workflowsInProgress = 0, memberPageDirty = false;
  let resultUpdatesStarted = false, refreshingResults = false, refreshErrorShown = false, browserSnapshot = null;
  const resultRefreshPages = new Set(["secretarydesk", "showreports", "myresults", "points", "showadmin", "showentries"]);
  const memberRefreshPages = new Set(["me", "memberships", "applications", "mysanctions", "myresults", "points", "registershows", "rabbits", "clubs"]);
  const claimCode = new URLSearchParams(location.search).get("claim");
  if (/^[0-9a-f]{32}$/.test(claimCode || "")) {
    sessionStorage.setItem("rch-claim", claimCode);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  const status = (message, error = false) => {
    const el = App.$("#storage-state");
    el.textContent = message;
    el.classList.toggle("storage-error", error);
    App.$("#storage-problem").hidden = !error;
  };
  const fail = (error) => {
    blocked = true;
    status("NOT SAVED: " + error.message, true);
    App.reportError(error);
    App.toast("Data is not saved to the file. See the save error at the top.");
  };
  async function drain() {
    while (pending !== null && !blocked) {
      const snapshot = pending;
      pending = null;
      try {
        const response = await fetch("/api/data", {
          method: "PUT",
          headers: { "Content-Type": "application/json", "X-Club-Hub-Token": token },
          body: JSON.stringify({ revision, data: JSON.parse(snapshot) }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The local service rejected the save.");
        revision = result.revision;
        status("");
      } catch (error) {
        if (pending === null) pending = snapshot;
        fail(error);
      }
    }
  }
  const schedule = () => {
    if (!active && !blocked && pending !== null) {
      active = drain().finally(() => { active = null; });
    }
    return active;
  };
  App.flushData = () => active || Promise.resolve();
  App.dataSaveFailed = () => blocked;
  App.actions.retryDataSave = async () => {
    if (!token) return location.reload();
    await App.flushData();
    blocked = false;
    await schedule();
    if (!blocked && App.ui.reportHandoffStates) {
      for (const id of Object.keys(App.ui.reportHandoffStates)) {
        if (App.ui.reportHandoffStates[id] === "save-error") delete App.ui.reportHandoffStates[id];
      }
      if (["#showadmin", "#sanctions"].includes(location.hash.split("/")[0])) App.render();
    }
  };
  App.actions.downloadUnsaved = () => {
    App.download("club-hub-unsaved-backup.json", JSON.stringify(App.db, null, 2), "application/json");
  };
  App.accountRequest = async (path, body) => {
    const response = await fetch("/api/accounts/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(App.auth?.session ? { "X-RCH-Account": App.auth.session.id, "X-RCH-Club": App.auth.session.club_id || "" } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json", "X-Club-Hub-Token": token }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || "Account request failed."), { status: response.status });
    return result;
  };
  const sendActivity = (isActive) => {
    if (!App.auth?.enabled || !App.auth.session) {
      activityActive = false;
      return;
    }
    if (!isActive && !activityActive) return;
    activityActive = isActive;
    activityRequest = activityRequest.then(() => App.accountRequest("activity", { active: isActive })).then(() => {
      activityErrorShown = false;
    }).catch((error) => {
      activityActive = false;
      if (!activityErrorShown) {
        activityErrorShown = true;
        App.reportError(error);
        App.toast(error.message);
      }
    });
    return activityRequest;
  };
  App.flushAccountActivity = () => activityRequest;
  const resultState = (data = App.db) => JSON.stringify(["showadmin", "showentries"].includes(location.hash.slice(1).split("/")[0])
    ? [data.registrations, data.applications, data.showCatalog, data.showClubs, data.events, data.demoBreedClubs, data.sheetResults, data.showResults, data.alerts]
    : [data.sheetResults, data.showResults, data.pointEntries]);
  const markPageDirty = (event) => {
    if (resultRefreshPages.has(location.hash.slice(1).split("/")[0]) && event?.target && !event.target.closest("form")) return;
    memberPageDirty = true;
  };
  const refreshMemberPage = async (resultsOnly = false) => {
    const account = App.auth?.session, route = location.hash;
    const page = route.slice(1).split("/")[0];
    if (!App.auth?.enabled || !account || account.is_admin && !account.club_id ||
        !(resultRefreshPages.has(page) || !resultsOnly && account.workspace === "member" && memberRefreshPages.has(page)) ||
        memberPageDirty || workflowsInProgress || refreshingResults) return;
    refreshingResults = true;
    try {
      const before = resultsOnly ? resultState() : null;
      const applied = await App.loadRecords();
      if (applied && App.auth.session === account && location.hash === route && !memberPageDirty &&
          (!resultsOnly || before !== resultState())) App.render();
      refreshErrorShown = false;
    } catch (error) {
      if (!refreshErrorShown) {
        refreshErrorShown = true;
        App.reportError(error);
        App.toast("Could not refresh club updates: " + error.message);
      }
    } finally { refreshingResults = false; }
  };
  const applyBrowserResults = () => {
    if (!browserSnapshot || memberPageDirty || workflowsInProgress || document.visibilityState !== "visible") return;
    try {
      const data = BCH.validateDatabase(JSON.parse(browserSnapshot));
      const changed = resultState(data) !== resultState();
      App.db = data;
      browserSnapshot = null;
      if (changed && resultRefreshPages.has(location.hash.slice(1).split("/")[0]) && document.visibilityState === "visible") App.render();
    } catch (error) {
      browserSnapshot = null;
      App.reportError(error);
      App.toast("Could not refresh demo results: " + error.message);
    }
  };
  const refreshResults = async () => {
    if (document.visibilityState !== "visible") return;
    if (App.auth?.enabled) return refreshMemberPage(true);
    if (App.sampleMode || location.protocol === "file:") return applyBrowserResults();
    const route = location.hash;
    if (!resultRefreshPages.has(route.slice(1).split("/")[0]) || memberPageDirty || workflowsInProgress ||
        refreshingResults || pending !== null || active || blocked) return;
    refreshingResults = true;
    try {
      const response = await fetch("/api/data", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Cannot refresh the local results.");
      if (result.revision !== revision && location.hash === route && !memberPageDirty &&
          pending === null && !active && !blocked && !workflowsInProgress) {
        const data = BCH.validateDatabase(result.data);
        const changed = resultState(data) !== resultState();
        App.db = data;
        revision = result.revision;
        if (changed) App.render();
      }
      refreshErrorShown = false;
    } catch (error) {
      if (!refreshErrorShown) {
        refreshErrorShown = true;
        App.reportError(error);
        App.toast("Could not refresh show results: " + error.message);
      }
    } finally { refreshingResults = false; }
  };
  App.startResultUpdates = () => {
    if (resultUpdatesStarted) return;
    resultUpdatesStarted = true;
    window.addEventListener("storage", (event) => {
      if (App.auth?.enabled || !App.sampleMode && location.protocol !== "file:" ||
          event.key !== (App.sampleMode ? "bch-sample-empty-v1" : "bch-empty-v1") || !event.newValue) return;
      browserSnapshot = event.newValue;
      applyBrowserResults();
    });
    ["input", "change"].forEach((event) => document.addEventListener(event, markPageDirty));
    window.addEventListener("hashchange", () => {
      if (App.auth?.enabled) return;
      memberPageDirty = false;
      refreshResults();
    });
    document.addEventListener("visibilitychange", () => { if (!App.auth?.enabled) refreshResults(); });
    window.addEventListener("online", refreshResults);
    setInterval(refreshResults, 2000);
  };
  App.startAccountActivityTracking = () => {
    lastActivityAt = Date.now();
    if (!activityTrackingStarted) {
      activityTrackingStarted = true;
      const noteActivity = () => {
        lastActivityAt = Date.now();
        if (document.visibilityState === "visible" && !activityActive && !activityErrorShown) sendActivity(true);
      };
      ["pointerdown", "pointermove", "keydown", "input", "touchstart", "scroll"].forEach((event) => {
        document.addEventListener(event, noteActivity, { passive: true });
      });
      ["input", "change"].forEach((event) => document.addEventListener(event, markPageDirty));
      window.addEventListener("hashchange", () => {
        memberPageDirty = false;
        refreshMemberPage();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") sendActivity(false);
        else {
          if (Date.now() - lastActivityAt < 5 * 60 * 1000) sendActivity(true);
          refreshMemberPage();
        }
      });
      window.addEventListener("online", () => {
        if (!activityActive && document.visibilityState === "visible" && Date.now() - lastActivityAt < 5 * 60 * 1000) sendActivity(true);
      });
      setInterval(() => {
        const isActive = !!App.auth?.session &&
          document.visibilityState === "visible" &&
          Date.now() - lastActivityAt < 5 * 60 * 1000;
        sendActivity(isActive);
      }, 60 * 1000);
    }
    sendActivity(document.visibilityState === "visible");
  };
  App.loadRecords = async () => {
    const account = App.auth.session;
    const request = ++recordsRequest;
    const claim = account.workspace === "breed" ? sessionStorage.getItem("rch-claim") : null;
    if (claim) {
      sessionStorage.removeItem("rch-claim");
      try {
        await App.accountRequest("action/claimUnlistedResults", { code: claim });
        App.toast("Show results added to your club.");
      } catch (error) { App.toast(error.message); }
    }
    const data = await App.accountRequest("records");
    if (request !== recordsRequest || App.auth.session !== account) return false;
    const db = BCH.ensureWorkspaces(Object.assign(BCH.buildSeed(), data));
    if (account.workspace === "member") {
      const chosen = db.breedClubs.find((club) => club.id === App.ui.breedClubId);
      if (chosen) db.club = chosen;
      App.ui.breedClubId = db.club.id;
    }
    if (account.workspace === "show") App.ui.showClubId = account.club_id;
    App.db = db;
    App.applyClub?.();
    App.demoSessions = { [account.workspace]: true };
    return true;
  };
  App.openAccountPages = async (account) => {
    if (account.is_admin && !account.club_id) return;
    App.save = () => {};
    return App.loadRecords();
  };
  App.workflow = async (name, body) => {
    let actionCompleted = false;
    workflowsInProgress++;
    recordsRequest++;
    try {
      const result = await App.accountRequest("action/" + name, body);
      actionCompleted = true;
      await App.loadRecords();
      return result;
    } catch (error) {
      App.lastError = error.message;
      if (actionCompleted || error.status !== 400) App.reportError(error);
      App.toast(error.message);
      return null;
    } finally {
      workflowsInProgress--;
    }
  };
  App.start = async () => {
    if (App.sampleMode || location.protocol === "file:") {
      status("");
      App.save = () => {
        try { browserSave(); browserSnapshot = null; }
        catch (error) { fail(error); }
      };
      App.startResultUpdates();
      start();
      return;
    }
    try {
      const response = await fetch("/api/data", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Cannot open the local data file.");
      App.db = BCH.validateDatabase(result.data);
      revision = result.revision;
      token = result.token;
      if (result.accountsEnabled) {
        const session = await App.accountRequest("session");
        App.auth = { enabled: true, session: session.account, bootstrapAvailable: session.bootstrapAvailable };
        if (session.account && (session.account.is_admin || session.account.workspace === "member" || session.account.club_id)) await App.openAccountPages(session.account);
        if (session.account) App.startAccountActivityTracking();
      }
      const verified = new URLSearchParams(location.search).get("verify");
      if (verified) {
        history.replaceState(null, "", location.pathname + location.hash);
        setTimeout(() => App.toast(verified === "ok" ? "Your email is confirmed. Welcome to Rabbit Club Hub." : "That link has expired or was already used. Sign in to get a new one."), 700);
      }
      App.save = App.fileSave = () => {
        try {
          pending = JSON.stringify(App.db);
          schedule();
        } catch (error) {
          fail(error);
        }
      };
      status("");
      App.startResultUpdates();
      window.addEventListener("beforeunload", (event) => {
        if (pending !== null || active || blocked) {
          event.preventDefault();
          event.returnValue = "";
        }
      });
      start();
    } catch (error) {
      fail(error);
      App.$("#app").innerHTML = `<h1>Cannot open the data file</h1><p>${App.esc(error.message)}</p><p>The existing file has not been replaced. Start the local service, check its terminal, then reload this page.</p>`;
    }
  };
})();
