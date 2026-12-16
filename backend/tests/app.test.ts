import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";

test("demo mode keeps public reads but has no legacy sign-in fallback", async (t) => {
  const server = createApp(async () => ({ rows: [] })).listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const base = "http://127.0.0.1:" + addr.port + "/api";
  assert.equal((await fetch(base + "/artworks")).status, 200);
  assert.equal((await fetch(base + "/me")).status, 401);
  for (const path of ["register", "verify", "resend", "login"]) {
    const result = await fetch(base + "/auth/" + path, { method: "POST" });
    assert.equal(result.status, 404);
  }
});
