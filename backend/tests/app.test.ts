import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createApp } from "../src/app.js";
test("account activation and marketplace permissions", async (t) => {
  const db = new PGlite();
  await db.exec(readFileSync("schema.sql", "utf8"));
  let code = "";
  const server = createApp(
    (sql, args) => db.query(sql, args),
    async (_, value) => {
      code = value;
    },
    "test-secret",
  ).listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await db.close();
  });
  await new Promise((resolve) => server.once("listening", () => resolve(true)));
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const port = addr.port;
  async function post(path: string, body: unknown, status: number, token = "") {
    const r = await fetch("http://127.0.0.1:" + port + "/api" + path, {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    assert.equal(r.status, status, path);
    return r;
  }
  for (const role of ["buyer", "artist"]) {
    const login = { email: role + "@example.org", password: "Test-12345" };
    await post("/auth/register", login, 202);
    await post("/auth/login", login, 401);
    const data = { code, password: login.password, name: "Example", role };
    await post("/auth/verify", { ...data, role: "admin" }, 400);
    await db.exec(
      "UPDATE users SET expires=now()-interval '1 minute' WHERE verified_at IS NULL",
    );
    await post("/auth/verify", data, 400);
    await post("/auth/resend", login, 202);
    assert.notEqual(data.code, code);
    await post("/auth/verify", { ...data, code }, 201);
    await post("/auth/verify", { ...data, code }, 400);
    const { token } = (await (
      await post("/auth/login", login, 200)
    ).json()) as { token: string };
    await post(
      "/artworks",
      {
        title: "Sunrise",
        category: "Oil",
        description: "",
        priceCents: 2500,
        stock: 1,
        imageUrl: "https://example.org/art.jpg",
      },
      role === "artist" ? 201 : 403,
      token,
    );
  }
});
