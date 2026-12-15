import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";

test("HTTP responses use request IDs and never reflect input or internal errors", async (t) => {
  const sensitive = "private-test-marker";
  let offline = false;
  const server = createApp(
    async (sql) => {
      if (offline || sql !== "SELECT 1")
        throw Error("postgresql://user:" + sensitive + "@db/private");
      return { rows: [] };
    },
    async () => {},
    sensitive,
  ).listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const root = "http://127.0.0.1:" + addr.port + "/api";
  const healthy = await fetch(root + "/health");
  assert.equal(healthy.status, 200);
  assert.deepEqual(await healthy.json(), { status: "ok" });
  const ids = new Set<string>();
  async function check(
    path: string,
    status: number,
    code: string,
    body?: string,
    type = "application/json",
  ) {
    const response = await fetch(root + path, {
      method: body ? "POST" : "GET",
      body,
      headers: { "Content-Type": type, "X-Request-Id": sensitive },
    });
    assert.equal(response.status, status, path);
    assert.match(
      response.headers.get("content-type") ?? "",
      /^application\/json/,
    );
    const id = response.headers.get("x-request-id");
    assert(id && !ids.has(id));
    ids.add(id);
    const text = await response.text();
    assert(!text.includes(sensitive));
    const { error } = JSON.parse(text);
    assert.equal(typeof error.message, "string");
    assert.deepEqual(JSON.parse(text), {
      error: { code, requestId: id, message: error.message },
    });
  }
  await check("/unknown/" + sensitive, 404, "NOT_FOUND");
  await check("/favorites/missing/path", 404, "NOT_FOUND");
  await check("/auth/login", 400, "INVALID_JSON", '{"password":"' + sensitive);
  await check(
    "/auth/register",
    400,
    "INVALID_INPUT",
    JSON.stringify({ email: sensitive }),
  );
  await check(
    "/auth/login",
    415,
    "UNSUPPORTED_MEDIA_TYPE",
    sensitive,
    "text/plain",
  );
  await check(
    "/auth/login",
    413,
    "PAYLOAD_TOO_LARGE",
    JSON.stringify("a".repeat(33000)),
  );
  await check("/me", 401, "UNAUTHORIZED");
  await check("/artworks?offset=-1", 400, "INVALID_INPUT");
  await check("/artworks/" + sensitive, 400, "INVALID_INPUT");
  await check("/artworks", 500, "INTERNAL_ERROR");
  offline = true;
  await check("/health", 503, "DATABASE_UNAVAILABLE");
});
