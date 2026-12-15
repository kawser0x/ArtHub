import type { PrismaClient } from "../generated/prisma/client.js";

// Stable IDs let a second run fill missing records without overwriting edits.
const artistId = "ad020000-0000-4000-8000-000000000001";
const buyerId = "ad020000-0000-4000-8000-000000000002";
const prints = [
  ["Saltwater", "coast", 24000],
  ["Orchard", "orchard", 32000],
  ["The crossing", "crossing", 18500],
  ["Evening tide", "tide", 27500],
] as const;

export async function seedDevelopment(prisma: PrismaClient) {
  const artworks = prints.map(([title, image, priceCents], i) => ({
    id: "ad020000-0000-4000-8001-00000000000" + i,
    uploadId: "ad020000-0000-4000-8002-00000000000" + i,
    title,
    artistId,
    priceCents,
    stock: 1,
    description: title,
    category: "Digital print",
    imageUrl: "/art/" + image + ".svg",
  }));
  await prisma.$transaction([
    prisma.user.createMany({
      data: [
        {
          id: artistId,
          name: "ArtHub Studio",
          email: "seed-artist@example.invalid",
          role: "artist",
        },
        {
          id: buyerId,
          name: "ArtHub Collector",
          email: "seed-buyer@example.invalid",
          role: "buyer",
        },
      ],
      skipDuplicates: true,
    }),
    prisma.upload.createMany({
      data: artworks.map((a) => ({
        id: a.uploadId,
        ownerId: artistId,
        url: a.imageUrl,
        purpose: "artwork" as const,
      })),
      skipDuplicates: true,
    }),
    prisma.artwork.createMany({ data: artworks, skipDuplicates: true }),
    prisma.favorite.createMany({
      data: [{ buyerId, artworkId: artworks[0].id }],
      skipDuplicates: true,
    }),
  ]);
}
