import { Router } from 'express';
import { z } from 'zod';
import { db, type Tx } from '../db';
import { requireUser } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { logActivity, notify, type Note } from '../lib/notify';
import { money, optionalText, parse, text } from '../lib/validate';
import { listingCard, publicUser } from '../lib/views';
import { closeOffers } from './listings';

export const offers = Router();
offers.use(requireUser);

/** Makes other requests that touch these listings wait, so two people cannot win the same item. */
async function lockListings(tx: Tx, ids: string[]) {
  await tx.$queryRaw`SELECT id FROM "Listing" WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE`;
}

const rm = (amount: unknown) => `RM ${Number(amount).toFixed(2)}`;

offers.get('/', async (req, res) => {
  const me = req.user!.id;
  const include = {
    listing: { select: listingCard },
    offeredListing: { select: listingCard },
    buyer: { select: publicUser },
  };
  const [received, sent] = await Promise.all([
    db.offer.findMany({ where: { listing: { sellerId: me } }, include, orderBy: { updatedAt: 'desc' }, take: 100 }),
    db.offer.findMany({ where: { buyerId: me }, include, orderBy: { updatedAt: 'desc' }, take: 100 }),
  ]);
  res.json({ received, sent });
});

offers.post('/', async (req, res) => {
  const me = req.user!;
  const input = parse(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('PRICE'), listingId: text('Listing', 40), amount: money, message: optionalText('Message', 300) }),
      z.object({
        kind: z.literal('SWAP'),
        listingId: text('Listing', 40),
        offeredListingId: text('Your item', 40),
        message: optionalText('Message', 300),
      }),
    ]),
    req.body,
  );
  const { offer, listing, body } = await db.$transaction(async (tx) => {
    await lockListings(tx, [input.listingId]);
    const listing = await tx.listing.findUnique({ where: { id: input.listingId }, include: { seller: true } });
    if (!listing || listing.status === 'REMOVED' || listing.seller.suspendedAt) throw notFound('Listing');
    if (listing.sellerId === me.id) throw new AppError(400, 'You cannot make an offer on your own item.');
    if (listing.status !== 'ACTIVE') throw new AppError(409, 'This item is no longer available.');

    let body: string;
    if (input.kind === 'PRICE') {
      if (listing.type === 'SWAP') throw new AppError(400, 'This item is for swap only.');
      if (input.amount > Number(listing.price)) {
        const message = `Your offer cannot be higher than the asking price, ${rm(listing.price)}.`;
        throw new AppError(422, message, { amount: message });
      }
      body = `${me.name} offered ${rm(input.amount)} for "${listing.title}".`;
    } else {
      if (listing.type === 'SELL') throw new AppError(400, 'This item is for sale only.');
      const mine = await tx.listing.findUnique({ where: { id: input.offeredListingId } });
      if (!mine || mine.sellerId !== me.id || mine.status !== 'ACTIVE') {
        throw new AppError(422, 'Choose one of your own active listings.', { offeredListingId: 'Choose one of your own active listings.' });
      }
      body = `${me.name} offered "${mine.title}" in exchange for "${listing.title}".`;
    }

    const mineHere = { listingId: listing.id, buyerId: me.id };
    if (await tx.offer.findFirst({ where: { ...mineHere, status: 'ACCEPTED' } })) {
      throw new AppError(409, 'Your offer on this item was already accepted. Arrange the meetup in chat.');
    }
    // A new offer replaces the earlier one.
    await tx.offer.updateMany({ where: { ...mineHere, status: 'PENDING' }, data: { status: 'WITHDRAWN' } });
    const offer = await tx.offer.create({ data: { ...input, buyerId: me.id } });
    return { offer, listing, body };
  });
  await notify({ userId: listing.sellerId, type: 'OFFER', title: 'New offer', body, link: '/my/offers' });
  await logActivity(me.id, 'make_offer', offer.id);
  res.status(201).json({ offer });
});

const action = z.enum(['accept', 'decline', 'withdraw', 'cancel', 'complete']);

offers.post('/:id/:action', async (req, res) => {
  const me = req.user!;
  const step = parse(action, req.params.action);
  const id = String(req.params.id);

  const result = await db.$transaction(async (tx) => {
    const first = await tx.offer.findUnique({ where: { id } });
    if (!first) throw notFound('Offer');
    const listingIds = [first.listingId, ...(first.offeredListingId ? [first.offeredListingId] : [])];
    await lockListings(tx, listingIds);
    // Read again now that nobody else can change it.
    const offer = await tx.offer.findUniqueOrThrow({
      where: { id },
      include: { listing: true, offeredListing: true, buyer: true },
    });
    const { listing } = offer;
    const isSeller = listing.sellerId === me.id;
    const isBuyer = offer.buyerId === me.id;
    if (!isSeller && !isBuyer) throw notFound('Offer');
    const sellerOnly = () => {
      if (!isSeller) throw new AppError(403, 'Only the item owner can do this.');
    };
    const expect = (status: string) => {
      if (offer.status !== status) throw new AppError(409, 'This offer has changed. Please refresh the page.');
    };
    const other = isSeller ? offer.buyerId : listing.sellerId;
    const note = (title: string, body: string, link = '/my/offers'): Note => ({ userId: other, type: 'OFFER', title, body, link });

    switch (step) {
      case 'accept': {
        sellerOnly();
        expect('PENDING');
        if (listing.status !== 'ACTIVE' || (offer.offeredListing && offer.offeredListing.status !== 'ACTIVE')) {
          throw new AppError(409, 'One of the items is no longer available.');
        }
        if (await tx.offer.findFirst({ where: { listingId: listing.id, status: 'ACCEPTED' } })) {
          throw new AppError(409, 'You already accepted another offer for this item. Cancel it first.');
        }
        await tx.offer.update({ where: { id }, data: { status: 'ACCEPTED' } });
        const pair = { listingId: listing.id, buyerId: offer.buyerId };
        const chat = await tx.conversation.upsert({
          where: { listingId_buyerId: pair },
          create: { ...pair, sellerId: listing.sellerId },
          update: {},
        });
        const notes = [note('Offer accepted', `Your offer for "${listing.title}" was accepted. Arrange your campus meetup in chat.`, `/messages/${chat.id}`)];
        return { notes, conversationId: chat.id };
      }
      case 'decline':
        sellerOnly();
        expect('PENDING');
        await tx.offer.update({ where: { id }, data: { status: 'DECLINED' } });
        return { notes: [note('Offer declined', `Your offer for "${listing.title}" was declined.`)] };
      case 'withdraw':
        if (!isBuyer) throw new AppError(403, 'Only the person who made the offer can withdraw it.');
        expect('PENDING');
        await tx.offer.update({ where: { id }, data: { status: 'WITHDRAWN' } });
        return { notes: [] };
      case 'cancel':
        expect('ACCEPTED');
        await tx.offer.update({ where: { id }, data: { status: 'CANCELLED' } });
        return { notes: [note('Deal cancelled', `${me.name} cancelled the deal for "${listing.title}".`)] };
      case 'complete': {
        sellerOnly();
        expect('ACCEPTED');
        const finished = offer.kind === 'SWAP' ? 'SWAPPED' : 'SOLD';
        const { count } = await tx.listing.updateMany({
          where: { id: { in: listingIds }, status: 'ACTIVE' },
          data: { status: finished },
        });
        if (count !== listingIds.length) throw new AppError(409, 'One of the items is no longer available.');
        await tx.offer.update({ where: { id }, data: { status: 'COMPLETED' } });
        const deal = await tx.transaction.create({
          data: {
            listingId: listing.id, offerId: id, sellerId: listing.sellerId, buyerId: offer.buyerId,
            kind: offer.kind, amount: offer.amount,
          },
        });
        const closed = await closeOffers(tx, listingIds, id);
        const done: Note = {
          userId: offer.buyerId, type: 'DEAL', link: '/my/deals',
          title: offer.kind === 'SWAP' ? 'Swap completed' : 'Purchase completed',
          body: `Your deal for "${listing.title}" is complete. How was ${me.name}? Leave a review.`,
        };
        return { notes: [done, ...closed], transactionId: deal.id };
      }
    }
  });

  const { notes, ...extra } = result;
  await notify(...notes);
  await logActivity(me.id, `offer_${step}`, id);
  res.json({ ok: true, ...extra });
});
