import test from "node:test";
import assert from "node:assert/strict";
import { validateSignup, maskEmail } from "../src/features/auth/registration";

function fields(password = " careful ") {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    name: "  Sam  ",
    email: " sam@example.org ",
    role: "artist",
    password,
    confirmation: password,
  }))
    data.set(key, value);
  return data;
}
test("registration trims identity fields, preserves passwords and omits confirmation", () => {
  assert.deepEqual(validateSignup(fields()).signup, {
    name: "Sam",
    email: "sam@example.org",
    password: " careful ",
    role: "artist",
  });
  assert.equal(maskEmail("sam@example.org"), "s•••@example.org");
});
test("registration rejects admin, empty names, invalid email and mismatched passwords", () => {
  const data = fields();
  data.set("role", "admin");
  data.set("name", " ");
  data.set("email", "sam@");
  data.set("confirmation", "different");
  assert.deepEqual(Object.keys(validateSignup(data).errors ?? {}), [
    "name",
    "email",
    "confirmation",
    "role",
  ]);
});
test("signup uses the configured Better Auth password limits", () => {
  for (const length of [7, 129])
    assert.ok(validateSignup(fields("a".repeat(length))).errors?.password);
  for (const length of [8, 128])
    assert.ok(validateSignup(fields("a".repeat(length))).signup);
});
