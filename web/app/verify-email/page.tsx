import { VerifyForm } from '@/components/auth-forms';

// "no-referrer" keeps the secret link from being passed on to other sites.
export const metadata = { title: 'Confirm email', referrer: 'no-referrer' as const };

export default async function Page({ searchParams }: PageProps<'/verify-email'>) {
  const { token } = await searchParams;
  return <VerifyForm token={typeof token === 'string' ? token : ''} />;
}
