import { db } from '../db';
import { push } from './live';

export type Note = {
  userId: string;
  type: 'MATCH' | 'OFFER' | 'DEAL' | 'REVIEW' | 'ADMIN';
  title: string;
  body: string;
  link: string;
};

/** Saves notifications and shows them right away to anyone online. Call it after the database change is saved. */
export async function notify(...notes: Note[]) {
  if (notes.length === 0) return;
  const rows = await db.notification.createManyAndReturn({ data: notes });
  for (const row of rows) push(row.userId, 'notification', row);
}

/** Records user activity. A logging problem must never break what the user was doing. */
export async function logActivity(userId: string | null, action: string, detail?: string) {
  await db.activityLog
    .create({ data: { userId, action, detail } })
    .catch((error) => console.error('activity log failed', error));
}
