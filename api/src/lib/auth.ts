import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { db } from '../db';
import type { TokenPurpose, User } from '../generated/prisma/client';
import { AppError } from './errors';

const COOKIE = 'pm_session';
const SESSION_DAYS = 7;

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

const cookieOptions = {
  httpOnly: true, // page scripts cannot read the login token
  sameSite: 'lax' as const,
  secure: config.isProduction,
  path: '/',
};

export function startSession(res: Response, user: User) {
  const token = jwt.sign({ v: user.tokenVersion }, config.jwtSecret, {
    subject: user.id,
    expiresIn: `${SESSION_DAYS}d`,
    algorithm: 'HS256',
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_DAYS * 86_400_000 });
}

export function endSession(res: Response) {
  res.clearCookie(COOKIE, cookieOptions);
}

/** Sets req.user when there is a valid login. Never blocks: guests may browse. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  } catch {
    return next();
  }
  const user = await db.user.findUnique({ where: { id: payload.sub } });
  if (user && user.emailVerifiedAt && !user.suspendedAt && user.tokenVersion === payload.v) req.user = user;
  next();
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  next(req.user ? undefined : new AppError(401, 'Please log in first.'));
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new AppError(401, 'Please log in first.'));
  next(req.user.role === 'ADMIN' ? undefined : new AppError(403, 'Only administrators can do this.'));
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Makes a one-time email token and cancels earlier ones of the same kind. */
export async function createEmailToken(userId: string, purpose: TokenPurpose, hours: number) {
  const token = randomBytes(32).toString('hex');
  await db.$transaction([
    db.emailToken.deleteMany({ where: { userId, purpose } }),
    db.emailToken.create({
      data: { userId, purpose, tokenHash: hash(token), expiresAt: new Date(Date.now() + hours * 3_600_000) },
    }),
  ]);
  return token;
}

/** Checks and uses up a token. Returns the user id. */
export async function useEmailToken(token: string, purpose: TokenPurpose) {
  const row = await db.emailToken.findUnique({ where: { tokenHash: hash(token) } });
  const valid = row && row.purpose === purpose && row.expiresAt > new Date();
  const { count } = valid ? await db.emailToken.deleteMany({ where: { id: row.id } }) : { count: 0 };
  if (!row || count !== 1) throw new AppError(400, 'This link has expired or was already used. Please ask for a new one.');
  return row.userId;
}
