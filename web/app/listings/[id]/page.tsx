import type { Metadata } from 'next';
import { ArrowLeftRight, BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BuyerActions, Gallery, OwnerActions, ReportButton } from '@/components/listing-actions';
import { Stars, wants } from '@/components/ui';
import { CONDITIONS, day, rm, TYPES } from '@/lib/format';
import { getMe, load } from '@/lib/server';
import type { Listing, ListingDetail, MyOffer } from '@/lib/types';

type Detail = { listing: ListingDetail; sellerStats: { rating: number | null; reviews: number; deals: number }; myOffer: MyOffer | null };
const getListing = cache((id: string) => load<Detail>(`/listings/${encodeURIComponent(id)}`));

export async function generateMetadata({ params }: PageProps<'/listings/[id]'>): Promise<Metadata> {
  const result = await getListing((await params).id);
  return result ? { title: result.listing.title, description: result.listing.description.slice(0, 150) } : {};
}

export default async function ListingPage({ params }: PageProps<'/listings/[id]'>) {
  const { id } = await params;
  const [result, me] = await Promise.all([getListing(id), getMe()]);
  if (!result) notFound();
  const { listing, sellerStats, myOffer } = result;
  const isMine = me?.id === listing.sellerId;
  const active = listing.status === 'ACTIVE';
  const myItems = me && !isMine && active && listing.type !== 'SELL'
    ? (await load<{ items: Listing[] }>('/listings/mine'))!.items.filter((item) => item.status === 'ACTIVE') : [];
  const wanted = wants(listing);
  return (
    <div className="page grid gap-8 md:grid-cols-2">
      <Gallery images={listing.images} title={listing.title} />
      <div className="space-y-6">
        <div>
          <p className="mb-2 flex flex-wrap gap-2"><Link href={`/browse?category=${listing.category.slug}`} className="tag">{listing.category.icon} {listing.category.name}</Link><span className="tag">{CONDITIONS[listing.condition]}</span><span className="tag">{TYPES[listing.type]}</span></p>
          <h1 className="break-words">{listing.title}</h1>
          <p className="mt-2 text-3xl font-bold text-leaf-700">{listing.price ? rm(listing.price) : 'Swap only'}</p>
        </div>
        {wanted && <p className="flex items-start gap-2 rounded-xl bg-leaf-50 p-4"><ArrowLeftRight size={20} className="mt-0.5 shrink-0 text-leaf-700" aria-hidden /><span><strong>Wants in return:</strong> {wanted}{listing.wantedItem && <span className="text-stone-600"> (from {listing.wantedCategory!.name})</span>}</span></p>}
        <p className="whitespace-pre-line break-words leading-relaxed">{listing.description}</p>
        <Link href={`/users/${listing.seller.id}`} className="panel flex flex-wrap items-center justify-between gap-2 hover:border-leaf-600">
          <span><span className="flex items-center gap-1 font-bold">{listing.seller.name} <BadgeCheck size={17} className="text-leaf-600" aria-label="Verified UPM student" /></span><span className="text-sm text-stone-600">{listing.seller.faculty ?? 'UPM student'}</span></span>
          <span className="text-right text-sm text-stone-600">{sellerStats.rating ? <><Stars rating={sellerStats.rating} /><br />{sellerStats.rating.toFixed(1)} from {sellerStats.reviews} {sellerStats.reviews === 1 ? 'review' : 'reviews'}</> : 'No reviews yet'}<br />{sellerStats.deals} completed {sellerStats.deals === 1 ? 'deal' : 'deals'}</span>
        </Link>
        <div className="panel">
          {!active ? <p className="font-semibold">{listing.status === 'REMOVED' ? 'This listing was removed.' : 'This item is no longer available.'}</p>
            : isMine ? <OwnerActions id={listing.id} />
            : me ? <BuyerActions listing={listing} myItems={myItems} myOffer={myOffer} />
            : <div className="space-y-3"><p>Log in with your UPM student account to make an offer or chat.</p><Link href={`/login?next=/listings/${listing.id}`} className="btn w-full">Log in</Link></div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-stone-500">Posted {day(listing.createdAt)}</p>{me && !isMine && active && <ReportButton id={listing.id} />}</div>
      </div>
    </div>
  );
}
