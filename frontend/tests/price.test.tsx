import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import Price from "../src/components/Price";
test("prices use cents without losing trailing zeros", () => {
  assert.equal(
    renderToStaticMarkup(<Price cents={1250} />),
    "<strong>$12.50</strong>",
  );
});
