import test from "node:test";
import assert from "node:assert/strict";
import { saveProfile, changePassword } from "../src/features/profile/api";

test("saving only the name leaves the avatar untouched, null requests removal", async (t) => {
  const sent: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/me");
    assert.equal(init.method, "PATCH");
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ name: "Artist", image: null });
  });
  await saveProfile("Artist");
  await saveProfile("Artist", null);
  assert.deepEqual(sent, [
    { name: "Artist" },
    { name: "Artist", avatarUploadId: null },
  ]);
});

test("password updates revoke older sessions and keep provider details private", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/auth/change-password");
    assert.deepEqual(JSON.parse(String(init.body)), {
      currentPassword: "original",
      newPassword: "new-password",
      revokeOtherSessions: true,
    });
    return Response.json(
      { code: "INVALID_PASSWORD", message: "Private details" },
      { status: 400 },
    );
  });
  await assert.rejects(changePassword("original", "new-password"), {
    message: "The current password is incorrect.",
  });
});
