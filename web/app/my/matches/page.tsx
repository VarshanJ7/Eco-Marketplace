import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { Empty, ListingRow } from '@/components/ui';
import { load, requireMe } from '@/lib/server';
import type { Match } from '@/lib/types';

export const metadata = { title: 'Swap matches' };

export default async function Matches() {
  await requireMe('/my/matches');
  const { items } = (await load<{ items: Match[] }>('/listings/matches'))!;
  return (
    <>
      <h1>Swap matches</h1>
      <p className="mt-1 mb-5 text-stone-600">Students who have what you want, and want what you have.</p>
      {items.length ? (
        <ul className="space-y-4">
          {items.map((match) => (
            <li key={match.id} className="panel">
              <p className={`tag mb-3 ${match.level === 'ITEM' ? 'bg-leaf-700 text-white' : ''}`}>{match.level === 'ITEM' ? 'Exact match' : 'Category match'}</p>
              <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
                <ListingRow listing={match.mine} note="Your item" />
                <ArrowLeftRight className="mx-auto text-leaf-600" aria-label="for" />
                <ListingRow listing={match.theirs} note={`From ${match.theirs.seller.name}`} />
                <Link href={`/listings/${match.theirs.id}`} className="btn btn-small">Offer a swap</Link>
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty title="No matches yet">List an item for swap and say what you want. We will notify you when a match appears.</Empty>}
    </>
  );
}
