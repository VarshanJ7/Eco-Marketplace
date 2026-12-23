import { BadgeCheck } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Empty, Grid, ListingCard, Stars } from '@/components/ui';
import { day } from '@/lib/format';
import { load } from '@/lib/server';
import type { Listing, Person } from '@/lib/types';

type Profile = {
  user: Person & { bio: string | null }; rating: number | null; reviewCount: number; deals: number;
  reviews: { id: string; rating: number; comment: string | null; createdAt: string; reviewer: Person; transaction: { kind: string; listing: { title: string } } }[];
};

export const metadata = { title: 'Profile' };

export default async function UserPage({ params }: PageProps<'/users/[id]'>) {
  const id = encodeURIComponent((await params).id);
  const [profile, listings] = await Promise.all([load<Profile>(`/users/${id}`), load<{ items: Listing[] }>(`/listings?seller=${id}`)]);
  if (!profile) notFound();
  const { user, rating, reviewCount, deals, reviews } = profile;
  return (
    <div className="page space-y-10">
      <section className="flex flex-wrap items-center gap-5 rounded-2xl bg-leaf-50 p-6">
        <span aria-hidden className="grid h-20 w-20 place-items-center rounded-full bg-leaf-700 text-3xl font-bold text-white">{user.name[0]!.toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2">{user.name} <BadgeCheck className="shrink-0 text-leaf-600" aria-label="Verified UPM student" /></h1>
          <p className="text-stone-600">{user.faculty ?? 'UPM student'} · Joined {day(user.createdAt)}</p>
          {user.bio && <p className="mt-2 whitespace-pre-line break-words">{user.bio}</p>}
        </div>
        <div className="sm:text-right">{rating ? <p className="flex items-center gap-2"><Stars rating={rating} /> <strong>{rating.toFixed(1)}</strong> ({reviewCount})</p> : <p>No reviews yet</p>}<p className="text-stone-600">{deals} completed {deals === 1 ? 'deal' : 'deals'}</p></div>
      </section>
      <section><h2 className="mb-4">Listings</h2>{listings!.items.length ? <Grid>{listings!.items.map((item) => <ListingCard key={item.id} listing={item} />)}</Grid> : <Empty title="No active listings" />}</section>
      <section>
        <h2 className="mb-4">Reviews</h2>
        {reviews.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <li key={review.id} className="panel">
                <p className="flex flex-wrap items-center gap-2"><Stars rating={review.rating} /> <strong>{review.reviewer.name}</strong></p>
                {review.comment && <p className="mt-2 break-words">{review.comment}</p>}
                <p className="mt-2 text-sm text-stone-500">{review.transaction.kind === 'SWAP' ? 'Swap' : 'Sale'}: {review.transaction.listing.title}, {day(review.createdAt)}</p>
              </li>
            ))}
          </ul>
        ) : <Empty title="No reviews yet">Only students who finished a deal can leave a review.</Empty>}
      </section>
    </div>
  );
}
