import Link from 'next/link';
import { ReviewForm } from '@/components/offer-actions';
import { Empty, ListingRow, Stars } from '@/components/ui';
import { day, rm } from '@/lib/format';
import { load, requireMe } from '@/lib/server';
import type { Deal } from '@/lib/types';

export const metadata = { title: 'Completed deals' };

export default async function Deals() {
  const me = await requireMe('/my/deals');
  const { items } = (await load<{ items: Deal[] }>('/deals'))!;
  return (
    <>
      <h1 className="mb-5">Completed deals</h1>
      {items.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((deal) => {
            const sold = deal.sellerId === me.id;
            const other = sold ? deal.buyer : deal.seller;
            return (
              <li key={deal.id} className="panel">
                <p className="mb-3 text-sm text-stone-600">{deal.kind === 'SWAP' ? 'Swapped with' : sold ? 'Sold to' : 'Bought from'} <Link href={`/users/${other.id}`} className="link">{other.name}</Link>, {day(deal.completedAt)}</p>
                <ListingRow listing={deal.listing} note={deal.amount ? rm(deal.amount) : deal.sellerId === me.id ? 'You gave this' : 'You received this'} />
                {deal.offeredListing && <div className="mt-2"><ListingRow listing={deal.offeredListing} note={sold ? 'You received this' : 'You gave this'} /></div>}
                {deal.canReview && <ReviewForm dealId={deal.id} name={other.name} />}
                {deal.myReview && <p className="mt-4 flex items-center gap-2 border-t border-stone-200 pt-4 text-sm">Your review: <Stars rating={deal.myReview.rating} /></p>}
              </li>
            );
          })}
        </ul>
      ) : <Empty title="No completed deals yet">Finished sales and swaps are kept here.</Empty>}
    </>
  );
}
