import { notFound } from 'next/navigation';
import { ListingForm } from '@/components/listing-form';
import { load, requireMe } from '@/lib/server';
import type { Category, ListingDetail } from '@/lib/types';

export const metadata = { title: 'Edit item' };

export default async function Edit({ params }: PageProps<'/listings/[id]/edit'>) {
  const { id } = await params;
  const me = await requireMe(`/listings/${id}/edit`);
  const [categories, result] = await Promise.all([
    load<{ items: Category[] }>('/categories'),
    load<{ listing: ListingDetail }>(`/listings/${encodeURIComponent(id)}`),
  ]);
  if (!result || result.listing.sellerId !== me.id || result.listing.status !== 'ACTIVE') notFound();
  return <div className="page max-w-3xl"><h1>Edit item</h1><ListingForm categories={categories!.items} listing={result.listing} /></div>;
}
