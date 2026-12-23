'use client';

import { Flag, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';
import { OFFER_STATUS, photo, rm } from '@/lib/format';
import type { Listing, ListingDetail, MyOffer } from '@/lib/types';
import { Alert, ConfirmButton, Field, useAction } from './form';

export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [shown, setShown] = useState(0);
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo(images[shown], 1200)} alt={title} className="aspect-square w-full rounded-2xl bg-leaf-50 object-contain" />
      {images.length > 1 && (
        <div className="mt-3 flex gap-2">
          {images.map((url, index) => (
            <button key={url} type="button" aria-label={`Show photo ${index + 1}`} aria-pressed={index === shown} onClick={() => setShown(index)} className="rounded-lg border-2 border-transparent aria-pressed:border-leaf-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo(url, 150)} alt="" className="h-16 w-16 rounded-md object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerActions({ id }: { id: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Link href="/my/offers" className="btn btn-small">See offers</Link>
        <Link href={`/listings/${id}/edit`} className="btn-light btn-small">Edit</Link>
        <ConfirmButton danger busy={busy} label="Remove" question="Remove this listing? Open offers on it will be closed." confirm="Remove listing"
          onConfirm={() => run(async () => { await api(`/listings/${id}`, 'DELETE'); router.push('/my/listings'); router.refresh(); })} />
      </div>
      <Alert>{error}</Alert>
    </div>
  );
}

export function BuyerActions({ listing, myItems, myOffer }: { listing: ListingDetail; myItems: Listing[]; myOffer: MyOffer | null }) {
  const router = useRouter();
  const offer = useAction();
  const chat = useAction();
  const canBuy = listing.type !== 'SWAP';
  const canSwap = listing.type !== 'SELL';
  const [kind, setKind] = useState<'PRICE' | 'SWAP'>(canBuy ? 'PRICE' : 'SWAP');
  const [sent, setSent] = useState(false);

  const openChat = () =>
    chat.run(async () => {
      const { id } = await api<{ id: string }>('/conversations', 'POST', { listingId: listing.id });
      router.push(`/messages/${id}`);
    });
  const send = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    offer.run(async () => {
      await api('/offers', 'POST', { ...data, kind, listingId: listing.id });
      setSent(true);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {myOffer && (
        <Alert tone="good">
          {sent ? 'Offer sent. ' : ''}Your offer: <strong>{myOffer.kind === 'PRICE' ? rm(myOffer.amount) : myOffer.offeredListing?.title}</strong> ({OFFER_STATUS[myOffer.status].toLowerCase()}). <Link href="/my/offers" className="underline">See my offers</Link>
        </Alert>
      )}
      {myOffer?.status !== 'ACCEPTED' && (
        <form onSubmit={send} className="space-y-4">
          {canBuy && canSwap && (
            <div className="grid grid-cols-2 gap-1 rounded-full bg-stone-100 p-1">
              {([['PRICE', 'Offer money'], ['SWAP', 'Offer a swap']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className="rounded-full py-2 font-semibold aria-pressed:bg-white aria-pressed:shadow">{label}</button>
              ))}
            </div>
          )}
          {kind === 'PRICE' ? (
            <Field label="Your offer (RM)" error={offer.fields.amount} hint={`Up to ${rm(listing.price)}. You pay in cash when you meet.`}>{(p) => <input {...p} name="amount" type="number" inputMode="decimal" min="0.01" max={Number(listing.price)} step="0.01" required defaultValue={Number(listing.price)} />}</Field>
          ) : myItems.length ? (
            <Field label="Which of your items?" error={offer.fields.offeredListingId}>{(p) => (
              <select {...p} name="offeredListingId" required defaultValue=""><option value="" disabled>Choose an item</option>{myItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
            )}</Field>
          ) : (
            <p className="rounded-lg bg-stone-100 p-4 text-sm">You need a listing of your own to offer a swap. <Link href="/sell" className="link">Add an item</Link></p>
          )}
          {(kind === 'PRICE' || myItems.length > 0) && (
            <>
              <Field label="Message (optional)" error={offer.fields.message}>{(p) => <input {...p} name="message" maxLength={300} placeholder="I can meet at the library on Friday" />}</Field>
              <button className="btn w-full" disabled={offer.busy}>{offer.busy ? 'Sending…' : myOffer ? 'Replace my offer' : 'Send offer'}</button>
            </>
          )}
          <Alert>{Object.keys(offer.fields).length === 0 && offer.error}</Alert>
        </form>
      )}
      <button type="button" className="btn-light w-full" onClick={openChat} disabled={chat.busy}><MessageCircle size={18} aria-hidden /> Chat with {listing.seller.name}</button>
      <Alert>{chat.error}</Alert>
    </div>
  );
}

export function ReportButton({ id }: { id: string }) {
  const { busy, error, run } = useAction();
  const [state, setState] = useState<'closed' | 'open' | 'sent'>('closed');
  if (state === 'sent') return <p className="text-sm text-stone-600" role="status">Thank you. An administrator will look at it.</p>;
  if (state === 'closed') return <button type="button" onClick={() => setState('open')} className="flex min-h-11 items-center gap-1.5 text-sm text-stone-500 hover:underline"><Flag size={15} aria-hidden /> Report this listing</button>;
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); const reason = new FormData(event.currentTarget).get('reason'); run(() => api(`/listings/${id}/report`, 'POST', { reason })).then((ok) => ok && setState('sent')); }}>
      <Field label="What is wrong with it?" error={error}>{(p) => <input {...p} name="reason" required minLength={5} maxLength={300} />}</Field>
      <div className="flex gap-2"><button className="btn btn-small" disabled={busy}>Send report</button><button type="button" className="btn-light btn-small" onClick={() => setState('closed')}>Cancel</button></div>
    </form>
  );
}
