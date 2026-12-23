import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { config } from './config';
import { db } from './db';
import { loadUser } from './lib/auth';
import { AppError } from './lib/errors';
import { LOCAL_UPLOAD_DIR } from './lib/storage';
import { admin } from './routes/admin';
import { auth } from './routes/auth';
import { conversations } from './routes/conversations';
import { deals } from './routes/deals';
import { listings } from './routes/listings';
import { misc } from './routes/misc';
import { offers } from './routes/offers';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use('/uploads', express.static(LOCAL_UPLOAD_DIR, { maxAge: '30d', immutable: true }));
app.get('/health', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api', express.json({ limit: '100kb' }), cookieParser(), loadUser);
// Stops one account from flooding the site with listings, offers or messages.
app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 60,
    skip: (req) => config.isTest || req.method === 'GET' || !req.user,
    keyGenerator: (req) => req.user!.id,
    handler: (_req, _res, next) => next(new AppError(429, 'You are going too fast. Please wait a minute.')),
  }),
);
app.use('/api/auth', auth);
app.use('/api/listings', listings);
app.use('/api/offers', offers);
app.use('/api/deals', deals);
app.use('/api/conversations', conversations);
app.use('/api/admin', admin);
app.use('/api', misc);

app.use((_req, _res, next) => next(new AppError(404, 'Not found.')));

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message, fields: error.fields });
  } else if (error instanceof multer.MulterError) {
    res.status(422).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Photos must be 8 MB or smaller.' : 'The photo could not be uploaded.' });
  } else if (typeof (error as { status?: unknown }).status === 'number' && (error as { status: number }).status < 500) {
    res.status((error as { status: number }).status).json({ error: 'The request could not be read.' });
  } else {
    console.error(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});
