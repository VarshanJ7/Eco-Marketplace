'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { useAction } from './form';
import { useLive } from './live';

export function MarkRead() {
  const router = useRouter();
  const { refresh } = useLive();
  const { busy, run } = useAction();
  return <button type="button" className="btn-light btn-small" disabled={busy} onClick={() => run(() => api('/notifications/read', 'POST')).then(() => { refresh(); router.refresh(); })}>Mark all as read</button>;
}
