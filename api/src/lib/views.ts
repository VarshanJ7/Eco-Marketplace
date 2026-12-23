import type { Prisma } from '../generated/prisma/client';

/** What other people may see about a user. Never include the email or password hash here. */
export const publicUser = { id: true, name: true, faculty: true, createdAt: true } as const satisfies Prisma.UserSelect;

export const listingCard = {
  id: true, title: true, type: true, status: true, condition: true, price: true, images: true,
  wantedItem: true, createdAt: true, sellerId: true,
  category: { select: { id: true, name: true, slug: true, icon: true } },
  wantedCategory: { select: { id: true, name: true, slug: true, icon: true } },
  seller: { select: publicUser },
} as const satisfies Prisma.ListingSelect;
