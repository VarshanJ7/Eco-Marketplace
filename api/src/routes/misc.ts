import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db';
import { aiReady, suggestListing } from '../lib/ai';
import { requireUser } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { openStream } from '../lib/live';
import { isOurPhoto, savePhoto } from '../lib/storage';
import { parse } from '../lib/validate';
import { publicUser } from '../lib/views';

export const misc = Router();

misc.get('/categories', async (_req, res) => {
  res.json({
    items: await db.category.findMany({
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { listings: { where: { status: 'ACTIVE' } } } } },
    }),
  });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

misc.post('/uploads', requireUser, upload.single('photo'), async (req, res) => {
  if (!req.file) throw new AppError(422, 'Choose a photo first.');
  res.status(201).json({ url: await savePhoto(req.file.buffer) });
});

misc.post('/ai/listing', requireUser, async (req, res) => {
  const userId = req.user!.id;
  const { imageUrl } = parse(z.object({ imageUrl: z.string().refine(isOurPhoto, 'Please upload the photo again.') }), req.body);
  if (!aiReady) throw new AppError(503, 'The AI helper is not set up yet. You can still fill in the form yourself.');
  const since = new Date(Date.now() - 86_400_000);
  const used = await db.activityLog.count({ where: { userId, action: 'ai_listing', createdAt: { gte: since } } });
  if (used >= config.ai.dailyLimit) {
    throw new AppError(429, `You have used the AI helper ${used} times today. Please try again tomorrow.`);
  }
  // Counted before the call, so failed tries also use up the limit (they cost money too).
  await db.activityLog.create({ data: { userId, action: 'ai_listing' } });

  const categories = await db.category.findMany();
  const suggestion = await suggestListing(imageUrl, categories.map((category) => category.name));
  const saved = await db.aiGeneration.create({
    data: {
      userId, model: config.ai.model, latencyMs: suggestion.latencyMs,
      suggestedTitle: suggestion.title, suggestedDescription: suggestion.description, suggestedCategory: suggestion.category,
    },
  });
  res.json({
    id: saved.id,
    title: suggestion.title,
    description: suggestion.description,
    categoryId: categories.find((category) => category.name === suggestion.category)?.id ?? null,
  });
});

misc.get('/users/:id', async (req, res) => {
  const user = await db.user.findUnique({
    where: { id: String(req.params.id) },
    select: { ...publicUser, bio: true, suspendedAt: true, emailVerifiedAt: true },
  });
  if (!user || user.suspendedAt || !user.emailVerifiedAt) throw notFound('User');
  const [rating, deals, reviews] = await Promise.all([
    db.review.aggregate({ where: { revieweeId: user.id }, _avg: { rating: true }, _count: true }),
    db.transaction.count({ where: { OR: [{ sellerId: user.id }, { buyerId: user.id }] } }),
    db.review.findMany({
      where: { revieweeId: user.id },
      select: {
        id: true, rating: true, comment: true, createdAt: true,
        reviewer: { select: publicUser },
        transaction: { select: { kind: true, listing: { select: { title: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);
  const { suspendedAt: _s, emailVerifiedAt: _e, ...profile } = user;
  res.json({ user: profile, rating: rating._avg.rating, reviewCount: rating._count, deals, reviews });
});

misc.get('/notifications', requireUser, async (req, res) => {
  const userId = req.user!.id;
  const [items, unread, unreadMessages] = await Promise.all([
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    db.notification.count({ where: { userId, readAt: null } }),
    db.message.count({
      where: {
        readAt: null, senderId: { not: userId },
        conversation: { OR: [{ buyerId: userId }, { sellerId: userId }] },
      },
    }),
  ]);
  res.json({ items, unread, unreadMessages });
});

misc.post('/notifications/read', requireUser, async (req, res) => {
  await db.notification.updateMany({ where: { userId: req.user!.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

misc.get('/live', requireUser, openStream);
