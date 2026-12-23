import Link from 'next/link';
import { ChatList } from '@/components/chat';
import { Empty } from '@/components/ui';
import { load, requireMe } from '@/lib/server';
import type { Chat } from '@/lib/types';

export const metadata = { title: 'Messages' };

export default async function Messages() {
  const me = await requireMe('/messages');
  const { items } = (await load<{ items: Chat[] }>('/conversations'))!;
  return (
    <div className="page max-w-3xl">
      <h1 className="mb-5">Messages</h1>
      {items.length ? <ChatList chats={items} meId={me.id} /> : <Empty title="No messages yet">Open an item and choose Chat to talk to its owner. <Link href="/browse" className="link">Browse items</Link></Empty>}
    </div>
  );
}
