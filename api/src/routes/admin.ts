import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db';
import { requireAdmin } from '../lib/auth';
import { AppError, notFound } from '../lib/errors';
import { closeStreams } from '../lib/live';
import { logActivity, notify } from '../lib/notify';
import { page, parse, text } from '../lib/validate';
import { listingCard } from '../lib/views';
import { closeOffers, removeListing } from './listings';

export const admin = Router();
admin.use(requireAdmin);
const PAGE_SIZE = 50;

/** Totals for the dashboard, including the measurements the proposal promises to report. */
admin.get('/stats', async (_req, res) => {
  const [students, active, swapListings, offers, accepted, sales, swaps, ai, aiPublished, matches, itemMatches, openReports, activity] =
    await Promise.all([
      db.user.count({ where: { role: 'STUDENT', emailVerifiedAt: { not: null } } }),
      db.listing.count({ where: { status: 'ACTIVE' } }),
      db.listing.count({ where: { status: 'ACTIVE', type: { not: 'SELL' } } }),
      db.offer.count(),
      db.offer.count({ where: { status: { in: ['ACCEPTED', 'COMPLETED', 'CANCELLED'] } } }),
      db.transaction.count({ where: { kind: 'PRICE' } }),
      db.transaction.count({ where: { kind: 'SWAP' } }),
      db.aiGeneration.aggregate({ _count: true, _avg: { latencyMs: true } }),
      db.aiGeneration.count({ where: { listingId: { not: null } } }),
      db.swapMatch.aggregate({ _count: true, _avg: { latencyMs: true } }),
      db.swapMatch.count({ where: { level: 'ITEM' } }),
      db.report.count({ where: { status: 'OPEN' } }),
      db.activityLog.findMany({ include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);
  res.json({
    students, active, swapListings, offers, sales, swaps, openReports, activity,
    completionRate: accepted ? (sales + swaps) / accepted : null,
    ai: { count: ai._count, published: aiPublished, averageMs: ai._avg.latencyMs },
    matches: { count: matches._count, item: itemMatches, averageMs: matches._avg.latencyMs },
  });
});

const listQuery = z.object({ q: z.string().trim().max(100).catch(''), page });

admin.get('/users', async (req, res) => {
  const f = parse(listQuery, req.query);
  const contains = { contains: f.q, mode: 'insensitive' as const };
  const where = f.q ? { OR: [{ name: contains }, { email: contains }] } : {};
  const [items, total] = await Promise.all([
    db.user.findMany({
      where,
      select: {
        id: true, name: true, email: true, role: true, createdAt: true, emailVerifiedAt: true, suspendedAt: true,
        _count: { select: { listings: true } },
      },
      orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    }),
    db.user.count({ where }),
  ]);
  res.json({ items, page: f.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
});

admin.post('/users/:id/suspend', async (req, res) => {
  const { suspended } = parse(z.object({ suspended: z.boolean() }), req.body);
  const user = await db.user.findUnique({ where: { id: req.params.id } });
  if (!user) throw notFound('User');
  if (user.role === 'ADMIN') throw new AppError(400, 'Administrators cannot be suspended.');
  const notes = await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { suspendedAt: suspended ? new Date() : null } });
    if (!suspended) return [];
    // Their listings are hidden while suspended, so open deals around them cannot go on.
    const own = await tx.listing.findMany({ where: { sellerId: user.id, status: 'ACTIVE' }, select: { id: true } });
    await tx.offer.updateMany({
      where: { buyerId: user.id, status: { in: ['PENDING', 'ACCEPTED'] } },
      data: { status: 'CLOSED' },
    });
    return closeOffers(tx, own.map((listing) => listing.id));
  });
  if (suspended) closeStreams(user.id);
  await notify(...notes);
  await logActivity(req.user!.id, suspended ? 'suspend_user' : 'restore_user', user.email);
  res.json({ ok: true });
});

admin.get('/listings', async (req, res) => {
  const f = parse(listQuery, req.query);
  const where = f.q ? { title: { contains: f.q, mode: 'insensitive' as const } } : {};
  const [items, total] = await Promise.all([
    db.listing.findMany({
      where, select: listingCard, orderBy: { createdAt: 'desc' }, skip: (f.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    }),
    db.listing.count({ where }),
  ]);
  res.json({ items, page: f.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
});

admin.delete('/listings/:id', async (req, res) => {
  const listing = await db.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) throw notFound('Listing');
  await removeListing(listing.id);
  await db.report.updateMany({ where: { listingId: listing.id }, data: { status: 'RESOLVED' } });
  await notify({
    userId: listing.sellerId, type: 'ADMIN', title: 'Listing removed', link: '/my/listings',
    body: `An administrator removed "${listing.title}" because it did not follow the marketplace rules.`,
  });
  await logActivity(req.user!.id, 'admin_remove_listing', listing.title);
  res.json({ ok: true });
});

admin.get('/reports', async (_req, res) => {
  res.json({
    items: await db.report.findMany({
      where: { status: 'OPEN' },
      include: { listing: { select: listingCard }, reporter: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    }),
  });
});

admin.post('/reports/:id/resolve', async (req, res) => {
  await db.report.updateMany({ where: { id: req.params.id }, data: { status: 'RESOLVED' } });
  res.json({ ok: true });
});

const categoryInput = z.object({ name: text('Name', 40, 2), icon: text('Icon', 8) });
const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

admin.post('/categories', async (req, res) => {
  const input = parse(categoryInput, req.body);
  const slug = slugify(input.name);
  if (!slug) throw new AppError(422, 'Use letters or numbers in the name.');
  const clash = await db.category.findFirst({ where: { OR: [{ slug }, { name: input.name }] } });
  if (clash) throw new AppError(409, 'That category already exists.');
  res.status(201).json({ category: await db.category.create({ data: { ...input, slug, sort: 50 } }) });
});

admin.delete('/categories/:id', async (req, res) => {
  const id = req.params.id;
  const used = await db.listing.count({ where: { OR: [{ categoryId: id }, { wantedCategoryId: id }] } });
  if (used) throw new AppError(409, `This category is used by ${used} listings, so it cannot be deleted.`);
  await db.category.deleteMany({ where: { id } });
  res.json({ ok: true });
});
