import Link from "next/link";
import { read, type Results } from "../../../../lib/catalog";
import Gallery from "../../../../components/Gallery";
export default async function Artist({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const artist = await read<{ id: string; name: string }>(
    "artists/" + encodeURIComponent((await params).id),
  );
  const page = Number((await searchParams).page || 1);
  const data = await read<Results>(
    "artworks?artist=" + artist.id + "&page=" + page,
  );
  return (
    <section className="wrap py-12 space-y-6">
      <p className="eyebrow">Artist · {data.total} works</p>
      <h1>{artist.name}</h1>
      <Gallery items={data.items} />
      <nav className="flex gap-4">
        {page > 1 && (
          <Link className="ah-button" href={"?page=" + (page - 1)}>
            Previous
          </Link>
        )}
        {page * 12 < data.total && (
          <Link className="ah-button" href={"?page=" + (page + 1)}>
            Next
          </Link>
        )}
      </nav>
    </section>
  );
}
