import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Me } from './types';

const API_URL = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

/** Reads from the API while a page is being built, as the logged-in user. Returns null when not found. */
export async function load<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_URL}/api${path}`, {
    headers: { cookie: (await cookies()).toString() },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API answered ${res.status} for ${path}`);
  return res.json();
}

export const getMe = cache(async () => (await load<{ user: Me | null }>('/auth/me'))!.user);

export async function requireMe(from: string): Promise<Me> {
  return (await getMe()) ?? redirect(`/login?next=${encodeURIComponent(from)}`);
}
