import Link from "next/link";
import Gallery from "../../../components/Gallery";
import { read, type Results } from "../../../lib/catalog";
import { cents } from "../../../lib/money";
export default async function Browse({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const value = (key: string) =>
    typeof raw[key] === "string" ? raw[key].trim() : "";
  const params = new URLSearchParams();
  for (const k of ["q", "category", "min", "max", "sort"])
    if (value(k)) params.set(k, value(k));
  const query = new URLSearchParams(params);
  const page = /^[1-9]\d{0,8}$/.test(value("page")) ? Number(value("page")) : 1;
  query.set("page", String(page));
  const min = value("min") ? cents(value("min")) : 0,
    max = value("max") ? cents(value("max")) : 2147483647;
  query.delete("min");
  query.delete("max");
  query.set("minPrice", String(min));
  query.set("maxPrice", String(max));
  const data = min <= max ? await read<Results>("artworks?" + query) : null;
  function href(n: number) {
    const p = new URLSearchParams(params);
    p.set("page", String(n));
    return "/browse?" + p;
  }
  return (
    <section className="wrap py-12 space-y-8">
      <h1>Browse artworks</h1>
      <form
        key={params.toString()}
        action="/browse"
        className="market market-panel grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label>
          Search
          <input
            name="q"
            type="search"
            maxLength={120}
            defaultValue={value("q")}
            placeholder="Title or artist"
          />
        </label>
        <label>
          Category
          <input
            name="category"
            maxLength={120}
            defaultValue={value("category")}
            placeholder="All categories"
          />
        </label>
        {["min", "max"].map((k) => (
          <label key={k}>
            {k === "min" ? "Minimum" : "Maximum"} USD
            <input
              type="number"
              min="0"
              step="0.01"
              name={k}
              defaultValue={value(k)}
            />
          </label>
        ))}
        <label>
          Sort by
          <select name="sort" defaultValue={value("sort")}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price low to high</option>
            <option value="price_desc">Price high to low</option>
          </select>
        </label>
        <button className="ah-button">Apply filters</button>
        <Link className="ah-button" data-tone="secondary" href="/browse">
          Clear filters
        </Link>
      </form>
      {!data ? (
        <p role="alert">
          Enter valid prices with minimum no higher than maximum.
        </p>
      ) : (
        <>
          <p role="status">{data.total} results</p>
          <Gallery items={data.items} />
          <nav
            aria-label="Pages"
            className="flex gap-4 items-center justify-center"
          >
            {page > 1 && (
              <Link className="ah-button" href={href(page - 1)}>
                Previous
              </Link>
            )}
            Page {page} of {Math.max(1, Math.ceil(data.total / 12))}
            {page * 12 < data.total && (
              <Link className="ah-button" href={href(page + 1)}>
                Next
              </Link>
            )}
          </nav>
        </>
      )}
    </section>
  );
}
