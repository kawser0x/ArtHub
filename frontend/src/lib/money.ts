export function cents(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, part = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  return amount <= 2147483647 ? amount : NaN;
}
