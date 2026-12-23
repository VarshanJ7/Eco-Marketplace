import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config';
import { db } from '../db';
import type { User } from '../generated/prisma/client';
import { createEmailToken, endSession, requireUser, startSession, useEmailToken } from '../lib/auth';
import { sendResetEmail, sendVerificationEmail } from '../lib/email';
import { AppError } from '../lib/errors';
import { closeStreams } from '../lib/live';
import { logActivity } from '../lib/notify';
import { optionalText, parse, text } from '../lib/validate';

export const auth = Router();

const email = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(200));
const password = z
  .string({ error: 'Password is required.' })
  .min(8, 'Use at least 8 characters.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use a shorter password.');

/** Limits repeated tries for the same email address. */
const limit = (max: number, minutes: number) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    skip: () => config.isTest,
    keyGenerator: (req) => `${req.path}:${String(req.body?.email ?? '').trim().toLowerCase()}`,
    handler: (_req, _res, next) => next(new AppError(429, `Too many tries. Please wait ${minutes} minutes.`)),
  });

const privateUser = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  faculty: user.faculty,
  bio: user.bio,
});

auth.post('/register', limit(5, 15), async (req, res) => {
  const input = parse(z.object({ name: text('Name', 60, 2), email, password }), req.body);
  if (!input.email.endsWith(`@${config.emailDomain}`)) {
    const message = `Use your UPM student email, ending in @${config.emailDomain}.`;
    throw new AppError(422, message, { email: message });
  }
  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing?.emailVerifiedAt) {
    throw new AppError(409, 'This email already has an account. Please log in.', {
      email: 'This email already has an account. Please log in.',
    });
  }
  // Someone who never confirmed the email does not own it, so a new sign-up replaces the old details.
  const details = { name: input.name, passwordHash: await bcrypt.hash(input.password, 12) };
  const user = await db.user.upsert({
    where: { email: input.email },
    create: { ...details, email: input.email },
    update: details,
  });
  await sendVerification(user);
  await logActivity(user.id, 'register');
  res.status(201).json({ email: user.email });
});

async function sendVerification(user: User) {
  const token = await createEmailToken(user.id, 'VERIFY_EMAIL', 24);
  try {
    await sendVerificationEmail(user.email, token);
  } catch (error) {
    console.error('verification email failed', error);
    throw new AppError(502, 'Your account was saved, but the email could not be sent. Please try again in a few minutes.');
  }
}

auth.post('/resend-verification', limit(3, 15), async (req, res) => {
  const input = parse(z.object({ email }), req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  if (user && !user.emailVerifiedAt) await sendVerification(user);
  res.json({ ok: true }); // the same answer either way, so this cannot be used to look up accounts
});

auth.post('/verify-email', async (req, res) => {
  const { token } = parse(z.object({ token: text('Token', 200) }), req.body);
  const userId = await useEmailToken(token, 'VERIFY_EMAIL');
  const user = await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  if (user.suspendedAt) throw new AppError(403, 'This account is suspended.');
  startSession(res, user);
  await logActivity(user.id, 'verify_email');
  res.json({ user: privateUser(user) });
});

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no such account', 12);

auth.post('/login', limit(10, 15), async (req, res) => {
  const input = parse(z.object({ email, password: z.string({ error: 'Password is required.' }).max(500) }), req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  const correct = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !correct) throw new AppError(401, 'Wrong email or password.');
  if (!user.emailVerifiedAt) {
    throw new AppError(403, 'Please confirm your email first. Check your inbox for the link.', { unverified: 'yes' });
  }
  if (user.suspendedAt) throw new AppError(403, 'This account is suspended. Please contact the administrator.');
  startSession(res, user);
  await logActivity(user.id, 'login');
  res.json({ user: privateUser(user) });
});

auth.post('/logout', (_req, res) => {
  endSession(res);
  res.json({ ok: true });
});

auth.post('/forgot-password', limit(3, 15), async (req, res) => {
  const input = parse(z.object({ email }), req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  if (user?.emailVerifiedAt && !user.suspendedAt) {
    const token = await createEmailToken(user.id, 'RESET_PASSWORD', 1);
    await sendResetEmail(user.email, token).catch((error) => console.error('reset email failed', error));
  }
  res.json({ ok: true });
});

auth.post('/reset-password', async (req, res) => {
  const input = parse(z.object({ token: text('Token', 200), password }), req.body);
  const userId = await useEmailToken(input.token, 'RESET_PASSWORD');
  await db.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(input.password, 12), tokenVersion: { increment: 1 } },
  });
  closeStreams(userId);
  res.json({ ok: true });
});

auth.get('/me', (req, res) => {
  res.json({ user: req.user ? privateUser(req.user) : null });
});

auth.patch('/me', requireUser, async (req, res) => {
  const input = parse(
    z.object({ name: text('Name', 60, 2), faculty: optionalText('Faculty', 100), bio: optionalText('About you', 300) }),
    req.body,
  );
  const user = await db.user.update({ where: { id: req.user!.id }, data: input });
  res.json({ user: privateUser(user) });
});
