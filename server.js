/* Local JSON-file service.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const Stripe = require("stripe");
const B = require("./js/data.js");
const { AccountError, ADMIN_EMAIL, createAccounts } = require("./accounts.js");
const { hostClubSection } = require("./workflow.js");
const presentationSlides = require("./presentation/slides.js");
const { readPhoto } = require("./ocr.js");

const ROOT = __dirname;
const MAX_DATA_BYTES = 10 * 1024 * 1024;
const STATIC_FILES = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/assets/favicon.png", [path.join("assets", "favicon.png"), "image/png"]],
  ["/assets/rabbitclubhub-logo.png", [path.join("assets", "rabbitclubhub-logo.png"), "image/png"]],
  ...["test-lop-club", "test-rex-club"].map((name) => ["/assets/test-clubs/" + name + ".svg", [path.join("assets", "test-clubs", name + ".svg"), "image/svg+xml"]]),
  ["/css/styles.css", [path.join("css", "styles.css"), "text/css"]],
  ["/presentation/", [path.join("presentation", "index.html"), "text/html"]],
  ["/presentation/index.html", [path.join("presentation", "index.html"), "text/html"]],
  ...[["presentation.css", "text/css"], ["presentation.js", "text/javascript"], ["slides.js", "text/javascript"]].map(([file, type]) =>
    ["/presentation/" + file, [path.join("presentation", file), type]]),
  ...presentationSlides.map((slide) => ["/presentation/" + slide.image, [path.join("presentation", "screenshots", path.basename(slide.image)), "image/png"]]),
  ...["data", "breeds", "show-results", "secretary-results", "integrity", "core", "email", "admin", "records", "public", "workspaces", "entries", "portal", "shared", "opening", "storage"].map((name) =>
    ["/js/" + name + ".js", [path.join("js", name + ".js"), "text/javascript"]]),
]);
// The page builds its screens with inline handlers, so inline scripts stay allowed; everything else is limited to this site (club logos load from https).
const CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
const revisionOf = (text) => crypto.createHash("sha256").update(text).digest("hex");
const publicHosts = new Set([process.env.RENDER_EXTERNAL_HOSTNAME, ...(process.env.ALLOWED_HOSTS || "").split(",")]
  .map((name) => (name || "").trim().toLowerCase()).filter(Boolean));
const failedSignins = new Map();

async function createLocalServer(options = {}) {
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(ROOT, "private-data");
  const accounts = options.accounts;
  const bootstrapEmail = options.bootstrapEmail;
  const resetRequests = new Map();
  const filename = path.join(dataDir, "club-data.json");
  const token = crypto.randomBytes(32).toString("hex");
  await fs.mkdir(dataDir, { recursive: true });
  try {
    const handle = await fs.open(filename, "wx", 0o600);
    try {
      await handle.writeFile(JSON.stringify(B.buildSeed(), null, 2) + "\n");
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  async function readData() {
    const text = await fs.readFile(filename, "utf8");
    const data = B.validateDatabase(JSON.parse(text));
    return { data, revision: revisionOf(text) };
  }
  await readData();
  let writeQueue = Promise.resolve();
  async function writeData(body) {
    const current = await readData();
    if (body.revision !== current.revision) {
      const error = new Error("The data file changed in another window or program. Reload before editing; download your unsaved copy first.");
      error.status = 409;
      throw error;
    }
    const data = B.validateDatabase(body.data);
    const text = JSON.stringify(data, null, 2) + "\n";
    const temporary = filename + ".tmp";
    const handle = await fs.open(temporary, "w", 0o600);
    try {
      await handle.writeFile(text);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.copyFile(filename, filename + ".bak");
    await fs.rename(temporary, filename);
    return { revision: revisionOf(text) };
  }
  const server = http.createServer(async (req, res) => {
    const port = server.address().port;
    const hosts = ["localhost:" + port, "127.0.0.1:" + port];
    const host = req.headers.host;
    const secure = !hosts.includes(host);
    const headers = { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", "Content-Security-Policy": CONTENT_SECURITY_POLICY,
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()", "Cross-Origin-Opener-Policy": "same-origin", ...(secure ? { "Strict-Transport-Security": "max-age=31536000" } : {}) };
    const securityHeaders = headers;
    const reply = (status, value) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
      res.end(JSON.stringify(value));
    };
    const sessionCookie = (value, maxAge) => `rch_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
    if (secure && !publicHosts.has((host || "").toLowerCase())) return reply(403, { error: "This service does not accept requests for this address." });
    const origin = (secure ? "https://" : "http://") + host;
    if (req.headers.origin && req.headers.origin !== origin) return reply(403, { error: "Cross-origin requests are not allowed." });
    const url = new URL(req.url, origin);
    const sessionToken = (req.headers.cookie || "").split(";").map((part) => part.trim())
      .find((part) => part.startsWith("rch_session="))?.slice("rch_session=".length);
    const replaceBrowserSession = async (newToken) => {
      if (!sessionToken || sessionToken === newToken) return;
      try {
        await accounts.signOut(sessionToken);
      } catch (error) {
        await accounts.signOut(newToken);
        throw error;
      }
    };
    try {
      if (url.pathname === "/api/intro-clubs" && req.method === "GET") {
        if (accounts || secure || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) {
          return reply(403, { error: "Local intro club lists are unavailable." });
        }
        const [national, area] = await Promise.all(["national-clubs.json", "host-clubs.json"].map(async (name) =>
          JSON.parse(await fs.readFile(path.join(dataDir, name), "utf8"))));
        if (!Array.isArray(national) || !Array.isArray(area)) throw new Error("Intro club lists must be arrays.");
        const breed = national.map((club) => ({ name: club.name, logo: club.logo }));
        const host = area.filter((club) => hostClubSection(club) === "host").map(({ name, city, state }) => ({ name, city, state }));
        const specialty = area.filter((club) => hostClubSection(club) === "breed").map(({ name, city, state }) => ({ name, city, state }));
        return reply(200, { breed, host, specialty });
      }
      if (url.pathname === "/api/stripe/webhook" && req.method === "POST") {
        if (!accounts) return reply(503, { error: "Account service is not configured." });
        if (typeof req.headers["stripe-signature"] !== "string") return reply(400, { error: "Missing Stripe signature." });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 262144) return reply(413, { error: "Stripe event is too large." });
          chunks.push(chunk);
        }
        let event;
        try {
          event = accounts.verifyStripeEvent(Buffer.concat(chunks), req.headers["stripe-signature"]);
        } catch (error) {
          if (error instanceof Stripe.errors.StripeSignatureVerificationError) return reply(400, { error: "Invalid Stripe signature." });
          if (error instanceof AccountError) return reply(503, { error: error.message });
          throw error;
        }
        try {
          await accounts.handleStripeEvent(event);
        } catch (error) {
          console.error("Stripe webhook processing error:", error.message);
          return reply(500, { error: "Stripe event could not be processed." });
        }
        return reply(200, { received: true });
      }
      if (url.pathname === "/api/ocr") {
        if (accounts) {
          const account = await accounts.getSession(sessionToken);
          if (!account || account.workspace !== "show" || !account.club_id) return reply(403, { error: "Sign in to a host club to read control sheets." });
          if (req.method === "POST" && (req.headers["x-rch-account"] !== account.id || req.headers["x-rch-club"] !== account.club_id)) {
            return reply(409, { error: "Your session changed. Reload before reading another sheet." });
          }
        }
        if (req.method === "GET") return reply(200, { token });
        if (req.method !== "POST") return reply(405, { error: "Method not allowed." });
        if (req.headers["x-club-hub-token"] !== token) return reply(403, { error: "Reload before reading the sheet." });
        if (req.headers["content-type"] !== "application/json") return reply(415, { error: "Expected JSON." });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 14 * 1024 * 1024) return reply(413, { error: "Choose a photo of at most 10 MB." });
          chunks.push(chunk);
        }
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
        catch { return reply(400, { error: "Invalid photo request." }); }
        if (!body || typeof body.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.data)) return reply(400, { error: "Choose a valid photo." });
        try { return reply(200, await readPhoto(Buffer.from(body.data, "base64"))); }
        catch (error) {
          console.error("Local control sheet OCR failed:", error.message);
          return reply(400, { error: "The photo could not be read: " + error.message });
        }
      }
      if (url.pathname.startsWith("/api/accounts/")) {
        if (!accounts) return reply(503, { error: "Account service is not configured." });
        try {
          const contextChanged = async () => {
            const current = await accounts.getSession(sessionToken);
            return current && (req.headers["x-rch-account"] !== current.id || (req.headers["x-rch-club"] || "") !== (current.club_id || ""));
          };
          if (req.method === "GET" &&
              ["/api/accounts/records", "/api/accounts/shared-records", "/api/accounts/club-access",
                "/api/accounts/admin/club-access", "/api/accounts/admin/clubs", "/api/accounts/admin/activity", "/api/accounts/list"].includes(url.pathname) &&
              await contextChanged()) {
            return reply(409, { error: "Your session changed in another tab. Reload this page before continuing." });
          }
          if (url.pathname === "/api/accounts/session" && req.method === "GET") {
            const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
            const bootstrapAuthorized = String(bootstrapEmail || "").trim().toLowerCase() === ADMIN_EMAIL;
            return reply(200, { account: await accounts.getSession(sessionToken), bootstrapAvailable: bootstrapAuthorized && local && !await accounts.hasAdministrator() });
          }
          if (url.pathname === "/api/accounts/verify" && req.method === "GET") {
            const result = await accounts.verifyEmail(url.searchParams.get("token"));
            const home = { member: "me", show: "showadmin", breed: "admin" };
            const headers = { "Cache-Control": "no-store", ...securityHeaders };
            if (result?.token) await replaceBrowserSession(result.token);
            if (result?.token) headers["Set-Cookie"] = sessionCookie(result.token, 43200);
            const account = result?.token ? await accounts.getSession(result.token) : null;
            const destination = account && ["show", "breed"].includes(account.workspace) && !account.club_id ? "clubaccess" : home[result?.workspace] || "me";
            headers.Location = !result ? "/?verify=expired#signin/member" : `/?verify=ok#${destination}`;
            res.writeHead(302, headers);
            return res.end();
          }
          if (url.pathname === "/api/accounts/list" && req.method === "GET") {
            return reply(200, { accounts: await accounts.listAccounts(sessionToken) });
          }
          if (url.pathname === "/api/accounts/admin/activity" && req.method === "GET") {
            return reply(200, await accounts.adminActivity(sessionToken));
          }
          if (url.pathname === "/api/accounts/club-access" && req.method === "GET") {
            return reply(200, await accounts.listClubAccess(sessionToken));
          }
          if (url.pathname === "/api/accounts/admin/club-access" && req.method === "GET") {
            return reply(200, await accounts.listClubRequests(sessionToken));
          }
          if (url.pathname === "/api/accounts/admin/clubs" && req.method === "GET") {
            return reply(200, await accounts.listAdminClubs(sessionToken));
          }
          if (url.pathname === "/api/accounts/national-clubs" && req.method === "GET") {
            return reply(200, { clubs: await accounts.listNationalClubs(), unlistedClubs: await accounts.listUnlistedBreedClubs() });
          }
          if (url.pathname === "/api/accounts/host-clubs" && req.method === "GET") {
            return reply(200, await accounts.listHostClubs());
          }
          if (url.pathname === "/api/accounts/shared-records" && req.method === "GET") {
            return reply(200, await accounts.sharedRecords(sessionToken));
          }
          if (url.pathname.startsWith("/api/accounts/report-file/") && req.method === "GET") {
            const file = await accounts.reportFile(sessionToken, decodeURIComponent(url.pathname.slice("/api/accounts/report-file/".length)));
            res.writeHead(200, { "Content-Type": file.content_type, "Content-Disposition": `attachment; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`, "Cache-Control": "no-store", ...headers });
            return res.end(file.data);
          }
          if (url.pathname === "/api/accounts/records" && req.method === "GET") {
            return reply(200, await accounts.records(sessionToken));
          }
          if (req.method !== "POST") return reply(405, { error: "Method not allowed." });
          if (req.headers["x-club-hub-token"] !== token) return reply(403, { error: "Reload the app before continuing." });
          if (req.headers["content-type"] !== "application/json") return reply(415, { error: "Expected JSON." });
          const chunks = [];
          let size = 0;
          const limit = url.pathname === "/api/accounts/action/uploadReport" ? 15 * 1024 * 1024 : url.pathname === "/api/accounts/action/confirmSheetResults" ? 2 * 1024 * 1024 : url.pathname.startsWith("/api/accounts/action/") ? 262144 : 8192;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > limit) return reply(413, { error: "Account request is too large." });
            chunks.push(chunk);
          }
          let body;
          try {
            body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid request");
          } catch {
            return reply(400, { error: "Invalid account request." });
          }
          const protectedAction = url.pathname.startsWith("/api/accounts/action/") ||
            url.pathname.startsWith("/api/accounts/stripe/") ||
            url.pathname.startsWith("/api/accounts/club-access/") ||
            url.pathname === "/api/accounts/admin/select-club" ||
            ["/api/accounts/activity", "/api/accounts/signout", "/api/accounts/change-password"].includes(url.pathname);
          if (protectedAction && await contextChanged()) {
            return reply(409, { error: "Your session changed in another tab. Reload this page before continuing." });
          }
          if (url.pathname.startsWith("/api/accounts/action/")) {
            return reply(200, await accounts.operate(sessionToken, url.pathname.slice("/api/accounts/action/".length), body));
          }
          if (url.pathname === "/api/accounts/stripe/onboard") {
            return reply(200, await accounts.stripeOnboard(sessionToken, origin));
          }
          if (url.pathname === "/api/accounts/stripe/checkout") {
            return reply(200, await accounts.stripeCheckout(sessionToken, body, origin));
          }
          if (url.pathname === "/api/accounts/activity") {
            return reply(200, await accounts.recordActivity(sessionToken, body.active));
          }
          if (url.pathname === "/api/accounts/club-access/request") {
            return reply(200, await accounts.requestClubAccess(sessionToken, body));
          }
          if (url.pathname === "/api/accounts/club-access/select") {
            return reply(200, await accounts.selectClub(sessionToken, body.clubId));
          }
          if (url.pathname === "/api/accounts/admin/select-club") {
            return reply(200, await accounts.selectAdminClub(sessionToken, body.clubId));
          }
          if (url.pathname === "/api/accounts/club-access/manage") {
            return reply(200, await accounts.manageClubAccess(sessionToken, body));
          }
          if (url.pathname === "/api/accounts/create") {
            const result = await accounts.createAccount(body, origin);
            if (result.token) res.setHeader("Set-Cookie", sessionCookie(result.token, 43200));
            return reply(201, { account: result.account, signedIn: !!result.token, verification: result.verification });
          }
          if (url.pathname === "/api/accounts/resend-verification") {
            const key = "resend:" + String(body.email || "").trim().toLowerCase();
            if (failedSignins.get(key) && Date.now() - failedSignins.get(key).first < 60000) return reply(429, { error: "A link was just sent. Please wait a minute before asking for another." });
            failedSignins.set(key, { first: Date.now(), count: 1 });
            await accounts.resendVerification(body.email, origin);
            return reply(200, { sent: true });
          }
          if (url.pathname === "/api/accounts/create-admin") {
            if (String(bootstrapEmail || "").trim().toLowerCase() !== ADMIN_EMAIL ||
                !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) {
              return reply(403, { error: "Administrator setup is not available." });
            }
            const result = await accounts.createFirstAdministrator(body, bootstrapEmail);
            await replaceBrowserSession(result.token);
            res.setHeader("Set-Cookie", sessionCookie(result.token, 43200));
            return reply(201, { account: result.account, signedIn: true });
          }
          if (url.pathname === "/api/accounts/signin") {
            const key = String(body.email || "").trim().toLowerCase();
            const failed = failedSignins.get(key);
            if (failed && Date.now() - failed.first > 900000) failedSignins.delete(key);
            else if (failed && failed.count >= 10) return reply(429, { error: "Too many sign-in attempts. Try again in 15 minutes." });
            let result;
            try {
              result = await accounts.authenticate(body);
            } catch (error) {
              if (error instanceof AccountError) failedSignins.set(key, { first: failed && Date.now() - failed.first <= 900000 ? failed.first : Date.now(), count: (failed && Date.now() - failed.first <= 900000 ? failed.count : 0) + 1 });
              throw error;
            }
            failedSignins.delete(key);
            const account = await accounts.getSession(result.token);
            await replaceBrowserSession(result.token);
            res.setHeader("Set-Cookie", sessionCookie(result.token, 43200));
            return reply(200, { account });
          }
          if (url.pathname === "/api/accounts/reset-password") {
            return reply(200, await accounts.resetPassword(body.token, body.password, body.confirmPassword));
          }
          if (url.pathname === "/api/accounts/forgot-password") {
            if (typeof body.email !== "string" || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
              return reply(400, { error: "Enter a valid email address." });
            }
            if (!["member", "show", "breed", "admin"].includes(body.workspace)) return reply(400, { error: "Choose a valid workspace." });
            const now = Date.now();
            for (const [key, request] of resetRequests) if (now - request.first >= 60000) resetRequests.delete(key);
            const emailKey = "email:" + body.workspace + ":" + body.email.trim().toLowerCase();
            const clientKey = "client:" + req.socket.remoteAddress;
            if (resetRequests.has(emailKey) || (resetRequests.get(clientKey)?.count || 0) >= 60) {
              return reply(429, { error: "Please wait a minute before requesting another link." });
            }
            resetRequests.set(emailKey, { first: now, count: 1 });
            const client = resetRequests.get(clientKey) || { first: now, count: 0 };
            client.count++;
            resetRequests.set(clientKey, client);
            await accounts.requestPasswordReset(body.email, body.workspace, origin);
            return reply(200, { requested: true });
          }
          const adminOperations = {
            "/api/accounts/admin/lock": ["setAccountLocked", true],
            "/api/accounts/admin/unlock": ["setAccountLocked", false],
            "/api/accounts/admin/archive": ["setAccountArchived", true],
            "/api/accounts/admin/restore": ["setAccountArchived", false],
            "/api/accounts/admin/reset-link": ["createPasswordResetLink"],
          };
          if (adminOperations[url.pathname]) {
            const [operation, value] = adminOperations[url.pathname];
            const result = operation === "createPasswordResetLink"
              ? await accounts[operation](sessionToken, body.id)
              : await accounts[operation](sessionToken, body.id, value);
            return reply(200, result);
          }
          if (url.pathname === "/api/accounts/signout") {
            await accounts.signOut(sessionToken);
            res.setHeader("Set-Cookie", sessionCookie("", 0));
            return reply(200, { signedOut: true });
          }
          if (url.pathname === "/api/accounts/change-password") {
            await accounts.changePassword(sessionToken, body);
            res.setHeader("Set-Cookie", sessionCookie("", 0));
            return reply(200, { changed: true });
          }
          return reply(404, { error: "Not found." });
        } catch (error) {
          if (error instanceof AccountError) return reply(400, { error: error.message });
          console.error("Account service error:", error.message);
          return reply(500, { error: "Account service failed. Check the server terminal." });
        }
      }
      if (url.pathname === "/api/data" && req.method === "GET") {
        if (accounts && !(await accounts.getSession(sessionToken))?.is_admin) {
          return reply(200, { data: B.buildSeed(), revision: null, token, accountsEnabled: true });
        }
        return reply(200, Object.assign(await readData(), { token, accountsEnabled: !!accounts }));
      }
      if (url.pathname === "/api/data" && req.method === "PUT") {
        if (accounts && !(await accounts.getSession(sessionToken))?.is_admin) return reply(403, { error: "Administrator access is required." });
        if (req.headers["x-club-hub-token"] !== token) return reply(403, { error: "Reload the app before saving." });
        if (req.headers["content-type"] !== "application/json") return reply(415, { error: "Data must be JSON." });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > MAX_DATA_BYTES) return reply(413, { error: "Data file exceeds the 10 MB limit." });
          chunks.push(chunk);
        }
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (!body || typeof body.revision !== "string") throw new Error("Missing data-file revision.");
          B.validateDatabase(body.data);
        } catch (error) {
          return reply(400, { error: "Invalid data file: " + error.message });
        }
        const write = writeQueue.then(() => writeData(body));
        writeQueue = write.then(() => undefined, () => undefined);
        return reply(200, await write);
      }
      if (!["GET", "HEAD"].includes(req.method)) return reply(405, { error: "Method not allowed." });
      const asset = STATIC_FILES.get(url.pathname);
      if (!asset) return reply(404, { error: "Not found." });
      const content = await fs.readFile(path.join(ROOT, asset[0]));
      const body = asset[0] === "index.html" ? Buffer.from(content.toString("utf8").replace('<meta name="rch-server" content="">', '<meta name="rch-server" content="1">')) : content;
      res.writeHead(200, { "Content-Type": asset[1] + "; charset=utf-8", "Cache-Control": "no-store", ...headers });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) {
      console.error("Local data service error:", error.message);
      reply(error.status || 500, { error: error.status ? error.message : "Local data read/write failed. Check the server terminal. Your file was not replaced with seed data." });
    }
  });
  return { server, filename };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("PORT must be an integer from 1 to 65535.");
    process.exitCode = 1;
  } else {
    const accounts = process.env.DATABASE_URL ? createAccounts(process.env.DATABASE_URL) : null;
    const start = accounts ? accounts.migrate() : Promise.resolve();
    start.then(() => createLocalServer({ accounts, bootstrapEmail: process.env.ADMIN_BOOTSTRAP_EMAIL })).then(({ server, filename }) => {
      if (accounts) server.on("close", () => { accounts.close().catch((error) => console.error("Unable to close account service:", error.message)); });
      server.on("error", (error) => { console.error("Unable to start local app:", error.message); process.exitCode = 1; });
      const listenHost = process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");
      server.listen(port, listenHost, () => {
        console.log(`Rabbit Club Hub: http://${listenHost}:${port}/`);
        console.log(`Local data file: ${filename}`);
        if (listenHost === "127.0.0.1") console.log("Local access only. Club data is not protected for public access.");
      });
    }).catch((error) => {
      console.error("Cannot start local service:", error.message);
      if (accounts) accounts.close().catch((closeError) => console.error("Unable to close account service:", closeError.message));
      process.exitCode = 1;
    });
  }
}
module.exports = { createLocalServer };
