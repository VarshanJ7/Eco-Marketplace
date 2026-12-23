import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth-forms';
import { getMe } from '@/lib/server';

export const metadata = { title: 'Create account' };

export default async function Page() {
  if (await getMe()) redirect('/');
  return <RegisterForm />;
}
