/* Local-only JSON-file demo service; not a production authentication server.
   © 2026 HopNcode and Warren Ledger. All rights reserved. */
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const B = require("./js/data.js");
const presentationSlides = require("./presentation/slides.js");

const ROOT = __dirname;
const MAX_DATA_BYTES = 10 * 1024 * 1024;
const STATIC_FILES = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/assets/favicon.png", [path.join("assets", "favicon.png"), "image/png"]],
  ["/css/styles.css", [path.join("css", "styles.css"), "text/css"]],
  ["/presentation/", [path.join("presentation", "index.html"), "text/html"]],
  ["/presentation/index.html", [path.join("presentation", "index.html"), "text/html"]],
  ...[["presentation.css", "text/css"], ["presentation.js", "text/javascript"], ["slides.js", "text/javascript"]].map(([file, type]) =>
    ["/presentation/" + file, [path.join("presentation", file), type]]),
  ...presentationSlides.map((slide) => ["/presentation/" + slide.image, [path.join("presentation", "screenshots", path.basename(slide.image)), "image/png"]]),
  ...["data", "integrity", "samples", "core", "email", "admin", "records", "public", "workspaces", "entries", "portal", "storage"].map((name) =>
    ["/js/" + name + ".js", [path.join("js", name + ".js"), "text/javascript"]]),
]);
const revisionOf = (text) => crypto.createHash("sha256").update(text).digest("hex");

async function createLocalServer(options = {}) {
  const dataDir = options.dataDir || path.join(ROOT, "private-data");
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
    const reply = (status, value) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(JSON.stringify(value));
    };
    if (!hosts.includes(host)) return reply(403, { error: "This service accepts local requests only." });
    if (req.headers.origin && req.headers.origin !== "http://" + host) return reply(403, { error: "Cross-origin requests are not allowed." });
    const url = new URL(req.url, "http://" + host);
    try {
      if (url.pathname === "/api/data" && req.method === "GET") {
        return reply(200, Object.assign(await readData(), { token }));
      }
      if (url.pathname === "/api/data" && req.method === "PUT") {
        if (req.headers["x-club-hub-token"] !== token) return reply(403, { error: "Reload the app before saving." });
        if (req.headers["content-type"] !== "application/json") return reply(415, { error: "Data must be JSON." });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > MAX_DATA_BYTES) return reply(413, { error: "Data file exceeds the 10 MB local-demo limit." });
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
      res.writeHead(200, { "Content-Type": asset[1] + "; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : content);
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
    createLocalServer().then(({ server, filename }) => {
      server.on("error", (error) => { console.error("Unable to start local app:", error.message); process.exitCode = 1; });
      server.listen(port, "127.0.0.1", () => {
        console.log(`Rabbit Club Hub: http://127.0.0.1:${port}/`);
        console.log(`Local data file: ${filename}`);
        console.log("Local testing only. No real authentication, email delivery or remote access.");
      });
    }).catch((error) => {
      console.error("Cannot open local data file:", error.message);
      process.exitCode = 1;
    });
  }
}
module.exports = { createLocalServer };
