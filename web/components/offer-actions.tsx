'use client';

import { Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { Offer } from '@/lib/types';
import { Alert, ConfirmButton, Field, useAction } from './form';

export function OfferActions({ offer, mine }: { offer: Offer; mine: boolean }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const act = (step: string) => run(async () => { await api(`/offers/${offer.id}/${step}`, 'POST'); }).then(() => router.refresh());
  const openChat = () =>
    run(async () => {
      // The chat is created when an offer is accepted, so the buyer and seller share the same one.
      const { items } = await api<{ items: { id: string; listing: { id: string }; buyerId: string }[] }>('/conversations');
      const chat = items.find((item) => item.listing.id === offer.listing.id && item.buyerId === offer.buyer.id);
      router.push(chat ? `/messages/${chat.id}` : '/messages');
    });
  const swap = offer.kind === 'SWAP';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        {offer.status === 'PENDING' && !mine && (
          <>
            <button type="button" className="btn btn-small" disabled={busy} onClick={() => act('accept')}>Accept</button>
            <button type="button" className="btn-light btn-small" disabled={busy} onClick={() => act('decline')}>Decline</button>
          </>
        )}
        {offer.status === 'PENDING' && mine && <button type="button" className="btn-light btn-small" disabled={busy} onClick={() => act('withdraw')}>Withdraw offer</button>}
        {offer.status === 'ACCEPTED' && (
          <>
            <button type="button" className="btn-light btn-small" disabled={busy} onClick={openChat}>Open chat</button>
            {!mine && (
              <ConfirmButton busy={busy} label={swap ? 'Mark as swapped' : 'Mark as sold'} confirm="Yes, the deal is done" onConfirm={() => act('complete')}
                question={`Did you meet ${offer.buyer.name} and finish the deal? This cannot be undone. Other offers will be closed.`} />
            )}
            <ConfirmButton danger busy={busy} label="Cancel deal" confirm="Cancel deal" question="Cancel this deal? The other student will be notified." onConfirm={() => act('cancel')} />
          </>
        )}
      </div>
      <Alert>{error}</Alert>
    </div>
  );
}

export function ReviewForm({ dealId, name }: { dealId: string; name: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  return (
    <form className="mt-4 space-y-3 border-t border-stone-200 pt-4" onSubmit={(event) => { event.preventDefault(); const comment = new FormData(event.currentTarget).get('comment'); run(() => api(`/deals/${dealId}/review`, 'POST', { rating, comment })).then((ok) => ok && router.refresh()); }}>
      <fieldset>
        <legend className="mb-1 font-semibold">How was your deal with {name}?</legend>
        <div className="flex text-amber-500">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-leaf-600">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <Star size={28} fill={rating >= n ? 'currentColor' : 'none'} aria-label={n === 1 ? '1 star' : `${n} stars`} />
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Comment (optional)">{(p) => <input {...p} name="comment" maxLength={500} />}</Field>
      <Alert>{error}</Alert>
      <button className="btn btn-small" disabled={busy || !rating}>Post review</button>
    </form>
  );
}
