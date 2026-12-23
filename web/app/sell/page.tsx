import { ListingForm } from '@/components/listing-form';
import { load, requireMe } from '@/lib/server';
import type { Category } from '@/lib/types';

export const metadata = { title: 'Add an item' };

export default async function Sell() {
  await requireMe('/sell');
  const categories = await load<{ items: Category[] }>('/categories');
  return <div className="page max-w-3xl"><h1>Add an item</h1><ListingForm categories={categories!.items} /></div>;
}
