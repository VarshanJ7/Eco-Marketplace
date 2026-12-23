import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth-forms';
import { safeNext } from '@/lib/format';
import { getMe } from '@/lib/server';

export const metadata = { title: 'Log in' };

export default async function Page({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;
  const target = safeNext(typeof next === 'string' ? next : null);
  if (await getMe()) redirect(target as '/');
  return <LoginForm next={target} />;
}
