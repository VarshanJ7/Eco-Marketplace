'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { Me } from '@/lib/types';
import { Alert, Field, useAction } from './form';

export function SettingsForm({ me }: { me: Me }) {
  const router = useRouter();
  const { busy, error, fields, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <form className="space-y-5" onChange={() => setSaved(false)} onSubmit={(event) => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); run(() => api('/auth/me', 'PATCH', data)).then((ok) => { setSaved(ok); router.refresh(); }); }}>
      <p className="text-stone-600">Email: <strong>{me.email}</strong> (only you can see this)</p>
      <Field label="Name" error={fields.name}>{(p) => <input {...p} name="name" defaultValue={me.name} required maxLength={60} />}</Field>
      <Field label="Faculty (optional)" error={fields.faculty}>{(p) => <input {...p} name="faculty" defaultValue={me.faculty ?? ''} maxLength={100} />}</Field>
      <Field label="About you (optional)" error={fields.bio}>{(p) => <textarea {...p} name="bio" rows={3} defaultValue={me.bio ?? ''} maxLength={300} />}</Field>
      <Alert>{Object.keys(fields).length === 0 && error}</Alert>
      {saved && <Alert tone="good">Saved.</Alert>}
      <div className="flex flex-wrap items-center gap-5"><button className="btn" disabled={busy}>Save</button><Link href="/forgot-password" className="link">Change password</Link></div>
    </form>
  );
}
