import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";
import { deliverPublicationEmails } from "../../../backend/dist/src/modules/artworks/email.js";

test("publish, edit, browse and archive artwork with an owned image", async (t) => {
  let calls = 0;
  const { browser, origin, inbox, db } = await authPreview(
    t,
    undefined,
    async (image) => {
      calls++;
      if (calls === 1) throw new Error("Temporary host failure");
      assert.equal(image.type, "image/png");
      return "https://i.ibb.co/test/image.png";
    },
  );
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 375, height: 812 },
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const account = {
    name: "Artist",
    role: "artist",
    email: "uploads@example.org",
    password: "Example-123",
  };
  const post = (path, data) =>
    context.request.post("/api/" + path, { headers: { origin }, data });
  assert.equal((await post("auth/sign-up/email", account)).status(), 200);
  await page.goto(inbox.get(account.email));
  await page.getByText("Email verified").waitFor();
  assert.equal(
    (
      await post("auth/sign-in/email", {
        email: account.email,
        password: account.password,
      })
    ).status(),
    200,
  );
  await page.goto("/dashboard/artist", { waitUntil: "networkidle" });
  await page.getByText("5 of 5 left").waitFor();
  const bytes = Buffer.from(
    await page.evaluate(
      () => document.createElement("canvas").toDataURL().split(",")[1],
    ),
    "base64",
  );
  await page.route("https://i.ibb.co/**", (route) =>
    route.fulfill({ body: bytes, contentType: "image/png" }),
  );
  const image = { name: "print.png", mimeType: "image/png", buffer: bytes };
  const picker = page.getByRole("group", { name: "Artwork image" });
  const input = picker.locator('input[type="file"]');
  await input.setInputFiles({ ...image, mimeType: "text/plain" });
  await picker.getByRole("alert").waitFor();
  assert.equal(calls, 0);
  await input.setInputFiles(image);
  await picker.getByAltText("Artwork preview").waitFor();
  assert.equal(calls, 0);
  await picker.getByRole("button", { name: "Upload image" }).click();
  await picker.getByRole("button", { name: "Retry upload" }).click();
  await picker.getByText("Uploaded").waitFor();
  const readId = () => picker.locator('[name="uploadId"]').inputValue();
  const uploadId = await readId();
  const listing = {
    title: "Study",
    category: "Print",
    description: "",
    priceCents: 0,
    stock: 1,
    uploadId,
  };
  assert.equal((await post("artworks", listing)).status(), 400);
  assert.equal(await db.prisma.publicationEmail.count(), 0);
  assert.equal(await readId(), uploadId);
  assert.equal(
    (
      await post("artworks", {
        ...listing,
        priceCents: 1200,
        uploadId: await readId(),
      })
    ).status(),
    201,
  );
  assert.equal(calls, 2);
  const notices = [];
  const deliver = () =>
    deliverPublicationEmails(
      db.pool,
      origin,
      "admin@example.org",
      async (mail) => {
        notices.push(mail);
      },
    );
  await deliver();
  assert.equal(notices.length, 2);
  notices.length = 0;
  await input.setInputFiles(image);
  await picker.getByRole("button", { name: "Keep previous image" }).click();
  assert.equal(await readId(), uploadId);
  await page.getByLabel("Title", { exact: true }).fill("Sea breeze");
  await page.getByLabel("Category", { exact: true }).fill("Coast");
  await page.getByLabel("Price (USD)").fill("29.01");
  await page.getByRole("button", { name: "Publish artwork" }).click();
  const row = page.getByRole("row").filter({ hasText: "Sea breeze" });
  await row.getByText("$29.01").waitFor();
  await page.getByText("3 of 5 left").waitFor();
  await deliver();
  await deliver();
  assert.deepEqual(
    notices.map((m) => m.to).sort(),
    ["admin@example.org", account.email].sort(),
  );
  for (const mail of notices) {
    assert.match(mail.text, /Sea breeze/);
    assert.match(mail.text, /\$29\.01 USD/);
    const link = new URL(mail.text.split("\n").at(-1));
    assert.equal(link.origin, origin);
    const details = await context.request.get("/api" + link.pathname);
    assert.equal((await details.json()).title, "Sea breeze");
  }
  await row.getByText("Edit").click();
  await page.getByRole("heading", { name: "Edit artwork" }).waitFor();
  assert.equal(
    await page.getByLabel("Title", { exact: true }).inputValue(),
    "Sea breeze",
  );
  await page.getByLabel("Title", { exact: true }).fill("Morning breeze");
  await page.getByRole("button", { name: "Save changes" }).click();
  const edited = page.getByRole("row").filter({ hasText: "Morning breeze" });
  await edited.waitFor();
  await deliver();
  assert.equal(notices.length, 2);
  await edited.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await edited.getByRole("link", { name: "Morning breeze" }).click();
  await page.getByRole("heading", { name: "Morning breeze" }).waitFor();
  const details = page.url();
  const guest = await browser.newPage({ baseURL: origin });
  await guest.goto("/");
  await guest.getByText("Coast", { exact: true }).click();
  await guest.waitForURL("**/browse?category=Coast");
  await guest
    .getByRole("link", { name: "Morning breeze", exact: true })
    .click();
  await guest.locator("main a[href^='/artists/']").click();
  await guest.getByRole("heading", { name: "Artist", exact: true }).waitFor();
  const profile = guest.url();
  for (const width of [320, 375, 640, 768, 1024, 1360]) {
    await guest.setViewportSize({ width, height: 820 });
    assert.equal(
      await guest.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await guest.getByLabel("Category").selectOption("Coast");
  await guest.getByRole("button", { name: "Apply", exact: true }).click();
  await guest.waitForURL((url) => url.searchParams.get("category") === "Coast");
  assert.equal(await guest.getByRole("article").count(), 1);
  await guest
    .getByRole("link", { name: "Morning breeze", exact: true })
    .click();
  await guest.waitForURL(details);
  for (const [width, count] of [
    [375, 2],
    [640, 3],
    [800, 3],
    [1024, 4],
    [1280, 4],
  ]) {
    await guest.setViewportSize({ width, height: 820 });
    await guest.goto("/browse?category=Coast");
    await guest.reload();
    await guest.locator("article").first().waitFor({ state: "visible" });
    assert.equal(await guest.getByLabel("Category").inputValue(), "Coast");
    assert.equal(
      await guest
        .locator("article")
        .first()
        .evaluate(
          (el) =>
            getComputedStyle(el.parentElement).gridTemplateColumns.split(" ")
              .length,
        ),
      count,
    );
  }
  await guest.goto("/browse?page=2");
  await guest.getByLabel("Category").fill("Coast");
  await guest.getByRole("button", { name: "Apply filters" }).click();
  await guest.getByText("Morning breeze", { exact: true }).waitFor();
  assert.equal(new URL(guest.url()).searchParams.has("page"), false);
  assert.equal(await guest.getByRole("article").count(), 1);
  await guest.close();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Remove artwork" }).click();
  await page.waitForURL("**/dashboard/artist");
  assert.equal((await context.request.get(details)).status(), 404);
  assert.equal(
    await db.prisma.artwork.count({ where: { removedAt: { not: null } } }),
    1,
  );
  await page.getByRole("link", { name: "Profile settings" }).click();
  const avatar = page.getByRole("group", { name: "Avatar image" });
  await avatar.locator('input[type="file"]').setInputFiles(image);
  await avatar.getByRole("button", { name: "Upload image" }).click();
  await avatar.getByText("Uploaded").waitFor();
  assert.equal(await db.prisma.upload.count(), 2);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  assert.equal(calls, 3);
  for (let n = 3; n <= 5; n++) {
    assert.equal(
      (
        await post("artworks", {
          ...listing,
          title: "Print " + n,
          priceCents: n * 100,
        })
      ).status(),
      201,
    );
  }
  assert.equal(
    (await post("artworks", { ...listing, priceCents: 600 })).status(),
    409,
  );
  await page.goto("/dashboard/artist");
  await page.getByText("0 of 5 left").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "+ New artwork" }).count(),
    0,
  );
  for (const size of [10, 20, 30])
    await page.getByText(size + " more artworks").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await page.getByRole("link", { name: "View public profile" }).click();
  await page.waitForURL(profile);
  await page.locator("article").first().waitFor();
  assert.equal(await page.getByRole("article").count(), 4);
  await page.getByLabel("Sort by").selectOption("price_asc");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("sort") === "price_asc");
  assert.deepEqual(await page.locator("article h3").allTextContents(), [
    "Print 3",
    "Print 4",
    "Print 5",
    "Study",
  ]);
  await page.waitForLoadState("networkidle");
  await context.close();
});
