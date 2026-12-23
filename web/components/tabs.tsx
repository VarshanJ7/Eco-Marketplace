'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Tabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="My account" className="mb-7 flex gap-1 overflow-x-auto border-b border-stone-200">
      {[['/my/listings', 'My listings'], ['/my/offers', 'Offers'], ['/my/matches', 'Swap matches'], ['/my/deals', 'Completed deals']].map(([href, label]) => (
        <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className="shrink-0 border-b-3 border-transparent px-3 py-3 font-semibold text-stone-600 hover:text-leaf-700 aria-[current=page]:border-leaf-700 aria-[current=page]:text-leaf-700">{label}</Link>
      ))}
    </nav>
  );
}
