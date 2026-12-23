import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { requireUser } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { push } from '../lib/live';
import { parse, text } from '../lib/validate';
import { listingCard, publicUser } from '../lib/views';

export const conversations = Router();
conversations.use(requireUser);

const people = {
  listing: { select: listingCard },
  buyer: { select: publicUser },
  seller: { select: publicUser },
} as const;

async function findMine(id: string, userId: string) {
  const chat = await db.conversation.findUnique({ where: { id }, include: people });
  if (!chat || (chat.buyerId !== userId && chat.sellerId !== userId)) throw notFound('Conversation');
  return chat;
}

conversations.get('/', async (req, res) => {
  const me = req.user!.id;
  const rows = await db.conversation.findMany({
    where: { OR: [{ buyerId: me }, { sellerId: me }] },
    include: {
      ...people,
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      _count: { select: { messages: { where: { senderId: { not: me }, readAt: null } } } },
    },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
  });
  res.json({
    items: rows.map(({ messages, _count, buyer, seller, ...chat }) => ({
      ...chat,
      other: chat.buyerId === me ? seller : buyer,
      lastMessage: messages[0] ?? null,
      unread: _count.messages,
    })),
  });
});

/** Opens the chat about a listing, creating it the first time. */
conversations.post('/', async (req, res) => {
  const me = req.user!.id;
  const { listingId } = parse(z.object({ listingId: text('Listing', 40) }), req.body);
  const listing = await db.listing.findUnique({ where: { id: listingId }, include: { seller: true } });
  if (!listing || listing.status === 'REMOVED' || listing.seller.suspendedAt) throw notFound('Listing');
  if (listing.sellerId === me) throw new AppError(400, 'This is your own item.');
  const pair = { listingId, buyerId: me };
  const chat = await db.conversation.upsert({
    where: { listingId_buyerId: pair },
    create: { ...pair, sellerId: listing.sellerId },
    update: {},
  });
  res.json({ id: chat.id });
});

conversations.get('/:id', async (req, res) => {
  const me = req.user!.id;
  const { buyer, seller, ...chat } = await findMine(req.params.id, me);
  const [messages, deal] = await Promise.all([
    db.message.findMany({ where: { conversationId: chat.id }, orderBy: { createdAt: 'desc' }, take: 200 }),
    db.offer.findFirst({
      where: { listingId: chat.listingId, buyerId: chat.buyerId, status: { in: ['PENDING', 'ACCEPTED', 'COMPLETED'] } },
      include: { offeredListing: { select: { id: true, title: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);
  await db.message.updateMany({
    where: { conversationId: chat.id, senderId: { not: me }, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ chat: { ...chat, other: chat.buyerId === me ? seller : buyer }, messages: messages.reverse(), offer: deal });
});

conversations.post('/:id/messages', async (req, res) => {
  const me = req.user!;
  const { body } = parse(z.object({ body: text('Message', 1000) }), req.body);
  const chat = await findMine(req.params.id, me.id);
  const [message] = await db.$transaction([
    db.message.create({ data: { conversationId: chat.id, senderId: me.id, body } }),
    db.conversation.update({ where: { id: chat.id }, data: { lastMessageAt: new Date() } }),
  ]);
  for (const userId of [chat.buyerId, chat.sellerId]) push(userId, 'message', message);
  res.status(201).json({ message });
});
