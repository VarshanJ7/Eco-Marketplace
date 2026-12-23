import { ResetForm } from '@/components/auth-forms';

// "no-referrer" keeps the secret link from being passed on to other sites.
export const metadata = { title: 'New password', referrer: 'no-referrer' as const };

export default async function Page({ searchParams }: PageProps<'/reset-password'>) {
  const { token } = await searchParams;
  return <ResetForm token={typeof token === 'string' ? token : ''} />;
}
