import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Grid, ListingCard, Pages } from '@/components/ui';
import { CONDITIONS } from '@/lib/format';
import { load } from '@/lib/server';
import type { Category, Listing } from '@/lib/types';

export const metadata: Metadata = { title: 'Browse items' };
const KEYS = ['q', 'category', 'type', 'condition', 'min', 'max', 'sort', 'page'];

export default async function Browse({ searchParams }: PageProps<'/browse'>) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const key of KEYS) if (typeof raw[key] === 'string' && raw[key]) params.set(key, raw[key]);
  const [categories, result] = await Promise.all([
    load<{ items: Category[] }>('/categories'),
    load<{ items: Listing[]; total: number; page: number; pages: number }>(`/listings?${params}`),
  ]);
  const { items, total, page, pages } = result!;
  const value = (key: string) => params.get(key) ?? '';
  const pageLink = (to: number) => {
    const next = new URLSearchParams(params);
    next.set('page', String(to));
    return `/browse?${next}`;
  };
  return (
    <div className="page">
      <h1>{value('type') === 'swap' ? 'Items to swap' : 'Browse items'}</h1>
      {/* A plain form: filters live in the address, so results can be shared and the Back button works. */}
      <form key={params.toString()} role="search" className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-leaf-50 p-4 lg:grid-cols-4">
        <input className="input col-span-2" type="search" name="q" defaultValue={value('q')} placeholder="What are you looking for?" aria-label="Search" />
        <select className="input" name="category" defaultValue={value('category')} aria-label="Category">
          <option value="">All categories</option>
          {categories?.items.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
        <select className="input" name="type" defaultValue={value('type')} aria-label="Sale or swap">
          <option value="">Sale or swap</option><option value="sell">For sale</option><option value="swap">For swap</option>
        </select>
        <select className="input col-span-2 lg:col-span-1" name="condition" defaultValue={value('condition')} aria-label="Condition">
          <option value="">Any condition</option>
          {Object.entries(CONDITIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <div className="col-span-2 grid grid-cols-2 gap-3 lg:col-span-1">
          <input className="input" type="number" min="0" step="0.01" name="min" defaultValue={value('min')} placeholder="Min RM" aria-label="Lowest price in RM" />
          <input className="input" type="number" min="0" step="0.01" name="max" defaultValue={value('max')} placeholder="Max RM" aria-label="Highest price in RM" />
        </div>
        <select className="input" name="sort" defaultValue={value('sort')} aria-label="Sort by">
          <option value="">Newest first</option><option value="price-asc">Lowest price</option><option value="price-desc">Highest price</option>
        </select>
        <button className="btn">Search</button>
      </form>
      <p className="my-5 text-stone-600" role="status">{total === 1 ? '1 item' : `${total} items`}{value('q') && <> for &ldquo;{value('q')}&rdquo;</>}</p>
      {items.length ? <Grid>{items.map((item) => <ListingCard key={item.id} listing={item} />)}</Grid> : (
        <Empty title="No items found"><Link href="/browse" className="link">Clear the search</Link> or <Link href="/sell" className="link">add an item</Link>.</Empty>
      )}
      <Pages page={page} pages={pages} href={pageLink} />
    </div>
  );
}
