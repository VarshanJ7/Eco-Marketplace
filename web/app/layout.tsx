import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Header } from '@/components/header';
import { LiveProvider } from '@/components/live';
import { getMe } from '@/lib/server';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'PutraMarketplace', template: '%s | PutraMarketplace' },
  description: 'Buy, sell and swap pre-owned items with verified UPM students.',
};
export const viewport: Viewport = { themeColor: '#206444' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <LiveProvider me={me}>
          <Header />
          <main className="flex-1">{children}</main>
          <footer className="mt-12 bg-leaf-800 text-leaf-100">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm">
              <p><strong className="text-white">PutraMarketplace</strong><br />By UPM students, for UPM students.</p>
              <p className="max-w-md">Meet in a public place on campus, check the item first, and pay in cash. No fees and no online payment.</p>
              <Link href="/browse" className="font-semibold text-white hover:underline">Browse items</Link>
            </div>
          </footer>
        </LiveProvider>
      </body>
    </html>
  );
}
