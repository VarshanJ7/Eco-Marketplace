'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Alert, ConfirmButton, Field, useAction } from './form';

export function AdminButton({ path, method = 'POST', body, label, question, danger }: { path: string; method?: string; body?: object; label: string; question: string; danger?: boolean }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-2">
      <ConfirmButton danger={danger} busy={busy} label={label} question={question} confirm={label} onConfirm={() => run(() => api(path, method, body)).then((ok) => ok && router.refresh())} />
      <Alert>{error}</Alert>
    </div>
  );
}

export function CategoryForm() {
  const router = useRouter();
  const { busy, error, fields, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form)); run(() => api('/admin/categories', 'POST', data)).then((ok) => { if (ok) { form.reset(); router.refresh(); } }); }}>
      <Field label="Name" error={fields.name}>{(p) => <input {...p} name="name" required maxLength={40} />}</Field>
      <Field label="Emoji" error={fields.icon}>{(p) => <input {...p} name="icon" required maxLength={8} defaultValue="📦" />}</Field>
      <Alert>{Object.keys(fields).length === 0 && error}</Alert>
      <button className="btn" disabled={busy}>Add</button>
    </form>
  );
}
