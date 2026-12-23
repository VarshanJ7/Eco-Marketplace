'use client';

import { ArrowLeft, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import { dayTime, OFFER_STATUS, rm } from '@/lib/format';
import type { Chat, Message, MyOffer } from '@/lib/types';
import { Alert, useAction } from './form';
import { useLive } from './live';
import { ListingRow, Photo } from './ui';

export function ChatList({ chats, meId }: { chats: Chat[]; meId: string }) {
  const router = useRouter();
  const { onMessage } = useLive();
  useEffect(() => onMessage(() => router.refresh()), [onMessage, router]);
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200">
      {chats.map((chat) => (
        <li key={chat.id}>
          {/* No prefetch: loading a chat marks it as read. */}
          <Link prefetch={false} href={`/messages/${chat.id}`} className="flex items-center gap-3 p-4 hover:bg-leaf-50">
            <Photo listing={chat.listing} width={150} className="h-14 w-14 shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2"><strong className="truncate">{chat.other.name}</strong><span className="shrink-0 text-xs text-stone-500">{dayTime(chat.lastMessageAt)}</span></span>
              <span className="block truncate text-sm text-stone-600">{chat.listing.title}</span>
              <span className={`block truncate text-sm ${chat.unread ? 'font-bold' : 'text-stone-500'}`}>{chat.lastMessage ? `${chat.lastMessage.senderId === meId ? 'You: ' : ''}${chat.lastMessage.body}` : 'No messages yet'}</span>
            </span>
            {!!chat.unread && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-leaf-700 px-1.5 text-xs font-bold text-white" aria-label={`${chat.unread} unread`}>{chat.unread}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ChatRoom({ meId, chat, messages: initial, offer }: { meId: string; chat: Chat; messages: Message[]; offer: MyOffer | null }) {
  const { onMessage, refresh } = useLive();
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState('');
  const { busy, error, run } = useAction();
  const list = useRef<HTMLOListElement>(null);

  const add = (message: Message) => setMessages((now) => (now.some((old) => old.id === message.id) ? now : [...now, message]));
  useEffect(
    () =>
      onMessage((message) => {
        if (message.conversationId !== chat.id) return;
        // Loading the chat again also marks the new message as read.
        api<{ messages: Message[] }>(`/conversations/${chat.id}`).then((data) => { setMessages(data.messages); refresh(); }).catch(() => add(message));
      }),
    [onMessage, refresh, chat.id],
  );
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages]);

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    run(async () => {
      add((await api<{ message: Message }>(`/conversations/${chat.id}/messages`, 'POST', { body })).message);
      setDraft('');
    });
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] max-w-3xl flex-col px-4 py-4">
      <div className="flex items-center gap-2">
        <Link href="/messages" aria-label="Back to messages" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-stone-100"><ArrowLeft aria-hidden /></Link>
        <h1 className="text-xl sm:text-2xl"><Link href={`/users/${chat.other.id}`} className="hover:underline">{chat.other.name}</Link></h1>
      </div>
      <div className="panel mt-3 flex flex-wrap items-center justify-between gap-2 p-3">
        <ListingRow listing={chat.listing} />
        {offer && <Link href="/my/offers" className="text-sm"><span className="link">Offer: {offer.kind === 'PRICE' ? rm(offer.amount) : offer.offeredListing?.title}</span> ({OFFER_STATUS[offer.status].toLowerCase()})</Link>}
      </div>
      <ol ref={list} aria-label="Messages" aria-live="polite" className="flex-1 space-y-2 overflow-y-auto py-4">
        {messages.length === 0 && <li className="py-10 text-center text-stone-500">Say hi and suggest a place on campus to meet.</li>}
        {messages.map((message) => (
          <li key={message.id} className={`flex ${message.senderId === meId ? 'justify-end' : ''}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${message.senderId === meId ? 'bg-leaf-700 text-white' : 'bg-stone-100'}`}>
              <p className="whitespace-pre-wrap break-words">{message.body}</p>
              <p className={`text-xs ${message.senderId === meId ? 'text-leaf-100' : 'text-stone-500'}`}>{dayTime(message.createdAt)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Alert>{error}</Alert>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <input className="input" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} placeholder="Write a message" aria-label="Message" autoComplete="off" />
        <button className="btn shrink-0" disabled={busy || !draft.trim()} aria-label="Send"><Send size={18} aria-hidden /></button>
      </form>
    </div>
  );
}
