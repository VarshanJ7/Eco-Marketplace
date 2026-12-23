'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { Me, Message, Note } from '@/lib/types';

type Live = { me: Me | null; unread: number; unreadMessages: number; refresh: () => void; onMessage: (fn: (m: Message) => void) => () => void };
const LiveContext = createContext<Live>({ me: null, unread: 0, unreadMessages: 0, refresh: () => {}, onMessage: () => () => {} });
export const useLive = () => useContext(LiveContext);

/** Keeps one open connection to the server and shows notifications the moment they happen. */
export function LiveProvider({ me, children }: { me: Me | null; children: React.ReactNode }) {
  const [counts, setCounts] = useState({ unread: 0, unreadMessages: 0 });
  const [toasts, setToasts] = useState<Note[]>([]);
  const listeners = useRef(new Set<(m: Message) => void>());
  const router = useRouter();
  const pathname = usePathname();
  const userId = me?.id;

  const refresh = useCallback(() => {
    if (userId) api<typeof counts>('/notifications').then(({ unread, unreadMessages }) => setCounts({ unread, unreadMessages })).catch(() => {});
  }, [userId]);

  // Opening a page can mark things as read, so the numbers are checked again.
  useEffect(refresh, [refresh, pathname]);

  useEffect(() => {
    if (!userId) return;
    const source = new EventSource('/api/live');
    source.addEventListener('ready', refresh); // also after a lost connection, to catch up
    source.addEventListener('notification', (event) => {
      const note: Note = JSON.parse(event.data);
      setToasts((now) => [...now.slice(-2), note]);
      setTimeout(() => setToasts((now) => now.filter((toast) => toast.id !== note.id)), 8000);
      refresh();
      router.refresh(); // the open page may show the offer or match that just changed
    });
    source.addEventListener('message', (event) => {
      const message: Message = JSON.parse(event.data);
      listeners.current.forEach((fn) => fn(message));
      refresh();
    });
    return () => source.close();
  }, [userId, refresh, router]);

  const onMessage = useCallback((fn: (m: Message) => void) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);

  return (
    <LiveContext value={{ me, ...counts, refresh, onMessage }}>
      {children}
      <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96">
        {toasts.map((toast) => (
          <Link key={toast.id} href={toast.link} onClick={() => setToasts((now) => now.filter((t) => t.id !== toast.id))}
            className="rounded-xl bg-leaf-800 p-4 text-white shadow-xl">
            <span className="block font-bold">{toast.title}</span>
            <span className="text-sm text-leaf-100">{toast.body}</span>
          </Link>
        ))}
      </div>
    </LiveContext>
  );
}
