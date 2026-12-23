import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { Prisma } from '../generated/prisma/client';
import { requireUser } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { notify } from '../lib/notify';
import { optionalText, parse } from '../lib/validate';
import { listingCard, publicUser } from '../lib/views';

export const deals = Router();
deals.use(requireUser);

/** After a sale only the buyer reviews. After a swap both students gave something, so both may review. */
const mayReview = (deal: { kind: string; sellerId: string; buyerId: string }, userId: string) =>
  deal.buyerId === userId || (deal.kind === 'SWAP' && deal.sellerId === userId);

deals.get('/', async (req, res) => {
  const me = req.user!.id;
  const rows = await db.transaction.findMany({
    where: { OR: [{ sellerId: me }, { buyerId: me }] },
    include: {
      listing: { select: listingCard },
      offer: { select: { offeredListing: { select: listingCard } } },
      seller: { select: publicUser },
      buyer: { select: publicUser },
      reviews: { where: { reviewerId: me } },
    },
    orderBy: { completedAt: 'desc' },
  });
  res.json({
    items: rows.map(({ reviews, offer, ...deal }) => ({
      ...deal,
      offeredListing: offer.offeredListing,
      myReview: reviews[0] ?? null,
      canReview: reviews.length === 0 && mayReview(deal, me),
    })),
  });
});

deals.post('/:id/review', async (req, res) => {
  const me = req.user!;
  const input = parse(
    z.object({
      rating: z.coerce.number({ error: 'Choose 1 to 5 stars.' }).int().min(1, 'Choose 1 to 5 stars.').max(5, 'Choose 1 to 5 stars.'),
      comment: optionalText('Comment', 500),
    }),
    req.body,
  );
  const deal = await db.transaction.findUnique({ where: { id: req.params.id }, include: { listing: true } });
  if (!deal || (deal.sellerId !== me.id && deal.buyerId !== me.id)) throw notFound('Deal');
  if (!mayReview(deal, me.id)) throw new AppError(403, 'Only the buyer can review a sale.');
  const revieweeId = deal.sellerId === me.id ? deal.buyerId : deal.sellerId;
  try {
    await db.review.create({ data: { ...input, transactionId: deal.id, reviewerId: me.id, revieweeId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'You already reviewed this deal.');
    }
    throw error;
  }
  await notify({
    userId: revieweeId, type: 'REVIEW', title: 'New review', link: `/users/${revieweeId}`,
    body: `${me.name} gave you ${input.rating} out of 5 stars for "${deal.listing.title}".`,
  });
  res.status(201).json({ ok: true });
});
