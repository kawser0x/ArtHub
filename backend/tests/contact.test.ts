import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";
import { contactEnvelope, type ContactSender } from "../src/modules/contact.js";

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
  const response = await post(input);
  assert.equal(response.status, 204);
  const reference = "Reference: " + response.headers.get("x-request-id");
  assert.deepEqual(messages[0], {
    recipient: "admin",
    replyTo: input.email,
    subject: "ArtHub contact • Orders",
    text:
      reference +
      "\nName: Demo\nEmail: demo@example.org\nTopic: Orders\n\nWhere is my print?",
  });
  const receipt = messages[1];
  assert.equal(receipt.recipient, "user");
  assert.equal(receipt.to, input.email);
  assert.equal(receipt.subject, "ArtHub received your message");
  assert.ok(receipt.text.includes(reference));
  assert.doesNotMatch(receipt.text, /Demo|Where is my print|demo@example.org/);
  const [admin, user] = messages.map((message) =>
    contactEnvelope(message, "sender@example.org", "team@example.org"),
  );
  assert.equal(admin.to, "team@example.org");
  assert.equal(admin.replyTo, input.email);
  assert.equal(user.to, input.email);
  assert.equal(user.replyTo, undefined);
  assert.equal(user.from, "sender@example.org");
  assert.equal(admin.from, user.from);
  assert.equal((await post(input)).status, 429);
  assert.equal(messages.length, 2);
});
test("contact fails closed without SMTP and hides delivery errors", async (t) => {
  const off = await setup(t);
  assert.equal((await off(input)).status, 503);
  const recipients: string[] = [];
  const post = await setup(t, async (mail) => {
    recipients.push(mail.recipient);
    throw Error("private credentials");
  });
  const res = await post(input);
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /credentials|demo@example.org/);
  assert.deepEqual(recipients, ["admin"]);
});
test("a failed confirmation does not repeat the admin message", async (t) => {
  const recipients: string[] = [];
  const post = await setup(t, async (mail) => {
    recipients.push(mail.recipient);
    if (mail.recipient === "user") throw Error("SMTP unavailable");
  });
  const res = await post(input);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { confirmationSent: false });
  assert.deepEqual(recipients, ["admin", "user"]);
});
