import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const children = [];
// Next's production rewrite is fixed at build time. A separate dev server
// lets us test a fresh API while the user's production preview stays up.
const isolated = process.argv.includes("--isolated");
const apiPort = isolated ? 4100 : 4000;
const webPort = isolated ? 3100 : 3000;
if (isolated) process.env.API_ORIGIN = "http://127.0.0.1:" + apiPort;
async function start(folder, args, port, path) {
  const child = spawn(process.execPath, args, {
    cwd: folder,
    stdio: "inherit",
    env: { ...process.env, PORT: String(port) },
  });
  children.push(child);
  for (let i = 0; i < 90; i++) {
    if (child.exitCode !== null) throw Error("Service stopped during startup");
    try {
      const response = await fetch("http://127.0.0.1:" + port + path, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return response;
    } catch {
      /* Wait for the listener. */
    }
    await delay(500);
  }
  throw Error("Startup failed for " + folder);
}
try {
  await start("backend", ["dist/src/demo.js"], apiPort, "/api/health");
  const page = await start(
    "frontend",
    [
      "node_modules/next/dist/bin/next",
      ...(isolated ? ["dev", "--webpack"] : ["start"]),
      "-H",
      "127.0.0.1",
    ],
    webPort,
    "/",
  );
  const base = "http://127.0.0.1:" + webPort;
  assert.match(await page.text(), /ArtHub/);
  assert.deepEqual(await (await fetch(base + "/api/health")).json(), {
    status: "ok",
  });
  const data = await (await fetch(base + "/api/artworks")).json();
  assert.equal(data.length, 4);
  for (const art of data)
    assert.equal((await fetch(base + art.image_url)).status, 200);
  console.log("Home, proxied health, catalog and four artwork assets passed.");
} finally {
  for (const child of children) child.kill();
}
