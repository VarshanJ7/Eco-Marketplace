import { Router } from 'express';
import { z } from 'zod';
import { db, type Tx } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { requireUser } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { findSwapMatches } from '../lib/matcher';
import { logActivity, notify, type Note } from '../lib/notify';
import { isOurPhoto } from '../lib/storage';
import { money, optionalText, page, parse, text } from '../lib/validate';
import { listingCard, publicUser } from '../lib/views';

export const listings = Router();
const PAGE_SIZE = 24;

const search = z.object({
  q: z.string().trim().max(100).catch(''),
  category: z.string().max(60).optional().catch(undefined),
  type: z.enum(['sell', 'swap']).optional().catch(undefined),
  condition: z.enum(['LIKE_NEW', 'GOOD', 'FAIR']).optional().catch(undefined),
  min: z.coerce.number().min(0).max(1e6).optional().catch(undefined),
  max: z.coerce.number().min(0).max(1e6).optional().catch(undefined),
  seller: z.string().max(40).optional().catch(undefined),
  sort: z.enum(['newest', 'price-asc', 'price-desc']).catch('newest'),
  page,
});

listings.get('/', async (req, res) => {
  // An empty box in the filter form means "no filter", not zero.
  const query = Object.fromEntries(Object.entries(req.query).filter(([, value]) => value !== ''));
  const f = parse(search, query);
  const contains = (word: string) => ({ contains: word.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const });
  const where: Prisma.ListingWhereInput = {
    status: 'ACTIVE',
    seller: { suspendedAt: null },
    ...(f.seller && { sellerId: f.seller }),
    ...(f.category && { category: { slug: f.category } }),
    ...(f.condition && { condition: f.condition }),
    ...(f.type && { type: { in: [f.type === 'sell' ? 'SELL' : 'SWAP', 'BOTH'] } }),
    ...((f.min !== undefined || f.max !== undefined) && { price: { gte: f.min, lte: f.max } }),
    // Every word must appear somewhere in the listing.
    AND: f.q
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ({
        OR: [
          { title: contains(word) },
          { description: contains(word) },
          { wantedItem: contains(word) },
          { category: { name: contains(word) } },
        ],
      })),
  };
  const newest = [{ createdAt: 'desc' }, { id: 'desc' }] satisfies Prisma.ListingOrderByWithRelationInput[];
  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    f.sort === 'newest'
      ? newest
      : [{ price: { sort: f.sort === 'price-asc' ? 'asc' : 'desc', nulls: 'last' } }, ...newest];

  const [items, total] = await Promise.all([
    db.listing.findMany({ where, select: listingCard, orderBy, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.listing.count({ where }),
  ]);
  res.json({ items, total, page: f.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
});

listings.get('/mine', requireUser, async (req, res) => {
  const items = await db.listing.findMany({
    where: { sellerId: req.user!.id, status: { not: 'REMOVED' } },
    select: { ...listingCard, _count: { select: { offers: { where: { status: 'PENDING' } } } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ items });
});

/** Swap matches for the logged-in student, best first. */
listings.get('/matches', requireUser, async (req, res) => {
  const me = req.user!.id;
  const active = { status: 'ACTIVE' as const, seller: { suspendedAt: null } };
  const rows = await db.swapMatch.findMany({
    where: { listingA: active, listingB: active, OR: [{ listingA: { sellerId: me } }, { listingB: { sellerId: me } }] },
    include: { listingA: { select: listingCard }, listingB: { select: listingCard } },
    orderBy: [{ level: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });
  res.json({
    items: rows.map((row) => {
      const [mine, theirs] =
        row.listingA.sellerId === me ? [row.listingA, row.listingB] : [row.listingB, row.listingA];
      return { id: row.id, level: row.level, createdAt: row.createdAt, mine, theirs };
    }),
  });
});

listings.get('/:id', async (req, res) => {
  const listing = await db.listing.findUnique({
    where: { id: req.params.id },
    select: { ...listingCard, description: true, categoryId: true, wantedCategoryId: true, seller: { select: { ...publicUser, suspendedAt: true } } },
  });
  const isMine = listing?.sellerId === req.user?.id;
  const isAdmin = req.user?.role === 'ADMIN';
  if (!listing || ((listing.status === 'REMOVED' || listing.seller.suspendedAt) && !isAdmin)) throw notFound('Listing');

  const [rating, deals, myOffer] = await Promise.all([
    db.review.aggregate({ where: { revieweeId: listing.sellerId }, _avg: { rating: true }, _count: true }),
    db.transaction.count({ where: { OR: [{ sellerId: listing.sellerId }, { buyerId: listing.sellerId }] } }),
    req.user && !isMine
      ? db.offer.findFirst({
          where: { listingId: listing.id, buyerId: req.user.id, status: { in: ['PENDING', 'ACCEPTED'] } },
          include: { offeredListing: { select: { id: true, title: true } } },
        })
      : null,
  ]);
  const { suspendedAt: _hidden, ...seller } = listing.seller;
  res.json({
    listing: { ...listing, seller },
    sellerStats: { rating: rating._avg.rating, reviews: rating._count, deals },
    myOffer,
  });
});

const listingInput = z
  .object({
    title: text('Title', 80, 3),
    description: text('Description', 1000, 10),
    categoryId: text('Category', 40),
    condition: z.enum(['LIKE_NEW', 'GOOD', 'FAIR'], { error: 'Choose the condition.' }),
    type: z.enum(['SELL', 'SWAP', 'BOTH'], { error: 'Choose sell, swap or both.' }),
    price: z.preprocess((value) => (value === '' ? null : value), money.nullish()),
    wantedCategoryId: optionalText('Wanted category', 40),
    wantedItem: optionalText('Wanted item', 120),
    images: z
      .array(z.string().refine(isOurPhoto, 'Please upload the photo again.'))
      .min(1, 'Add at least one photo.')
      .max(5, 'You can add up to 5 photos.'),
  })
  .superRefine((value, ctx) => {
    if (value.type !== 'SWAP' && value.price == null) {
      ctx.addIssue({ code: 'custom', path: ['price'], message: 'Enter a price.' });
    }
    if (value.type !== 'SELL' && !value.wantedCategoryId) {
      ctx.addIssue({ code: 'custom', path: ['wantedCategoryId'], message: 'Choose the kind of item you want in return.' });
    }
  })
  .transform((value) => ({
    ...value,
    // Drop answers that do not belong to the chosen type.
    price: value.type === 'SWAP' ? null : value.price!,
    wantedCategoryId: value.type === 'SELL' ? null : value.wantedCategoryId,
    wantedItem: value.type === 'SELL' ? null : value.wantedItem,
  }));

async function checkCategories(input: z.infer<typeof listingInput>) {
  for (const field of ['categoryId', 'wantedCategoryId'] as const) {
    const id = input[field];
    if (id && !(await db.category.findUnique({ where: { id } }))) {
      throw new AppError(422, 'Choose a category from the list.', { [field]: 'Choose a category from the list.' });
    }
  }
}

listings.post('/', requireUser, async (req, res) => {
  const input = parse(listingInput, req.body);
  const { aiGenerationId } = parse(z.object({ aiGenerationId: optionalText('AI', 40) }), req.body);
  await checkCategories(input);
  const listing = await db.listing.create({ data: { ...input, sellerId: req.user!.id } });
  if (aiGenerationId) {
    await db.aiGeneration.updateMany({
      where: { id: aiGenerationId, userId: req.user!.id, listingId: null },
      data: { listingId: listing.id },
    });
  }
  const matches = await findSwapMatches(listing.id);
  await logActivity(req.user!.id, 'create_listing', listing.id);
  res.status(201).json({ id: listing.id, matches: matches.length });
});

listings.put('/:id', requireUser, async (req, res) => {
  const id = String(req.params.id);
  const current = await db.listing.findUnique({ where: { id } });
  if (!current || current.status === 'REMOVED') throw notFound('Listing');
  if (current.sellerId !== req.user!.id) throw new AppError(403, 'You can only edit your own listings.');
  const input = parse(listingInput, req.body);
  await checkCategories(input);
  const { count } = await db.listing.updateMany({ where: { id, status: 'ACTIVE' }, data: input });
  if (count === 0) throw new AppError(409, 'This listing is already finished and cannot be edited.');
  const matches = await findSwapMatches(id);
  res.json({ id, matches: matches.length });
});

/** Closes offers that can no longer happen because these listings left the market. Returns who to tell. */
export async function closeOffers(tx: Tx, listingIds: string[], exceptOfferId?: string): Promise<Note[]> {
  const where: Prisma.OfferWhereInput = {
    id: { not: exceptOfferId },
    status: { in: ['PENDING', 'ACCEPTED'] },
    OR: [{ listingId: { in: listingIds } }, { offeredListingId: { in: listingIds } }],
  };
  const open = await tx.offer.findMany({ where, include: { listing: true } });
  await tx.offer.updateMany({ where: { id: { in: open.map((offer) => offer.id) } }, data: { status: 'CLOSED' } });
  return open.map((offer) => {
    const listingGone = listingIds.includes(offer.listingId);
    return {
      userId: listingGone ? offer.buyerId : offer.listing.sellerId,
      type: 'OFFER',
      title: 'Offer closed',
      body: listingGone
        ? `"${offer.listing.title}" is no longer available.`
        : `The item offered for your "${offer.listing.title}" is no longer available.`,
      link: '/my/offers',
    };
  });
}

/** Removed listings are hidden, not erased, so finished deals and reports keep their history. */
export async function removeListing(id: string) {
  const notes = await db.$transaction(async (tx) => {
    const { count } = await tx.listing.updateMany({ where: { id, status: 'ACTIVE' }, data: { status: 'REMOVED' } });
    if (count === 0) throw new AppError(409, 'Only active listings can be removed.');
    return closeOffers(tx, [id]);
  });
  await notify(...notes);
}

listings.delete('/:id', requireUser, async (req, res) => {
  const listing = await db.listing.findUnique({ where: { id: String(req.params.id) } });
  if (!listing) throw notFound('Listing');
  if (listing.sellerId !== req.user!.id) throw new AppError(403, 'You can only remove your own listings.');
  await removeListing(listing.id);
  res.json({ ok: true });
});

listings.post('/:id/report', requireUser, async (req, res) => {
  const { reason } = parse(z.object({ reason: text('Reason', 300, 5) }), req.body);
  const listing = await db.listing.findUnique({ where: { id: String(req.params.id) } });
  if (!listing || listing.status === 'REMOVED') throw notFound('Listing');
  if (listing.sellerId === req.user!.id) throw new AppError(400, 'This is your own listing.');
  const key = { listingId: listing.id, reporterId: req.user!.id };
  await db.report.upsert({
    where: { listingId_reporterId: key },
    create: { ...key, reason },
    update: { reason, status: 'OPEN' },
  });
  res.status(201).json({ ok: true });
});
