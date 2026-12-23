import Link from 'next/link';
import { MarkRead } from '@/components/mark-read';
import { Empty } from '@/components/ui';
import { dayTime } from '@/lib/format';
import { load, requireMe } from '@/lib/server';
import type { Note } from '@/lib/types';

export const metadata = { title: 'Notifications' };

export default async function Notifications() {
  await requireMe('/notifications');
  const { items, unread } = (await load<{ items: Note[]; unread: number }>('/notifications'))!;
  return (
    <div className="page max-w-3xl">
      <div className="mb-5 flex min-h-11 items-center justify-between"><h1>Notifications</h1>{unread > 0 && <MarkRead />}</div>
      {items.length ? (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200">
          {items.map((note) => (
            <li key={note.id}>
              <Link href={note.link} className={`block p-4 hover:bg-leaf-100 ${note.readAt ? '' : 'bg-leaf-50'}`}>
                <span className="flex justify-between gap-3"><strong>{note.title}{!note.readAt && <span className="sr-only"> (new)</span>}</strong><span className="shrink-0 text-xs text-stone-500">{dayTime(note.createdAt)}</span></span>
                <span className="text-stone-700">{note.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty title="Nothing here yet">Swap matches, offers and reviews will show up here.</Empty>}
    </div>
  );
}
