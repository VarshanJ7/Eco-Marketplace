'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/client';
import { Alert, Field, useAction } from './form';

const values = (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-4 py-12"><h1 className="mb-6">{title}</h1><div className="space-y-5">{children}</div></div>;
}

function Resend({ email }: { email: string }) {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <div className="space-y-2">
      <button type="button" className="btn-light" disabled={busy || sent} onClick={() => run(() => api('/auth/resend-verification', 'POST', { email })).then(setSent)}>{sent ? 'Sent again' : 'Send the email again'}</button>
      <Alert>{error}</Alert>
    </div>
  );
}

// A full page load after logging in, so every part of the page knows who is logged in.
const go = (to: string) => window.location.assign(to);

export function LoginForm({ next }: { next: string }) {
  const { busy, error, fields, run } = useAction();
  const [email, setEmail] = useState('');
  return (
    <Card title="Log in">
      <form className="space-y-5" onSubmit={(event) => { const data = values(event); run(async () => { await api('/auth/login', 'POST', data); go(next); }); }}>
        <Alert>{!fields.email && !fields.password && error}</Alert>
        {fields.unverified && <Resend email={email} />}
        <Field label="UPM student email" error={fields.email}>{(p) => <input {...p} type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password" error={fields.password}>{(p) => <input {...p} type="password" name="password" autoComplete="current-password" required />}</Field>
        <button className="btn w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="flex justify-between"><Link href="/register" className="link">Create account</Link><Link href="/forgot-password" className="link">Forgot password?</Link></p>
    </Card>
  );
}

export function RegisterForm() {
  const { busy, error, fields, run } = useAction();
  const [sentTo, setSentTo] = useState('');
  if (sentTo) {
    return (
      <Card title="Check your email">
        <p>We sent a link to <strong>{sentTo}</strong>. Open it to activate your account. If you cannot find it, look in your junk folder.</p>
        <Resend email={sentTo} />
      </Card>
    );
  }
  return (
    <Card title="Create your account">
      <form className="space-y-5" onSubmit={(event) => { const data = values(event); run(async () => setSentTo((await api<{ email: string }>('/auth/register', 'POST', data)).email)); }}>
        <Alert>{Object.keys(fields).length === 0 && error}</Alert>
        <Field label="Your name" error={fields.name}>{(p) => <input {...p} name="name" autoComplete="name" required maxLength={60} />}</Field>
        <Field label="UPM student email" error={fields.email} hint="Only @student.upm.edu.my addresses can join.">{(p) => <input {...p} type="email" name="email" autoComplete="email" required placeholder="123456@student.upm.edu.my" />}</Field>
        <Field label="Password" error={fields.password} hint="At least 8 characters.">{(p) => <input {...p} type="password" name="password" autoComplete="new-password" required minLength={8} />}</Field>
        <button className="btn w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <p>Already have an account? <Link href="/login" className="link">Log in</Link></p>
    </Card>
  );
}

/** A button instead of confirming on load, because some email apps open links by themselves to scan them. */
export function VerifyForm({ token }: { token: string }) {
  const { busy, error, run } = useAction();
  return (
    <Card title="Confirm your email">
      <p>One last step to activate your PutraMarketplace account.</p>
      <Alert>{error}</Alert>
      {error ? <Link href="/login" className="link">Log in to ask for a new link</Link>
        : <button type="button" className="btn w-full" disabled={busy || !token} onClick={() => run(async () => { await api('/auth/verify-email', 'POST', { token }); go('/'); })}>Confirm my email</button>}
    </Card>
  );
}

export function ForgotForm() {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <Card title="Forgot your password?">
      {sent ? <Alert tone="good">If that email has an account, a reset link is on its way. It works for 1 hour.</Alert> : (
        <form className="space-y-5" onSubmit={(event) => { const data = values(event); run(() => api('/auth/forgot-password', 'POST', data)).then(setSent); }}>
          <Alert>{error}</Alert>
          <Field label="UPM student email">{(p) => <input {...p} type="email" name="email" autoComplete="email" required />}</Field>
          <button className="btn w-full" disabled={busy}>Send reset link</button>
        </form>
      )}
      <Link href="/login" className="link">Back to log in</Link>
    </Card>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { busy, error, fields, run } = useAction();
  const [done, setDone] = useState(false);
  return (
    <Card title="Choose a new password">
      {done ? <><Alert tone="good">Your password was changed.</Alert><Link href="/login" className="btn w-full">Log in</Link></> : (
        <form className="space-y-5" onSubmit={(event) => { const data = values(event); run(() => api('/auth/reset-password', 'POST', { ...data, token })).then(setDone); }}>
          <Alert>{!fields.password && error}</Alert>
          <Field label="New password" error={fields.password} hint="At least 8 characters.">{(p) => <input {...p} type="password" name="password" autoComplete="new-password" required minLength={8} />}</Field>
          <button className="btn w-full" disabled={busy}>Save password</button>
        </form>
      )}
    </Card>
  );
}
