import React from "react";
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
export default function Price({ cents }: { cents: number }) {
  return <strong>{usd.format(cents / 100)}</strong>;
}
