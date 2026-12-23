import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminButton, CategoryForm } from '@/components/admin-actions';
import { ListingRow, Pages } from '@/components/ui';
import { day, dayTime } from '@/lib/format';
import { load, requireMe } from '@/lib/server';
import type { Category, Listing } from '@/lib/types';

export const metadata = { title: 'Admin dashboard' };

type Average = number | null;
type Stats = {
  students: number; active: number; swapListings: number; offers: number; sales: number; swaps: number; openReports: number; completionRate: Average;
  ai: { count: number; published: number; averageMs: Average }; matches: { count: number; item: number; averageMs: Average };
  activity: { id: string; action: string; detail: string | null; createdAt: string; user: { name: string } | null }[];
};
type AdminUser = { id: string; name: string; email: string; role: string; createdAt: string; emailVerifiedAt: string | null; suspendedAt: string | null; _count: { listings: number } };
type Report = { id: string; reason: string; createdAt: string; listing: Listing; reporter: { id: string; name: string } };
type Paged<T> = { items: T[]; page: number; pages: number };

const TABS = [['overview', 'Overview'], ['reports', 'Reports'], ['users', 'Users'], ['listings', 'Listings'], ['categories', 'Categories']] as const;

export default async function Admin({ searchParams }: PageProps<'/admin'>) {
  if ((await requireMe('/admin')).role !== 'ADMIN') notFound();
  const raw = await searchParams;
  const text = (key: string) => (typeof raw[key] === 'string' ? raw[key] : '');
  const tab = text('tab') || 'overview';
  const query = new URLSearchParams({ q: text('q'), page: text('page') || '1' });
  const pageLink = (page: number) => `/admin?${new URLSearchParams({ tab, q: text('q'), page: String(page) })}`;
  return (
    <div className="page">
      <h1>Admin dashboard</h1>
      <nav aria-label="Admin" className="my-6 flex gap-1 overflow-x-auto border-b border-stone-200">
        {TABS.map(([key, label]) => <Link key={key} href={`/admin?tab=${key}`} aria-current={tab === key ? 'page' : undefined} className="shrink-0 border-b-3 border-transparent px-3 py-3 font-semibold text-stone-600 aria-[current=page]:border-leaf-700 aria-[current=page]:text-leaf-700">{label}</Link>)}
      </nav>
      {(tab === 'users' || tab === 'listings') && (
        <form className="mb-5 flex max-w-md gap-2"><input type="hidden" name="tab" value={tab} /><input key={tab} className="input" type="search" name="q" defaultValue={text('q')} aria-label="Search" placeholder={tab === 'users' ? 'Name or email' : 'Title'} /><button className="btn">Search</button></form>
      )}
      {tab === 'overview' && <Overview />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users query={query} link={pageLink} />}
      {tab === 'listings' && <Listings query={query} link={pageLink} />}
      {tab === 'categories' && <Categories />}
    </div>
  );
}

async function Overview() {
  const s = (await load<Stats>('/admin/stats'))!;
  const ms = (value: Average) => (value === null ? 'No data yet' : value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(1)} s`);
  const rows: [string, string | number][] = [
    ['Verified students', s.students], ['Active listings', s.active], ['Open to swap', s.swapListings], ['Offers made', s.offers],
    ['Completed sales', s.sales], ['Completed swaps', s.swaps], ['Accepted offers that were completed', s.completionRate === null ? 'No data yet' : `${Math.round(s.completionRate * 100)}%`], ['Open reports', s.openReports],
    ['AI suggestions', s.ai.count], ['AI suggestions published', s.ai.published], ['Average AI response time', ms(s.ai.averageMs)],
    ['Swap matches found', s.matches.count], ['Exact matches', s.matches.item], ['Average match time', ms(s.matches.averageMs)],
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section><h2 className="mb-3">Numbers</h2><dl className="divide-y divide-stone-200">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5"><dt>{label}</dt><dd className="font-bold tabular-nums">{value}</dd></div>)}</dl></section>
      <section><h2 className="mb-3">Recent activity</h2><ul className="divide-y divide-stone-200 text-sm">{s.activity.map((row) => <li key={row.id} className="flex justify-between gap-4 py-2.5"><span><strong>{row.user?.name ?? 'Someone'}</strong> {row.action.replaceAll('_', ' ')}</span><span className="shrink-0 text-stone-500">{dayTime(row.createdAt)}</span></li>)}</ul></section>
    </div>
  );
}

async function Reports() {
  const { items } = (await load<{ items: Report[] }>('/admin/reports'))!;
  if (!items.length) return <p className="text-stone-600">No open reports.</p>;
  return (
    <ul className="space-y-4">
      {items.map((report) => (
        <li key={report.id} className="panel space-y-3">
          <ListingRow listing={report.listing} note={`By ${report.listing.seller.name}`} />
          <p className="break-words">&ldquo;{report.reason}&rdquo; <span className="text-sm text-stone-500">from {report.reporter.name}, {day(report.createdAt)}</span></p>
          <div className="flex flex-wrap gap-2">
            {report.listing.status === 'ACTIVE' && <AdminButton danger path={`/admin/listings/${report.listing.id}`} method="DELETE" label="Remove listing" question="Remove this listing and tell its owner?" />}
            <AdminButton path={`/admin/reports/${report.id}/resolve`} label="Nothing wrong" question="Close this report without removing the listing?" />
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Users({ query, link }: { query: URLSearchParams; link: (page: number) => string }) {
  const { items, page, pages } = (await load<Paged<AdminUser>>(`/admin/users?${query}`))!;
  return (
    <>
      <ul className="divide-y divide-stone-200">
        {items.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="font-semibold">{user.name} {user.role === 'ADMIN' && <span className="tag">Admin</span>} {user.suspendedAt && <span className="tag bg-red-100 text-red-800">Suspended</span>} {!user.emailVerifiedAt && <span className="tag">Email not confirmed</span>}</p><p className="break-all text-sm text-stone-600">{user.email} · {user._count.listings} listings · joined {day(user.createdAt)}</p></div>
            {user.role !== 'ADMIN' && (user.suspendedAt
              ? <AdminButton path={`/admin/users/${user.id}/suspend`} body={{ suspended: false }} label="Restore" question={`Let ${user.name} log in again?`} />
              : <AdminButton danger path={`/admin/users/${user.id}/suspend`} body={{ suspended: true }} label="Suspend" question={`Suspend ${user.name}? They are logged out, their listings are hidden and their open offers are closed.`} />)}
          </li>
        ))}
      </ul>
      <Pages page={page} pages={pages} href={link} />
    </>
  );
}

async function Listings({ query, link }: { query: URLSearchParams; link: (page: number) => string }) {
  const { items, page, pages } = (await load<Paged<Listing>>(`/admin/listings?${query}`))!;
  return (
    <>
      <ul className="divide-y divide-stone-200">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <ListingRow listing={item} note={`${item.seller.name} · ${item.status.toLowerCase()} · ${day(item.createdAt)}`} />
            {item.status === 'ACTIVE' && <AdminButton danger path={`/admin/listings/${item.id}`} method="DELETE" label="Remove" question="Remove this listing and tell its owner?" />}
          </li>
        ))}
      </ul>
      <Pages page={page} pages={pages} href={link} />
    </>
  );
}

async function Categories() {
  const { items } = (await load<{ items: Category[] }>('/categories'))!;
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <ul className="divide-y divide-stone-200">
        {items.map((category) => (
          <li key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span>{category.icon} <strong>{category.name}</strong> <span className="text-sm text-stone-600">({category._count?.listings} active)</span></span>
            <AdminButton danger path={`/admin/categories/${category.id}`} method="DELETE" label="Delete" question={`Delete ${category.name}? This only works when no listing uses it.`} />
          </li>
        ))}
      </ul>
      <section><h2 className="mb-4">Add a category</h2><CategoryForm /></section>
    </div>
  );
}
