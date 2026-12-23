import { ArrowLeftRight, Star } from 'lucide-react';
import Link from 'next/link';
import { CONDITIONS, photo, rm, TYPES } from '@/lib/format';
import type { Listing } from '@/lib/types';

export function Photo({ listing, width, className }: { listing: Pick<Listing, 'images' | 'title'>; width: number; className?: string }) {
  // Cloudinary already resizes these, so the Next.js image service is not needed.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photo(listing.images[0], width)} alt={listing.title} loading="lazy" className={`bg-leaf-50 object-cover ${className ?? ''}`} />;
}

export function wants(listing: Listing) {
  if (!listing.wantedCategory) return null;
  return listing.wantedItem ?? `Anything in ${listing.wantedCategory.name}`;
}

export function ListingCard({ listing, children }: { listing: Listing; children?: React.ReactNode }) {
  const wanted = wants(listing);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-leaf-600 hover:shadow-lg">
      <div className="relative">
        <Photo listing={listing} width={500} className="aspect-square w-full" />
        {listing.status !== 'ACTIVE' && (
          <span className="absolute inset-0 grid place-items-center bg-white/70 text-lg font-bold text-stone-800">{listing.status === 'SOLD' ? 'Sold' : listing.status === 'SWAPPED' ? 'Swapped' : 'Removed'}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <h3 className="line-clamp-2 font-semibold leading-snug">
          <Link href={`/listings/${listing.id}`} className="after:absolute after:inset-0">{listing.title}</Link>
        </h3>
        <p className="text-lg font-bold text-leaf-700">{listing.price ? rm(listing.price) : 'Swap only'}</p>
        {wanted && <p className="flex items-start gap-1.5 text-sm text-stone-600"><ArrowLeftRight size={15} className="mt-0.5 shrink-0" aria-hidden /><span className="line-clamp-2">Wants: {wanted}</span></p>}
        <p className="mt-auto pt-1 text-xs text-stone-500">{CONDITIONS[listing.condition]} · {listing.seller.name}</p>
        {children && <div className="relative z-10 pt-2">{children}</div>}
      </div>
    </article>
  );
}

export const Grid = ({ children }: { children: React.ReactNode }) => (
  <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{children}</div>
);

/** One line for a listing inside offers, deals and chats. */
export function ListingRow({ listing, note }: { listing: Listing; note?: React.ReactNode }) {
  return (
    <Link href={`/listings/${listing.id}`} className="flex min-w-0 items-center gap-3 rounded-lg hover:bg-leaf-50">
      <Photo listing={listing} width={150} className="h-14 w-14 shrink-0 rounded-lg" />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{listing.title}</span>
        <span className="block truncate text-sm text-stone-600">{note ?? TYPES[listing.type]}</span>
      </span>
    </Link>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 px-6 py-14 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-stone-600">{children}</div>}
    </div>
  );
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating.toFixed(1)} out of 5 stars`} className="inline-flex text-amber-500">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={17} aria-hidden fill={rating >= n - 0.5 ? 'currentColor' : 'none'} />)}
    </span>
  );
}

export function Pages({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-4">
      {page > 1 && <Link className="btn-light" href={href(page - 1)}>Previous</Link>}
      <span className="text-sm text-stone-600">Page {page} of {pages}</span>
      {page < pages && <Link className="btn-light" href={href(page + 1)}>Next</Link>}
    </nav>
  );
}
