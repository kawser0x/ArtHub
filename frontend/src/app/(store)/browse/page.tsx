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
  const [data, discovery] = await Promise.all([
    min <= max ? read<Results>("artworks?" + query) : null,
    read<{ categories: string[] }>("discovery").catch(() => ({
      categories: [],
    })),
  ]);
  function href(n: number) {
    const p = new URLSearchParams(params);
    p.set("page", String(n));
    return "/browse?" + p;
  }
  return (
    <section className="wrap shop-browse">
      <nav aria-label="Breadcrumb" className="shop-path">
        <Link href="/">Home</Link> / <span>Collection</span>
      </nav>
      <h1>Browse artworks</h1>
      <form
        key={params.toString()}
        action="/browse"
        className="market shop-filters"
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
            list="shop-categories"
            maxLength={120}
            defaultValue={value("category")}
            placeholder="All categories"
          />
        </label>
        <datalist id="shop-categories">
          {discovery.categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {["min", "max"].map((k) => (
          <label key={k}>
            {k === "min" ? "Minimum" : "Maximum"} USD
            <input
              type="number"
              min="0"
              step="0.01"
              name={k}
              placeholder={k === "min" ? "0" : "Any"}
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
          <div className="shop-results">
            <p role="status">
              <strong>{data.total}</strong>{" "}
              {data.total === 1 ? "result" : "results"}
            </p>
            {Array.from(params).map(([k, v]) => {
              if (k === "sort") return null;
              const next = new URLSearchParams(params);
              next.delete(k);
              return (
                <Link
                  key={k}
                  href={"/browse?" + next}
                  aria-label={`Remove filter: ${k === "min" ? "minimum $" : k === "max" ? "maximum $" : ""}${v}`}
                >
                  {k === "min" ? "From $" : k === "max" ? "Up to $" : ""}
                  {v} ×
                </Link>
              );
            })}
          </div>
          <Gallery items={data.items} />
          {!data.items.length && (
            <Link className="shop-link" href="/browse">
              Show all artworks →
            </Link>
          )}
          {(page > 1 || data.total > data.pageSize) && (
            <nav
              aria-label="Pages"
              className="flex gap-4 items-center justify-center"
            >
              {page > 1 && (
                <Link className="ah-button" href={href(page - 1)}>
                  Previous
                </Link>
              )}
              Page {page} of{" "}
              {Math.max(1, Math.ceil(data.total / data.pageSize))}
              {page * data.pageSize < data.total && (
                <Link className="ah-button" href={href(page + 1)}>
                  Next
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
