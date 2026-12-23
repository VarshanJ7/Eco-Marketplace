import { Empty, ListingRow } from '@/components/ui';
import { OfferActions } from '@/components/offer-actions';
import { dayTime, OFFER_STATUS, rm } from '@/lib/format';
import { load, requireMe } from '@/lib/server';
import type { Offer } from '@/lib/types';

export const metadata = { title: 'Offers' };

const TONES: Partial<Record<Offer['status'], string>> = { PENDING: 'bg-amber-100 text-amber-900', ACCEPTED: 'bg-leaf-700 text-white', COMPLETED: 'bg-leaf-100 text-leaf-800' };

function OfferList({ offers, mine }: { offers: Offer[]; mine: boolean }) {
  // Offers that need attention come first.
  const rank = (offer: Offer) => (offer.status === 'ACCEPTED' ? 0 : offer.status === 'PENDING' ? 1 : 2);
  return (
    <ul className="space-y-4">
      {offers.toSorted((a, b) => rank(a) - rank(b)).map((offer) => (
        <li key={offer.id} className="panel space-y-4">
          <div className="flex items-start justify-between gap-3">
            <ListingRow listing={offer.listing} note={mine ? `Owner: ${offer.listing.seller.name}` : offer.listing.price ? `Asking ${rm(offer.listing.price)}` : 'Swap only'} />
            <span className={`tag shrink-0 ${TONES[offer.status] ?? ''}`}>{OFFER_STATUS[offer.status]}</span>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="mb-1 text-sm text-stone-600">{mine ? 'You' : offer.buyer.name} offered, {dayTime(offer.createdAt)}</p>
            {offer.offeredListing ? <ListingRow listing={offer.offeredListing} note="In exchange" /> : <p className="text-xl font-bold text-leaf-700">{rm(offer.amount)}</p>}
            {offer.message && <p className="mt-2 break-words">&ldquo;{offer.message}&rdquo;</p>}
          </div>
          <OfferActions offer={offer} mine={mine} />
        </li>
      ))}
    </ul>
  );
}

export default async function Offers() {
  await requireMe('/my/offers');
  const { received, sent } = (await load<{ received: Offer[]; sent: Offer[] }>('/offers'))!;
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section><h1 className="mb-4 text-xl sm:text-2xl">Offers you received</h1>{received.length ? <OfferList offers={received} mine={false} /> : <Empty title="No offers yet">Offers on your items will appear here.</Empty>}</section>
      <section><h2 className="mb-4 sm:text-2xl">Offers you sent</h2>{sent.length ? <OfferList offers={sent} mine /> : <Empty title="You have not made any offers" />}</section>
    </div>
  );
}
