import test from "node:test";
import assert from "node:assert/strict";
import {
  validateImage,
  hostedImage,
  uploadImage,
} from "../src/features/uploads/uploadImage";

test("picker rejects unsupported, empty and oversized files", () => {
  const file = (size: number, type = "image/jpeg") =>
    new File([new Uint8Array(size)], "art.jpg", { type });
  assert.ok(validateImage(file(1, "image/svg+xml")));
  assert.ok(validateImage(file(0)));
  assert.ok(validateImage(file(5242881)));
  assert.equal(validateImage(file(5242880)), null);
});
test("only direct HTTPS imgBB images are accepted", async (t) => {
  assert.ok(hostedImage("https://i.ibb.co/item/art.png"));
  for (const url of [
    "https://i.ibb.co.example/art.jpg",
    "http://i.ibb.co/art.png",
    "data:image/png,",
    "https://user@i.ibb.co/art.png",
  ])
    assert.ok(!hostedImage(url));
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      purpose: "avatar",
      uploadId: "example",
      url: "https://i.ibb.co/item/art.png",
    }),
  );
  await assert.rejects(
    uploadImage(
      new File(["test"], "x.png"),
      "artwork",
      new AbortController().signal,
    ),
    /invalid response/,
  );
});
