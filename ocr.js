"use strict";

let busy = false;

async function readPhoto(data) {
  if (busy) throw new Error("Another control sheet is being read. Please try again shortly.");
  if (!Buffer.isBuffer(data) || !data.length || data.length > 10 * 1024 * 1024) throw new Error("Choose a photo of at most 10 MB.");
  busy = true;
  try {
    const sharp = require("sharp");
    const image = await sharp(data, { limitInputPixels: 25000000 }).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).greyscale().normalise().png().toBuffer();
    return await new Promise((resolve, reject) => {
      const { fork } = require("node:child_process");
      const child = fork(__filename, [], { stdio: ["ignore", "ignore", "inherit", "ipc"], execArgv: [] });
      let result, failure;
      const timer = setTimeout(() => {
        failure = new Error("Photo recognition timed out. Try a clearer, smaller photo.");
        child.kill();
      }, 120000);
      child.once("message", (message) => { result = message; });
      child.once("error", (error) => { clearTimeout(timer); reject(error); });
      child.once("exit", (code) => {
        clearTimeout(timer);
        if (failure) reject(failure);
        else if (code !== 0 || !result || result.error) reject(new Error(result?.error || "Local OCR stopped before reading the photo."));
        else resolve(result);
      });
      child.send(image.toString("base64"), (error) => {
        if (error) { failure = error; child.kill(); }
      });
    });
  } finally { busy = false; }
}

module.exports = { readPhoto };

if (require.main === module) {
  process.once("message", async (image) => {
    let worker;
    try {
      const { createWorker } = require("tesseract.js");
      const { langPath } = require("@tesseract.js-data/eng");
      worker = await createWorker("eng", 1, { langPath, cacheMethod: "none", gzip: true });
      await worker.setParameters({ tessedit_pageseg_mode: "6" });
      const { data: result } = await worker.recognize(Buffer.from(image, "base64"));
      if (!result.text.trim()) throw new Error("No text could be read. Try a clearer photo or enter the results manually.");
      await worker.terminate();
      worker = null;
      process.send({ text: result.text, confidence: result.confidence }, () => process.exit(0));
    } catch (error) {
      console.error("Control sheet recognition failed:", error.message);
      try { if (worker) await worker.terminate(); }
      finally { process.send({ error: error.message }, () => process.exit(1)); }
    }
  });
}
