import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";
import type { ContactSender } from "../src/modules/contact.js";

const input = {
  name: " Demo ",
  email: "demo@example.org",
  topic: "Orders",
  message: "  Where is my print?  ",
};
async function setup(t: TestContext, send?: ContactSender) {
  const server = createApp(
    async () => ({ rows: [] }),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    send,
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const addr = server.address();
  assert(addr && typeof addr === "object");
  return (data: unknown, type = "application/json") =>
    fetch("http://127.0.0.1:" + addr.port + "/api/contact", {
      method: "POST",
      headers: { "Content-Type": type },
      body: JSON.stringify(data),
    });
}
test("public contact validates input and restricts the sender to reply-to", async (t) => {
  const messages: Parameters<ContactSender>[0][] = [];
  const post = await setup(t, async (m) => messages.push(m));
  assert.equal((await post(input, "text/plain")).status, 415);
  for (const bad of [
    { email: "bad\r\nBcc:x@example.org" },
    { message: " " },
    { message: "x".repeat(3001) },
    { to: "other@example.org" },
  ])
    assert.equal((await post({ ...input, ...bad })).status, 400);
  assert.equal((await post(input)).status, 204);
  assert.deepEqual(messages, [
    {
      replyTo: input.email,
      subject: "ArtHub contact • Orders",
      text: "Name: Demo\nEmail: demo@example.org\nTopic: Orders\n\nWhere is my print?",
    },
  ]);
  assert.equal((await post(input)).status, 429);
  assert.equal(messages.length, 1);
});
test("contact fails closed without SMTP and hides delivery errors", async (t) => {
  const off = await setup(t);
  assert.equal((await off(input)).status, 503);
  const post = await setup(t, async () => {
    throw Error("private credentials");
  });
  const res = await post(input);
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /credentials|demo@example.org/);
});
