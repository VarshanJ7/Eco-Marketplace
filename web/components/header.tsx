'use client';

import { Bell, Leaf, Menu, MessageCircle, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { useLive } from './live';

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-xs font-bold text-stone-900">
      {count > 9 ? '9+' : count}
    </span>
  );
}

export function Header() {
  const { me, unread, unreadMessages } = useLive();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  async function logOut() {
    await api('/auth/logout', 'POST').catch(() => {});
    window.location.assign('/');
  }

  const icon = 'relative grid h-11 w-11 place-items-center rounded-full hover:bg-white/15';
  const links = me
    ? [
        ['/my/listings', 'My listings'], ['/my/offers', 'Offers'], ['/my/matches', 'Swap matches'], ['/my/deals', 'Completed deals'],
        [`/users/${me.id}`, 'My profile'], ['/settings', 'Settings'],
        ...(me.role === 'ADMIN' ? [['/admin', 'Admin dashboard']] : []),
      ]
    : [['/login', 'Log in'], ['/register', 'Create account']];

  return (
    <header className="sticky top-0 z-40 bg-leaf-700 text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 sm:gap-2 sm:px-6">
        <Link href="/" className="mr-2 flex items-center gap-2 text-lg font-bold"><Leaf aria-hidden /> <span className={me ? 'hidden min-[420px]:inline' : ''}>PutraMarketplace</span></Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          <Link href="/browse" className="rounded-full px-3 py-2 font-medium hover:bg-white/15">Browse</Link>
          <Link href="/browse?type=swap" className="rounded-full px-3 py-2 font-medium hover:bg-white/15">Swaps</Link>
        </nav>
        <form action="/browse" role="search" className="mx-2 hidden flex-1 lg:block">
          <label className="flex items-center gap-2 rounded-full bg-white/15 px-4 focus-within:bg-white focus-within:text-stone-800">
            <Search size={18} aria-hidden />
            <input name="q" aria-label="Search items" placeholder="Search items" className="h-10 w-full bg-transparent outline-none placeholder:text-current placeholder:opacity-80" />
          </label>
        </form>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/browse" aria-label="Search" className={`${icon} lg:hidden`}><Search size={22} aria-hidden /></Link>
          {me && (
            <>
              <Link href="/messages" aria-label={`Messages, ${unreadMessages} unread`} className={icon}><MessageCircle size={22} aria-hidden /><Badge count={unreadMessages} /></Link>
              <Link href="/notifications" aria-label={`Notifications, ${unread} unread`} className={icon}><Bell size={22} aria-hidden /><Badge count={unread} /></Link>
            </>
          )}
          <Link href="/sell" className="ml-1 hidden min-h-10 items-center gap-1 rounded-full bg-white px-4 font-semibold text-leaf-700 hover:bg-leaf-100 sm:flex"><Plus size={18} aria-hidden /> Add item</Link>
          <button type="button" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)} className={icon}>{open ? <X aria-hidden /> : <Menu aria-hidden />}</button>
        </div>
      </div>
      {open && (
        <nav aria-label="Account" className="absolute right-0 w-full border-t border-white/20 bg-white p-3 text-stone-800 shadow-xl sm:right-4 sm:w-64 sm:rounded-b-2xl">
          {me && <p className="px-3 py-2 text-sm text-stone-500">Logged in as <strong className="text-stone-800">{me.name}</strong></p>}
          <div className="border-b border-stone-200 pb-2 md:hidden">
            {[['/sell', 'Add item'], ['/browse', 'Browse'], ['/browse?type=swap', 'Swaps']].map(([href, label]) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 font-medium hover:bg-leaf-50">{label}</Link>
            ))}
          </div>
          {links.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 font-medium hover:bg-leaf-50">{label}</Link>)}
          {me && <button type="button" onClick={logOut} className="block w-full rounded-lg px-3 py-2.5 text-left font-medium text-red-700 hover:bg-red-50">Log out</button>}
        </nav>
      )}
    </header>
  );
}
