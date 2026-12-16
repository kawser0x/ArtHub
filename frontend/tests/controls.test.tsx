import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup as render } from "react-dom/server";
import FormField from "../src/components/ui/FormField";
import AppButton from "../src/components/ui/AppButton";
test("field exposes the label, hint and validation error together", () => {
  const html = render(
    <FormField
      label="Name"
      id="name"
      hint="Full name"
      error="Enter your name"
    />,
  );
  assert.match(html, /for="name"/);
  assert.match(html, /aria-describedby="name-hint name-error"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="alert"/);
});
test("busy actions prevent duplicate submission", () => {
  const html = render(<AppButton busyLabel="Saving…">Save</AppButton>);
  assert.match(html, /disabled/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /Saving…/);
});
