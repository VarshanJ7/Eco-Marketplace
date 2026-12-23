import { notFound } from 'next/navigation';
import { ChatRoom } from '@/components/chat';
import { load, requireMe } from '@/lib/server';
import type { Chat, Message, MyOffer } from '@/lib/types';

export const metadata = { title: 'Chat' };

export default async function ChatPage({ params }: PageProps<'/messages/[id]'>) {
  const { id } = await params;
  const me = await requireMe(`/messages/${id}`);
  const data = await load<{ chat: Chat; messages: Message[]; offer: MyOffer | null }>(`/conversations/${encodeURIComponent(id)}`);
  if (!data) notFound();
  return <ChatRoom key={id} meId={me.id} {...data} />;
}
