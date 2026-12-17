import "server-only";
import { notFound } from "next/navigation";
import type { Artwork } from "../components/Gallery";
export type Results = {
  items: Artwork[];
  page: number;
  total: number;
  pageSize: number;
};
export async function read<T>(path: string): Promise<T> {
  const res = await fetch(
    new URL("/api/" + path, process.env.API_ORIGIN || "http://127.0.0.1:4000"),
    { cache: "no-store", signal: AbortSignal.timeout(10000) },
  );
  if (res.status === 404 || res.status === 400) notFound();
  if (!res.ok) throw Error("Catalog unavailable");
  return res.json();
}
