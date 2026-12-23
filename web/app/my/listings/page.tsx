import Link from 'next/link';
import { Empty, Grid, ListingCard } from '@/components/ui';
import { load, requireMe } from '@/lib/server';
import type { Listing } from '@/lib/types';

export const metadata = { title: 'My listings' };

export default async function MyListings() {
  await requireMe('/my/listings');
  const { items } = (await load<{ items: Listing[] }>('/listings/mine'))!;
  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-3"><h1>My listings</h1><Link href="/sell" className="btn">Add item</Link></div>
      {items.length ? (
        <Grid>
          {items.map((item) => (
            <ListingCard key={item.id} listing={item}>
              {item.status === 'ACTIVE' && (
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/listings/${item.id}/edit`} className="btn-light btn-small">Edit</Link>
                  {!!item._count?.offers && <Link href="/my/offers" className="link text-sm">{item._count.offers} new {item._count.offers === 1 ? 'offer' : 'offers'}</Link>}
                </div>
              )}
            </ListingCard>
          ))}
        </Grid>
      ) : <Empty title="You have no listings yet">Got something you no longer use? <Link href="/sell" className="link">Add your first item</Link>.</Empty>}
    </>
  );
}
