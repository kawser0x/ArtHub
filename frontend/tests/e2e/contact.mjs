import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("about, privacy and contact form delivery, retries and limits", async (t) => {
  const mail = [];
  let fail = true;
  const { browser, origin } = await authPreview(
    t,
    undefined,
    undefined,
    undefined,
    async (message) => {
      if (fail) {
        fail = false;
        throw Error("test mail outage");
      }
      if (message.recipient === "user" && mail.length === 3)
        throw Error("confirmation unavailable");
      mail.push(message);
    },
  );
  const p = await browser.newPage({
    baseURL: origin,
    viewport: { width: 390, height: 865 },
  });
  p.setDefaultTimeout(12000);
  await p.goto("/about");
  await p
    .locator("main")
    .getByRole("link", { name: /Contact us/ })
    .click();
  const form = p.getByRole("form", { name: "Contact ArtHub" });
  await form.getByRole("link", { name: "privacy policy" }).click();
  await p
    .getByRole("navigation", { name: "Policy sections" })
    .getByText("Contact messages")
    .click();
  await p.waitForURL("**/privacy#support");
  await p
    .locator("main")
    .getByRole("link", { name: /Contact ArtHub/ })
    .click();
  const submit = () =>
    form.getByRole("button", { name: "Send message" }).click();
  await submit();
  assert.equal(await form.locator("input:invalid").count(), 2);
  await form.getByLabel("Your name").fill("Demo");
  await form.getByLabel("Email address").fill("demo@example.org");
  await form.getByLabel("Topic").selectOption("Privacy");
  const message = form.locator("textarea");
  await message.fill("   ");
  await submit();
  await form.getByText(/Spaces alone/).waitFor();
  await message.fill("Please help with my profile.");
  await submit();
  await form.getByText(/draft is still here/).waitFor();
  assert.equal(await message.inputValue(), "Please help with my profile.");
  await submit();
  await p.getByText("Message sent", { exact: true }).waitFor();
  await p.getByText(/We sent a confirmation/).waitFor();
  assert.equal(mail.length, 2);
  assert.equal(mail[0].replyTo, "demo@example.org");
  assert.match(mail[0].text, /Please help with my profile/);
  assert.equal(mail[1].to, "demo@example.org");
  assert.doesNotMatch(mail[1].text, /Please help with my profile/);
  await p.getByText("Send another message").click();
  assert.equal(await message.inputValue(), "");
  await p.setViewportSize({ width: 1280, height: 900 });
  await form.getByLabel("Your name").fill("Demo");
  await form.getByLabel("Email address").fill("demo@example.org");
  await form.getByLabel("Topic").selectOption("Orders");
  await message.fill("Check my order");
  await submit();
  await p.getByText(/don’t need to submit again/).waitFor();
  await p.getByText("Send another message").click();
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await p.request.post("/api/contact", { data: {} })).status(),
      400,
    );
  await form.getByLabel("Your name").fill("Demo");
  await form.getByLabel("Email address").fill("demo@example.org");
  await form.getByLabel("Topic").selectOption("Account");
  await message.fill("Second message");
  await submit();
  await form.getByText(/Too many attempts/).waitFor();
  assert.equal(mail.length, 3);
});
