import type { PrismaClient } from "../generated/prisma/client.js";

// Stable IDs let a second run fill missing records without overwriting edits.
import { studios, artworks } from "./collection.js";
const buyerId = "ad020000-0000-4000-8000-000000000002";
export async function seedDevelopment(prisma: PrismaClient) {
  await prisma.$transaction([
    prisma.user.createMany({
      data: [
        ...studios,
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
        ownerId: a.artistId,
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
