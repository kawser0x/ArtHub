import test from "node:test";
import assert from "node:assert/strict";
import { authPreview } from "./auth-preview.mjs";

test("preview, retry, and reuse an owned image after a listing validation error", async (t) => {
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
  await input.setInputFiles(image);
  await picker.getByRole("button", { name: "Keep previous image" }).click();
  assert.equal(await readId(), uploadId);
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
});
