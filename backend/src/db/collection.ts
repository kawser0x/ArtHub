export const studios = ["ArtHub Studio", "Mira Sen", "Rafi Noor"].map(
  (name, i) => ({
    id: "ad020000-0000-4000-8000-00000000000" + [1, 3, 4][i],
    name,
    role: "artist",
    email: i
      ? "studio" + i + "@example.invalid"
      : "seed-artist@example.invalid",
  }),
);
const prints = [
  ["Saltwater", "coast", 24000, 0, 3, "Digital print"],
  ["Orchard", "orchard", 32000, 0, 2, "Digital print"],
  ["The crossing", "crossing", 18500, 0, 4, "Digital print"],
  ["Evening tide", "tide", 27500, 0, 1, "Digital print"],
  ["Winter edition", "orchard", 12500, 1, 18, "Limited edition"],
  ["Headlands study", "coast", 19000, 2, 7, "Landscape"],
] as const;
export const artworks = prints.map(
  ([title, image, priceCents, studio, seededSales, category], i) => ({
    id: "ad020000-0000-4000-8001-00000000000" + i,
    uploadId: "ad020000-0000-4000-8002-00000000000" + i,
    title,
    artistId: studios[studio].id,
    priceCents,
    stock: 1,
    isPrint: true,
    description: title,
    category,
    seededSales,
    imageUrl: "/art/" + image + ".svg",
  }),
);
