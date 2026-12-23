import { Camera, HandCoins, Repeat } from 'lucide-react';
import Link from 'next/link';
import { Grid, ListingCard } from '@/components/ui';
import { load } from '@/lib/server';
import type { Category, Listing } from '@/lib/types';

export default async function Home() {
  const [categories, latest, swaps] = await Promise.all([
    load<{ items: Category[] }>('/categories'),
    load<{ items: Listing[] }>('/listings'),
    load<{ items: Listing[] }>('/listings?type=swap'),
  ]);
  return (
    <>
      <section className="bg-cover bg-center px-4 py-16 text-center sm:py-24" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.6),rgba(255,255,255,.92)), url(/leaves.webp)' }}>
        <p className="inline-block rounded-full border border-leaf-200 bg-leaf-100 px-4 py-1.5 text-sm font-semibold text-leaf-700">The campus marketplace for UPM students</p>
        <h1 className="mt-5 text-4xl font-extrabold sm:text-6xl">Shop sustainably,<br /><span className="text-leaf-700">student to student</span></h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-stone-700">Buy, sell and swap pre-loved items with verified UPM students. Save money, cut waste, and give good things a second life.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/browse" className="btn px-7">Browse items</Link>
          <Link href="/sell" className="btn-light px-7">Sell or swap an item</Link>
        </div>
      </section>

      <div className="page space-y-14">
        <section>
          <h2>Shop by category</h2>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories?.items.map((category) => (
              <Link key={category.id} href={`/browse?category=${category.slug}`} className="flex items-center gap-3 rounded-2xl bg-leaf-50 p-4 transition hover:bg-leaf-100">
                <span className="text-2xl" aria-hidden>{category.icon}</span>
                <span className="min-w-0"><span className="block font-semibold leading-tight">{category.name}</span><span className="text-sm text-stone-600">{category._count?.listings === 1 ? '1 item' : `${category._count?.listings} items`}</span></span>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-5 flex items-baseline justify-between"><h2>Just added</h2><Link href="/browse" className="link">See all</Link></div>
          {latest?.items.length ? <Grid>{latest.items.slice(0, 8).map((item) => <ListingCard key={item.id} listing={item} />)}</Grid> : <p className="text-stone-600">Nothing here yet. <Link href="/sell" className="link">Add the first item</Link>.</p>}
        </section>

        {!!swaps?.items.length && (
          <section>
            <div className="mb-5 flex items-baseline justify-between"><h2>Open to swaps</h2><Link href="/browse?type=swap" className="link">See all</Link></div>
            <Grid>{swaps.items.slice(0, 4).map((item) => <ListingCard key={item.id} listing={item} />)}</Grid>
          </section>
        )}

        <section className="grid gap-8 border-t border-stone-200 pt-10 md:grid-cols-3">
          {[
            { Icon: Camera, title: 'List from one photo', text: 'Take a photo and let AI write the title, description and category. You check it before it goes live.' },
            { Icon: Repeat, title: 'Swaps find you', text: 'Say what you want in return. When another student has it and wants yours, you both get a notification.' },
            { Icon: HandCoins, title: 'Meet on campus', text: 'Agree in chat, check the item in person, and pay in cash. No delivery and no fees.' },
          ].map(({ Icon, title, text }) => (
            <div key={title}><Icon className="text-leaf-600" size={30} aria-hidden /><h3 className="mt-3 text-lg font-bold">{title}</h3><p className="mt-1 text-stone-600">{text}</p></div>
          ))}
        </section>
      </div>
    </>
  );
}
